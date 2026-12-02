<?php

namespace App\Http\Controllers;

use App\Events\ConnectTypingUpdated;
use App\Models\Conversation;
use App\Models\Deal;
use App\Models\MessageAttachment;
use App\Services\ConnectService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use Symfony\Component\HttpFoundation\Response;

class ConnectController extends Controller
{
    public function __construct(
        protected ConnectService $connectService
    ) {}

    /**
     * List conversations for the authenticated user.
     */
    public function index(Request $request): JsonResponse
    {
        $user = Auth::user();
        $this->connectService->touchPresence($user);

        $data = $this->connectService->getUserConversations(
            $user,
            $request->query('type'),
            $request->query('search')
        );

        return response()->json([
            'success'       => true,
            'conversations' => $data['conversations'],
            'total_unread'  => $data['total_unread'],
            'config'        => [
                'max_file_kb'        => (int) config('connect.attachments.max_size_kb', 10240),
                'max_files'          => (int) config('connect.attachments.max_files_per_msg', 5),
                'allowed_extensions' => config('connect.attachments.allowed_extensions', []),
                'max_message_length' => (int) config('connect.messages.max_length', 5000),
            ],
        ]);
    }

    /**
     * Discover a registered user by email address without leaking private data.
     */
    public function discover(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => 'required|email|max:255',
        ]);

        try {
            $result = $this->connectService->discoverUserByEmail(Auth::user(), $validated['email']);
            return response()->json([
                'success'                  => true,
                'recipient'                => $result['recipient'],
                'existing_conversation_id' => $result['existing_conversation_id'],
            ]);
        } catch (RuntimeException $e) {
            $status = str_contains(strtolower($e->getMessage()), 'yourself') ? 422 : 404;
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], $status);
        }
    }

    /**
     * Start or reopen a general conversation (by recipient_id) or deal conversation (by deal_id).
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'recipient_id' => 'nullable|integer|exists:users,id',
            'deal_id'      => 'nullable|integer|exists:deals,id',
        ]);

        $user = Auth::user();

        try {
            if (!empty($validated['deal_id'])) {
                $deal = Deal::findOrFail((int) $validated['deal_id']);
                $isParty = $deal->initiator_id === $user->id
                    || $deal->counterparty_id === $user->id
                    || strtolower(trim((string) $deal->counterparty_email)) === strtolower(trim((string) $user->email));

                if (!$isParty) {
                    return response()->json([
                        'success' => false,
                        'message' => 'You are not authorized to access this deal conversation.',
                    ], 403);
                }

                $conversation = $this->connectService->ensureDealConversation($deal);
            } elseif (!empty($validated['recipient_id'])) {
                $conversation = $this->connectService->startOrGetGeneralConversation($user, (int) $validated['recipient_id']);
            } else {
                return response()->json([
                    'success' => false,
                    'message' => 'A recipient_id or deal_id is required.',
                ], 422);
            }

            $conversation->load([
                'deal:id,deal_id,title,status,amount,initiator_id,counterparty_id,initiator_role,counterparty_email',
                'participantRecords.user',
                'lastMessage.sender:id,name,username,profile_photo,verification_status,role',
                'lastMessage.attachments',
            ]);

            return response()->json([
                'success'      => true,
                'conversation' => $this->connectService->formatConversationForUser($conversation, $user),
            ], 201);
        } catch (RuntimeException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Get conversation metadata and paginated/incremental message history.
     */
    public function show(Request $request, Conversation $conversation): JsonResponse
    {
        $user = Auth::user();
        $conversation->loadMissing('deal');

        if (!$user->can('view', $conversation)) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized conversation access.',
            ], 403);
        }

        $this->connectService->touchPresence($user);

        // Confirm delivery for messages from the other participant upon fetching
        $this->connectService->markDelivered($conversation, $user);

        $beforeId = $request->filled('before_id') ? (int) $request->query('before_id') : null;
        $afterId = $request->filled('after_id') ? (int) $request->query('after_id') : null;
        $limit = (int) $request->query('limit', config('connect.messages.per_page', 40));

        $history = $this->connectService->getConversationMessages($conversation, $user, $beforeId, $afterId, $limit);

        $conversation->load([
            'deal:id,deal_id,title,status,amount,initiator_id,counterparty_id,initiator_role,counterparty_email',
            'participantRecords.user',
            'lastMessage.sender:id,name,username,profile_photo,verification_status,role',
            'lastMessage.attachments',
        ]);

        return response()->json([
            'success'      => true,
            'conversation' => $this->connectService->formatConversationForUser($conversation, $user),
            'messages'     => $history['messages'],
            'has_more'     => $history['has_more'],
        ]);
    }

    /**
     * Send a message (and optional attachments) to an authorized conversation.
     */
    public function sendMessage(Request $request, Conversation $conversation): JsonResponse
    {
        $user = Auth::user();
        $conversation->loadMissing('deal');

        if (!$user->can('view', $conversation)) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized conversation access.',
            ], 403);
        }

        if ($conversation->isLocked()) {
            return response()->json([
                'success' => false,
                'message' => 'This conversation has been locked by platform administration.',
            ], 423);
        }

        $request->validate([
            'body'           => 'nullable|string|max:' . config('connect.messages.max_length', 5000),
            'client_temp_id' => 'nullable|string|max:64',
            'attachments'    => 'nullable|array|max:' . config('connect.attachments.max_files_per_msg', 5),
            'attachments.*'  => 'file|max:' . config('connect.attachments.max_size_kb', 10240),
            'attachment'     => 'nullable|file|max:' . config('connect.attachments.max_size_kb', 10240),
        ]);

        $files = [];
        if ($request->hasFile('attachments')) {
            $rawFiles = $request->file('attachments');
            $files = is_array($rawFiles) ? $rawFiles : [$rawFiles];
        } elseif ($request->hasFile('attachment')) {
            $files = [$request->file('attachment')];
        }

        try {
            $message = $this->connectService->sendMessage(
                $conversation,
                $user,
                $request->input('body'),
                $files,
                $request->input('client_temp_id')
            );

            $conversation->load([
                'deal:id,deal_id,title,status,amount,initiator_id,counterparty_id,initiator_role,counterparty_email',
                'participantRecords.user',
                'lastMessage.sender:id,name,username,profile_photo,verification_status,role',
                'lastMessage.attachments',
            ]);

            return response()->json([
                'success'      => true,
                'message'      => $this->connectService->formatMessage($message, $user),
                'conversation' => $this->connectService->formatConversationForUser($conversation, $user),
            ], 201);
        } catch (RuntimeException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Mark messages as read for the authenticated participant.
     */
    public function markRead(Request $request, Conversation $conversation): JsonResponse
    {
        $user = Auth::user();
        $conversation->loadMissing('deal');

        if (!$user->can('view', $conversation)) {
            return response()->json(['success' => false, 'message' => 'Unauthorized.'], 403);
        }

        $validated = $request->validate([
            'message_id' => 'nullable|integer|min:1',
        ]);

        $result = $this->connectService->markAsRead(
            $conversation,
            $user,
            $validated['message_id'] ?? null
        );

        return response()->json(array_merge(['success' => true], $result));
    }

    /**
     * Acknowledge message delivery for the recipient.
     */
    public function markDelivered(Request $request, Conversation $conversation): JsonResponse
    {
        $user = Auth::user();
        $conversation->loadMissing('deal');

        if (!$user->can('view', $conversation)) {
            return response()->json(['success' => false, 'message' => 'Unauthorized.'], 403);
        }

        $validated = $request->validate([
            'message_ids'   => 'nullable|array',
            'message_ids.*' => 'integer|min:1',
        ]);

        $result = $this->connectService->markDelivered(
            $conversation,
            $user,
            $validated['message_ids'] ?? []
        );

        return response()->json(array_merge(['success' => true], $result));
    }

    /**
     * Broadcast typing status to conversation participants.
     */
    public function typing(Request $request, Conversation $conversation): JsonResponse
    {
        $user = Auth::user();
        $conversation->loadMissing('deal');

        if (!$user->can('view', $conversation)) {
            return response()->json(['success' => false, 'message' => 'Unauthorized.'], 403);
        }

        $validated = $request->validate([
            'is_typing' => 'required|boolean',
        ]);

        $this->connectService->safeBroadcast(new ConnectTypingUpdated(
            $conversation->id,
            $user->id,
            $user->name,
            (bool) $validated['is_typing']
        ));

        return response()->json(['success' => true]);
    }

    /**
     * Touch authenticated user's presence heartbeat.
     */
    public function pingPresence(): JsonResponse
    {
        $user = Auth::user();
        $this->connectService->touchPresence($user);

        return response()->json([
            'success'      => true,
            'last_seen_at' => $user->last_seen_at?->toIso8601String(),
        ]);
    }

    /**
     * Stream or download a private Connect message attachment with strict policy authorization.
     */
    public function streamAttachment(Request $request, MessageAttachment $attachment): Response
    {
        $user = Auth::user();
        $conversation = $attachment->conversation()->with('deal')->first();

        if (!$user || !$conversation || !$user->can('view', $conversation)) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized attachment access.',
            ], 403);
        }

        return $this->connectService->streamAuthorizedAttachment($attachment, $request->boolean('inline'));
    }
}
