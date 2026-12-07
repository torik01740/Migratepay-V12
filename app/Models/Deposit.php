<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Deposit extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'gateway_id',
        'amount',
        'fee',
        'net_amount',
        'gateway',
        'transaction_ref',
        'proof_note',
        'screenshot_path',
        'status',
        'admin_note',
        'decision_message',
        'history',
        'reviewed_by',
        'reviewed_at',
        'admin_read',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'fee' => 'decimal:2',
            'net_amount' => 'decimal:2',
            'admin_read' => 'boolean',
            'reviewed_at' => 'datetime',
            'history' => 'array',
        ];
    }

    public function gatewayRecord(): BelongsTo
    {
        return $this->belongsTo(PaymentGateway::class, 'gateway_id')->withTrashed();
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }
}
