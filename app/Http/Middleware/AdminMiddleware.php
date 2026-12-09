<?php

namespace App\Http\Middleware;

use App\Models\SystemSetting;
use App\Models\User;
use App\Services\AuditLogService;
use App\Services\StaffAccessService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class AdminMiddleware
{
    /**
     * Handle incoming administrative requests with MFA, IP, Session, Role Hierarchy, and Granular Permission guards.
     */
    public function handle(Request $request, Closure $next): Response
    {
        if (!auth()->check()) {
            if ($request->expectsJson() || $request->is('api/*')) {
                return response()->json([
                    'success' => false,
                    'message' => 'Unauthenticated.',
                ], 401);
            }
            return redirect()->guest('/login');
        }

        /** @var User $user */
        $user = auth()->user();

        if (!$user->isStaff()) {
            AuditLogService::log(
                'rbac.unauthorized_access',
                "Non-staff user {$user->id} attempted to access administrative area",
                ['user_id' => $user->id, 'role' => $user->role, 'ip' => $request->ip(), 'path' => $request->path()],
                'warning'
            );
            return $this->forbiddenResponse($request, 'Unauthorized. Administrative staff access required.');
        }

        // Sync active device session & enforce active session validity
        StaffAccessService::syncActiveSession($user, $request);

        // IP Whitelist enforcement
        $whitelist = SystemSetting::get('security.ip_whitelist');
        if (!empty($whitelist)) {
            $allowedIps = array_filter(array_map('trim', preg_split('/[,\s]+/', (string) $whitelist)));
            $clientIp = $request->ip();

            if (!empty($allowedIps) && !in_array($clientIp, $allowedIps, true) && !in_array('*', $allowedIps, true)) {
                StaffAccessService::recordActivity($user, 'security.ip_blocked', 'Settings', null, null, null, ['ip' => $clientIp], 'blocked', $request);
                return $this->forbiddenResponse($request, 'Unauthorized. Access is restricted from your IP address.');
            }
        }

        // Administrative MFA Policy Enforcement
        $roleKey = StaffAccessService::resolveRoleKey($user);
        $enforce2fa = (bool) SystemSetting::get('security.enforce_2fa', false);

        if ($enforce2fa && in_array($roleKey, ['master_controller', 'admin', 'manager'], true)) {
            if (!$user->hasTwoFactorEnabled()) {
                if ($request->expectsJson() || $request->is('api/*')) {
                    return response()->json([
                        'success'      => false,
                        'mfa_required' => true,
                        'message'      => 'Two-factor authentication enrollment is mandatory for administrative accounts.',
                    ], 403);
                }
                return redirect('/auth?mfa_setup=required');
            }

            if (!session('auth.mfa_verified', false)) {
                if ($request->expectsJson() || $request->is('api/*')) {
                    return response()->json([
                        'success'      => false,
                        'mfa_required' => true,
                        'message'      => 'Two-factor authentication verification required.',
                    ], 403);
                }
                return redirect('/auth?mfa_challenge=required');
            }
        }

        // Protected Master Controller has full unrestricted authority
        if ($roleKey === 'master_controller' && $user->is_protected_master) {
            return $next($request);
        }

        // Map API & Admin routes to exact Responsibility Area + Action
        $requirement = $this->resolveRoutePermission($request);
        if ($requirement !== null) {
            [$area, $action] = $requirement;
            if (!StaffAccessService::hasPermission($user, $area, $action)) {
                StaffAccessService::recordActivity(
                    $user,
                    'rbac.access_denied',
                    StaffAccessService::RESPONSIBILITY_GROUPS[$area]['label'] ?? $area,
                    null,
                    null,
                    null,
                    ['required' => "{$area}.{$action}", 'path' => $request->path(), 'method' => $request->method()],
                    'blocked',
                    $request
                );
                return $this->forbiddenResponse(
                    $request,
                    "Access denied: your account lacks '{$area}.{$action}' authorization."
                );
            }
        }

        return $next($request);
    }

    /**
     * Resolve exact [responsibility_area, action] tuple for any admin request.
     */
    protected function resolveRoutePermission(Request $request): ?array
    {
        $path = trim($request->path(), '/');
        $method = strtoupper($request->method());

        $actionFromMethod = match ($method) {
            'DELETE'        => 'delete',
            'POST', 'PUT', 'PATCH' => 'edit',
            default         => 'view',
        };

        // Support SPA deep URLs (/faitor/<section>) directly typed by staff
        if ($path === 'faitor') {
            return ['core_operations', 'view'];
        }
        if (str_starts_with($path, 'faitor/')) {
            $seg = strtolower(explode('/', $path)[1] ?? '');
            return match ($seg) {
                'projectsubmissions', 'projects', 'connectoversight', 'connect' => ['core_operations', 'view'],
                'blog', 'categories', 'media', 'reviews' => ['content_engine', 'view'],
                'banners', 'bannereditor', 'coupons', 'couponeditor', 'couponanalytics', 'announcements', 'broadcastcomposer', 'broadcastanalytics', 'broadcasts' => ['promotion_marketing', 'view'],
                'deposits', 'withdrawals', 'gateways', 'charges', 'ledger', 'analytics' => ['financial_control', 'view'],
                'users', 'deals', 'disputes', 'support', 'knowledgebase', 'kb', 'ailivechat', 'aichat', 'reports' => ['users_support', 'view'],
                'staffsettings', 'staff', 'staff-privileges', 'staffprivileges', 'usersettings', 'sitesettings', 'menus', 'security', 'backup', 'alerts' => ['settings', 'view'],
                default => null,
            };
        }

        // Settings Group
        if ($request->is('api/admin/staff*', 'api/admin/menus*', 'api/admin/security*', 'api/admin/site-settings*', 'api/admin/backup*', 'api/admin/alerts*')) {
            if ($request->is('api/admin/staff/*/sessions/*', 'api/admin/staff/*/logout-all', 'api/admin/menus/*/publish')) {
                return ['settings', 'manage'];
            }
            if ($method === 'POST' && ($path === 'api/admin/staff' || $path === 'api/admin/menus')) {
                return ['settings', 'create'];
            }
            return ['settings', $actionFromMethod];
        }

        // Financial Control Group
        if ($request->is('api/admin/deposits*', 'api/admin/withdrawals*', 'api/admin/gateway-settings*', 'api/admin/payment-gateways*', 'api/admin/charges*', 'api/admin/commission-tiers*', 'api/admin/ledger*', 'api/admin/analytics*')) {
            if ($request->is('*/approve', '*/process', '*/complete')) {
                return ['financial_control', 'approve'];
            }
            if ($request->is('*/reject', '*/fail', '*/reverse')) {
                return ['financial_control', 'reject'];
            }
            if ($request->is('*/export*')) {
                return ['financial_control', 'export'];
            }
            if ($request->is('*/toggle', '*/test-connection', '*/duplicate')) {
                return ['financial_control', 'manage'];
            }
            if ($method === 'POST' && ($request->is('api/admin/payment-gateways', 'api/admin/charges*', 'api/admin/commission-tiers*', 'api/admin/ledger/expenses'))) {
                return ['financial_control', 'create'];
            }
            return ['financial_control', $actionFromMethod];
        }

        // Core Operations Group
        if ($request->is('api/admin/deals*', 'api/admin/projects*', 'api/admin/connect*')) {
            if ($request->is('*/approve-funds')) {
                return ['financial_control', 'approve'];
            }
            if ($request->is('*/intervene', '*/lock', '*/unlock', '*/notice')) {
                return ['core_operations', 'manage'];
            }
            return ['core_operations', $actionFromMethod];
        }

        // Content Engine Group
        if ($request->is('api/admin/blog*', 'api/admin/cms*', 'api/admin/categories*', 'api/categories*', 'api/admin/media*', 'api/admin/reviews*')) {
            if ($method === 'POST' && ($path === 'api/admin/blog' || $path === 'api/admin/categories' || $path === 'api/categories' || $path === 'api/admin/media/upload')) {
                return ['content_engine', 'create'];
            }
            if ($request->is('*/duplicate', '*/bulk', '*/approve', '*/reject', '*/moderate')) {
                return ['content_engine', 'manage'];
            }
            return ['content_engine', $actionFromMethod];
        }

        // Promotion & Marketing Group
        if ($request->is('api/admin/banners*', 'api/admin/coupons*', 'api/admin/announcements*', 'api/admin/broadcasts*')) {
            if ($request->is('*/analytics*', '*/export*')) {
                return ['promotion_marketing', 'view'];
            }
            if ($request->is('*/send', '*/publish', '*/pause', '*/duplicate', '*/toggle')) {
                return ['promotion_marketing', 'manage'];
            }
            if ($method === 'POST' && ($path === 'api/admin/banners' || $path === 'api/admin/coupons' || $path === 'api/admin/announcements' || $path === 'api/admin/broadcasts')) {
                return ['promotion_marketing', 'create'];
            }
            return ['promotion_marketing', $actionFromMethod];
        }

        // Users & Support Group
        if ($request->is('api/admin/users*', 'api/users*', 'api/admin/disputes*', 'api/admin/reports*', 'api/admin/support-tickets*', 'api/admin/knowledge-base*', 'api/admin/ai-*')) {
            if ($request->is('api/admin/users/*/wallet-adjustment')) {
                return ['financial_control', 'manage'];
            }
            if ($request->is('api/admin/disputes/*/resolve', 'api/admin/reports/*/resolve')) {
                return ['users_support', 'approve'];
            }
            if ($request->is('*/assign', '*/status', '*/priority', '*/close', '*/request-evidence', '*/suspend', '*/ban', '*/activate', '*/bulk')) {
                return ['users_support', 'manage'];
            }
            if ($method === 'POST' && ($path === 'api/admin/support-tickets' || $path === 'api/admin/knowledge-base' || $path === 'api/admin/knowledge-base/categories')) {
                return ['users_support', 'create'];
            }
            return ['users_support', $actionFromMethod];
        }

        return null;
    }

    protected function forbiddenResponse(Request $request, string $message): Response
    {
        if ($request->expectsJson() || $request->is('api/*')) {
            return response()->json([
                'success' => false,
                'message' => $message,
            ], 403);
        }

        abort(403, $message);
    }
}
