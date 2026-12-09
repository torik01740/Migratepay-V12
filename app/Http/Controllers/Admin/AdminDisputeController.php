<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Deal;
use App\Models\DisputeActivityLog;
use App\Models\DisputeMessage;
use App\Models\Notification;
use App\Models\Report;
use App\Models\User;
use App\Services\AuditLogService;
use App\Services\DealService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class AdminDisputeController extends Controller
{
    public const VALID_STATUSES = [
        'open',
        'under_review',
        'awaiting_buyer',
        'awaiting_seller',
        'escalated',
        'resolved',
        'closed',
    ];

    public function __construct(
        protected DealService $dealService
    ) {}

    /**
     * Disputes & Deals Management listing with real DB KPIs, filters & pagination.
     */
    public function index(Request $request): JsonResponse
    {
        $summary = [
            'total_deals'        => Deal::count(),
            'ongoing_deals'      => Deal::whereIn('status', ['awaiting_acceptance', 'funds_secured', 'buyer_review'])->count(),
            'disputed_deals'     => Deal::where('status', 'disputed')->count(),
            'completed_deals'    => Deal::whereIn('status', ['completed', 'released'])->count(),
            'total_disputes'     => Report::count(),
            'active_disputes'    => Report::whereIn('status', ['open', 'under_review', 'awaiting_buyer', 'awaiting_seller', 'escalated'])->count(),
            'open'               => Report::where('status', 'open')->count(),
            'under_review'       => Report::where('status', 'under_review')->count(),
            'awaiting_response'  => Report::whereIn('status', ['awaiting_buyer', 'awaiting_seller'])->count(),
            'escalated'          => Report::where('status', 'escalated')->count(),
            'resolved_disputes'  => Report::whereIn('status', ['resolved', 'closed'])->count(),
        ];

        $query = Deal::with([
            'initiator:id,name,username,display_name,email,profile_photo',
            'counterparty:id,name,username,display_name,email,profile_photo',
            'category:id,name,slug,icon',
            'reports' => fn ($q) => $q->with([
                'reporter:id,name,username,display_name',
                'assignedStaff:id,name,username,display_name',
            ])->orderByDesc('created_at'),
        ]);

        if ($search = trim((string) $request->query('search', ''))) {
            $like = '%' . addcslashes($search, '%_') . '%';
            $query->where(function ($q) use ($like) {
                $q->where('deal_id', 'like', $like)
                    ->orWhere('title', 'like', $like)
                    ->orWhere('counterparty_email', 'like', $like)
                    ->orWhereHas('initiator', fn ($uq) => $uq->where('name', 'like', $like)->orWhere('username', 'like', $like)->orWhere('email', 'like', $like))
                    ->orWhereHas('counterparty', fn ($uq) => $uq->where('name', 'like', $like)->orWhere('username', 'like', $like)->orWhere('email', 'like', $like))
                    ->orWhereHas('reports', fn ($rq) => $rq->where('dispute_code', 'like', $like)->orWhere('reason', 'like', $like));
            });
        }

        if ($dealStatus = trim((string) $request->query('deal_status', 'all'))) {
            if ($dealStatus !== 'all') {
                if ($dealStatus === 'ongoing') {
                    $query->whereIn('status', ['awaiting_acceptance', 'funds_secured', 'buyer_review']);
                } elseif ($dealStatus === 'completed') {
                    $query->whereIn('status', ['completed', 'released']);
                } elseif ($dealStatus === 'cancelled') {
                    $query->whereIn('status', ['cancelled', 'declined']);
                } else {
                    $query->where('status', $dealStatus);
                }
            }
        }

        if ($disputeStatus = trim((string) $request->query('dispute_status', 'all'))) {
            if ($disputeStatus === 'none') {
                $query->whereDoesntHave('reports');
            } elseif ($disputeStatus === 'active') {
                $query->whereHas('reports', fn ($rq) => $rq->whereIn('status', ['open', 'under_review', 'awaiting_buyer', 'awaiting_seller', 'escalated']));
            } elseif ($disputeStatus !== 'all') {
                $query->whereHas('reports', fn ($rq) => $rq->where('status', $disputeStatus));
            }
        }

        if ($priority = trim((string) $request->query('priority', 'all'))) {
            if ($priority !== 'all') {
                $query->whereHas('reports', fn ($rq) => $rq->where('priority', $priority));
            }
        }

        if ($assignedTo = trim((string) $request->query('assigned_to', 'all'))) {
            if ($assignedTo === 'unassigned') {
                $query->whereHas('reports', fn ($rq) => $rq->whereNull('assigned_to'));
            } elseif ($assignedTo !== 'all') {
                $query->whereHas('reports', fn ($rq) => $rq->where('assigned_to', (int) $assignedTo));
            }
        }

        if ($dateFrom = $request->query('date_from')) {
            $query->whereDate('created_at', '>=', $dateFrom);
        }
        if ($dateTo = $request->query('date_to')) {
            $query->whereDate('created_at', '<=', $dateTo);
        }

        if ($request->boolean('unread_only')) {
            $query->whereHas('reports.messages', function ($mq) {
                $mq->where('is_internal_note', false)
                    ->where('sender_role', '!=', 'admin')
                    ->whereNull('read_by_admin_at');
            });
        }

        $sort = (string) $request->query('sort', 'latest');
        match ($sort) {
            'oldest'      => $query->orderBy('created_at', 'asc'),
            'amount_desc' => $query->orderBy('amount', 'desc'),
            'amount_asc'  => $query->orderBy('amount', 'asc'),
            'disputed'    => $query->orderByRaw("CASE WHEN status = 'disputed' THEN 0 ELSE 1 END, updated_at DESC"),
            default       => $query->orderBy('updated_at', 'desc'),
        };

        $perPage = min(50, max(5, (int) $request->query('per_page', 10)));
        $paginated = $query->paginate($perPage);

        $unreadByReport = DisputeMessage::whereIn(
            'report_id',
            collect($paginated->items())->flatMap(fn ($d) => $d->reports->pluck('id'))->filter()->all() ?: [0]
        )
            ->where('is_internal_note', false)
            ->where('sender_role', '!=', 'admin')
            ->whereNull('read_by_admin_at')
            ->select('report_id', DB::raw('COUNT(*) as cnt'))
            ->groupBy('report_id')
            ->pluck('cnt', 'report_id')
            ->toArray();

        $rows = collect($paginated->items())->map(function (Deal $deal) use ($unreadByReport) {
            $buyer = $this->dealService->getBuyer($deal);
            $seller = $this->dealService->getSeller($deal);
            $latestReport = $deal->reports->first();

            return [
                'deal_pk'       => $deal->id,
                'deal_id'       => $deal->deal_id,
                'title'         => $deal->title,
                'category'      => $deal->category?->name ?? 'General',
                'category_icon' => $deal->category?->icon,
                'amount'        => (float) $deal->amount,
                'buyer_pays'    => (float) $deal->buyer_pays,
                'seller_gets'   => (float) $deal->seller_gets,
                'charge_total'  => (float) $deal->charge_total,
                'deal_status'   => $deal->status,
                'created_at'    => $deal->created_at?->toISOString(),
                'last_activity' => $latestReport?->last_activity_at?->toISOString() ?? $deal->updated_at?->toISOString(),
                'buyer'         => $buyer ? [
                    'id'       => $buyer->id,
                    'name'     => $buyer->display_name ?: $buyer->name,
                    'username' => $buyer->username,
                    'email'    => $buyer->email,
                    'avatar'   => $buyer->profile_photo,
                ] : null,
                'seller'        => $seller ? [
                    'id'       => $seller->id,
                    'name'     => $seller->display_name ?: $seller->name,
                    'username' => $seller->username,
                    'email'    => $seller->email ?: $deal->counterparty_email,
                    'avatar'   => $seller->profile_photo,
                ] : [
                    'id'       => null,
                    'name'     => $deal->counterparty_email,
                    'username' => null,
                    'email'    => $deal->counterparty_email,
                    'avatar'   => null,
                ],
                'dispute'       => $latestReport ? [
                    'id'                 => $latestReport->id,
                    'dispute_code'       => $latestReport->dispute_code ?: ('DSP-' . str_pad((string) $latestReport->id, 4, '0', STR_PAD_LEFT)),
                    'reason'             => $latestReport->reason,
                    'category'           => $latestReport->category,
                    'priority'           => $latestReport->priority,
                    'status'             => $latestReport->status,
                    'creator_name'       => $latestReport->reporter?->display_name ?: $latestReport->reporter?->name,
                    'assigned_to'        => $latestReport->assigned_to,
                    'assigned_name'      => $latestReport->assignedStaff?->display_name ?: $latestReport->assignedStaff?->name,
                    'unread_admin_count' => (int) ($unreadByReport[$latestReport->id] ?? 0),
                    'last_activity_at'   => $latestReport->last_activity_at?->toISOString() ?? $latestReport->updated_at?->toISOString(),
                    'created_at'         => $latestReport->created_at?->toISOString(),
                ] : null,
                'disputes_count' => $deal->reports->count(),
            ];
        })->values();

        $staffList = User::whereIn('role', ['admin', 'co-admin', 'co_admin', 'support', 'support-team'])
            ->where('status', 'active')
            ->get(['id', 'name', 'display_name', 'email', 'role']);

        return response()->json([
            'success'    => true,
            'summary'    => $summary,
            'rows'       => $rows,
            'staff'      => $staffList,
            'pagination' => [
                'total'        => $paginated->total(),
                'per_page'     => $paginated->perPage(),
                'current_page' => $paginated->currentPage(),
                'last_page'    => max(1, $paginated->lastPage()),
                'from'         => $paginated->firstItem() ?? 0,
                'to'           => $paginated->lastItem() ?? 0,
            ],
        ]);
    }

    /**
     * Individual Dispute Workspace payload (by Report ID, or opens/creates workspace for a Deal ID when ?by=deal).
     */
    public function show(Request $request, int $id): JsonResponse
    {
        if ($request->query('by') === 'deal') {
            $deal = Deal::with(['initiator', 'counterparty', 'category'])->findOrFail($id);
            $report = Report::where('deal_id', $deal->id)->latest('created_at')->first();
            if (!$report) {
                $report = Report::create([
                    'deal_id'          => $deal->id,
                    'reported_by'      => Auth::id(),
                    'reason'           => 'Administrative Review',
                    'category'         => 'Administrative Oversight',
                    'priority'         => 'normal',
                    'description'      => "Administrative dispute & mediation workspace opened for {$deal->deal_id}.",
                    'status'           => 'under_review',
                    'assigned_to'      => Auth::id(),
                    'last_activity_at' => now(),
                ]);
                $report->update(['dispute_code' => 'DSP-' . str_pad((string) $report->id, 4, '0', STR_PAD_LEFT)]);
                DisputeActivityLog::create([
                    'report_id' => $report->id,
                    'actor_id'  => Auth::id(),
                    'action'    => 'created',
                    'to_value'  => 'under_review',
                    'details'   => 'Workspace opened by administrator.',
                ]);
            }
        } else {
            $report = Report::findOrFail($id);
            $deal = Deal::with(['initiator', 'counterparty', 'category'])->findOrFail($report->deal_id);
        }

        // Mark non-internal participant messages as read by admin
        DisputeMessage::where('report_id', $report->id)
            ->where('is_internal_note', false)
            ->where('sender_role', '!=', 'admin')
            ->whereNull('read_by_admin_at')
            ->update(['read_by_admin_at' => now()]);

        $report->load([
            'reporter:id,name,username,display_name,email,profile_photo',
            'resolver:id,name,username,display_name',
            'closer:id,name,username,display_name',
            'assignedStaff:id,name,username,display_name,email',
            'messages' => fn ($q) => $q->with('sender:id,name,username,display_name,profile_photo,role')->orderBy('created_at', 'asc'),
            'activityLogs' => fn ($q) => $q->with('actor:id,name,username,display_name,role')->orderBy('created_at', 'desc'),
        ]);

        $buyer = $this->dealService->getBuyer($deal);
        $seller = $this->dealService->getSeller($deal);

        $allMessages = $report->messages->map(fn ($m) => $this->dealService->formatDisputeMessage($m))->values();
        $publicMessages = $allMessages->where('is_internal_note', false)->values();
        $internalNotes = $allMessages->where('is_internal_note', true)->values();
        $evidenceFiles = $publicMessages->flatMap(function ($m) {
            return collect($m['attachments'] ?? [])->map(fn ($att) => array_merge($att, [
                'sender_name' => $m['sender_name'],
                'sender_role' => $m['sender_role'],
                'uploaded_at' => $m['created_at'],
            ]));
        })->values();

        $staffList = User::whereIn('role', ['admin', 'co-admin', 'co_admin', 'support', 'support-team'])
            ->where('status', 'active')
            ->get(['id', 'name', 'display_name', 'email', 'role']);

        return response()->json([
            'success' => true,
            'dispute' => [
                'id'                      => $report->id,
                'dispute_code'            => $report->dispute_code ?: ('DSP-' . str_pad((string) $report->id, 4, '0', STR_PAD_LEFT)),
                'reason'                  => $report->reason,
                'category'                => $report->category,
                'priority'                => $report->priority,
                'description'             => $report->description,
                'status'                  => $report->status,
                'resolution_note'         => $report->resolution_note,
                'last_status_note'        => $report->last_status_note,
                'assigned_to'             => $report->assigned_to,
                'assigned_staff'          => $report->assignedStaff,
                'reporter'                => $report->reporter,
                'resolver'                => $report->resolver,
                'closer'                  => $report->closer,
                'created_at'              => $report->created_at?->toISOString(),
                'resolved_at'             => $report->resolved_at?->toISOString(),
                'escalated_at'            => $report->escalated_at?->toISOString(),
                'closed_at'               => $report->closed_at?->toISOString(),
                'evidence_requested_at'   => $report->evidence_requested_at?->toISOString(),
                'evidence_requested_from' => $report->evidence_requested_from,
                'last_activity_at'        => $report->last_activity_at?->toISOString(),
            ],
            'deal' => [
                'id'             => $deal->id,
                'deal_id'        => $deal->deal_id,
                'title'          => $deal->title,
                'category'       => $deal->category?->name ?? 'General',
                'amount'         => (float) $deal->amount,
                'charge_total'   => (float) $deal->charge_total,
                'buyer_pays'     => (float) $deal->buyer_pays,
                'seller_gets'    => (float) $deal->seller_gets,
                'status'         => $deal->status,
                'admin_approved' => (bool) $deal->admin_approved,
                'deadline'       => $deal->deadline,
                'created_at'     => $deal->created_at?->toISOString(),
            ],
            'buyer'          => $buyer ? [
                'id'       => $buyer->id,
                'name'     => $buyer->display_name ?: $buyer->name,
                'username' => $buyer->username,
                'email'    => $buyer->email,
                'avatar'   => $buyer->profile_photo,
                'kyc'      => $buyer->verification_status,
            ] : null,
            'seller'         => $seller ? [
                'id'       => $seller->id,
                'name'     => $seller->display_name ?: $seller->name,
                'username' => $seller->username,
                'email'    => $seller->email ?: $deal->counterparty_email,
                'avatar'   => $seller->profile_photo,
                'kyc'      => $seller->verification_status,
            ] : null,
            'messages'       => $publicMessages,
            'internal_notes' => $internalNotes,
            'evidence'       => $evidenceFiles,
            'activity_logs'  => $report->activityLogs->map(fn ($l) => [
                'id'         => $l->id,
                'action'     => $l->action,
                'from_value' => $l->from_value,
                'to_value'   => $l->to_value,
                'details'    => $l->details,
                'actor_name' => $l->actor?->display_name ?: $l->actor?->name ?: 'System',
                'created_at' => $l->created_at?->toISOString(),
            ])->values(),
            'staff'          => $staffList,
        ]);
    }

    /**
     * Post public admin message OR private internal note with optional attachments.
     */
    public function postMessage(Request $request, int $reportId): JsonResponse
    {
        $validated = $request->validate([
            'message'          => 'required|string|min:1|max:4000',
            'is_internal_note' => 'nullable|boolean',
            'attachments'      => 'nullable|array|max:5',
            'attachments.*'    => 'file|mimes:jpg,jpeg,png,webp,pdf,doc,docx,zip|max:10240',
        ]);

        $admin = Auth::user();
        $report = Report::with('deal')->findOrFail($reportId);
        $isInternal = $request->boolean('is_internal_note');

        $msg = DB::transaction(function () use ($report, $admin, $validated, $isInternal, $request) {
            $created = DisputeMessage::create([
                'report_id'        => $report->id,
                'deal_id'          => $report->deal_id,
                'sender_id'        => $admin->id,
                'sender_role'      => 'admin',
                'message'          => trim($validated['message']),
                'is_internal_note' => $isInternal,
                'read_by_admin_at' => now(),
            ]);

            $files = $request->file('attachments', []);
            if (!empty($files)) {
                $stored = $this->dealService->storeDisputeAttachments($report->id, $files);
                if (!empty($stored)) {
                    $created->update(['attachments' => $stored]);
                }
            }

            $report->update(['last_activity_at' => now()]);

            DisputeActivityLog::create([
                'report_id' => $report->id,
                'actor_id'  => $admin->id,
                'action'    => $isInternal ? 'internal_note' : 'message',
                'details'   => $isInternal ? 'Private administrative note added.' : 'Administrator posted a reply in dispute thread.',
            ]);

            if (!$isInternal && $report->deal) {
                $this->notifyDealParties(
                    $report->deal,
                    $report,
                    'dispute_reply',
                    "MigratePay Admin Replied • {$report->dispute_code}",
                    "An administrator posted a new message on dispute {$report->dispute_code} ({$report->deal->title})."
                );
            }

            return $created->fresh('sender');
        });

        AuditLogService::log(
            $isInternal ? 'dispute.internal_note' : 'dispute.admin_reply',
            "Staff {$admin->email} posted " . ($isInternal ? 'private note' : 'reply') . " on {$report->dispute_code}",
            'Report',
            $report->id
        );

        return response()->json([
            'success' => true,
            'message' => $this->dealService->formatDisputeMessage($msg),
        ], 201);
    }

    /**
     * Update dispute status with full audit log and participant notifications.
     */
    public function updateStatus(Request $request, int $reportId): JsonResponse
    {
        $validated = $request->validate([
            'status' => 'required|in:' . implode(',', self::VALID_STATUSES),
            'note'   => 'nullable|string|max:1000',
        ]);

        $admin = Auth::user();
        $report = Report::with('deal')->findOrFail($reportId);
        $prev = (string) $report->status;
        $next = $validated['status'];

        DB::transaction(function () use ($report, $admin, $prev, $next, $validated) {
            $updates = [
                'status'           => $next,
                'last_activity_at' => now(),
                'last_status_note' => $validated['note'] ?? $report->last_status_note,
            ];
            if ($next === 'escalated') {
                $updates['escalated_at'] = now();
            } elseif ($next === 'closed') {
                $updates['closed_at'] = now();
                $updates['closed_by'] = $admin->id;
            } elseif ($next === 'resolved') {
                $updates['resolved_at'] = now();
                $updates['resolved_by'] = $admin->id;
                if (!empty($validated['note'])) {
                    $updates['resolution_note'] = $validated['note'];
                }
            } elseif ($prev === 'closed') {
                $updates['closed_at'] = null;
            }

            $report->update($updates);

            DisputeActivityLog::create([
                'report_id'  => $report->id,
                'actor_id'   => $admin->id,
                'action'     => $prev === 'closed' ? 'reopened' : ($next === 'escalated' ? 'escalated' : 'status_changed'),
                'from_value' => $prev,
                'to_value'   => $next,
                'details'    => $validated['note'] ?? "Status changed from {$prev} to {$next}.",
            ]);

            if ($report->deal) {
                $label = ucwords(str_replace('_', ' ', $next));
                $this->notifyDealParties(
                    $report->deal,
                    $report,
                    'dispute_status',
                    "Dispute {$report->dispute_code} Status: {$label}",
                    "Dispute status updated to {$label}" . (!empty($validated['note']) ? ": {$validated['note']}" : '.')
                );
            }
        });

        AuditLogService::log(
            'dispute.status_changed',
            "Admin {$admin->email} changed {$report->dispute_code} status {$prev} -> {$next}",
            'Report',
            $report->id
        );

        return response()->json(['success' => true, 'status' => $next]);
    }

    /**
     * Assign dispute to staff member.
     */
    public function assignStaff(Request $request, int $reportId): JsonResponse
    {
        $validated = $request->validate([
            'assigned_to' => 'nullable|integer|exists:users,id',
        ]);

        $admin = Auth::user();
        $report = Report::findOrFail($reportId);
        $prev = $report->assigned_to;
        $next = $validated['assigned_to'] ?? null;

        $assignee = $next ? User::find($next) : null;
        if ($assignee && !$assignee->isStaff()) {
            return response()->json(['success' => false, 'message' => 'Target user is not a staff member.'], 422);
        }

        $report->update([
            'assigned_to'      => $next,
            'last_activity_at' => now(),
        ]);

        DisputeActivityLog::create([
            'report_id'  => $report->id,
            'actor_id'   => $admin->id,
            'action'     => 'assigned',
            'from_value' => $prev ? (string) $prev : 'unassigned',
            'to_value'   => $assignee ? ($assignee->display_name ?: $assignee->name) : 'unassigned',
            'details'    => $assignee ? "Assigned to {$assignee->name}." : 'Unassigned case.',
        ]);

        if ($assignee && $assignee->id !== $admin->id) {
            Notification::create([
                'user_id'        => $assignee->id,
                'type'           => 'dispute_assigned',
                'title'          => "Assigned Dispute {$report->dispute_code}",
                'message'        => "{$admin->name} assigned dispute {$report->dispute_code} to you.",
                'reference_type' => Report::class,
                'reference_id'   => $report->id,
            ]);
        }

        return response()->json(['success' => true, 'assigned_to' => $next]);
    }

    /**
     * Update dispute priority.
     */
    public function updatePriority(Request $request, int $reportId): JsonResponse
    {
        $validated = $request->validate([
            'priority' => 'required|in:low,normal,high,urgent',
        ]);

        $admin = Auth::user();
        $report = Report::findOrFail($reportId);
        $prev = $report->priority;
        $next = $validated['priority'];

        $report->update(['priority' => $next, 'last_activity_at' => now()]);

        DisputeActivityLog::create([
            'report_id'  => $report->id,
            'actor_id'   => $admin->id,
            'action'     => 'priority_changed',
            'from_value' => $prev,
            'to_value'   => $next,
            'details'    => "Priority updated from {$prev} to {$next}.",
        ]);

        return response()->json(['success' => true, 'priority' => $next]);
    }

    /**
     * Request additional evidence from Buyer, Seller, or Both.
     */
    public function requestEvidence(Request $request, int $reportId): JsonResponse
    {
        $validated = $request->validate([
            'target'  => 'required|in:buyer,seller,both',
            'message' => 'required|string|min:3|max:2000',
        ]);

        $admin = Auth::user();
        $report = Report::with('deal')->findOrFail($reportId);
        $target = $validated['target'];
        $nextStatus = $target === 'seller' ? 'awaiting_seller' : 'awaiting_buyer';

        DB::transaction(function () use ($report, $admin, $target, $nextStatus, $validated) {
            $report->update([
                'status'                  => $nextStatus,
                'evidence_requested_at'   => now(),
                'evidence_requested_from' => $target,
                'last_activity_at'        => now(),
            ]);

            DisputeMessage::create([
                'report_id'        => $report->id,
                'deal_id'          => $report->deal_id,
                'sender_id'        => $admin->id,
                'sender_role'      => 'admin',
                'message'          => '[Evidence Requested from ' . ucfirst($target) . '] ' . trim($validated['message']),
                'is_internal_note' => false,
                'read_by_admin_at' => now(),
            ]);

            DisputeActivityLog::create([
                'report_id' => $report->id,
                'actor_id'  => $admin->id,
                'action'    => 'evidence_requested',
                'to_value'  => $target,
                'details'   => trim($validated['message']),
            ]);

            if ($report->deal) {
                $buyer = $this->dealService->getBuyer($report->deal);
                $seller = $this->dealService->getSeller($report->deal);
                $targets = [];
                if (in_array($target, ['buyer', 'both'], true) && $buyer) {
                    $targets[] = $buyer;
                }
                if (in_array($target, ['seller', 'both'], true) && $seller) {
                    $targets[] = $seller;
                }
                foreach ($targets as $recipient) {
                    Notification::create([
                        'user_id'        => $recipient->id,
                        'type'           => 'dispute_evidence_requested',
                        'title'          => "Evidence Requested • {$report->dispute_code}",
                        'message'        => "MigratePay Admin requested additional evidence for '{$report->deal->title}'. Please open the deal dispute thread to upload.",
                        'reference_type' => Deal::class,
                        'reference_id'   => $report->deal_id,
                    ]);
                }
            }
        });

        return response()->json(['success' => true, 'status' => $nextStatus]);
    }

    /**
     * Authoritative Dispute Resolution (optionally executing escrow release or refund via DealService/WalletService).
     */
    public function resolveFinancial(Request $request, int $reportId): JsonResponse
    {
        $validated = $request->validate([
            'decision'        => 'required|in:release_to_seller,refund_to_buyer,dismiss_only',
            'resolution_note' => 'required|string|min:5|max:2000',
        ]);

        $admin = Auth::user();
        $report = Report::with('deal')->findOrFail($reportId);
        $decision = $validated['decision'];

        try {
            $result = DB::transaction(function () use ($report, $admin, $decision, $validated) {
                if ($decision === 'release_to_seller' && $report->deal) {
                    $this->dealService->adminApproveFunds($report->deal->id, $admin);
                } elseif ($decision === 'refund_to_buyer' && $report->deal) {
                    $this->dealService->adminRefundFunds($report->deal->id, $admin, $validated['resolution_note']);
                } elseif ($decision === 'dismiss_only' && $report->deal && $report->deal->status === 'disputed') {
                    // Restore to funds_secured only if previously secured
                    if (!$report->deal->admin_approved && !$report->deal->completed_at) {
                        $report->deal->update(['status' => 'funds_secured']);
                    }
                }

                $report->update([
                    'status'           => 'resolved',
                    'resolution_note'  => $validated['resolution_note'],
                    'resolved_by'      => $admin->id,
                    'resolved_at'      => now(),
                    'last_activity_at' => now(),
                ]);

                DisputeMessage::create([
                    'report_id'        => $report->id,
                    'deal_id'          => $report->deal_id,
                    'sender_id'        => $admin->id,
                    'sender_role'      => 'admin',
                    'message'          => '[Dispute Resolved — ' . ucwords(str_replace('_', ' ', $decision)) . '] ' . $validated['resolution_note'],
                    'is_internal_note' => false,
                    'read_by_admin_at' => now(),
                ]);

                DisputeActivityLog::create([
                    'report_id' => $report->id,
                    'actor_id'  => $admin->id,
                    'action'    => $decision === 'release_to_seller' ? 'escrow_released' : ($decision === 'refund_to_buyer' ? 'escrow_refunded' : 'resolved'),
                    'to_value'  => 'resolved',
                    'details'   => $validated['resolution_note'],
                ]);

                if ($report->deal && $decision === 'dismiss_only') {
                    $this->notifyDealParties(
                        $report->deal,
                        $report,
                        'dispute_resolved',
                        "Dispute {$report->dispute_code} Resolved",
                        "Admin resolved dispute {$report->dispute_code}: {$validated['resolution_note']}"
                    );
                }

                return $report->fresh();
            });

            return response()->json([
                'success' => true,
                'message' => 'Dispute resolved cleanly.',
                'dispute' => $result,
            ]);
        } catch (RuntimeException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    protected function notifyDealParties(Deal $deal, Report $report, string $type, string $title, string $message): void
    {
        $ids = collect([
            $this->dealService->getBuyer($deal)?->id,
            $this->dealService->getSeller($deal)?->id,
        ])->filter()->unique()->values();

        foreach ($ids as $userId) {
            Notification::create([
                'user_id'        => $userId,
                'type'           => $type,
                'title'          => $title,
                'message'        => $message,
                'reference_type' => Deal::class,
                'reference_id'   => $deal->id,
            ]);
        }
    }
}
