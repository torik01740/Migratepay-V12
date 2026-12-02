<?php

namespace App\Services;

use App\Events\ConnectConversationUpdated;
use App\Events\ConnectMessageDelivered;
use App\Events\ConnectMessageSent;
use App\Events\ConnectMessagesRead;
use App\Models\Conversation;
use App\Models\ConversationParticipant;
use App\Models\Deal;
use App\Models\Message;
use App\Models\MessageAttachment;
use App\Models\Notification;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;

class ConnectService
{
    /**
     * Discover a registered active non-staff user by exact email address.
     * Never exposes the recipient's email unless their privacy settings permit it.
     */
    public function discoverUserByEmail(User $actor, string $email): array
    {
        $normalized = strtolower(trim($email));
        if ($normalized === '') {
            throw new RuntimeException('Please enter an email address.');
        }

        if ($normalized === strtolower(trim((string) $actor->email))) {
            throw new RuntimeException('You cannot start a conversation with yourself.');
        }

        $target = User::whereRaw('LOWER(email) = ?', [$normalized])->first();

        // Uniform error for nonexistent, inactive, or staff accounts to prevent account enumeration
        if (!$target || !$target->isActive() || $target->isStaff()) {
            throw new RuntimeException('No eligible active user account was found for that email address.');
        }

        $pairKey = Conversation::directPairKey($actor->id, $target->id);
        $existing = Conversation::where('type', Conversation::TYPE_GENERAL)
            ->where('direct_pair_key', $pairKey)
            ->first();

        return [
            'recipient'                => $this->formatPublicRecipient($target),
            'existing_conversation_id' => $existing?->id,
        ];
    }

    /**
     * Start or reopen the single 1-to-1 general conversation between two users.
     */
    public function startOrGetGeneralConversation(User $actor, int $recipientId): Conversation
    {
        if ($actor->isStaff()) {
            throw new RuntimeException('Staff accounts cannot initiate customer peer conversations.');
        }

        if (!$actor->isActive()) {
            throw new RuntimeException('Your account is not active.');
        }

        if ($recipientId === $actor->id) {
            throw new RuntimeException('You cannot start a conversation with yourself.');
        }

        $recipient = User::find($recipientId);
        if (!$recipient || !$recipient->isActive() || $recipient->isStaff()) {
            throw new RuntimeException('Recipient account is unavailable.');
        }

        $pairKey = Conversation::directPairKey($actor->id, $recipient->id);

        $conversation = DB::transaction(function () use ($actor, $recipient, $pairKey) {
            $existing = Conversation::where('type', Conversation::TYPE_GENERAL)
                ->where('direct_pair_key', $pairKey)
                ->lockForUpdate()
                ->first();

            if (!$existing) {
                try {
                    $existing = Conversation::create([
                        'type'            => Conversation::TYPE_GENERAL,
                        'direct_pair_key' => $pairKey,
                        'created_by'      => $actor->id,
                        'status'          => Conversation::STATUS_ACTIVE,
                    ]);
                } catch (UniqueConstraintViolationException $e) {
                    $existing = Conversation::where('type', Conversation::TYPE_GENERAL)
                        ->where('direct_pair_key', $pairKey)
                        ->firstOrFail();
                }
            }

            foreach ([$actor->id, $recipient->id] as $uid) {
                ConversationParticipant::firstOrCreate(
                    ['conversation_id' => $existing->id, 'user_id' => $uid],
                    ['role' => 'member', 'joined_at' => now()]
                );
            }

            return $existing;
        });

        $loaded = $conversation->fresh(['participantRecords.user', 'lastMessage.sender', 'lastMessage.attachments']);

        if ($conversation->wasRecentlyCreated) {
            $this->safeBroadcast(new ConnectConversationUpdated(
                $loaded->id,
                [$actor->id, $recipient->id],
                ['id' => $loaded->id, 'created' => true]
            ));
        }

        return $loaded;
    }

    /**
     * Ensure a deal-specific conversation exists and has all authorized deal parties attached.
     */
    public function ensureDealConversation(Deal $deal): Conversation
    {
        return DB::transaction(function () use ($deal) {
            $conversation = Conversation::where('type', Conversation::TYPE_DEAL)
                ->where('deal_id', $deal->id)
                ->lockForUpdate()
                ->first();

            if (!$conversation) {
                try {
                    $conversation = Conversation::create([
                        'type'       => Conversation::TYPE_DEAL,
                        'deal_id'    => $deal->id,
                        'created_by' => $deal->initiator_id,
                        'status'     => Conversation::STATUS_ACTIVE,
                    ]);
                } catch (UniqueConstraintViolationException $e) {
                    $conversation = Conversation::where('type', Conversation::TYPE_DEAL)
                        ->where('deal_id', $deal->id)
                        ->firstOrFail();
                }
            }

            $initiatorRole = $deal->initiator_role === 'seller' ? 'seller' : 'buyer';
            $counterpartyRole = $initiatorRole === 'buyer' ? 'seller' : 'buyer';

            if ($deal->initiator_id) {
                ConversationParticipant::firstOrCreate(
                    ['conversation_id' => $conversation->id, 'user_id' => $deal->initiator_id],
                    ['role' => $initiatorRole, 'joined_at' => $deal->created_at ?? now()]
                );
            }

            $counterpartyId = $deal->counterparty_id;
            if (!$counterpartyId && !empty($deal->counterparty_email)) {
                $cp = User::whereRaw('LOWER(email) = ?', [strtolower(trim($deal->counterparty_email))])->first();
                if ($cp) {
                    $counterpartyId = $cp->id;
                    $deal->counterparty_id = $cp->id;
                    $deal->saveQuietly();
                }
            }

            if ($counterpartyId) {
                ConversationParticipant::firstOrCreate(
                    ['conversation_id' => $conversation->id, 'user_id' => $counterpartyId],
                    ['role' => $counterpartyRole, 'joined_at' => $deal->created_at ?? now()]
                );
            }

            // One-time backfill of any legacy workspace messages stored in deals.workspace JSON
            $this->backfillLegacyDealMessages($deal, $conversation);

            return $conversation;
        });
    }

    /**
     * Sync legacy messages from deals.workspace['messages'] into messages table idempotently.
     */
    protected function backfillLegacyDealMessages(Deal $deal, Conversation $conversation): void
    {
        $legacyMessages = $deal->workspace['messages'] ?? [];
        if (!is_array($legacyMessages) || empty($legacyMessages)) {
            return;
        }

        $existingLegacyIndices = Message::where('conversation_id', $conversation->id)
            ->whereNotNull('metadata')
            ->get(['metadata'])
            ->pluck('metadata')
            ->filter(fn ($m) => is_array($m) && isset($m['legacy_index']))
            ->pluck('legacy_index')
            ->all();

        $latestMessage = $conversation->lastMessage;

        foreach ($legacyMessages as $idx => $entry) {
            if (in_array($idx, $existingLegacyIndices, true)) {
                continue;
            }
            if (!is_array($entry) || empty($entry['text'])) {
                continue;
            }

            $senderEmail = strtolower(trim((string) ($entry['sender'] ?? '')));
            $senderId = $entry['sender_id'] ?? null;

            if (!$senderId && $senderEmail !== '') {
                $senderUser = User::whereRaw('LOWER(email) = ?', [$senderEmail])->first();
                $senderId = $senderUser?->id;
            }

            if (!$senderId) {
                $senderId = $deal->initiator_id;
            }

            $timestamp = $entry['created_at'] ?? $entry['at'] ?? now()->toIso8601String();
            try {
                $parsedTime = \Carbon\Carbon::parse($timestamp);
            } catch (\Throwable) {
                $parsedTime = now();
            }

            $msg = new Message([
                'conversation_id' => $conversation->id,
                'sender_id'       => $senderId,
                'type'            => Message::TYPE_TEXT,
                'body'            => (string) $entry['text'],
                'metadata'        => ['legacy_index' => $idx, 'synced_from_deal_workspace' => true],
            ]);
            $msg->created_at = $parsedTime;
            $msg->updated_at = $parsedTime;
            $msg->save();

            if (!$latestMessage || $msg->id > $latestMessage->id) {
                $latestMessage = $msg;
            }
        }

        if ($latestMessage && $conversation->last_message_id !== $latestMessage->id) {
            $conversation->update([
                'last_message_id' => $latestMessage->id,
                'last_message_at' => $latestMessage->created_at,
            ]);
        }
    }

    /**
     * Ensure all deals belonging to a user have their Connect conversations synced.
     */
    public function syncUserDealConversations(User $user): void
    {
        $deals = Deal::where(function ($q) use ($user) {
            $q->where('initiator_id', $user->id)
                ->orWhere('counterparty_id', $user->id)
                ->orWhereRaw('LOWER(counterparty_email) = ?', [strtolower(trim((string) $user->email))]);
        })
            ->whereDoesntHave('conversation', function ($q) use ($user) {
                $q->whereHas('participantRecords', fn ($p) => $p->where('user_id', $user->id));
            })
            ->get();

        foreach ($deals as $deal) {
            $this->ensureDealConversation($deal);
        }
    }

    /**
     * List conversations for an authenticated user with unread counts and previews.
     */
    public function getUserConversations(User $user, ?string $type = null, ?string $search = null): array
    {
        $this->syncUserDealConversations($user);

        $query = Conversation::with([
            'deal:id,deal_id,title,status,amount,initiator_id,counterparty_id,initiator_role,counterparty_email',
            'participantRecords.user',
            'lastMessage.sender:id,name,username,profile_photo,verification_status',
            'lastMessage.attachments',
        ])
            ->whereHas('participantRecords', fn ($q) => $q->where('user_id', $user->id));

        if ($type && in_array($type, [Conversation::TYPE_GENERAL, Conversation::TYPE_DEAL], true)) {
            $query->where('type', $type);
        }

        $conversations = $query
            ->orderByRaw('COALESCE(last_message_at, created_at) DESC')
            ->get();

        $formatted = $conversations
            ->filter(fn (Conversation $c) => $user->can('view', $c))
            ->map(fn (Conversation $c) => $this->formatConversationForUser($c, $user))
            ->values();

        if ($search !== null && trim($search) !== '') {
            $needle = strtolower(trim($search));
            $formatted = $formatted->filter(function (array $item) use ($needle) {
                $other = $item['other_participant'] ?? null;
                $deal = $item['deal'] ?? null;
                $lastMsg = $item['last_message'] ?? null;

                $haystacks = array_filter([
                    $other['name'] ?? null,
                    $other['username'] ?? null,
                    $other['user_id_string'] ?? null,
                    ($other['show_email_publicly'] ?? false) ? ($other['email'] ?? null) : null,
                    $deal['title'] ?? null,
                    $deal['deal_id'] ?? null,
                    $lastMsg['body'] ?? null,
                ]);

                foreach ($haystacks as $hay) {
                    if (str_contains(strtolower((string) $hay), $needle)) {
                        return true;
                    }
                }
                return false;
            })->values();
        }

        $totalUnread = $formatted->sum(fn ($c) => (int) ($c['unread_count'] ?? 0));

        return [
            'conversations' => $formatted->all(),
            'total_unread'  => $totalUnread,
        ];
    }

    /**
     * Get paginated or incremental messages for a conversation.
     */
    public function getConversationMessages(
        Conversation $conversation,
        User $viewer,
        ?int $beforeId = null,
        ?int $afterId = null,
        int $limit = 40
    ): array {
        $limit = max(1, min($limit, 100));

        $query = Message::with(['sender:id,name,username,profile_photo,verification_status,role', 'attachments'])
            ->where('conversation_id', $conversation->id);

        if ($afterId !== null && $afterId > 0) {
            $messages = $query->where('id', '>', $afterId)
                ->orderBy('id', 'asc')
                ->limit($limit)
                ->get();

            return [
                'messages' => $messages->map(fn (Message $m) => $this->formatMessage($m, $viewer))->values()->all(),
                'has_more' => false,
            ];
        }

        if ($beforeId !== null && $beforeId > 0) {
            $query->where('id', '<', $beforeId);
        }

        $fetched = $query->orderBy('id', 'desc')->limit($limit + 1)->get();
        $hasMore = $fetched->count() > $limit;
        $slice = $fetched->take($limit)->reverse()->values();

        return [
            'messages' => $slice->map(fn (Message $m) => $this->formatMessage($m, $viewer))->values()->all(),
            'has_more' => $hasMore,
        ];
    }

    /**
     * Persist and broadcast a new message (with optional validated private attachments).
     *
     * @param  array<int, UploadedFile>  $files
     */
    public function sendMessage(
        Conversation $conversation,
        User $sender,
        ?string $rawBody,
        array $files = [],
        ?string $clientTempId = null
    ): Message {
        if ($conversation->isLocked()) {
            throw new RuntimeException('This conversation has been locked by platform administration.');
        }

        $body = $this->sanitizeMessageBody($rawBody);
        $maxLength = (int) config('connect.messages.max_length', 5000);

        if (mb_strlen($body) > $maxLength) {
            throw new RuntimeException("Message cannot exceed {$maxLength} characters.");
        }

        if ($body === '' && empty($files)) {
            throw new RuntimeException('Message text or at least one attachment is required.');
        }

        $this->validateAttachments($files);

        // Idempotency: prevent duplicate sends with matching client_temp_id
        if (!empty($clientTempId)) {
            $duplicate = Message::with(['sender:id,name,username,profile_photo,verification_status,role', 'attachments'])
                ->where('conversation_id', $conversation->id)
                ->where('sender_id', $sender->id)
                ->where('client_temp_id', $clientTempId)
                ->first();

            if ($duplicate) {
                return $duplicate;
            }
        }

        $storedPaths = [];

        try {
            $message = DB::transaction(function () use ($conversation, $sender, $body, $files, $clientTempId, &$storedPaths) {
                $conv = Conversation::lockForUpdate()->findOrFail($conversation->id);
                if ($conv->isLocked()) {
                    throw new RuntimeException('This conversation has been locked by platform administration.');
                }

                $msg = Message::create([
                    'conversation_id' => $conv->id,
                    'sender_id'       => $sender->id,
                    'client_temp_id'  => $clientTempId ?: null,
                    'type'            => empty($files) ? Message::TYPE_TEXT : Message::TYPE_ATTACHMENT,
                    'body'            => $body !== '' ? $body : null,
                ]);

                $disk = (string) config('connect.attachments.disk', 'private');

                foreach ($files as $file) {
                    $ext = strtolower($file->getClientOriginalExtension() ?: $file->guessExtension() ?: 'bin');
                    $storedName = (string) Str::uuid() . '.' . $ext;
                    $directory = "connect_attachments/{$conv->id}";
                    $path = $file->storeAs($directory, $storedName, $disk);
                    $storedPaths[] = [$disk, $path];

                    $mime = (string) ($file->getMimeType() ?: 'application/octet-stream');
                    $isImage = in_array($mime, ['image/jpeg', 'image/png', 'image/webp', 'image/gif'], true);

                    MessageAttachment::create([
                        'message_id'      => $msg->id,
                        'conversation_id' => $conv->id,
                        'uploader_id'     => $sender->id,
                        'original_name'   => Str::limit($this->sanitizeFilename($file->getClientOriginalName()), 240, ''),
                        'stored_name'     => $storedName,
                        'storage_disk'    => $disk,
                        'storage_path'    => $path,
                        'mime_type'       => $mime,
                        'file_size'       => (int) $file->getSize(),
                        'extension'       => $ext,
                        'is_image'        => $isImage,
                    ]);
                }

                $conv->update([
                    'last_message_id' => $msg->id,
                    'last_message_at' => $msg->created_at,
                ]);

                // Increment unread counts for all OTHER participants
                ConversationParticipant::where('conversation_id', $conv->id)
                    ->where('user_id', '!=', $sender->id)
                    ->increment('unread_count');

                // Mirror text into Deal workspace JSON if this is a deal conversation
                if ($conv->isDeal() && $conv->deal && $body !== '') {
                    $deal = $conv->deal;
                    $workspace = $deal->workspace ?? ['messages' => [], 'submissions' => [], 'extensions' => []];
                    $workspace['messages'][] = [
                        'sender_id'   => $sender->id,
                        'sender'      => $sender->email,
                        'sender_name' => $sender->name,
                        'text'        => $body,
                        'created_at'  => $msg->created_at->toIso8601String(),
                        'at'          => $msg->created_at->toIso8601String(),
                    ];
                    $deal->workspace = $workspace;
                    $deal->saveQuietly();
                }

                // Integrate with existing Notification system
                $otherParticipantIds = ConversationParticipant::where('conversation_id', $conv->id)
                    ->where('user_id', '!=', $sender->id)
                    ->pluck('user_id');

                $preview = $body !== ''
                    ? Str::limit($body, 90)
                    : 'Sent ' . count($files) . ' attachment' . (count($files) > 1 ? 's' : '');

                foreach ($otherParticipantIds as $recipientId) {
                    $existingNotif = Notification::where('user_id', $recipientId)
                        ->where('type', 'connect_message')
                        ->where('reference_type', Conversation::class)
                        ->where('reference_id', $conv->id)
                        ->where('is_read', false)
                        ->first();

                    $title = $conv->isDeal() && $conv->deal
                        ? "Connect • Deal #{$conv->deal->deal_id}"
                        : "New Connect message from {$sender->name}";

                    if ($existingNotif) {
                        $existingNotif->update([
                            'title'      => $title,
                            'message'    => "{$sender->name}: {$preview}",
                            'updated_at' => now(),
                        ]);
                    } else {
                        Notification::create([
                            'user_id'        => $recipientId,
                            'type'           => 'connect_message',
                            'title'          => $title,
                            'message'        => "{$sender->name}: {$preview}",
                            'reference_type' => Conversation::class,
                            'reference_id'   => $conv->id,
                        ]);
                    }
                }

                return $msg;
            });
        } catch (\Throwable $e) {
            // Rollback any stored files if transaction failed
            foreach ($storedPaths as [$disk, $path]) {
                try {
                    Storage::disk($disk)->delete($path);
                } catch (\Throwable) {
                }
            }
            throw $e;
        }

        $this->touchPresence($sender);

        $message->load(['sender:id,name,username,profile_photo,verification_status,role', 'attachments']);
        $conversation->load(['participantRecords.user', 'deal']);

        $participantIds = $conversation->participantRecords->pluck('user_id')->all();

        $this->safeBroadcast(new ConnectMessageSent(
            $conversation->id,
            $participantIds,
            $this->formatMessage($message),
            [
                'id'              => $conversation->id,
                'last_message_id' => $message->id,
                'last_message_at' => $message->created_at?->toIso8601String(),
                'last_message'    => $this->formatMessage($message),
            ]
        ));

        return $message;
    }

    /**
     * Mirror a message sent via legacy DealController::sendMessage into Connect so both stay unified.
     */
    public function mirrorDealWorkspaceMessage(Deal $deal, User $sender, string $text): ?Message
    {
        $conversation = $this->ensureDealConversation($deal);
        if ($conversation->isLocked()) {
            return null;
        }

        $body = $this->sanitizeMessageBody($text);
        if ($body === '') {
            return null;
        }

        $message = DB::transaction(function () use ($conversation, $sender, $body) {
            $msg = Message::create([
                'conversation_id' => $conversation->id,
                'sender_id'       => $sender->id,
                'type'            => Message::TYPE_TEXT,
                'body'            => $body,
                'metadata'        => ['origin' => 'deal_workspace'],
            ]);

            $conversation->update([
                'last_message_id' => $msg->id,
                'last_message_at' => $msg->created_at,
            ]);

            ConversationParticipant::where('conversation_id', $conversation->id)
                ->where('user_id', '!=', $sender->id)
                ->increment('unread_count');

            return $msg;
        });

        $message->load(['sender:id,name,username,profile_photo,verification_status,role', 'attachments']);
        $participantIds = $conversation->participantRecords()->pluck('user_id')->all();

        $this->safeBroadcast(new ConnectMessageSent(
            $conversation->id,
            $participantIds,
            $this->formatMessage($message),
            [
                'id'              => $conversation->id,
                'last_message_id' => $message->id,
                'last_message_at' => $message->created_at?->toIso8601String(),
                'last_message'    => $this->formatMessage($message),
            ]
        ));

        return $message;
    }

    /**
     * Confirm server-side delivery when recipient actually receives messages.
     *
     * @param  array<int, int>  $messageIds
     */
    public function markDelivered(Conversation $conversation, User $recipient, array $messageIds = []): array
    {
        $now = now();
        $query = Message::where('conversation_id', $conversation->id)
            ->where('sender_id', '!=', $recipient->id)
            ->whereNull('delivered_at');

        if (!empty($messageIds)) {
            $query->whereIn('id', array_map('intval', $messageIds));
        }

        $ids = $query->pluck('id')->all();
        if (empty($ids)) {
            return ['message_ids' => [], 'delivered_at' => null];
        }

        Message::whereIn('id', $ids)->update(['delivered_at' => $now]);

        $participantIds = $conversation->participantRecords()->pluck('user_id')->all();
        $this->safeBroadcast(new ConnectMessageDelivered(
            $conversation->id,
            $participantIds,
            $recipient->id,
            $ids,
            $now->toIso8601String()
        ));

        return [
            'message_ids'  => $ids,
            'delivered_at' => $now->toIso8601String(),
        ];
    }

    /**
     * Mark messages in a conversation as read by the participant and clear unread counts.
     */
    public function markAsRead(Conversation $conversation, User $reader, ?int $upToMessageId = null): array
    {
        $now = now();

        $latestId = Message::where('conversation_id', $conversation->id)->max('id');
        if (!$latestId) {
            ConversationParticipant::where('conversation_id', $conversation->id)
                ->where('user_id', $reader->id)
                ->update(['unread_count' => 0, 'last_read_at' => $now]);

            return ['last_read_message_id' => 0, 'unread_count' => 0, 'read_at' => $now->toIso8601String()];
        }

        $targetId = $upToMessageId ? min((int) $upToMessageId, (int) $latestId) : (int) $latestId;

        $remainingUnread = DB::transaction(function () use ($conversation, $reader, $targetId, $now) {
            Message::where('conversation_id', $conversation->id)
                ->where('sender_id', '!=', $reader->id)
                ->where('id', '<=', $targetId)
                ->whereNull('read_at')
                ->update([
                    'read_at'      => $now,
                    'delivered_at' => DB::raw('COALESCE(delivered_at, CURRENT_TIMESTAMP)'),
                ]);

            $remaining = Message::where('conversation_id', $conversation->id)
                ->where('sender_id', '!=', $reader->id)
                ->where('id', '>', $targetId)
                ->whereNull('read_at')
                ->count();

            $participant = ConversationParticipant::where('conversation_id', $conversation->id)
                ->where('user_id', $reader->id)
                ->lockForUpdate()
                ->first();

            if ($participant) {
                $newLastReadId = max((int) ($participant->last_read_message_id ?? 0), $targetId);
                $participant->update([
                    'last_read_message_id' => $newLastReadId,
                    'last_read_at'         => $now,
                    'unread_count'         => $remaining,
                ]);
            }

            if ($remaining === 0) {
                Notification::where('user_id', $reader->id)
                    ->where('type', 'connect_message')
                    ->where('reference_type', Conversation::class)
                    ->where('reference_id', $conversation->id)
                    ->where('is_read', false)
                    ->update(['is_read' => true, 'read_at' => $now]);
            }

            return $remaining;
        });

        $participantIds = $conversation->participantRecords()->pluck('user_id')->all();
        $this->safeBroadcast(new ConnectMessagesRead(
            $conversation->id,
            $participantIds,
            $reader->id,
            $targetId,
            $now->toIso8601String()
        ));

        return [
            'last_read_message_id' => $targetId,
            'unread_count'         => $remainingUnread,
            'read_at'              => $now->toIso8601String(),
        ];
    }

    /**
     * Update user's last_seen_at timestamp with write throttling.
     */
    public function touchPresence(User $user): void
    {
        if (!$user->last_seen_at || $user->last_seen_at->lt(now()->subSeconds(20))) {
            $user->forceFill(['last_seen_at' => now()])->saveQuietly();
        }
    }

    /**
     * Format a conversation for a specific participant viewer.
     */
    public function formatConversationForUser(Conversation $conversation, User $viewer): array
    {
        $myParticipant = $conversation->participantRecords->firstWhere('user_id', $viewer->id);
        $otherParticipant = $conversation->participantRecords->firstWhere('user_id', '!=', $viewer->id);
        $otherUser = $otherParticipant?->user;

        // If deal counterparty hasn't registered yet, provide safe deal counterparty stub
        $otherPayload = $otherUser
            ? $this->formatPublicRecipient($otherUser)
            : ($conversation->isDeal() && $conversation->deal ? [
                'id'                    => null,
                'name'                  => 'Pending Participant',
                'username'              => null,
                'headline'              => 'Invited Deal Counterparty',
                'profile_photo'         => null,
                'verification_status'   => 'NOT_VERIFIED',
                'is_verified'           => false,
                'show_email_publicly'   => false,
                'email'                 => null,
                'show_online_status'    => false,
                'is_online'             => false,
                'last_seen_at'          => null,
                'public_profile_url'    => null,
            ] : null);

        $dealPayload = null;
        if ($conversation->isDeal() && $conversation->deal) {
            $d = $conversation->deal;
            $dealPayload = [
                'id'             => $d->id,
                'deal_id'        => $d->deal_id,
                'title'          => $d->title,
                'status'         => $d->status,
                'amount'         => (string) $d->amount,
                'initiator_role' => $d->initiator_role,
                'url'            => "/dashboard/deals?deal={$d->id}",
            ];
        }

        return [
            'id'                        => $conversation->id,
            'uuid'                      => $conversation->uuid,
            'type'                      => $conversation->type,
            'status'                    => $conversation->status,
            'locked_reason'             => $conversation->locked_reason,
            'last_message_at'           => $conversation->last_message_at?->toIso8601String(),
            'created_at'                => $conversation->created_at?->toIso8601String(),
            'unread_count'              => (int) ($myParticipant?->unread_count ?? 0),
            'my_last_read_message_id'   => $myParticipant?->last_read_message_id,
            'other_last_read_message_id'=> $otherParticipant?->last_read_message_id,
            'other_last_read_at'        => $otherParticipant?->last_read_at?->toIso8601String(),
            'other_participant'         => $otherPayload,
            'deal'                      => $dealPayload,
            'last_message'              => $conversation->lastMessage
                ? $this->formatMessage($conversation->lastMessage, $viewer)
                : null,
        ];
    }

    /**
     * Format public-safe user information respecting privacy rules.
     */
    public function formatPublicRecipient(User $user): array
    {
        $location = $user->location;
        if (!$location) {
            $location = collect([$user->district, $user->division])->filter()->implode(', ');
        }

        $completedDealsCount = Deal::where(function ($q) use ($user) {
            $q->where('initiator_id', $user->id)
                ->orWhere('counterparty_id', $user->id);
        })->where('status', 'completed')->count();

        $identifier = $user->username ?: ($user->user_id_string ?: $user->id);

        return [
            'id'                    => $user->id,
            'user_id_string'        => $user->user_id_string,
            'name'                  => $user->name,
            'username'              => $user->username,
            'headline'              => $user->headline,
            'bio'                   => $user->bio,
            'location'              => $location ?: null,
            'profile_photo'         => $this->normalizePhotoUrl($user->profile_photo),
            'verification_status'   => $user->verification_status ?? 'NOT_VERIFIED',
            'is_verified'           => $user->isVerified(),
            'completed_deals_count' => $completedDealsCount,
            'public_profile_url'    => "/user/{$identifier}",
            'show_email_publicly'   => (bool) $user->show_email_publicly,
            'email'                 => $user->show_email_publicly ? $user->email : null,
            'show_online_status'    => (bool) $user->show_online_status,
            'is_online'             => $user->isOnline(),
            'last_seen_at'          => ($user->show_online_status && $user->last_seen_at)
                ? $user->last_seen_at->toIso8601String()
                : null,
        ];
    }

    /**
     * Format a message payload for JSON API and WebSocket broadcasts.
     */
    public function formatMessage(Message $message, ?User $viewer = null): array
    {
        $sender = $message->sender;
        $isAdminNotice = $message->type === Message::TYPE_ADMIN_NOTICE;

        return [
            'id'              => $message->id,
            'conversation_id' => $message->conversation_id,
            'sender_id'       => $message->sender_id,
            'client_temp_id'  => $message->client_temp_id,
            'type'            => $message->type,
            'body'            => $message->body,
            'delivered_at'    => $message->delivered_at?->toIso8601String(),
            'read_at'         => $message->read_at?->toIso8601String(),
            'metadata'        => $message->metadata,
            'created_at'      => $message->created_at?->toIso8601String(),
            'is_mine'         => $viewer ? ($message->sender_id === $viewer->id && !$isAdminNotice) : null,
            'sender'          => $sender ? [
                'id'                  => $sender->id,
                'name'                => $sender->name,
                'username'            => $sender->username,
                'profile_photo'       => $this->normalizePhotoUrl($sender->profile_photo),
                'verification_status' => $sender->verification_status ?? 'NOT_VERIFIED',
                'is_verified'         => $sender->isVerified(),
                'role'                => $isAdminNotice ? $sender->role : null,
            ] : null,
            'attachments'     => $message->attachments->map(fn (MessageAttachment $a) => [
                'id'            => $a->id,
                'original_name' => $a->original_name,
                'mime_type'     => $a->mime_type,
                'file_size'     => $a->file_size,
                'extension'     => $a->extension,
                'is_image'      => (bool) $a->is_image,
                'download_url'  => "/api/connect/attachments/{$a->id}",
                'preview_url'   => $a->is_image ? "/api/connect/attachments/{$a->id}?inline=1" : null,
            ])->values()->all(),
        ];
    }

    /**
     * Validate uploaded attachments against strict type, extension, and size policies.
     *
     * @param  array<int, UploadedFile>  $files
     */
    protected function validateAttachments(array $files): void
    {
        if (empty($files)) {
            return;
        }

        $maxFiles = (int) config('connect.attachments.max_files_per_msg', 5);
        if (count($files) > $maxFiles) {
            throw new RuntimeException("You can attach at most {$maxFiles} files per message.");
        }

        $maxBytes = (int) config('connect.attachments.max_size_kb', 10240) * 1024;
        $allowedExt = config('connect.attachments.allowed_extensions', []);
        $allowedMimes = config('connect.attachments.allowed_mimes', []);
        $blockedExt = config('connect.attachments.blocked_extensions', []);

        foreach ($files as $file) {
            if (!$file instanceof UploadedFile || !$file->isValid()) {
                throw new RuntimeException('One or more uploaded files failed to upload properly.');
            }

            if ($file->getSize() > $maxBytes) {
                $maxMb = round($maxBytes / 1024 / 1024, 1);
                throw new RuntimeException("File '{$file->getClientOriginalName()}' exceeds the {$maxMb} MB limit.");
            }

            $ext = strtolower($file->getClientOriginalExtension());
            if ($ext === '' || in_array($ext, $blockedExt, true) || !in_array($ext, $allowedExt, true)) {
                throw new RuntimeException("File type '.{$ext}' is not permitted.");
            }

            $mime = strtolower((string) $file->getMimeType());
            if ($mime === '' || !in_array($mime, $allowedMimes, true)) {
                throw new RuntimeException("File MIME type '{$mime}' is not permitted.");
            }
        }
    }

    protected function sanitizeMessageBody(?string $body): string
    {
        if ($body === null) {
            return '';
        }
        // Remove null bytes and dangerous ASCII control characters while preserving tabs/newlines/UTF-8
        $clean = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $body);
        return trim((string) $clean);
    }

    protected function sanitizeFilename(string $name): string
    {
        $base = basename(str_replace(['\\', '/'], '_', $name));
        $clean = preg_replace('/[^\w.\- ()]/u', '_', $base);
        return $clean ?: 'attachment';
    }

    public function normalizePhotoUrl(?string $path): ?string
    {
        if (empty($path)) {
            return null;
        }
        if (str_starts_with($path, 'http://') || str_starts_with($path, 'https://') || str_starts_with($path, '/')) {
            return $path;
        }
        return '/' . ltrim($path, '/');
    }

    public function safeBroadcast(object $event): void
    {
        try {
            broadcast($event)->toOthers();
        } catch (\Throwable $e) {
            Log::warning('Connect broadcast failed (non-fatal): ' . $e->getMessage());
        }
    }

    /**
     * Stream a private message attachment safely with nosniff headers.
     */
    public function streamAuthorizedAttachment(MessageAttachment $attachment, bool $inlineRequested = false): \Symfony\Component\HttpFoundation\Response
    {
        $disk = Storage::disk($attachment->storage_disk ?: 'private');
        if (!$disk->exists($attachment->storage_path)) {
            return response()->json([
                'success' => false,
                'message' => 'Attachment file not found.',
            ], 404);
        }

        $inline = $inlineRequested && $attachment->is_image;
        $disposition = $inline ? 'inline' : 'attachment';
        $safeName = str_replace(['"', "\r", "\n"], '', $attachment->original_name);

        return $disk->response($attachment->storage_path, $safeName, [
            'Content-Type'           => $attachment->mime_type,
            'Content-Disposition'    => "{$disposition}; filename=\"{$safeName}\"",
            'Cache-Control'          => 'private, no-cache, no-store, must-revalidate',
            'Pragma'                 => 'no-cache',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
