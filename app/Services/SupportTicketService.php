<?php

namespace App\Services;

use App\Models\Notification;
use App\Models\SupportTicket;
use App\Models\SupportTicketLog;
use App\Models\SupportTicketMessage;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;

class SupportTicketService
{
    public const VALID_STATUSES = [
        'Open',
        'In Progress',
        'Waiting for User',
        'Waiting for Support',
        'Resolved',
        'Closed',
    ];

    public const VALID_PRIORITIES = ['Low', 'Normal', 'High', 'Urgent'];

    /**
     * Format single ticket consistently for User & Admin clients, hiding private internal notes from users.
     */
    public function formatTicket(SupportTicket $t, bool $includeInternal = false): array
    {
        $visibleMessages = $t->messages
            ->when(!$includeInternal, fn ($col) => $col->where('is_internal_note', false))
            ->values();

        $formattedMessages = $visibleMessages->map(function (SupportTicketMessage $m) {
            $attList = [];
            if (is_array($m->attachments) && count($m->attachments) > 0) {
                foreach ($m->attachments as $idx => $item) {
                    $url = route('private.files.stream', ['type' => 'support_attachment', 'id' => $m->id]) . '?index=' . $idx;
                    $attList[] = [
                        'index'         => $idx,
                        'original_name' => $item['original_name'] ?? ('attachment-' . ($idx + 1)),
                        'mime_type'     => $item['mime_type'] ?? 'application/octet-stream',
                        'size_bytes'    => (int) ($item['size_bytes'] ?? 0),
                        'url'           => $url,
                        'download_url'  => $url . '&download=1',
                    ];
                }
            } elseif ($m->attachment_path) {
                $url = route('private.files.stream', ['type' => 'support_attachment', 'id' => $m->id]);
                $attList[] = [
                    'index'         => 0,
                    'original_name' => $m->attachment_name ?: basename($m->attachment_path),
                    'mime_type'     => $m->attachment_mime ?: 'application/octet-stream',
                    'size_bytes'    => (int) ($m->attachment_size ?? 0),
                    'url'           => $url,
                    'download_url'  => $url . '?download=1',
                ];
            }

            return [
                'id'               => $m->id,
                'msg'              => $m->message,
                'message'          => $m->message,
                'attachment'       => $attList[0]['url'] ?? null,
                'attachments'      => $attList,
                'is_internal_note' => (bool) $m->is_internal_note,
                'is_read_by_user'  => (bool) $m->is_read_by_user,
                'is_read_by_admin' => (bool) $m->is_read_by_admin,
                'at'               => $m->created_at?->toISOString(),
                'created_at'       => $m->created_at?->toISOString(),
                'from'             => $m->sender_type,
                'sender_type'      => $m->sender_type,
                'sender'           => $m->sender?->display_name ?: $m->sender?->name ?: ($m->sender_type === 'Guest' ? 'Guest Visitor' : 'MigratePay Support'),
                'sender_avatar'    => $m->sender?->profile_photo,
            ];
        })->values();

        $unreadForUser = $visibleMessages
            ->whereIn('sender_type', ['Admin', 'Agent'])
            ->where('is_read_by_user', false)
            ->count();

        $unreadForAdmin = $visibleMessages
            ->whereIn('sender_type', ['User', 'Guest'])
            ->where('is_read_by_admin', false)
            ->count();

        return [
            'id'                   => str_replace('TKT-', '', $t->ticket_number),
            'db_id'                => $t->id,
            'ticket_num'           => $t->ticket_number,
            'subject'              => $t->subject,
            'category'             => $t->category ?: 'General',
            'status'               => $t->status === 'Replied' ? 'Waiting for User' : $t->status,
            'priority'             => $t->priority === 'Medium' ? 'Normal' : ($t->priority ?: 'Normal'),
            'guestName'            => $t->guest_name,
            'guestEmail'           => $t->guest_email,
            'user_id'              => $t->user_id,
            'user_name'            => $t->user?->display_name ?: $t->user?->name ?: ($t->guest_name ?: 'Guest'),
            'user_username'        => $t->user?->username,
            'user_avatar'          => $t->user?->profile_photo,
            'userEmail'            => $t->user ? $t->user->email : $t->guest_email,
            'assigned_to'          => $t->assigned_to,
            'assigned_agent_name'  => $t->assignedAgent?->display_name ?: $t->assignedAgent?->name,
            'source'               => $t->source,
            'createdAt'            => $t->created_at?->toISOString(),
            'updatedAt'            => $t->updated_at?->toISOString(),
            'lastReplyAt'          => $t->last_reply_at?->toISOString() ?? $t->updated_at?->toISOString(),
            'lastRepliedBy'        => $t->last_replied_by,
            'closedAt'             => $t->closed_at?->toISOString(),
            'unread_user_count'    => $unreadForUser,
            'unread_admin_count'   => $unreadForAdmin,
            'replies'              => $formattedMessages,
            'messages'             => $formattedMessages,
            'logs'                 => $includeInternal ? $t->logs->map(fn ($l) => [
                'id'         => $l->id,
                'action'     => $l->action,
                'from_value' => $l->from_value,
                'to_value'   => $l->to_value,
                'details'    => $l->details,
                'actor_name' => $l->actor?->display_name ?: $l->actor?->name ?: 'System',
                'created_at' => $l->created_at?->toISOString(),
            ])->values() : [],
        ];
    }

    /**
     * Get tickets formatted for frontend user or legacy callers.
     */
    public function getFormattedTickets(?User $user, ?string $source = null, ?string $guestEmail = null): array
    {
        $relations = ['messages.sender', 'user', 'assignedAgent'];
        $isStaff = $user && $user->isStaff();
        if ($isStaff) {
            $relations[] = 'logs.actor';
        }

        $query = SupportTicket::with($relations);

        if ($user && !$isStaff) {
            $query->where('user_id', $user->id);
        } elseif (!$user && $guestEmail) {
            $query->whereNull('user_id')->where('guest_email', strtolower(trim($guestEmail)));
        } elseif (!$user) {
            return [];
        }

        if ($source) {
            $query->where('source', $source);
        }

        $tickets = $query->orderByDesc('last_reply_at')->orderByDesc('created_at')->get();

        return $tickets->map(fn (SupportTicket $t) => $this->formatTicket($t, $isStaff))->toArray();
    }

    /**
     * Paginated & filterable Admin Support Queue with live summary metrics & real Average Response Time.
     */
    public function getAdminQueue(array $filters = []): array
    {
        $avgSeconds = (float) (SupportTicket::whereNotNull('first_admin_reply_at')
            ->selectRaw('AVG(TIMESTAMPDIFF(SECOND, created_at, first_admin_reply_at)) as avg_sec')
            ->value('avg_sec') ?? 0);

        $summary = [
            'total'                  => SupportTicket::count(),
            'open'                   => SupportTicket::where('status', 'Open')->count(),
            'in_progress'            => SupportTicket::where('status', 'In Progress')->count(),
            'waiting_user'           => SupportTicket::whereIn('status', ['Waiting for User', 'Replied'])->count(),
            'waiting_support'        => SupportTicket::where('status', 'Waiting for Support')->count(),
            'resolved'               => SupportTicket::where('status', 'Resolved')->count(),
            'closed'                 => SupportTicket::where('status', 'Closed')->count(),
            'unassigned'             => SupportTicket::whereNull('assigned_to')->whereNotIn('status', ['Resolved', 'Closed'])->count(),
            'avg_response_seconds'   => (int) round($avgSeconds),
            'avg_response_formatted' => $this->formatDuration((int) round($avgSeconds)),
        ];

        $query = SupportTicket::with(['messages.sender', 'user', 'assignedAgent', 'logs.actor']);

        if ($search = trim((string) ($filters['search'] ?? ''))) {
            $like = '%' . addcslashes($search, '%_') . '%';
            $query->where(function ($q) use ($like) {
                $q->where('ticket_number', 'like', $like)
                    ->orWhere('subject', 'like', $like)
                    ->orWhere('category', 'like', $like)
                    ->orWhere('guest_name', 'like', $like)
                    ->orWhere('guest_email', 'like', $like)
                    ->orWhereHas('user', fn ($uq) => $uq->where('name', 'like', $like)->orWhere('email', 'like', $like)->orWhere('username', 'like', $like));
            });
        }

        $status = trim((string) ($filters['status'] ?? 'all'));
        if ($status !== '' && $status !== 'all') {
            if ($status === 'Waiting for User') {
                $query->whereIn('status', ['Waiting for User', 'Replied']);
            } else {
                $query->where('status', $status);
            }
        }

        $priority = trim((string) ($filters['priority'] ?? 'all'));
        if ($priority !== '' && $priority !== 'all') {
            if ($priority === 'Normal') {
                $query->whereIn('priority', ['Normal', 'Medium', 'General Inquiry']);
            } else {
                $query->where('priority', $priority);
            }
        }

        $category = trim((string) ($filters['category'] ?? 'all'));
        if ($category !== '' && $category !== 'all') {
            $query->where('category', $category);
        }

        $agent = trim((string) ($filters['agent_id'] ?? 'all'));
        if ($agent === 'unassigned') {
            $query->whereNull('assigned_to');
        } elseif ($agent !== '' && $agent !== 'all') {
            $query->where('assigned_to', (int) $agent);
        }

        if (!empty($filters['date_from'])) {
            $query->whereDate('created_at', '>=', $filters['date_from']);
        }
        if (!empty($filters['date_to'])) {
            $query->whereDate('created_at', '<=', $filters['date_to']);
        }

        if (!empty($filters['unread_only'])) {
            $query->whereHas('messages', fn ($mq) => $mq->where('is_internal_note', false)->whereIn('sender_type', ['User', 'Guest'])->where('is_read_by_admin', false));
        }

        $sort = (string) ($filters['sort'] ?? 'latest');
        match ($sort) {
            'oldest'        => $query->orderBy('created_at', 'asc'),
            'last_reply'    => $query->orderByDesc('last_reply_at'),
            'priority_desc' => $query->orderByRaw("CASE priority WHEN 'Urgent' THEN 0 WHEN 'High' THEN 1 WHEN 'Normal' THEN 2 WHEN 'Medium' THEN 2 ELSE 3 END, last_reply_at DESC"),
            default         => $query->orderByDesc('last_reply_at')->orderByDesc('created_at'),
        };

        $perPage = min(50, max(5, (int) ($filters['per_page'] ?? 10)));
        $paginated = $query->paginate($perPage);

        $agents = User::whereIn('role', ['admin', 'co-admin', 'co_admin', 'support', 'support-team'])
            ->where('status', 'active')
            ->get(['id', 'name', 'display_name', 'email', 'role']);

        $categories = SupportTicket::whereNotNull('category')
            ->where('category', '!=', '')
            ->distinct()
            ->pluck('category')
            ->merge(['Payments', 'Wallet', 'Deals', 'Account', 'Verification', 'Security', 'Withdrawals', 'Deposits', 'General'])
            ->unique()
            ->values();

        return [
            'success'    => true,
            'summary'    => $summary,
            'tickets'    => collect($paginated->items())->map(fn ($t) => $this->formatTicket($t, true))->values()->all(),
            'agents'     => $agents,
            'categories' => $categories,
            'pagination' => [
                'total'        => $paginated->total(),
                'per_page'     => $paginated->perPage(),
                'current_page' => $paginated->currentPage(),
                'last_page'    => max(1, $paginated->lastPage()),
                'from'         => $paginated->firstItem() ?? 0,
                'to'           => $paginated->lastItem() ?? 0,
            ],
        ];
    }

    /**
     * Create a new support ticket cleanly with notifications and audit log.
     */
    public function createTicket(?User $user, array $data, $attachment = null, array $attachmentsList = []): SupportTicket
    {
        $files = $attachmentsList;
        if ($attachment instanceof UploadedFile) {
            array_unshift($files, $attachment);
        }

        $storedMeta = $this->storeAttachmentFiles($files);
        $firstPath = $storedMeta[0]['path'] ?? null;

        return DB::transaction(function () use ($user, $data, $storedMeta, $firstPath) {
            do {
                $ticketNum = 'TKT-' . random_int(100000, 999999);
            } while (SupportTicket::where('ticket_number', $ticketNum)->exists());

            $targetUserId = !empty($data['target_user_id']) && $user?->isStaff()
                ? (int) $data['target_user_id']
                : $user?->id;

            $senderType = $user
                ? ($user->isStaff() ? 'Admin' : 'User')
                : 'Guest';

            $ticket = SupportTicket::create([
                'user_id'              => $targetUserId,
                'guest_name'           => $targetUserId ? null : ($data['guest_name'] ?? 'Guest Visitor'),
                'guest_email'          => $targetUserId ? null : strtolower(trim($data['guest_email'] ?? '')),
                'ticket_number'        => $ticketNum,
                'subject'              => trim($data['subject']),
                'category'             => trim((string) ($data['category'] ?? 'General')),
                'priority'             => $this->normalizePriority($data['priority'] ?? 'Normal'),
                'status'               => 'Open',
                'assigned_to'          => !empty($data['assigned_to']) && $user?->isStaff() ? (int) $data['assigned_to'] : null,
                'source'               => $data['source'] ?? ($user?->isStaff() ? 'Admin Desk' : 'Web'),
                'last_reply_at'        => now(),
                'last_replied_by'      => $user?->name ?? ($data['guest_name'] ?? 'Guest'),
                'first_admin_reply_at' => $senderType === 'Admin' ? now() : null,
            ]);

            SupportTicketMessage::create([
                'support_ticket_id' => $ticket->id,
                'sender_id'         => $user?->id,
                'sender_type'       => $senderType,
                'message'           => trim($data['message']),
                'is_internal_note'  => false,
                'is_read_by_user'   => $senderType !== 'Admin',
                'is_read_by_admin'  => $senderType === 'Admin',
                'attachment_path'   => $firstPath,
                'attachment_name'   => $storedMeta[0]['original_name'] ?? null,
                'attachment_mime'   => $storedMeta[0]['mime_type'] ?? null,
                'attachment_size'   => $storedMeta[0]['size_bytes'] ?? null,
                'attachments'       => $storedMeta ?: null,
            ]);

            SupportTicketLog::create([
                'support_ticket_id' => $ticket->id,
                'actor_id'          => $user?->id,
                'action'            => 'created',
                'to_value'          => 'Open',
                'details'           => "Ticket {$ticketNum} opened ({$ticket->category}, Priority: {$ticket->priority}).",
            ]);

            if ($targetUserId) {
                Notification::create([
                    'user_id'        => $targetUserId,
                    'type'           => 'support_ticket_created',
                    'title'          => "Ticket {$ticketNum} Created",
                    'message'        => "Your support request '{$ticket->subject}' has been logged and queued for our team.",
                    'reference_type' => SupportTicket::class,
                    'reference_id'   => $ticket->id,
                ]);
            }

            if ($senderType !== 'Admin') {
                $this->notifyStaffMembers(
                    'support_ticket_new',
                    "New Support Ticket {$ticketNum}",
                    "{$ticket->subject} (" . ($ticket->category ?: 'General') . ") • Priority: {$ticket->priority}.",
                    SupportTicket::class,
                    $ticket->id,
                    $user?->id
                );
            }

            return $ticket->load(['messages.sender', 'user', 'assignedAgent', 'logs.actor']);
        });
    }

    /**
     * Reply (or post internal admin note) to a support ticket cleanly.
     */
    public function replyTicket(
        ?User $user,
        string $ticketId,
        string $message,
        $attachment = null,
        ?string $guestEmail = null,
        bool $isInternalNote = false,
        array $attachmentsList = []
    ): SupportTicketMessage {
        $ticket = $this->findTicketOrFail($ticketId);

        $isStaff = $user && $user->isStaff();
        if ($isInternalNote && !$isStaff) {
            throw new RuntimeException('Only staff members may create private internal notes.');
        }

        if ($user) {
            if (!$isStaff && $ticket->user_id !== $user->id) {
                throw new RuntimeException('Unauthorized access to this support ticket.');
            }
            $senderType = $isStaff ? 'Admin' : 'User';
        } else {
            if (!$guestEmail || strtolower(trim($guestEmail)) !== strtolower(trim($ticket->guest_email ?? ''))) {
                throw new RuntimeException('Unauthorized guest access to this ticket.');
            }
            $senderType = 'Guest';
        }

        if ($ticket->status === 'Closed' && !$isInternalNote && !$isStaff) {
            throw new RuntimeException('Ticket is closed. Reopen or create a new ticket if needed.');
        }

        $files = $attachmentsList;
        if ($attachment instanceof UploadedFile) {
            array_unshift($files, $attachment);
        }
        $storedMeta = $this->storeAttachmentFiles($files);
        $firstPath = $storedMeta[0]['path'] ?? null;

        return DB::transaction(function () use ($ticket, $user, $isStaff, $senderType, $message, $isInternalNote, $storedMeta, $firstPath) {
            $prevStatus = $ticket->status;
            if (!$isInternalNote) {
                if ($isStaff) {
                    if (in_array($ticket->status, ['Open', 'Waiting for Support', 'In Progress'], true)) {
                        $ticket->status = 'Waiting for User';
                    }
                    if (!$ticket->first_admin_reply_at) {
                        $ticket->first_admin_reply_at = now();
                    }
                    if (!$ticket->assigned_to && $user) {
                        $ticket->assigned_to = $user->id;
                    }
                } else {
                    if (in_array($ticket->status, ['Waiting for User', 'Replied', 'Resolved'], true)) {
                        $ticket->status = 'Waiting for Support';
                    }
                }
                $ticket->last_reply_at = now();
                $ticket->last_replied_by = $user?->display_name ?: $user?->name ?: ($ticket->guest_name ?: 'Guest');
                $ticket->save();
            }

            $msg = SupportTicketMessage::create([
                'support_ticket_id' => $ticket->id,
                'sender_id'         => $user?->id,
                'sender_type'       => $senderType,
                'message'           => trim($message),
                'is_internal_note'  => $isInternalNote,
                'is_read_by_user'   => $isInternalNote ? false : !$isStaff,
                'is_read_by_admin'  => $isStaff,
                'attachment_path'   => $firstPath,
                'attachment_name'   => $storedMeta[0]['original_name'] ?? null,
                'attachment_mime'   => $storedMeta[0]['mime_type'] ?? null,
                'attachment_size'   => $storedMeta[0]['size_bytes'] ?? null,
                'attachments'       => $storedMeta ?: null,
            ]);

            SupportTicketLog::create([
                'support_ticket_id' => $ticket->id,
                'actor_id'          => $user?->id,
                'action'            => $isInternalNote ? 'internal_note' : (!empty($storedMeta) ? 'reply_with_attachment' : 'reply'),
                'from_value'        => $prevStatus !== $ticket->status ? $prevStatus : null,
                'to_value'          => $prevStatus !== $ticket->status ? $ticket->status : null,
                'details'           => $isInternalNote ? 'Internal note added by staff.' : "{$senderType} posted a reply.",
            ]);

            if (!$isInternalNote) {
                if ($isStaff && $ticket->user_id) {
                    Notification::create([
                        'user_id'        => $ticket->user_id,
                        'type'           => 'support_ticket_reply',
                        'title'          => "Support Replied • {$ticket->ticket_number}",
                        'message'        => "MigratePay Support replied to your ticket '{$ticket->subject}'.",
                        'reference_type' => SupportTicket::class,
                        'reference_id'   => $ticket->id,
                    ]);
                } elseif (!$isStaff) {
                    $this->notifyStaffMembers(
                        'support_ticket_user_reply',
                        "User Reply • {$ticket->ticket_number}",
                        ($user?->name ?: 'Customer') . " replied to '{$ticket->subject}'.",
                        SupportTicket::class,
                        $ticket->id,
                        $user?->id,
                        $ticket->assigned_to
                    );
                }
            }

            return $msg->load('sender');
        });
    }

    /**
     * Admin: Update ticket status with transition audit log & user notification.
     */
    public function updateStatus(User $admin, string $ticketId, string $nextStatus, ?string $note = null): SupportTicket
    {
        if (!in_array($nextStatus, self::VALID_STATUSES, true)) {
            throw new RuntimeException('Invalid ticket status specified.');
        }

        $ticket = $this->findTicketOrFail($ticketId);
        $prevStatus = $ticket->status;

        $updates = [
            'status'        => $nextStatus,
            'last_reply_at' => now(),
        ];
        if (in_array($nextStatus, ['Closed', 'Resolved'], true)) {
            $updates['closed_at'] = $nextStatus === 'Closed' ? now() : $ticket->closed_at;
            $updates['closed_by'] = $nextStatus === 'Closed' ? $admin->id : $ticket->closed_by;
        } else {
            $updates['closed_at'] = null;
            $updates['closed_by'] = null;
        }

        $ticket->update($updates);

        SupportTicketLog::create([
            'support_ticket_id' => $ticket->id,
            'actor_id'          => $admin->id,
            'action'            => $prevStatus === 'Closed' && $nextStatus !== 'Closed' ? 'reopened' : 'status_changed',
            'from_value'        => $prevStatus,
            'to_value'          => $nextStatus,
            'details'           => $note ?: "Status changed from {$prevStatus} to {$nextStatus}.",
        ]);

        if ($ticket->user_id && $prevStatus !== $nextStatus) {
            Notification::create([
                'user_id'        => $ticket->user_id,
                'type'           => 'support_ticket_status',
                'title'          => "Ticket {$ticket->ticket_number} • {$nextStatus}",
                'message'        => "Your ticket '{$ticket->subject}' status changed to {$nextStatus}.",
                'reference_type' => SupportTicket::class,
                'reference_id'   => $ticket->id,
            ]);
        }

        AuditLogService::log(
            'support_ticket.status',
            "Staff {$admin->email} updated {$ticket->ticket_number} status {$prevStatus} -> {$nextStatus}",
            'SupportTicket',
            $ticket->id
        );

        return $ticket->fresh(['messages.sender', 'user', 'assignedAgent', 'logs.actor']);
    }

    /**
     * Admin: Close a ticket cleanly (delegates to updateStatus).
     */
    public function closeTicket(User $admin, string $ticketId): SupportTicket
    {
        return $this->updateStatus($admin, $ticketId, 'Closed', 'Ticket closed by administrator.');
    }

    /**
     * Admin: Assign or reassign a ticket.
     */
    public function assignTicket(User $admin, string $ticketId, ?int $agentId): SupportTicket
    {
        $ticket = $this->findTicketOrFail($ticketId);
        $prev = $ticket->assigned_to;

        $agent = $agentId ? User::findOrFail($agentId) : null;
        if ($agent && !$agent->isStaff()) {
            throw new RuntimeException('Selected user is not an authorized support agent.');
        }

        $ticket->update(['assigned_to' => $agent?->id]);

        SupportTicketLog::create([
            'support_ticket_id' => $ticket->id,
            'actor_id'          => $admin->id,
            'action'            => 'assigned',
            'from_value'        => $prev ? (string) $prev : 'unassigned',
            'to_value'          => $agent ? ($agent->display_name ?: $agent->name) : 'unassigned',
            'details'           => $agent ? "Assigned to {$agent->name}." : 'Ticket unassigned.',
        ]);

        if ($agent && $agent->id !== $admin->id) {
            Notification::create([
                'user_id'        => $agent->id,
                'type'           => 'support_ticket_assigned',
                'title'          => "Assigned Ticket {$ticket->ticket_number}",
                'message'        => "{$admin->name} assigned support ticket '{$ticket->subject}' to you.",
                'reference_type' => SupportTicket::class,
                'reference_id'   => $ticket->id,
            ]);
        }

        return $ticket->fresh(['messages.sender', 'user', 'assignedAgent', 'logs.actor']);
    }

    /**
     * Admin: Update priority.
     */
    public function updatePriority(User $admin, string $ticketId, string $priority): SupportTicket
    {
        $normalized = $this->normalizePriority($priority);
        $ticket = $this->findTicketOrFail($ticketId);
        $prev = $ticket->priority;

        $ticket->update(['priority' => $normalized]);

        SupportTicketLog::create([
            'support_ticket_id' => $ticket->id,
            'actor_id'          => $admin->id,
            'action'            => 'priority_changed',
            'from_value'        => $prev,
            'to_value'          => $normalized,
            'details'           => "Priority updated from {$prev} to {$normalized}.",
        ]);

        return $ticket->fresh(['messages.sender', 'user', 'assignedAgent', 'logs.actor']);
    }

    /**
     * Mark messages as read by current participant.
     */
    public function markConversationRead(User $user, string $ticketId): void
    {
        $ticket = $this->findTicketOrFail($ticketId);
        if ($user->isStaff()) {
            SupportTicketMessage::where('support_ticket_id', $ticket->id)
                ->whereIn('sender_type', ['User', 'Guest'])
                ->where('is_read_by_admin', false)
                ->update(['is_read_by_admin' => true]);
        } elseif ($ticket->user_id === $user->id) {
            SupportTicketMessage::where('support_ticket_id', $ticket->id)
                ->where('is_internal_note', false)
                ->whereIn('sender_type', ['Admin', 'Agent'])
                ->where('is_read_by_user', false)
                ->update(['is_read_by_user' => true]);
        }
    }

    /**
     * Sync local storage tickets to database for authenticated user.
     */
    public function syncLocalTickets(User $user, array $localTickets): void
    {
        DB::transaction(function () use ($user, $localTickets) {
            foreach ($localTickets as $lt) {
                $ticketNum = 'TKT-' . str_replace('TKT-', '', $lt['id']);
                $existing = SupportTicket::where('ticket_number', $ticketNum)->first();

                if (!$existing) {
                    $t = SupportTicket::create([
                        'user_id'       => $user->id,
                        'ticket_number' => $ticketNum,
                        'subject'       => $lt['subject'] ?? 'No Subject',
                        'status'        => $lt['status'] ?? 'Open',
                        'priority'      => $this->normalizePriority($lt['priority'] ?? 'Normal'),
                        'created_at'    => $lt['createdAt'] ?? now(),
                    ]);

                    if (!empty($lt['message'])) {
                        SupportTicketMessage::create([
                            'support_ticket_id' => $t->id,
                            'sender_id'         => $user->id,
                            'sender_type'       => 'User',
                            'message'           => $lt['message'],
                            'created_at'        => $lt['createdAt'] ?? now(),
                        ]);
                    }

                    if (isset($lt['replies']) && is_array($lt['replies'])) {
                        foreach ($lt['replies'] as $reply) {
                            $from = $reply['from'] ?? 'User';
                            SupportTicketMessage::create([
                                'support_ticket_id' => $t->id,
                                'sender_id'         => $from === 'User' ? $user->id : null,
                                'sender_type'       => $from,
                                'message'           => $reply['msg'],
                                'created_at'        => $reply['at'] ?? now(),
                            ]);
                        }
                    }
                }
            }
        });
    }

    protected function findTicketOrFail(string $ticketId): SupportTicket
    {
        $ticketNum = 'TKT-' . str_replace('TKT-', '', $ticketId);
        $ticket = SupportTicket::where('ticket_number', $ticketNum)->first();
        if (!$ticket && is_numeric($ticketId)) {
            $ticket = SupportTicket::find((int) $ticketId);
        }
        if (!$ticket) {
            throw new RuntimeException('Ticket not found.');
        }
        return $ticket;
    }

    protected function normalizePriority(?string $raw): string
    {
        $p = strtolower(trim((string) $raw));
        return match ($p) {
            'low'               => 'Low',
            'high'              => 'High',
            'urgent'            => 'Urgent',
            'medium', 'normal', 'general inquiry', '' => 'Normal',
            default             => 'Normal',
        };
    }

    protected function storeAttachmentFiles(array $files): array
    {
        $stored = [];
        foreach ($files as $file) {
            if (!$file instanceof UploadedFile || !$file->isValid()) {
                continue;
            }
            $path = $file->store('support_attachments', 'private');
            if ($path) {
                $stored[] = [
                    'path'          => $path,
                    'original_name' => $file->getClientOriginalName(),
                    'mime_type'     => $file->getMimeType() ?: $file->getClientMimeType(),
                    'size_bytes'    => (int) $file->getSize(),
                ];
            }
        }
        return $stored;
    }

    protected function formatDuration(int $seconds): string
    {
        if ($seconds <= 0) return '—';
        if ($seconds < 60) return $seconds . 's';
        $mins = (int) floor($seconds / 60);
        if ($mins < 60) return $mins . 'm';
        $hrs = (int) floor($mins / 60);
        $remMins = $mins % 60;
        if ($hrs < 24) return $remMins > 0 ? "{$hrs}h {$remMins}m" : "{$hrs}h";
        $days = (int) floor($hrs / 24);
        $remHrs = $hrs % 24;
        return $remHrs > 0 ? "{$days}d {$remHrs}h" : "{$days}d";
    }

    protected function notifyStaffMembers(string $type, string $title, string $message, string $refType, int $refId, ?int $excludeUserId = null, ?int $preferredStaffId = null): void
    {
        $staff = User::whereIn('role', ['admin', 'co-admin', 'co_admin', 'support', 'support-team'])
            ->where('status', 'active')
            ->get();

        $recipients = $preferredStaffId
            ? $staff->filter(fn ($u) => $u->id === $preferredStaffId || $u->isAdmin())
            : $staff;

        foreach ($recipients as $member) {
            if ($excludeUserId && $member->id === $excludeUserId) {
                continue;
            }
            Notification::create([
                'user_id'        => $member->id,
                'type'           => $type,
                'title'          => $title,
                'message'        => $message,
                'reference_type' => $refType,
                'reference_id'   => $refId,
            ]);
        }
    }
}
