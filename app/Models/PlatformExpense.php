<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PlatformExpense extends Model
{
    use HasFactory;

    public const CATEGORIES = [
        'gateway_charges'       => 'Payment Gateway Charges',
        'server_infrastructure' => 'Server & Infrastructure',
        'salaries'              => 'Employee Salaries',
        'marketing'             => 'Marketing & Promotions',
        'subscriptions'         => 'Software Subscriptions',
        'operational'           => 'Operational Expenses',
        'other'                 => 'Other Authorized Expenses',
    ];

    protected $fillable = [
        'expense_ref',
        'title',
        'category',
        'amount',
        'expense_date',
        'description',
        'receipt_path',
        'internal_notes',
        'status',
        'created_by',
        'updated_by',
        'reversed_by',
        'reversed_at',
        'reversal_reason',
    ];

    protected function casts(): array
    {
        return [
            'amount'       => 'decimal:2',
            'expense_date' => 'date',
            'reversed_at'  => 'datetime',
        ];
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function updater(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }

    public function reverser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reversed_by');
    }
}
