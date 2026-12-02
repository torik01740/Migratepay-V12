<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Message extends Model
{
    use HasFactory;

    public const TYPE_TEXT = 'text';
    public const TYPE_ATTACHMENT = 'attachment';
    public const TYPE_SYSTEM = 'system';
    public const TYPE_ADMIN_NOTICE = 'admin_notice';

    protected $fillable = [
        'conversation_id',
        'sender_id',
        'client_temp_id',
        'type',
        'body',
        'delivered_at',
        'read_at',
        'metadata',
    ];

    protected function casts(): array
    {
        return [
            'delivered_at' => 'datetime',
            'read_at' => 'datetime',
            'metadata' => 'array',
        ];
    }

    public function conversation(): BelongsTo
    {
        return $this->belongsTo(Conversation::class);
    }

    public function sender(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sender_id');
    }

    public function attachments(): HasMany
    {
        return $this->hasMany(MessageAttachment::class);
    }
}
