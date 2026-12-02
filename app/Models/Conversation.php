<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class Conversation extends Model
{
    use HasFactory;

    public const TYPE_GENERAL = 'general';
    public const TYPE_DEAL = 'deal';

    public const STATUS_ACTIVE = 'active';
    public const STATUS_LOCKED = 'locked';
    public const STATUS_ARCHIVED = 'archived';

    protected $fillable = [
        'uuid',
        'type',
        'deal_id',
        'direct_pair_key',
        'created_by',
        'last_message_id',
        'last_message_at',
        'status',
        'locked_reason',
        'locked_by',
        'locked_at',
    ];

    protected function casts(): array
    {
        return [
            'last_message_at' => 'datetime',
            'locked_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (self $conversation) {
            if (empty($conversation->uuid)) {
                $conversation->uuid = (string) Str::uuid();
            }
        });
    }

    /**
     * Build a deterministic canonical pair key for 1-to-1 general conversations.
     */
    public static function directPairKey(int $userAId, int $userBId): string
    {
        return $userAId < $userBId ? "{$userAId}:{$userBId}" : "{$userBId}:{$userAId}";
    }

    public function deal(): BelongsTo
    {
        return $this->belongsTo(Deal::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function lockedByAdmin(): BelongsTo
    {
        return $this->belongsTo(User::class, 'locked_by');
    }

    public function participantRecords(): HasMany
    {
        return $this->hasMany(ConversationParticipant::class);
    }

    public function participants(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'conversation_participants')
            ->withPivot(['role', 'last_read_message_id', 'last_read_at', 'unread_count', 'joined_at'])
            ->withTimestamps();
    }

    public function messages(): HasMany
    {
        return $this->hasMany(Message::class);
    }

    public function lastMessage(): BelongsTo
    {
        return $this->belongsTo(Message::class, 'last_message_id');
    }

    public function attachments(): HasMany
    {
        return $this->hasMany(MessageAttachment::class);
    }

    public function auditLogs(): HasMany
    {
        return $this->hasMany(CommunicationAuditLog::class);
    }

    public function isDeal(): bool
    {
        return $this->type === self::TYPE_DEAL;
    }

    public function isLocked(): bool
    {
        return $this->status === self::STATUS_LOCKED;
    }
}
