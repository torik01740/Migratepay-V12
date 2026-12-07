<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\BroadcastCampaign;
use App\Models\BroadcastRecipient;
use App\Models\Notification;
use App\Models\User;
use App\Services\AuditLogService;
use App\Services\BroadcastService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class BroadcastController extends Controller
{
    public function __construct(
        protected BroadcastService $broadcastService
    ) {}

    /**
     * Admin: List all broadcast campaigns + KPI summary + process due scheduled campaigns safely.
     */
    public function index(Request $request): JsonResponse
    {
        $this->broadcastService->processDueScheduledCampaigns();

        $query = BroadcastCampaign::with('creator:id,name,email');

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('title', 'like', "%{$search}%")
                    ->orWhere('plain_text', 'like', "%{$search}%");
            });
        }

        if ($category = trim((string) $request->query('category', ''))) {
            if ($category !== 'all') {
                $query->where('category', $category);
            }
        }

        if ($audience = trim((string) $request->query('audience_type', ''))) {
            if ($audience !== 'all_segments') {
                $query->where('audience_type', $audience);
            }
        }

        if ($status = trim((string) $request->query('status', ''))) {
            if ($status !== 'all') {
                $query->where('status', $status);
            }
        }

        if ($dateFrom = $request->query('date_from')) {
            $query->whereDate('created_at', '>=', $dateFrom);
        }
        if ($dateTo = $request->query('date_to')) {
            $query->whereDate('created_at', '<=', $dateTo);
        }

        $sort = (string) $request->query('sort', 'newest');
        match ($sort) {
            'oldest'     => $query->orderBy('created_at', 'asc'),
            'recipients' => $query->orderByDesc('estimated_recipients')->orderByDesc('created_at'),
            'delivered'  => $query->orderByDesc('delivered_count')->orderByDesc('created_at'),
            default      => $query->orderByDesc('created_at'),
        };

        $campaigns = $query->get();

        $summary = [
            'total_broadcasts' => BroadcastCampaign::count(),
            'total_recipients' => (int) BroadcastCampaign::sum('estimated_recipients'),
            'delivered'        => (int) BroadcastCampaign::sum('delivered_count'),
            'failed'           => (int) BroadcastCampaign::sum('failed_count'),
            'scheduled'        => BroadcastCampaign::where('status', 'scheduled')->count(),
            'drafts'           => BroadcastCampaign::where('status', 'draft')->count(),
            'sent'             => BroadcastCampaign::whereIn('status', ['sent', 'partially_failed'])->count(),
        ];

        return response()->json([
            'success'    => true,
            'broadcasts' => $campaigns,
            'summary'    => $summary,
            'audiences'  => BroadcastService::SUPPORTED_AUDIENCES,
            'categories' => BroadcastService::SUPPORTED_CATEGORIES,
        ]);
    }

    /**
     * Admin: Estimate audience recipient count and preview sample users.
     */
    public function audiencePreview(Request $request): JsonResponse
    {
        $audienceType = (string) $request->query('audience_type', 'all');
        $userIds = $request->query('user_ids', []);
        if (is_string($userIds)) {
            $userIds = array_filter(explode(',', $userIds));
        }
        $excludeIds = $request->query('exclude_user_ids', []);
        if (is_string($excludeIds)) {
            $excludeIds = array_filter(explode(',', $excludeIds));
        }

        $preview = $this->broadcastService->previewAudience($audienceType, [
            'user_ids'         => $userIds,
            'exclude_user_ids' => $excludeIds,
            'search'           => $request->query('search'),
        ]);

        return response()->json(array_merge(['success' => true], $preview));
    }

    /**
     * Admin: Search real users by name, email, username, or User ID for targeted selection.
     */
    public function userSearch(Request $request): JsonResponse
    {
        $q = trim((string) $request->query('search', ''));
        $users = User::query()
            ->where('status', 'active')
            ->when($q !== '', function ($query) use ($q) {
                $query->where(function ($sub) use ($q) {
                    $sub->where('name', 'like', "%{$q}%")
                        ->orWhere('email', 'like', "%{$q}%")
                        ->orWhere('user_id_string', 'like', "%{$q}%")
                        ->orWhere('username', 'like', "%{$q}%");
                });
            })
            ->orderBy('name', 'asc')
            ->limit(25)
            ->get(['id', 'name', 'email', 'username', 'user_id_string', 'role', 'verification_status']);

        return response()->json(['success' => true, 'users' => $users]);
    }

    /**
     * Admin: Create a broadcast (Draft, Scheduled, or Immediate Dispatch).
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'title'            => 'required|string|max:200',
            'message'          => 'required|string|min:2|max:10000',
            'category'         => 'required|string|in:' . implode(',', array_keys(BroadcastService::SUPPORTED_CATEGORIES)),
            'priority'         => 'nullable|in:normal,high,urgent',
            'audience_type'    => 'required|string|in:' . implode(',', array_keys(BroadcastService::SUPPORTED_AUDIENCES)),
            'audience_filters' => 'nullable|array',
            'attachment_url'   => 'nullable|string|max:500',
            'cta_label'        => 'nullable|string|max:120',
            'cta_url'          => 'nullable|string|max:500',
            'action'           => 'nullable|in:draft,schedule,send',
            'scheduled_at'     => 'nullable|date|after:now',
        ]);

        $action = $validated['action'] ?? 'draft';
        if ($action === 'schedule' && empty($validated['scheduled_at'])) {
            return response()->json(['success' => false, 'message' => 'Scheduled date & time is required.'], 422);
        }

        $sanitizedHtml = $this->broadcastService->sanitizeHtml($validated['message']);
        $plain = trim(strip_tags($sanitizedHtml));
        $filters = $validated['audience_filters'] ?? [];
        $estCount = $this->broadcastService->buildAudienceQuery($validated['audience_type'], $filters)->count();

        if ($action === 'send' && $estCount === 0) {
            return response()->json(['success' => false, 'message' => 'No active recipients match the selected audience.'], 422);
        }

        $campaign = BroadcastCampaign::create([
            'created_by'           => Auth::id(),
            'title'                => trim($validated['title']),
            'message'              => $sanitizedHtml,
            'plain_text'           => $plain,
            'category'             => $validated['category'],
            'priority'             => $validated['priority'] ?? 'normal',
            'audience_type'        => $validated['audience_type'],
            'audience_filters'     => $filters,
            'attachment_url'       => $validated['attachment_url'] ?? null,
            'cta_label'            => $validated['cta_label'] ?? null,
            'cta_url'              => $validated['cta_url'] ?? null,
            'is_rich_text'         => true,
            'status'               => $action === 'schedule' ? 'scheduled' : 'draft',
            'scheduled_at'         => $action === 'schedule' ? $validated['scheduled_at'] : null,
            'estimated_recipients' => $estCount,
        ]);

        if ($action === 'send') {
            $campaign = $this->broadcastService->enqueueOrDispatch($campaign, true);
        }

        AuditLogService::log(
            'marketing.broadcast_created',
            "Admin " . (Auth::user()?->email ?? 'system') . " created broadcast #{$campaign->id} '{$campaign->title}' ({$campaign->status})",
            ['campaign_id' => $campaign->id, 'audience' => $campaign->audience_type, 'est_recipients' => $estCount]
        );

        return response()->json([
            'success'   => true,
            'message'   => $action === 'send' ? 'Broadcast dispatched.' : ($action === 'schedule' ? 'Broadcast scheduled.' : 'Broadcast saved as draft.'),
            'broadcast' => $campaign,
        ], 201);
    }

    /**
     * Admin: Update a Draft or Scheduled broadcast only (immutable once sent).
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $campaign = BroadcastCampaign::findOrFail($id);

        if (!in_array($campaign->status, ['draft', 'scheduled'], true)) {
            return response()->json([
                'success' => false,
                'message' => 'Already-dispatched or cancelled broadcasts cannot have historical content altered.',
            ], 422);
        }

        $validated = $request->validate([
            'title'            => 'required|string|max:200',
            'message'          => 'required|string|min:2|max:10000',
            'category'         => 'required|string|in:' . implode(',', array_keys(BroadcastService::SUPPORTED_CATEGORIES)),
            'priority'         => 'nullable|in:normal,high,urgent',
            'audience_type'    => 'required|string|in:' . implode(',', array_keys(BroadcastService::SUPPORTED_AUDIENCES)),
            'audience_filters' => 'nullable|array',
            'attachment_url'   => 'nullable|string|max:500',
            'cta_label'        => 'nullable|string|max:120',
            'cta_url'          => 'nullable|string|max:500',
            'action'           => 'nullable|in:draft,schedule,send',
            'scheduled_at'     => 'nullable|date|after:now',
        ]);

        $action = $validated['action'] ?? ($campaign->status === 'scheduled' ? 'schedule' : 'draft');
        if ($action === 'schedule' && empty($validated['scheduled_at'])) {
            return response()->json(['success' => false, 'message' => 'Scheduled date & time is required.'], 422);
        }

        $sanitizedHtml = $this->broadcastService->sanitizeHtml($validated['message']);
        $filters = $validated['audience_filters'] ?? [];
        $estCount = $this->broadcastService->buildAudienceQuery($validated['audience_type'], $filters)->count();

        $campaign->update([
            'title'                => trim($validated['title']),
            'message'              => $sanitizedHtml,
            'plain_text'           => trim(strip_tags($sanitizedHtml)),
            'category'             => $validated['category'],
            'priority'             => $validated['priority'] ?? 'normal',
            'audience_type'        => $validated['audience_type'],
            'audience_filters'     => $filters,
            'attachment_url'       => $validated['attachment_url'] ?? null,
            'cta_label'            => $validated['cta_label'] ?? null,
            'cta_url'              => $validated['cta_url'] ?? null,
            'status'               => $action === 'schedule' ? 'scheduled' : 'draft',
            'scheduled_at'         => $action === 'schedule' ? $validated['scheduled_at'] : null,
            'estimated_recipients' => $estCount,
        ]);

        if ($action === 'send') {
            $campaign = $this->broadcastService->enqueueOrDispatch($campaign, true);
        }

        return response()->json([
            'success'   => true,
            'message'   => 'Broadcast updated.',
            'broadcast' => $campaign->fresh(),
        ]);
    }

    /**
     * Admin: Show single broadcast + recipient-level delivery records.
     */
    public function show(int $id): JsonResponse
    {
        $campaign = BroadcastCampaign::with('creator:id,name,email')->findOrFail($id);
        $recipients = BroadcastRecipient::with('user:id,name,email,user_id_string,role')
            ->where('campaign_id', $id)
            ->orderByDesc('updated_at')
            ->limit(200)
            ->get();

        return response()->json([
            'success'    => true,
            'broadcast'  => $campaign,
            'recipients' => $recipients,
        ]);
    }

    /**
     * Admin: Duplicate any broadcast as a draft cleanly.
     */
    public function duplicate(int $id): JsonResponse
    {
        $src = BroadcastCampaign::findOrFail($id);
        $copy = $src->replicate(['status', 'sent_at', 'delivered_count', 'failed_count', 'read_count', 'click_count']);
        $copy->title = $src->title . ' (Copy)';
        $copy->status = 'draft';
        $copy->scheduled_at = null;
        $copy->sent_at = null;
        $copy->delivered_count = 0;
        $copy->failed_count = 0;
        $copy->read_count = 0;
        $copy->click_count = 0;
        $copy->created_by = Auth::id();
        $copy->save();

        return response()->json(['success' => true, 'broadcast' => $copy], 201);
    }

    /**
     * Admin: Cancel scheduled broadcast.
     */
    public function cancel(int $id): JsonResponse
    {
        $campaign = BroadcastCampaign::findOrFail($id);
        if (!in_array($campaign->status, ['scheduled', 'queued'], true)) {
            return response()->json(['success' => false, 'message' => 'Only scheduled or queued broadcasts can be cancelled.'], 422);
        }
        $campaign->update(['status' => 'cancelled']);

        return response()->json(['success' => true, 'message' => 'Broadcast cancelled.', 'broadcast' => $campaign->fresh()]);
    }

    /**
     * Admin: Retry ONLY failed recipient deliveries.
     */
    public function retry(int $id): JsonResponse
    {
        $campaign = BroadcastCampaign::findOrFail($id);
        try {
            $updated = $this->broadcastService->retryFailed($campaign);
            return response()->json([
                'success'   => true,
                'message'   => 'Failed deliveries retried.',
                'broadcast' => $updated,
            ]);
        } catch (RuntimeException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    /**
     * Admin: Send a controlled test notification ONLY to the authenticated admin's own account.
     */
    public function testSend(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'title'    => 'required|string|max:200',
            'message'  => 'required|string|max:5000',
            'category' => 'nullable|string|max:60',
        ]);

        $admin = Auth::user();
        $plain = trim(strip_tags($this->broadcastService->sanitizeHtml($validated['message'])));

        $notif = Notification::create([
            'user_id' => $admin->id,
            'type'    => $validated['category'] ?? 'announcement',
            'title'   => '[TEST] ' . trim($validated['title']),
            'message' => $plain,
            'is_read' => false,
        ]);

        return response()->json([
            'success'      => true,
            'message'      => "Test notification sent strictly to your admin account ({$admin->email}).",
            'notification' => $notif,
        ]);
    }

    /**
     * Admin: Authoritative Broadcast Analytics across date range.
     */
    public function analytics(Request $request): JsonResponse
    {
        $this->broadcastService->processDueScheduledCampaigns();

        $range = (string) $request->query('range', '30d');
        $from = match ($range) {
            '7d'     => now()->subDays(7)->startOfDay(),
            '90d'    => now()->subDays(90)->startOfDay(),
            'custom' => $request->query('start_date') ? \Carbon\Carbon::parse($request->query('start_date'))->startOfDay() : now()->subDays(30)->startOfDay(),
            default  => now()->subDays(30)->startOfDay(),
        };
        $to = ($range === 'custom' && $request->query('end_date'))
            ? \Carbon\Carbon::parse($request->query('end_date'))->endOfDay()
            : now()->endOfDay();

        $campaigns = BroadcastCampaign::whereIn('status', ['sent', 'partially_failed', 'failed', 'queued', 'sending'])
            ->whereBetween(DB::raw('COALESCE(sent_at, created_at)'), [$from, $to])
            ->orderByDesc('sent_at')
            ->get();

        $totalRecipients = (int) $campaigns->sum('estimated_recipients');
        $delivered = (int) $campaigns->sum('delivered_count');
        $failed = (int) $campaigns->sum('failed_count');
        $read = (int) $campaigns->sum('read_count');
        $clicks = (int) $campaigns->sum('click_count');
        $pending = max(0, $totalRecipients - $delivered - $failed);

        $deliveryRate = $totalRecipients > 0 ? round(($delivered / $totalRecipients) * 100, 1) : 0.0;
        $readRate = $delivered > 0 ? round(($read / $delivered) * 100, 1) : 0.0;
        $clickRate = $delivered > 0 ? round(($clicks / $delivered) * 100, 1) : 0.0;

        $chart = $campaigns->groupBy(fn (BroadcastCampaign $c) => ($c->sent_at ?? $c->created_at)?->format('Y-m-d'))
            ->map(fn ($group, $date) => [
                'date'      => $date,
                'label'     => \Carbon\Carbon::parse($date)->format('M d'),
                'delivered' => (int) $group->sum('delivered_count'),
                'read'      => (int) $group->sum('read_count'),
                'clicks'    => (int) $group->sum('click_count'),
            ])
            ->sortKeys()
            ->values()
            ->all();

        $topBroadcasts = $campaigns->sortByDesc('delivered_count')->take(5)->values()->map(function (BroadcastCampaign $c) {
            $delRate = $c->estimated_recipients > 0 ? round(($c->delivered_count / $c->estimated_recipients) * 100, 1) : 0.0;
            return [
                'id'                   => $c->id,
                'title'                => $c->title,
                'category'             => $c->category,
                'status'               => $c->status,
                'estimated_recipients' => $c->estimated_recipients,
                'delivered_count'      => $c->delivered_count,
                'read_count'           => $c->read_count,
                'click_count'          => $c->click_count,
                'delivery_rate'        => $delRate,
                'sent_at'              => ($c->sent_at ?? $c->created_at)?->toIso8601String(),
            ];
        })->all();

        $recentActivity = $campaigns->take(8)->map(fn (BroadcastCampaign $c) => [
            'id'         => $c->id,
            'title'      => $c->title,
            'status'     => $c->status,
            'delivered'  => $c->delivered_count,
            'read'       => $c->read_count,
            'clicks'     => $c->click_count,
            'at'         => ($c->sent_at ?? $c->updated_at ?? $c->created_at)?->toIso8601String(),
        ])->all();

        return response()->json([
            'success' => true,
            'overview' => [
                'total_recipients' => $totalRecipients,
                'delivered'        => $delivered,
                'read'             => $read,
                'clicks'           => $clicks,
                'failed'           => $failed,
                'pending'          => $pending,
                'delivery_rate'    => $deliveryRate,
                'read_rate'        => $readRate,
                'click_rate'       => $clickRate,
            ],
            'chart'           => $chart,
            'top_broadcasts'  => $topBroadcasts,
            'recent_activity' => $recentActivity,
        ]);
    }
}
