<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Deal;
use App\Models\Deposit;
use App\Models\Report;
use App\Models\Transaction;
use App\Models\User;
use App\Models\WithdrawalRequest;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AnalyticsController extends Controller
{
    /**
     * Admin: Master Transaction Ledger.
     */
    public function getLedger(): JsonResponse
    {
        $transactions = Transaction::with('user:id,name,email')
            ->orderBy('created_at', 'desc')
            ->get()
            ->map(function ($txn) {
                return [
                    'id'          => 'TXN' . str_pad($txn->id, 6, '0', STR_PAD_LEFT),
                    'date'        => $txn->created_at->format('Y-m-d H:i:s'),
                    'user'        => $txn->user ? "{$txn->user->name} ({$txn->user->email})" : 'System',
                    'type'        => $txn->type,
                    'description' => $txn->description ?: 'Transaction',
                    'amount'      => $txn->amount,
                    'balance'     => $txn->balance_after,
                ];
            });

        return response()->json($transactions);
    }

    /**
     * Admin: Legacy dashboard metrics compatibility endpoint.
     */
    public function getDashboardMetrics(): JsonResponse
    {
        $currentYear = date('Y');
        $deals = Deal::where('status', 'completed')
            ->whereYear('completed_at', $currentYear)
            ->get();

        $monthlyVolumeData = $deals->groupBy(fn ($deal) => Carbon::parse($deal->completed_at)->format('n'))
            ->map(fn ($group) => $group->sum('amount'));

        $months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        $barData = [];
        $totalVolume = 0.0;

        for ($i = 1; $i <= 12; $i++) {
            $val = isset($monthlyVolumeData[$i]) ? (float) $monthlyVolumeData[$i] : 0.0;
            $totalVolume += $val;
            $barData[] = ['month' => $months[$i - 1], 'val' => $val];
        }

        $totalUsers = User::count();
        $verifiedUsers = User::where('verification_status', 'VERIFIED')->count();
        $totalDeals = Deal::count();
        $completedDeals = Deal::where('status', 'completed')->count();
        $disputedDeals = Deal::where('status', 'disputed')->count();

        $successRate = $totalDeals > 0 ? round(($completedDeals / $totalDeals) * 100, 1) : 0;
        $disputeRate = $totalDeals > 0 ? round(($disputedDeals / $totalDeals) * 100, 1) : 0;

        $maleCount = User::whereRaw('LOWER(gender) = ?', ['male'])->count();
        $femaleCount = User::whereRaw('LOWER(gender) = ?', ['female'])->count();
        $otherCount = User::whereNotIn(DB::raw('LOWER(gender)'), ['male', 'female'])->orWhereNull('gender')->count();

        return response()->json([
            'barData' => $barData,
            'metrics' => [
                'monthlyVolume'   => number_format($totalVolume, 2, '.', ''),
                'activeUsers'     => $totalUsers,
                'dealSuccessRate' => $successRate,
                'disputeRate'     => $disputeRate,
            ],
            'volume' => [
                'chart_data'   => $barData,
                'total_deals'  => $totalDeals,
                'success_rate' => $successRate,
                'dispute_rate' => $disputeRate,
            ],
            'users' => [
                'total_users'    => $totalUsers,
                'verified_users' => $verifiedUsers,
                'demographics'   => [
                    'male'   => $maleCount,
                    'female' => $femaleCount,
                    'other'  => $otherCount,
                ],
            ],
        ]);
    }

    /**
     * Admin Control Tower: Authoritative real-time financial metrics, charts, pending queues & activity feed.
     */
    public function getControlTowerData(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'period'      => 'nullable|string|in:all,today,yesterday,7d,30d,90d,this_month,last_month,this_year,custom',
            'date_from'   => 'nullable|date',
            'date_to'     => 'nullable|date',
            'chart_range' => 'nullable|string|in:7d,30d,90d,1y,all',
            'stats_range' => 'nullable|string|in:all,7d,30d,this_month,this_year',
        ]);

        $period = $validated['period'] ?? 'all';
        $window = $this->resolvePeriodWindow($period, $validated['date_from'] ?? null, $validated['date_to'] ?? null);
        $prevWindow = $this->resolvePreviousWindow($window);

        // 1. Live Current-State Balances (authoritative, never distorted by historical period filters)
        $totalWalletBalance = (float) User::whereRaw("LOWER(COALESCE(role, 'user')) = 'user'")
            ->whereRaw("LOWER(COALESCE(status, 'active')) != 'suspended'")
            ->sum('wallet_balance');

        $activeStatuses = ['awaiting_acceptance', 'funds_secured', 'in_progress', 'submitted', 'buyer_review', 'disputed'];
        $activeDealFunds = (float) Deal::whereNotIn('status', ['completed', 'released', 'declined', 'cancelled'])->sum('amount');
        $activeDealsCount = (int) Deal::whereNotIn('status', ['completed', 'released', 'declined', 'cancelled'])->count();

        // Completed deal settlement proceeds not yet claimed by pending/approved/completed withdrawals
        $completedProceeds = (float) Deal::whereIn('status', ['completed', 'released'])->sum('seller_gets');
        $claimedWithdrawals = (float) WithdrawalRequest::whereIn('status', ['pending', 'processing', 'approved', 'completed'])->sum('amount');
        $pendingWithdrawalsAmount = (float) WithdrawalRequest::whereIn('status', ['pending', 'processing'])->sum('amount');
        $unclaimedSettlements = max(0.0, $completedProceeds - $claimedWithdrawals);
        $readyForWithdrawal = round(min($totalWalletBalance, $unclaimedSettlements), 2);

        // 2. Period-Filtered Financial Flow Metrics (Revenue & Total Financial Activity)
        $revenueStatuses = ['funds_secured', 'in_progress', 'submitted', 'buyer_review', 'completed', 'released'];

        $revenueQuery = Deal::whereIn('status', $revenueStatuses);
        $activityQuery = Transaction::query();
        $completedVolumeQuery = Deal::whereIn('status', ['completed', 'released']);

        if ($window['from'] && $window['to']) {
            $revenueQuery->whereBetween('created_at', [$window['from'], $window['to']]);
            $activityQuery->whereBetween('created_at', [$window['from'], $window['to']]);
            $completedVolumeQuery->whereBetween('created_at', [$window['from'], $window['to']]);
        }

        $totalPlatformRevenue = (float) $revenueQuery->sum('charge_total');
        $totalFinancialActivity = (float) $activityQuery->sum('amount');
        $periodCompletedVolume = (float) $completedVolumeQuery->sum('amount');

        // Real prior-period deltas ONLY when valid historical baseline exists (> 0)
        $revenueDelta = null;
        $activityDelta = null;
        if ($prevWindow) {
            $prevRevenue = (float) Deal::whereIn('status', $revenueStatuses)
                ->whereBetween('created_at', [$prevWindow['from'], $prevWindow['to']])
                ->sum('charge_total');
            $prevActivity = (float) Transaction::whereBetween('created_at', [$prevWindow['from'], $prevWindow['to']])
                ->sum('amount');
            $revenueDelta = $prevRevenue > 0 ? round((($totalPlatformRevenue - $prevRevenue) / $prevRevenue) * 100, 1) : null;
            $activityDelta = $prevActivity > 0 ? round((($totalFinancialActivity - $prevActivity) / $prevActivity) * 100, 1) : null;
        }

        // 3. Interactive Chart Time-Series (Revenue, Active Deals Volume, Completed Deals Volume)
        $chartRange = $validated['chart_range'] ?? ($period !== 'all' ? 'custom' : '30d');
        $chartSeries = $this->buildChartSeries($chartRange, $window);

        // 4. Pending Operational Requests
        $pendingDeposits = Deposit::with('user:id,name')
            ->whereRaw('LOWER(status) = ?', ['pending'])
            ->latest()
            ->take(5)
            ->get()
            ->map(fn (Deposit $d) => [
                'id'        => $d->id,
                'kind'      => 'deposit',
                'title'     => 'Deposit Request #DP-' . $d->id,
                'ref'       => $d->proof_note ?: ('#DP-' . $d->id),
                'amount'    => (float) $d->amount,
                'status'    => ucfirst(strtolower((string) $d->status)),
                'nav'       => 'Deposits',
                'created_at'=> $d->created_at?->toIso8601String(),
                'time_ago'  => $d->created_at?->diffForHumans() ?? 'Recently',
            ]);

        $pendingWithdrawals = WithdrawalRequest::whereIn('status', ['pending', 'processing'])
            ->latest()
            ->take(5)
            ->get()
            ->map(fn (WithdrawalRequest $w) => [
                'id'        => $w->id,
                'kind'      => 'withdrawal',
                'title'     => 'Withdrawal #' . ($w->reference_id ?: ('WD-' . $w->id)),
                'ref'       => $w->reference_id ?: ('WD-' . $w->id),
                'amount'    => (float) $w->amount,
                'status'    => ucfirst(strtolower((string) $w->status)),
                'nav'       => 'Withdrawals',
                'created_at'=> $w->created_at?->toIso8601String(),
                'time_ago'  => $w->created_at?->diffForHumans() ?? 'Recently',
            ]);

        $openReports = Report::with('deal:id,deal_id,amount')
            ->whereRaw("LOWER(COALESCE(status, 'pending')) != 'resolved'")
            ->latest()
            ->take(5)
            ->get()
            ->map(fn (Report $r) => [
                'id'        => $r->id,
                'kind'      => 'dispute',
                'title'     => 'Dispute #' . ($r->deal?->deal_id ?: ('RPT-' . $r->id)),
                'ref'       => $r->deal?->deal_id ?: ('RPT-' . $r->id),
                'amount'    => (float) ($r->deal?->amount ?? 0),
                'status'    => 'Disputed',
                'nav'       => 'Reports',
                'created_at'=> $r->created_at?->toIso8601String(),
                'time_ago'  => $r->created_at?->diffForHumans() ?? 'Recently',
            ]);

        $pendingQueue = $pendingDeposits
            ->concat($pendingWithdrawals)
            ->concat($openReports)
            ->sortByDesc('created_at')
            ->take(6)
            ->values();

        $totalPendingCount = Deposit::whereRaw('LOWER(status) = ?', ['pending'])->count()
            + WithdrawalRequest::whereIn('status', ['pending', 'processing'])->count()
            + Report::whereRaw("LOWER(COALESCE(status, 'pending')) != 'resolved'")->count();

        // 5. Platform Statistics
        $statsRange = $validated['stats_range'] ?? ($period !== 'all' ? 'custom' : '30d');
        $statsWindow = $this->resolvePeriodWindow($statsRange === 'custom' ? $period : $statsRange, $validated['date_from'] ?? null, $validated['date_to'] ?? null);

        $totalUsers = User::whereRaw("LOWER(COALESCE(role, 'user')) = 'user'")->count();
        $verifiedUsers = User::whereRaw("LOWER(COALESCE(role, 'user')) = 'user'")->where('verification_status', 'VERIFIED')->count();
        $suspendedUsers = User::whereRaw("LOWER(COALESCE(role, 'user')) = 'user'")->whereRaw("LOWER(COALESCE(status, 'active')) = 'suspended'")->count();

        $newUsersQuery = User::whereRaw("LOWER(COALESCE(role, 'user')) = 'user'");
        if ($statsWindow['from'] && $statsWindow['to']) {
            $newUsersQuery->whereBetween('created_at', [$statsWindow['from'], $statsWindow['to']]);
        }
        $newUsers = $newUsersQuery->count();

        // 6. Recent Chronological Activity Feed
        $recentActivity = $this->buildRecentActivityFeed();

        return response()->json([
            'success' => true,
            'period'  => [
                'key'   => $period,
                'label' => $window['label'],
                'from'  => $window['from']?->toDateString(),
                'to'    => $window['to']?->toDateString(),
            ],
            'cards' => [
                'total_user_wallet_balance' => round($totalWalletBalance, 2),
                'active_deal_funds'         => round($activeDealFunds, 2),
                'active_deals_count'        => $activeDealsCount,
                'ready_for_withdrawal'      => $readyForWithdrawal,
                'pending_withdrawals_amount'=> round($pendingWithdrawalsAmount, 2),
                'total_platform_revenue'    => round($totalPlatformRevenue, 2),
                'total_financial_activity'  => round($totalFinancialActivity, 2),
                'period_completed_volume'   => round($periodCompletedVolume, 2),
                'deltas' => [
                    'revenue'  => $revenueDelta,
                    'activity' => $activityDelta,
                ],
            ],
            'chart' => [
                'range'  => $chartRange,
                'series' => $chartSeries,
            ],
            'pending_requests' => [
                'total_count' => $totalPendingCount,
                'items'       => $pendingQueue,
            ],
            'platform_stats' => [
                'total_users'     => $totalUsers,
                'new_users'       => $newUsers,
                'verified_users'  => $verifiedUsers,
                'suspended_users' => $suspendedUsers,
                'stats_label'     => $statsWindow['label'],
            ],
            'recent_activity' => $recentActivity,
            'synced_at'       => now()->toIso8601String(),
        ]);
    }

    protected function resolvePeriodWindow(string $period, ?string $customFrom, ?string $customTo): array
    {
        $now = now();
        return match ($period) {
            'today'      => ['from' => $now->copy()->startOfDay(), 'to' => $now->copy()->endOfDay(), 'label' => 'Today'],
            'yesterday'  => ['from' => $now->copy()->subDay()->startOfDay(), 'to' => $now->copy()->subDay()->endOfDay(), 'label' => 'Yesterday'],
            '7d'         => ['from' => $now->copy()->subDays(6)->startOfDay(), 'to' => $now->copy()->endOfDay(), 'label' => 'Last 7 Days'],
            '30d'        => ['from' => $now->copy()->subDays(29)->startOfDay(), 'to' => $now->copy()->endOfDay(), 'label' => 'Last 30 Days'],
            '90d'        => ['from' => $now->copy()->subDays(89)->startOfDay(), 'to' => $now->copy()->endOfDay(), 'label' => 'Last 90 Days'],
            'this_month' => ['from' => $now->copy()->startOfMonth(), 'to' => $now->copy()->endOfDay(), 'label' => 'This Month'],
            'last_month' => ['from' => $now->copy()->subMonthNoOverflow()->startOfMonth(), 'to' => $now->copy()->subMonthNoOverflow()->endOfMonth(), 'label' => 'Last Month'],
            'this_year'  => ['from' => $now->copy()->startOfYear(), 'to' => $now->copy()->endOfDay(), 'label' => 'This Year'],
            'custom'     => [
                'from'  => $customFrom ? Carbon::parse($customFrom)->startOfDay() : $now->copy()->subDays(29)->startOfDay(),
                'to'    => $customTo ? Carbon::parse($customTo)->endOfDay() : $now->copy()->endOfDay(),
                'label' => ($customFrom && $customTo) ? "{$customFrom} to {$customTo}" : 'Custom Range',
            ],
            default      => ['from' => null, 'to' => null, 'label' => 'All Time'],
        };
    }

    protected function resolvePreviousWindow(array $window): ?array
    {
        if (!$window['from'] || !$window['to']) {
            return null;
        }
        $days = max(1, (int) $window['from']->diffInDays($window['to']) + 1);
        return [
            'from' => $window['from']->copy()->subDays($days)->startOfDay(),
            'to'   => $window['from']->copy()->subSecond(),
        ];
    }

    protected function buildChartSeries(string $range, array $window): array
    {
        $now = now();
        $from = match ($range) {
            '7d'     => $now->copy()->subDays(6)->startOfDay(),
            '30d'    => $now->copy()->subDays(29)->startOfDay(),
            '90d'    => $now->copy()->subDays(89)->startOfDay(),
            '1y'     => $now->copy()->subMonths(11)->startOfMonth(),
            'custom' => $window['from'] ?? $now->copy()->subDays(29)->startOfDay(),
            default  => Deal::min('created_at') ? Carbon::parse(Deal::min('created_at'))->startOfMonth() : $now->copy()->subMonths(5)->startOfMonth(),
        };
        $to = ($range === 'custom' && $window['to']) ? $window['to'] : $now->copy()->endOfDay();

        $totalDays = max(1, (int) $from->diffInDays($to) + 1);
        $useMonthly = $range === '1y' || $range === 'all' || $totalDays > 95;

        $deals = Deal::whereBetween('created_at', [$from, $to])
            ->get(['amount', 'charge_total', 'status', 'created_at', 'completed_at']);

        $buckets = [];
        $cursor = $useMonthly ? $from->copy()->startOfMonth() : $from->copy()->startOfDay();
        $limit = 0;

        while ($cursor->lte($to) && $limit < 90) {
            $limit++;
            $key = $useMonthly ? $cursor->format('Y-m') : $cursor->format('Y-m-d');
            $label = $useMonthly ? $cursor->format('M Y') : $cursor->format('M j');
            $buckets[$key] = [
                'key'             => $key,
                'label'           => $label,
                'revenue'         => 0.0,
                'active_deals'    => 0.0,
                'completed_deals' => 0.0,
            ];
            $cursor = $useMonthly ? $cursor->addMonth() : $cursor->addDay();
        }

        $activeExclude = ['completed', 'released', 'declined', 'cancelled'];
        $revenueInclude = ['funds_secured', 'in_progress', 'submitted', 'buyer_review', 'completed', 'released'];

        foreach ($deals as $deal) {
            $k = $useMonthly ? $deal->created_at->format('Y-m') : $deal->created_at->format('Y-m-d');
            if (!isset($buckets[$k])) {
                continue;
            }
            if (in_array($deal->status, $revenueInclude, true)) {
                $buckets[$k]['revenue'] += (float) $deal->charge_total;
            }
            if (!in_array($deal->status, $activeExclude, true)) {
                $buckets[$k]['active_deals'] += (float) $deal->amount;
            }
            if (in_array($deal->status, ['completed', 'released'], true)) {
                $buckets[$k]['completed_deals'] += (float) $deal->amount;
            }
        }

        return array_values(array_map(function ($b) {
            $b['revenue'] = round($b['revenue'], 2);
            $b['active_deals'] = round($b['active_deals'], 2);
            $b['completed_deals'] = round($b['completed_deals'], 2);
            return $b;
        }, $buckets));
    }

    protected function buildRecentActivityFeed(): array
    {
        $events = collect();

        Deposit::latest('updated_at')->take(4)->get()->each(function (Deposit $d) use ($events) {
            $status = ucfirst(strtolower((string) $d->status));
            $events->push([
                'id'        => "dep-{$d->id}",
                'kind'      => 'deposit',
                'tone'      => strtolower((string) $d->status) === 'approved' ? 'green' : 'blue',
                'text'      => "Deposit {$status}: ৳" . number_format((float) $d->amount, 2),
                'time_ago'  => $d->updated_at?->diffForHumans() ?? 'Recently',
                'timestamp' => $d->updated_at?->toIso8601String(),
            ]);
        });

        WithdrawalRequest::latest('updated_at')->take(4)->get()->each(function (WithdrawalRequest $w) use ($events) {
            $status = strtolower((string) $w->status);
            $events->push([
                'id'        => "wd-{$w->id}",
                'kind'      => 'withdrawal',
                'tone'      => in_array($status, ['approved', 'completed'], true) ? 'green' : 'orange',
                'text'      => 'Withdrawal ' . ucfirst($status) . ': ' . ($w->reference_id ?: "#WD-{$w->id}"),
                'time_ago'  => $w->updated_at?->diffForHumans() ?? 'Recently',
                'timestamp' => $w->updated_at?->toIso8601String(),
            ]);
        });

        Deal::latest('updated_at')->take(4)->get()->each(function (Deal $deal) use ($events) {
            $events->push([
                'id'        => "deal-{$deal->id}",
                'kind'      => 'deal',
                'tone'      => in_array($deal->status, ['completed', 'released'], true) ? 'green' : ($deal->status === 'disputed' ? 'red' : 'blue'),
                'text'      => 'Deal ' . ucfirst(str_replace('_', ' ', (string) $deal->status)) . ': ' . ($deal->deal_id ?: "#{$deal->id}"),
                'time_ago'  => $deal->updated_at?->diffForHumans() ?? 'Recently',
                'timestamp' => $deal->updated_at?->toIso8601String(),
            ]);
        });

        User::whereRaw("LOWER(COALESCE(role, 'user')) = 'user'")->latest('created_at')->take(3)->get()->each(function (User $u) use ($events) {
            $events->push([
                'id'        => "usr-{$u->id}",
                'kind'      => 'user',
                'tone'      => 'purple',
                'text'      => 'User registered: @' . ($u->username ?: ('user' . $u->id)),
                'time_ago'  => $u->created_at?->diffForHumans() ?? 'Recently',
                'timestamp' => $u->created_at?->toIso8601String(),
            ]);
        });

        return $events
            ->sortByDesc('timestamp')
            ->take(8)
            ->values()
            ->all();
    }
}
