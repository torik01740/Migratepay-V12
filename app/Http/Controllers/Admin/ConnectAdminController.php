<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Conversation;
use App\Models\MessageAttachment;
use App\Models\User;
use App\Policies\ConversationPolicy;
use App\Services\ConnectAdminService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use Symfony\Component\HttpFoundation\Response;

class ConnectAdminController extends Controller
{
    public function __construct(
        protected ConnectAdminService $adminService
    ) {}

    /**
     * List conversations permitted for administrative oversight.
     */
    public function index(Request $request): JsonResponse
    {
        $admin = Auth::user();
        if (!$admin->isAdmin() && !$admin->hasRole('co-admin', 'co_admin', 'support', 'support-team')) {
            $this->adminService->recordAudit($admin, 'admin.connect.access_denied', $request);
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized. Your role does not permit communication oversight.',
            ], 403);
        }

        $conversations = $this->adminService->listConversations($admin, $request);

        return response()->json([
            'success'       => true,
            'conversations' => $conversations,
        ]);
    }

    /**
     * View all conversations for a specific user from the admin user directory/profile.
     */
    public function userConversations(Request $request, User $user): JsonResponse
    {
        $admin = Auth::user();

        if (!app(ConversationPolicy::class)->adminInspectUser($admin, $user)) {
            $this->adminService->recordAudit($admin, 'admin.connect.access_denied', $request, $user);
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized. You do not have permission to inspect this user\'s communications.',
            ], 403);
        }

        $conversations = $this->adminService->getUserConversations(
            $admin,
            $user,
            $request,
            $request->query('type'),
            $request->query('search')
        );

        return response()->json([
            'success'       => true,
            'target_user'   => [
                'id'                  => $user->id,
                'name'                => $user->name,
                'email'               => $user->email,
                'username'            => $user->username,
                'user_id_string'      => $user->user_id_string,
                'verification_status' => $user->verification_status,
                'status'              => $user->status,
            ],
            'conversations' => $conversations,
        ]);
    }

    /**
     * View a specific conversation history with mandatory backend policy + audit log.
     */
    public function show(Request $request, Conversation $conversation): JsonResponse
    {
        $admin = Auth::user();
        $conversation->loadMissing(['deal', 'participants']);

        if (!$admin->can('adminView', $conversation)) {
            $this->adminService->recordAudit($admin, 'admin.connect.access_denied', $request, null, $conversation);
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized. You are not permitted to inspect this conversation.',
            ], 403);
        }

        $beforeId = $request->filled('before_id') ? (int) $request->query('before_id') : null;
        $detail = $this->adminService->inspectConversation($admin, $conversation, $request, $beforeId);

        return response()->json(array_merge([
            'success'       => true,
            'can_intervene' => $admin->can('adminIntervene', $conversation),
        ], $detail));
    }

    /**
     * Lock a conversation to prevent further messages during investigation.
     */
    public function lock(Request $request, Conversation $conversation): JsonResponse
    {
        $admin = Auth::user();
        $conversation->loadMissing(['deal', 'participants']);

        if (!$admin->can('adminIntervene', $conversation)) {
            $this->adminService->recordAudit($admin, 'admin.connect.intervention_denied', $request, null, $conversation);
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized. You do not have intervention privileges.',
            ], 403);
        }

        $validated = $request->validate([
            'reason' => 'required|string|min:5|max:1000',
        ]);

        try {
            $updated = $this->adminService->setLockState($admin, $conversation, true, $validated['reason'], $request);
            return response()->json([
                'success'      => true,
                'message'      => 'Conversation locked.',
                'conversation' => $this->adminService->formatConversationForAdmin($updated),
            ]);
        } catch (RuntimeException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    /**
     * Unlock a previously locked conversation.
     */
    public function unlock(Request $request, Conversation $conversation): JsonResponse
    {
        $admin = Auth::user();
        $conversation->loadMissing(['deal', 'participants']);

        if (!$admin->can('adminIntervene', $conversation)) {
            $this->adminService->recordAudit($admin, 'admin.connect.intervention_denied', $request, null, $conversation);
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized. You do not have intervention privileges.',
            ], 403);
        }

        $validated = $request->validate([
            'reason' => 'required|string|min:5|max:1000',
        ]);

        try {
            $updated = $this->adminService->setLockState($admin, $conversation, false, $validated['reason'], $request);
            return response()->json([
                'success'      => true,
                'message'      => 'Conversation unlocked.',
                'conversation' => $this->adminService->formatConversationForAdmin($updated),
            ]);
        } catch (RuntimeException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    /**
     * Post an official attributable Administrative Notice (never impersonates users).
     */
    public function postNotice(Request $request, Conversation $conversation): JsonResponse
    {
        $admin = Auth::user();
        $conversation->loadMissing(['deal', 'participants']);

        if (!$admin->can('adminIntervene', $conversation)) {
            $this->adminService->recordAudit($admin, 'admin.connect.intervention_denied', $request, null, $conversation);
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized. You do not have intervention privileges.',
            ], 403);
        }

        $validated = $request->validate([
            'body'   => 'required|string|min:2|max:2000',
            'reason' => 'required|string|min:5|max:1000',
        ]);

        try {
            $message = $this->adminService->postOfficialNotice(
                $admin,
                $conversation,
                $validated['body'],
                $validated['reason'],
                $request
            );

            return response()->json([
                'success' => true,
                'message' => $this->adminService->formatMessageForAdmin($message),
            ], 201);
        } catch (RuntimeException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    /**
     * Stream an attachment for an authorized administrator with audit logging.
     */
    public function streamAttachment(Request $request, MessageAttachment $attachment): Response
    {
        $admin = Auth::user();
        $conversation = $attachment->conversation()->with(['deal', 'participants'])->first();

        if (!$admin || !$conversation || !$admin->can('adminView', $conversation)) {
            if ($admin) {
                $this->adminService->recordAudit(
                    $admin,
                    'admin.connect.attachment_access_denied',
                    $request,
                    null,
                    $conversation,
                    $attachment->message_id,
                    null,
                    ['attachment_id' => $attachment->id]
                );
            }
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized attachment access.',
            ], 403);
        }

        $this->adminService->recordAudit(
            $admin,
            'admin.connect.attachment_viewed',
            $request,
            null,
            $conversation,
            $attachment->message_id,
            $request->query('reason'),
            ['attachment_id' => $attachment->id, 'original_name' => $attachment->original_name]
        );

        return app(\App\Services\ConnectService::class)->streamAuthorizedAttachment($attachment, $request->boolean('inline'));
    }

    /**
     * Query immutable communication audit logs.
     */
    public function auditLogs(Request $request): JsonResponse
    {
        $admin = Auth::user();
        if (!$admin->can('adminViewAuditLogs', Conversation::class)) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized. Audit log access requires Admin or Co-Admin privileges.',
            ], 403);
        }

        $logs = $this->adminService->getAuditLogs($request);

        return response()->json([
            'success' => true,
            'logs'    => $logs,
        ]);
    }
}
