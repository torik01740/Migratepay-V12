<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Banner extends Model
{
    use HasFactory;

    public const PLACEMENTS = [
        'above_header',
        'below_header',
        'between_sections',
        'promo_section',
        'above_footer',
        'below_footer',
    ];

    protected $fillable = [
        'name',
        'description',
        'campaign_type',
        'status',
        'placement',
        'priority',
        'position_behavior',
        'start_date',
        'end_date',
        'targeting',
        'design',
        'elements',
        'views_count',
        'clicks_count',
        'is_template',
    ];

    protected function casts(): array
    {
        return [
            'targeting'    => 'array',
            'design'       => 'array',
            'elements'     => 'array',
            'start_date'   => 'datetime',
            'end_date'     => 'datetime',
            'priority'     => 'integer',
            'views_count'  => 'integer',
            'clicks_count' => 'integer',
            'is_template'  => 'boolean',
        ];
    }

    /**
     * Authoritative effective status considering dates and schedule.
     */
    public function getEffectiveStatusAttribute(): string
    {
        $now = now();
        if ($this->status === 'disabled' || $this->status === 'paused') {
            return 'paused';
        }
        if ($this->status === 'draft') {
            return 'draft';
        }
        if ($this->end_date && $this->end_date->lt($now)) {
            return 'expired';
        }
        if ($this->status === 'scheduled' || ($this->start_date && $this->start_date->gt($now))) {
            return 'scheduled';
        }
        return 'active';
    }

    /**
     * Scope query to truly live banners (published/scheduled whose window is open right now).
     */
    public function scopeActive($query)
    {
        $now = now();
        return $query
            ->where('is_template', false)
            ->whereIn('status', ['active', 'scheduled'])
            ->where(function ($q) use ($now) {
                $q->whereNull('start_date')->orWhere('start_date', '<=', $now);
            })
            ->where(function ($q) use ($now) {
                $q->whereNull('end_date')->orWhere('end_date', '>=', $now);
            })
            ->orderBy('priority', 'asc')
            ->orderByDesc('updated_at');
    }
}
