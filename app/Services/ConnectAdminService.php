<?php

namespace App\Services;

use App\Events\ConnectConversationUpdated;
use App\Events\ConnectMessageSent;
use App\Models\CommunicationAuditLog;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\MessageAttachment;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class ConnectAdminService
{
    public function __construct(
        protected ConnectService $connectService
    ) {}

    /**
     * Record an immutable communication audit log entry in DB and AuditLogService.
     */
    public function recordAudit(
        User $admin,
        string $action,
        ?Request $request = null,
        ?User $targetUser = null,
        ?Conversation $conversation = null,
        ?int $messageId = null,
        ?string $reason = null,
        array $metadata = []
    ): CommunicationAuditLog {
        $ip = $request?->ip() ?? request()?->ip() ?? '127.0.0.1';
        $ua = $request?->userAgent() ?? request()?->userAgent();

        $log = CommunicationAuditLog::create([
            'admin_id'        => $admin->id,
            'target_user_id'  => $targetUser?->id,
            'conversation_id' => $conversation?->id,
            'message_id'      => $messageId,
            'action'          => $action,
            'reason'          => $reason,
            'ip_address'      => $ip,
            'user_agent'      => $ua ? mb_substr($ua, 0, 490) : null,
            'metadata'        => $metadata ?: null,
            'created_at'      => now(),
        ]);

        AuditLogService::log(
            $action,
            $admin,
            $conversation ? Conversation::class : ($targetUser ? User::class : null),
            $conversation?->id ?? $targetUser?->id,
            array_merge($metadata, [
                'target_user_id'  => $targetUser?->id,
                'conversation_id' => $conversation?->id,
                'message_id'      => $messageId,
                'reason'          => $reason,
            ]),
            $ip
        );

        return $log;
    }

    /**
     * List all conversations belonging to a specific user for authorized admin inspection.
     */
    public function getUserConversations(
        User $admin,
        User $targetUser,
        Request $request,
        ?string $type = null,
        ?string $search = null
    ): array {
        $this->connectService->syncUserDealConversations($targetUser);

        $query = Conversation::with([
            'deal:id,deal_id,title,status,amount,initiator_id,counterparty_id,initiator_role,counterparty_email',
            'participantRecords.user',
            'lastMessage.sender:id,name,username,email,role,verification_status',
            'lastMessage.attachments',
        ])->whereHas('participantRecords', fn ($q) => $q->where('user_id', $targetUser->id));

        if ($type && in_array($type, [Conversation::TYPE_GENERAL, Conversation::TYPE_DEAL], true)) {
            $query->where('type', $type);
        }

        $conversations = $query
            ->orderByRaw('COALESCE(last_message_at, created_at) DESC')
            ->get()
            ->filter(fn (Conversation $conv) => $admin->can('adminView', $conv))
            ->values();

        $formatted = $conversations->map(fn (Conversation $conv) => $this->formatConversationForAdmin($conv));

        if ($search !== null && trim($search) !== '') {
            $needle = strtolower(trim($search));
            $formatted = $formatted->filter(function (array $c) use ($needle) {
                $haystacks = [
                    $c['deal']['title'] ?? '',
                    $c['deal']['deal_id'] ?? '',
                    $c['last_message']['body'] ?? '',
                ];
                foreach ($c['participants'] as $p) {
                    $haystacks[] = $p['name'] ?? '';
                    $haystacks[] = $p['email'] ?? '';
                    $haystacks[] = $p['username'] ?? '';
                }
                foreach ($haystacks as $h) {
                    if ($h !== '' && str_contains(strtolower((string) $h), $needle)) {
                        return true;
                    }
                }
                return false;
            })->values();
        }

        $this->recordAudit(
            $admin,
            'admin.connect.user_conversations_viewed',
            $request,
            $targetUser,
            null,
            null,
            $request->query('reason'),
            ['type_filter' => $type, 'result_count' => $formatted->count()]
        );

        return $formatted->all();
    }

    /**
     * Global admin search/oversight list across conversations permitted for this admin role.
     */
    public function listConversations(User $admin, Request $request): array
    {
        $type = $request->query('type');
        $status = $request->query('status');
        $search = trim((string) $request->query('search', ''));

        $query = Conversation::with([
            'deal:id,deal_id,title,status,amount,initiator_id,counterparty_id,initiator_role,counterparty_email',
            'participantRecords.user',
            'lastMessage.sender:id,name,username,email,role,verification_status',
            'lastMessage.attachments',
        ]);

        if ($type && in_array($type, [Conversation::TYPE_GENERAL, Conversation::TYPE_DEAL], true)) {
            $query->where('type', $type);
        }

        if ($status && in_array($status, [Conversation::STATUS_ACTIVE, Conversation::STATUS_LOCKED], true)) {
            $query->where('status', $status);
        }

        $conversations = $query
            ->orderByRaw('COALESCE(last_message_at, created_at) DESC')
            ->limit(100)
            ->get()
            ->filter(fn (Conversation $c) => $admin->can('adminView', $c))
            ->values();

        $formatted = $conversations->map(fn (Conversation $c) => $this->formatConversationForAdmin($c));

        if ($search !== '') {
            $needle = strtolower($search);
            $formatted = $formatted->filter(function (array $c) use ($needle) {
                $haystacks = [
                    $c['deal']['title'] ?? '',
                    $c['deal']['deal_id'] ?? '',
                    $c['last_message']['body'] ?? '',
                ];
                foreach ($c['participants'] as $p) {
                    $haystacks[] = $p['name'] ?? '';
                    $haystacks[] = $p['email'] ?? '';
                    $haystacks[] = $p['username'] ?? '';
                }
                foreach ($haystacks as $h) {
                    if ($h !== '' && str_contains(strtolower((string) $h), $needle)) {
                        return true;
                    }
                }
                return false;
            })->values();
        }

        $this->recordAudit(
            $admin,
            'admin.connect.oversight_list_viewed',
            $request,
            null,
            null,
            null,
            null,
            ['type' => $type, 'status' => $status, 'has_search' => $search !== '', 'count' => $formatted->count()]
        );

        return $formatted->all();
    }

    /**
     * Inspect a specific conversation thread and record audit access.
     */
    public function inspectConversation(User $admin, Conversation $conversation, Request $request, ?int $beforeId = null): array
    {
        $conversation->load([
            'deal',
            'participantRecords.user',
            'lockedByAdmin:id,name,email,role',
        ]);

        $query = Message::with(['sender:id,name,username,email,profile_photo,verification_status,role', 'attachments'])
            ->where('conversation_id', $conversation->id);

        if ($beforeId && $beforeId > 0) {
            $query->where('id', '<', $beforeId);
        }

        $fetched = $query->orderBy('id', 'desc')->limit(61)->get();
        $hasMore = $fetched->count() > 60;
        $messages = $fetched->take(60)->reverse()->values();

        $this->recordAudit(
            $admin,
            'admin.connect.conversation_viewed',
            $request,
            null,
            $conversation,
            null,
            $request->query('reason'),
            ['type' => $conversation->type, 'deal_id' => $conversation->deal_id, 'messages_loaded' => $messages->count()]
        );

        return [
            'conversation' => $this->formatConversationForAdmin($conversation),
            'messages'     => $messages->map(fn (Message $m) => $this->formatMessageForAdmin($m))->all(),
            'has_more'     => $hasMore,
        ];
    }

    /**
     * Lock or unlock a conversation as an explicit attributable administrative intervention.
     */
    public function setLockState(User $admin, Conversation $conversation, bool $locked, string $reason, Request $request): Conversation
    {
        $reason = trim($reason);
        if ($reason === '') {
            throw new RuntimeException('An administrative reason is required for this intervention.');
        }

        DB::transaction(function () use ($admin, $conversation, $locked, $reason) {
            $conversation->update([
                'status'        => $locked ? Conversation::STATUS_LOCKED : Conversation::STATUS_ACTIVE,
                'locked_reason' => $locked ? $reason : null,
                'locked_by'     => $locked ? $admin->id : null,
                'locked_at'     => $locked ? now() : null,
            ]);
        });

        $this->recordAudit(
            $admin,
            $locked ? 'admin.connect.conversation_locked' : 'admin.connect.conversation_unlocked',
            $request,
            null,
            $conversation,
            null,
            $reason
        );

        $participantIds = $conversation->participantRecords()->pluck('user_id')->all();
        $this->connectService->safeBroadcast(new ConnectConversationUpdated(
            $conversation->id,
            $participantIds,
            [
                'id'            => $conversation->id,
                'status'        => $conversation->status,
                'locked_reason' => $conversation->locked_reason,
            ]
        ));

        return $conversation->fresh(['participantRecords.user', 'deal', 'lockedByAdmin:id,name,email,role']);
    }

    /**
     * Post an official, explicitly attributable Administrative Notice into a conversation.
     * Administrators NEVER impersonate users; sender is clearly marked as admin_notice.
     */
    public function postOfficialNotice(User $admin, Conversation $conversation, string $body, string $reason, Request $request): Message
    {
        $cleanBody = trim((string) preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $body));
        $cleanReason = trim($reason);

        if ($cleanBody === '' || $cleanReason === '') {
            throw new RuntimeException('Both notice message and administrative reason are required.');
        }

        $message = DB::transaction(function () use ($admin, $conversation, $cleanBody, $cleanReason) {
            $msg = Message::create([
                'conversation_id' => $conversation->id,
                'sender_id'       => $admin->id,
                'type'            => Message::TYPE_ADMIN_NOTICE,
                'body'            => $cleanBody,
                'metadata'        => [
                    'is_admin_intervention' => true,
                    'admin_id'              => $admin->id,
                    'admin_name'            => $admin->name,
                    'admin_role'            => $admin->role,
                    'reason'                => $cleanReason,
                ],
            ]);

            $conversation->update([
                'last_message_id' => $msg->id,
                'last_message_at' => $msg->created_at,
            ]);

            return $msg;
        });

        $this->recordAudit(
            $admin,
            'admin.connect.official_notice_posted',
            $request,
            null,
            $conversation,
            $message->id,
            $cleanReason,
            ['notice_preview' => mb_substr($cleanBody, 0, 120)]
        );

        $message->load(['sender:id,name,username,profile_photo,verification_status,role', 'attachments']);
        $participantIds = $conversation->participantRecords()->pluck('user_id')->all();

        $this->connectService->safeBroadcast(new ConnectMessageSent(
            $conversation->id,
            $participantIds,
            $this->connectService->formatMessage($message),
            [
                'id'              => $conversation->id,
                'last_message_id' => $message->id,
                'last_message_at' => $message->created_at?->toIso8601String(),
                'last_message'    => $this->connectService->formatMessage($message),
            ]
        ));

        return $message;
    }

    public function getAuditLogs(Request $request): array
    {
        $query = CommunicationAuditLog::with([
            'admin:id,name,email,role',
            'targetUser:id,name,email',
            'conversation:id,type,deal_id',
        ])->orderBy('created_at', 'desc');

        if ($request->filled('conversation_id')) {
            $query->where('conversation_id', (int) $request->query('conversation_id'));
        }
        if ($request->filled('admin_id')) {
            $query->where('admin_id', (int) $request->query('admin_id'));
        }
        if ($request->filled('action')) {
            $query->where('action', $request->query('action'));
        }

        return $query->limit(150)->get()->all();
    }

    public function formatConversationForAdmin(Conversation $conversation): array
    {
        return [
            'id'              => $conversation->id,
            'uuid'            => $conversation->uuid,
            'type'            => $conversation->type,
            'status'          => $conversation->status,
            'locked_reason'   => $conversation->locked_reason,
            'locked_at'       => $conversation->locked_at?->toIso8601String(),
            'locked_by'       => $conversation->lockedByAdmin ? [
                'id'    => $conversation->lockedByAdmin->id,
                'name'  => $conversation->lockedByAdmin->name,
                'email' => $conversation->lockedByAdmin->email,
                'role'  => $conversation->lockedByAdmin->role,
            ] : null,
            'last_message_at' => $conversation->last_message_at?->toIso8601String(),
            'created_at'      => $conversation->created_at?->toIso8601String(),
            'deal'            => $conversation->deal ? [
                'id'      => $conversation->deal->id,
                'deal_id' => $conversation->deal->deal_id,
                'title'   => $conversation->deal->title,
                'status'  => $conversation->deal->status,
                'amount'  => (string) $conversation->deal->amount,
            ] : null,
            'participants'    => $conversation->participantRecords->map(function ($p) {
                $u = $p->user;
                return [
                    'id'                  => $u?->id,
                    'name'                => $u?->name ?? 'Unknown',
                    'email'               => $u?->email,
                    'username'            => $u?->username,
                    'user_id_string'      => $u?->user_id_string,
                    'role_in_conversation'=> $p->role,
                    'verification_status' => $u?->verification_status ?? 'NOT_VERIFIED',
                    'unread_count'        => (int) $p->unread_count,
                ];
            })->values()->all(),
            'last_message'    => $conversation->lastMessage
                ? $this->formatMessageForAdmin($conversation->lastMessage)
                : null,
        ];
    }

    public function formatMessageForAdmin(Message $message): array
    {
        $sender = $message->sender;
        return [
            'id'              => $message->id,
            'conversation_id' => $message->conversation_id,
            'sender_id'       => $message->sender_id,
            'type'            => $message->type,
            'body'            => $message->body,
            'delivered_at'    => $message->delivered_at?->toIso8601String(),
            'read_at'         => $message->read_at?->toIso8601String(),
            'metadata'        => $message->metadata,
            'created_at'      => $message->created_at?->toIso8601String(),
            'sender'          => $sender ? [
                'id'       => $sender->id,
                'name'     => $sender->name,
                'email'    => $sender->email,
                'username' => $sender->username,
                'role'     => $sender->role,
            ] : null,
            'attachments'     => $message->attachments->map(fn (MessageAttachment $a) => [
                'id'            => $a->id,
                'original_name' => $a->original_name,
                'mime_type'     => $a->mime_type,
                'file_size'     => $a->file_size,
                'extension'     => $a->extension,
                'is_image'      => (bool) $a->is_image,
                'download_url'  => "/api/admin/connect/attachments/{$a->id}",
                'preview_url'   => $a->is_image ? "/api/admin/connect/attachments/{$a->id}?inline=1" : null,
            ])->values()->all(),
        ];
    }
}
