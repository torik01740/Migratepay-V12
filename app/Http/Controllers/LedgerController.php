<?php

namespace App\Http\Controllers;

use App\Models\Deal;
use App\Models\Deposit;
use App\Models\Notification as UserNotification;
use App\Models\WithdrawalRequest;
use App\Services\AuditLogService;
use App\Services\LedgerService;
use Barryvdh\DomPDF\Facade\Pdf;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;

class LedgerController extends Controller
{
    public function __construct(
        protected LedgerService $ledgerService
    ) {}

    /**
     * Authenticated user: Paginated, filterable Financial Ledger API.
     */
    public function index(Request $request): JsonResponse
    {
        $user = Auth::user();
        if (!$user) {
            return response()->json(['success' => false, 'message' => 'Unauthenticated.'], 401);
        }

        $validated = $request->validate([
            'category'    => 'nullable|string|in:all,deposits,withdrawals,escrow,fees,credit,credits,debit,debits',
            'status'      => 'nullable|string|in:all,completed,pending,failed,reversed,processing',
            'date_preset' => 'nullable|string|in:all,7d,30d,90d,this_month,custom',
            'date_from'   => 'nullable|date',
            'date_to'     => 'nullable|date',
            'search'      => 'nullable|string|max:120',
            'min_amount'  => 'nullable|numeric|min:0',
            'max_amount'  => 'nullable|numeric|min:0',
            'per_page'    => 'nullable|integer|min:5|max:50',
            'page'        => 'nullable|integer|min:1',
        ]);

        $ledger = $this->ledgerService->queryFilteredLedger($user, $validated, false);

        $perPage = (int) ($validated['per_page'] ?? 10);
        $page = max(1, (int) ($validated['page'] ?? 1));
        $allMatchingDesc = $ledger['rows_desc'];
        $total = $allMatchingDesc->count();
        $slice = $allMatchingDesc->slice(($page - 1) * $perPage, $perPage)->values();

        $paginator = new LengthAwarePaginator(
            $slice,
            $total,
            $perPage,
            $page
        );

        return response()->json([
            'success'           => true,
            'overview'          => $ledger['overview'],
            'counts'            => $ledger['counts'],
            'statement_summary' => $ledger['statement_summary'],
            'date_window'       => [
                'label'     => $ledger['date_window']['label'],
                'date_from' => $ledger['date_window']['date_from'],
                'date_to'   => $ledger['date_window']['date_to'],
            ],
            'account'           => [
                'holder_name'         => $user->display_name ?: $user->name,
                'legal_name'          => $user->name,
                'username'            => $user->username,
                'account_id'          => $user->user_id_string ?: ('USR-' . $user->id),
                'currency'            => 'BDT',
                'currency_symbol'     => '৳',
                'verification_status' => $user->verification_status,
            ],
            'transactions'      => $paginator->items(),
            'pagination'        => [
                'total'        => $paginator->total(),
                'per_page'     => $paginator->perPage(),
                'current_page' => $paginator->currentPage(),
                'last_page'    => max(1, $paginator->lastPage()),
                'from'         => $total > 0 ? (($page - 1) * $perPage) + 1 : 0,
                'to'           => min($total, $page * $perPage),
            ],
        ]);
    }

    /**
     * Authenticated user: Generate & stream A4 Portrait Official PDF Account Statement.
     */
    public function downloadPdf(Request $request): Response|JsonResponse
    {
        $user = Auth::user();
        if (!$user) {
            return response()->json(['success' => false, 'message' => 'Unauthenticated.'], 401);
        }

        $validated = $request->validate([
            'category'    => 'nullable|string|in:all,deposits,withdrawals,escrow,fees,credit,credits,debit,debits',
            'status'      => 'nullable|string|in:all,completed,pending,failed,reversed,processing',
            'date_preset' => 'nullable|string|in:all,7d,30d,90d,this_month,custom',
            'date_from'   => 'nullable|date',
            'date_to'     => 'nullable|date',
            'search'      => 'nullable|string|max:120',
            'min_amount'  => 'nullable|numeric|min:0',
            'max_amount'  => 'nullable|numeric|min:0',
        ]);

        // Official PDF statements reconcile authoritative posted ledger movements
        $ledger = $this->ledgerService->queryFilteredLedger($user, $validated, true);
        $statementRef = 'STMT-' . now()->format('Ymd') . '-' . strtoupper(Str::random(6));
        $generatedAt = now();

        $logoBase64 = $this->loadImageDataUri(public_path('assets/images/Migratepay logo.png'));
        $topCornerBase64 = $this->loadImageDataUri(public_path('assets/images/statement/pdf-top-waves.png'));
        $bottomCornerBase64 = $this->loadImageDataUri(public_path('assets/images/statement/pdf-bottom-waves.png'));

        $accountId = $user->user_id_string ?: ('USR-' . $user->id);
        $filterBadgeParts = [];
        if (!empty($validated['category']) && $validated['category'] !== 'all') {
            $filterBadgeParts[] = 'Type: ' . ucfirst($validated['category']);
        }
        if (!empty($validated['status']) && $validated['status'] !== 'all') {
            $filterBadgeParts[] = 'Status: ' . ucfirst($validated['status']);
        }
        if (!empty($validated['search'])) {
            $filterBadgeParts[] = 'Search: "' . trim($validated['search']) . '"';
        }

        $viewData = [
            'statementRef'       => $statementRef,
            'generatedAt'        => $generatedAt->format('d M Y, H:i:s'),
            'periodLabel'        => $ledger['date_window']['label'],
            'filterSummary'      => implode(' | ', $filterBadgeParts),
            'account'            => [
                'holder'     => $user->display_name ?: $user->name,
                'username'   => '@' . ($user->username ?: 'member'),
                'account_id' => $accountId,
                'type'       => $user->verification_status === 'VERIFIED' ? 'Verified Escrow Account' : 'Standard Escrow Account',
                'currency'   => 'BDT',
            ],
            'summary'            => $ledger['statement_summary'],
            'isFilteredSubset'   => $ledger['is_filtered_subset'],
            'transactions'       => $ledger['rows_asc']->values(),
            'logoBase64'         => $logoBase64,
            'topCornerBase64'    => $topCornerBase64,
            'bottomCornerBase64' => $bottomCornerBase64,
        ];

        $pdf = Pdf::setOptions([
            'isHtml5ParserEnabled' => true,
            'isRemoteEnabled'      => false,
            'isPhpEnabled'         => true,
            'defaultFont'          => 'Helvetica',
            'dpi'                  => 150,
        ])->loadView('pdf.account-statement', $viewData)->setPaper('a4', 'portrait');

        AuditLogService::log(
            'ledger.statement_downloaded',
            "User {$user->id} generated PDF statement {$statementRef} ({$ledger['rows_asc']->count()} rows)",
            ['user_id' => $user->id, 'statement_ref' => $statementRef, 'rows' => $ledger['rows_asc']->count()]
        );

        $safeSlug = Str::slug($accountId ?: 'account', '-');
        $fileName = "MigratePay-Statement-{$safeSlug}-{$statementRef}.pdf";

        return $pdf->download($fileName);
    }

    /**
     * Authenticated user: Real-time Command Center overview summary backed by authoritative ledger & DB state.
     */
    public function dashboardSummary(Request $request): JsonResponse
    {
        $user = Auth::user();
        if (!$user) {
            return response()->json(['success' => false, 'message' => 'Unauthenticated.'], 401);
        }

        $ledger = $this->ledgerService->collectUserLedger($user);
        $overview = $ledger['overview'];
        $posted = $ledger['all_posted'];

        // Real month-over-month deltas ONLY when genuine prior-month baseline exists (never fabricate %)
        $currentMonthStart = now()->startOfMonth();
        $prevMonthStart = now()->subMonthNoOverflow()->startOfMonth();
        $prevMonthEnd = $currentMonthStart->copy()->subSecond();

        $currDeposits = 0.0;
        $prevDeposits = 0.0;
        $currWithdrawals = 0.0;
        $prevWithdrawals = 0.0;
        $currTxCount = 0;
        $prevTxCount = 0;

        foreach ($posted as $row) {
            $dt = !empty($row['created_at']) ? Carbon::parse($row['created_at']) : null;
            if (!$dt) {
                continue;
            }
            $isCurr = $dt->gte($currentMonthStart);
            $isPrev = $dt->between($prevMonthStart, $prevMonthEnd);

            if ($isCurr) {
                $currTxCount++;
                if ($row['raw_type'] === 'deposit' && $row['direction'] === 'credit') {
                    $currDeposits += (float) $row['credit'];
                } elseif ($row['raw_type'] === 'withdrawal' && $row['direction'] === 'debit') {
                    $currWithdrawals += (float) $row['debit'];
                }
            } elseif ($isPrev) {
                $prevTxCount++;
                if ($row['raw_type'] === 'deposit' && $row['direction'] === 'credit') {
                    $prevDeposits += (float) $row['credit'];
                } elseif ($row['raw_type'] === 'withdrawal' && $row['direction'] === 'debit') {
                    $prevWithdrawals += (float) $row['debit'];
                }
            }
        }

        $pendingDepositsAmount = (float) Deposit::where('user_id', $user->id)
            ->whereRaw('LOWER(status) = ?', ['pending'])
            ->sum('amount');
        $pendingDepositsCount = (int) Deposit::where('user_id', $user->id)
            ->whereRaw('LOWER(status) = ?', ['pending'])
            ->count();

        $approvedDepositsCount = (int) Deposit::where('user_id', $user->id)
            ->whereRaw('LOWER(status) IN (?, ?)', ['approved', 'completed'])
            ->count();

        $pendingWithdrawalsAmount = (float) WithdrawalRequest::where('user_id', $user->id)
            ->whereRaw('LOWER(status) IN (?, ?)', ['pending', 'processing'])
            ->sum('amount');
        $pendingWithdrawalsCount = (int) WithdrawalRequest::where('user_id', $user->id)
            ->whereRaw('LOWER(status) IN (?, ?)', ['pending', 'processing'])
            ->count();

        // Active non-terminal MigratePay deals strictly scoped to authenticated user
        $activeDeals = Deal::where(function ($q) use ($user) {
            $q->where('initiator_id', $user->id)
                ->orWhere('counterparty_id', $user->id);
        })
            ->whereNotIn('status', ['completed', 'released', 'declined', 'cancelled'])
            ->with([
                'initiator:id,name,display_name,username,verification_status,profile_photo',
                'counterparty:id,name,display_name,username,verification_status,profile_photo',
            ])
            ->orderByDesc('updated_at')
            ->take(6)
            ->get()
            ->map(function (Deal $deal) use ($user) {
                $isInitiator = (int) $deal->initiator_id === (int) $user->id;
                $partner = $isInitiator ? $deal->counterparty : $deal->initiator;
                $userRole = $isInitiator
                    ? ucfirst(strtolower((string) $deal->initiator_role))
                    : (strtolower((string) $deal->initiator_role) === 'buyer' ? 'Seller' : 'Buyer');

                return [
                    'id'              => $deal->id,
                    'deal_id'         => $deal->deal_id,
                    'title'           => $deal->title,
                    'amount'          => (float) $deal->amount,
                    'status'          => $deal->status,
                    'user_role'       => $userRole,
                    'counterparty'    => $partner ? ($partner->display_name ?: $partner->name ?: $partner->username) : ($deal->counterparty_email ?: 'Invited Counterparty'),
                    'counterparty_verified' => $partner?->verification_status === 'VERIFIED',
                    'deadline'        => $deal->deadline ? $deal->deadline->toDateString() : null,
                    'updated_at'      => $deal->updated_at?->toIso8601String(),
                ];
            })
            ->values();

        $totalActiveDeals = Deal::where(function ($q) use ($user) {
            $q->where('initiator_id', $user->id)
                ->orWhere('counterparty_id', $user->id);
        })
            ->whereNotIn('status', ['completed', 'released', 'declined', 'cancelled'])
            ->count();

        $unreadNotifications = (int) UserNotification::where('user_id', $user->id)
            ->where('is_read', false)
            ->count();

        $isVerified = $user->verification_status === 'VERIFIED';
        $hasTwoFactor = method_exists($user, 'hasTwoFactorEnabled') ? $user->hasTwoFactorEnabled() : false;
        $emailVerified = !is_null($user->email_verified_at);
        $phoneVerified = !is_null($user->phone_verified_at);

        return response()->json([
            'success' => true,
            'cards' => [
                'available_balance'          => $overview['available_balance'],
                'total_deposits'             => $overview['total_deposits'],
                'total_withdrawals'          => $overview['total_withdrawals'],
                'total_transactions'         => $overview['total_transactions'],
                'posted_transactions'        => $overview['posted_count'],
                'approved_deposits_count'    => $approvedDepositsCount,
                'pending_deposits_amount'    => round($pendingDepositsAmount, 2),
                'pending_deposits_count'     => $pendingDepositsCount,
                'pending_withdrawals_amount' => round($pendingWithdrawalsAmount, 2),
                'pending_withdrawals_count'  => $pendingWithdrawalsCount,
                'trends' => [
                    'deposits'     => $this->computeTrendDelta($currDeposits, $prevDeposits),
                    'withdrawals'  => $this->computeTrendDelta($currWithdrawals, $prevWithdrawals),
                    'transactions' => $this->computeTrendDelta((float) $currTxCount, (float) $prevTxCount),
                ],
            ],
            'active_deals'         => $activeDeals,
            'active_deals_count'   => $totalActiveDeals,
            'unread_notifications' => $unreadNotifications,
            'security_compliance'  => [
                'verification_status' => $user->verification_status ?: 'NOT_VERIFIED',
                'is_verified'         => $isVerified,
                'two_factor_enabled'  => $hasTwoFactor,
                'email_verified'      => $emailVerified,
                'phone_verified'      => $phoneVerified,
                'fully_compliant'     => $isVerified && ($emailVerified || $hasTwoFactor),
            ],
            'synced_at' => now()->toIso8601String(),
        ]);
    }

    /**
     * Authenticated user: Global dashboard quick search across deals & ledger transactions.
     */
    public function globalSearch(Request $request): JsonResponse
    {
        $user = Auth::user();
        if (!$user) {
            return response()->json(['success' => false, 'message' => 'Unauthenticated.'], 401);
        }

        $q = trim((string) $request->query('q', ''));
        if (mb_strlen($q) < 2) {
            return response()->json([
                'success'      => true,
                'deals'        => [],
                'transactions' => [],
            ]);
        }

        $escaped = addcslashes($q, '%_');
        $like = '%' . $escaped . '%';

        $deals = Deal::where(function ($sub) use ($user) {
            $sub->where('initiator_id', $user->id)
                ->orWhere('counterparty_id', $user->id);
        })
            ->where(function ($sub) use ($like) {
                $sub->where('title', 'like', $like)
                    ->orWhere('deal_id', 'like', $like)
                    ->orWhere('counterparty_email', 'like', $like)
                    ->orWhere('status', 'like', $like);
            })
            ->latest('updated_at')
            ->take(5)
            ->get(['id', 'deal_id', 'title', 'amount', 'status'])
            ->map(fn (Deal $d) => [
                'id'      => $d->id,
                'deal_id' => $d->deal_id,
                'title'   => $d->title,
                'amount'  => (float) $d->amount,
                'status'  => $d->status,
            ])
            ->values();

        $ledger = $this->ledgerService->collectUserLedger($user)['all_records'];
        $lowerQ = mb_strtolower($q);
        $txMatches = $ledger->filter(function (array $row) use ($lowerQ) {
            $haystack = mb_strtolower(implode(' ', [
                $row['reference'] ?? '',
                $row['description'] ?? '',
                $row['subtext'] ?? '',
                $row['status'] ?? '',
                $row['raw_type'] ?? '',
            ]));
            return str_contains($haystack, $lowerQ);
        })
            ->reverse()
            ->take(5)
            ->values();

        return response()->json([
            'success'      => true,
            'deals'        => $deals,
            'transactions' => $txMatches,
        ]);
    }

    protected function computeTrendDelta(float $current, float $previous): ?float
    {
        if ($previous <= 0.0) {
            return null;
        }
        return round((($current - $previous) / $previous) * 100, 1);
    }

    protected function loadImageDataUri(string $path): ?string
    {
        if (!is_file($path)) {
            return null;
        }
        $bytes = @file_get_contents($path);
        if ($bytes === false) {
            return null;
        }
        return 'data:image/png;base64,' . base64_encode($bytes);
    }
}
