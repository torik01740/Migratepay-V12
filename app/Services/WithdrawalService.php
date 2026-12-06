<?php

namespace App\Services;

use App\Models\Deal;
use App\Models\Notification;
use App\Models\SystemSetting;
use App\Models\Transaction;
use App\Models\User;
use App\Models\WithdrawalMethod;
use App\Models\WithdrawalRequest;
use App\Services\AuditLogService;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class WithdrawalService
{
    public function __construct(
        protected WalletService $walletService
    ) {}

    /**
     * Append a chronological event to the withdrawal verification history.
     */
    protected function appendHistoryEntry(
        ?array $existing,
        string $action,
        string $label,
        ?User $actor = null,
        ?string $note = null,
        ?string $payoutReference = null,
        ?string $decisionMessage = null
    ): array {
        $history = is_array($existing) ? $existing : [];
        $history[] = [
            'action'           => $action,
            'label'            => $label,
            'actor_id'         => $actor?->id,
            'actor_name'       => $actor?->name ?? 'System',
            'actor_role'       => $actor?->role ?? 'system',
            'note'             => $note,
            'payout_reference' => $payoutReference,
            'decision_message' => $decisionMessage,
            'at'               => now()->toIso8601String(),
        ];
        return $history;
    }

    /**
     * Synthesize timeline for legacy rows lacking `history`.
     */
    public function resolveHistory(WithdrawalRequest $withdrawal): array
    {
        if (is_array($withdrawal->history) && count($withdrawal->history) > 0) {
            return $withdrawal->history;
        }

        $entries = [
            [
                'action'           => 'submitted',
                'label'            => 'Request Submitted',
                'actor_id'         => $withdrawal->user_id,
                'actor_name'       => $withdrawal->user?->name ?? 'User',
                'actor_role'       => 'user',
                'note'             => "Reference: {$withdrawal->reference_id}",
                'payout_reference' => null,
                'decision_message' => null,
                'at'               => $withdrawal->created_at?->toIso8601String(),
            ],
        ];

        $status = $withdrawal->status;
        if (in_array($status, ['approved', 'processing', 'completed', 'rejected', 'failed'], true)) {
            $entries[] = [
                'action'           => $status,
                'label'            => match ($status) {
                    'approved'   => 'Approved by Admin',
                    'processing' => 'Payout Processing',
                    'completed'  => 'Payout Completed',
                    'rejected'   => 'Withdrawal Rejected & Refunded',
                    'failed'     => 'Payout Failed & Refunded',
                    default      => ucfirst($status),
                },
                'actor_id'         => $withdrawal->reviewed_by,
                'actor_name'       => $withdrawal->reviewer?->name ?? 'Administrator',
                'actor_role'       => $withdrawal->reviewer?->role ?? 'admin',
                'note'             => $withdrawal->admin_note,
                'payout_reference' => $withdrawal->payout_reference,
                'decision_message' => $withdrawal->decision_message,
                'at'               => ($withdrawal->processed_at ?? $withdrawal->reviewed_at ?? $withdrawal->updated_at)?->toIso8601String(),
            ];
        }

        return $entries;
    }

    /**
     * Compute active held escrow balance for a user.
     */
    protected function getUserHeldEscrowBalance(int $userId): string
    {
        $total = Deal::whereIn('status', ['funds_secured', 'buyer_review', 'disputed'])
            ->where(function ($q) use ($userId) {
                $q->where(function ($b) use ($userId) {
                    $b->where('initiator_id', $userId)->where('initiator_role', 'buyer');
                })->orWhere(function ($c) use ($userId) {
                    $c->where('counterparty_id', $userId)->where('initiator_role', 'seller');
                });
            })
            ->sum('buyer_pays');

        return DecimalSafeMath::canonicalize((string) ($total ?? '0'), 2);
    }

    /**
     * Enrich withdrawal record cleanly for admin UI without leaking unmasked destination details unless explicitly requested.
     */
    protected function enrichForAdmin(WithdrawalRequest $withdrawal, bool $revealRecipient = false, ?User $admin = null): WithdrawalRequest
    {
        $method = $withdrawal->withdrawalMethod;
        $user = $withdrawal->user;

        $maskedSummary = $method
            ? ($method->type === 'mobile'
                ? "{$method->masked_account} ({$method->provider_label})"
                : "ACC: {$method->masked_account} ({$method->provider_label})")
            : 'Method removed';

        $recipientDetails = [
            'type'             => $method?->type ?? $withdrawal->type,
            'provider_label'   => $method?->provider_label ?? ucfirst((string) $withdrawal->type),
            'account_name'     => $method?->account_name ?? $user?->name,
            'masked_account'   => $method?->masked_account,
            'masked_routing'   => $method?->masked_routing,
            'last_four'        => $method?->last_four,
            'bank_name'        => $method?->bank_name,
            'branch'           => $method?->branch,
            'mobile_provider'  => $method?->mobile_provider,
            'masked_summary'   => $maskedSummary,
            'is_verified'      => (bool) ($method?->is_verified ?? false),
            'revealed'         => false,
            'raw_account'      => null,
            'raw_routing'      => null,
        ];

        if ($revealRecipient && $method && $admin && ($admin->isAdmin() || $admin->hasRole('co-admin', 'co_admin'))) {
            $rawAcc = $method->type === 'mobile' ? $method->mobile_number : $method->account_number;
            $recipientDetails['revealed'] = true;
            $recipientDetails['raw_account'] = $rawAcc;
            $recipientDetails['raw_routing'] = $method->routing_number;

            AuditLogService::log(
                'finance.withdrawal_recipient_revealed',
                "Admin {$admin->email} viewed full recipient payout details for {$withdrawal->reference_id}",
                ['withdrawal_id' => $withdrawal->id, 'admin_id' => $admin->id, 'user_id' => $withdrawal->user_id]
            );
        }

        $highValueThreshold = 25000;
        $isHighValue = DecimalSafeMath::comp((string) $withdrawal->amount, (string) $highValueThreshold) >= 0;
        $isUserVerified = $user && ($user->isVerified() || strtolower((string) $user->verification_status) === 'verified');
        $isFlagged = $isHighValue || ($user && !$isUserVerified);

        $withdrawal->setAttribute('recipient_details', $recipientDetails);
        $withdrawal->setAttribute('withdrawal_history', $this->resolveHistory($withdrawal));
        $withdrawal->setAttribute('held_balance', $user ? $this->getUserHeldEscrowBalance($user->id) : '0.00');
        $withdrawal->setAttribute('is_high_value', $isHighValue);
        $withdrawal->setAttribute('is_flagged', $isFlagged);
        return $withdrawal;
    }

    /**
     * Safely refund withdrawal funds inside an active transaction + lock ONLY ONCE.
     */
    protected function refundReservedBalanceOnce(WithdrawalRequest $withdrawal, string $type, string $description): void
    {
        $alreadyRefunded = Transaction::where('reference_type', WithdrawalRequest::class)
            ->where('reference_id', $withdrawal->id)
            ->where(function ($q) use ($withdrawal) {
                $q->whereIn('type', ['withdrawal_rejected', 'withdrawal_failed'])
                    ->orWhere('description', 'like', "%[IDEMPOTENCY:withdrawal_rejection_{$withdrawal->id}]%")
                    ->orWhere('description', 'like', "%[IDEMPOTENCY:withdrawal_refund_{$withdrawal->id}]%");
            })
            ->exists();

        if ($alreadyRefunded) {
            return;
        }

        $user = User::lockForUpdate()->findOrFail($withdrawal->user_id);
        $cleanAmount = DecimalSafeMath::canonicalize($withdrawal->amount, 2);

        $this->walletService->credit(
            $user,
            $cleanAmount,
            $type,
            WithdrawalRequest::class,
            $withdrawal->id,
            $description,
            "withdrawal_refund_{$withdrawal->id}"
        );
    }

    /**
     * Get user's withdrawal methods.
     */
    public function getUserMethods(int $userId)
    {
        return WithdrawalMethod::where('user_id', $userId)
            ->orderBy('is_default', 'desc')
            ->orderBy('created_at', 'desc')
            ->get();
    }

    /**
     * Add or update a withdrawal method for a user.
     */
    public function storeMethod(User $user, array $data, ?int $methodId = null): array
    {
        $payload = [
            'user_id' => $user->id,
            'type'    => $data['type'],
        ];

        if ($data['type'] === 'bank') {
            $payload = array_merge($payload, [
                'bank_name'       => $data['bank_name'] ?? null,
                'branch'          => $data['branch'] ?? null,
                'routing_number'  => $data['routing_number'] ?? null,
                'account_name'    => $data['account_name'] ?? null,
                'account_number'  => $data['account_number'] ?? null,
                'mobile_provider' => null,
                'mobile_number'   => null,
            ]);
        } else {
            $payload = array_merge($payload, [
                'mobile_provider' => $data['mobile_provider'] ?? null,
                'mobile_number'   => $data['mobile_number'] ?? null,
                'account_name'    => $data['account_name'] ?? $user->name,
                'bank_name'       => null,
                'branch'          => null,
                'routing_number'  => null,
                'account_number'  => null,
            ]);
        }

        $wantsDefault = !empty($data['is_default']);

        if ($methodId) {
            $method = WithdrawalMethod::where('user_id', $user->id)->findOrFail($methodId);
            if ($wantsDefault) {
                WithdrawalMethod::where('user_id', $user->id)->where('id', '!=', $method->id)->update(['is_default' => false]);
                $payload['is_default'] = true;
            }
            $method->update($payload);
            $message = 'Withdrawal method updated successfully.';
        } else {
            $hasExisting = WithdrawalMethod::where('user_id', $user->id)->exists();
            if ($wantsDefault || !$hasExisting) {
                WithdrawalMethod::where('user_id', $user->id)->update(['is_default' => false]);
                $payload['is_default'] = true;
            }
            $method = WithdrawalMethod::create($payload);
            $message = 'Withdrawal method added successfully.';
        }

        return [
            'method'  => $method->fresh(),
            'message' => $message,
        ];
    }

    /**
     * Set a specific withdrawal method as default for the user.
     */
    public function setDefaultMethod(User $user, int $methodId): WithdrawalMethod
    {
        $method = WithdrawalMethod::where('user_id', $user->id)->findOrFail($methodId);
        WithdrawalMethod::where('user_id', $user->id)->update(['is_default' => false]);
        $method->is_default = true;
        $method->save();

        return $method->fresh();
    }

    /**
     * Delete a withdrawal method.
     */
    public function deleteMethod(User $user, int $methodId): void
    {
        $method = WithdrawalMethod::where('user_id', $user->id)->findOrFail($methodId);

        $pendingExists = WithdrawalRequest::where('withdrawal_method_id', $method->id)
            ->whereIn('status', ['pending', 'approved', 'processing'])
            ->exists();

        if ($pendingExists) {
            throw new RuntimeException('Cannot delete this method while a withdrawal is active.');
        }

        $wasDefault = (bool) $method->is_default;
        $method->delete();

        if ($wasDefault) {
            $replacement = WithdrawalMethod::where('user_id', $user->id)->latest()->first();
            if ($replacement) {
                $replacement->is_default = true;
                $replacement->save();
            }
        }
    }

    /**
     * Get user's withdrawal requests.
     */
    public function getUserWithdrawals(int $userId)
    {
        return WithdrawalRequest::with(['withdrawalMethod', 'user'])
            ->where('user_id', $userId)
            ->orderBy('created_at', 'desc')
            ->get();
    }

    /**
     * Initiate a withdrawal request with atomic balance deduction and transaction logging.
     */
    public function requestWithdrawal(User $user, array $data): array
    {
        if (SystemSetting::get('security.require_kyc_withdrawal', false)) {
            if (!$user->isVerified()) {
                throw new RuntimeException("Account identity verification (KYC) is required before requesting withdrawals. Please submit your identity verification documents in Profile & Verification.");
            }
        }

        $method = WithdrawalMethod::where('user_id', $user->id)->findOrFail($data['withdrawal_method_id']);
        $amount = DecimalSafeMath::canonicalize($data['amount'], 2);

        if (DecimalSafeMath::comp($amount, '0.00') <= 0) {
            throw new RuntimeException("Withdrawal amount must be greater than zero.");
        }

        $fee = '0.00';
        if ($method->type === 'mobile') {
            $fee = DecimalSafeMath::mul($amount, '0.015', 2);
        }
        $netAmount = DecimalSafeMath::sub($amount, $fee, 2);

        return DB::transaction(function () use ($user, $method, $amount, $fee, $netAmount) {
            $referenceId = 'WDR-' . strtoupper(substr(uniqid(), -6));

            $history = $this->appendHistoryEntry(
                [],
                'submitted',
                'Request Submitted & Funds Reserved',
                $user,
                "Method: {$method->provider_label} ({$method->masked_account})"
            );

            $withdrawal = WithdrawalRequest::create([
                'reference_id'         => $referenceId,
                'user_id'              => $user->id,
                'withdrawal_method_id' => $method->id,
                'amount'               => $amount,
                'fee'                  => $fee,
                'net_amount'           => $netAmount,
                'type'                 => $method->type,
                'status'               => 'pending',
                'history'              => $history,
            ]);

            $transaction = $this->walletService->debit(
                $user,
                $amount,
                'withdrawal',
                WithdrawalRequest::class,
                $withdrawal->id,
                "Withdrawal requested: {$referenceId} (৳{$amount})",
                "withdrawal_request_{$withdrawal->id}"
            );

            return [
                'withdrawal'     => $withdrawal->load('withdrawalMethod'),
                'wallet_balance' => $this->walletService->getBalance($user->id),
                'transaction'    => $transaction,
            ];
        });
    }

    /**
     * Admin: List all withdrawal requests with filters, search, masked payout info, and KPI summary.
     * Supports legacy string argument OR associative filter array.
     */
    public function getAdminWithdrawals(string|array|null $filters = null)
    {
        if (!is_array($filters)) {
            $query = WithdrawalRequest::with(['user', 'withdrawalMethod', 'reviewer'])
                ->orderBy('created_at', 'desc');

            if ($filters && in_array($filters, ['pending', 'approved', 'rejected', 'processing', 'completed', 'failed'])) {
                $query->where('status', $filters);
            }

            return $query->get()->map(fn (WithdrawalRequest $w) => $this->enrichForAdmin($w));
        }

        $query = WithdrawalRequest::with(['user', 'withdrawalMethod', 'reviewer']);

        $status = strtolower(trim((string) ($filters['status'] ?? '')));
        if ($status && in_array($status, ['pending', 'approved', 'rejected', 'processing', 'completed', 'failed'])) {
            $query->where('status', $status);
        }

        $method = strtolower(trim((string) ($filters['method'] ?? '')));
        if ($method !== '' && $method !== 'all') {
            $query->where(function ($q) use ($method) {
                $q->whereRaw('LOWER(type) = ?', [$method])
                    ->orWhereHas('withdrawalMethod', function ($mq) use ($method) {
                        $mq->whereRaw('LOWER(mobile_provider) = ?', [$method])
                            ->orWhereRaw('LOWER(bank_name) like ?', ["%{$method}%"]);
                    });
            });
        }

        if ($search = trim((string) ($filters['search'] ?? ''))) {
            $numericId = null;
            if (preg_match('/^#?(?:WDR-)?(\d+)$/i', $search, $m)) {
                $numericId = (int) $m[1];
            }
            $query->where(function ($q) use ($search, $numericId) {
                $q->where('reference_id', 'like', "%{$search}%")
                    ->orWhere('payout_reference', 'like', "%{$search}%")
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
            $query->where(function ($q) use ($requestId) {
                $q->where('reference_id', 'like', "%{$requestId}%");
                $cleanId = (int) preg_replace('/\D+/', '', $requestId);
                if ($cleanId > 0) {
                    $q->orWhere('id', $cleanId);
                }
            });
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

        if (!empty($filters['high_value'])) {
            $query->where('amount', '>=', 25000);
        }

        if (!empty($filters['flagged'])) {
            $query->where(function ($q) {
                $q->where('amount', '>=', 25000)
                    ->orWhereHas('user', fn ($uq) => $uq->whereRaw('LOWER(COALESCE(verification_status, "")) != ?', ['verified']));
            });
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

        return $query->get()->map(fn (WithdrawalRequest $w) => $this->enrichForAdmin($w));
    }

    /**
     * Authoritative KPI summary + recent activity feed for Withdrawals Management.
     */
    public function getAdminWithdrawalSummary(): array
    {
        $totalRequests = WithdrawalRequest::count();
        $pendingCount = WithdrawalRequest::where('status', 'pending')->count();
        $approvedCount = WithdrawalRequest::where('status', 'approved')->count();
        $processingCount = WithdrawalRequest::where('status', 'processing')->count();
        $completedCount = WithdrawalRequest::where('status', 'completed')->count();
        $rejectedCount = WithdrawalRequest::where('status', 'rejected')->count();
        $failedCount = WithdrawalRequest::where('status', 'failed')->count();

        $totalPaidAmount = DecimalSafeMath::canonicalize(
            (string) (WithdrawalRequest::where('status', 'completed')->sum('net_amount') ?? '0'),
            2
        );
        $pendingAmount = DecimalSafeMath::canonicalize(
            (string) (WithdrawalRequest::whereIn('status', ['pending', 'approved', 'processing'])->sum('amount') ?? '0'),
            2
        );

        $methods = WithdrawalMethod::query()
            ->select('type', 'mobile_provider', 'bank_name')
            ->distinct()
            ->get()
            ->map(fn ($m) => $m->type === 'mobile' ? ($m->mobile_provider ?: 'Mobile') : ($m->bank_name ?: 'Bank Transfer'))
            ->filter()
            ->unique()
            ->values()
            ->all();

        $recentActivity = WithdrawalRequest::with(['user:id,name,username', 'reviewer:id,name'])
            ->orderBy('updated_at', 'desc')
            ->limit(6)
            ->get()
            ->map(function (WithdrawalRequest $w) {
                $ref = $w->reference_id ?: ('#WDR-' . $w->id);
                $message = match ($w->status) {
                    'approved'   => "Withdrawal {$ref} approved by " . ($w->reviewer?->name ?? 'Admin'),
                    'processing' => "Payout initiated for {$ref}",
                    'completed'  => "Withdrawal {$ref} payout completed",
                    'rejected'   => "Withdrawal {$ref} rejected & refunded",
                    'failed'     => "Payout {$ref} marked failed & refunded",
                    default      => "New withdrawal request {$ref}",
                };
                return [
                    'id'     => $w->id,
                    'ref'    => $ref,
                    'status' => $w->status,
                    'message'=> $message,
                    'amount' => $w->amount,
                    'at'     => ($w->processed_at ?? $w->reviewed_at ?? $w->updated_at ?? $w->created_at)?->toIso8601String(),
                ];
            })->all();

        return [
            'total_requests'    => $totalRequests,
            'pending_count'     => $pendingCount,
            'approved_count'    => $approvedCount,
            'processing_count'  => $processingCount,
            'completed_count'   => $completedCount,
            'rejected_count'    => $rejectedCount,
            'failed_count'      => $failedCount,
            'total_paid_amount' => $totalPaidAmount,
            'pending_amount'    => $pendingAmount,
            'methods'           => $methods,
            'recent_activity'   => $recentActivity,
        ];
    }

    /**
     * Fetch a single withdrawal request detail with optional permission-gated reveal.
     */
    public function getAdminWithdrawalDetail(int $id, User $admin, bool $revealRecipient = false): WithdrawalRequest
    {
        $withdrawal = WithdrawalRequest::with(['user', 'withdrawalMethod', 'reviewer'])->findOrFail($id);
        return $this->enrichForAdmin($withdrawal, $revealRecipient, $admin);
    }

    /**
     * Stage 1: Pending Review -> Approved (authorizes payout, does not mark completed yet).
     */
    public function approveWithdrawal(int $id, User $admin, ?string $adminNote = null, ?string $decisionMessage = null): WithdrawalRequest
    {
        return DB::transaction(function () use ($id, $admin, $adminNote, $decisionMessage) {
            $withdrawal = WithdrawalRequest::lockForUpdate()->with(['user', 'withdrawalMethod'])->findOrFail($id);

            if ($withdrawal->status !== 'pending') {
                throw new RuntimeException("Cannot approve withdrawal because current status is '{$withdrawal->status}'.");
            }

            $history = $this->appendHistoryEntry(
                $this->resolveHistory($withdrawal),
                'approved',
                'Approved for Payout',
                $admin,
                $adminNote,
                null,
                $decisionMessage
            );

            $withdrawal->update([
                'status'           => 'approved',
                'admin_note'       => $adminNote,
                'decision_message' => $decisionMessage,
                'history'          => $history,
                'reviewed_by'      => $admin->id,
                'reviewed_at'      => now(),
            ]);

            AuditLogService::log(
                'finance.withdrawal_approved',
                "Admin {$admin->email} approved withdrawal {$withdrawal->reference_id} of ৳{$withdrawal->amount}",
                ['withdrawal_id' => $withdrawal->id, 'admin_id' => $admin->id, 'user_id' => $withdrawal->user_id, 'amount' => $withdrawal->amount]
            );

            Notification::create([
                'user_id'        => $withdrawal->user_id,
                'type'           => 'withdrawal_approved',
                'title'          => 'Withdrawal Approved',
                'message'        => "Your withdrawal request of ৳{$withdrawal->amount} (Ref: {$withdrawal->reference_id}) has been approved and queued for payout.",
                'reference_type' => WithdrawalRequest::class,
                'reference_id'   => $withdrawal->id,
            ]);

            $fresh = $withdrawal->fresh(['user', 'withdrawalMethod', 'reviewer']);
            return $this->enrichForAdmin($fresh);
        });
    }

    /**
     * Stage 2: Approved -> Processing (external payout transfer initiated).
     */
    public function processWithdrawal(int $id, User $admin, ?string $payoutReference = null, ?string $adminNote = null, ?string $decisionMessage = null): WithdrawalRequest
    {
        return DB::transaction(function () use ($id, $admin, $payoutReference, $adminNote, $decisionMessage) {
            $withdrawal = WithdrawalRequest::lockForUpdate()->with(['user', 'withdrawalMethod'])->findOrFail($id);

            if ($withdrawal->status !== 'approved') {
                throw new RuntimeException("Only approved withdrawals can transition to Processing (current status: '{$withdrawal->status}').");
            }

            $history = $this->appendHistoryEntry(
                $this->resolveHistory($withdrawal),
                'processing',
                'Payout Processing Initiated',
                $admin,
                $adminNote,
                $payoutReference,
                $decisionMessage
            );

            $withdrawal->update([
                'status'           => 'processing',
                'payout_reference' => $payoutReference ?: $withdrawal->payout_reference,
                'admin_note'       => $adminNote ?? $withdrawal->admin_note,
                'decision_message' => $decisionMessage ?? $withdrawal->decision_message,
                'history'          => $history,
                'reviewed_by'      => $admin->id,
                'processed_at'     => now(),
            ]);

            AuditLogService::log(
                'finance.withdrawal_processing',
                "Admin {$admin->email} initiated payout processing for {$withdrawal->reference_id}",
                ['withdrawal_id' => $withdrawal->id, 'admin_id' => $admin->id, 'payout_reference' => $payoutReference]
            );

            Notification::create([
                'user_id'        => $withdrawal->user_id,
                'type'           => 'withdrawal_processing',
                'title'          => 'Withdrawal Processing',
                'message'        => "Your withdrawal {$withdrawal->reference_id} (Net: ৳{$withdrawal->net_amount}) is currently being transferred to your account.",
                'reference_type' => WithdrawalRequest::class,
                'reference_id'   => $withdrawal->id,
            ]);

            $fresh = $withdrawal->fresh(['user', 'withdrawalMethod', 'reviewer']);
            return $this->enrichForAdmin($fresh);
        });
    }

    /**
     * Stage 3: Approved/Processing -> Completed (requires manual payout_reference + 4-item verification checklist).
     */
    public function completeWithdrawal(
        int $id,
        User $admin,
        string $payoutReference,
        array $checklist,
        ?string $adminNote = null,
        ?string $decisionMessage = null
    ): WithdrawalRequest {
        $requiredKeys = ['recipient_verified', 'amount_verified', 'reference_recorded', 'payment_confirmed'];
        foreach ($requiredKeys as $key) {
            if (empty($checklist[$key])) {
                throw new RuntimeException("All four payout verification checklist items must be confirmed before marking Completed.");
            }
        }

        $cleanRef = trim($payoutReference);
        if ($cleanRef === '') {
            throw new RuntimeException("A valid payout transaction reference is required to complete this withdrawal.");
        }

        return DB::transaction(function () use ($id, $admin, $cleanRef, $checklist, $adminNote, $decisionMessage) {
            $withdrawal = WithdrawalRequest::lockForUpdate()->with(['user', 'withdrawalMethod'])->findOrFail($id);

            if (!in_array($withdrawal->status, ['approved', 'processing'], true)) {
                throw new RuntimeException("Withdrawal must be Approved or Processing before it can be completed (current status: '{$withdrawal->status}').");
            }

            $normalizedChecklist = [
                'recipient_verified' => true,
                'amount_verified'    => true,
                'reference_recorded' => true,
                'payment_confirmed'  => true,
                'confirmed_by'       => $admin->id,
                'confirmed_at'       => now()->toIso8601String(),
            ];

            $history = $this->appendHistoryEntry(
                $this->resolveHistory($withdrawal),
                'completed',
                'Payout Verified & Completed',
                $admin,
                $adminNote,
                $cleanRef,
                $decisionMessage
            );

            $withdrawal->update([
                'status'                 => 'completed',
                'payout_reference'       => $cleanRef,
                'verification_checklist' => $normalizedChecklist,
                'admin_note'             => $adminNote ?? $withdrawal->admin_note,
                'decision_message'       => $decisionMessage ?? $withdrawal->decision_message,
                'history'                => $history,
                'reviewed_by'            => $withdrawal->reviewed_by ?: $admin->id,
                'processed_at'           => now(),
            ]);

            AuditLogService::log(
                'finance.withdrawal_completed',
                "Admin {$admin->email} completed payout for {$withdrawal->reference_id} (Payout Ref: {$cleanRef})",
                ['withdrawal_id' => $withdrawal->id, 'admin_id' => $admin->id, 'user_id' => $withdrawal->user_id, 'payout_reference' => $cleanRef]
            );

            $notifMsg = "Your withdrawal {$withdrawal->reference_id} (Net: ৳{$withdrawal->net_amount}) has been completed. Payout Ref: {$cleanRef}.";
            if ($decisionMessage) {
                $notifMsg .= " {$decisionMessage}";
            }

            Notification::create([
                'user_id'        => $withdrawal->user_id,
                'type'           => 'withdrawal_completed',
                'title'          => 'Withdrawal Completed',
                'message'        => $notifMsg,
                'reference_type' => WithdrawalRequest::class,
                'reference_id'   => $withdrawal->id,
            ]);

            $fresh = $withdrawal->fresh(['user', 'withdrawalMethod', 'reviewer']);
            return $this->enrichForAdmin($fresh);
        });
    }

    /**
     * Reject a withdrawal request (from Pending/Approved/Processing) and atomically refund funds ONCE.
     */
    public function rejectWithdrawal(int $id, User $admin, string $adminNote, ?string $decisionMessage = null): WithdrawalRequest
    {
        return DB::transaction(function () use ($id, $admin, $adminNote, $decisionMessage) {
            $withdrawal = WithdrawalRequest::lockForUpdate()->with(['user', 'withdrawalMethod'])->findOrFail($id);

            if (!in_array($withdrawal->status, ['pending', 'approved', 'processing'], true)) {
                throw new RuntimeException("Cannot reject withdrawal because current status is '{$withdrawal->status}'.");
            }

            $cleanAmount = DecimalSafeMath::canonicalize($withdrawal->amount, 2);

            $history = $this->appendHistoryEntry(
                $this->resolveHistory($withdrawal),
                'rejected',
                'Withdrawal Rejected & Funds Refunded',
                $admin,
                $adminNote,
                null,
                $decisionMessage
            );

            $withdrawal->update([
                'status'           => 'rejected',
                'admin_note'       => $adminNote,
                'decision_message' => $decisionMessage,
                'history'          => $history,
                'reviewed_by'      => $admin->id,
                'reviewed_at'      => now(),
            ]);

            AuditLogService::log(
                'finance.withdrawal_rejected',
                "Admin {$admin->email} rejected withdrawal {$withdrawal->reference_id} of ৳{$cleanAmount}. Reason: {$adminNote}",
                ['withdrawal_id' => $withdrawal->id, 'admin_id' => $admin->id, 'user_id' => $withdrawal->user_id, 'amount' => $cleanAmount, 'reason' => $adminNote]
            );

            $this->refundReservedBalanceOnce(
                $withdrawal,
                'withdrawal_rejected',
                "Withdrawal rejected - funds refunded: {$withdrawal->reference_id}"
            );

            $reasonOut = $decisionMessage ?: $adminNote;
            Notification::create([
                'user_id'        => $withdrawal->user_id,
                'type'           => 'withdrawal_rejected',
                'title'          => 'Withdrawal Rejected',
                'message'        => "Your withdrawal request of ৳{$cleanAmount} (Ref: {$withdrawal->reference_id}) was rejected. Funds have been refunded to your wallet. Reason: {$reasonOut}",
                'reference_type' => WithdrawalRequest::class,
                'reference_id'   => $withdrawal->id,
            ]);

            $fresh = $withdrawal->fresh(['user', 'withdrawalMethod', 'reviewer']);
            return $this->enrichForAdmin($fresh);
        });
    }

    /**
     * Mark an Approved/Processing payout as Failed and atomically refund reserved funds ONCE.
     */
    public function failWithdrawal(int $id, User $admin, string $adminNote, ?string $decisionMessage = null): WithdrawalRequest
    {
        return DB::transaction(function () use ($id, $admin, $adminNote, $decisionMessage) {
            $withdrawal = WithdrawalRequest::lockForUpdate()->with(['user', 'withdrawalMethod'])->findOrFail($id);

            if (!in_array($withdrawal->status, ['approved', 'processing'], true)) {
                throw new RuntimeException("Only approved or processing withdrawals can be marked Failed (current status: '{$withdrawal->status}').");
            }

            $cleanAmount = DecimalSafeMath::canonicalize($withdrawal->amount, 2);

            $history = $this->appendHistoryEntry(
                $this->resolveHistory($withdrawal),
                'failed',
                'Payout Failed & Funds Refunded',
                $admin,
                $adminNote,
                $withdrawal->payout_reference,
                $decisionMessage
            );

            $withdrawal->update([
                'status'           => 'failed',
                'admin_note'       => $adminNote,
                'decision_message' => $decisionMessage,
                'history'          => $history,
                'reviewed_by'      => $admin->id,
                'processed_at'     => now(),
            ]);

            AuditLogService::log(
                'finance.withdrawal_failed',
                "Admin {$admin->email} marked withdrawal {$withdrawal->reference_id} failed & refunded ৳{$cleanAmount}. Reason: {$adminNote}",
                ['withdrawal_id' => $withdrawal->id, 'admin_id' => $admin->id, 'user_id' => $withdrawal->user_id, 'amount' => $cleanAmount, 'reason' => $adminNote]
            );

            $this->refundReservedBalanceOnce(
                $withdrawal,
                'withdrawal_failed',
                "Withdrawal failed - funds refunded: {$withdrawal->reference_id}"
            );

            $reasonOut = $decisionMessage ?: $adminNote;
            Notification::create([
                'user_id'        => $withdrawal->user_id,
                'type'           => 'withdrawal_failed',
                'title'          => 'Withdrawal Failed & Refunded',
                'message'        => "Your withdrawal payout of ৳{$cleanAmount} (Ref: {$withdrawal->reference_id}) could not be completed and funds have been returned to your wallet. Details: {$reasonOut}",
                'reference_type' => WithdrawalRequest::class,
                'reference_id'   => $withdrawal->id,
            ]);

            $fresh = $withdrawal->fresh(['user', 'withdrawalMethod', 'reviewer']);
            return $this->enrichForAdmin($fresh);
        });
    }
}
