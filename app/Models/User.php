<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'user_id_string',
        'staff_code',
        'name',
        'display_name',
        'email',
        'pending_email',
        'email_verification_code',
        'email_verification_expires_at',
        'phone',
        'pending_phone',
        'phone_verified_at',
        'phone_verification_code',
        'phone_verification_expires_at',
        'email_verified_at',
        'password',
        'date_of_birth',
        'nid_number',
        'division',
        'district',
        'wallet_balance',
        'status',
        'role',
        'staff_role_key',
        'is_protected_master',
        'staff_responsibilities',
        'staff_permissions',
        'token_version',
        'session_invalidated_at',
        'remember_token',
        'username',
        'headline',
        'location',
        'country',
        'city',
        'address',
        'bio',
        'skills',
        'languages',
        'education',
        'certifications',
        'professional_links',
        'cover_photo',
        'profile_photo',
        'cover_position_y',
        'profile_position_x',
        'profile_position_y',
        'cover_position_x',
        'verification_status',
        'verified_at',
        'verified_by',
        'rejection_reason',
        'verification_note',
        'verification_history',
        'verification_updated_at',
        'gender',
        'id_type',
        'kyc_document_path',
        'two_factor_secret',
        'two_factor_recovery_codes',
        'two_factor_confirmed_at',
        'two_factor_pending_secret',
        'show_email_publicly',
        'show_online_status',
        'last_seen_at',
        'last_login_at',
        'last_login_ip',
        'staff_created_by',
    ];

    /**
     * The attributes that should be hidden for serialization.
     *
     * @var list<string>
     */
    protected $hidden = [
        'password',
        'remember_token',
        'two_factor_secret',
        'two_factor_recovery_codes',
        'two_factor_pending_secret',
        'email_verification_code',
        'phone_verification_code',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'email_verification_expires_at' => 'datetime',
            'phone_verified_at' => 'datetime',
            'phone_verification_expires_at' => 'datetime',
            'password' => 'hashed',
            'wallet_balance' => 'decimal:2',
            'skills' => 'array',
            'languages' => 'array',
            'education' => 'array',
            'certifications' => 'array',
            'professional_links' => 'array',
            'verification_history' => 'array',
            'verified_at' => 'datetime',
            'verification_updated_at' => 'datetime',
            'date_of_birth' => 'date',
            'two_factor_confirmed_at' => 'datetime',
            'two_factor_recovery_codes' => 'array',
            'show_email_publicly' => 'boolean',
            'show_online_status' => 'boolean',
            'last_seen_at' => 'datetime',
            'last_login_at' => 'datetime',
            'is_protected_master' => 'boolean',
            'staff_responsibilities' => 'array',
            'staff_permissions' => 'array',
            'token_version' => 'integer',
            'session_invalidated_at' => 'datetime',
        ];
    }

    /**
     * Determine if two-factor authentication is active for this account.
     */
    public function hasTwoFactorEnabled(): bool
    {
        return !empty($this->two_factor_secret) && $this->two_factor_confirmed_at !== null;
    }

    /**
     * Check if user is an administrator.
     */
    public function isAdmin(): bool
    {
        $role = strtolower(str_replace(['_', ' '], '-', (string)$this->role));
        return in_array($role, ['admin', 'superadmin', 'master-controller'], true);
    }

    /**
     * Check if user has any administrative or staff role.
     */
    public function isStaff(): bool
    {
        $role = strtolower(str_replace(['_', ' '], '-', (string)$this->role));
        return in_array($role, [
            'master-controller',
            'superadmin',
            'admin',
            'co-admin',
            'manager',
            'editorial',
            'editorial-team',
            'support',
            'support-team',
            'support-agent',
        ], true);
    }

    /**
     * Check granular responsibility group permission via StaffAccessService.
     */
    public function hasAreaPermission(string $area, string $action = 'view'): bool
    {
        return \App\Services\StaffAccessService::hasPermission($this, $area, $action);
    }

    /**
     * Check if user has a specific role or one of given roles.
     */
    public function hasRole(string ...$roles): bool
    {
        $normalizedRoles = array_map(fn($r) => strtolower(str_replace(['_', ' '], '-', $r)), $roles);
        $userRole = strtolower(str_replace(['_', ' '], '-', (string)$this->role));
        return in_array($userRole, $normalizedRoles, true);
    }

    /**
     * Check if user is KYC verified.
     */
    public function isVerified(): bool
    {
        return $this->verification_status === 'VERIFIED';
    }

    /**
     * Check if account is active.
     */
    public function isActive(): bool
    {
        return strtolower((string)$this->status) === 'active';
    }

    public function dealsInitiated(): HasMany
    {
        return $this->hasMany(Deal::class, 'initiator_id');
    }

    public function dealsReceived(): HasMany
    {
        return $this->hasMany(Deal::class, 'counterparty_id');
    }

    public function transactions(): HasMany
    {
        return $this->hasMany(Transaction::class);
    }

    public function deposits(): HasMany
    {
        return $this->hasMany(Deposit::class);
    }

    public function withdrawalRequests(): HasMany
    {
        return $this->hasMany(WithdrawalRequest::class);
    }

    public function withdrawalMethods(): HasMany
    {
        return $this->hasMany(WithdrawalMethod::class);
    }

    public function reviewsGiven(): HasMany
    {
        return $this->hasMany(Review::class, 'reviewer_id');
    }

    public function reviewsReceived(): HasMany
    {
        return $this->hasMany(Review::class, 'reviewee_id');
    }

    public function supportTickets(): HasMany
    {
        return $this->hasMany(SupportTicket::class);
    }

    public function notifications(): HasMany
    {
        return $this->hasMany(Notification::class);
    }

    public function conversationParticipants(): HasMany
    {
        return $this->hasMany(ConversationParticipant::class);
    }

    public function isOnline(): bool
    {
        if (!$this->show_online_status || !$this->last_seen_at) {
            return false;
        }
        $threshold = (int) config('connect.presence.online_threshold_seconds', 120);
        return $this->last_seen_at->gt(now()->subSeconds($threshold));
    }

    /**
     * Dynamically calculate profile completion metrics and missing fields mapped to Edit Profile tabs.
     */
    public function getProfileCompletion(): array
    {
        $hasText = static fn ($val): bool => is_string($val) && trim($val) !== '';
        $hasArray = static fn ($val): bool => is_array($val) && count($val) > 0;

        $checks = [
            ['key' => 'name', 'label' => 'Full Name', 'tab' => 'personal', 'done' => $hasText($this->name)],
            ['key' => 'display_name', 'label' => 'Display Name', 'tab' => 'personal', 'done' => $hasText($this->display_name ?? $this->name)],
            ['key' => 'profile_photo', 'label' => 'Profile Photo', 'tab' => 'personal', 'done' => $hasText($this->profile_photo)],
            ['key' => 'date_of_birth', 'label' => 'Date of Birth', 'tab' => 'personal', 'done' => !empty($this->date_of_birth)],
            ['key' => 'gender', 'label' => 'Gender', 'tab' => 'personal', 'done' => $hasText($this->gender)],
            ['key' => 'nid_number', 'label' => 'National ID / Passport', 'tab' => 'personal', 'done' => $hasText($this->nid_number)],
            ['key' => 'country', 'label' => 'Country', 'tab' => 'contact', 'done' => $hasText($this->country)],
            ['key' => 'city', 'label' => 'City', 'tab' => 'contact', 'done' => $hasText($this->city ?? $this->location)],
            ['key' => 'address', 'label' => 'Address', 'tab' => 'contact', 'done' => $hasText($this->address)],
            ['key' => 'phone', 'label' => 'Phone Number', 'tab' => 'contact', 'done' => $hasText($this->phone)],
            ['key' => 'headline', 'label' => 'Professional Headline', 'tab' => 'professional', 'done' => $hasText($this->headline)],
            ['key' => 'bio', 'label' => 'Professional Bio', 'tab' => 'professional', 'done' => $hasText($this->bio)],
            ['key' => 'skills', 'label' => 'Skills', 'tab' => 'skills', 'done' => $hasArray($this->skills)],
            ['key' => 'languages', 'label' => 'Languages', 'tab' => 'professional', 'done' => $hasArray($this->languages)],
            ['key' => 'education', 'label' => 'Education', 'tab' => 'education', 'done' => $hasArray($this->education)],
            ['key' => 'certifications', 'label' => 'Certifications', 'tab' => 'certifications', 'done' => $hasArray($this->certifications)],
            ['key' => 'kyc_document_path', 'label' => 'KYC Document', 'tab' => 'personal', 'done' => $hasText($this->kyc_document_path) || $this->isVerified()],
        ];

        $total = count($checks);
        $completed = count(array_filter($checks, static fn ($item) => $item['done']));
        $missing = array_values(array_map(
            static fn ($item) => ['key' => $item['key'], 'label' => $item['label'], 'tab' => $item['tab']],
            array_filter($checks, static fn ($item) => !$item['done'])
        ));

        return [
            'percentage' => $total > 0 ? (int) round(($completed / $total) * 100) : 0,
            'completed_count' => $completed,
            'total_count' => $total,
            'missing_fields' => $missing,
        ];
    }
}
