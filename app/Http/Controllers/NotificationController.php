<?php

namespace App\Http\Controllers;

use App\Models\BroadcastCampaign;
use App\Models\BroadcastRecipient;
use App\Models\Notification;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class NotificationController extends Controller
{
    /**
     * Get authenticated user's notifications.
     */
    public function index(): JsonResponse
    {
        $notifications = Notification::where('user_id', Auth::id())
            ->orderBy('created_at', 'desc')
            ->limit(50)
            ->get();

        $unreadCount = Notification::where('user_id', Auth::id())
            ->where('is_read', false)
            ->count();

        return response()->json([
            'success'       => true,
            'notifications' => $notifications,
            'unread_count'  => $unreadCount,
        ]);
    }

    /**
     * Store a direct notification for a target user.
     */
    public function store(Request $request): JsonResponse
    {
        $request->validate([
            'to'      => 'required|email',
            'title'   => 'required|string|max:255',
            'message' => 'required|string',
            'type'    => 'nullable|string|in:system,success,error,announcement',
        ]);

        $targetUser = User::where('email', strtolower(trim($request->to)))->first();
        if (!$targetUser) {
            return response()->json(['success' => false, 'message' => 'User not found.'], 404);
        }

        $notification = Notification::create([
            'user_id' => $targetUser->id,
            'type'    => $request->type ?? 'system',
            'title'   => $request->title,
            'message' => $request->message,
        ]);

        return response()->json([
            'success'      => true,
            'notification' => $notification,
        ], 201);
    }

    /**
     * Mark a notification as read & synchronize real BroadcastRecipient read metrics if applicable.
     */
    public function markRead(int $id): JsonResponse
    {
        $notification = Notification::where('user_id', Auth::id())->findOrFail($id);
        if (!$notification->is_read) {
            $notification->update(['is_read' => true, 'read_at' => now()]);

            if ($notification->reference_type === BroadcastCampaign::class && $notification->reference_id) {
                $rec = BroadcastRecipient::where('notification_id', $notification->id)->first();
                if ($rec && !$rec->read_at) {
                    $rec->update(['read_at' => now()]);
                    BroadcastCampaign::where('id', $notification->reference_id)
                        ->update(['read_count' => BroadcastRecipient::where('campaign_id', $notification->reference_id)->whereNotNull('read_at')->count()]);
                }
            }
        }

        return response()->json(['success' => true]);
    }

    /**
     * Track an actual user click on a broadcast notification CTA.
     */
    public function trackClick(int $id): JsonResponse
    {
        $notification = Notification::where('user_id', Auth::id())->findOrFail($id);
        if ($notification->reference_type === BroadcastCampaign::class && $notification->reference_id) {
            $rec = BroadcastRecipient::where('notification_id', $notification->id)->first();
            if ($rec) {
                if (!$rec->read_at) {
                    $rec->read_at = now();
                    $notification->update(['is_read' => true, 'read_at' => now()]);
                }
                if (!$rec->clicked_at) {
                    $rec->clicked_at = now();
                }
                $rec->save();

                $campaignId = $notification->reference_id;
                BroadcastCampaign::where('id', $campaignId)->update([
                    'read_count'  => BroadcastRecipient::where('campaign_id', $campaignId)->whereNotNull('read_at')->count(),
                    'click_count' => BroadcastRecipient::where('campaign_id', $campaignId)->whereNotNull('clicked_at')->count(),
                ]);
            }
        }

        return response()->json(['success' => true]);
    }

    /**
     * Mark all notifications as read for current user.
     */
    public function markAllRead(): JsonResponse
    {
        $unreadIds = Notification::where('user_id', Auth::id())
            ->where('is_read', false)
            ->pluck('id')
            ->all();

        if (!empty($unreadIds)) {
            $now = now();
            Notification::whereIn('id', $unreadIds)->update(['is_read' => true, 'read_at' => $now]);

            $affectedCampaigns = BroadcastRecipient::whereIn('notification_id', $unreadIds)
                ->whereNull('read_at')
                ->pluck('campaign_id')
                ->unique()
                ->all();

            if (!empty($affectedCampaigns)) {
                BroadcastRecipient::whereIn('notification_id', $unreadIds)
                    ->whereNull('read_at')
                    ->update(['read_at' => $now]);

                foreach ($affectedCampaigns as $cid) {
                    BroadcastCampaign::where('id', $cid)->update([
                        'read_count' => BroadcastRecipient::where('campaign_id', $cid)->whereNotNull('read_at')->count(),
                    ]);
                }
            }
        }

        return response()->json(['success' => true]);
    }
}
