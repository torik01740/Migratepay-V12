<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StaffSession extends Model
{
    protected $fillable = [
        'user_id',
        'session_id',
        'device_label',
        'browser',
        'platform',
        'ip_address',
        'location_hint',
        'login_at',
        'last_activity_at',
        'is_revoked',
        'revoked_by',
        'revoked_at',
    ];

    protected $casts = [
        'login_at'         => 'datetime',
        'last_activity_at' => 'datetime',
        'is_revoked'       => 'boolean',
        'revoked_at'       => 'datetime',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function revoker(): BelongsTo
    {
        return $this->belongsTo(User::class, 'revoked_by');
    }
}
