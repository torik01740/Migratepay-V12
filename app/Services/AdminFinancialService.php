<?php

namespace App\Services;

use App\Models\Deal;
use App\Models\Deposit;
use App\Models\PlatformExpense;
use App\Models\Transaction;
use App\Models\User;
use App\Models\WithdrawalRequest;
use Carbon\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class AdminFinancialService
{
    public const CREDIT_TYPES = [
        'deposit', 'escrow_release', 'refund', 'escrow_refund', 'withdrawal_refund',
        'admin_credit', 'admin_adjustment_credit', 'bonus', 'credit',
    ];

    public const DEBIT_TYPES = [
        'withdrawal', 'withdrawal_hold', 'escrow_hold', 'escrow_lock', 'fee', 'deal_fee',
        'admin_debit', 'admin_adjustment_debit', 'reversal', 'debit',
    ];

    /**
     * Resolve exact start & end Carbon bounds for any supported period preset.
     */
    public function resolvePeriod(string $period = '30d', ?string $from = null, ?string $to = null): array
    {
        $now = now();
        $start = null;
        $end = $now->copy()->endOfDay();

        switch ($period) {
            case 'today':
                $start = $now->copy()->startOfDay();
                $label = 'Today (' . $now->format('d M Y') . ')';
                break;
            case 'yesterday':
                $start = $now->copy()->subDay()->startOfDay();
                $end = $now->copy()->subDay()->endOfDay();
                $label = 'Yesterday (' . $start->format('d M Y') . ')';
                break;
            case '7d':
                $start = $now->copy()->subDays(6)->startOfDay();
                $label = 'Last 7 Days';
                break;
            case '30d':
                $start = $now->copy()->subDays(29)->startOfDay();
                $label = 'Last 30 Days';
                break;
            case 'this_month':
                $start = $now->copy()->startOfMonth();
                $label = 'This Month (' . $now->format('M Y') . ')';
                break;
            case 'last_month':
                $start = $now->copy()->subMonthNoOverflow()->startOfMonth();
                $end = $now->copy()->subMonthNoOverflow()->endOfMonth();
                $label = 'Last Month (' . $start->format('M Y') . ')';
                break;
            case 'this_quarter':
                $start = $now->copy()->firstOfQuarter()->startOfDay();
                $label = 'This Quarter';
                break;
            case 'this_year':
                $start = $now->copy()->startOfYear();
                $label = 'This Year (' . $now->format('Y') . ')';
                break;
            case 'custom':
                $start = $from ? Carbon::parse($from)->startOfDay() : $now->copy()->subDays(29)->startOfDay();
                $end = $to ? Carbon::parse($to)->endOfDay() : $now->copy()->endOfDay();
                if ($start->gt($end)) {
                    [$start, $end] = [$end->copy()->startOfDay(), $start->copy()->endOfDay()];
                }
                $label = $start->format('d M Y') . ' – ' . $end->format('d M Y');
                break;
            case 'all':
            default:
                $start = null;
                $end = $now->copy()->endOfDay();
                $label = 'All Time';
                break;
        }

        $prevStart = null;
        $prevEnd = null;
        if ($start !== null) {
            $days = max(1, (int) $start->diffInDays($end) + 1);
            $prevEnd = $start->copy()->subSecond();
            $prevStart = $prevEnd->copy()->subDays($days - 1)->startOfDay();
        }

        return [
            'period'     => $period,
            'label'      => $label,
            'from'       => $start,
            'to'         => $end,
            'prev_from'  => $prevStart,
            'prev_to'    => $prevEnd,
            'date_from'  => $start?->toDateString() ?? '',
            'date_to'    => $end->toDateString(),
        ];
    }

    public function isCreditType(string $type): bool
    {
        $t = strtolower($type);
        if (in_array($t, self::CREDIT_TYPES, true)) {
            return true;
        }
        if (in_array($t, self::DEBIT_TYPES, true)) {
            return false;
        }
        return str_contains($t, 'credit') || str_contains($t, 'refund') || str_contains($t, 'release');
    }

    /**
     * Build complete Financial Control Center snapshot.
     */
    public function getOverview(array $filters = []): array
    {
        $window = $this->resolvePeriod(
            (string) ($filters['period'] ?? '30d'),
            $filters['date_from'] ?? null,
            $filters['date_to'] ?? null
        );
        $granularity = (string) ($filters['granularity'] ?? 'monthly');

        $from = $window['from'];
        $to = $window['to'];

        // 1. Live Authoritative Wallet Liabilities & Balance Sheet Positions (point-in-time)
        $availableWalletBalances = (float) User::where('wallet_balance', '>', 0)->sum('wallet_balance');
        $escrowLockedDeals = Deal::whereIn('status', ['funded', 'in_progress', 'delivered', 'disputed']);
        $escrowLockedFunds = (float) (clone $escrowLockedDeals)->sum('amount');

        $pendingDepositsAmount = (float) Deposit::where('status', 'pending')->sum('amount');
        $pendingDepositsCount = (int) Deposit::where('status', 'pending')->count();

        $pendingWithdrawalsQuery = WithdrawalRequest::whereIn('status', ['pending', 'approved', 'processing']);
        $pendingWithdrawalsAmount = (float) (clone $pendingWithdrawalsQuery)->sum('amount');
        $pendingWithdrawalsCount = (int) (clone $pendingWithdrawalsQuery)->count();
        $reservedBalance = $pendingWithdrawalsAmount; // held funds awaiting settlement

        // 2. Period-scoped Cashflow, Deposits, Withdrawals, Deals & P&L
        $applyRange = function ($query, string $col = 'created_at') use ($from, $to) {
            if ($from) {
                $query->whereBetween($col, [$from, $to]);
            }
            return $query;
        };

        $txQuery = $applyRange(Transaction::query());
        $transactions = (clone $txQuery)->get(['id', 'user_id', 'type', 'amount', 'balance_before', 'balance_after', 'reference_type', 'reference_id', 'description', 'created_at']);

        $totalCredits = 0.0;
        $totalDebits = 0.0;
        $totalRefunds = 0.0;
        $totalReversals = 0.0;
        $totalAdjustments = 0.0;

        foreach ($transactions as $tx) {
            $amt = abs((float) $tx->amount);
            $t = strtolower((string) $tx->type);
            if ($this->isCreditType($t)) {
                $totalCredits += $amt;
            } else {
                $totalDebits += $amt;
            }
            if (str_contains($t, 'refund')) {
                $totalRefunds += $amt;
            }
            if (str_contains($t, 'reversal')) {
                $totalReversals += $amt;
            }
            if (str_contains($t, 'adjustment')) {
                $totalAdjustments += $amt;
            }
        }

        // Deposits Breakdown
        $depositsAll = $applyRange(Deposit::query())->get(['id', 'gateway', 'amount', 'fee', 'status', 'created_at']);
        $approvedDeposits = $depositsAll->where('status', 'approved');
        $totalDepositsCompleted = (float) $approvedDeposits->sum('amount');
        $depositFeesRevenue = (float) $approvedDeposits->sum('fee');

        // Withdrawals Breakdown
        $withdrawalsAll = $applyRange(WithdrawalRequest::query())->get(['id', 'amount', 'fee', 'status', 'created_at']);
        $completedWithdrawals = $withdrawalsAll->where('status', 'completed');
        $totalWithdrawalsPaid = (float) $completedWithdrawals->sum('amount');
        $withdrawalFeesRevenue = (float) $completedWithdrawals->sum('fee');

        // Deals Breakdown
        $dealsInWindow = $applyRange(Deal::query())->get(['id', 'deal_id', 'amount', 'buyer_pays', 'seller_gets', 'charge_total', 'status', 'completed_at', 'created_at']);
        $completedDeals = $dealsInWindow->where('status', 'completed');
        $dealCommissionRevenue = (float) $completedDeals->sum('charge_total');
        $totalDealValue = (float) $dealsInWindow->sum('amount');
        $escrowReleasedAmount = (float) $completedDeals->sum('seller_gets');
        $disputedAmount = (float) $dealsInWindow->where('status', 'disputed')->sum('amount');

        // Expenses Breakdown (`platform_expenses` where posted)
        $expenseQuery = PlatformExpense::where('status', 'posted');
        if ($from) {
            $expenseQuery->whereBetween('expense_date', [$from->toDateString(), $to->toDateString()]);
        }
        $expensesList = $expenseQuery->get();
        $totalExpenses = (float) $expensesList->sum('amount');

        $expensesByCategory = [];
        foreach (PlatformExpense::CATEGORIES as $key => $label) {
            $expensesByCategory[] = [
                'category' => $key,
                'label'    => $label,
                'amount'   => round((float) $expensesList->where('category', $key)->sum('amount'), 2),
            ];
        }

        // Profit & Loss
        $grossRevenue = $dealCommissionRevenue + $depositFeesRevenue + $withdrawalFeesRevenue;
        $netProfit = $grossRevenue - $totalExpenses;

        // Prior Period Comparison Deltas
        $comparison = $this->computePriorComparison($window, $totalDepositsCompleted, $totalWithdrawalsPaid, $grossRevenue, $netProfit);

        // Chart Series (Monthly / Quarterly / Yearly)
        $performanceChart = $this->buildPerformanceChart($granularity);

        // Transaction Distribution
        $distTotal = $totalDepositsCompleted + $totalWithdrawalsPaid + $dealCommissionRevenue + $totalRefunds;
        $distribution = [
            [
                'label'  => 'Deposits',
                'amount' => round($totalDepositsCompleted, 2),
                'pct'    => $distTotal > 0 ? round(($totalDepositsCompleted / $distTotal) * 100, 1) : 0.0,
                'color'  => '#2563EB',
            ],
            [
                'label'  => 'Withdrawals',
                'amount' => round($totalWithdrawalsPaid, 2),
                'pct'    => $distTotal > 0 ? round(($totalWithdrawalsPaid / $distTotal) * 100, 1) : 0.0,
                'color'  => '#10B981',
            ],
            [
                'label'  => 'Deal Fees',
                'amount' => round($dealCommissionRevenue, 2),
                'pct'    => $distTotal > 0 ? round(($dealCommissionRevenue / $distTotal) * 100, 1) : 0.0,
                'color'  => '#7C3AED',
            ],
            [
                'label'  => 'Refunds & Others',
                'amount' => round($totalRefunds, 2),
                'pct'    => $distTotal > 0 ? round(($totalRefunds / $distTotal) * 100, 1) : 0.0,
                'color'  => '#F59E0B',
            ],
        ];

        $healthStatus = $netProfit > 0 ? 'Profitable' : ($netProfit < 0 ? 'Deficit' : 'Break-Even');

        return [
            'window' => [
                'period'    => $window['period'],
                'label'     => $window['label'],
                'date_from' => $window['date_from'],
                'date_to'   => $window['date_to'],
            ],
            'kpis' => [
                'total_wallet_balance' => round($availableWalletBalances, 2),
                'escrow_locked'        => round($escrowLockedFunds, 2),
                'platform_revenue'     => round($grossRevenue, 2),
                'total_withdrawals'    => round($totalWithdrawalsPaid, 2),
                'total_deposits'       => round($totalDepositsCompleted, 2),
                'net_profit'           => round($netProfit, 2),
                'total_expenses'       => round($totalExpenses, 2),
                'comparisons'          => $comparison,
            ],
            'wallet_summary' => [
                'user_liabilities'    => round($availableWalletBalances + $reservedBalance + $escrowLockedFunds, 2),
                'available_balance'   => round($availableWalletBalances, 2),
                'reserved_balance'    => round($reservedBalance, 2),
                'escrow_locked'       => round($escrowLockedFunds, 2),
                'pending_deposits'    => round($pendingDepositsAmount, 2),
                'pending_dep_count'   => $pendingDepositsCount,
                'pending_withdrawals' => round($pendingWithdrawalsAmount, 2),
                'pending_wdr_count'   => $pendingWithdrawalsCount,
                'total_credits'       => round($totalCredits, 2),
                'total_debits'        => round($totalDebits, 2),
                'refunds'             => round($totalRefunds, 2),
                'reversals'           => round($totalReversals, 2),
                'adjustments'         => round($totalAdjustments, 2),
                'unsettled_count'     => $pendingDepositsCount + $pendingWithdrawalsCount,
            ],
            'deal_summary' => [
                'total_deals'        => $dealsInWindow->count(),
                'in_progress'        => $dealsInWindow->whereIn('status', ['awaiting_acceptance', 'accepted', 'funded', 'in_progress', 'delivered', 'extension_requested'])->count(),
                'completed'          => $completedDeals->count(),
                'cancelled'          => $dealsInWindow->whereIn('status', ['cancelled', 'declined'])->count(),
                'disputed'           => $dealsInWindow->where('status', 'disputed')->count(),
                'total_deal_value'   => round($totalDealValue, 2),
                'escrow_locked'      => round($escrowLockedFunds, 2),
                'escrow_released'    => round($escrowReleasedAmount, 2),
                'seller_settlements' => round($escrowReleasedAmount, 2),
                'buyer_refunds'      => round($totalRefunds, 2),
                'platform_charges'   => round($dealCommissionRevenue, 2),
                'platform_profit'    => round($netProfit, 2),
                'disputes_value'     => round($disputedAmount, 2),
                'outstanding'        => round($escrowLockedFunds + $pendingWithdrawalsAmount, 2),
            ],
            'deposits_withdrawals' => [
                'deposits' => [
                    'total_requests' => $depositsAll->count(),
                    'approved'       => $approvedDeposits->count(),
                    'pending'        => $depositsAll->where('status', 'pending')->count(),
                    'rejected'       => $depositsAll->where('status', 'rejected')->count(),
                    'credited_total' => round($totalDepositsCompleted, 2),
                    'fees'           => round($depositFeesRevenue, 2),
                    'by_gateway'     => $approvedDeposits->groupBy('gateway')->map(fn ($g, $k) => [
                        'gateway' => $k ?: 'manual',
                        'count'   => $g->count(),
                        'amount'  => round((float) $g->sum('amount'), 2),
                    ])->values()->all(),
                ],
                'withdrawals' => [
                    'total_requests' => $withdrawalsAll->count(),
                    'approved'       => $withdrawalsAll->where('status', 'approved')->count(),
                    'processing'     => $withdrawalsAll->where('status', 'processing')->count(),
                    'completed'      => $completedWithdrawals->count(),
                    'failed'         => $withdrawalsAll->where('status', 'failed')->count(),
                    'rejected'       => $withdrawalsAll->where('status', 'rejected')->count(),
                    'paid_total'     => round($totalWithdrawalsPaid, 2),
                    'outstanding'    => round((float) $withdrawalsAll->whereIn('status', ['pending', 'approved', 'processing'])->sum('amount'), 2),
                    'charges'        => round($withdrawalFeesRevenue, 2),
                ],
            ],
            'profit_loss' => [
                'revenue_breakdown' => [
                    'deal_commissions' => round($dealCommissionRevenue, 2),
                    'deposit_fees'     => round($depositFeesRevenue, 2),
                    'withdrawal_fees'  => round($withdrawalFeesRevenue, 2),
                    'gross_revenue'    => round($grossRevenue, 2),
                ],
                'expenses_by_category' => $expensesByCategory,
                'total_expenses'       => round($totalExpenses, 2),
                'net_profit'           => round($netProfit, 2),
            ],
            'financial_health' => [
                'status'      => $healthStatus,
                'margin_pct'  => $grossRevenue > 0 ? round(($netProfit / $grossRevenue) * 100, 1) : 0.0,
                'summary'     => $netProfit >= 0
                    ? 'Platform revenue meets or exceeds recorded operating costs.'
                    : 'Recorded expenses currently exceed platform fee revenue.',
            ],
            'charts' => [
                'granularity'  => $granularity,
                'performance'  => $performanceChart,
                'distribution' => $distribution,
                'dist_total'   => round($distTotal, 2),
            ],
            'synced_at' => now()->toIso8601String(),
        ];
    }

    protected function computePriorComparison(array $window, float $currDep, float $currWdr, float $currRev, float $currProfit): array
    {
        if (!$window['prev_from'] || !$window['prev_to']) {
            return ['deposits_pct' => null, 'withdrawals_pct' => null, 'revenue_pct' => null, 'profit_pct' => null];
        }

        $pf = $window['prev_from'];
        $pt = $window['prev_to'];

        $prevDep = (float) Deposit::where('status', 'approved')->whereBetween('created_at', [$pf, $pt])->sum('amount');
        $prevWdr = (float) WithdrawalRequest::where('status', 'completed')->whereBetween('created_at', [$pf, $pt])->sum('amount');
        $prevRev = (float) Deal::where('status', 'completed')->whereBetween('created_at', [$pf, $pt])->sum('charge_total')
            + (float) Deposit::where('status', 'approved')->whereBetween('created_at', [$pf, $pt])->sum('fee')
            + (float) WithdrawalRequest::where('status', 'completed')->whereBetween('created_at', [$pf, $pt])->sum('fee');
        $prevExp = (float) PlatformExpense::where('status', 'posted')->whereBetween('expense_date', [$pf->toDateString(), $pt->toDateString()])->sum('amount');
        $prevProfit = $prevRev - $prevExp;

        $pct = fn (float $curr, float $prev): ?float => abs($prev) > 0.009
            ? round((($curr - $prev) / abs($prev)) * 100, 1)
            : null;

        return [
            'deposits_pct'    => $pct($currDep, $prevDep),
            'withdrawals_pct' => $pct($currWdr, $prevWdr),
            'revenue_pct'     => $pct($currRev, $prevRev),
            'profit_pct'      => $pct($currProfit, $prevProfit),
        ];
    }

    protected function buildPerformanceChart(string $granularity): array
    {
        $buckets = [];
        $now = now();

        if ($granularity === 'yearly') {
            for ($i = 3; $i >= 0; $i--) {
                $y = $now->copy()->subYears($i);
                $buckets[] = [
                    'label' => $y->format('Y'),
                    'start' => $y->copy()->startOfYear(),
                    'end'   => $y->copy()->endOfYear(),
                ];
            }
        } elseif ($granularity === 'quarterly') {
            for ($i = 3; $i >= 0; $i--) {
                $q = $now->copy()->subQuarters($i);
                $qNum = (int) ceil($q->month / 3);
                $buckets[] = [
                    'label' => "Q{$qNum} " . $q->format('y'),
                    'start' => $q->copy()->firstOfQuarter()->startOfDay(),
                    'end'   => $q->copy()->lastOfQuarter()->endOfDay(),
                ];
            }
        } else {
            for ($i = 5; $i >= 0; $i--) {
                $m = $now->copy()->subMonthsNoOverflow($i);
                $buckets[] = [
                    'label' => $m->format('M Y'),
                    'start' => $m->copy()->startOfMonth(),
                    'end'   => $m->copy()->endOfMonth(),
                ];
            }
        }

        return array_map(function (array $b) {
            $rev = (float) Deal::where('status', 'completed')->whereBetween('created_at', [$b['start'], $b['end']])->sum('charge_total')
                + (float) Deposit::where('status', 'approved')->whereBetween('created_at', [$b['start'], $b['end']])->sum('fee')
                + (float) WithdrawalRequest::where('status', 'completed')->whereBetween('created_at', [$b['start'], $b['end']])->sum('fee');

            $exp = (float) PlatformExpense::where('status', 'posted')
                ->whereBetween('expense_date', [$b['start']->toDateString(), $b['end']->toDateString()])
                ->sum('amount');

            return [
                'label'    => $b['label'],
                'revenue'  => round($rev, 2),
                'expenses' => round($exp, 2),
                'net'      => round($rev - $exp, 2),
            ];
        }, $buckets);
    }

    /**
     * Master Ledger Transaction Register (server-side paginated & normalized debit/credit).
     */
    public function queryTransactions(array $filters = []): array
    {
        $query = Transaction::with('user:id,name,username,email,user_id_string');

        if ($search = trim((string) ($filters['search'] ?? ''))) {
            $numericId = null;
            if (preg_match('/^#?(?:TXN-?)?(\d+)$/i', $search, $m)) {
                $numericId = (int) $m[1];
            }
            $query->where(function ($q) use ($search, $numericId) {
                $q->where('description', 'like', "%{$search}%")
                    ->orWhere('type', 'like', "%{$search}%")
                    ->orWhereHas('user', fn ($u) => $u->where('name', 'like', "%{$search}%")->orWhere('email', 'like', "%{$search}%")->orWhere('user_id_string', 'like', "%{$search}%"));
                if ($numericId !== null) {
                    $q->orWhere('id', $numericId);
                }
            });
        }

        if (!empty($filters['user_id'])) {
            $query->where('user_id', (int) $filters['user_id']);
        }
        if (!empty($filters['deal_id'])) {
            $dSearch = trim((string) $filters['deal_id']);
            $deal = Deal::where('deal_id', $dSearch)->orWhere('id', (int) $dSearch)->first();
            $query->where('reference_type', Deal::class)->where('reference_id', $deal?->id ?? 0);
        }
        if (!empty($filters['type']) && $filters['type'] !== 'all') {
            $query->whereRaw('LOWER(type) = ?', [strtolower((string) $filters['type'])]);
        }
        if (!empty($filters['date_from'])) {
            $query->whereDate('created_at', '>=', $filters['date_from']);
        }
        if (!empty($filters['date_to'])) {
            $query->whereDate('created_at', '<=', $filters['date_to']);
        }
        if (isset($filters['min_amount']) && $filters['min_amount'] !== '') {
            $query->where('amount', '>=', (float) $filters['min_amount']);
        }
        if (isset($filters['max_amount']) && $filters['max_amount'] !== '') {
            $query->where('amount', '<=', (float) $filters['max_amount']);
        }
        if (!empty($filters['gateway']) && $filters['gateway'] !== 'all') {
            $gw = trim((string) $filters['gateway']);
            $depIds = Deposit::whereRaw('LOWER(gateway) = ?', [strtolower($gw)])->pluck('id')->all();
            $query->where('reference_type', Deposit::class)->whereIn('reference_id', !empty($depIds) ? $depIds : [0]);
        }

        $perPage = min(100, max(5, (int) ($filters['per_page'] ?? 15)));
        $paginator = $query->orderByDesc('created_at')->orderByDesc('id')->paginate($perPage);

        // Batch-load referenced models cleanly (zero N+1)
        $col = collect($paginator->items());
        $dealIds = $col->where('reference_type', Deal::class)->pluck('reference_id')->filter()->unique()->values();
        $depIds = $col->where('reference_type', Deposit::class)->pluck('reference_id')->filter()->unique()->values();
        $wdrIds = $col->where('reference_type', WithdrawalRequest::class)->pluck('reference_id')->filter()->unique()->values();

        $dealsMap = $dealIds->isNotEmpty() ? Deal::whereIn('id', $dealIds)->get(['id', 'deal_id', 'title', 'status'])->keyBy('id') : collect();
        $depsMap = $depIds->isNotEmpty() ? Deposit::whereIn('id', $depIds)->get(['id', 'gateway', 'status', 'transaction_ref'])->keyBy('id') : collect();
        $wdrsMap = $wdrIds->isNotEmpty() ? WithdrawalRequest::whereIn('id', $wdrIds)->get(['id', 'reference_id', 'status'])->keyBy('id') : collect();

        $rows = $col->map(function (Transaction $tx) use ($dealsMap, $depsMap, $wdrsMap) {
            $isCredit = $this->isCreditType((string) $tx->type);
            $absAmount = number_format(abs((float) $tx->amount), 2, '.', '');
            $deal = $tx->reference_type === Deal::class ? $dealsMap->get($tx->reference_id) : null;
            $dep = $tx->reference_type === Deposit::class ? $depsMap->get($tx->reference_id) : null;
            $wdr = $tx->reference_type === WithdrawalRequest::class ? $wdrsMap->get($tx->reference_id) : null;

            return [
                'id'             => $tx->id,
                'txn_code'       => 'TXN-' . str_pad((string) $tx->id, 6, '0', STR_PAD_LEFT),
                'date_time'      => $tx->created_at?->toIso8601String(),
                'user_id'        => $tx->user_id,
                'user_name'      => $tx->user?->name ?? 'System',
                'user_username'  => $tx->user?->username,
                'user_uid'       => $tx->user?->user_id_string ?: ('USR-' . $tx->user_id),
                'deal_id'        => $deal?->id,
                'deal_code'      => $deal?->deal_id,
                'type'           => $tx->type,
                'description'    => $tx->description ?: ucfirst(str_replace('_', ' ', (string) $tx->type)),
                'debit'          => $isCredit ? '0.00' : $absAmount,
                'credit'         => $isCredit ? $absAmount : '0.00',
                'amount'         => $absAmount,
                'direction'      => $isCredit ? 'credit' : 'debit',
                'balance_before' => number_format((float) $tx->balance_before, 2, '.', ''),
                'balance_after'  => number_format((float) $tx->balance_after, 2, '.', ''),
                'status'         => 'Posted',
                'reference_type' => $tx->reference_type ? class_basename($tx->reference_type) : null,
                'reference_id'   => $tx->reference_id,
                'gateway'        => $dep?->gateway,
                'external_ref'   => $dep?->transaction_ref ?? $wdr?->reference_id ?? $deal?->deal_id,
            ];
        })->all();

        return [
            'rows'       => $rows,
            'pagination' => [
                'total'        => $paginator->total(),
                'per_page'     => $paginator->perPage(),
                'current_page' => $paginator->currentPage(),
                'last_page'    => $paginator->lastPage(),
            ],
        ];
    }

    /**
     * Authoritative Financial Reconciliation Engine: checks double-entry balance drift,
     * escrow hold backing, pending withdrawal debit backing & duplicate transaction anomalies.
     */
    public function runReconciliation(?string $dateFrom = null, ?string $dateTo = null): array
    {
        $from = $dateFrom ? Carbon::parse($dateFrom)->startOfDay() : null;
        $to = $dateTo ? Carbon::parse($dateTo)->endOfDay() : now()->endOfDay();

        // 1. Opening vs Closing Wallet Liability Balance
        $allUsers = User::all(['id', 'name', 'email', 'user_id_string', 'wallet_balance']);
        $totalActualWalletSum = (float) $allUsers->sum('wallet_balance');

        $allTx = Transaction::orderBy('id', 'asc')->get(['id', 'user_id', 'type', 'amount', 'balance_before', 'balance_after', 'reference_type', 'reference_id', 'description', 'created_at']);

        $openingBalance = 0.0;
        $periodCredits = 0.0;
        $periodDebits = 0.0;
        $netByUser = [];

        foreach ($allTx as $tx) {
            $amt = abs((float) $tx->amount);
            $signed = $this->isCreditType((string) $tx->type) ? $amt : -$amt;
            $netByUser[$tx->user_id] = ($netByUser[$tx->user_id] ?? 0.0) + $signed;

            if ($from && $tx->created_at->lt($from)) {
                $openingBalance += $signed;
            } elseif (!$from || ($tx->created_at->gte($from) && $tx->created_at->lte($to))) {
                if ($signed >= 0) {
                    $periodCredits += $amt;
                } else {
                    $periodDebits += $amt;
                }
            }
        }
        $closingBalance = $openingBalance + $periodCredits - $periodDebits;

        // 2. Per-user wallet liability drift detection
        $walletDiscrepancies = [];
        foreach ($allUsers as $u) {
            $actual = round((float) $u->wallet_balance, 2);
            $ledgerNet = round((float) ($netByUser[$u->id] ?? 0.0), 2);
            $diff = round($actual - $ledgerNet, 2);
            if (abs($diff) >= 0.01) {
                $walletDiscrepancies[] = [
                    'user_id'        => $u->id,
                    'user_uid'       => $u->user_id_string ?: ('USR-' . $u->id),
                    'user_name'      => $u->name,
                    'wallet_balance' => number_format($actual, 2, '.', ''),
                    'ledger_net'     => number_format($ledgerNet, 2, '.', ''),
                    'drift'          => number_format($diff, 2, '.', ''),
                ];
            }
        }

        // 3. Escrow balance backing check
        $activeEscrowDeals = Deal::whereIn('status', ['funded', 'in_progress', 'delivered', 'disputed'])->get(['id', 'deal_id', 'amount', 'status']);
        $unmatchedEscrowDeals = [];
        foreach ($activeEscrowDeals as $deal) {
            $hasHoldTx = Transaction::where('reference_type', Deal::class)
                ->where('reference_id', $deal->id)
                ->whereIn('type', ['escrow_hold', 'escrow_lock'])
                ->exists();
            if (!$hasHoldTx) {
                $unmatchedEscrowDeals[] = [
                    'deal_id'   => $deal->id,
                    'deal_code' => $deal->deal_id,
                    'amount'    => $deal->amount,
                    'status'    => $deal->status,
                    'issue'     => 'Funded/active deal lacks matching escrow_hold ledger transaction.',
                ];
            }
        }

        // 4. Duplicate reference / repeated entry anomaly check
        $duplicateRefs = Transaction::select('reference_type', 'reference_id', 'type', 'amount', DB::raw('COUNT(*) as cnt'))
            ->whereNotNull('reference_type')
            ->where('reference_id', '>', 0)
            ->groupBy('reference_type', 'reference_id', 'type', 'amount')
            ->having('cnt', '>', 1)
            ->get()
            ->map(fn ($r) => [
                'reference_type' => class_basename($r->reference_type),
                'reference_id'   => $r->reference_id,
                'type'           => $r->type,
                'amount'         => $r->amount,
                'occurrences'    => $r->cnt,
            ])
            ->all();

        // 5. Pending withdrawal debit backing check
        $pendingWdrs = WithdrawalRequest::whereIn('status', ['pending', 'approved', 'processing'])->get(['id', 'reference_id', 'user_id', 'amount', 'status']);
        $unmatchedWithdrawals = [];
        foreach ($pendingWdrs as $w) {
            $hasDebit = Transaction::where('reference_type', WithdrawalRequest::class)
                ->where('reference_id', $w->id)
                ->exists();
            if (!$hasDebit) {
                $unmatchedWithdrawals[] = [
                    'withdrawal_id' => $w->id,
                    'reference_id'  => $w->reference_id,
                    'amount'        => $w->amount,
                    'status'        => $w->status,
                    'issue'         => 'Pending withdrawal lacks debit hold transaction.',
                ];
            }
        }

        $totalAnomalies = count($walletDiscrepancies) + count($unmatchedEscrowDeals) + count($duplicateRefs) + count($unmatchedWithdrawals);

        return [
            'status'                => $totalAnomalies === 0 ? 'Reconciled' : 'Discrepancies Detected',
            'is_balanced'           => $totalAnomalies === 0,
            'anomaly_count'         => $totalAnomalies,
            'opening_balance'       => round($openingBalance, 2),
            'period_credits'        => round($periodCredits, 2),
            'period_debits'         => round($periodDebits, 2),
            'closing_balance'       => round($closingBalance, 2),
            'actual_wallet_sum'     => round($totalActualWalletSum, 2),
            'wallet_ledger_diff'    => round($totalActualWalletSum - array_sum($netByUser), 2),
            'escrow_locked_total'   => round((float) $activeEscrowDeals->sum('amount'), 2),
            'wallet_discrepancies'  => $walletDiscrepancies,
            'unmatched_escrow'      => $unmatchedEscrowDeals,
            'duplicate_entries'     => $duplicateRefs,
            'unmatched_withdrawals' => $unmatchedWithdrawals,
            'checked_at'            => now()->toIso8601String(),
        ];
    }
}
