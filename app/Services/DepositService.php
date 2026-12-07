<?php

namespace App\Services;

use App\Models\Deposit;
use App\Models\Notification;
use App\Models\PaymentGateway;
use App\Models\User;
use App\Services\AuditLogService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use RuntimeException;

class DepositService
{
    public function __construct(
        protected WalletService $walletService
    ) {}

    /**
     * Build an immutable chronological verification history array for a deposit.
     */
    protected function appendHistoryEntry(?array $existing, string $action, string $label, ?User $actor = null, ?string $note = null, ?string $decisionMessage = null): array
    {
        $history = is_array($existing) ? $existing : [];
        $history[] = [
            'action'           => $action,
            'label'            => $label,
            'actor_id'         => $actor?->id,
            'actor_name'       => $actor?->name ?? 'System',
            'actor_role'       => $actor?->role ?? 'system',
            'note'             => $note,
            'decision_message' => $decisionMessage,
            'at'               => now()->toIso8601String(),
        ];
        return $history;
    }

    /**
     * Synthesize fallback timeline entries for legacy rows created before `history` existed.
     */
    public function resolveHistory(Deposit $deposit): array
    {
        if (is_array($deposit->history) && count($deposit->history) > 0) {
            return $deposit->history;
        }

        $userName = $deposit->user?->name ?? 'User';
        $entries = [
            [
                'action'           => 'submitted',
                'label'            => 'Deposit Request Submitted',
                'actor_id'         => $deposit->user_id,
                'actor_name'       => $userName,
                'actor_role'       => 'user',
                'note'             => $deposit->proof_note,
                'decision_message' => null,
                'at'               => $deposit->created_at?->toIso8601String(),
            ],
        ];

        if ($deposit->admin_read && $deposit->status === 'pending') {
            $entries[] = [
                'action'           => 'under_review',
                'label'            => 'Under Admin Review',
                'actor_id'         => null,
                'actor_name'       => 'Administrator',
                'actor_role'       => 'admin',
                'note'             => null,
                'decision_message' => null,
                'at'               => $deposit->updated_at?->toIso8601String(),
            ];
        }

        if ($deposit->status === 'approved') {
            $entries[] = [
                'action'           => 'approved',
                'label'            => 'Deposit Approved & Credited',
                'actor_id'         => $deposit->reviewed_by,
                'actor_name'       => $deposit->reviewer?->name ?? 'Administrator',
                'actor_role'       => $deposit->reviewer?->role ?? 'admin',
                'note'             => $deposit->admin_note,
                'decision_message' => $deposit->decision_message,
                'at'               => ($deposit->reviewed_at ?? $deposit->updated_at)?->toIso8601String(),
            ];
        } elseif ($deposit->status === 'rejected') {
            $entries[] = [
                'action'           => 'rejected',
                'label'            => 'Deposit Rejected',
                'actor_id'         => $deposit->reviewed_by,
                'actor_name'       => $deposit->reviewer?->name ?? 'Administrator',
                'actor_role'       => $deposit->reviewer?->role ?? 'admin',
                'note'             => $deposit->admin_note,
                'decision_message' => $deposit->decision_message,
                'at'               => ($deposit->reviewed_at ?? $deposit->updated_at)?->toIso8601String(),
            ];
        }

        return $entries;
    }

    /**
     * Resolve private storage proof metadata without leaking storage paths.
     */
    public function getProofMetadata(Deposit $deposit): array
    {
        if (empty($deposit->screenshot_path)) {
            return [
                'has_proof'    => false,
                'filename'     => null,
                'extension'    => null,
                'size_bytes'   => null,
                'stream_url'   => null,
                'download_url' => null,
            ];
        }

        $filename = basename($deposit->screenshot_path);
        $path = 'deposits/' . $filename;
        $ext = strtoupper(pathinfo($filename, PATHINFO_EXTENSION) ?: 'IMG');

        $size = null;
        if (Storage::disk('private')->exists($path)) {
            $size = Storage::disk('private')->size($path);
        } elseif (Storage::disk('local')->exists($path)) {
            $size = Storage::disk('local')->size($path);
        }

        return [
            'has_proof'    => true,
            'filename'     => $filename,
            'extension'    => $ext,
            'size_bytes'   => $size,
            'stream_url'   => "/api/private/deposits/{$deposit->id}",
            'download_url' => "/api/private/deposits/{$deposit->id}?download=1",
        ];
    }

    /**
     * Resolve PaymentGateway from submitted identifier (id, slug, or name).
     */
    protected function resolveGatewayRecord(string $gatewayIdentifier): ?PaymentGateway
    {
        $trimmed = trim($gatewayIdentifier);
        if ($trimmed === '') {
            return null;
        }
        if (ctype_digit($trimmed)) {
            $byId = PaymentGateway::find((int) $trimmed);
            if ($byId) {
                return $byId;
            }
        }
        $lower = strtolower($trimmed);
        return PaymentGateway::whereRaw('LOWER(slug) = ?', [$lower])
            ->orWhereRaw('LOWER(name) = ?', [$lower])
            ->first();
    }

    /**
     * Create a new deposit request for a user with optional proof in private storage.
     */
    public function createDeposit(User $user, array $data, $screenshotFile = null): Deposit
    {
        $amount = DecimalSafeMath::canonicalize($data['amount'], 2);

        if (DecimalSafeMath::comp($amount, '0.00') <= 0) {
            throw new RuntimeException("Deposit amount must be greater than zero.");
        }

        $gatewayRecord = $this->resolveGatewayRecord((string) ($data['gateway'] ?? ''));
        $gatewayFee = '0.00';
        $gatewaySlugOrName = (string) ($data['gateway'] ?? '');

        if ($gatewayRecord) {
            if ($gatewayRecord->status === 'maintenance') {
                throw new RuntimeException($gatewayRecord->maintenance_message ?: "{$gatewayRecord->name} is currently under maintenance.");
            }
            if (!$gatewayRecord->is_active || $gatewayRecord->status === 'inactive') {
                throw new RuntimeException("{$gatewayRecord->name} is currently disabled and unavailable for new deposits.");
            }

            // Group restriction enforcement if configured
            $allowedGroups = is_array($gatewayRecord->supported_user_groups) ? $gatewayRecord->supported_user_groups : [];
            if (!empty($allowedGroups)) {
                $isVerified = $user->isVerified();
                $ok = in_array('all', $allowedGroups, true)
                    || ($isVerified && in_array('verified', $allowedGroups, true))
                    || (!$isVerified && in_array('unverified', $allowedGroups, true));
                if (!$ok) {
                    throw new RuntimeException("Your account eligibility tier is not permitted to use {$gatewayRecord->name}.");
                }
            }

            $minDep = DecimalSafeMath::canonicalize((string) ($gatewayRecord->min_deposit ?? '10.00'), 2);
            $maxDep = DecimalSafeMath::canonicalize((string) ($gatewayRecord->max_deposit ?? '5000000.00'), 2);

            if (DecimalSafeMath::comp($amount, $minDep) < 0) {
                throw new RuntimeException("Minimum deposit for {$gatewayRecord->name} is ৳{$minDep}.");
            }
            if (DecimalSafeMath::comp($maxDep, '0.00') > 0 && DecimalSafeMath::comp($amount, $maxDep) > 0) {
                throw new RuntimeException("Maximum deposit for {$gatewayRecord->name} is ৳{$maxDep}.");
            }

            $pctFee = DecimalSafeMath::mul(
                $amount,
                DecimalSafeMath::div((string) ($gatewayRecord->fee_percentage ?? '0.00'), '100.00', 4),
                2
            );
            $fixedFee = DecimalSafeMath::canonicalize((string) ($gatewayRecord->fee_fixed ?? '0.00'), 2);
            $gatewayFee = DecimalSafeMath::add($pctFee, $fixedFee, 2);
            $gatewaySlugOrName = $gatewayRecord->slug ?: $gatewayRecord->name;
        }

        $screenshotPath = null;
        if ($screenshotFile) {
            $screenshotPath = $screenshotFile->store('deposits', 'private');
        } elseif (!empty($data['screenshot_path'])) {
            $screenshotPath = $data['screenshot_path'];
        }

        $history = $this->appendHistoryEntry(
            [],
            'submitted',
            'Deposit Request Submitted',
            $user,
            $data['proof_note'] ?? null
        );

        $deposit = Deposit::create([
            'user_id'         => $user->id,
            'gateway_id'      => $gatewayRecord?->id,
            'amount'          => $amount,
            'fee'             => $gatewayFee,
            'net_amount'      => $amount, // wallet credit amount equals deposit principal
            'gateway'         => $gatewaySlugOrName,
            'transaction_ref' => $data['transaction_id'] ?? null,
            'proof_note'      => $data['proof_note'] ?? null,
            'screenshot_path' => $screenshotPath,
            'status'          => 'pending',
            'admin_read'      => false,
            'history'         => $history,
        ]);

        return $deposit->load('user');
    }

    /**
     * Get user's deposit history.
     */
    public function getUserDeposits(int $userId)
    {
        return Deposit::where('user_id', $userId)
            ->orderBy('created_at', 'desc')
            ->get();
    }

    /**
     * Admin: List all deposits with optional filters, search, KPI summary, and recent activity.
     * Supports legacy string argument OR associative filter array.
     */
    public function getAdminDeposits(string|array|null $filters = null)
    {
        if (!is_array($filters)) {
            $query = Deposit::with(['user', 'reviewer'])->orderBy('created_at', 'desc');
            if ($filters && in_array($filters, ['pending', 'approved', 'rejected'])) {
                $query->where('status', $filters);
            }
            return $query->get()->map(function (Deposit $deposit) {
                $deposit->setAttribute('proof_meta', $this->getProofMetadata($deposit));
                $deposit->setAttribute('verification_history', $this->resolveHistory($deposit));
                return $deposit;
            });
        }

        $query = Deposit::with(['user', 'reviewer']);

        $status = strtolower(trim((string) ($filters['status'] ?? '')));
        if ($status && in_array($status, ['pending', 'approved', 'rejected'])) {
            $query->where('status', $status);
        }

        $gateway = trim((string) ($filters['gateway'] ?? ''));
        if ($gateway !== '' && strtolower($gateway) !== 'all') {
            $query->whereRaw('LOWER(gateway) = ?', [strtolower($gateway)]);
        }

        if ($search = trim((string) ($filters['search'] ?? ''))) {
            $numericId = null;
            if (preg_match('/^#?(?:DEP-)?(\d+)$/i', $search, $m)) {
                $numericId = (int) $m[1];
            }
            $query->where(function ($q) use ($search, $numericId) {
                $q->where('proof_note', 'like', "%{$search}%")
                    ->orWhere('gateway', 'like', "%{$search}%")
                    ->orWhereHas('user', function ($uq) use ($search) {
                        $uq->where('name', 'like', "%{$search}%")
                            ->orWhere('username', 'like', "%{$search}%")
                            ->orWhere('email', 'like', "%{$search}%")
                            ->orWhere('user_id_string', 'like', "%{$search}%");
                    });
                if ($numericId !== null) {
                    $q->orWhere('id', $numericId);
                }
            });
        }

        if ($requestId = trim((string) ($filters['request_id'] ?? ''))) {
            $cleanId = (int) preg_replace('/\D+/', '', $requestId);
            if ($cleanId > 0) {
                $query->where('id', $cleanId);
            }
        }

        if ($trxId = trim((string) ($filters['transaction_id'] ?? ''))) {
            $query->where('proof_note', 'like', "%{$trxId}%");
        }

        if (isset($filters['min_amount']) && $filters['min_amount'] !== '' && is_numeric($filters['min_amount'])) {
            $query->where('amount', '>=', (float) $filters['min_amount']);
        }
        if (isset($filters['max_amount']) && $filters['max_amount'] !== '' && is_numeric($filters['max_amount'])) {
            $query->where('amount', '<=', (float) $filters['max_amount']);
        }

        if (!empty($filters['date_from'])) {
            $query->whereDate('created_at', '>=', $filters['date_from']);
        }
        if (!empty($filters['date_to'])) {
            $query->whereDate('created_at', '<=', $filters['date_to']);
        }

        if (!empty($filters['long_pending'])) {
            $query->where('status', 'pending')->where('created_at', '<=', now()->subHours(24));
        }

        $sort = (string) ($filters['sort'] ?? 'newest');
        switch ($sort) {
            case 'oldest':
                $query->orderBy('created_at', 'asc');
                break;
            case 'highest':
                $query->orderBy('amount', 'desc')->orderBy('created_at', 'desc');
                break;
            case 'lowest':
                $query->orderBy('amount', 'asc')->orderBy('created_at', 'desc');
                break;
            case 'newest':
            default:
                $query->orderBy('created_at', 'desc')->orderBy('id', 'desc');
                break;
        }

        $deposits = $query->get()->map(function (Deposit $deposit) {
            $deposit->setAttribute('proof_meta', $this->getProofMetadata($deposit));
            $deposit->setAttribute('verification_history', $this->resolveHistory($deposit));
            return $deposit;
        });

        return $deposits;
    }

    /**
     * Authoritative KPI summary + recent activity feed for Deposits Management.
     */
    public function getAdminDepositSummary(): array
    {
        $totalRequests = Deposit::count();
        $pendingCount = Deposit::where('status', 'pending')->count();
        $approvedCount = Deposit::where('status', 'approved')->count();
        $rejectedCount = Deposit::where('status', 'rejected')->count();

        $approvedAmount = DecimalSafeMath::canonicalize((string) (Deposit::where('status', 'approved')->sum('amount') ?? '0'), 2);
        $pendingAmount = DecimalSafeMath::canonicalize((string) (Deposit::where('status', 'pending')->sum('amount') ?? '0'), 2);
        $longPendingCount = Deposit::where('status', 'pending')->where('created_at', '<=', now()->subHours(24))->count();

        $methods = Deposit::select('gateway')->distinct()->pluck('gateway')->filter()->values()->all();

        $recentActivity = Deposit::with(['user:id,name,username', 'reviewer:id,name'])
            ->orderBy('updated_at', 'desc')
            ->limit(6)
            ->get()
            ->map(function (Deposit $d) {
                $code = '#DEP-' . str_pad((string) $d->id, 4, '0', STR_PAD_LEFT);
                $userName = $d->user?->name ?? 'User';
                $message = match ($d->status) {
                    'approved' => "Deposit {$code} approved by " . ($d->reviewer?->name ?? 'Admin'),
                    'rejected' => "Deposit {$code} rejected",
                    default    => "New deposit request {$code} from {$userName}",
                };
                return [
                    'id'         => $d->id,
                    'status'     => $d->status,
                    'message'    => $message,
                    'amount'     => $d->amount,
                    'gateway'    => $d->gateway,
                    'at'         => ($d->reviewed_at ?? $d->updated_at ?? $d->created_at)?->toIso8601String(),
                ];
            })->all();

        return [
            'total_requests'     => $totalRequests,
            'pending_count'      => $pendingCount,
            'approved_count'     => $approvedCount,
            'rejected_count'     => $rejectedCount,
            'long_pending_count' => $longPendingCount,
            'approved_amount'    => $approvedAmount,
            'pending_amount'     => $pendingAmount,
            'methods'            => $methods,
            'recent_activity'    => $recentActivity,
        ];
    }

    /**
     * Admin: Fetch a single deposit with proof metadata & verification history.
     */
    public function getAdminDepositDetail(int $id): Deposit
    {
        $deposit = Deposit::with(['user', 'reviewer'])->findOrFail($id);
        $deposit->setAttribute('proof_meta', $this->getProofMetadata($deposit));
        $deposit->setAttribute('verification_history', $this->resolveHistory($deposit));
        return $deposit;
    }

    /**
     * Mark a deposit as read / under review by admin.
     */
    public function markAsRead(int $id, ?User $admin = null): Deposit
    {
        $deposit = Deposit::with(['user', 'reviewer'])->findOrFail($id);
        $history = $this->resolveHistory($deposit);

        $alreadyLoggedReview = collect($history)->contains(fn ($h) => ($h['action'] ?? '') === 'under_review');
        if (!$deposit->admin_read && !$alreadyLoggedReview) {
            $history = $this->appendHistoryEntry($history, 'under_review', 'Under Review', $admin);
        }

        $deposit->update([
            'admin_read' => true,
            'history'    => $history,
        ]);

        $deposit->setAttribute('proof_meta', $this->getProofMetadata($deposit));
        $deposit->setAttribute('verification_history', $history);
        return $deposit;
    }

    /**
     * Admin approves deposit: atomically credits wallet using WalletService and records transaction + history.
     */
    public function approveDeposit(int $id, User $admin, ?string $adminNote = null, ?string $decisionMessage = null): array
    {
        return DB::transaction(function () use ($id, $admin, $adminNote, $decisionMessage) {
            $deposit = Deposit::lockForUpdate()->with(['user', 'reviewer'])->findOrFail($id);

            if ($deposit->status !== 'pending') {
                throw new RuntimeException("This deposit has already been {$deposit->status}.");
            }

            $user = User::lockForUpdate()->findOrFail($deposit->user_id);
            $cleanAmount = DecimalSafeMath::canonicalize($deposit->amount, 2);

            $baseHistory = $this->resolveHistory($deposit);
            $history = $this->appendHistoryEntry(
                $baseHistory,
                'approved',
                'Approved & Balance Credited',
                $admin,
                $adminNote,
                $decisionMessage
            );

            $deposit->update([
                'status'           => 'approved',
                'admin_note'       => $adminNote,
                'decision_message' => $decisionMessage,
                'history'          => $history,
                'admin_read'       => true,
                'reviewed_by'      => $admin->id,
                'reviewed_at'      => now(),
            ]);

            AuditLogService::log(
                'finance.deposit_approved',
                "Admin {$admin->email} approved deposit ID {$deposit->id} of ৳{$cleanAmount} ({$deposit->gateway})",
                ['deposit_id' => $deposit->id, 'admin_id' => $admin->id, 'user_id' => $user->id, 'amount' => $cleanAmount]
            );

            $transaction = $this->walletService->credit(
                $user,
                $cleanAmount,
                'deposit',
                Deposit::class,
                $deposit->id,
                "Deposit approved via {$deposit->gateway}. Amount: ৳{$cleanAmount}",
                "deposit_approval_{$deposit->id}"
            );

            $notifMsg = "Your deposit of ৳{$cleanAmount} via {$deposit->gateway} has been approved. Your wallet has been credited.";
            if ($decisionMessage) {
                $notifMsg .= " Note: {$decisionMessage}";
            }

            Notification::create([
                'user_id'        => $user->id,
                'type'           => 'deposit_approved',
                'title'          => 'Deposit Approved',
                'message'        => $notifMsg,
                'reference_type' => Deposit::class,
                'reference_id'   => $deposit->id,
            ]);

            $fresh = $deposit->fresh(['user', 'reviewer']);
            $fresh->setAttribute('proof_meta', $this->getProofMetadata($fresh));
            $fresh->setAttribute('verification_history', $history);

            return [
                'deposit'        => $fresh,
                'wallet_balance' => $this->walletService->getBalance($user->id),
                'transaction'    => $transaction,
            ];
        });
    }

    /**
     * Admin rejects deposit: updates status without modifying wallet balance.
     */
    public function rejectDeposit(int $id, User $admin, string $adminNote, ?string $decisionMessage = null): Deposit
    {
        return DB::transaction(function () use ($id, $admin, $adminNote, $decisionMessage) {
            $deposit = Deposit::lockForUpdate()->with(['user', 'reviewer'])->findOrFail($id);

            if ($deposit->status !== 'pending') {
                throw new RuntimeException("This deposit has already been {$deposit->status}.");
            }

            $baseHistory = $this->resolveHistory($deposit);
            $history = $this->appendHistoryEntry(
                $baseHistory,
                'rejected',
                'Deposit Rejected (Balance Unchanged)',
                $admin,
                $adminNote,
                $decisionMessage
            );

            $deposit->update([
                'status'           => 'rejected',
                'admin_note'       => $adminNote,
                'decision_message' => $decisionMessage,
                'history'          => $history,
                'admin_read'       => true,
                'reviewed_by'      => $admin->id,
                'reviewed_at'      => now(),
            ]);

            AuditLogService::log(
                'finance.deposit_rejected',
                "Admin {$admin->email} rejected deposit ID {$deposit->id} of ৳{$deposit->amount}. Reason: {$adminNote}",
                ['deposit_id' => $deposit->id, 'admin_id' => $admin->id, 'user_id' => $deposit->user_id, 'amount' => $deposit->amount, 'reason' => $adminNote]
            );

            $reasonOut = $decisionMessage ?: $adminNote;
            Notification::create([
                'user_id'        => $deposit->user_id,
                'type'           => 'deposit_rejected',
                'title'          => 'Deposit Rejected',
                'message'        => "Your deposit of ৳{$deposit->amount} via {$deposit->gateway} was rejected. Reason: {$reasonOut}",
                'reference_type' => Deposit::class,
                'reference_id'   => $deposit->id,
            ]);

            $fresh = $deposit->fresh(['user', 'reviewer']);
            $fresh->setAttribute('proof_meta', $this->getProofMetadata($fresh));
            $fresh->setAttribute('verification_history', $history);
            return $fresh;
        });
    }

    /**
     * Store proof screenshot securely in private disk.
     */
    public function storeScreenshot($file): array
    {
        $path = $file->store('deposits', 'private');

        return [
            'path' => $path,
            'url'  => route('private.files.stream', ['type' => 'deposit', 'id' => 0]),
        ];
    }
}
