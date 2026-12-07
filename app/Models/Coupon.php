<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Coupon extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = [
        'name',
        'code',
        'description',
        'coupon_category',
        'discount_type',
        'discount_value',
        'max_discount_amount',
        'min_deal_amount',
        'applies_to_fee_side',
        'total_usage_limit',
        'usage_per_user',
        'new_users_only',
        'require_verified',
        'eligible_categories',
        'eligible_user_groups',
        'current_usage',
        'start_date',
        'expiry_date',
        'is_active',
    ];

    protected $appends = ['status'];

    protected function casts(): array
    {
        return [
            'discount_value'      => 'decimal:2',
            'max_discount_amount' => 'decimal:2',
            'min_deal_amount'     => 'decimal:2',
            'total_usage_limit'   => 'integer',
            'usage_per_user'      => 'integer',
            'current_usage'       => 'integer',
            'new_users_only'      => 'boolean',
            'require_verified'    => 'boolean',
            'eligible_categories' => 'array',
            'is_active'           => 'boolean',
            'start_date'          => 'datetime',
            'expiry_date'         => 'datetime',
        ];
    }

    public function usages(): HasMany
    {
        return $this->hasMany(CouponUsage::class);
    }

    public function deals(): HasMany
    {
        return $this->hasMany(Deal::class);
    }

    public function getStatusAttribute(): string
    {
        if (!$this->is_active) {
            // Distinguish untouched Draft vs Paused if coupon already started/used
            if (($this->current_usage ?? 0) > 0 || ($this->start_date && $this->start_date->lte(now()))) {
                return 'paused';
            }
            return 'disabled';
        }

        $now = now();

        if ($this->start_date && $this->start_date->gt($now)) {
            return 'scheduled';
        }

        if ($this->expiry_date && $this->expiry_date->lt($now)) {
            return 'expired';
        }

        if ($this->total_usage_limit && $this->current_usage >= $this->total_usage_limit) {
            return 'depleted';
        }

        return 'active';
    }

    public function isValidForUse(): bool
    {
        return $this->status === 'active';
    }
}
