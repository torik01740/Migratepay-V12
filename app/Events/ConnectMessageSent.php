<?php

namespace App\Events;

use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PresenceChannel;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class ConnectMessageSent implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    /**
     * @param  array<int, int>  $participantUserIds
     */
    public function __construct(
        public int $conversationId,
        public array $participantUserIds,
        public array $messagePayload,
        public array $conversationSummary = []
    ) {}

    public function broadcastOn(): array
    {
        $channels = [
            new PresenceChannel("connect.conversation.{$this->conversationId}"),
        ];

        foreach (array_unique($this->participantUserIds) as $userId) {
            $channels[] = new PrivateChannel("connect.user.{$userId}");
        }

        return $channels;
    }

    public function broadcastAs(): string
    {
        return 'connect.message.sent';
    }

    public function broadcastWith(): array
    {
        return [
            'conversation_id' => $this->conversationId,
            'message'         => $this->messagePayload,
            'conversation'    => $this->conversationSummary,
        ];
    }
}
