<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Banner;
use App\Services\AuditLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class BannerController extends Controller
{
    /**
     * Resolve live banners grouped by real homepage placement slot.
     */
    public static function resolveHomepageSlots(): array
    {
        $slots = [
            'above_header'     => null,
            'below_header'     => null,
            'between_sections' => null,
            'promo_section'    => null,
            'above_footer'     => null,
            'below_footer'     => null,
        ];

        try {
            $banners = Banner::active()->get();
            foreach ($banners as $b) {
                $slot = $b->placement ?: 'above_header';
                if (!array_key_exists($slot, $slots)) {
                    continue;
                }
                // Priority-ordered first live banner wins per slot
                if ($slots[$slot] === null) {
                    $slots[$slot] = $b;
                }
            }
        } catch (\Throwable $e) {
            // Safe fallback if table isn't ready yet
        }

        return $slots;
    }

    /**
     * Admin: List all banners with search, filter, sort, and real KPI summary.
     */
    public function index(Request $request): JsonResponse
    {
        $includeTemplates = $request->boolean('templates_only');
        $query = Banner::query()->where('is_template', $includeTemplates);

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('description', 'like', "%{$search}%")
                    ->orWhere('placement', 'like', "%{$search}%");
            });
        }

        if ($placement = trim((string) $request->query('placement', ''))) {
            if ($placement !== 'all') {
                $query->where('placement', $placement);
            }
        }

        if ($campaignType = trim((string) $request->query('campaign_type', ''))) {
            if ($campaignType !== 'all') {
                $query->where('campaign_type', $campaignType);
            }
        }

        if ($dateFrom = $request->query('date_from')) {
            $query->whereDate('created_at', '>=', $dateFrom);
        }
        if ($dateTo = $request->query('date_to')) {
            $query->whereDate('created_at', '<=', $dateTo);
        }

        $sort = (string) $request->query('sort', 'newest');
        switch ($sort) {
            case 'priority':
                $query->orderBy('priority', 'asc')->orderByDesc('updated_at');
                break;
            case 'performance':
                $query->orderByDesc('clicks_count')->orderByDesc('views_count');
                break;
            case 'oldest':
                $query->orderBy('created_at', 'asc');
                break;
            case 'newest':
            default:
                $query->orderBy('priority', 'asc')->orderByDesc('created_at');
                break;
        }

        $allNonTemplate = Banner::where('is_template', false)->get();
        $summary = [
            'total'     => $allNonTemplate->count(),
            'published' => $allNonTemplate->filter(fn (Banner $b) => $b->effective_status === 'active')->count(),
            'scheduled' => $allNonTemplate->filter(fn (Banner $b) => $b->effective_status === 'scheduled')->count(),
            'drafts'    => $allNonTemplate->filter(fn (Banner $b) => $b->effective_status === 'draft')->count(),
            'expired'   => $allNonTemplate->filter(fn (Banner $b) => $b->effective_status === 'expired')->count(),
            'paused'    => $allNonTemplate->filter(fn (Banner $b) => $b->effective_status === 'paused')->count(),
        ];

        $banners = $query->get()->map(function (Banner $b) {
            $b->setAttribute('effective_status', $b->effective_status);
            return $b;
        });

        $statusFilter = strtolower(trim((string) $request->query('status', '')));
        if ($statusFilter && $statusFilter !== 'all') {
            $banners = $banners->filter(function (Banner $b) use ($statusFilter) {
                $eff = $b->effective_status;
                if ($statusFilter === 'published') {
                    return $eff === 'active';
                }
                if ($statusFilter === 'drafts') {
                    return $eff === 'draft';
                }
                return $eff === $statusFilter;
            })->values();
        }

        return response()->json([
            'success' => true,
            'data'    => $banners,
            'banners' => $banners,
            'summary' => $summary,
        ]);
    }

    /**
     * Public: List active banners for frontend display.
     */
    public function publicIndex(): JsonResponse
    {
        $banners = Banner::active()->get();
        return response()->json([
            'success' => true,
            'data'    => $banners,
            'slots'   => self::resolveHomepageSlots(),
        ]);
    }

    /**
     * Public: Safely track real homepage banner impression or click.
     */
    public function publicTrack(Request $request, Banner $banner): JsonResponse
    {
        $validated = $request->validate([
            'event' => 'required|in:view,click',
        ]);

        if ($banner->effective_status !== 'active') {
            return response()->json(['success' => false], 404);
        }

        if ($validated['event'] === 'click') {
            $banner->increment('clicks_count');
        } else {
            $banner->increment('views_count');
        }

        return response()->json(['success' => true]);
    }

    /**
     * Admin: Store a new banner or custom saved template.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name'              => 'required|string|max:255',
            'description'       => 'nullable|string|max:500',
            'campaign_type'     => 'nullable|string|max:60',
            'status'            => 'required|string|in:active,scheduled,draft,expired,disabled,paused',
            'placement'         => 'required|string|in:' . implode(',', Banner::PLACEMENTS),
            'priority'          => 'nullable|integer|min:1|max:999',
            'position_behavior' => 'nullable|string|in:static,sticky,fixed',
            'start_date'        => 'nullable|date',
            'end_date'          => 'nullable|date|after_or_equal:start_date',
            'targeting'         => 'nullable|array',
            'design'            => 'nullable|array',
            'elements'          => 'nullable|array',
            'is_template'       => 'nullable|boolean',
        ]);

        $validated['position_behavior'] = $validated['position_behavior'] ?? 'static';
        $validated['priority'] = $validated['priority'] ?? 10;
        $validated['campaign_type'] = $validated['campaign_type'] ?? 'promotional';
        $validated['status'] = $validated['status'] === 'paused' ? 'disabled' : $validated['status'];

        $banner = Banner::create($validated);
        $banner->setAttribute('effective_status', $banner->effective_status);

        AuditLogService::log(
            'marketing.banner_created',
            "Admin " . (Auth::user()?->email ?? 'system') . " created banner '{$banner->name}' ({$banner->status})",
            ['banner_id' => $banner->id, 'placement' => $banner->placement]
        );

        return response()->json(['success' => true, 'data' => $banner, 'banner' => $banner], 201);
    }

    /**
     * Admin: Show a single banner.
     */
    public function show(Banner $banner): JsonResponse
    {
        $banner->setAttribute('effective_status', $banner->effective_status);
        return response()->json(['success' => true, 'data' => $banner, 'banner' => $banner]);
    }

    /**
     * Admin: Update a banner.
     */
    public function update(Request $request, Banner $banner): JsonResponse
    {
        $validated = $request->validate([
            'name'              => 'sometimes|string|max:255',
            'description'       => 'nullable|string|max:500',
            'campaign_type'     => 'nullable|string|max:60',
            'status'            => 'sometimes|string|in:active,scheduled,draft,expired,disabled,paused',
            'placement'         => 'sometimes|string|in:' . implode(',', Banner::PLACEMENTS),
            'priority'          => 'nullable|integer|min:1|max:999',
            'position_behavior' => 'sometimes|string|in:static,sticky,fixed',
            'start_date'        => 'nullable|date',
            'end_date'          => 'nullable|date|after_or_equal:start_date',
            'targeting'         => 'nullable|array',
            'design'            => 'nullable|array',
            'elements'          => 'nullable|array',
            'is_template'       => 'nullable|boolean',
        ]);

        if (isset($validated['status']) && $validated['status'] === 'paused') {
            $validated['status'] = 'disabled';
        }

        $banner->update($validated);
        $fresh = $banner->fresh();
        $fresh->setAttribute('effective_status', $fresh->effective_status);

        AuditLogService::log(
            'marketing.banner_updated',
            "Admin " . (Auth::user()?->email ?? 'system') . " updated banner #{$banner->id} '{$fresh->name}'",
            ['banner_id' => $banner->id, 'status' => $fresh->status]
        );

        return response()->json(['success' => true, 'data' => $fresh, 'banner' => $fresh]);
    }

    /**
     * Admin: Duplicate a banner cleanly as a draft.
     */
    public function duplicate(Banner $banner): JsonResponse
    {
        $copy = $banner->replicate(['views_count', 'clicks_count']);
        $copy->name = $banner->name . ' (Copy)';
        $copy->status = 'draft';
        $copy->is_template = false;
        $copy->views_count = 0;
        $copy->clicks_count = 0;
        $copy->save();
        $copy->setAttribute('effective_status', $copy->effective_status);

        return response()->json(['success' => true, 'data' => $copy, 'banner' => $copy], 201);
    }

    /**
     * Admin: Quick status toggle (publish / pause / draft).
     */
    public function toggleStatus(Request $request, Banner $banner): JsonResponse
    {
        $validated = $request->validate([
            'status' => 'required|in:active,disabled,paused,draft,scheduled',
        ]);
        $next = $validated['status'] === 'paused' ? 'disabled' : $validated['status'];
        $banner->update(['status' => $next]);
        $fresh = $banner->fresh();
        $fresh->setAttribute('effective_status', $fresh->effective_status);

        AuditLogService::log(
            'marketing.banner_status_changed',
            "Admin " . (Auth::user()?->email ?? 'system') . " set banner #{$banner->id} status to {$next}",
            ['banner_id' => $banner->id, 'status' => $next]
        );

        return response()->json(['success' => true, 'data' => $fresh, 'banner' => $fresh]);
    }

    /**
     * Admin: Delete a banner safely.
     */
    public function destroy(Banner $banner): JsonResponse
    {
        $id = $banner->id;
        $name = $banner->name;
        $banner->delete();

        AuditLogService::log(
            'marketing.banner_deleted',
            "Admin " . (Auth::user()?->email ?? 'system') . " deleted banner #{$id} ({$name})",
            ['banner_id' => $id]
        );

        return response()->json(['success' => true, 'message' => 'Banner deleted successfully.']);
    }
}
