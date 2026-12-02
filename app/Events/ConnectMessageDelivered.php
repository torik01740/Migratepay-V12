<?php

namespace App\Events;

use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PresenceChannel;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class ConnectMessageDelivered implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    /**
     * @param  array<int, int>  $messageIds
     * @param  array<int, int>  $participantUserIds
     */
    public function __construct(
        public int $conversationId,
        public array $participantUserIds,
        public int $recipientId,
        public array $messageIds,
        public string $deliveredAt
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
        return 'connect.message.delivered';
    }

    public function broadcastWith(): array
    {
        return [
            'conversation_id' => $this->conversationId,
            'recipient_id'    => $this->recipientId,
            'message_ids'     => $this->messageIds,
            'delivered_at'    => $this->deliveredAt,
        ];
    }
}
