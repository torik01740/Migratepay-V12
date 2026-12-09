<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DisputeMessage extends Model
{
    use HasFactory;

    protected $fillable = [
        'report_id',
        'deal_id',
        'sender_id',
        'sender_role',
        'message',
        'is_internal_note',
        'attachments',
        'read_by_buyer_at',
        'read_by_seller_at',
        'read_by_admin_at',
    ];

    protected function casts(): array
    {
        return [
            'is_internal_note'  => 'boolean',
            'attachments'       => 'array',
            'read_by_buyer_at'  => 'datetime',
            'read_by_seller_at' => 'datetime',
            'read_by_admin_at'  => 'datetime',
        ];
    }

    public function report(): BelongsTo
    {
        return $this->belongsTo(Report::class);
    }

    public function deal(): BelongsTo
    {
        return $this->belongsTo(Deal::class);
    }

    public function sender(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sender_id');
    }
}
