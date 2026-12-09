<?php

namespace App\Http\Controllers;

use App\Models\Notification;
use App\Models\SystemSetting;
use App\Models\User;
use App\Services\AuditLogService;
use App\Services\MfaService;
use App\Services\StaffAccessService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;

class AuthController extends Controller
{
    /**
     * Authenticate a user and start their session.
     */
    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email'    => 'required|email',
            'password' => 'required',
        ]);

        $credentials['email'] = strtolower(trim($credentials['email']));
        $throttleKey = 'login:' . $request->ip() . '|' . $credentials['email'];
        $maxAttempts = (int)SystemSetting::get('security.max_failed_logins', 5);

        if (RateLimiter::tooManyAttempts($throttleKey, $maxAttempts)) {
            $seconds = RateLimiter::availableIn($throttleKey);
            AuditLogService::log(
                'auth.lockout',
                "Account temporarily locked due to excessive failed logins: {$credentials['email']}",
                ['email' => $credentials['email'], 'ip' => $request->ip(), 'max_attempts' => $maxAttempts, 'retry_after_seconds' => $seconds],
                'warning'
            );

            return response()->json([
                'success' => false,
                'message' => "Too many failed login attempts. Account temporarily locked. Please try again in {$seconds} seconds.",
            ], 429);
        }

        if (Auth::attempt($credentials, true)) {
            RateLimiter::clear($throttleKey);
            $user = Auth::user();

            // Check if user is suspended or banned
            if (in_array(strtolower($user->status), ['suspended', 'banned', 'inactive'])) {
                AuditLogService::log(
                    'auth.login_blocked',
                    "Blocked login attempt for suspended/inactive user: {$user->email}",
                    ['user_id' => $user->id, 'status' => $user->status, 'ip' => $request->ip()],
                    'warning'
                );

                Auth::logout();
                $request->session()->invalidate();
                return response()->json([
                    'success' => false,
                    'message' => "Your account is {$user->status}. Please contact support.",
                ], 403);
            }

            $request->session()->regenerate();

            // Check if two-factor authentication is active on this account
            if ($user->hasTwoFactorEnabled()) {
                $request->session()->put('mfa.pending_user_id', $user->id);
                $request->session()->put('mfa.pending_remember', $request->boolean('remember', true));
                $request->session()->put('mfa.pending_expires_at', now()->addMinutes(5)->timestamp);

                AuditLogService::log(
                    'mfa.challenge_prompted',
                    "MFA challenge prompted for user: {$user->email}",
                    ['user_id' => $user->id, 'ip' => $request->ip()]
                );

                Auth::logout();

                return response()->json([
                    'success'      => true,
                    'requires_mfa' => true,
                    'message'      => 'Two-factor authentication code required.',
                    'email'        => $user->email,
                ]);
            }

            $request->session()->put('auth.mfa_verified', true);
            $request->session()->put('auth.token_version', (int) ($user->token_version ?? 1));

            $user->forceFill([
                'last_login_at' => now(),
                'last_login_ip' => $request->ip(),
            ])->save();

            if ($user->isStaff()) {
                StaffAccessService::syncActiveSession($user, $request);
                StaffAccessService::recordActivity($user, 'staff.login', 'Authentication', User::class, $user->id, null, ['ip' => $request->ip()], 'success', $request);
            }

            AuditLogService::log(
                'auth.login_success',
                "User {$user->email} logged in successfully",
                ['user_id' => $user->id, 'role' => $user->role, 'ip' => $request->ip()]
            );

            return response()->json([
                'success'          => true,
                'message'          => 'Login successful',
                'user'             => $user,
                'role'             => $user->role,
                'effective_access' => $user->isStaff() ? StaffAccessService::getEffectiveAccess($user) : null,
                'redirect'         => $user->isStaff() ? '/faitor' : '/dashboard',
            ]);
        }

        RateLimiter::hit($throttleKey, 300);

        $attemptedUser = User::where('email', $credentials['email'])->first(['id', 'role', 'staff_code', 'name', 'staff_role_key', 'is_protected_master']);
        if ($attemptedUser && $attemptedUser->isStaff()) {
            StaffAccessService::recordActivity($attemptedUser, 'staff.login_failed', 'Authentication', User::class, $attemptedUser->id, null, ['email' => $credentials['email'], 'ip' => $request->ip()], 'failed', $request);
        }

        AuditLogService::log(
            'auth.login_failed',
            "Failed login attempt for {$credentials['email']}",
            ['email' => $credentials['email'], 'ip' => $request->ip()],
            'warning'
        );

        return response()->json([
            'success' => false,
            'message' => 'The provided credentials do not match our records.',
        ], 401);
    }

    /**
     * Terminate the user session.
     */
    public function logout(Request $request): JsonResponse
    {
        if ($user = Auth::user()) {
            if ($user->isStaff()) {
                $sid = $request->hasSession() ? $request->session()->getId() : null;
                if ($sid) {
                    \App\Models\StaffSession::where('session_id', $sid)->update(['is_revoked' => true, 'revoked_at' => now()]);
                }
                StaffAccessService::recordActivity($user, 'staff.logout', 'Authentication', User::class, $user->id, null, ['ip' => $request->ip()], 'success', $request);
            }
            AuditLogService::log('auth.logout', "User {$user->email} logged out", ['user_id' => $user->id, 'ip' => $request->ip()]);
        }

        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json([
            'success' => true,
            'message' => 'Logged out successfully.',
        ]);
    }

    /**
     * Complete MFA challenge during login authentication.
     */
    public function verifyMfa(Request $request, MfaService $mfaService): JsonResponse
    {
        $request->validate([
            'code' => 'required|string',
        ]);

        $throttleKey = 'mfa_verify:' . $request->ip();
        if (RateLimiter::tooManyAttempts($throttleKey, 5)) {
            $seconds = RateLimiter::availableIn($throttleKey);
            return response()->json([
                'success' => false,
                'message' => "Too many invalid attempts. Please try again in {$seconds} seconds.",
            ], 429);
        }

        $pendingUserId = $request->session()->get('mfa.pending_user_id');
        $expiresAt = $request->session()->get('mfa.pending_expires_at', 0);

        if (!$pendingUserId || now()->timestamp > $expiresAt) {
            return response()->json([
                'success' => false,
                'message' => 'Two-factor authentication session expired. Please log in again.',
            ], 401);
        }

        $user = User::find($pendingUserId);
        if (!$user) {
            return response()->json([
                'success' => false,
                'message' => 'User account not found.',
            ], 404);
        }

        $verification = $mfaService->verifyCodeOrRecovery($user, $request->input('code'));

        if (!$verification['valid']) {
            RateLimiter::hit($throttleKey, 300);
            return response()->json([
                'success' => false,
                'message' => 'Invalid authentication code or recovery code.',
            ], 422);
        }

        RateLimiter::clear($throttleKey);

        $remember = (bool)$request->session()->get('mfa.pending_remember', true);
        Auth::login($user, $remember);

        $request->session()->forget(['mfa.pending_user_id', 'mfa.pending_remember', 'mfa.pending_expires_at']);
        $request->session()->put('auth.mfa_verified', true);
        $request->session()->put('auth.token_version', (int) ($user->token_version ?? 1));
        $request->session()->regenerate();

        $user->forceFill([
            'last_login_at' => now(),
            'last_login_ip' => $request->ip(),
        ])->save();

        if ($user->isStaff()) {
            StaffAccessService::syncActiveSession($user, $request);
            StaffAccessService::recordActivity($user, 'staff.login_mfa', 'Authentication', User::class, $user->id, null, ['type' => $verification['type']], 'success', $request);
        }

        AuditLogService::log(
            'auth.login_success_mfa',
            "User {$user->email} completed MFA challenge ({$verification['type']}) and logged in successfully",
            ['user_id' => $user->id, 'type' => $verification['type'], 'ip' => $request->ip()]
        );

        return response()->json([
            'success'  => true,
            'message'  => 'Two-factor authentication verified successfully.',
            'user'     => $user,
            'role'     => $user->role,
            'redirect' => $user->isStaff() ? '/faitor' : '/dashboard',
        ]);
    }

    /**
     * Register a new user account.
     */
    public function register(Request $request): JsonResponse
    {
        if ($request->has('email')) {
            $request->merge(['email' => strtolower(trim((string) $request->input('email')))]);
        }
        if ($request->has('username')) {
            $username = ltrim(trim((string) $request->input('username')), '@');
            $request->merge(['username' => strtolower($username)]);
        }
        if ($request->has('name')) {
            $request->merge(['name' => trim((string) $request->input('name'))]);
        }
        if ($request->input('id_type') === 'National ID (NID)') {
            $request->merge(['id_type' => 'National ID']);
        }
        if ($request->filled('phone')) {
            $phone = preg_replace('/\s+/', '', trim((string) $request->input('phone')));
            if (str_starts_with($phone, '+8800')) {
                $phone = '+880' . substr($phone, 5);
            }
            $request->merge(['phone' => $phone]);
        }

        $minAgeCutoff = now()->subYears(15)->toDateString();

        $validatedData = $request->validate([
            'name'          => 'required|string|max:255',
            'username'      => 'required|string|min:3|max:100|regex:/^[a-z0-9._-]+$/|unique:users,username',
            'email'         => 'required|string|email|max:255|unique:users,email',
            'phone'         => 'nullable|string|max:30|unique:users,phone',
            'password'      => 'required|string|min:8|confirmed',
            'date_of_birth' => 'required|date|before_or_equal:' . $minAgeCutoff,
            'id_type'       => 'nullable|string|in:National ID,Birth Certificate',
            'nid_number'    => 'nullable|string|max:100',
            'division'      => 'nullable|string|max:100',
            'district'      => 'nullable|string|max:100',
            'gender'        => 'nullable|string|in:Male,Female,Other',
        ], [
            'email.unique'                  => 'This email address is already registered to another account.',
            'username.unique'               => 'This username is already taken. Please choose a different username.',
            'username.regex'                => 'Username may only contain letters, numbers, dots, underscores, and hyphens.',
            'date_of_birth.required'        => 'Date of birth is required to register.',
            'date_of_birth.before_or_equal' => 'You must be at least 15 years old to create an account.',
        ]);

        // Universal case-insensitive guard preventing duplicate email or username across accounts
        $normalizedEmail = strtolower(trim($validatedData['email']));
        $normalizedUsername = strtolower(trim($validatedData['username']));

        if (User::whereRaw('LOWER(email) = ?', [$normalizedEmail])->exists()) {
            return response()->json([
                'success' => false,
                'message' => 'This email address is already registered to another account.',
                'errors'  => ['email' => ['This email address is already registered to another account.']],
            ], 422);
        }
        if (User::whereRaw('LOWER(username) = ?', [$normalizedUsername])->exists()) {
            return response()->json([
                'success' => false,
                'message' => 'This username is already taken. Please choose a different username.',
                'errors'  => ['username' => ['This username is already taken. Please choose a different username.']],
            ], 422);
        }

        $user = User::create([
            'user_id_string'      => 'USR-' . time() . rand(10, 99),
            'name'                => $validatedData['name'],
            'username'            => $normalizedUsername,
            'email'               => $normalizedEmail,
            'phone'               => $validatedData['phone'] ?? null,
            'password'            => Hash::make($validatedData['password']),
            'date_of_birth'       => $validatedData['date_of_birth'],
            'id_type'             => $validatedData['id_type'] ?? null,
            'nid_number'          => $validatedData['nid_number'] ?? null,
            'division'            => $validatedData['division'] ?? null,
            'district'            => $validatedData['district'] ?? null,
            'gender'              => $validatedData['gender'] ?? null,
            'wallet_balance'      => '0.00',
            'status'              => 'Active',
            'role'                => 'user',
            'verification_status' => 'NOT_VERIFIED',
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Account created successfully! Please log in with your credentials.',
            'user'    => $user,
        ], 201);
    }

    /**
     * Check availability of username or email during registration.
     */
    public function checkAvailability(Request $request): JsonResponse
    {
        $email = $request->has('email') ? strtolower(trim((string) $request->input('email'))) : null;
        $username = $request->has('username') ? strtolower(ltrim(trim((string) $request->input('username')), '@')) : null;
        $phone = $request->filled('phone') ? preg_replace('/\s+/', '', trim((string) $request->input('phone'))) : null;

        if ($phone && str_starts_with($phone, '+8800')) {
            $phone = '+880' . substr($phone, 5);
        }

        if ($email && User::whereRaw('LOWER(email) = ?', [$email])->exists()) {
            return response()->json(['success' => false, 'field' => 'email', 'message' => 'This email address is already registered to another account.']);
        }
        if ($username && User::whereRaw('LOWER(username) = ?', [$username])->exists()) {
            return response()->json(['success' => false, 'field' => 'username', 'message' => 'This username is already taken. One username per account only.']);
        }
        if ($phone && User::where('phone', $phone)->exists()) {
            return response()->json(['success' => false, 'field' => 'phone', 'message' => 'The mobile number has already been registered.']);
        }

        return response()->json(['success' => true]);
    }

    /**
     * Return currently authenticated user data with fresh wallet balance.
     */
    public function me(Request $request): JsonResponse
    {
        if (!Auth::check()) {
            return response()->json(['success' => false, 'message' => 'Not authenticated'], 401);
        }

        $user = User::find(Auth::id());
        $userData = $user ? $user->toArray() : null;
        if ($user && $user->isStaff() && $userData !== null) {
            $userData['effective_access'] = StaffAccessService::getEffectiveAccess($user);
        }

        return response()->json([
            'success'          => true,
            'user'             => $userData,
            'completion'       => $user?->getProfileCompletion(),
            'effective_access' => $userData['effective_access'] ?? null,
        ]);
    }

    /**
     * Authenticated user: Request KYC account verification.
     */
    public function requestVerification(Request $request): JsonResponse
    {
        $user = Auth::user();
        if (!$user) {
            return response()->json(['success' => false, 'message' => 'Unauthenticated.'], 401);
        }

        if ($user->verification_status === 'VERIFIED') {
            return response()->json(['success' => false, 'message' => 'Your account is already verified.'], 400);
        }

        if ($user->verification_status === 'PENDING') {
            return response()->json(['success' => false, 'message' => 'A profile verification request is already pending review.'], 422);
        }

        if ($request->input('id_type') === 'National ID (NID)') {
            $request->merge(['id_type' => 'National ID']);
        }

        $validated = $request->validate([
            'name'          => 'nullable|string|max:255',
            'date_of_birth' => 'nullable|date|before:today',
            'id_type'       => 'nullable|string|in:National ID,Birth Certificate',
            'nid_number'    => 'nullable|string|max:100',
            'document_file' => 'nullable|file|mimes:jpg,jpeg,png,pdf|max:10240',
            'note'          => 'nullable|string|max:1000',
        ]);

        if (!empty($validated['name'])) {
            $user->name = trim($validated['name']);
        }
        if (!empty($validated['date_of_birth'])) {
            $user->date_of_birth = $validated['date_of_birth'];
        }
        if ($request->filled('id_type')) {
            $user->id_type = $request->input('id_type');
        }
        if ($request->filled('nid_number')) {
            $user->nid_number = trim((string) $request->input('nid_number'));
        }
        if ($request->exists('note')) {
            $user->verification_note = trim((string) ($request->input('note') ?? '')) ?: null;
        }

        if ($request->hasFile('document_file')) {
            $docPath = $request->file('document_file')->store("kyc/{$user->id}", 'private');
            $user->kyc_document_path = $docPath;
        }

        // Validate mandatory information is present (either submitted now or retained from previous attempt)
        $missing = [];
        if (empty(trim((string) $user->name))) {
            $missing[] = 'Full Legal Name';
        }
        if (empty($user->date_of_birth)) {
            $missing[] = 'Date of Birth';
        }
        if (empty(trim((string) $user->nid_number))) {
            $missing[] = 'Government ID / NID Number';
        }
        if (empty(trim((string) $user->kyc_document_path))) {
            $missing[] = 'Verification Document Upload';
        }

        if (!empty($missing)) {
            return response()->json([
                'success' => false,
                'message' => 'Please complete mandatory verification requirements before submitting: ' . implode(', ', $missing) . '.',
                'missing' => $missing,
            ], 422);
        }

        $isResubmission = $user->verification_status === 'REJECTED';
        $previousStatus = $user->verification_status;

        $history = is_array($user->verification_history) ? $user->verification_history : [];
        $history[] = [
            'action'      => $isResubmission ? 'resubmitted' : 'submitted',
            'from_status' => $previousStatus,
            'status'      => 'PENDING',
            'actor_id'    => $user->id,
            'actor_name'  => $user->name,
            'note'        => $user->verification_note,
            'timestamp'   => now()->toIso8601String(),
        ];

        $user->verification_status = 'PENDING';
        $user->verification_updated_at = now();
        $user->rejection_reason = null;
        $user->verification_history = $history;
        $user->save();

        Notification::create([
            'user_id' => $user->id,
            'type'    => $isResubmission ? 'verification_resubmitted' : 'verification_submitted',
            'title'   => $isResubmission ? 'Verification Request Resubmitted' : 'Verification Request Submitted',
            'message' => $isResubmission
                ? 'Your profile verification request has been resubmitted and is now pending administrator review.'
                : 'Your profile verification request has been submitted and is now pending administrator review.',
        ]);

        // Notify active admin & co-admin staff
        $staffAdmins = User::whereIn('role', ['admin', 'co-admin'])->get(['id']);
        foreach ($staffAdmins as $adminUser) {
            Notification::create([
                'user_id' => $adminUser->id,
                'type'    => 'admin_kyc_request',
                'title'   => $isResubmission ? 'Profile Verification Resubmitted' : 'New Profile Verification Request',
                'message' => "{$user->name} ({$user->email}) " . ($isResubmission ? 'resubmitted' : 'submitted') . ' profile verification for review.',
            ]);
        }

        AuditLogService::log(
            $isResubmission ? 'user.verification_resubmitted' : 'user.verification_requested',
            "User {$user->id} ({$user->email}) " . ($isResubmission ? 'resubmitted' : 'submitted') . ' KYC verification',
            ['user_id' => $user->id, 'previous_status' => $previousStatus]
        );

        $freshUser = $user->fresh();

        return response()->json([
            'success'    => true,
            'message'    => $isResubmission
                ? 'Verification request resubmitted successfully and is pending review.'
                : 'Verification request submitted successfully and is pending review.',
            'user'       => $freshUser,
            'completion' => $freshUser->getProfileCompletion(),
        ]);
    }

    /**
     * Authenticated user: Update password.
     */
    public function updatePassword(Request $request): JsonResponse
    {
        if ($request->has('new_password') && !$request->has('password')) {
            $request->merge([
                'password' => $request->new_password,
                'password_confirmation' => $request->new_password_confirmation,
            ]);
        }

        $request->validate([
            'current_password' => 'required',
            'password'         => 'required|string|min:8|confirmed',
        ]);

        $user = Auth::user();

        if (!Hash::check($request->current_password, $user->password)) {
            return response()->json([
                'success' => false,
                'message' => 'Current password does not match.',
            ], 422);
        }

        $user->password = Hash::make($request->password);
        $user->setRememberToken(Str::random(60));
        $user->save();

        // Invalidate other devices
        try {
            Auth::logoutOtherDevices($request->password);
        } catch (\Throwable $e) {
            // Non-critical if session driver is file/cookie
        }

        AuditLogService::log(
            'auth.password_changed',
            "Password changed for user ID {$user->id}",
            ['user_id' => $user->id, 'ip' => $request->ip()]
        );

        return response()->json([
            'success' => true,
            'message' => 'Password changed successfully.',
        ]);
    }

    /**
     * Handle Forgot Password — Generate cryptographically secure OTP.
     */
    public function forgotPassword(Request $request): JsonResponse
    {
        $request->validate(['email' => 'required|email']);
        $email = strtolower(trim($request->email));

        $throttleKey = 'forgot-password:' . $request->ip() . '|' . $email;
        if (RateLimiter::tooManyAttempts($throttleKey, 3)) {
            $seconds = RateLimiter::availableIn($throttleKey);
            return response()->json([
                'success' => false,
                'message' => "Too many password reset requests. Please try again in {$seconds} seconds.",
            ], 429);
        }
        RateLimiter::hit($throttleKey, 300);

        $user = User::where('email', $email)->first();

        if ($user) {
            $otp = sprintf("%06d", random_int(100000, 999999));
            $hashedOtp = hash('sha256', $otp);

            DB::table('password_reset_tokens')->updateOrInsert(
                ['email' => $user->email],
                [
                    'token'      => $hashedOtp,
                    'created_at' => now(),
                ]
            );

            try {
                Mail::raw("Your MigratePay password reset verification code is: {$otp}. It is valid for 5 minutes.", function ($message) use ($user) {
                    $message->to($user->email)->subject('Password Reset Verification Code - MigratePay');
                });
            } catch (\Throwable $e) {
                Log::error('Password reset email failed: ' . $e->getMessage());
            }
        }

        return response()->json([
            'success' => true,
            'message' => 'If an account exists with that email address, an OTP verification code has been sent.',
        ]);
    }

    /**
     * Verify OTP (Step 2)
     */
    public function verifyOtp(Request $request): JsonResponse
    {
        $request->validate([
            'email' => 'required|email',
            'otp'   => 'required|string',
        ]);

        $email = strtolower(trim($request->email));
        $throttleKey = 'verify-otp:' . $request->ip() . '|' . $email;

        if (RateLimiter::tooManyAttempts($throttleKey, 3)) {
            $seconds = RateLimiter::availableIn($throttleKey);
            return response()->json([
                'success' => false,
                'message' => "Maximum verification attempts exceeded. Please request a new OTP in {$seconds} seconds.",
            ], 429);
        }

        $hashedOtp = hash('sha256', trim($request->otp));

        $record = DB::table('password_reset_tokens')
            ->where('email', $email)
            ->where('token', $hashedOtp)
            ->first();

        if (!$record) {
            RateLimiter::hit($throttleKey, 300);
            return response()->json([
                'success' => false,
                'message' => 'Invalid verification code.',
            ], 400);
        }

        if (Carbon::parse($record->created_at)->addMinutes(5)->isPast()) {
            DB::table('password_reset_tokens')->where('email', $email)->delete();
            return response()->json([
                'success' => false,
                'message' => 'Verification code has expired. Please request a new one.',
            ], 400);
        }

        RateLimiter::clear($throttleKey);

        return response()->json([
            'success' => true,
            'message' => 'Verification code verified successfully.',
        ]);
    }

    /**
     * Reset Password using validated OTP.
     */
    public function resetPassword(Request $request): JsonResponse
    {
        $request->validate([
            'email'    => 'required|email',
            'otp'      => 'required|string',
            'password' => 'required|string|min:8|confirmed',
        ]);

        $email = strtolower(trim($request->email));
        $hashedOtp = hash('sha256', trim($request->otp));

        $record = DB::table('password_reset_tokens')
            ->where('email', $email)
            ->where('token', $hashedOtp)
            ->first();

        if (!$record) {
            return response()->json([
                'success' => false,
                'message' => 'Invalid or expired verification code.',
            ], 400);
        }

        if (Carbon::parse($record->created_at)->addMinutes(5)->isPast()) {
            DB::table('password_reset_tokens')->where('email', $email)->delete();
            return response()->json([
                'success' => false,
                'message' => 'Verification code has expired. Please request a new one.',
            ], 400);
        }

        $user = User::where('email', $email)->first();
        if (!$user) {
            return response()->json([
                'success' => false,
                'message' => 'User account not found.',
            ], 404);
        }

        $user->password = Hash::make($request->password);
        $user->setRememberToken(Str::random(60));
        $user->save();

        DB::table('password_reset_tokens')->where('email', $email)->delete();

        AuditLogService::log(
            'auth.password_reset',
            "Password reset successfully completed for {$user->email}",
            ['user_id' => $user->id, 'ip' => $request->ip()]
        );

        return response()->json([
            'success' => true,
            'message' => 'Password reset successfully. You can now log in with your new password.',
        ]);
    }
}
