<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class PaymentGateway extends Model
{
    use HasFactory, SoftDeletes;

    public const TYPES = [
        'manual_mobile' => 'Manual Mobile Banking',
        'bank_transfer' => 'Bank Transfer',
        'qr_payment'    => 'QR Payment',
        'automated_api' => 'Automated API Payment',
        'other'         => 'Other Compatible Provider',
    ];

    protected $fillable = [
        'name',
        'slug',
        'type',
        'description',
        'icon',
        'logo_url',
        'qr_image_url',
        'currency',
        'instructions',
        'fee_percentage',
        'fee_fixed',
        'api_key',
        'secret_key',
        'store_id',
        'store_password',
        'is_active',
        'status',
        'maintenance_message',
        'display_order',
        'min_deposit',
        'max_deposit',
        'account_number',
        'bank_name',
        'account_name',
        'branch_name',
        'routing_number',
        'supported_user_groups',
        'language_instructions',
        'confirmation_message',
        'config',
        'sandbox_mode',
        'last_connection_status',
        'last_tested_at',
        'last_successful_tx_at',
        'integration_logs',
    ];

    protected $hidden = [
        'api_key',
        'secret_key',
        'store_password',
    ];

    protected function casts(): array
    {
        return [
            'fee_percentage'        => 'decimal:2',
            'fee_fixed'             => 'decimal:2',
            'min_deposit'           => 'decimal:2',
            'max_deposit'           => 'decimal:2',
            'display_order'         => 'integer',
            'is_active'             => 'boolean',
            'sandbox_mode'          => 'boolean',
            'supported_user_groups' => 'array',
            'language_instructions' => 'array',
            'config'                => 'array',
            'integration_logs'      => 'array',
            'last_tested_at'        => 'datetime',
            'last_successful_tx_at' => 'datetime',
            'api_key'               => 'encrypted',
            'secret_key'            => 'encrypted',
            'store_password'        => 'encrypted',
        ];
    }

    public function scopeActive($query)
    {
        return $query->where('is_active', true)->where('status', '!=', 'inactive');
    }

    public function scopePubliclyVisible($query)
    {
        return $query->whereIn('status', ['active', 'maintenance'])
            ->where(function ($q) {
                $q->where('is_active', true)->orWhere('status', 'maintenance');
            })
            ->orderBy('display_order', 'asc')
            ->orderBy('id', 'asc');
    }

    public function isConfigured(): bool
    {
        if ($this->type === 'automated_api') {
            if (str_contains(strtolower($this->slug), 'sslcommerz')) {
                return !empty($this->store_id) && !empty($this->store_password);
            }
            return !empty($this->api_key) || !empty($this->store_id);
        }

        if ($this->type === 'qr_payment') {
            $cfg = is_array($this->config) ? $this->config : [];
            if (($cfg['qr_mode'] ?? 'manual') === 'integrated') {
                return !empty($this->api_key) && !empty($this->secret_key);
            }
            return !empty($this->qr_image_url) || !empty($this->account_number) || !empty($this->instructions);
        }

        if ($this->type === 'bank_transfer') {
            return !empty($this->bank_name) && !empty($this->account_number);
        }

        return !empty($this->account_number) || !empty($this->qr_image_url) || !empty($this->instructions);
    }

    public function toPublicArray(): array
    {
        $cfg = is_array($this->config) ? $this->config : [];
        $qrMode = $cfg['qr_mode'] ?? 'manual';
        $isAutomatedCheckout = ($this->type === 'automated_api')
            || ($this->type === 'qr_payment' && $qrMode === 'integrated');

        return [
            'id'                    => $this->id,
            'name'                  => $this->name,
            'slug'                  => $this->slug,
            'type'                  => $this->type ?: 'manual_mobile',
            'type_label'            => self::TYPES[$this->type] ?? 'Payment Gateway',
            'description'           => $this->description,
            'icon'                  => $this->icon,
            'logo_url'              => $this->logo_url,
            'qr_image_url'          => $this->qr_image_url,
            'currency'              => $this->currency ?: 'BDT',
            'status'                => $this->status ?: ($this->is_active ? 'active' : 'inactive'),
            'is_active'             => (bool) $this->is_active,
            'isEnabled'             => (bool) $this->is_active && $this->status === 'active',
            'maintenance_message'   => $this->maintenance_message,
            'display_order'         => (int) ($this->display_order ?? 10),
            'min_deposit'           => (string) ($this->min_deposit ?? '10.00'),
            'max_deposit'           => (string) ($this->max_deposit ?? '500000.00'),
            'fee_percentage'        => (string) ($this->fee_percentage ?? '0.00'),
            'fee_fixed'             => (string) ($this->fee_fixed ?? '0.00'),
            'account_number'        => $this->account_number,
            'bank_name'             => $this->bank_name,
            'account_name'          => $this->account_name,
            'branch_name'           => $this->branch_name,
            'routing_number'        => $this->routing_number,
            'instructions'          => $this->instructions,
            'language_instructions' => $this->language_instructions ?: [],
            'confirmation_message'  => $this->confirmation_message,
            'supported_user_groups' => $this->supported_user_groups ?: [],
            'qr_mode'               => $qrMode,
            'is_automated'          => $isAutomatedCheckout,
            'requires_manual_proof' => !$isAutomatedCheckout,
            'is_configured'         => $this->isConfigured(),
        ];
    }
}
