<?php

namespace App\Http\Controllers;

use App\Models\Conversation;
use App\Models\Deal;
use App\Models\Deposit;
use App\Models\Notification;
use App\Models\Report;
use App\Models\Review;
use App\Models\SupportTicket;
use App\Models\Transaction;
use App\Models\User;
use App\Models\UserAdminNote;
use App\Models\WithdrawalRequest;
use App\Services\AdminFinancialService;
use App\Services\AuditLogService;
use App\Services\WalletService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class UserController extends Controller
{
    public function __construct(
        protected WalletService $walletService,
        protected AdminFinancialService $financialService
    ) {}

    /**
     * Get user reviews (Public / Customer Facing endpoint).
     * Preserves: resources/js/api/userAndSupport.js: getUserReviews(userId)
     */
    public function reviews(Request $request, User $user): JsonResponse
    {
        $roleFilter = (string) $request->query('role', 'all');
        $page = (int) $request->query('page', 1);
        $perPage = (int) $request->query('per_page', 10);

        $data = PublicProfileController::buildPublicProfileData($user, $roleFilter, $page, $perPage);

        return response()->json([
            'success'          => true,
            'user'             => [
                'id'                  => $user->id,
                'name'                => $user->display_name ?: $user->name,
                'username'            => $user->username,
                'verification_status' => $user->verification_status,
            ],
            'reviews'          => $data['reviews'],
            'rating_breakdown' => $data['rating_breakdown'],
            'review_counts'    => $data['review_counts'],
            'overall_rating'   => $data['overall_rating'],
            'total_reviews'    => $data['total_reviews'],
            'reviews_meta'     => $data['reviews_meta'],
        ]);
    }

    /**
     * Compute real deal counts grouped by user_id in O(1) queries (no N+1).
     */
    protected function buildDealStatsMap(): array
    {
        $deals = Deal::get(['id', 'initiator_id', 'counterparty_id', 'initiator_role', 'status']);
        $stats = [];

        $initEntry = fn () => ['total' => 0, 'ongoing' => 0, 'completed' => 0, 'disputed' => 0, 'as_buyer' => 0, 'as_seller' => 0];
        $ongoingStatuses = ['awaiting_acceptance', 'accepted', 'funded', 'in_progress', 'delivered', 'extension_requested'];

        foreach ($deals as $d) {
            foreach (['initiator' => $d->initiator_id, 'counterparty' => $d->counterparty_id] as $roleKey => $uid) {
                if (!$uid) {
                    continue;
                }
                if (!isset($stats[$uid])) {
                    $stats[$uid] = $initEntry();
                }
                $stats[$uid]['total']++;
                if (in_array($d->status, $ongoingStatuses, true)) {
                    $stats[$uid]['ongoing']++;
                }
                if ($d->status === 'completed') {
                    $stats[$uid]['completed']++;
                }
                if ($d->status === 'disputed') {
                    $stats[$uid]['disputed']++;
                }
                $isBuyer = ($roleKey === 'initiator' && $d->initiator_role === 'buyer')
                    || ($roleKey === 'counterparty' && $d->initiator_role === 'seller');
                if ($isBuyer) {
                    $stats[$uid]['as_buyer']++;
                } else {
                    $stats[$uid]['as_seller']++;
                }
            }
        }

        return $stats;
    }

    /**
     * Admin: Paginated, filterable User Directory + live KYC & account summary cards.
     */
    public function index(Request $request): JsonResponse
    {
        $summary = [
            'total_users'       => User::count(),
            'active_users'      => User::whereRaw("LOWER(COALESCE(status, 'Active')) = 'active'")->count(),
            'suspended_users'   => User::whereRaw("LOWER(COALESCE(status, '')) = 'suspended'")->count(),
            'banned_users'      => User::whereRaw("LOWER(COALESCE(status, '')) = 'banned'")->count(),
            'verified_users'    => User::where('verification_status', 'VERIFIED')->count(),
            'pending_kyc'       => User::where('verification_status', 'PENDING')->count(),
            'rejected_kyc'      => User::where('verification_status', 'REJECTED')->count(),
            'unverified_users'  => User::where(fn ($q) => $q->whereNull('verification_status')->orWhereIn('verification_status', ['NOT_VERIFIED', 'UNVERIFIED']))->count(),
            'new_registrations' => User::where('created_at', '>=', now()->subDays(30))->count(),
        ];

        $query = User::query();

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('display_name', 'like', "%{$search}%")
                    ->orWhere('username', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%")
                    ->orWhere('user_id_string', 'like', "%{$search}%");
                if (ctype_digit($search)) {
                    $q->orWhere('id', (int) $search);
                }
            });
        }

        $statusFilter = trim((string) $request->query('status', 'All'));
        if ($statusFilter !== '' && strtolower($statusFilter) !== 'all') {
            $query->whereRaw('LOWER(status) = ?', [strtolower($statusFilter)]);
        }

        $kycFilter = trim((string) $request->query('kyc_status', 'All'));
        if ($kycFilter !== '' && strtolower($kycFilter) !== 'all') {
            $upperKyc = strtoupper($kycFilter);
            if ($upperKyc === 'UNVERIFIED' || $upperKyc === 'NOT_VERIFIED') {
                $query->where(fn ($q) => $q->whereNull('verification_status')->orWhereIn('verification_status', ['NOT_VERIFIED', 'UNVERIFIED']));
            } else {
                $query->where('verification_status', $upperKyc);
            }
        }

        $roleFilter = trim((string) $request->query('role', 'All'));
        if ($roleFilter !== '' && strtolower($roleFilter) !== 'all') {
            if (strtolower($roleFilter) === 'staff') {
                $query->whereRaw("LOWER(COALESCE(role, 'user')) != 'user'");
            } else {
                $query->whereRaw('LOWER(role) = ?', [strtolower($roleFilter)]);
            }
        }

        $reg = trim((string) $request->query('registration', 'all'));
        if ($reg === 'today') {
            $query->whereDate('created_at', now()->toDateString());
        } elseif ($reg === '7d') {
            $query->where('created_at', '>=', now()->subDays(7));
        } elseif ($reg === '30d') {
            $query->where('created_at', '>=', now()->subDays(30));
        } elseif ($reg === '90d') {
            $query->where('created_at', '>=', now()->subDays(90));
        } elseif ($reg === 'custom') {
            if ($df = $request->query('date_from')) {
                $query->whereDate('created_at', '>=', $df);
            }
            if ($dt = $request->query('date_to')) {
                $query->whereDate('created_at', '<=', $dt);
            }
        }

        if ($request->filled('min_balance') && is_numeric($request->query('min_balance'))) {
            $query->where('wallet_balance', '>=', (float) $request->query('min_balance'));
        }
        if ($request->filled('max_balance') && is_numeric($request->query('max_balance'))) {
            $query->where('wallet_balance', '<=', (float) $request->query('max_balance'));
        }

        $sort = (string) $request->query('sort', 'newest');
        match ($sort) {
            'oldest'          => $query->orderBy('created_at', 'asc'),
            'highest_balance' => $query->orderByDesc('wallet_balance'),
            'name_asc'        => $query->orderBy('name', 'asc'),
            default           => $query->orderByDesc('created_at'),
        };

        $dealStatsMap = $this->buildDealStatsMap();
        $withDeals = strtolower(trim((string) $request->query('with_deals', 'all')));
        $userType = strtolower(trim((string) $request->query('user_type', 'all')));
        $minCompletion = $request->filled('min_completion') ? (int) $request->query('min_completion') : null;

        // Apply deal-relationship / user-type / completion filters smoothly before paginating
        $matchingUsers = $query->get()->map(function (User $u) use ($dealStatsMap) {
            $ds = $dealStatsMap[$u->id] ?? ['total' => 0, 'ongoing' => 0, 'completed' => 0, 'disputed' => 0, 'as_buyer' => 0, 'as_seller' => 0];
            $completion = $u->getProfileCompletion();
            $u->setAttribute('deals_stats', $ds);
            $u->setAttribute('total_deals_count', $ds['total']);
            $u->setAttribute('ongoing_deals_count', $ds['ongoing']);
            $u->setAttribute('completed_deals_count', $ds['completed']);
            $u->setAttribute('disputed_deals_count', $ds['disputed']);
            $u->setAttribute('profile_completion', $completion['percentage']);
            return $u;
        })->filter(function (User $u) use ($withDeals, $userType, $minCompletion) {
            $ds = $u->getAttribute('deals_stats');
            if ($withDeals === 'ongoing' && $ds['ongoing'] === 0) return false;
            if ($withDeals === 'completed' && $ds['completed'] === 0) return false;
            if ($withDeals === 'disputed' && $ds['disputed'] === 0) return false;
            if ($withDeals === 'flagged' && strtolower((string) $u->status) === 'active' && $ds['disputed'] === 0) return false;
            if ($withDeals === 'none' && $ds['total'] > 0) return false;

            if ($userType === 'buyer' && $ds['as_buyer'] === 0) return false;
            if ($userType === 'seller' && $ds['as_seller'] === 0) return false;
            if ($userType === 'staff' && !$u->isStaff()) return false;
            if ($userType === 'regular' && $u->isStaff()) return false;

            if ($minCompletion !== null && (int) $u->getAttribute('profile_completion') < $minCompletion) return false;

            return true;
        });

        if ($sort === 'most_deals') {
            $matchingUsers = $matchingUsers->sortByDesc('total_deals_count');
        }

        $matchingValues = $matchingUsers->values();

        // Preserve full array for non-paginated explicit callers, paginate cleanly otherwise
        $perPage = (int) $request->query('per_page', 10);
        if ($request->boolean('all')) {
            $items = $matchingValues->all();
            $pagination = ['total' => count($items), 'per_page' => count($items) ?: 10, 'current_page' => 1, 'last_page' => 1];
        } else {
            $perPage = min(100, max(5, $perPage));
            $page = max(1, (int) $request->query('page', 1));
            $total = $matchingValues->count();
            $items = $matchingValues->slice(($page - 1) * $perPage, $perPage)->values()->all();
            $pagination = [
                'total'        => $total,
                'per_page'     => $perPage,
                'current_page' => $page,
                'last_page'    => max(1, (int) ceil($total / $perPage)),
            ];
        }

        return response()->json([
            'success'    => true,
            'users'      => $items,
            'summary'    => $summary,
            'pagination' => $pagination,
        ]);
    }

    /**
     * Admin: Complete Individual User Profile Workspace data.
     */
    public function show(Request $request, User $user): JsonResponse
    {
        $actor = $request->user();
        $canViewKycDoc = $actor && ($actor->isAdmin() || $actor->hasRole('co-admin', 'co_admin'));
        $canViewComms = $actor && ($actor->isAdmin() || $actor->hasRole('co-admin', 'co_admin', 'support', 'support-team'));

        $completion = $user->getProfileCompletion();

        // Financial data synchronized with Wallet + Master Ledger
        $transactions = Transaction::where('user_id', $user->id)
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(100)
            ->get()
            ->map(function (Transaction $tx) {
                $isCredit = $this->financialService->isCreditType((string) $tx->type);
                return [
                    'id'             => $tx->id,
                    'txn_code'       => 'TXN-' . str_pad((string) $tx->id, 6, '0', STR_PAD_LEFT),
                    'type'           => $tx->type,
                    'direction'      => $isCredit ? 'credit' : 'debit',
                    'amount'         => number_format(abs((float) $tx->amount), 2, '.', ''),
                    'balance_before' => $tx->balance_before,
                    'balance_after'  => $tx->balance_after,
                    'description'    => $tx->description,
                    'created_at'     => $tx->created_at?->toIso8601String(),
                ];
            })->all();

        $deposits = Deposit::where('user_id', $user->id)->orderByDesc('created_at')->limit(50)->get();
        $withdrawals = WithdrawalRequest::with('withdrawalMethod')->where('user_id', $user->id)->orderByDesc('created_at')->limit(50)->get();

        // Escrow locked on active deals where this user is buyer
        $userDeals = Deal::with(['initiator:id,name,username,user_id_string', 'counterparty:id,name,username,user_id_string'])
            ->where(fn ($q) => $q->where('initiator_id', $user->id)->orWhere('counterparty_id', $user->id))
            ->orderByDesc('created_at')
            ->get();

        $ongoingStatuses = ['awaiting_acceptance', 'accepted', 'funded', 'in_progress', 'delivered', 'extension_requested'];
        $escrowLockedBalance = (float) $userDeals->filter(function (Deal $d) use ($user) {
            if (!in_array($d->status, ['funded', 'in_progress', 'delivered', 'disputed'], true)) {
                return false;
            }
            $isBuyer = ($d->initiator_id === $user->id && $d->initiator_role === 'buyer')
                || ($d->counterparty_id === $user->id && $d->initiator_role === 'seller');
            return $isBuyer;
        })->sum('amount');

        $reservedBalance = (float) $withdrawals->whereIn('status', ['pending', 'approved', 'processing'])->sum('amount');

        $totalDepositsApproved = (float) $deposits->where('status', 'approved')->sum('amount');
        $totalWithdrawalsPaid = (float) $withdrawals->where('status', 'completed')->sum('amount');
        $totalRefunds = (float) collect($transactions)->filter(fn ($t) => str_contains(strtolower($t['type']), 'refund'))->sum('amount');
        $totalCredits = (float) collect($transactions)->where('direction', 'credit')->sum('amount');
        $totalDebits = (float) collect($transactions)->where('direction', 'debit')->sum('amount');

        // Communications summary (role-gated)
        $conversations = [];
        $supportTickets = [];
        if ($canViewComms) {
            $convIds = DB::table('conversation_participants')->where('user_id', $user->id)->pluck('conversation_id')->all();
            if (!empty($convIds)) {
                $conversations = Conversation::with(['participants.user:id,name,username,email', 'latestMessage'])
                    ->withCount('messages')
                    ->whereIn('id', $convIds)
                    ->orderByDesc('updated_at')
                    ->limit(30)
                    ->get();
            }
            $supportTickets = SupportTicket::where('user_id', $user->id)->orderByDesc('created_at')->limit(25)->get();
        }

        // Reviews & Reports
        $reviewsReceived = Review::with(['reviewer:id,name,username,user_id_string', 'deal:id,deal_id,title'])
            ->where('reviewee_id', $user->id)->orderByDesc('created_at')->get();
        $reviewsGiven = Review::with(['reviewee:id,name,username,user_id_string', 'deal:id,deal_id,title'])
            ->where('reviewer_id', $user->id)->orderByDesc('created_at')->get();

        $userDealIds = $userDeals->pluck('id')->all();
        $reportsSubmitted = Report::with('deal:id,deal_id,title')->where('reported_by', $user->id)->orderByDesc('created_at')->get();
        $reportsAgainst = !empty($userDealIds)
            ? Report::with(['deal:id,deal_id,title', 'reporter:id,name,email'])->whereIn('deal_id', $userDealIds)->where('reported_by', '!=', $user->id)->orderByDesc('created_at')->get()
            : collect();

        // Activity & Security Timeline from audit.log + authoritative timestamps
        $auditEvents = $this->readUserAuditEvents($user);

        // Private Internal Notes (admin-only)
        $adminNotes = UserAdminNote::with('admin:id,name,email,role')
            ->where('user_id', $user->id)
            ->orderByDesc('created_at')
            ->get();

        $verifier = $user->verified_by ? User::find($user->verified_by, ['id', 'name', 'email']) : null;

        return response()->json([
            'success' => true,
            'user'    => array_merge($user->toArray(), [
                'completion'          => $completion,
                'email_verified'      => !empty($user->email_verified_at),
                'phone_verified'      => !empty($user->phone_verified_at),
                'two_factor_enabled'  => $user->hasTwoFactorEnabled(),
                'kyc_document_path'   => $canViewKycDoc ? $user->kyc_document_path : null,
                'nid_number'          => $canViewKycDoc ? $user->nid_number : ($user->nid_number ? '••••••••' : null),
            ]),
            'financial' => [
                'available_balance'   => number_format((float) $user->wallet_balance, 2, '.', ''),
                'reserved_balance'    => number_format($reservedBalance, 2, '.', ''),
                'escrow_balance'      => number_format($escrowLockedBalance, 2, '.', ''),
                'pending_deposits'    => number_format((float) $deposits->where('status', 'pending')->sum('amount'), 2, '.', ''),
                'total_deposits'      => number_format($totalDepositsApproved, 2, '.', ''),
                'total_withdrawals'   => number_format($totalWithdrawalsPaid, 2, '.', ''),
                'total_refunds'       => number_format($totalRefunds, 2, '.', ''),
                'total_credits'       => number_format($totalCredits, 2, '.', ''),
                'total_debits'        => number_format($totalDebits, 2, '.', ''),
                'recent_transactions' => $transactions,
                'deposits'            => $deposits,
                'withdrawals'         => $withdrawals,
            ],
            'deals' => [
                'stats' => [
                    'total'       => $userDeals->count(),
                    'ongoing'     => $userDeals->whereIn('status', $ongoingStatuses)->count(),
                    'completed'   => $userDeals->where('status', 'completed')->count(),
                    'cancelled'   => $userDeals->whereIn('status', ['cancelled', 'declined'])->count(),
                    'disputed'    => $userDeals->where('status', 'disputed')->count(),
                    'total_value' => number_format((float) $userDeals->sum('amount'), 2, '.', ''),
                ],
                'items' => $userDeals->take(50)->values(),
            ],
            'communications' => [
                'permitted'       => $canViewComms,
                'conversations'   => $conversations,
                'support_tickets' => $supportTickets,
            ],
            'reviews_reports' => [
                'reviews_received'  => $reviewsReceived,
                'reviews_given'     => $reviewsGiven,
                'reports_submitted' => $reportsSubmitted,
                'reports_against'   => $reportsAgainst,
            ],
            'kyc' => [
                'status'              => $user->verification_status ?: 'NOT_VERIFIED',
                'submitted_at'        => $user->verification_updated_at?->toIso8601String(),
                'verified_at'         => $user->verified_at?->toIso8601String(),
                'verified_by'         => $verifier,
                'id_type'             => $user->id_type,
                'nid_number'          => $canViewKycDoc ? $user->nid_number : null,
                'verification_note'   => $user->verification_note,
                'rejection_reason'    => $user->rejection_reason,
                'has_document'        => !empty($user->kyc_document_path),
                'document_stream_url' => ($canViewKycDoc && !empty($user->kyc_document_path)) ? "/api/private/kyc/{$user->id}" : null,
                'history'             => is_array($user->verification_history) ? $user->verification_history : [],
                'can_review'          => $canViewKycDoc,
            ],
            'activity_security' => [
                'last_login_at'      => $user->last_login_at,
                'last_login_ip'      => $user->last_login_ip,
                'two_factor_enabled' => $user->hasTwoFactorEnabled(),
                'suspended_at'       => $user->suspended_at,
                'suspension_reason'  => $user->suspension_reason,
                'banned_at'          => $user->banned_at,
                'ban_reason'         => $user->ban_reason,
                'audit_events'       => $auditEvents,
            ],
            'admin_notes' => $adminNotes,
        ]);
    }

    protected function readUserAuditEvents(User $user): array
    {
        $logPath = storage_path('logs/audit.log');
        if (!file_exists($logPath)) {
            return [];
        }

        $lines = @file($logPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if (!$lines) {
            return [];
        }

        $targetUserId = $user->id;
        $userCreatedAt = $user->created_at;
        $matched = [];
        foreach (array_reverse(array_slice($lines, -1000)) as $line) {
            $entry = json_decode($line, true);
            if (!is_array($entry)) {
                continue;
            }
            if ($userCreatedAt && !empty($entry['timestamp'])) {
                try {
                    if (\Carbon\Carbon::parse($entry['timestamp'])->lt($userCreatedAt->copy()->subSeconds(5))) {
                        continue;
                    }
                } catch (\Throwable $e) {
                }
            }
            $details = is_array($entry['details'] ?? null) ? $entry['details'] : [];
            $isTarget = (int) ($details['user_id'] ?? 0) === $targetUserId
                || (int) ($details['target_user_id'] ?? 0) === $targetUserId
                || (int) ($entry['staff_id'] ?? 0) === $targetUserId;
            if ($isTarget) {
                $matched[] = $entry;
                if (count($matched) >= 35) {
                    break;
                }
            }
        }

        return $matched;
    }

    /**
     * Admin: Edit user personal details safely without touching wallet_balance or bypassing KYC.
     */
    public function updateProfile(Request $request, User $user): JsonResponse
    {
        $authUser = $request->user();
        if ($user->isAdmin() && !$authUser->isAdmin()) {
            return response()->json(['success' => false, 'message' => 'Only primary administrators can edit root admin profiles.'], 403);
        }

        $validated = $request->validate([
            'name'          => 'sometimes|required|string|max:255',
            'display_name'  => 'nullable|string|max:255',
            'username'      => ['sometimes', 'nullable', 'string', 'min:3', 'max:100', 'regex:/^[a-z0-9._-]+$/', Rule::unique('users', 'username')->ignore($user->id)],
            'email'         => ['sometimes', 'required', 'email', 'max:255', Rule::unique('users', 'email')->ignore($user->id)],
            'phone'         => ['nullable', 'string', 'max:50', Rule::unique('users', 'phone')->ignore($user->id)],
            'date_of_birth' => 'nullable|date|before:today',
            'country'       => 'nullable|string|max:100',
            'city'          => 'nullable|string|max:100',
            'address'       => 'nullable|string|max:500',
            'headline'      => 'nullable|string|max:255',
            'bio'           => 'nullable|string|max:3000',
            'gender'        => 'nullable|string|max:50',
        ]);

        // Protect identity integrity: changing email/phone clears verified timestamp; changing legal name/DOB on VERIFIED resets KYC cleanly
        $legalChanged = false;
        if (isset($validated['email']) && strtolower($validated['email']) !== strtolower((string) $user->email)) {
            $user->email_verified_at = null;
        }
        if (array_key_exists('phone', $validated) && $validated['phone'] !== $user->phone) {
            $user->phone_verified_at = null;
        }
        if ($user->verification_status === 'VERIFIED') {
            if (isset($validated['name']) && trim($validated['name']) !== trim((string) $user->name)) {
                $legalChanged = true;
            }
            if (isset($validated['date_of_birth']) && optional($user->date_of_birth)->format('Y-m-d') !== $validated['date_of_birth']) {
                $legalChanged = true;
            }
        }

        $user->fill($validated);
        if ($legalChanged) {
            $user->verification_status = 'NOT_VERIFIED';
            $user->verified_at = null;
            $history = is_array($user->verification_history) ? $user->verification_history : [];
            $history[] = [
                'action'      => 'identity_reset',
                'from_status' => 'VERIFIED',
                'status'      => 'NOT_VERIFIED',
                'actor_id'    => $authUser->id,
                'actor_name'  => $authUser->name,
                'reason'      => 'Verified legal identity fields modified by administrator.',
                'timestamp'   => now()->toIso8601String(),
            ];
            $user->verification_history = $history;
        }
        $user->save();

        AuditLogService::log(
            'admin.user_profile_updated',
            "Admin {$authUser->email} updated profile fields of user #{$user->id} ({$user->email})",
            ['admin_id' => $authUser->id, 'target_user_id' => $user->id, 'identity_reset' => $legalChanged]
        );

        return response()->json([
            'success' => true,
            'message' => $legalChanged
                ? 'Profile updated. Because verified legal identity changed, KYC status was reset to NOT_VERIFIED.'
                : 'User profile updated cleanly.',
            'user'    => $user->fresh(),
        ]);
    }

    /**
     * Admin: Suspend, Ban, Deactivate or Reactivate account with reason, notifications & session enforcement.
     */
    public function updateStatus(Request $request, User $user): JsonResponse
    {
        $authUser = $request->user();

        if ($user->isAdmin() && !$authUser->isAdmin()) {
            AuditLogService::log(
                'rbac.privilege_escalation_blocked',
                "User {$authUser->id} ({$authUser->role}) attempted to modify root admin user {$user->id}",
                ['actor_id' => $authUser->id, 'target_user_id' => $user->id],
                'warning'
            );
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized. Only primary administrators can modify root admin accounts.',
            ], 403);
        }

        $validated = $request->validate([
            'status' => 'required|string|in:Active,active,Inactive,inactive,Suspended,suspended,Banned,banned',
            'reason' => 'nullable|string|max:500',
        ]);

        $normalized = ucfirst(strtolower($validated['status']));
        $reason = trim((string) ($validated['reason'] ?? ''));

        if (in_array($normalized, ['Suspended', 'Banned'], true) && $reason === '') {
            return response()->json([
                'success' => false,
                'message' => "A clear administrative reason is required when setting status to {$normalized}.",
            ], 422);
        }

        if ($user->id === $authUser->id && $normalized !== 'Active') {
            return response()->json([
                'success' => false,
                'message' => 'You cannot suspend, ban, or deactivate your own administrative account.',
            ], 422);
        }

        $prevStatus = $user->status;
        $user->status = $normalized;

        if ($normalized === 'Suspended') {
            $user->suspended_at = now();
            $user->suspension_reason = $reason;
        } elseif ($normalized === 'Banned') {
            $user->banned_at = now();
            $user->ban_reason = $reason;
        } elseif ($normalized === 'Active') {
            $user->suspended_at = null;
            $user->banned_at = null;
        }
        $user->save();

        // Notify user persistently
        $notifTitle = match ($normalized) {
            'Suspended' => 'Account Suspended',
            'Banned'    => 'Account Permanently Restricted',
            'Active'    => 'Account Reactivated',
            default     => 'Account Status Updated',
        };
        $notifMsg = match ($normalized) {
            'Suspended' => "Your MigratePay account has been suspended. Reason: {$reason}. Outstanding deals and funds remain preserved safely.",
            'Banned'    => "Your MigratePay account has been banned. Reason: {$reason}. Contact compliance support for inquiries.",
            'Active'    => 'Your MigratePay account access has been restored by an administrator.' . ($reason ? " Note: {$reason}" : ''),
            default     => "Your account status changed from {$prevStatus} to {$normalized}.",
        };
        Notification::create([
            'user_id' => $user->id,
            'type'    => 'account_' . strtolower($normalized),
            'title'   => $notifTitle,
            'message' => $notifMsg,
        ]);

        AuditLogService::log(
            'admin.user_status_updated',
            "Admin {$authUser->email} changed user #{$user->id} ({$user->email}) from {$prevStatus} to {$normalized}. Reason: {$reason}",
            ['admin_id' => $authUser->id, 'target_user_id' => $user->id, 'status' => $normalized, 'reason' => $reason]
        );

        return response()->json([
            'success' => true,
            'message' => "User status updated to {$normalized}.",
            'user'    => $user->fresh(),
        ]);
    }

    /**
     * Admin: Concurrency-safe KYC Verification Decision (Approve / Reject / Pending) with Audit History & Notification.
     */
    public function updateVerification(Request $request, User $user): JsonResponse
    {
        $authUser = $request->user();

        if ($user->isAdmin() && !$authUser->isAdmin()) {
            AuditLogService::log(
                'rbac.privilege_escalation_blocked',
                "User {$authUser->id} ({$authUser->role}) attempted to alter verification of root admin user {$user->id}",
                ['actor_id' => $authUser->id, 'target_user_id' => $user->id],
                'warning'
            );
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized. Only primary administrators can alter root admin verification.',
            ], 403);
        }

        $validated = $request->validate([
            'verification_status' => 'required|string|in:VERIFIED,NOT_VERIFIED,REJECTED,PENDING',
            'rejection_reason'    => 'required_if:verification_status,REJECTED|nullable|string|max:1000',
            'decision_message'    => 'nullable|string|max:1000',
        ]);

        try {
            $updated = DB::transaction(function () use ($user, $authUser, $validated) {
                $locked = User::lockForUpdate()->findOrFail($user->id);
                $previousStatus = $locked->verification_status ?: 'NOT_VERIFIED';
                $targetStatus = $validated['verification_status'];

                // Concurrency & duplicate decision protection
                if ($previousStatus === $targetStatus) {
                    throw new \RuntimeException("Verification status is already set to {$targetStatus}. Refresh to see latest review.");
                }
                if (in_array($targetStatus, ['VERIFIED', 'REJECTED'], true) && $previousStatus === 'VERIFIED' && $targetStatus === 'VERIFIED') {
                    throw new \RuntimeException('This account is already Verified.');
                }

                $decisionMsg = trim((string) ($validated['decision_message'] ?? ''));

                $locked->verification_status = $targetStatus;
                if ($targetStatus === 'VERIFIED') {
                    $locked->verified_at = now();
                    $locked->verified_by = $authUser->id;
                    $locked->rejection_reason = null;
                    if ($decisionMsg !== '') {
                        $locked->verification_note = $decisionMsg;
                    }
                } elseif ($targetStatus === 'REJECTED') {
                    $locked->rejection_reason = trim((string) $validated['rejection_reason']);
                    $locked->verified_by = $authUser->id;
                    if ($decisionMsg !== '') {
                        $locked->verification_note = $decisionMsg;
                    }
                }
                $locked->verification_updated_at = now();

                $history = is_array($locked->verification_history) ? $locked->verification_history : [];
                $history[] = [
                    'action'           => match ($targetStatus) {
                        'VERIFIED' => 'approved',
                        'REJECTED' => 'rejected',
                        default    => strtolower($targetStatus),
                    },
                    'from_status'      => $previousStatus,
                    'status'           => $targetStatus,
                    'actor_id'         => $authUser->id,
                    'actor_name'       => $authUser->name,
                    'reason'           => $targetStatus === 'REJECTED' ? $locked->rejection_reason : null,
                    'decision_message' => $decisionMsg ?: null,
                    'timestamp'        => now()->toIso8601String(),
                ];
                $locked->verification_history = $history;
                $locked->save();

                if ($targetStatus === 'VERIFIED') {
                    Notification::create([
                        'user_id' => $locked->id,
                        'type'    => 'verification_approved',
                        'title'   => 'Profile Verification Approved',
                        'message' => 'Congratulations! Your identity verification has been approved.' . ($decisionMsg ? " Message: {$decisionMsg}" : ' Full escrow features are now unlocked.'),
                    ]);
                } elseif ($targetStatus === 'REJECTED') {
                    Notification::create([
                        'user_id' => $locked->id,
                        'type'    => 'verification_rejected',
                        'title'   => 'Profile Verification Rejected',
                        'message' => "Your profile verification request was rejected. Reason: {$locked->rejection_reason}." . ($decisionMsg ? " Note: {$decisionMsg}" : ' Please correct your details and resubmit.'),
                    ]);
                }

                return $locked->fresh();
            });
        } catch (\RuntimeException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }

        AuditLogService::log(
            'admin.user_verification_updated',
            "Admin {$authUser->email} updated verification of user {$user->id} to {$updated->verification_status}",
            ['admin_id' => $authUser->id, 'target_user_id' => $user->id, 'verification_status' => $updated->verification_status]
        );

        return response()->json([
            'success' => true,
            'message' => "User verification status updated to {$updated->verification_status}.",
            'user'    => $updated,
        ]);
    }

    /**
     * Root Admin ONLY: Authorized wallet credit/debit adjustment creating full ledger entry + audit log.
     */
    public function walletAdjustment(Request $request, User $user): JsonResponse
    {
        $actor = $request->user();
        if (!$actor || !$actor->isAdmin()) {
            return response()->json(['success' => false, 'message' => 'Only primary administrators can execute wallet adjustments.'], 403);
        }

        $validated = $request->validate([
            'direction' => 'required|in:credit,debit',
            'amount'    => 'required|numeric|min:0.01|max:5000000',
            'reason'    => 'required|string|min:4|max:500',
        ]);

        try {
            $desc = "Admin adjustment ({$validated['direction']}) by {$actor->name}: {$validated['reason']}";
            if ($validated['direction'] === 'credit') {
                $tx = $this->walletService->credit($user, (string) $validated['amount'], 'admin_adjustment_credit', User::class, $user->id, $desc);
            } else {
                $tx = $this->walletService->debit($user, (string) $validated['amount'], 'admin_adjustment_debit', User::class, $user->id, $desc);
            }

            Notification::create([
                'user_id' => $user->id,
                'type'    => 'wallet_adjustment',
                'title'   => 'Wallet Balance Adjustment',
                'message' => "An authorized administrator {$validated['direction']}ed BDT {$validated['amount']} to your wallet. Reason: {$validated['reason']}",
            ]);

            AuditLogService::log(
                'admin.wallet_adjustment',
                "Root Admin {$actor->email} executed {$validated['direction']} of BDT {$validated['amount']} for user #{$user->id}. Reason: {$validated['reason']}",
                ['target_user_id' => $user->id, 'transaction_id' => $tx->id]
            );

            return response()->json([
                'success'        => true,
                'message'        => 'Wallet adjustment posted to Master Ledger.',
                'wallet_balance' => $this->walletService->getBalance($user->id),
                'transaction'    => $tx,
            ]);
        } catch (\RuntimeException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    /**
     * Admin: Private Internal Note creation (strictly invisible to users).
     */
    public function addNote(Request $request, User $user): JsonResponse
    {
        $validated = $request->validate([
            'note' => 'required|string|min:2|max:2000',
        ]);

        $note = UserAdminNote::create([
            'user_id'  => $user->id,
            'admin_id' => $request->user()->id,
            'note'     => trim($validated['note']),
        ]);

        AuditLogService::log(
            'admin.user_note_added',
            "Staff " . $request->user()->email . " added private internal note on user #{$user->id}",
            ['target_user_id' => $user->id, 'note_id' => $note->id]
        );

        return response()->json([
            'success' => true,
            'note'    => $note->load('admin:id,name,email,role'),
        ], 201);
    }

    /**
     * Admin: Authorized Bulk Actions (suspend, reactivate) with confirmation & audit logging.
     */
    public function bulkAction(Request $request): JsonResponse
    {
        $actor = $request->user();
        $validated = $request->validate([
            'user_ids' => 'required|array|min:1|max:100',
            'user_ids.*' => 'integer|exists:users,id',
            'action'   => 'required|in:suspend,reactivate,ban',
            'reason'   => 'required_unless:action,reactivate|nullable|string|max:500',
        ]);

        $affected = [];
        $skipped = [];

        foreach ($validated['user_ids'] as $uid) {
            $target = User::find($uid);
            if (!$target) continue;
            if ($target->id === $actor->id || ($target->isAdmin() && !$actor->isAdmin())) {
                $skipped[] = $target->email;
                continue;
            }

            $nextStatus = match ($validated['action']) {
                'suspend'    => 'Suspended',
                'ban'        => 'Banned',
                'reactivate' => 'Active',
            };
            $reason = trim((string) ($validated['reason'] ?? 'Bulk administrative action'));
            $target->status = $nextStatus;
            if ($nextStatus === 'Suspended') {
                $target->suspended_at = now();
                $target->suspension_reason = $reason;
            } elseif ($nextStatus === 'Banned') {
                $target->banned_at = now();
                $target->ban_reason = $reason;
            } else {
                $target->suspended_at = null;
                $target->banned_at = null;
            }
            $target->save();

            Notification::create([
                'user_id' => $target->id,
                'type'    => 'account_' . strtolower($nextStatus),
                'title'   => "Account {$nextStatus}",
                'message' => "Your account status was updated to {$nextStatus}. {$reason}",
            ]);

            $affected[] = $target->id;
        }

        AuditLogService::log(
            'admin.users_bulk_action',
            "Admin {$actor->email} executed bulk '{$validated['action']}' on " . count($affected) . " users.",
            ['action' => $validated['action'], 'user_ids' => $affected, 'skipped' => $skipped]
        );

        return response()->json([
            'success'        => true,
            'affected_count' => count($affected),
            'skipped_count'  => count($skipped),
            'message'        => count($affected) . " user(s) updated ({$validated['action']}).",
        ]);
    }

    /**
     * Admin: Export Directory users CSV cleanly.
     */
    public function exportUsers(Request $request): Response
    {
        $ids = $request->query('ids');
        $query = User::orderByDesc('created_at');
        if ($ids) {
            $idArr = array_filter(array_map('intval', explode(',', (string) $ids)));
            if (!empty($idArr)) {
                $query->whereIn('id', $idArr);
            }
        }
        $users = $query->get();
        $dealStats = $this->buildDealStatsMap();

        $csv = fopen('php://temp', 'r+');
        fputcsv($csv, ['User ID', 'Name', 'Username', 'Email', 'Phone', 'Role', 'Status', 'KYC Status', 'Wallet Balance (BDT)', 'Total Deals', 'Completed Deals', 'Joined']);
        foreach ($users as $u) {
            $ds = $dealStats[$u->id] ?? ['total' => 0, 'completed' => 0];
            fputcsv($csv, [
                $u->user_id_string ?: ('USR-' . $u->id),
                $u->name,
                $u->username ?: '-',
                $u->email,
                $u->phone ?: '-',
                $u->role,
                $u->status,
                $u->verification_status,
                $u->wallet_balance,
                $ds['total'],
                $ds['completed'],
                optional($u->created_at)->format('Y-m-d H:i'),
            ]);
        }
        rewind($csv);
        $content = stream_get_contents($csv);
        fclose($csv);

        AuditLogService::log('admin.users_exported', "Admin " . $request->user()?->email . " exported User Directory CSV (" . $users->count() . " rows)");

        return response($content, 200, [
            'Content-Type'        => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="migratepay-user-directory.csv"',
        ]);
    }
}
