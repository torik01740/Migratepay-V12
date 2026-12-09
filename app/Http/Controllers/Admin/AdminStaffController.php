<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\StaffActivityLog;
use App\Models\StaffSession;
use App\Models\User;
use App\Services\StaffAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class AdminStaffController extends Controller
{
    /**
     * List staff accounts with KPI metrics, filters, and hierarchy-aware permissions.
     */
    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = Auth::user();
        $staffRoles = [
            'master-controller', 'master_controller', 'superadmin',
            'admin', 'co-admin', 'manager',
            'editorial', 'editorial-team', 'support', 'support-team', 'support-agent',
        ];

        $baseQuery = User::where(function ($q) use ($staffRoles) {
            $q->whereIn(DB::raw('LOWER(role)'), $staffRoles)
                ->orWhereNotNull('staff_role_key');
        });

        $allStaffForKpi = (clone $baseQuery)->get(['id', 'status']);
        $activeCount = $allStaffForKpi->filter(fn ($u) => strtolower((string) $u->status) === 'active')->count();
        $inactiveCount = $allStaffForKpi->count() - $activeCount;
        $activeSessionsCount = StaffSession::where('is_revoked', false)
            ->where('last_activity_at', '>=', now()->subHours(2))
            ->count();

        $query = clone $baseQuery;

        if ($search = trim((string) $request->query('search', ''))) {
            $like = '%' . addcslashes($search, '%_') . '%';
            $query->where(function ($q) use ($like) {
                $q->where('name', 'like', $like)
                    ->orWhere('username', 'like', $like)
                    ->orWhere('email', 'like', $like)
                    ->orWhere('staff_code', 'like', $like);
            });
        }

        if ($roleFilter = trim((string) $request->query('role_key', 'all'))) {
            if ($roleFilter !== 'all') {
                $norm = StaffAccessService::normalizeRoleInput($roleFilter);
                if ($norm) {
                    $query->where(function ($q) use ($norm) {
                        $q->where('staff_role_key', $norm)
                            ->orWhere('role', StaffAccessService::ROLES[$norm]['legacy']);
                    });
                }
            }
        }

        if ($status = trim((string) $request->query('status', 'all'))) {
            if ($status !== 'all') {
                $query->whereRaw('LOWER(status) = ?', [strtolower($status)]);
            }
        }

        if ($resp = trim((string) $request->query('responsibility', 'all'))) {
            if ($resp !== 'all' && in_array($resp, StaffAccessService::ALL_AREAS, true)) {
                $query->whereJsonContains('staff_responsibilities', $resp);
            }
        }

        if ($from = $request->query('date_from')) {
            $query->whereDate('created_at', '>=', $from);
        }
        if ($to = $request->query('date_to')) {
            $query->whereDate('created_at', '<=', $to);
        }

        $sort = (string) $request->query('sort', 'latest');
        match ($sort) {
            'name_asc'   => $query->orderBy('name', 'asc'),
            'last_login' => $query->orderByDesc('last_login_at'),
            'oldest'     => $query->orderBy('created_at', 'asc'),
            default      => $query->orderByDesc('is_protected_master')->orderByDesc('created_at'),
        };

        $perPage = min(50, max(5, (int) $request->query('per_page', 10)));
        $paginated = $query->paginate($perPage);

        $rows = collect($paginated->items())->map(fn (User $u) => $this->formatStaffRow($u))->values();

        return response()->json([
            'success' => true,
            'summary' => [
                'total_staff'     => $allStaffForKpi->count(),
                'active_staff'    => $activeCount,
                'inactive_staff'  => $inactiveCount,
                'roles_defined'   => 4,
                'active_sessions' => $activeSessionsCount,
            ],
            'staff'      => $rows,
            'pagination' => [
                'total'        => $paginated->total(),
                'per_page'     => $paginated->perPage(),
                'current_page' => $paginated->currentPage(),
                'last_page'    => max(1, $paginated->lastPage()),
            ],
            'meta' => [
                'roles'                 => array_values(StaffAccessService::ROLES),
                'assignable_roles'      => StaffAccessService::assignableRoleKeysFor($actor),
                'responsibility_groups' => array_values(StaffAccessService::RESPONSIBILITY_GROUPS),
                'actor_access'          => StaffAccessService::getEffectiveAccess($actor),
            ],
        ]);
    }

    /**
     * Load complete single staff account details, permissions, sessions, and activity logs.
     */
    public function show(int $id): JsonResponse
    {
        $staff = User::findOrFail($id);
        if (!$staff->isStaff()) {
            return response()->json(['success' => false, 'message' => 'Account is not a staff member.'], 404);
        }

        $sessions = StaffSession::where('user_id', $staff->id)
            ->orderBy('is_revoked')
            ->orderByDesc('last_activity_at')
            ->limit(25)
            ->get()
            ->map(fn (StaffSession $s) => $this->formatSession($s, request()));

        $logs = StaffActivityLog::where('staff_id', $staff->id)
            ->orderByDesc('created_at')
            ->limit(30)
            ->get();

        return response()->json([
            'success'  => true,
            'staff'    => $this->formatStaffRow($staff, true),
            'sessions' => $sessions,
            'logs'     => $logs,
        ]);
    }

    /**
     * Create a new staff member respecting fixed role hierarchy & permissions.
     */
    public function store(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = Auth::user();

        $validated = $request->validate([
            'name'             => 'required|string|max:150',
            'username'         => 'required|string|min:3|max:60|regex:/^[a-zA-Z0-9._-]+$/|unique:users,username',
            'email'            => 'required|email|max:180|unique:users,email',
            'password'         => 'required|string|min:8|confirmed',
            'role_key'         => 'required|string|max:40',
            'status'           => 'nullable|in:Active,Suspended,Inactive',
            'responsibilities' => 'required|array|min:1',
            'responsibilities.*' => 'string',
            'permissions'      => 'nullable|array',
        ]);

        $desiredRole = StaffAccessService::normalizeRoleInput($validated['role_key']);
        if (!$desiredRole) {
            return response()->json(['success' => false, 'message' => 'Invalid fixed role title.'], 422);
        }

        try {
            $sanitized = StaffAccessService::assertCanManageStaff(
                $actor,
                null,
                $desiredRole,
                $validated['responsibilities'],
                $validated['permissions'] ?? []
            );
        } catch (\RuntimeException $ex) {
            StaffAccessService::recordActivity($actor, 'staff.create_blocked', 'Settings', null, null, null, ['reason' => $ex->getMessage()], 'blocked', $request);
            return response()->json(['success' => false, 'message' => $ex->getMessage()], 403);
        }

        $staff = DB::transaction(function () use ($validated, $sanitized, $actor) {
            $nextNum = ((int) User::max('id')) + 1;
            $code = 'MP-STAFF-' . str_pad((string) $nextNum, 4, '0', STR_PAD_LEFT);
            while (User::where('staff_code', $code)->exists()) {
                $nextNum++;
                $code = 'MP-STAFF-' . str_pad((string) $nextNum, 4, '0', STR_PAD_LEFT);
            }

            return User::create([
                'user_id_string'         => 'STF-' . time() . rand(10, 99),
                'staff_code'             => $code,
                'name'                   => trim($validated['name']),
                'display_name'           => trim($validated['name']),
                'username'               => strtolower(trim($validated['username'])),
                'email'                  => strtolower(trim($validated['email'])),
                'password'               => Hash::make($validated['password']),
                'email_verified_at'      => now(),
                'role'                   => $sanitized['legacy_role'],
                'staff_role_key'         => $sanitized['role_key'],
                'is_protected_master'    => false,
                'staff_responsibilities' => $sanitized['responsibilities'],
                'staff_permissions'      => $sanitized['permissions'],
                'status'                 => $validated['status'] ?? 'Active',
                'token_version'          => 1,
                'staff_created_by'       => $actor->id,
                'currency'               => 'BDT',
            ]);
        });

        StaffAccessService::recordActivity(
            $actor,
            'staff.created',
            'Settings',
            User::class,
            $staff->id,
            null,
            [
                'staff_code'       => $staff->staff_code,
                'role_key'         => $staff->staff_role_key,
                'responsibilities' => $staff->staff_responsibilities,
                'permissions'      => $staff->staff_permissions,
            ],
            'success',
            $request
        );

        return response()->json([
            'success' => true,
            'message' => "Staff member {$staff->name} ({$staff->staff_code}) created.",
            'staff'   => $this->formatStaffRow($staff, true),
        ], 201);
    }

    /**
     * Update an existing staff account preserving unrelated profile/credential fields.
     */
    public function update(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = Auth::user();
        $staff = User::findOrFail($id);

        if (!$staff->isStaff()) {
            return response()->json(['success' => false, 'message' => 'Target is not a staff account.'], 404);
        }

        $validated = $request->validate([
            'name'               => 'required|string|max:150',
            'username'           => ['required', 'string', 'min:3', 'max:60', 'regex:/^[a-zA-Z0-9._-]+$/', Rule::unique('users', 'username')->ignore($staff->id)],
            'email'              => ['required', 'email', 'max:180', Rule::unique('users', 'email')->ignore($staff->id)],
            'password'           => 'nullable|string|min:8|confirmed',
            'role_key'           => 'required|string|max:40',
            'status'             => 'nullable|in:Active,Suspended,Inactive',
            'responsibilities'   => 'required|array|min:1',
            'responsibilities.*' => 'string',
            'permissions'        => 'nullable|array',
        ]);

        $desiredRole = StaffAccessService::normalizeRoleInput($validated['role_key']);
        if (!$desiredRole) {
            return response()->json(['success' => false, 'message' => 'Invalid fixed role title.'], 422);
        }

        try {
            $sanitized = StaffAccessService::assertCanManageStaff(
                $actor,
                $staff,
                $desiredRole,
                $validated['responsibilities'],
                $validated['permissions'] ?? ($staff->staff_permissions ?? [])
            );
        } catch (\RuntimeException $ex) {
            StaffAccessService::recordActivity($actor, 'staff.update_blocked', 'Settings', User::class, $staff->id, null, ['reason' => $ex->getMessage()], 'blocked', $request);
            return response()->json(['success' => false, 'message' => $ex->getMessage()], 403);
        }

        $previousSnapshot = [
            'name'             => $staff->name,
            'username'         => $staff->username,
            'email'            => $staff->email,
            'role_key'         => StaffAccessService::resolveRoleKey($staff),
            'status'           => $staff->status,
            'responsibilities' => $staff->staff_responsibilities,
            'permissions'      => $staff->staff_permissions,
        ];

        $newStatus = $validated['status'] ?? $staff->status;
        if ($staff->is_protected_master && strtolower((string) $newStatus) !== 'active') {
            return response()->json(['success' => false, 'message' => 'Protected Master Controller cannot be suspended or deactivated.'], 403);
        }

        DB::transaction(function () use ($staff, $validated, $sanitized, $newStatus) {
            $updates = [
                'name'                   => trim($validated['name']),
                'display_name'           => trim($validated['name']),
                'username'               => strtolower(trim($validated['username'])),
                'email'                  => strtolower(trim($validated['email'])),
                'role'                   => $staff->is_protected_master ? $staff->role : $sanitized['legacy_role'],
                'staff_role_key'         => $staff->is_protected_master ? 'master_controller' : $sanitized['role_key'],
                'staff_responsibilities' => $sanitized['responsibilities'],
                'staff_permissions'      => $sanitized['permissions'],
                'status'                 => $newStatus,
            ];

            if (!empty($validated['password'])) {
                $updates['password'] = Hash::make($validated['password']);
            }

            $staff->update($updates);
            StaffAccessService::invalidatePermissionCache($staff);
        });

        $staff->refresh();
        if (strtolower((string) $newStatus) !== 'active') {
            StaffAccessService::logoutAllDevices($actor, $staff);
        }

        StaffAccessService::recordActivity(
            $actor,
            'staff.updated',
            'Settings',
            User::class,
            $staff->id,
            $previousSnapshot,
            [
                'name'             => $staff->name,
                'username'         => $staff->username,
                'email'            => $staff->email,
                'role_key'         => $staff->staff_role_key,
                'status'           => $staff->status,
                'responsibilities' => $staff->staff_responsibilities,
                'permissions'      => $staff->staff_permissions,
            ],
            'success',
            $request
        );

        return response()->json([
            'success' => true,
            'message' => "Staff member {$staff->name} updated and permissions synchronized.",
            'staff'   => $this->formatStaffRow($staff, true),
        ]);
    }

    /**
     * Activate / Suspend / Reactivate a staff account safely (preserving historical records).
     */
    public function toggleStatus(Request $request, int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = Auth::user();
        $staff = User::findOrFail($id);

        if ($staff->id === $actor->id) {
            return response()->json(['success' => false, 'message' => 'You cannot suspend or deactivate your own account.'], 422);
        }
        if ($staff->is_protected_master || StaffAccessService::resolveRoleKey($staff) === 'master_controller') {
            if (StaffAccessService::resolveRoleKey($actor) !== 'master_controller' || $staff->is_protected_master) {
                return response()->json(['success' => false, 'message' => 'Protected Master Controller accounts cannot be suspended.'], 403);
            }
        }
        if (StaffAccessService::getRoleRank($actor) <= StaffAccessService::getRoleRank($staff) && StaffAccessService::resolveRoleKey($actor) !== 'master_controller') {
            return response()->json(['success' => false, 'message' => 'Insufficient authority to change status for this staff member.'], 403);
        }

        $validated = $request->validate([
            'status' => 'required|in:Active,Suspended,Inactive',
        ]);

        $prev = $staff->status;
        $staff->update(['status' => $validated['status']]);
        StaffAccessService::invalidatePermissionCache($staff);

        if ($validated['status'] !== 'Active') {
            StaffAccessService::logoutAllDevices($actor, $staff);
        }

        StaffAccessService::recordActivity(
            $actor,
            $validated['status'] === 'Active' ? 'staff.reactivated' : 'staff.suspended',
            'Settings',
            User::class,
            $staff->id,
            ['status' => $prev],
            ['status' => $validated['status']],
            'success',
            $request
        );

        return response()->json([
            'success' => true,
            'message' => "Staff account status set to {$validated['status']}.",
            'staff'   => $this->formatStaffRow($staff->fresh()),
        ]);
    }

    /**
     * List sessions for a staff account.
     */
    public function sessions(int $id): JsonResponse
    {
        $staff = User::findOrFail($id);
        $sessions = StaffSession::where('user_id', $staff->id)
            ->orderBy('is_revoked')
            ->orderByDesc('last_activity_at')
            ->limit(30)
            ->get()
            ->map(fn (StaffSession $s) => $this->formatSession($s, request()));

        return response()->json(['success' => true, 'sessions' => $sessions]);
    }

    /**
     * Revoke an individual staff session cleanly.
     */
    public function revokeSession(int $id, int $sessionId): JsonResponse
    {
        /** @var User $actor */
        $actor = Auth::user();
        $session = StaffSession::where('user_id', $id)->findOrFail($sessionId);

        try {
            StaffAccessService::revokeSingleSession($actor, $session);
        } catch (\RuntimeException $ex) {
            return response()->json(['success' => false, 'message' => $ex->getMessage()], 403);
        }

        return response()->json(['success' => true, 'message' => 'Selected session terminated.']);
    }

    /**
     * Log out all devices for a staff member.
     */
    public function logoutAllDevices(int $id): JsonResponse
    {
        /** @var User $actor */
        $actor = Auth::user();
        $target = User::findOrFail($id);

        try {
            $count = StaffAccessService::logoutAllDevices($actor, $target);
        } catch (\RuntimeException $ex) {
            return response()->json(['success' => false, 'message' => $ex->getMessage()], 403);
        }

        return response()->json([
            'success'          => true,
            'message'          => "All active sessions terminated for {$target->name}.",
            'revoked_sessions' => $count,
        ]);
    }

    /**
     * Immutable Staff Activity Audit Logs viewer (filtered by staff, action, module, status, date range).
     */
    public function activityLogs(Request $request): JsonResponse
    {
        $query = StaffActivityLog::query()->orderByDesc('created_at');

        if ($staffId = $request->query('staff_id')) {
            if ($staffId !== 'all') {
                $query->where('staff_id', (int) $staffId);
            }
        }
        if ($action = trim((string) $request->query('action', ''))) {
            $query->where('action', 'like', '%' . addcslashes($action, '%_') . '%');
        }
        if ($module = trim((string) $request->query('module', 'all'))) {
            if ($module !== 'all') {
                $query->where('module', $module);
            }
        }
        if ($status = trim((string) $request->query('status', 'all'))) {
            if ($status !== 'all') {
                $query->where('status', $status);
            }
        }
        if ($from = $request->query('date_from')) {
            $query->whereDate('created_at', '>=', $from);
        }
        if ($to = $request->query('date_to')) {
            $query->whereDate('created_at', '<=', $to);
        }

        $perPage = min(50, max(10, (int) $request->query('per_page', 15)));
        $paginated = $query->paginate($perPage);

        return response()->json([
            'success'    => true,
            'logs'       => $paginated->items(),
            'pagination' => [
                'total'        => $paginated->total(),
                'per_page'     => $paginated->perPage(),
                'current_page' => $paginated->currentPage(),
                'last_page'    => max(1, $paginated->lastPage()),
            ],
        ]);
    }

    protected function formatStaffRow(User $u, bool $detailed = false): array
    {
        $access = StaffAccessService::getEffectiveAccess($u);
        $activeSessionsCount = StaffSession::where('user_id', $u->id)
            ->where('is_revoked', false)
            ->where('last_activity_at', '>=', now()->subHours(2))
            ->count();

        $base = [
            'id'                  => $u->id,
            'staff_code'          => $u->staff_code ?: ('MP-STAFF-' . str_pad((string) $u->id, 4, '0', STR_PAD_LEFT)),
            'name'                => $u->display_name ?: $u->name,
            'username'            => $u->username,
            'email'               => $u->email,
            'avatar'              => $u->profile_photo,
            'role_key'            => $access['role_key'],
            'role_title'          => $access['role_title'],
            'role_rank'           => $access['rank'],
            'is_protected_master' => (bool) $u->is_protected_master,
            'responsibilities'    => $access['responsibilities'],
            'areas_count'         => count($access['responsibilities']),
            'status'              => ucfirst(strtolower((string) ($u->status ?: 'Active'))),
            'active_sessions'     => $activeSessionsCount,
            'last_login_at'       => $u->last_login_at?->toISOString(),
            'last_login_ip'       => $u->last_login_ip,
            'created_at'          => $u->created_at?->toISOString(),
        ];

        if ($detailed) {
            $base['permissions'] = $access['permissions'];
        }

        return $base;
    }

    protected function formatSession(StaffSession $s, Request $request): array
    {
        $curSid = $request->hasSession() ? $request->session()->getId() : '';
        return [
            'id'               => $s->id,
            'device_label'     => $s->device_label ?: 'Web Session',
            'browser'          => $s->browser,
            'platform'         => $s->platform,
            'ip_address'       => $s->ip_address,
            'location_hint'    => $s->location_hint,
            'login_at'         => $s->login_at?->toISOString(),
            'last_activity_at' => $s->last_activity_at?->toISOString(),
            'is_revoked'       => (bool) $s->is_revoked,
            'is_current'       => $curSid !== '' && hash_equals($curSid, (string) $s->session_id),
        ];
    }
}
