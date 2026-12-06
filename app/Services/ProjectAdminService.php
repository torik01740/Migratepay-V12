<?php

namespace App\Services;

use App\Models\Deal;
use App\Models\Message;
use App\Models\Notification;
use App\Models\Report;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class ProjectAdminService
{
    public function __construct(
        protected DealService $dealService,
        protected ConnectService $connectService,
        protected ConnectAdminService $connectAdminService
    ) {}

    /**
     * Resolve authoritative Buyer & Seller party descriptors for a Deal.
     */
    protected function resolveParties(Deal $deal): array
    {
        $initiator = $deal->initiator;
        $counterparty = $deal->counterparty;

        if ($deal->initiator_role === 'buyer') {
            $buyerUser = $initiator;
            $sellerUser = $counterparty;
            $buyerEmail = $initiator?->email;
            $sellerEmail = $counterparty?->email ?: $deal->counterparty_email;
        } else {
            $sellerUser = $initiator;
            $buyerUser = $counterparty;
            $sellerEmail = $initiator?->email;
            $buyerEmail = $counterparty?->email ?: $deal->counterparty_email;
        }

        $formatUser = function (?User $user, ?string $fallbackEmail, string $roleLabel) {
            if (!$user) {
                return [
                    'id'                  => null,
                    'user_id_string'      => null,
                    'name'                => $fallbackEmail ? explode('@', $fallbackEmail)[0] : "Pending {$roleLabel}",
                    'username'            => null,
                    'email'               => $fallbackEmail,
                    'masked_email'        => $this->maskEmail($fallbackEmail),
                    'verification_status' => 'unverified',
                    'is_verified'         => false,
                    'profile_photo'       => null,
                    'status'              => 'invited',
                    'completed_deals'     => 0,
                    'joined_at'           => null,
                ];
            }

            return [
                'id'                  => $user->id,
                'user_id_string'      => $user->user_id_string,
                'name'                => $user->display_name ?: $user->name,
                'username'            => $user->username,
                'email'               => $user->email,
                'masked_email'        => $this->maskEmail($user->email),
                'verification_status' => $user->verification_status ?? 'unverified',
                'is_verified'         => $user->isVerified() || strtolower((string) $user->verification_status) === 'verified',
                'profile_photo'       => $user->profile_photo,
                'status'              => $user->status,
                'completed_deals'     => Deal::whereIn('status', ['released', 'completed'])
                    ->where(function ($q) use ($user) {
                        $q->where('initiator_id', $user->id)->orWhere('counterparty_id', $user->id);
                    })->count(),
                'joined_at'           => $user->created_at?->toIso8601String(),
            ];
        };

        return [
            'buyer'  => $formatUser($buyerUser, $buyerEmail, 'Buyer'),
            'seller' => $formatUser($sellerUser, $sellerEmail, 'Seller'),
        ];
    }

    protected function maskEmail(?string $email): ?string
    {
        if (!$email || !str_contains($email, '@')) {
            return $email;
        }
        [$local, $domain] = explode('@', $email, 2);
        $len = strlen($local);
        $visible = $len <= 2 ? substr($local, 0, 1) : substr($local, 0, 2);
        return $visible . str_repeat('*', max(3, $len - 2)) . '@' . $domain;
    }

    /**
     * Map authoritative Deal status + workspace state into clean dashboard status badge & preset flags.
     */
    protected function resolveProjectFlags(Deal $deal): array
    {
        $workspace = is_array($deal->workspace) ? $deal->workspace : ['messages' => [], 'submissions' => [], 'extensions' => []];
        $submissions = $workspace['submissions'] ?? [];
        $extensions = $workspace['extensions'] ?? [];
        $messages = $workspace['messages'] ?? [];
        $reports = $deal->relationLoaded('reports') ? $deal->reports : $deal->reports()->get();

        $openReportsCount = $reports->where('status', 'open')->count();
        $hasPendingSubmission = collect($submissions)->contains(fn ($s) => ($s['status'] ?? '') === 'Pending Approval');
        $hasRevisionRequested = collect($submissions)->contains(fn ($s) => ($s['status'] ?? '') === 'Rejected');
        $hasPendingExtension = collect($extensions)->contains(fn ($e) => ($e['status'] ?? '') === 'Pending');

        $unreadCount = 0;
        if ($deal->relationLoaded('conversation') && $deal->conversation) {
            $unreadCount = (int) $deal->conversation->participantRecords()->sum('unread_count');
        }

        $displayStatus = match ($deal->status) {
            'awaiting_acceptance' => 'Pending Approval',
            'buyer_review'        => 'Under Review',
            'funds_secured'       => $hasPendingSubmission ? 'Awaiting Review' : 'Ongoing',
            'released', 'completed' => 'Completed',
            'disputed'            => 'Disputed',
            'declined', 'cancelled' => 'Cancelled',
            default               => ucfirst(str_replace('_', ' ', (string) $deal->status)),
        };

        return [
            'display_status'        => $displayStatus,
            'submissions_count'     => count($submissions),
            'extensions_count'      => count($extensions),
            'messages_count'        => max(count($messages), $deal->conversation?->messages()->count() ?? 0),
            'open_reports_count'    => $openReportsCount,
            'reports_count'         => $reports->count(),
            'unread_messages_count' => $unreadCount,
            'has_pending_submission'=> $hasPendingSubmission,
            'has_revision'          => $hasRevisionRequested,
            'has_extension'         => $hasPendingExtension,
        ];
    }

    /**
     * Format compact project row for Project Submissions Dashboard.
     */
    protected function formatSummaryRow(Deal $deal): array
    {
        $parties = $this->resolveParties($deal);
        $flags = $this->resolveProjectFlags($deal);

        return [
            'id'                    => $deal->id,
            'deal_id'               => $deal->deal_id,
            'title'                 => $deal->title,
            'category'              => $deal->category ? [
                'id'   => $deal->category->id,
                'name' => $deal->category->name,
                'icon' => $deal->category->icon,
            ] : null,
            'buyer'                 => $parties['buyer'],
            'seller'                => $parties['seller'],
            'amount'                => $deal->amount,
            'charge_total'          => $deal->charge_total,
            'buyer_pays'            => $deal->buyer_pays,
            'seller_gets'           => $deal->seller_gets,
            'status'                => $deal->status,
            'display_status'        => $flags['display_status'],
            'admin_approved'        => (bool) $deal->admin_approved,
            'buyer_accepted'        => (bool) $deal->buyer_accepted,
            'deadline'              => $deal->deadline?->toDateString(),
            'created_at'            => $deal->created_at?->toIso8601String(),
            'completed_at'          => $deal->completed_at?->toIso8601String(),
            'updated_at'            => $deal->updated_at?->toIso8601String(),
            'flags'                 => $flags,
        ];
    }

    /**
     * Admin: Filtered project list + authoritative KPI summary + recent activity.
     */
    public function listProjects(array $filters = []): array
    {
        $query = Deal::with([
            'initiator',
            'counterparty',
            'category',
            'reports',
            'conversation.participantRecords',
        ]);

        if ($search = trim((string) ($filters['search'] ?? ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('deal_id', 'like', "%{$search}%")
                    ->orWhere('title', 'like', "%{$search}%")
                    ->orWhere('counterparty_email', 'like', "%{$search}%")
                    ->orWhereHas('initiator', fn ($uq) => $uq->where('name', 'like', "%{$search}%")->orWhere('username', 'like', "%{$search}%")->orWhere('email', 'like', "%{$search}%"))
                    ->orWhereHas('counterparty', fn ($uq) => $uq->where('name', 'like', "%{$search}%")->orWhere('username', 'like', "%{$search}%")->orWhere('email', 'like', "%{$search}%"));
            });
        }

        if ($buyerQ = trim((string) ($filters['buyer'] ?? ''))) {
            $query->where(function ($q) use ($buyerQ) {
                $q->where(function ($b) use ($buyerQ) {
                    $b->where('initiator_role', 'buyer')
                        ->whereHas('initiator', fn ($uq) => $uq->where('name', 'like', "%{$buyerQ}%")->orWhere('username', 'like', "%{$buyerQ}%")->orWhere('email', 'like', "%{$buyerQ}%"));
                })->orWhere(function ($b2) use ($buyerQ) {
                    $b2->where('initiator_role', 'seller')
                        ->where(function ($sub) use ($buyerQ) {
                            $sub->where('counterparty_email', 'like', "%{$buyerQ}%")
                                ->orWhereHas('counterparty', fn ($uq) => $uq->where('name', 'like', "%{$buyerQ}%")->orWhere('username', 'like', "%{$buyerQ}%")->orWhere('email', 'like', "%{$buyerQ}%"));
                        });
                });
            });
        }

        if ($sellerQ = trim((string) ($filters['seller'] ?? ''))) {
            $query->where(function ($q) use ($sellerQ) {
                $q->where(function ($s) use ($sellerQ) {
                    $s->where('initiator_role', 'seller')
                        ->whereHas('initiator', fn ($uq) => $uq->where('name', 'like', "%{$sellerQ}%")->orWhere('username', 'like', "%{$sellerQ}%")->orWhere('email', 'like', "%{$sellerQ}%"));
                })->orWhere(function ($s2) use ($sellerQ) {
                    $s2->where('initiator_role', 'buyer')
                        ->where(function ($sub) use ($sellerQ) {
                            $sub->where('counterparty_email', 'like', "%{$sellerQ}%")
                                ->orWhereHas('counterparty', fn ($uq) => $uq->where('name', 'like', "%{$sellerQ}%")->orWhere('username', 'like', "%{$sellerQ}%")->orWhere('email', 'like', "%{$sellerQ}%"));
                        });
                });
            });
        }

        $status = strtolower(trim((string) ($filters['status'] ?? '')));
        if ($status && $status !== 'all') {
            match ($status) {
                'pending'   => $query->whereIn('status', ['awaiting_acceptance', 'buyer_review']),
                'ongoing'   => $query->where('status', 'funds_secured'),
                'completed' => $query->whereIn('status', ['released', 'completed']),
                'disputed'  => $query->where('status', 'disputed'),
                'cancelled' => $query->whereIn('status', ['declined', 'cancelled']),
                default     => $query->where('status', $status),
            };
        }

        if (!empty($filters['category_id'])) {
            $query->where('category_id', (int) $filters['category_id']);
        }

        if (isset($filters['min_amount']) && $filters['min_amount'] !== '' && is_numeric($filters['min_amount'])) {
            $query->where('amount', '>=', (float) $filters['min_amount']);
        }
        if (isset($filters['max_amount']) && $filters['max_amount'] !== '' && is_numeric($filters['max_amount'])) {
            $query->where('amount', '<=', (float) $filters['max_amount']);
        }

        if (!empty($filters['created_from'])) {
            $query->whereDate('created_at', '>=', $filters['created_from']);
        }
        if (!empty($filters['created_to'])) {
            $query->whereDate('created_at', '<=', $filters['created_to']);
        }
        if (!empty($filters['completed_from'])) {
            $query->whereDate('completed_at', '>=', $filters['completed_from']);
        }
        if (!empty($filters['completed_to'])) {
            $query->whereDate('completed_at', '<=', $filters['completed_to']);
        }

        $sort = (string) ($filters['sort'] ?? 'newest');
        match ($sort) {
            'oldest'  => $query->orderBy('created_at', 'asc'),
            'highest' => $query->orderBy('amount', 'desc')->orderBy('created_at', 'desc'),
            'lowest'  => $query->orderBy('amount', 'asc')->orderBy('created_at', 'desc'),
            default   => $query->orderBy('created_at', 'desc')->orderBy('id', 'desc'),
        };

        $deals = $query->get();

        // Optional behavioral presets computed safely against loaded workspace JSON & relations
        $preset = strtolower(trim((string) ($filters['preset'] ?? '')));
        $rows = $deals->map(fn (Deal $d) => $this->formatSummaryRow($d));

        if ($preset !== '' && $preset !== 'all') {
            $rows = $rows->filter(function (array $row) use ($preset) {
                $f = $row['flags'];
                return match ($preset) {
                    'awaiting_approval'   => $row['status'] === 'awaiting_acceptance',
                    'active'              => $row['status'] === 'funds_secured',
                    'awaiting_delivery'   => $row['status'] === 'funds_secured' && $f['submissions_count'] === 0,
                    'awaiting_review'     => ($row['status'] === 'funds_secured' && $f['has_pending_submission']) || $row['status'] === 'buyer_review',
                    'revision_requested'  => $f['has_revision'],
                    'extension_requested' => $f['has_extension'],
                    'disputed'            => $row['status'] === 'disputed' || $f['open_reports_count'] > 0,
                    'with_reports'        => $f['reports_count'] > 0,
                    'unread_messages'     => $f['unread_messages_count'] > 0,
                    'with_deliverables'   => $f['submissions_count'] > 0,
                    default               => true,
                };
            });
        }

        // Real authoritative platform-wide KPI totals
        $totalProjects = Deal::count();
        $pendingApproval = Deal::whereIn('status', ['awaiting_acceptance', 'buyer_review'])->count();
        $ongoingProjects = Deal::where('status', 'funds_secured')->count();
        $completedProjects = Deal::whereIn('status', ['released', 'completed'])->count();
        $disputedProjects = Deal::where('status', 'disputed')->count();
        $cancelledProjects = Deal::whereIn('status', ['declined', 'cancelled'])->count();
        $openReports = Report::where('status', 'open')->count();

        $recentActivity = Deal::orderBy('updated_at', 'desc')
            ->limit(6)
            ->get()
            ->map(function (Deal $d) {
                $code = '#' . $d->deal_id;
                $msg = match ($d->status) {
                    'funds_secured'       => "Project {$code} marked as Ongoing",
                    'buyer_review'        => "Deliverable accepted on {$code} — awaiting fund release",
                    'released', 'completed' => "Project {$code} completed & funds settled",
                    'disputed'            => "Dispute raised for Project {$code}",
                    'declined', 'cancelled' => "Project {$code} cancelled",
                    default               => "New project {$code} submitted for approval",
                };
                return [
                    'id'      => $d->id,
                    'deal_id' => $d->deal_id,
                    'status'  => $d->status,
                    'message' => $msg,
                    'at'      => ($d->completed_at ?? $d->updated_at ?? $d->created_at)?->toIso8601String(),
                ];
            })->all();

        return [
            'projects'        => $rows->values()->all(),
            'summary'         => [
                'total_projects'     => $totalProjects,
                'pending_approval'   => $pendingApproval,
                'ongoing_projects'   => $ongoingProjects,
                'completed_projects' => $completedProjects,
                'disputed_projects'  => $disputedProjects,
                'cancelled_projects' => $cancelledProjects,
                'open_reports'       => $openReports,
            ],
            'recent_activity' => $recentActivity,
        ];
    }

    /**
     * Admin: Fetch complete Project Details Workspace data (7 tabs + financial ledger + Option C conversation).
     */
    public function getProjectDetail(int $id, User $admin, Request $request): array
    {
        $deal = Deal::with([
            'initiator',
            'counterparty',
            'category',
            'coupon',
            'reports.reporter',
            'reports.resolver',
            'reviews.reviewer',
            'conversation.participantRecords.user',
        ])->findOrFail($id);

        AuditLogService::log(
            'admin.project.viewed',
            "Admin {$admin->email} inspected Project Workspace #{$deal->deal_id}",
            ['deal_id' => $deal->id, 'deal_code' => $deal->deal_id, 'admin_id' => $admin->id]
        );

        $parties = $this->resolveParties($deal);
        $flags = $this->resolveProjectFlags($deal);
        $workspace = is_array($deal->workspace) ? $deal->workspace : ['messages' => [], 'submissions' => [], 'extensions' => []];

        // 1. Unified Messages (prefer Connect Conversation if seeded, append/merge any workspace-only messages)
        $conversation = $deal->conversation;
        $messages = [];
        $buyerId = $parties['buyer']['id'];
        $sellerId = $parties['seller']['id'];

        if ($conversation) {
            $connectMessages = Message::with(['sender:id,name,display_name,username,profile_photo,role', 'attachments'])
                ->where('conversation_id', $conversation->id)
                ->orderBy('id', 'asc')
                ->get();

            foreach ($connectMessages as $m) {
                $isIntervention = $m->type === Message::TYPE_ADMIN_NOTICE || ($m->metadata['is_admin_intervention'] ?? false);
                $senderRoleTag = $isIntervention
                    ? 'Admin'
                    : ($m->sender_id === $buyerId ? 'Buyer' : ($m->sender_id === $sellerId ? 'Seller' : 'Participant'));

                $messages[] = [
                    'id'              => 'msg_' . $m->id,
                    'sender_id'       => $m->sender_id,
                    'sender_name'     => $m->sender?->display_name ?: ($m->sender?->name ?? 'System'),
                    'sender_tag'      => $senderRoleTag,
                    'is_admin'        => (bool) $isIntervention,
                    'reason'          => $m->metadata['reason'] ?? null,
                    'body'            => $m->body,
                    'attachments'     => $m->attachments->map(fn ($att) => [
                        'id'            => $att->id,
                        'original_name' => $att->original_name,
                        'mime_type'     => $att->mime_type,
                        'size_bytes'    => $att->size_bytes,
                        'is_image'      => (bool) $att->is_image,
                        'stream_url'    => "/api/admin/connect/attachments/{$att->id}?inline=1",
                        'download_url'  => "/api/admin/connect/attachments/{$att->id}",
                    ])->all(),
                    'created_at'      => $m->created_at?->toIso8601String(),
                ];
            }
        } else {
            foreach ($workspace['messages'] ?? [] as $idx => $wm) {
                $isAdmin = !empty($wm['is_admin_intervention']) || (($wm['sender_tag'] ?? '') === 'Admin');
                $senderId = $wm['sender_id'] ?? null;
                $senderTag = $isAdmin
                    ? 'Admin'
                    : ($senderId && $senderId === $buyerId ? 'Buyer' : ($senderId && $senderId === $sellerId ? 'Seller' : 'Party'));

                $messages[] = [
                    'id'          => 'wmsg_' . $idx,
                    'sender_id'   => $senderId,
                    'sender_name' => $wm['sender_name'] ?? $wm['sender'] ?? 'User',
                    'sender_tag'  => $senderTag,
                    'is_admin'    => $isAdmin,
                    'reason'      => $wm['reason'] ?? null,
                    'body'        => $wm['text'] ?? '',
                    'attachments' => [],
                    'created_at'  => $wm['created_at'] ?? $wm['at'] ?? null,
                ];
            }
        }

        // 2. Deliverables with secure private URLs
        $deliverables = [];
        foreach ($workspace['submissions'] ?? [] as $idx => $sub) {
            $filePath = $sub['file_path'] ?? null;
            $safeFilename = $filePath ? basename($filePath) : ($sub['file_name'] ?? 'file');
            $ext = strtoupper(pathinfo($sub['file_name'] ?? $safeFilename, PATHINFO_EXTENSION) ?: 'FILE');
            $isImage = in_array($ext, ['JPG', 'JPEG', 'PNG', 'WEBP', 'GIF'], true);

            $deliverables[] = [
                'index'        => $idx,
                'file_name'    => $sub['file_name'] ?? $safeFilename,
                'file_size'    => $sub['file_size'] ?? 'N/A',
                'extension'    => $ext,
                'is_image'     => $isImage,
                'status'       => $sub['status'] ?? 'Pending Approval',
                'by'           => $sub['by'] ?? null,
                'at'           => $sub['at'] ?? null,
                'preview_url'  => $filePath ? "/api/private/deals/{$deal->id}/deliverables/" . rawurlencode($safeFilename) : null,
                'download_url' => $filePath ? "/api/private/deals/{$deal->id}/deliverables/" . rawurlencode($safeFilename) . '?download=1' : null,
            ];
        }

        // 3. Extensions & Revisions
        $extensions = [];
        foreach ($workspace['extensions'] ?? [] as $idx => $extRow) {
            $extensions[] = [
                'index'  => $idx,
                'days'   => (int) ($extRow['days'] ?? 0),
                'status' => $extRow['status'] ?? 'Pending',
                'by'     => $extRow['by'] ?? null,
                'at'     => $extRow['at'] ?? null,
            ];
        }

        $revisions = array_values(array_filter($deliverables, fn ($d) => in_array($d['status'], ['Rejected', 'Revision Requested'], true)));

        // 4. Ledger Transactions linked to this deal
        $ledgerEntries = Transaction::with('user:id,name,email')
            ->where('reference_type', Deal::class)
            ->where('reference_id', $deal->id)
            ->orderBy('created_at', 'desc')
            ->get()
            ->map(fn (Transaction $t) => [
                'id'            => $t->id,
                'type'          => $t->type,
                'amount'        => $t->amount,
                'balance_after' => $t->balance_after,
                'user_name'     => $t->user?->name,
                'description'   => $t->description,
                'created_at'    => $t->created_at?->toIso8601String(),
            ])->all();

        // 5. Chronological Project Timeline
        $timeline = [
            [
                'event'  => 'Deal Initiated',
                'detail' => "Project #{$deal->deal_id} created by " . ($deal->initiator?->name ?? 'Initiator'),
                'type'   => 'info',
                'at'     => $deal->created_at?->toIso8601String(),
            ],
        ];
        if ($deal->accepted_at) {
            $timeline[] = [
                'event'  => 'Deal Accepted & Funds Secured',
                'detail' => "Escrow locked ৳{$deal->buyer_pays}",
                'type'   => 'success',
                'at'     => $deal->accepted_at->toIso8601String(),
            ];
        }
        foreach ($deliverables as $del) {
            $timeline[] = [
                'event'  => 'Deliverable Uploaded',
                'detail' => "{$del['file_name']} ({$del['status']})",
                'type'   => $del['status'] === 'Rejected' ? 'warning' : 'info',
                'at'     => $del['at'],
            ];
        }
        foreach ($extensions as $ext) {
            $timeline[] = [
                'event'  => "Extension Requested (+{$ext['days']} days)",
                'detail' => "Status: {$ext['status']}",
                'type'   => 'warning',
                'at'     => $ext['at'],
            ];
        }
        foreach ($deal->reports as $rep) {
            $timeline[] = [
                'event'  => $rep->status === 'resolved' ? 'Dispute Report Resolved' : 'Issue / Dispute Reported',
                'detail' => $rep->reason,
                'type'   => $rep->status === 'resolved' ? 'success' : 'danger',
                'at'     => ($rep->resolved_at ?? $rep->created_at)?->toIso8601String(),
            ];
        }
        if ($deal->completed_at) {
            $timeline[] = [
                'event'  => 'Deal Completed & Settled',
                'detail' => "Seller credited ৳{$deal->seller_gets}",
                'type'   => 'success',
                'at'     => $deal->completed_at->toIso8601String(),
            ];
        }

        usort($timeline, fn ($a, $b) => strcmp((string) ($a['at'] ?? ''), (string) ($b['at'] ?? '')));

        // 6. Admin Audit Activity related to this deal (read safely from structured audit log)
        $auditActivities = [];
        $auditLogPath = storage_path('logs/audit.log');
        if (is_file($auditLogPath)) {
            $lines = @file($auditLogPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [];
            foreach (array_reverse($lines) as $idx => $line) {
                if (count($auditActivities) >= 20) {
                    break;
                }
                if (!str_contains($line, $deal->deal_id) && !str_contains($line, "\"deal_id\":{$deal->id}")) {
                    continue;
                }
                $decoded = json_decode($line, true);
                if (is_array($decoded)) {
                    $auditActivities[] = [
                        'id'          => $idx + 1,
                        'action'      => $decoded['action'] ?? 'audit',
                        'description' => $decoded['description'] ?? '',
                        'actor'       => $decoded['staff_name'] ?? 'System',
                        'severity'    => 'info',
                        'created_at'  => $decoded['timestamp'] ?? null,
                    ];
                }
            }
        }

        $summaryRow = $this->formatSummaryRow($deal);

        return array_merge($summaryRow, [
            'description'           => $workspace['description'] ?? $workspace['notes'] ?? null,
            'initiator_role'        => $deal->initiator_role,
            'custom_service'        => (bool) $deal->custom_service,
            'custom_service_charge' => $deal->custom_service_charge,
            'original_charge'       => $deal->original_charge,
            'coupon_discount'       => $deal->coupon_discount,
            'coupon_code'           => $deal->coupon?->code,
            'conversation_id'       => $conversation?->id,
            'conversation_locked'   => (bool) ($conversation?->isLocked() ?? false),
            'can_intervene'         => $admin->isAdmin() || $admin->hasRole('co-admin', 'co_admin'),
            'messages'              => $messages,
            'deliverables'          => $deliverables,
            'revisions'             => $revisions,
            'extensions'            => $extensions,
            'reports'               => $deal->reports->map(fn (Report $r) => [
                'id'              => $r->id,
                'reason'          => $r->reason,
                'description'     => $r->description,
                'status'          => $r->status,
                'reporter_name'   => $r->reporter?->name ?? 'User',
                'resolution_note' => $r->resolution_note,
                'resolver_name'   => $r->resolver?->name,
                'resolved_at'     => $r->resolved_at?->toIso8601String(),
                'created_at'      => $r->created_at?->toIso8601String(),
            ])->all(),
            'timeline'              => $timeline,
            'ledger_entries'        => $ledgerEntries,
            'activity_logs'         => $auditActivities,
        ]);
    }

    /**
     * Option C Controlled Admin Intervention: posts a clearly labeled `[Admin Intervention]` message
     * without impersonating buyer or seller, mirrored into both Connect & Deal workspace, and audit logged.
     */
    public function sendAdminInterventionMessage(int $id, User $admin, string $text, string $reason, Request $request): array
    {
        if (!$admin->isAdmin() && !$admin->hasRole('co-admin', 'co_admin')) {
            throw new RuntimeException('Unauthorized. Only Administrators or Co-Admins can intervene in project conversations.');
        }

        $cleanText = trim($text);
        if ($cleanText === '') {
            throw new RuntimeException('Intervention message cannot be empty.');
        }

        $deal = Deal::with(['initiator', 'counterparty'])->findOrFail($id);
        $conversation = $this->connectService->ensureDealConversation($deal);

        $officialMessage = $this->connectAdminService->postOfficialNotice(
            $admin,
            $conversation,
            "[Admin Intervention] {$cleanText}",
            $reason ?: 'Project Administration Intervention',
            $request
        );

        // Mirror cleanly into deal.workspace['messages'] as labeled Admin Intervention
        $workspace = is_array($deal->workspace) ? $deal->workspace : ['messages' => [], 'submissions' => [], 'extensions' => []];
        $nowIso = now()->toISOString();
        $workspace['messages'][] = [
            'sender_id'             => $admin->id,
            'sender'                => $admin->email,
            'sender_name'           => $admin->name,
            'sender_tag'            => 'Admin',
            'is_admin_intervention' => true,
            'reason'                => $reason,
            'text'                  => "[Admin Intervention] {$cleanText}",
            'created_at'            => $nowIso,
            'at'                    => $nowIso,
        ];
        $deal->workspace = $workspace;
        $deal->save();

        AuditLogService::log(
            'admin.project.intervention',
            "Admin {$admin->email} posted labeled intervention notice on Project #{$deal->deal_id}",
            ['deal_id' => $deal->id, 'deal_code' => $deal->deal_id, 'admin_id' => $admin->id, 'reason' => $reason]
        );

        return [
            'id'          => 'msg_' . $officialMessage->id,
            'sender_id'   => $admin->id,
            'sender_name' => $admin->name,
            'sender_tag'  => 'Admin',
            'is_admin'    => true,
            'reason'      => $reason,
            'body'        => $officialMessage->body,
            'attachments' => [],
            'created_at'  => $officialMessage->created_at?->toIso8601String(),
        ];
    }
}
