<?php

namespace App\Services;

use App\Models\StaffActivityLog;
use App\Models\StaffSession;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;

class StaffAccessService
{
    /**
     * Exact four fixed system roles and their numeric authority ranks.
     */
    public const ROLES = [
        'master_controller' => [
            'key'       => 'master_controller',
            'title'     => 'Master Controller',
            'rank'      => 400,
            'legacy'    => 'superadmin',
            'badge_bg'  => '#FEF3C7',
            'badge_fg'  => '#92400E',
        ],
        'admin' => [
            'key'       => 'admin',
            'title'     => 'Admin',
            'rank'      => 300,
            'legacy'    => 'admin',
            'badge_bg'  => '#DBEAFE',
            'badge_fg'  => '#1E40AF',
        ],
        'manager' => [
            'key'       => 'manager',
            'title'     => 'Manager',
            'rank'      => 200,
            'legacy'    => 'co-admin',
            'badge_bg'  => '#F3E8FF',
            'badge_fg'  => '#6B21A8',
        ],
        'support_agent' => [
            'key'       => 'support_agent',
            'title'     => 'Support Agent',
            'rank'      => 100,
            'legacy'    => 'support-team',
            'badge_bg'  => '#DCFCE7',
            'badge_fg'  => '#166534',
        ],
    ];

    /**
     * Exact six Admin Tower responsibility groups mapped to real modules and granular actions.
     */
    public const RESPONSIBILITY_GROUPS = [
        'core_operations' => [
            'key'         => 'core_operations',
            'label'       => 'Core Operations',
            'description' => 'Manage Control Tower, Project Submissions, and Connect Oversight.',
            'modules'     => ['Dashboard', 'ProjectSubmissions', 'ConnectOversight'],
            'actions'     => ['view', 'manage', 'approve', 'export'],
        ],
        'content_engine' => [
            'key'         => 'content_engine',
            'label'       => 'Content Engine',
            'description' => 'Manage blogs, deal categories, Media Vault, and reviews.',
            'modules'     => ['Blog', 'Categories', 'Media', 'Reviews'],
            'actions'     => ['view', 'create', 'edit', 'delete', 'manage'],
        ],
        'promotion_marketing' => [
            'key'         => 'promotion_marketing',
            'label'       => 'Promotion & Marketing',
            'description' => 'Handle notice banners, fee coupons, and broadcast alerts.',
            'modules'     => ['Banners', 'BannerEditor', 'Coupons', 'CouponEditor', 'CouponAnalytics', 'Announcements', 'BroadcastComposer', 'BroadcastAnalytics'],
            'actions'     => ['view', 'create', 'edit', 'delete', 'manage', 'export'],
        ],
        'financial_control' => [
            'key'         => 'financial_control',
            'label'       => 'Financial Control',
            'description' => 'Manage payments, deposits, withdrawals, gateways, commissions, and ledger.',
            'modules'     => ['Deposits', 'Withdrawals', 'Gateways', 'Charges', 'Ledger', 'Analytics'],
            'actions'     => ['view', 'create', 'edit', 'approve', 'reject', 'manage', 'export'],
        ],
        'users_support' => [
            'key'         => 'users_support',
            'label'       => 'Users & Support',
            'description' => 'Manage user directory, disputes, support queue, and knowledge base.',
            'modules'     => ['Users', 'Deals', 'Support', 'KnowledgeBase', 'AiLiveChat'],
            'actions'     => ['view', 'create', 'edit', 'delete', 'approve', 'reject', 'manage', 'export'],
        ],
        'settings' => [
            'key'         => 'settings',
            'label'       => 'Settings',
            'description' => 'Access navigation menus, staff privileges, branding, security, and backups.',
            'modules'     => ['StaffSettings', 'SiteSettings', 'Menus', 'Security', 'Backup', 'Alerts'],
            'actions'     => ['view', 'create', 'edit', 'delete', 'manage'],
        ],
    ];

    public const ALL_AREAS = [
        'core_operations',
        'content_engine',
        'promotion_marketing',
        'financial_control',
        'users_support',
        'settings',
    ];

    public const ALL_ACTIONS = ['view', 'create', 'edit', 'delete', 'approve', 'reject', 'manage', 'export'];

    /**
     * Resolve effective fixed role key for any User record cleanly.
     */
    public static function resolveRoleKey(User $user): ?string
    {
        $key = strtolower(str_replace(['-', ' '], '_', (string) ($user->staff_role_key ?? '')));
        if (isset(self::ROLES[$key])) {
            return $key;
        }

        $legacy = strtolower(str_replace(['_', ' '], '-', (string) ($user->role ?? '')));
        return match ($legacy) {
            'superadmin', 'master-controller' => 'master_controller',
            'admin' => $user->is_protected_master ? 'master_controller' : 'admin',
            'co-admin', 'manager', 'editorial', 'editorial-team' => 'manager',
            'support', 'support-team', 'support-agent' => 'support_agent',
            default => null,
        };
    }

    public static function getRoleRank(User $user): int
    {
        $key = self::resolveRoleKey($user);
        return $key ? self::ROLES[$key]['rank'] : 0;
    }

    public static function getRoleTitle(User $user): string
    {
        $key = self::resolveRoleKey($user);
        return $key ? self::ROLES[$key]['title'] : ucfirst((string) $user->role);
    }

    /**
     * Normalize requested role title/key into canonical role key.
     */
    public static function normalizeRoleInput(string $input): ?string
    {
        $clean = strtolower(str_replace(['-', ' '], '_', trim($input)));
        if (isset(self::ROLES[$clean])) {
            return $clean;
        }
        return match ($clean) {
            'superadmin', 'super_administrator' => 'master_controller',
            'co_admin' => 'manager',
            'support', 'support_team' => 'support_agent',
            default => null,
        };
    }

    /**
     * Maximum permitted responsibility groups allowed for a given fixed role.
     */
    public static function maxAreasForRole(string $roleKey): array
    {
        return match ($roleKey) {
            'support_agent' => ['promotion_marketing', 'users_support'],
            default         => self::ALL_AREAS,
        };
    }

    /**
     * Maximum permitted actions allowed for a given role + area.
     */
    public static function maxActionsForRoleArea(string $roleKey, string $area): array
    {
        $supported = self::RESPONSIBILITY_GROUPS[$area]['actions'] ?? [];
        if ($roleKey === 'support_agent') {
            return array_values(array_diff($supported, ['delete']));
        }
        return $supported;
    }

    /**
     * Compute effective cached responsibilities & granular permissions enforced by server hierarchy.
     */
    public static function getEffectiveAccess(User $user): array
    {
        $cacheKey = "staff_rbac:{$user->id}:v" . (int) ($user->token_version ?? 1) . ':' . ($user->updated_at?->timestamp ?? 0);

        return Cache::remember($cacheKey, 300, function () use ($user) {
            $roleKey = self::resolveRoleKey($user);
            if (!$roleKey || !$user->isStaff()) {
                return [
                    'role_key'         => null,
                    'role_title'       => 'User',
                    'rank'             => 0,
                    'responsibilities' => [],
                    'permissions'      => [],
                    'allowed_modules'  => [],
                ];
            }

            if ($roleKey === 'master_controller' && $user->is_protected_master) {
                $fullPerms = [];
                foreach (self::RESPONSIBILITY_GROUPS as $area => $meta) {
                    $fullPerms[$area] = $meta['actions'];
                }
                return [
                    'role_key'         => 'master_controller',
                    'role_title'       => 'Master Controller',
                    'rank'             => 400,
                    'responsibilities' => self::ALL_AREAS,
                    'permissions'      => $fullPerms,
                    'allowed_modules'  => self::collectModulesForAreas(self::ALL_AREAS),
                ];
            }

            $maxAreas = self::maxAreasForRole($roleKey);
            $storedAreas = is_array($user->staff_responsibilities) ? $user->staff_responsibilities : null;
            if ($storedAreas === null) {
                $storedAreas = match ($roleKey) {
                    'master_controller', 'admin' => self::ALL_AREAS,
                    'manager'       => ['core_operations', 'content_engine', 'promotion_marketing', 'financial_control', 'users_support'],
                    'support_agent' => ['promotion_marketing', 'users_support'],
                };
            }

            // Intersect with role's ceiling (prevents bypassing authority via stale DB/API values)
            $effectiveAreas = array_values(array_intersect($storedAreas, $maxAreas));
            $storedPerms = is_array($user->staff_permissions) ? $user->staff_permissions : [];
            $effectivePerms = [];

            foreach ($effectiveAreas as $area) {
                $roleCapActions = self::maxActionsForRoleArea($roleKey, $area);
                if (isset($storedPerms[$area]) && is_array($storedPerms[$area])) {
                    $actions = array_values(array_intersect($storedPerms[$area], $roleCapActions));
                } else {
                    // Default safe action set without auto-granting delete to non-master
                    $actions = $roleKey === 'master_controller'
                        ? $roleCapActions
                        : array_values(array_diff($roleCapActions, ['delete']));
                }
                if (!empty($actions)) {
                    $effectivePerms[$area] = $actions;
                }
            }

            return [
                'role_key'         => $roleKey,
                'role_title'       => self::ROLES[$roleKey]['title'],
                'rank'             => self::ROLES[$roleKey]['rank'],
                'responsibilities' => array_keys($effectivePerms),
                'permissions'      => $effectivePerms,
                'allowed_modules'  => self::collectModulesForAreas(array_keys($effectivePerms)),
            ];
        });
    }

    public static function invalidatePermissionCache(User $user): void
    {
        $cacheKey = "staff_rbac:{$user->id}:v" . (int) ($user->token_version ?? 1) . ':' . ($user->updated_at?->timestamp ?? 0);
        Cache::forget($cacheKey);
    }

    public static function collectModulesForAreas(array $areas): array
    {
        $modules = [];
        foreach ($areas as $area) {
            if (isset(self::RESPONSIBILITY_GROUPS[$area])) {
                $modules = array_merge($modules, self::RESPONSIBILITY_GROUPS[$area]['modules']);
            }
        }
        return array_values(array_unique($modules));
    }

    /**
     * Check whether a staff member has a specific responsibility area & granular action.
     */
    public static function hasPermission(User $user, string $area, string $action = 'view'): bool
    {
        if (!$user->isStaff()) {
            return false;
        }
        $access = self::getEffectiveAccess($user);
        if ($access['role_key'] === 'master_controller' && $user->is_protected_master) {
            return true;
        }
        $allowedActions = $access['permissions'][$area] ?? [];
        if ($action === 'delete' && $access['role_key'] === 'support_agent') {
            return false;
        }
        return in_array($action, $allowedActions, true);
    }

    /**
     * Roles that the acting administrator is permitted to assign or create.
     */
    public static function assignableRoleKeysFor(User $actor): array
    {
        $actorRole = self::resolveRoleKey($actor);
        return match ($actorRole) {
            'master_controller' => ['master_controller', 'admin', 'manager', 'support_agent'],
            'admin'             => ['admin', 'manager', 'support_agent'],
            'manager'           => ['support_agent'],
            default             => [],
        };
    }

    /**
     * Validate actor authority before modifying or assigning target staff role, responsibilities & permissions.
     */
    public static function assertCanManageStaff(
        User $actor,
        ?User $target,
        string $desiredRoleKey,
        array $desiredAreas,
        array $desiredPerms
    ): array {
        $actorRole = self::resolveRoleKey($actor);
        $actorRank = self::getRoleRank($actor);

        if (!$actorRole || $actorRank < self::ROLES['manager']['rank']) {
            throw new RuntimeException('Your role does not permit managing staff accounts.');
        }

        if (!isset(self::ROLES[$desiredRoleKey])) {
            throw new RuntimeException('Invalid role selection.');
        }

        // Prevent creating/assigning roles above actor's permitted ceiling
        if (!in_array($desiredRoleKey, self::assignableRoleKeysFor($actor), true)) {
            throw new RuntimeException("Insufficient authority to assign role '{$desiredRoleKey}'.");
        }

        // Existing target checks
        if ($target) {
            if ($target->id === $actor->id) {
                $currentTargetRole = self::resolveRoleKey($target);
                if ($desiredRoleKey !== $currentTargetRole) {
                    throw new RuntimeException('Self-promotion or changing your own role is prohibited.');
                }
            }

            $targetRole = self::resolveRoleKey($target);
            $targetRank = self::getRoleRank($target);

            // Protect protected Master Controller from non-master tampering
            if (($target->is_protected_master || $targetRole === 'master_controller') && $actorRole !== 'master_controller') {
                throw new RuntimeException('Protected Master Controller accounts cannot be modified by lower-ranked administrators.');
            }

            // Admin cannot edit a higher role; Manager cannot edit Admin or Manager peer accounts unless specifically Support Agent
            if ($actorRole !== 'master_controller') {
                if ($targetRank > $actorRank) {
                    throw new RuntimeException('You cannot modify a higher-ranked administrator.');
                }
                if ($actorRole === 'manager' && $targetRank >= $actorRank && $target->id !== $actor->id) {
                    throw new RuntimeException('Managers can only manage Support Agent accounts.');
                }
            }
        }

        // Enforce role ceilings on areas & permissions AND prevent granting permissions actor lacks
        $actorAccess = self::getEffectiveAccess($actor);
        $roleMaxAreas = self::maxAreasForRole($desiredRoleKey);

        foreach ($desiredAreas as $area) {
            if (!isset(self::RESPONSIBILITY_GROUPS[$area])) {
                throw new RuntimeException("Unknown responsibility area: {$area}");
            }
            if (!in_array($area, $roleMaxAreas, true)) {
                throw new RuntimeException("Role '" . self::ROLES[$desiredRoleKey]['title'] . "' cannot access responsibility area '{$area}'.");
            }
            if ($actorRole !== 'master_controller' && !in_array($area, $actorAccess['responsibilities'], true)) {
                throw new RuntimeException("You cannot assign responsibility '{$area}' that exceeds your own access.");
            }
        }

        $sanitizedPerms = [];
        foreach ($desiredAreas as $area) {
            $roleCapActions = self::maxActionsForRoleArea($desiredRoleKey, $area);
            $requestedActions = is_array($desiredPerms[$area] ?? null) ? $desiredPerms[$area] : ['view'];

            foreach ($requestedActions as $act) {
                if ($act === 'delete' && $desiredRoleKey === 'support_agent') {
                    throw new RuntimeException('Support Agents can never receive deletion permission.');
                }
                if (!in_array($act, $roleCapActions, true)) {
                    continue;
                }
                if ($actorRole !== 'master_controller' && !in_array($act, $actorAccess['permissions'][$area] ?? [], true)) {
                    throw new RuntimeException("Cannot grant '{$area}.{$act}' beyond your own authority.");
                }
            }

            $validActions = array_values(array_intersect($requestedActions, $roleCapActions));
            if (empty($validActions)) {
                $validActions = ['view'];
            }
            $sanitizedPerms[$area] = $validActions;
        }

        return [
            'role_key'         => $desiredRoleKey,
            'legacy_role'      => self::ROLES[$desiredRoleKey]['legacy'],
            'responsibilities' => array_values(array_unique($desiredAreas)),
            'permissions'      => $sanitizedPerms,
        ];
    }

    /**
     * Record an immutable, tamper-resistant staff activity log entry.
     */
    public static function recordActivity(
        ?User $actor,
        string $action,
        string $module,
        ?string $targetType = null,
        mixed $targetId = null,
        ?array $previousValues = null,
        ?array $newValues = null,
        string $status = 'success',
        ?Request $request = null
    ): void {
        try {
            $req = $request ?? request();
            $roleAtAction = $actor ? self::getRoleTitle($actor) : 'System';

            StaffActivityLog::create([
                'staff_id'          => $actor?->id,
                'staff_code'        => $actor?->staff_code,
                'staff_name'        => $actor?->display_name ?: ($actor?->name ?: 'System'),
                'role_at_action'    => $roleAtAction,
                'action'            => $action,
                'module'            => $module,
                'target_type'       => $targetType,
                'target_id'         => $targetId !== null ? (string) $targetId : null,
                'previous_values'   => self::redactSensitive($previousValues),
                'new_values'        => self::redactSensitive($newValues),
                'ip_address'        => $req?->ip() ?? '127.0.0.1',
                'user_agent'        => Str::limit((string) ($req?->userAgent() ?? ''), 490),
                'status'            => $status,
                'request_reference' => $req?->method() . ' ' . $req?->path(),
                'created_at'        => now(),
            ]);

            AuditLogService::log(
                $action,
                $actor,
                $targetType,
                $targetId,
                ['module' => $module, 'status' => $status]
            );
        } catch (\Throwable $e) {
            // Never disrupt business operations if audit logging fails
        }
    }

    protected static function redactSensitive(?array $values): ?array
    {
        if ($values === null) {
            return null;
        }
        $secretKeys = ['password', 'password_confirmation', 'token', 'remember_token', 'two_factor_secret', 'api_key', 'secret'];
        $clean = [];
        foreach ($values as $k => $v) {
            if (in_array(strtolower((string) $k), $secretKeys, true)) {
                $clean[$k] = '[REDACTED]';
            } elseif (is_array($v)) {
                $clean[$k] = self::redactSensitive($v);
            } else {
                $clean[$k] = $v;
            }
        }
        return $clean;
    }

    /**
     * Track/update active staff session metadata for device session management.
     */
    public static function syncActiveSession(User $user, Request $request): void
    {
        if (!$user->isStaff()) {
            return;
        }

        $sessionId = $request->hasSession() ? $request->session()->getId() : null;
        if (!$sessionId) {
            return;
        }

        $ua = (string) $request->userAgent();
        [$browser, $platform, $deviceLabel] = self::parseUserAgent($ua);

        $existing = StaffSession::where('session_id', $sessionId)->first();
        if ($existing) {
            if (!$existing->is_revoked) {
                $existing->update([
                    'last_activity_at' => now(),
                    'ip_address'       => $request->ip(),
                ]);
            }
            return;
        }

        StaffSession::create([
            'user_id'          => $user->id,
            'session_id'       => $sessionId,
            'device_label'     => $deviceLabel,
            'browser'          => $browser,
            'platform'         => $platform,
            'ip_address'       => $request->ip(),
            'location_hint'    => $request->ip() === '127.0.0.1' ? 'Local Network' : null,
            'login_at'         => now(),
            'last_activity_at' => now(),
            'is_revoked'       => false,
        ]);
    }

    /**
     * Revoke a single session (DB session table + StaffSession row + audit).
     */
    public static function revokeSingleSession(User $actor, StaffSession $session): void
    {
        $target = User::findOrFail($session->user_id);
        self::assertCanTouchSessions($actor, $target);

        DB::transaction(function () use ($actor, $target, $session) {
            $session->update([
                'is_revoked' => true,
                'revoked_by' => $actor->id,
                'revoked_at' => now(),
            ]);

            if (config('session.driver') === 'database') {
                DB::table(config('session.table', 'sessions'))
                    ->where('id', $session->session_id)
                    ->delete();
            }

            self::recordActivity(
                $actor,
                'staff.session_revoked',
                'Settings',
                StaffSession::class,
                $session->id,
                ['session_id' => substr($session->session_id, 0, 8) . '...', 'ip' => $session->ip_address],
                ['revoked' => true, 'target_staff_id' => $target->id]
            );
        });
    }

    /**
     * Terminate all sessions, remember-me tokens, and increment token_version for a staff account.
     */
    public static function logoutAllDevices(User $actor, User $target): int
    {
        self::assertCanTouchSessions($actor, $target);

        return DB::transaction(function () use ($actor, $target) {
            $revokedCount = StaffSession::where('user_id', $target->id)
                ->where('is_revoked', false)
                ->update([
                    'is_revoked' => true,
                    'revoked_by' => $actor->id,
                    'revoked_at' => now(),
                    'updated_at' => now(),
                ]);

            $target->token_version = (int) ($target->token_version ?? 1) + 1;
            $target->session_invalidated_at = now();
            $target->remember_token = Str::random(60);
            $target->save();

            self::invalidatePermissionCache($target);

            if (config('session.driver') === 'database') {
                DB::table(config('session.table', 'sessions'))
                    ->where('user_id', $target->id)
                    ->delete();
            }

            self::recordActivity(
                $actor,
                'staff.logout_all_devices',
                'Settings',
                User::class,
                $target->id,
                null,
                ['revoked_sessions' => $revokedCount, 'new_token_version' => $target->token_version]
            );

            return $revokedCount;
        });
    }

    protected static function assertCanTouchSessions(User $actor, User $target): void
    {
        $actorRole = self::resolveRoleKey($actor);
        $targetRole = self::resolveRoleKey($target);

        if ($actor->id === $target->id) {
            return;
        }
        if (($target->is_protected_master || $targetRole === 'master_controller') && $actorRole !== 'master_controller') {
            throw new RuntimeException('Cannot terminate sessions of a protected Master Controller.');
        }
        if (self::getRoleRank($actor) <= self::getRoleRank($target) && $actorRole !== 'master_controller') {
            throw new RuntimeException('You cannot terminate sessions for an equal or higher-ranked staff member.');
        }
    }

    protected static function parseUserAgent(string $ua): array
    {
        $browser = match (true) {
            str_contains($ua, 'Edg')     => 'Microsoft Edge',
            str_contains($ua, 'Chrome')  => 'Google Chrome',
            str_contains($ua, 'Firefox') => 'Mozilla Firefox',
            str_contains($ua, 'Safari')  => 'Safari',
            default                      => 'Desktop Browser',
        };
        $platform = match (true) {
            str_contains($ua, 'Windows') => 'Windows',
            str_contains($ua, 'Mac')     => 'macOS',
            str_contains($ua, 'Android') => 'Android',
            str_contains($ua, 'iPhone')  => 'iOS',
            str_contains($ua, 'Linux')   => 'Linux',
            default                      => 'Unknown OS',
        };
        return [$browser, $platform, "{$browser} on {$platform}"];
    }
}
