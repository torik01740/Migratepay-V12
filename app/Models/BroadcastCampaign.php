<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class BroadcastCampaign extends Model
{
    use HasFactory;

    protected $fillable = [
        'created_by',
        'title',
        'message',
        'plain_text',
        'category',
        'priority',
        'audience_type',
        'audience_filters',
        'attachment_url',
        'cta_label',
        'cta_url',
        'is_rich_text',
        'status',
        'scheduled_at',
        'sent_at',
        'estimated_recipients',
        'delivered_count',
        'failed_count',
        'read_count',
        'click_count',
    ];

    protected function casts(): array
    {
        return [
            'audience_filters'     => 'array',
            'is_rich_text'         => 'boolean',
            'scheduled_at'         => 'datetime',
            'sent_at'              => 'datetime',
            'estimated_recipients' => 'integer',
            'delivered_count'      => 'integer',
            'failed_count'         => 'integer',
            'read_count'           => 'integer',
            'click_count'          => 'integer',
        ];
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function recipients(): HasMany
    {
        return $this->hasMany(BroadcastRecipient::class, 'campaign_id');
    }
}
