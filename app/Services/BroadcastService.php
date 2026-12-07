<?php

namespace App\Services;

use App\Jobs\DispatchBroadcastCampaignJob;
use App\Models\BroadcastCampaign;
use App\Models\BroadcastRecipient;
use App\Models\Deal;
use App\Models\Notification;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class BroadcastService
{
    public const SUPPORTED_AUDIENCES = [
        'all'                => 'All Registered Users',
        'buyers'             => 'All Buyers',
        'sellers'            => 'All Sellers',
        'buyers_and_sellers' => 'Buyers and Sellers',
        'staff'              => 'Staff',
        'admins'             => 'Administrators',
        'verified'           => 'Verified Users',
        'unverified'         => 'Unverified Users',
        'new_users'          => 'New Users (Last 30 Days)',
        'specific'           => 'Specific / Selected Users',
    ];

    public const SUPPORTED_CATEGORIES = [
        'announcement' => 'Platform Announcement',
        'maintenance'  => 'Maintenance',
        'security'     => 'Security',
        'financial'    => 'Financial Update',
        'account'      => 'Account Notice',
        'promotional'  => 'Promotional Announcement',
        'policy'       => 'Policy Update',
        'warning'      => 'Important Warning',
        'welcome'      => 'Welcome',
    ];

    /**
     * Sanitize rich-text notification HTML safely against XSS/script injection.
     */
    public function sanitizeHtml(?string $html): string
    {
        if (!$html) {
            return '';
        }
        $allowedTags = '<p><br><b><strong><i><em><u><s><ul><ol><li><a><span><blockquote>';
        $clean = strip_tags($html, $allowedTags);
        // Strip inline event handlers and javascript:/data: URIs
        $clean = preg_replace('/\son\w+\s*=\s*(?:"[^"]*"|\'[^\']*\'|[^\s>]+)/i', '', (string) $clean);
        $clean = preg_replace('/href\s*=\s*(["\'])\s*(?:javascript|data|vbscript):[^"\']*\1/i', 'href="#"', (string) $clean);
        return trim((string) $clean);
    }

    /**
     * Authoritative server-side audience query builder mapped exclusively to real MigratePay user roles & activity.
     */
    public function buildAudienceQuery(string $audienceType, array $filters = []): Builder
    {
        $query = User::query()->where('status', 'active');

        switch ($audienceType) {
            case 'buyers':
                $buyerIds = Deal::query()
                    ->where(fn ($q) => $q->where('initiator_role', 'buyer'))
                    ->pluck('initiator_id')
                    ->merge(
                        Deal::query()->where('initiator_role', 'seller')->whereNotNull('counterparty_id')->pluck('counterparty_id')
                    )
                    ->unique()
                    ->values()
                    ->all();
                $query->whereIn('id', !empty($buyerIds) ? $buyerIds : [0]);
                break;

            case 'sellers':
                $sellerIds = Deal::query()
                    ->where('initiator_role', 'seller')
                    ->pluck('initiator_id')
                    ->merge(
                        Deal::query()->where('initiator_role', 'buyer')->whereNotNull('counterparty_id')->pluck('counterparty_id')
                    )
                    ->unique()
                    ->values()
                    ->all();
                $query->whereIn('id', !empty($sellerIds) ? $sellerIds : [0]);
                break;

            case 'buyers_and_sellers':
                $traderIds = Deal::query()->pluck('initiator_id')
                    ->merge(Deal::query()->whereNotNull('counterparty_id')->pluck('counterparty_id'))
                    ->unique()
                    ->values()
                    ->all();
                $query->whereIn('id', !empty($traderIds) ? $traderIds : [0]);
                break;

            case 'staff':
                $query->whereIn(DB::raw("LOWER(REPLACE(role, '_', '-'))"), [
                    'admin', 'co-admin', 'editorial', 'editorial-team', 'support', 'support-team',
                ]);
                break;

            case 'admins':
                $query->whereRaw('LOWER(role) = ?', ['admin']);
                break;

            case 'verified':
                $query->whereRaw('UPPER(COALESCE(verification_status, "")) = ?', ['VERIFIED']);
                break;

            case 'unverified':
                $query->whereRaw('UPPER(COALESCE(verification_status, "")) != ?', ['VERIFIED'])
                    ->whereRaw('LOWER(role) = ?', ['user']);
                break;

            case 'new_users':
                $query->where('created_at', '>=', now()->subDays(30))
                    ->whereRaw('LOWER(role) = ?', ['user']);
                break;

            case 'specific':
                $ids = array_values(array_filter(array_map('intval', (array) ($filters['user_ids'] ?? []))));
                $query->whereIn('id', !empty($ids) ? $ids : [0]);
                break;

            case 'all':
            default:
                // All active non-staff users or all registered users (include registered users + optionally staff excluded)
                $query->whereRaw('LOWER(role) = ?', ['user']);
                break;
        }

        if (!empty($filters['exclude_user_ids']) && is_array($filters['exclude_user_ids'])) {
            $exclude = array_values(array_filter(array_map('intval', $filters['exclude_user_ids'])));
            if (!empty($exclude)) {
                $query->whereNotIn('id', $exclude);
            }
        }

        if ($search = trim((string) ($filters['search'] ?? ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%")
                    ->orWhere('user_id_string', 'like', "%{$search}%")
                    ->orWhere('username', 'like', "%{$search}%");
            });
        }

        return $query->orderBy('id', 'asc');
    }

    /**
     * Estimate audience count and preview sample recipients safely.
     */
    public function previewAudience(string $audienceType, array $filters = []): array
    {
        $query = $this->buildAudienceQuery($audienceType, $filters);
        $count = (clone $query)->count();
        $sample = (clone $query)->limit(12)->get(['id', 'name', 'email', 'username', 'user_id_string', 'role', 'verification_status']);

        return [
            'count'  => $count,
            'sample' => $sample,
        ];
    }

    /**
     * Dispatch or queue a campaign cleanly with idempotent recipient creation.
     */
    public function enqueueOrDispatch(BroadcastCampaign $campaign, bool $forceSync = true): BroadcastCampaign
    {
        if (in_array($campaign->status, ['sent', 'sending', 'cancelled'], true)) {
            throw new RuntimeException("Broadcast is already {$campaign->status} and cannot be re-dispatched.");
        }

        $filters = is_array($campaign->audience_filters) ? $campaign->audience_filters : [];
        $userIds = $this->buildAudienceQuery($campaign->audience_type, $filters)->pluck('id')->all();

        DB::transaction(function () use ($campaign, $userIds) {
            foreach ($userIds as $uid) {
                BroadcastRecipient::firstOrCreate(
                    ['campaign_id' => $campaign->id, 'user_id' => $uid],
                    ['status' => 'queued']
                );
            }

            $campaign->update([
                'status'               => 'queued',
                'estimated_recipients' => count($userIds),
            ]);
        });

        if ($forceSync) {
            DispatchBroadcastCampaignJob::dispatchSync($campaign->id, false);
        } else {
            DispatchBroadcastCampaignJob::dispatch($campaign->id, false);
        }

        return $campaign->fresh(['creator:id,name,email']);
    }

    /**
     * Actual delivery worker executed by DispatchBroadcastCampaignJob.
     * Creates Notification rows using MigratePay's native Notification infrastructure and records exact delivery/failures.
     */
    public function executeDelivery(BroadcastCampaign $campaign, bool $retryFailedOnly = false): void
    {
        $campaign->update(['status' => 'sending']);

        $recipientQuery = BroadcastRecipient::where('campaign_id', $campaign->id);
        if ($retryFailedOnly) {
            $recipientQuery->where('status', 'failed');
        } else {
            $recipientQuery->where('status', 'queued');
        }

        $recipients = $recipientQuery->get();

        // Normalize priority/category prefix in message body cleanly while keeping plain text readable
        $plain = trim((string) ($campaign->plain_text ?: strip_tags((string) $campaign->message)));
        if ($campaign->cta_label && $campaign->cta_url) {
            $plain .= " [{$campaign->cta_label}: {$campaign->cta_url}]";
        }

        foreach ($recipients as $recipient) {
            try {
                // Skip duplicate delivery if notification was already created
                if ($recipient->notification_id && Notification::where('id', $recipient->notification_id)->exists()) {
                    $recipient->update([
                        'status'         => 'delivered',
                        'failure_reason' => null,
                        'delivered_at'   => $recipient->delivered_at ?? now(),
                    ]);
                    continue;
                }

                $notif = Notification::create([
                    'user_id'        => $recipient->user_id,
                    'type'           => $campaign->category ?: 'announcement',
                    'title'          => $campaign->title,
                    'message'        => $plain,
                    'reference_type' => BroadcastCampaign::class,
                    'reference_id'   => $campaign->id,
                    'is_read'        => false,
                ]);

                $recipient->update([
                    'notification_id' => $notif->id,
                    'status'          => 'delivered',
                    'failure_reason'  => null,
                    'delivered_at'    => now(),
                ]);
            } catch (\Throwable $e) {
                Log::warning("Broadcast recipient delivery failed campaign={$campaign->id} user={$recipient->user_id}: " . $e->getMessage());
                $recipient->update([
                    'status'         => 'failed',
                    'failure_reason' => substr($e->getMessage(), 0, 240),
                ]);
            }
        }

        $this->recalculateCampaignCounters($campaign);
    }

    /**
     * Recompute real recipient counters atomically from broadcast_recipients.
     */
    public function recalculateCampaignCounters(BroadcastCampaign $campaign): BroadcastCampaign
    {
        $delivered = BroadcastRecipient::where('campaign_id', $campaign->id)->where('status', 'delivered')->count();
        $failed = BroadcastRecipient::where('campaign_id', $campaign->id)->where('status', 'failed')->count();
        $queued = BroadcastRecipient::where('campaign_id', $campaign->id)->where('status', 'queued')->count();
        $read = BroadcastRecipient::where('campaign_id', $campaign->id)->whereNotNull('read_at')->count();
        $clicked = BroadcastRecipient::where('campaign_id', $campaign->id)->whereNotNull('clicked_at')->count();

        $total = $delivered + $failed + $queued;

        $nextStatus = $campaign->status;
        if ($queued > 0) {
            $nextStatus = 'queued';
        } elseif ($total === 0 || ($failed > 0 && $delivered === 0)) {
            $nextStatus = 'failed';
        } elseif ($failed > 0 && $delivered > 0) {
            $nextStatus = 'partially_failed';
        } else {
            $nextStatus = 'sent';
        }

        $campaign->update([
            'estimated_recipients' => max($total, $campaign->estimated_recipients),
            'delivered_count'      => $delivered,
            'failed_count'         => $failed,
            'read_count'           => $read,
            'click_count'          => $clicked,
            'status'               => $nextStatus,
            'sent_at'              => $campaign->sent_at ?? now(),
        ]);

        return $campaign->fresh();
    }

    /**
     * Retry ONLY failed recipients safely and idempotently.
     */
    public function retryFailed(BroadcastCampaign $campaign): BroadcastCampaign
    {
        $failedCount = BroadcastRecipient::where('campaign_id', $campaign->id)->where('status', 'failed')->count();
        if ($failedCount === 0) {
            throw new RuntimeException('No failed deliveries found for this broadcast.');
        }

        DispatchBroadcastCampaignJob::dispatchSync($campaign->id, true);
        return $this->recalculateCampaignCounters($campaign);
    }

    /**
     * Process any due scheduled broadcasts (`status = scheduled` and `scheduled_at <= now()`).
     */
    public function processDueScheduledCampaigns(): void
    {
        $due = BroadcastCampaign::where('status', 'scheduled')
            ->whereNotNull('scheduled_at')
            ->where('scheduled_at', '<=', now())
            ->get();

        foreach ($due as $campaign) {
            try {
                $this->enqueueOrDispatch($campaign, true);
            } catch (\Throwable $e) {
                Log::error("Scheduled broadcast dispatch failed id={$campaign->id}: " . $e->getMessage());
            }
        }
    }
}
