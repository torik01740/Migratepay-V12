<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class SupportTicket extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'guest_name',
        'guest_email',
        'ticket_number',
        'subject',
        'category',
        'priority',
        'status',
        'closed_at',
        'closed_by',
        'assigned_to',
        'source',
        'last_reply_at',
        'last_replied_by',
        'first_admin_reply_at',
    ];

    protected function casts(): array
    {
        return [
            'closed_at'            => 'datetime',
            'last_reply_at'        => 'datetime',
            'first_admin_reply_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function closer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'closed_by');
    }

    public function assignedAgent(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }

    public function messages(): HasMany
    {
        return $this->hasMany(SupportTicketMessage::class)->orderBy('created_at', 'asc');
    }

    public function logs(): HasMany
    {
        return $this->hasMany(SupportTicketLog::class)->orderBy('created_at', 'desc');
    }
}
