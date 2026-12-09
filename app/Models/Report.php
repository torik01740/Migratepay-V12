<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Report extends Model
{
    use HasFactory;

    protected $fillable = [
        'dispute_code',
        'deal_id',
        'reported_by',
        'reason',
        'category',
        'priority',
        'description',
        'status',
        'resolution_note',
        'resolved_by',
        'resolved_at',
        'assigned_to',
        'last_activity_at',
        'evidence_requested_at',
        'evidence_requested_from',
        'escalated_at',
        'closed_at',
        'closed_by',
        'last_status_note',
    ];

    protected function casts(): array
    {
        return [
            'resolved_at'           => 'datetime',
            'last_activity_at'      => 'datetime',
            'evidence_requested_at' => 'datetime',
            'escalated_at'          => 'datetime',
            'closed_at'             => 'datetime',
        ];
    }

    public function deal(): BelongsTo
    {
        return $this->belongsTo(Deal::class);
    }

    public function reporter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reported_by');
    }

    public function resolver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'resolved_by');
    }

    public function assignedStaff(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }

    public function closer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'closed_by');
    }

    public function messages()
    {
        return $this->hasMany(DisputeMessage::class)->orderBy('created_at', 'asc');
    }

    public function activityLogs()
    {
        return $this->hasMany(DisputeActivityLog::class)->orderBy('created_at', 'desc');
    }
}
