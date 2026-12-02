<?php

namespace App\Events;

use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PresenceChannel;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class ConnectMessagesRead implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    /**
     * @param  array<int, int>  $participantUserIds
     */
    public function __construct(
        public int $conversationId,
        public array $participantUserIds,
        public int $readerId,
        public int $lastReadMessageId,
        public string $readAt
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
        return 'connect.messages.read';
    }

    public function broadcastWith(): array
    {
        return [
            'conversation_id'      => $this->conversationId,
            'reader_id'            => $this->readerId,
            'last_read_message_id' => $this->lastReadMessageId,
            'read_at'              => $this->readAt,
        ];
    }
}
