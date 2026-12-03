<?php

namespace App\Http\Controllers;

use App\Models\Notification;
use App\Models\User;
use App\Services\AuditLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class ProfileController extends Controller
{
    /**
     * Update authenticated user's profile information and photos.
     */
    public function update(Request $request): JsonResponse
    {
        $user = Auth::user();
        if (!$user) {
            return response()->json(['success' => false, 'message' => 'Unauthenticated.'], 401);
        }

        if ($request->filled('username') && is_string($request->input('username'))) {
            $username = ltrim(trim($request->input('username')), '@');
            $request->merge(['username' => strtolower($username)]);
        }

        if ($request->has('dob') && !$request->has('date_of_birth')) {
            $request->merge(['date_of_birth' => $request->input('dob')]);
        }
        if ($request->has('idType') && !$request->has('id_type')) {
            $request->merge(['id_type' => $request->input('idType')]);
        }
        if ($request->input('id_type') === 'National ID (NID)') {
            $request->merge(['id_type' => 'National ID']);
        }
        if ($request->has('nid') && !$request->has('nid_number')) {
            $request->merge(['nid_number' => $request->input('nid')]);
        }

        $validated = $request->validate([
            'username'             => ['nullable', 'string', 'min:3', 'max:100', 'regex:/^[a-z0-9._-]+$/', Rule::unique('users', 'username')->ignore($user->id)],
            'name'                 => 'nullable|string|max:255',
            'display_name'         => 'nullable|string|max:255',
            'phone'                => ['nullable', 'string', 'max:50', Rule::unique('users', 'phone')->ignore($user->id)],
            'date_of_birth'        => 'nullable|date|before:today',
            'gender'               => 'nullable|string|max:50',
            'id_type'              => 'nullable|string|in:National ID,Birth Certificate',
            'nid_number'           => 'nullable|string|max:100',
            'headline'             => 'nullable|string|max:255',
            'country'              => 'nullable|string|max:100',
            'city'                 => 'nullable|string|max:100',
            'division'             => 'nullable|string|max:100',
            'district'             => 'nullable|string|max:100',
            'location'             => 'nullable|string|max:255',
            'address'              => 'nullable|string|max:500',
            'bio'                  => 'nullable|string|max:3000',
            'skills'               => 'nullable|array|max:30',
            'skills.*'             => 'nullable|string|max:60',
            'languages'            => 'nullable|array|max:20',
            'education'            => 'nullable|array|max:20',
            'certifications'       => 'nullable|array|max:20',
            'professional_links'   => 'nullable|array|max:15',
            'cover_photo'          => 'nullable',
            'profile_photo'        => 'nullable',
            'remove_cover_photo'   => 'nullable|boolean',
            'remove_profile_photo' => 'nullable|boolean',
            'cover_position_x'     => 'nullable|numeric',
            'cover_position_y'     => 'nullable|numeric',
            'profile_position_x'   => 'nullable|numeric',
            'profile_position_y'   => 'nullable|numeric',
            'show_email_publicly'  => 'nullable|boolean',
            'show_online_status'   => 'nullable|boolean',
        ]);

        // Deduplicate & normalize arrays
        if (array_key_exists('skills', $validated)) {
            $skills = is_array($validated['skills']) ? $validated['skills'] : [];
            $seen = [];
            $normalizedSkills = [];
            foreach ($skills as $skill) {
                $clean = trim((string) $skill);
                $lower = strtolower($clean);
                if ($clean !== '' && !isset($seen[$lower])) {
                    $seen[$lower] = true;
                    $normalizedSkills[] = $clean;
                }
            }
            $validated['skills'] = $normalizedSkills;
        }

        if (array_key_exists('languages', $validated) && is_array($validated['languages'])) {
            $validated['languages'] = array_values(array_filter(array_map(function ($item) {
                if (is_string($item)) {
                    $clean = trim($item);
                    return $clean !== '' ? ['name' => $clean, 'proficiency' => 'Fluent'] : null;
                }
                if (is_array($item) && !empty(trim((string) ($item['name'] ?? $item['language'] ?? '')))) {
                    return [
                        'name' => trim((string) ($item['name'] ?? $item['language'])),
                        'proficiency' => trim((string) ($item['proficiency'] ?? $item['level'] ?? 'Fluent')),
                    ];
                }
                return null;
            }, $validated['languages'])));
        }

        if (array_key_exists('education', $validated) && is_array($validated['education'])) {
            $validated['education'] = array_values(array_filter(array_map(function ($item) {
                if (!is_array($item)) {
                    return null;
                }
                $institution = trim((string) ($item['institution'] ?? $item['school'] ?? ''));
                $degree = trim((string) ($item['degree'] ?? ''));
                if ($institution === '' && $degree === '') {
                    return null;
                }
                return [
                    'id' => $item['id'] ?? (string) Str::uuid(),
                    'institution' => $institution,
                    'degree' => $degree,
                    'field_of_study' => trim((string) ($item['field_of_study'] ?? $item['field'] ?? '')),
                    'start_year' => trim((string) ($item['start_year'] ?? $item['from'] ?? '')),
                    'end_year' => trim((string) ($item['end_year'] ?? $item['to'] ?? '')),
                    'description' => trim((string) ($item['description'] ?? '')),
                ];
            }, $validated['education'])));
        }

        if (array_key_exists('certifications', $validated) && is_array($validated['certifications'])) {
            $validated['certifications'] = array_values(array_filter(array_map(function ($item) {
                if (!is_array($item)) {
                    return null;
                }
                $title = trim((string) ($item['title'] ?? $item['name'] ?? ''));
                $issuer = trim((string) ($item['issuer'] ?? $item['organization'] ?? ''));
                if ($title === '' && $issuer === '') {
                    return null;
                }
                return [
                    'id' => $item['id'] ?? (string) Str::uuid(),
                    'title' => $title,
                    'issuer' => $issuer,
                    'issue_year' => trim((string) ($item['issue_year'] ?? $item['year'] ?? '')),
                    'credential_id' => trim((string) ($item['credential_id'] ?? '')),
                    'credential_url' => trim((string) ($item['credential_url'] ?? '')),
                ];
            }, $validated['certifications'])));
        }

        if (array_key_exists('professional_links', $validated) && is_array($validated['professional_links'])) {
            $validated['professional_links'] = array_values(array_filter(array_map(function ($item) {
                if (!is_array($item)) {
                    return null;
                }
                $url = trim((string) ($item['url'] ?? ''));
                if ($url === '') {
                    return null;
                }
                if (!preg_match('/^https?:\/\//i', $url)) {
                    $url = 'https://' . $url;
                }
                return [
                    'id' => $item['id'] ?? (string) Str::uuid(),
                    'platform' => trim((string) ($item['platform'] ?? $item['label'] ?? 'Website')),
                    'url' => $url,
                ];
            }, $validated['professional_links'])));
        }

        // Compose location from city/country if location not explicitly passed
        if ((array_key_exists('city', $validated) || array_key_exists('country', $validated)) && !array_key_exists('location', $validated)) {
            $city = trim((string) ($validated['city'] ?? $user->city ?? ''));
            $country = trim((string) ($validated['country'] ?? $user->country ?? ''));
            $composed = trim(implode(', ', array_filter([$city, $country])));
            if ($composed !== '') {
                $validated['location'] = $composed;
            }
        }

        // Handle photo uploads (both multipart file uploads & base64 data URIs)
        foreach (['profile_photo', 'cover_photo'] as $photoType) {
            $removeFlag = 'remove_' . $photoType;
            if (!empty($validated[$removeFlag])) {
                $validated[$photoType] = null;
                unset($validated[$removeFlag]);
                continue;
            }
            unset($validated[$removeFlag]);

            if ($request->hasFile($photoType)) {
                $request->validate([
                    $photoType => 'image|mimes:jpg,jpeg,png,webp|max:5120',
                ]);
                $path = $request->file($photoType)->store($photoType . 's', 'public');
                $validated[$photoType] = 'storage/' . $path;
                continue;
            }

            if (!empty($validated[$photoType]) && is_string($validated[$photoType]) && preg_match('/^data:image\/([^;]+);base64,/', $validated[$photoType], $matches)) {
                $data = substr($validated[$photoType], strpos($validated[$photoType], ',') + 1);
                $decoded = base64_decode($data, true);
                if ($decoded === false) {
                    return response()->json(['success' => false, 'message' => 'Invalid image data provided.'], 422);
                }
                $extension = in_array(strtolower($matches[1] ?? ''), ['png', 'jpg', 'jpeg', 'webp'], true) ? strtolower($matches[1]) : 'png';
                $fileName = $photoType . 's/' . uniqid('', true) . '.' . $extension;
                Storage::disk('public')->put($fileName, $decoded);
                $validated[$photoType] = 'storage/' . $fileName;
            } elseif (array_key_exists($photoType, $validated) && (empty($validated[$photoType]) || !is_string($validated[$photoType]))) {
                unset($validated[$photoType]);
            }
        }

        // Normalize nullable strings
        if (array_key_exists('display_name', $validated) && empty(trim((string) $validated['display_name']))) {
            $validated['display_name'] = null;
        }
        if (array_key_exists('phone', $validated) && empty(trim((string) $validated['phone']))) {
            $validated['phone'] = null;
        }

        $user->update($validated);
        $freshUser = $user->fresh();

        return response()->json([
            'success'    => true,
            'message'    => 'Profile updated successfully.',
            'user'       => $freshUser,
            'completion' => $freshUser->getProfileCompletion(),
        ]);
    }

    /**
     * Request an email address change (requires current password + generates verification code).
     */
    public function emailChangeRequest(Request $request): JsonResponse
    {
        $user = Auth::user();
        if (!$user) {
            return response()->json(['success' => false, 'message' => 'Unauthenticated.'], 401);
        }

        $validated = $request->validate([
            'new_email'        => ['required', 'email', 'max:255', Rule::unique('users', 'email')->ignore($user->id)],
            'current_password' => 'required|string',
        ]);

        if (!Hash::check($validated['current_password'], $user->password)) {
            return response()->json(['success' => false, 'message' => 'Current password is incorrect.'], 422);
        }

        $newEmail = strtolower(trim($validated['new_email']));
        if ($newEmail === strtolower($user->email)) {
            return response()->json(['success' => false, 'message' => 'New email must differ from your current email address.'], 422);
        }

        $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        $user->pending_email = $newEmail;
        $user->email_verification_code = Hash::make($code);
        $user->email_verification_expires_at = now()->addMinutes(15);
        $user->save();

        Log::info("MigratePay email change verification code generated for user {$user->id} ({$newEmail}): {$code}");

        AuditLogService::log(
            'security.email_change_requested',
            "User {$user->id} requested email change to {$newEmail}",
            ['user_id' => $user->id, 'pending_email' => $newEmail, 'ip' => $request->ip()]
        );

        return response()->json([
            'success'       => true,
            'message'       => "A 6-digit verification code has been issued for {$newEmail}. Enter it below to confirm.",
            'pending_email' => $newEmail,
            'expires_at'    => $user->email_verification_expires_at->toIso8601String(),
            'dev_code'      => app()->environment(['local', 'testing']) ? $code : null,
        ]);
    }

    /**
     * Verify and apply a pending email address change.
     */
    public function emailChangeVerify(Request $request): JsonResponse
    {
        $user = Auth::user();
        if (!$user) {
            return response()->json(['success' => false, 'message' => 'Unauthenticated.'], 401);
        }

        $validated = $request->validate([
            'code' => 'required|string|size:6',
        ]);

        if (!$user->pending_email || !$user->email_verification_code) {
            return response()->json(['success' => false, 'message' => 'No pending email change request found.'], 422);
        }

        if ($user->email_verification_expires_at && $user->email_verification_expires_at->isPast()) {
            return response()->json(['success' => false, 'message' => 'Verification code has expired. Please request a new code.'], 422);
        }

        if (!Hash::check(trim($validated['code']), $user->email_verification_code)) {
            return response()->json(['success' => false, 'message' => 'Invalid verification code.'], 422);
        }

        if (User::where('email', $user->pending_email)->where('id', '!=', $user->id)->exists()) {
            return response()->json(['success' => false, 'message' => 'This email address is no longer available.'], 422);
        }

        $oldEmail = $user->email;
        $user->email = $user->pending_email;
        $user->email_verified_at = now();
        $user->pending_email = null;
        $user->email_verification_code = null;
        $user->email_verification_expires_at = null;
        $user->save();

        AuditLogService::log(
            'security.email_changed',
            "User {$user->id} changed email from {$oldEmail} to {$user->email}",
            ['user_id' => $user->id, 'old_email' => $oldEmail, 'new_email' => $user->email, 'ip' => $request->ip()]
        );

        Notification::create([
            'user_id' => $user->id,
            'type'    => 'security',
            'title'   => 'Email Address Updated',
            'message' => "Your primary account email has been updated and verified to {$user->email}.",
        ]);

        $fresh = $user->fresh();

        return response()->json([
            'success'    => true,
            'message'    => 'Email address updated and verified successfully.',
            'user'       => $fresh,
            'completion' => $fresh->getProfileCompletion(),
        ]);
    }

    /**
     * Cancel a pending email change request.
     */
    public function emailChangeCancel(): JsonResponse
    {
        $user = Auth::user();
        if (!$user) {
            return response()->json(['success' => false, 'message' => 'Unauthenticated.'], 401);
        }

        $user->pending_email = null;
        $user->email_verification_code = null;
        $user->email_verification_expires_at = null;
        $user->save();

        return response()->json([
            'success' => true,
            'message' => 'Pending email change cancelled.',
            'user'    => $user->fresh(),
        ]);
    }

    /**
     * Request a phone number change (requires current password + generates verification code).
     */
    public function phoneChangeRequest(Request $request): JsonResponse
    {
        $user = Auth::user();
        if (!$user) {
            return response()->json(['success' => false, 'message' => 'Unauthenticated.'], 401);
        }

        $validated = $request->validate([
            'new_phone'        => ['required', 'string', 'min:6', 'max:50', Rule::unique('users', 'phone')->ignore($user->id)],
            'current_password' => 'required|string',
        ]);

        if (!Hash::check($validated['current_password'], $user->password)) {
            return response()->json(['success' => false, 'message' => 'Current password is incorrect.'], 422);
        }

        $newPhone = trim($validated['new_phone']);
        if ($user->phone && $newPhone === trim($user->phone) && $user->phone_verified_at) {
            return response()->json(['success' => false, 'message' => 'This phone number is already your verified number.'], 422);
        }

        $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        $user->pending_phone = $newPhone;
        $user->phone_verification_code = Hash::make($code);
        $user->phone_verification_expires_at = now()->addMinutes(15);
        $user->save();

        Log::info("MigratePay phone change verification code generated for user {$user->id} ({$newPhone}): {$code}");

        AuditLogService::log(
            'security.phone_change_requested',
            "User {$user->id} requested phone number update to {$newPhone}",
            ['user_id' => $user->id, 'pending_phone' => $newPhone, 'ip' => $request->ip()]
        );

        return response()->json([
            'success'       => true,
            'message'       => "A 6-digit verification code has been issued for {$newPhone}. Enter it below to verify.",
            'pending_phone' => $newPhone,
            'expires_at'    => $user->phone_verification_expires_at->toIso8601String(),
            'dev_code'      => app()->environment(['local', 'testing']) ? $code : null,
        ]);
    }

    /**
     * Verify and apply a pending phone number change.
     */
    public function phoneChangeVerify(Request $request): JsonResponse
    {
        $user = Auth::user();
        if (!$user) {
            return response()->json(['success' => false, 'message' => 'Unauthenticated.'], 401);
        }

        $validated = $request->validate([
            'code' => 'required|string|size:6',
        ]);

        if (!$user->pending_phone || !$user->phone_verification_code) {
            return response()->json(['success' => false, 'message' => 'No pending phone update request found.'], 422);
        }

        if ($user->phone_verification_expires_at && $user->phone_verification_expires_at->isPast()) {
            return response()->json(['success' => false, 'message' => 'Verification code has expired. Please request a new code.'], 422);
        }

        if (!Hash::check(trim($validated['code']), $user->phone_verification_code)) {
            return response()->json(['success' => false, 'message' => 'Invalid verification code.'], 422);
        }

        if (User::where('phone', $user->pending_phone)->where('id', '!=', $user->id)->exists()) {
            return response()->json(['success' => false, 'message' => 'This phone number is already registered to another account.'], 422);
        }

        $oldPhone = $user->phone;
        $user->phone = $user->pending_phone;
        $user->phone_verified_at = now();
        $user->pending_phone = null;
        $user->phone_verification_code = null;
        $user->phone_verification_expires_at = null;
        $user->save();

        AuditLogService::log(
            'security.phone_changed',
            "User {$user->id} updated verified phone number",
            ['user_id' => $user->id, 'old_phone' => $oldPhone, 'new_phone' => $user->phone, 'ip' => $request->ip()]
        );

        Notification::create([
            'user_id' => $user->id,
            'type'    => 'security',
            'title'   => 'Phone Number Updated',
            'message' => "Your registered phone number has been updated and verified ({$user->phone}).",
        ]);

        $fresh = $user->fresh();

        return response()->json([
            'success'    => true,
            'message'    => 'Phone number updated and verified successfully.',
            'user'       => $fresh,
            'completion' => $fresh->getProfileCompletion(),
        ]);
    }

    /**
     * Cancel a pending phone number change.
     */
    public function phoneChangeCancel(): JsonResponse
    {
        $user = Auth::user();
        if (!$user) {
            return response()->json(['success' => false, 'message' => 'Unauthenticated.'], 401);
        }

        $user->pending_phone = null;
        $user->phone_verification_code = null;
        $user->phone_verification_expires_at = null;
        $user->save();

        return response()->json([
            'success' => true,
            'message' => 'Pending phone update cancelled.',
            'user'    => $user->fresh(),
        ]);
    }

    /**
     * Return account security metadata and recent security audit events for the authenticated user.
     */
    public function securityOverview(Request $request): JsonResponse
    {
        $user = Auth::user();
        if (!$user) {
            return response()->json(['success' => false, 'message' => 'Unauthenticated.'], 401);
        }

        $recentEvents = [];
        $auditPath = storage_path('logs/audit.log');
        if (is_file($auditPath)) {
            $lines = @file($auditPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [];
            $lines = array_reverse(array_slice($lines, -250));
            foreach ($lines as $line) {
                $decoded = json_decode($line, true);
                if (!is_array($decoded)) {
                    continue;
                }
                $ctx = $decoded['context'] ?? [];
                $matchesUser = ((int) ($ctx['user_id'] ?? 0) === (int) $user->id)
                    || ((int) ($ctx['target_user_id'] ?? 0) === (int) $user->id);
                if ($matchesUser) {
                    $recentEvents[] = [
                        'event'     => $decoded['event'] ?? 'security.event',
                        'message'   => $decoded['message'] ?? '',
                        'timestamp' => $decoded['timestamp'] ?? null,
                        'ip'        => $ctx['ip'] ?? null,
                    ];
                }
                if (count($recentEvents) >= 8) {
                    break;
                }
            }
        }

        return response()->json([
            'success' => true,
            'security' => [
                'email'                 => $user->email,
                'email_verified'        => $user->email_verified_at !== null,
                'email_verified_at'     => $user->email_verified_at?->toIso8601String(),
                'pending_email'         => $user->pending_email,
                'phone'                 => $user->phone,
                'phone_verified'        => $user->phone_verified_at !== null,
                'phone_verified_at'     => $user->phone_verified_at?->toIso8601String(),
                'pending_phone'         => $user->pending_phone,
                'two_factor_enabled'    => $user->hasTwoFactorEnabled(),
                'two_factor_confirmed_at' => $user->two_factor_confirmed_at?->toIso8601String(),
                'verification_status'   => $user->verification_status,
                'account_status'        => $user->status,
                'last_login_at'         => $user->last_seen_at?->toIso8601String(),
                'member_since'          => $user->created_at?->toIso8601String(),
                'recent_events'         => $recentEvents,
            ],
        ]);
    }
}
