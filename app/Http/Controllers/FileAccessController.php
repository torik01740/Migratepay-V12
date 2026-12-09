<?php

namespace App\Http\Controllers;

use App\Models\Deal;
use App\Models\Deposit;
use App\Models\DisputeMessage;
use App\Models\SupportTicketMessage;
use App\Models\User;
use App\Services\AuditLogService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\Response;

class FileAccessController extends Controller
{
    /**
     * Stream authorized deposit receipt from private disk.
     */
    public function streamDepositReceipt(Request $request, Deposit $deposit): Response
    {
        $user = $request->user();
        if (!$user || (!$user->isStaff() && $user->id !== $deposit->user_id)) {
            return response()->json(['success' => false, 'message' => 'Unauthorized file access.'], 403);
        }

        if (empty($deposit->screenshot_path)) {
            return response()->json(['success' => false, 'message' => 'Receipt file not found.'], 404);
        }

        // Sanitize path against directory traversal
        $filename = basename($deposit->screenshot_path);
        $path = 'deposits/' . $filename;

        $disk = Storage::disk('private');
        if (!$disk->exists($path)) {
            if (Storage::disk('local')->exists($path)) {
                $disk = Storage::disk('local');
            } else {
                return response()->json(['success' => false, 'message' => 'Physical file not found.'], 404);
            }
        }

        $headers = [
            'Cache-Control' => 'private, no-cache, no-store, must-revalidate',
            'Pragma' => 'no-cache',
            'X-Content-Type-Options' => 'nosniff',
        ];

        if ($request->boolean('download')) {
            return $disk->download($path, $filename, $headers);
        }

        return $disk->response($path, $filename, $headers);
    }

    /**
     * Stream authorized support ticket attachment from private disk.
     */
    public function streamSupportAttachment(Request $request, SupportTicketMessage $message): Response
    {
        $user = $request->user();
        $ticket = $message->ticket;

        if (!$ticket || !$user || (!$user->isStaff() && $user->id !== $ticket->user_id)) {
            return response()->json(['success' => false, 'message' => 'Unauthorized file access.'], 403);
        }

        if ($message->is_internal_note && !$user->isStaff()) {
            return response()->json(['success' => false, 'message' => 'Unauthorized note attachment access.'], 403);
        }

        $idx = $request->query('index');
        $targetPath = null;
        $downloadName = null;

        if ($idx !== null && is_array($message->attachments) && isset($message->attachments[(int) $idx])) {
            $item = $message->attachments[(int) $idx];
            $targetPath = $item['path'] ?? null;
            $downloadName = $item['original_name'] ?? null;
        } elseif (!empty($message->attachment_path)) {
            $targetPath = $message->attachment_path;
            $downloadName = $message->attachment_name;
        } elseif (is_array($message->attachments) && !empty($message->attachments[0]['path'])) {
            $targetPath = $message->attachments[0]['path'];
            $downloadName = $message->attachments[0]['original_name'] ?? null;
        }

        if (empty($targetPath)) {
            return response()->json(['success' => false, 'message' => 'Attachment not found.'], 404);
        }

        $filename = basename($targetPath);
        $path = 'support_attachments/' . $filename;
        $rawSafe = (!str_contains($targetPath, '..') && !str_starts_with($targetPath, '/')) ? $targetPath : null;

        $disk = Storage::disk('private');
        if ($rawSafe && $disk->exists($rawSafe)) {
            $path = $rawSafe;
        } elseif (!$disk->exists($path)) {
            if ($rawSafe && Storage::disk('local')->exists($rawSafe)) {
                $disk = Storage::disk('local');
                $path = $rawSafe;
            } elseif (Storage::disk('local')->exists($path)) {
                $disk = Storage::disk('local');
            } else {
                return response()->json(['success' => false, 'message' => 'Physical file not found.'], 404);
            }
        }

        $outName = $downloadName ? basename($downloadName) : $filename;
        $headers = [
            'Cache-Control' => 'private, no-cache, no-store, must-revalidate',
            'Pragma' => 'no-cache',
            'X-Content-Type-Options' => 'nosniff',
        ];

        if ($request->boolean('download')) {
            return $disk->download($path, $outName, $headers);
        }

        return $disk->response($path, $outName, $headers);
    }

    /**
     * Stream authorized dispute evidence attachment from private disk.
     */
    public function streamDisputeAttachment(Request $request, DisputeMessage $message): Response
    {
        $user = $request->user();
        $deal = $message->deal;

        if (
            !$deal ||
            !$user ||
            (!$user->isStaff() && $user->id !== $deal->initiator_id && $user->id !== $deal->counterparty_id)
        ) {
            return response()->json(['success' => false, 'message' => 'Unauthorized evidence access.'], 403);
        }

        if ($message->is_internal_note && !$user->isStaff()) {
            return response()->json(['success' => false, 'message' => 'Unauthorized internal evidence access.'], 403);
        }

        $index = max(0, (int) $request->query('index', 0));
        $attachments = is_array($message->attachments) ? $message->attachments : [];
        $item = $attachments[$index] ?? null;

        if (!$item || empty($item['path'])) {
            return response()->json(['success' => false, 'message' => 'Evidence file not found.'], 404);
        }

        $rawPath = str_replace('\\', '/', (string) $item['path']);
        if (str_contains($rawPath, '..') || str_starts_with($rawPath, '/')) {
            return response()->json(['success' => false, 'message' => 'Invalid file path.'], 400);
        }

        $disk = Storage::disk($item['disk'] ?? 'private');
        if (!$disk->exists($rawPath)) {
            return response()->json(['success' => false, 'message' => 'Physical evidence file not found.'], 404);
        }

        $outName = basename((string) ($item['original_name'] ?? $rawPath));
        $headers = [
            'Cache-Control' => 'private, no-cache, no-store, must-revalidate',
            'Pragma' => 'no-cache',
            'X-Content-Type-Options' => 'nosniff',
        ];

        if ($request->boolean('download')) {
            return $disk->download($rawPath, $outName, $headers);
        }

        return $disk->response($rawPath, $outName, $headers);
    }

    /**
     * Stream authorized deal deliverables from private disk.
     */
    public function streamDealDeliverable(Request $request, Deal $deal, string $filename): Response
    {
        $user = $request->user();
        if (!$user || (!$user->isStaff() && $user->id !== $deal->initiator_id && $user->id !== $deal->counterparty_id)) {
            return response()->json(['success' => false, 'message' => 'Unauthorized deliverable access.'], 403);
        }

        $safeFilename = basename($filename);
        $path = 'deal_deliverables/' . $deal->id . '/' . $safeFilename;

        $disk = Storage::disk('private');
        if (!$disk->exists($path)) {
            // Also check under deals/{deal_id}/deliverables
            $altPath = "deals/{$deal->id}/deliverables/{$safeFilename}";
            if ($disk->exists($altPath)) {
                $path = $altPath;
            } else {
                return response()->json(['success' => false, 'message' => 'Deliverable file not found.'], 404);
            }
        }

        $headers = [
            'Cache-Control' => 'private, no-cache, no-store, must-revalidate',
            'Pragma' => 'no-cache',
            'X-Content-Type-Options' => 'nosniff',
        ];

        if ($request->boolean('download')) {
            return $disk->download($path, $safeFilename, $headers);
        }

        return $disk->response($path, $safeFilename, $headers);
    }

    /**
     * Stream authorized KYC identity verification document from private disk.
     * Enforces strict least-privilege: Document owner, root Admin, or Co-Admin only.
     * Editorial and Support roles are explicitly forbidden (HTTP 403).
     */
    public function streamKycDocument(Request $request, User $user): Response
    {
        $authUser = $request->user();
        if (!$authUser) {
            return response()->json(['success' => false, 'message' => 'Unauthenticated.'], 401);
        }

        $isOwner = ($authUser->id === $user->id);
        $isComplianceStaff = ($authUser->isAdmin() || $authUser->hasRole('co-admin', 'co_admin'));

        if (!$isOwner && !$isComplianceStaff) {
            AuditLogService::log(
                'kyc.unauthorized_access_attempt',
                "User {$authUser->id} ({$authUser->role}) denied access to KYC document of user {$user->id}",
                ['actor_id' => $authUser->id, 'role' => $authUser->role, 'target_user_id' => $user->id],
                'warning'
            );
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized KYC document access. Only the document owner or compliance administrators are permitted.',
            ], 403);
        }

        if ($isComplianceStaff && !$isOwner) {
            AuditLogService::log(
                'kyc.document_viewed',
                "Staff {$authUser->email} ({$authUser->role}) viewed KYC document for user {$user->id}",
                ['staff_id' => $authUser->id, 'target_user_id' => $user->id]
            );
        }

        if (empty($user->kyc_document_path)) {
            return response()->json(['success' => false, 'message' => 'KYC document not found.'], 404);
        }

        // Sanitize path against directory traversal
        $filename = basename($user->kyc_document_path);
        $path = "kyc/{$user->id}/" . $filename;
        $rawPath = (str_contains($user->kyc_document_path, '..') || str_starts_with($user->kyc_document_path, '/'))
            ? null
            : $user->kyc_document_path;

        try {
            $disk = Storage::disk('private');
            if ($disk->exists($path)) {
                $chosenDisk = $disk;
                $chosenPath = $path;
            } elseif ($rawPath && $disk->exists($rawPath)) {
                $chosenDisk = $disk;
                $chosenPath = $rawPath;
            } elseif (Storage::disk('local')->exists($path)) {
                $chosenDisk = Storage::disk('local');
                $chosenPath = $path;
            } elseif ($rawPath && Storage::disk('local')->exists($rawPath)) {
                $chosenDisk = Storage::disk('local');
                $chosenPath = $rawPath;
            } else {
                return response()->json(['success' => false, 'message' => 'Physical document file not found.'], 404);
            }
        } catch (\Throwable $e) {
            return response()->json(['success' => false, 'message' => 'Physical document file not found.'], 404);
        }

        return $chosenDisk->response($chosenPath, $filename, [
            'Cache-Control' => 'private, no-cache, no-store, must-revalidate',
            'Pragma' => 'no-cache',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /**
     * Unified streaming endpoint by type and identifier.
     */
    public function streamById(Request $request, string $type, int $id): Response
    {
        if ($type === 'deposit') {
            $deposit = Deposit::findOrFail($id);
            return $this->streamDepositReceipt($request, $deposit);
        }

        if ($type === 'support_attachment') {
            $message = SupportTicketMessage::findOrFail($id);
            return $this->streamSupportAttachment($request, $message);
        }

        if ($type === 'dispute_attachment') {
            $message = DisputeMessage::findOrFail($id);
            return $this->streamDisputeAttachment($request, $message);
        }

        if ($type === 'kyc') {
            $targetUser = User::findOrFail($id);
            return $this->streamKycDocument($request, $targetUser);
        }

        return response()->json(['success' => false, 'message' => 'Invalid file stream request.'], 400);
    }
}
