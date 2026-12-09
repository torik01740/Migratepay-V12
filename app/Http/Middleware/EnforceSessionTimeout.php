<?php

namespace App\Http\Middleware;

use App\Models\SystemSetting;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class EnforceSessionTimeout
{
    /**
     * Handle an incoming request and enforce server-side idle timeout.
     */
    public function handle(Request $request, Closure $next): Response
    {
        if (Auth::check()) {
            $user = Auth::user();
            if ($user && in_array(strtolower((string) $user->status), ['suspended', 'banned', 'inactive'], true)) {
                Auth::logout();
                $request->session()->invalidate();
                $request->session()->regenerateToken();

                if ($request->expectsJson() || $request->is('api/*')) {
                    return response()->json([
                        'success'           => false,
                        'message'           => "Your account is {$user->status}. Please contact support.",
                        'account_restricted' => true,
                    ], 403);
                }

                return redirect()->guest('/login')->with('warning', "Your account is {$user->status}. Please contact support.");
            }

            // Server-side revocation check (Log Out All Devices / Single Session Revocation)
            $sessionId = $request->hasSession() ? $request->session()->getId() : null;
            $sessionTokenVer = $request->session()->get('auth.token_version');
            $userTokenVer = (int) ($user->token_version ?? 1);
            $revokedRow = $sessionId
                ? \App\Models\StaffSession::where('session_id', $sessionId)->where('is_revoked', true)->exists()
                : false;

            if ($revokedRow || ($sessionTokenVer !== null && (int) $sessionTokenVer !== $userTokenVer)) {
                Auth::logout();
                $request->session()->invalidate();
                $request->session()->regenerateToken();

                if ($request->expectsJson() || $request->is('api/*')) {
                    return response()->json([
                        'success'         => false,
                        'message'         => 'Your session was terminated by an administrator. Please log in again.',
                        'session_revoked' => true,
                    ], 401);
                }

                return redirect()->guest('/auth')->with('warning', 'Your session was terminated. Please log in again.');
            }

            if ($sessionTokenVer === null) {
                $request->session()->put('auth.token_version', $userTokenVer);
            }

            $timeoutMinutes = (int)SystemSetting::get('security.session_timeout_minutes', 30);

            if ($timeoutMinutes > 0 && $request->session()->has('last_activity_time')) {
                $lastActivity = (int)$request->session()->get('last_activity_time');
                $elapsedSeconds = time() - $lastActivity;

                if ($elapsedSeconds > ($timeoutMinutes * 60)) {
                    $user = Auth::user();
                    Auth::logout();
                    $request->session()->invalidate();
                    $request->session()->regenerateToken();

                    if ($request->expectsJson() || $request->is('api/*')) {
                        return response()->json([
                            'success'         => false,
                            'message'         => 'Your session has expired due to inactivity. Please log in again.',
                            'session_expired' => true,
                        ], 401);
                    }

                    return redirect()->guest('/login')->with('warning', 'Your session has expired due to inactivity. Please log in again.');
                }
            }

            $request->session()->put('last_activity_time', time());
        }

        return $next($request);
    }
}

