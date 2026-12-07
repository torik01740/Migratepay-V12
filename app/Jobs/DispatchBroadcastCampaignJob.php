<?php

namespace App\Jobs;

use App\Models\BroadcastCampaign;
use App\Services\BroadcastService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

class DispatchBroadcastCampaignJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 2;

    public function __construct(
        public int $campaignId,
        public bool $retryFailedOnly = false
    ) {}

    public function handle(BroadcastService $service): void
    {
        $campaign = BroadcastCampaign::find($this->campaignId);
        if (!$campaign || $campaign->status === 'cancelled') {
            return;
        }

        $service->executeDelivery($campaign, $this->retryFailedOnly);
    }
}
