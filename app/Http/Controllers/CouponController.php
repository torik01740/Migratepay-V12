<?php

namespace App\Http\Controllers;

use App\Models\Coupon;
use App\Models\CouponUsage;
use App\Models\Deal;
use App\Services\AuditLogService;
use App\Services\DecimalSafeMath;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

class CouponController extends Controller
{
    /**
     * Admin: List coupons with filters, sorting, and authoritative KPI metrics.
     */
    public function index(Request $request): JsonResponse
    {
        $query = Coupon::withCount('usages')->withSum('usages as total_discount_sum', 'discount_amount');

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('code', 'like', "%{$search}%")
                    ->orWhere('name', 'like', "%{$search}%")
                    ->orWhere('description', 'like', "%{$search}%");
            });
        }

        if ($type = trim((string) $request->query('discount_type', ''))) {
            if ($type !== 'all') {
                $query->where('discount_type', $type);
            }
        }

        if ($dateFrom = $request->query('date_from')) {
            $query->whereDate('created_at', '>=', $dateFrom);
        }
        if ($dateTo = $request->query('date_to')) {
            $query->whereDate('created_at', '<=', $dateTo);
        }

        if (isset($_GET['min_discount']) && is_numeric($_GET['min_discount'])) {
            $query->where('discount_value', '>=', (float) $_GET['min_discount']);
        }
        if (isset($_GET['max_discount']) && is_numeric($_GET['max_discount'])) {
            $query->where('discount_value', '<=', (float) $_GET['max_discount']);
        }

        $sort = (string) $request->query('sort', 'newest');
        match ($sort) {
            'usage'    => $query->orderByDesc('current_usage')->orderByDesc('created_at'),
            'highest'  => $query->orderByDesc('discount_value')->orderByDesc('created_at'),
            'oldest'   => $query->orderBy('created_at', 'asc'),
            default    => $query->orderBy('created_at', 'desc'),
        };

        $rows = $query->get();

        $statusFilter = strtolower(trim((string) $request->query('status', '')));
        if ($statusFilter && $statusFilter !== 'all') {
            $rows = $rows->filter(function (Coupon $c) use ($statusFilter) {
                if ($statusFilter === 'draft') {
                    return $c->status === 'disabled' || $c->status === 'draft';
                }
                return $c->status === $statusFilter;
            })->values();
        }

        $all = Coupon::all();
        $totalDiscountGranted = DecimalSafeMath::canonicalize((string) (CouponUsage::sum('discount_amount') ?? '0'), 2);
        $totalDealsUsing = Deal::whereNotNull('coupon_id')->count();

        $summary = [
            'total_coupons'             => $all->count(),
            'active_coupons'            => $all->filter(fn (Coupon $c) => $c->status === 'active')->count(),
            'scheduled_coupons'         => $all->filter(fn (Coupon $c) => $c->status === 'scheduled')->count(),
            'expired_coupons'           => $all->filter(fn (Coupon $c) => $c->status === 'expired')->count(),
            'draft_coupons'             => $all->filter(fn (Coupon $c) => $c->status === 'disabled')->count(),
            'paused_coupons'            => $all->filter(fn (Coupon $c) => $c->status === 'paused')->count(),
            'depleted_coupons'          => $all->filter(fn (Coupon $c) => $c->status === 'depleted')->count(),
            'total_uses'                => CouponUsage::count(),
            'total_discount_given'      => $totalDiscountGranted,
            'total_deals_using_coupons' => $totalDealsUsing,
        ];

        return response()->json([
            'success' => true,
            'stats'   => $summary,
            'summary' => $summary,
            'coupons' => $rows,
        ]);
    }

    /**
     * Admin: Store a new fee coupon with full validation.
     */
    public function store(Request $request): JsonResponse
    {
        $normalizedCode = strtoupper(trim((string) $request->input('code', '')));
        $request->merge(['code' => $normalizedCode]);

        $validated = $request->validate([
            'name'                 => 'nullable|string|max:150',
            'code'                 => 'required|string|max:50|unique:coupons,code',
            'description'          => 'nullable|string|max:500',
            'coupon_category'      => 'nullable|string|max:60',
            'discount_type'        => 'required|in:percentage,fixed,fee_waiver',
            'discount_value'       => 'nullable|numeric|min:0',
            'max_discount_amount'  => 'nullable|numeric|min:0',
            'min_deal_amount'      => 'nullable|numeric|min:0',
            'applies_to_fee_side'  => 'nullable|in:all,both,buyer,seller',
            'total_usage_limit'    => 'nullable|integer|min:1',
            'usage_per_user'       => 'nullable|integer|min:1',
            'new_users_only'       => 'nullable|boolean',
            'require_verified'     => 'nullable|boolean',
            'eligible_categories'  => 'nullable|array',
            'eligible_user_groups' => 'nullable|string|max:60',
            'start_date'           => 'nullable|date',
            'expiry_date'          => 'nullable|date|after_or_equal:start_date',
            'is_active'            => 'nullable|boolean',
        ]);

        if ($validated['discount_type'] === 'fee_waiver') {
            $validated['discount_value'] = 100;
        } else {
            $val = (float) ($validated['discount_value'] ?? 0);
            if ($val <= 0) {
                return response()->json(['success' => false, 'message' => 'Discount value must be greater than zero.'], 422);
            }
            if ($validated['discount_type'] === 'percentage' && $val > 100) {
                return response()->json(['success' => false, 'message' => 'Percentage discount cannot exceed 100%.'], 422);
            }
        }

        $validated['is_active'] = array_key_exists('is_active', $validated) ? (bool) $validated['is_active'] : true;
        $validated['applies_to_fee_side'] = $validated['applies_to_fee_side'] ?? 'all';
        $validated['coupon_category'] = $validated['coupon_category'] ?? 'promotional';

        $coupon = Coupon::create($validated);

        AuditLogService::log(
            'marketing.coupon_created',
            "Admin " . (Auth::user()?->email ?? 'system') . " created coupon {$coupon->code} ({$coupon->discount_type})",
            ['coupon_id' => $coupon->id, 'code' => $coupon->code]
        );

        return response()->json([
            'success' => true,
            'message' => 'Coupon created successfully.',
            'coupon'  => $coupon,
        ], 201);
    }

    /**
     * Admin: Show individual coupon with authoritative usage & deal statistics.
     */
    public function show(int $id): JsonResponse
    {
        $coupon = Coupon::findOrFail($id);
        $usages = CouponUsage::with(['user:id,name,email,user_id_string', 'deal:id,deal_id,title,amount,status,created_at'])
            ->where('coupon_id', $id)
            ->orderBy('created_at', 'desc')
            ->get();

        $uniqueUsers = $usages->pluck('user_id')->unique()->count();
        $totalDiscount = DecimalSafeMath::canonicalize((string) ($usages->sum('discount_amount') ?? '0'), 2);
        $remainingUses = $coupon->total_usage_limit
            ? max(0, $coupon->total_usage_limit - $coupon->current_usage)
            : null;

        $timeline = $usages->groupBy(fn ($u) => $u->created_at?->format('Y-m-d'))
            ->map(fn ($group, $date) => [
                'date'        => $date,
                'redemptions' => $group->count(),
                'discount'    => (float) $group->sum('discount_amount'),
            ])
            ->sortKeys()
            ->values()
            ->all();

        return response()->json([
            'success' => true,
            'coupon'  => $coupon,
            'usages'  => $usages,
            'stats'   => [
                'total_uses'           => $usages->count(),
                'remaining_uses'       => $remainingUses,
                'unique_users'         => $uniqueUsers,
                'total_discount_given' => $totalDiscount,
                'average_discount'     => $usages->count() > 0 ? round((float) $usages->avg('discount_amount'), 2) : 0,
                'timeline'             => $timeline,
            ],
        ]);
    }

    /**
     * Admin: Update coupon details safely.
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $coupon = Coupon::findOrFail($id);
        if ($request->has('code')) {
            $request->merge(['code' => strtoupper(trim((string) $request->input('code')))]);
        }

        $validated = $request->validate([
            'name'                 => 'nullable|string|max:150',
            'code'                 => 'required|string|max:50|unique:coupons,code,' . $id,
            'description'          => 'nullable|string|max:500',
            'coupon_category'      => 'nullable|string|max:60',
            'discount_type'        => 'required|in:percentage,fixed,fee_waiver',
            'discount_value'       => 'nullable|numeric|min:0',
            'max_discount_amount'  => 'nullable|numeric|min:0',
            'min_deal_amount'      => 'nullable|numeric|min:0',
            'applies_to_fee_side'  => 'nullable|in:all,both,buyer,seller',
            'total_usage_limit'    => 'nullable|integer|min:1',
            'usage_per_user'       => 'nullable|integer|min:1',
            'new_users_only'       => 'nullable|boolean',
            'require_verified'     => 'nullable|boolean',
            'eligible_categories'  => 'nullable|array',
            'eligible_user_groups' => 'nullable|string|max:60',
            'start_date'           => 'nullable|date',
            'expiry_date'          => 'nullable|date|after_or_equal:start_date',
            'is_active'            => 'nullable|boolean',
        ]);

        if ($validated['discount_type'] === 'fee_waiver') {
            $validated['discount_value'] = 100;
        } else {
            $val = (float) ($validated['discount_value'] ?? 0);
            if ($val <= 0) {
                return response()->json(['success' => false, 'message' => 'Discount value must be greater than zero.'], 422);
            }
            if ($validated['discount_type'] === 'percentage' && $val > 100) {
                return response()->json(['success' => false, 'message' => 'Percentage discount cannot exceed 100%.'], 422);
            }
        }

        $coupon->update($validated);

        AuditLogService::log(
            'marketing.coupon_updated',
            "Admin " . (Auth::user()?->email ?? 'system') . " updated coupon {$coupon->code}",
            ['coupon_id' => $coupon->id, 'code' => $coupon->code]
        );

        return response()->json([
            'success' => true,
            'message' => 'Coupon updated successfully.',
            'coupon'  => $coupon->fresh(),
        ]);
    }

    /**
     * Admin: Duplicate coupon with a unique draft code.
     */
    public function duplicate(int $id): JsonResponse
    {
        $source = Coupon::findOrFail($id);
        $copy = $source->replicate(['current_usage']);
        $copy->name = ($source->name ?: $source->code) . ' (Copy)';
        $copy->code = strtoupper($source->code . '-COPY-' . substr(uniqid(), -3));
        $copy->current_usage = 0;
        $copy->is_active = false;
        $copy->save();

        return response()->json([
            'success' => true,
            'message' => 'Coupon duplicated as inactive draft.',
            'coupon'  => $copy,
        ], 201);
    }

    /**
     * Admin: Toggle active/paused status.
     */
    public function toggleStatus(int $id): JsonResponse
    {
        $coupon = Coupon::findOrFail($id);
        $coupon->update(['is_active' => !$coupon->is_active]);

        AuditLogService::log(
            'marketing.coupon_status_toggled',
            "Admin " . (Auth::user()?->email ?? 'system') . " set coupon {$coupon->code} active=" . ($coupon->is_active ? 'true' : 'false'),
            ['coupon_id' => $coupon->id, 'is_active' => $coupon->is_active]
        );

        return response()->json([
            'success' => true,
            'message' => $coupon->is_active ? 'Coupon activated.' : 'Coupon paused.',
            'coupon'  => $coupon->fresh(),
        ]);
    }

    /**
     * Admin: Safe delete / archival preserving redemption history & historical deal FK links.
     */
    public function destroy(int $id): JsonResponse
    {
        $coupon = Coupon::withCount('usages')->findOrFail($id);

        if ($coupon->usages_count > 0) {
            // Preserve financial history strictly: deactivate + soft-archive instead of erasing usages
            $coupon->update(['is_active' => false]);
            $coupon->delete();

            return response()->json([
                'success'  => true,
                'archived' => true,
                'message'  => "Coupon {$coupon->code} has {$coupon->usages_count} historical redemption(s) and was safely archived without erasing transaction records.",
            ]);
        }

        $coupon->delete();

        return response()->json([
            'success' => true,
            'message' => 'Coupon deleted cleanly.',
        ]);
    }

    /**
     * Admin: Authoritative Coupon Analytics report across date ranges.
     */
    public function analytics(Request $request): JsonResponse
    {
        $range = (string) $request->query('range', '30d');
        $startDate = $request->query('start_date');
        $endDate = $request->query('end_date');

        $from = match ($range) {
            '7d'     => now()->subDays(7)->startOfDay(),
            '90d'    => now()->subDays(90)->startOfDay(),
            'custom' => $startDate ? \Carbon\Carbon::parse($startDate)->startOfDay() : now()->subDays(30)->startOfDay(),
            default  => now()->subDays(30)->startOfDay(),
        };
        $to = ($range === 'custom' && $endDate)
            ? \Carbon\Carbon::parse($endDate)->endOfDay()
            : now()->endOfDay();

        $usageQuery = CouponUsage::with(['coupon:id,code,name,discount_type,discount_value,total_usage_limit,current_usage', 'user:id,name,email,user_id_string', 'deal:id,deal_id,title,amount,status,created_at'])
            ->whereBetween('created_at', [$from, $to]);

        if ($couponId = $request->query('coupon_id')) {
            $usageQuery->where('coupon_id', (int) $couponId);
        }

        $usages = $usageQuery->orderByDesc('created_at')->get();
        $totalDealsInPeriod = Deal::whereBetween('created_at', [$from, $to])->count();
        $dealsWithCoupon = $usages->pluck('deal_id')->unique()->count();
        $conversionRate = $totalDealsInPeriod > 0
            ? round(($dealsWithCoupon / $totalDealsInPeriod) * 100, 1)
            : 0.0;

        $totalDiscountGranted = DecimalSafeMath::canonicalize((string) ($usages->sum('discount_amount') ?? '0'), 2);

        $limitedCoupons = Coupon::whereNotNull('total_usage_limit')->get();
        $remainingUses = $limitedCoupons->sum(fn (Coupon $c) => max(0, $c->total_usage_limit - $c->current_usage));

        $chartSeries = $usages->groupBy(fn (CouponUsage $u) => $u->created_at?->format('Y-m-d'))
            ->map(fn ($group, $date) => [
                'date'        => $date,
                'label'       => \Carbon\Carbon::parse($date)->format('M d'),
                'redemptions' => $group->count(),
                'discount'    => (float) $group->sum('discount_amount'),
                'deals'       => $group->pluck('deal_id')->unique()->count(),
            ])
            ->sortKeys()
            ->values()
            ->all();

        $topCoupons = CouponUsage::select('coupon_id', DB::raw('COUNT(*) as redemptions'), DB::raw('SUM(discount_amount) as discount_total'))
            ->whereBetween('created_at', [$from, $to])
            ->groupBy('coupon_id')
            ->orderByDesc('redemptions')
            ->with('coupon:id,code,name,discount_type')
            ->limit(6)
            ->get()
            ->map(fn ($row) => [
                'coupon_id'      => $row->coupon_id,
                'code'           => $row->coupon?->code ?? '—',
                'name'           => $row->coupon?->name ?: ($row->coupon?->code ?? 'Coupon'),
                'discount_type'  => $row->coupon?->discount_type ?? 'percentage',
                'redemptions'    => (int) $row->redemptions,
                'discount_total' => DecimalSafeMath::canonicalize((string) ($row->discount_total ?? '0'), 2),
            ])->all();

        $recentActivity = $usages->take(20)->map(fn (CouponUsage $u) => [
            'id'              => $u->id,
            'coupon_id'       => $u->coupon_id,
            'coupon_code'     => $u->coupon?->code ?? '—',
            'user_ref'        => $u->user?->email ?? $u->user?->name ?? 'User',
            'user_id_string'  => $u->user?->user_id_string,
            'original_charge' => $u->original_charge,
            'discount_amount' => $u->discount_amount,
            'final_charge'    => $u->final_charge,
            'deal_code'       => $u->deal?->deal_id ?? ('#' . $u->deal_id),
            'deal_status'     => $u->deal?->status ?? 'recorded',
            'created_at'      => $u->created_at?->toIso8601String(),
        ])->all();

        return response()->json([
            'success' => true,
            'overview' => [
                'total_redemptions'      => $usages->count(),
                'total_discount_granted' => $totalDiscountGranted,
                'deals_generated'        => $dealsWithCoupon,
                'conversion_rate'        => $conversionRate,
                'remaining_uses'         => $remainingUses,
            ],
            'chart'           => $chartSeries,
            'top_coupons'     => $topCoupons,
            'recent_activity' => $recentActivity,
        ]);
    }
}
