<?php

namespace App\Http\Controllers;

use App\Models\Notification;
use App\Models\User;
use App\Services\AuditLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class UserController extends Controller
{
    /**
     * Get user reviews (Public / Customer Facing endpoint).
     * Accessible by customers to inspect counterparty reputation.
     * Preserves: resources/js/api/userAndSupport.js: getUserReviews(userId)
     */
    public function reviews(Request $request, User $user): JsonResponse
    {
        $roleFilter = (string) $request->query('role', 'all');
        $page = (int) $request->query('page', 1);
        $perPage = (int) $request->query('per_page', 10);

        $data = PublicProfileController::buildPublicProfileData($user, $roleFilter, $page, $perPage);

        return response()->json([
            'success'          => true,
            'user'             => [
                'id'                  => $user->id,
                'name'                => $user->display_name ?: $user->name,
                'username'            => $user->username,
                'verification_status' => $user->verification_status,
            ],
            'reviews'          => $data['reviews'],
            'rating_breakdown' => $data['rating_breakdown'],
            'review_counts'    => $data['review_counts'],
            'overall_rating'   => $data['overall_rating'],
            'total_reviews'    => $data['total_reviews'],
            'reviews_meta'     => $data['reviews_meta'],
        ]);
    }

    /**
     * Admin list users.
     * Protected by AdminMiddleware / policy.
     * Preserves: resources/js/api/adminApi.js: apiClient.get('/api/users')
     */
    public function index(): JsonResponse
    {
        $users = User::latest()->get();

        return response()->json([
            'success' => true,
            'users' => $users,
        ]);
    }

    /**
     * Admin update user status (Active / Inactive / Suspended).
     * Protected by AdminMiddleware / policy.
     * Preserves: resources/js/api/adminApi.js: apiClient.put('/api/users/{id}/status')
     */
    public function updateStatus(Request $request, User $user): JsonResponse
    {
        $authUser = $request->user();

        // Privilege escalation barrier
        if ($user->isAdmin() && !$authUser->isAdmin()) {
            AuditLogService::log(
                'rbac.privilege_escalation_blocked',
                "User {$authUser->id} ({$authUser->role}) attempted to modify root admin user {$user->id}",
                ['actor_id' => $authUser->id, 'target_user_id' => $user->id],
                'warning'
            );
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized. Only primary administrators can modify root admin accounts.',
            ], 403);
        }

        $validated = $request->validate([
            'status' => 'required|string|in:Active,active,Inactive,inactive,Suspended,suspended',
        ]);

        if ($user->id === $authUser->id && in_array(strtolower($validated['status']), ['inactive', 'suspended'])) {
            return response()->json([
                'success' => false,
                'message' => 'You cannot deactivate or suspend your own administrative account.',
            ], 422);
        }

        $user->status = ucfirst($validated['status']);
        $user->save();

        AuditLogService::log(
            'admin.user_status_updated',
            "Admin {$authUser->email} updated status of user {$user->id} ({$user->email}) to {$user->status}",
            ['admin_id' => $authUser->id, 'target_user_id' => $user->id, 'status' => $user->status]
        );

        return response()->json([
            'success' => true,
            'message' => "User status updated to {$user->status}.",
            'user' => $user,
        ]);
    }

    /**
     * Admin update verification status (VERIFIED / REJECTED / PENDING).
     * Protected by AdminMiddleware / policy.
     * Preserves: resources/js/api/adminApi.js: apiClient.put('/api/users/{id}/verification')
     */
    public function updateVerification(Request $request, User $user): JsonResponse
    {
        $authUser = $request->user();

        // Privilege escalation barrier
        if ($user->isAdmin() && !$authUser->isAdmin()) {
            AuditLogService::log(
                'rbac.privilege_escalation_blocked',
                "User {$authUser->id} ({$authUser->role}) attempted to alter verification of root admin user {$user->id}",
                ['actor_id' => $authUser->id, 'target_user_id' => $user->id],
                'warning'
            );
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized. Only primary administrators can alter root admin verification.',
            ], 403);
        }

        $validated = $request->validate([
            'verification_status' => 'required|string|in:VERIFIED,NOT_VERIFIED,REJECTED,PENDING',
            'rejection_reason'    => 'required_if:verification_status,REJECTED|nullable|string|max:1000',
        ]);

        $previousStatus = $user->verification_status;
        $user->verification_status = $validated['verification_status'];
        if ($validated['verification_status'] === 'VERIFIED') {
            $user->verified_at = now();
            $user->verified_by = auth()->id();
            $user->rejection_reason = null;
        } elseif ($validated['verification_status'] === 'REJECTED') {
            $user->rejection_reason = trim((string) $validated['rejection_reason']);
        }
        $user->verification_updated_at = now();

        $history = is_array($user->verification_history) ? $user->verification_history : [];
        $history[] = [
            'action'      => match ($validated['verification_status']) {
                'VERIFIED' => 'approved',
                'REJECTED' => 'rejected',
                default    => strtolower($validated['verification_status']),
            },
            'from_status' => $previousStatus,
            'status'      => $validated['verification_status'],
            'actor_id'    => $authUser->id,
            'actor_name'  => $authUser->name,
            'reason'      => $validated['verification_status'] === 'REJECTED' ? $user->rejection_reason : null,
            'timestamp'   => now()->toIso8601String(),
        ];
        $user->verification_history = $history;
        $user->save();

        if ($validated['verification_status'] === 'VERIFIED') {
            Notification::create([
                'user_id' => $user->id,
                'type'    => 'verification_approved',
                'title'   => 'Profile Verification Approved',
                'message' => 'Congratulations! Your identity verification has been approved. You can now initiate escrow deals.',
            ]);
        } elseif ($validated['verification_status'] === 'REJECTED') {
            Notification::create([
                'user_id' => $user->id,
                'type'    => 'verification_rejected',
                'title'   => 'Profile Verification Rejected',
                'message' => "Your profile verification request was rejected. Reason: {$user->rejection_reason}. You can review and resubmit your verification request.",
            ]);
        }

        AuditLogService::log(
            'admin.user_verification_updated',
            "Admin {$authUser->email} updated verification of user {$user->id} to {$user->verification_status}",
            ['admin_id' => $authUser->id, 'target_user_id' => $user->id, 'verification_status' => $user->verification_status]
        );

        return response()->json([
            'success' => true,
            'message' => "User verification status updated to {$user->verification_status}.",
            'user'    => $user->fresh(),
        ]);
    }
}
