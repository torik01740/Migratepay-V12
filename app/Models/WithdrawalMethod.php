<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class WithdrawalMethod extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'type',
        'bank_name',
        'branch',
        'routing_number',
        'account_name',
        'account_number',
        'mobile_provider',
        'mobile_number',
        'is_default',
        'is_verified',
    ];

    protected $hidden = [
        'account_number',
        'mobile_number',
        'routing_number',
    ];

    protected $appends = [
        'masked_account',
        'masked_routing',
        'provider_label',
        'last_four',
    ];

    protected function casts(): array
    {
        return [
            'is_default' => 'boolean',
            'is_verified' => 'boolean',
        ];
    }

    public static function maskValue(?string $value): ?string
    {
        if (!$value) {
            return null;
        }
        $trimmed = trim($value);
        $len = strlen($trimmed);
        if ($len <= 4) {
            return str_repeat('*', max(4, $len));
        }
        return str_repeat('*', max(4, $len - 4)) . substr($trimmed, -4);
    }

    public function getMaskedAccountAttribute(): ?string
    {
        $raw = $this->type === 'mobile' ? $this->mobile_number : $this->account_number;
        return self::maskValue($raw);
    }

    public function getMaskedRoutingAttribute(): ?string
    {
        return self::maskValue($this->routing_number);
    }

    public function getLastFourAttribute(): ?string
    {
        $raw = $this->type === 'mobile' ? $this->mobile_number : $this->account_number;
        if (!$raw) {
            return null;
        }
        $trimmed = trim($raw);
        return strlen($trimmed) >= 4 ? substr($trimmed, -4) : $trimmed;
    }

    public function getProviderLabelAttribute(): string
    {
        if ($this->type === 'mobile') {
            return ($this->mobile_provider ?: 'Mobile') . ' Wallet';
        }
        return $this->bank_name ?: 'Bank Account';
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function requests(): HasMany
    {
        return $this->hasMany(WithdrawalRequest::class);
    }
}
