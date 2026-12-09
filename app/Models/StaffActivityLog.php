<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use RuntimeException;

class StaffActivityLog extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'staff_id',
        'staff_code',
        'staff_name',
        'role_at_action',
        'action',
        'module',
        'target_type',
        'target_id',
        'previous_values',
        'new_values',
        'ip_address',
        'user_agent',
        'status',
        'request_reference',
        'created_at',
    ];

    protected $casts = [
        'previous_values' => 'array',
        'new_values'      => 'array',
        'created_at'      => 'datetime',
    ];

    protected static function booted(): void
    {
        // Append-only tamper protection: forbid updates or deletes via Eloquent
        static::updating(function () {
            throw new RuntimeException('Staff activity audit logs are immutable.');
        });
        static::deleting(function () {
            throw new RuntimeException('Staff activity audit logs cannot be deleted.');
        });
    }

    public function staff(): BelongsTo
    {
        return $this->belongsTo(User::class, 'staff_id');
    }
}
