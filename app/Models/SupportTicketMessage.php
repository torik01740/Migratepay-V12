<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SupportTicketMessage extends Model
{
    use HasFactory;

    protected $fillable = [
        'support_ticket_id',
        'sender_id',
        'sender_type',
        'message',
        'is_internal_note',
        'is_read_by_user',
        'is_read_by_admin',
        'attachment_path',
        'attachment_name',
        'attachment_mime',
        'attachment_size',
        'attachments',
    ];

    protected function casts(): array
    {
        return [
            'is_internal_note'  => 'boolean',
            'is_read_by_user'   => 'boolean',
            'is_read_by_admin'  => 'boolean',
            'attachment_size'   => 'integer',
            'attachments'       => 'array',
        ];
    }

    public function ticket(): BelongsTo
    {
        return $this->belongsTo(SupportTicket::class, 'support_ticket_id');
    }

    public function sender(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sender_id');
    }
}
