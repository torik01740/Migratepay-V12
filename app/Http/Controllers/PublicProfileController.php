<?php

namespace App\Http\Controllers;

use App\Models\Deal;
use App\Models\Message;
use App\Models\Review;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class PublicProfileController extends Controller
{
    public const PUBLIC_HIDDEN_ATTRIBUTES = [
        'wallet_balance',
        'nid_number',
        'kyc_document_path',
        'rejection_reason',
        'phone',
        'date_of_birth',
        'address',
        'gender',
        'id_type',
        'pending_email',
        'pending_phone',
        'email_verification_code',
        'phone_verification_code',
        'email_verification_expires_at',
        'phone_verification_expires_at',
        'verification_note',
        'verification_history',
        'two_factor_secret',
        'two_factor_recovery_codes',
    ];

    /**
     * Resolve profile owner's role in the deal associated with a review.
     */
    public static function resolveProfileOwnerRole(Review $review, int $profileOwnerId): string
    {
        $deal = $review->relationLoaded('deal') ? $review->deal : $review->deal()->first();
        if ($deal) {
            if ((int) $deal->initiator_id === $profileOwnerId) {
                return $deal->initiator_role === 'seller' ? 'seller' : 'buyer';
            }
            if ((int) $deal->counterparty_id === $profileOwnerId) {
                return $deal->initiator_role === 'buyer' ? 'seller' : 'buyer';
            }
        }

        // ReviewController stores reviewer's role in reviews.role, so owner's role is the inverse.
        return $review->role === 'buyer' ? 'seller' : 'buyer';
    }

    /**
     * Build sanitized public profile statistics, rating breakdown, and filtered reviews.
     */
    public static function buildPublicProfileData(
        User $user,
        string $roleFilter = 'all',
        int $page = 1,
        int $perPage = 6
    ): array {
        $hidden = self::PUBLIC_HIDDEN_ATTRIBUTES;
        if (!$user->show_email_publicly) {
            $hidden[] = 'email';
        }
        $user->makeHidden($hidden);

        $completedDealsCount = Deal::where(function ($q) use ($user) {
            $q->where('initiator_id', $user->id)
              ->orWhere('counterparty_id', $user->id);
        })->whereIn('status', ['completed', 'COMPLETED'])->count();

        $totalParticipatedDeals = Deal::where(function ($q) use ($user) {
            $q->where('initiator_id', $user->id)
              ->orWhere('counterparty_id', $user->id);
        })->count();

        // Derive response rate strictly from observed participation data when available
        $responseRate = null;
        if ($totalParticipatedDeals > 0) {
            $counterpartyDeals = Deal::where('counterparty_id', $user->id)->count();
            if ($counterpartyDeals > 0) {
                $respondedCounterpartyDeals = Deal::where('counterparty_id', $user->id)
                    ->whereNotIn('status', ['pending_acceptance', 'cancelled', 'expired'])
                    ->count();
                $responseRate = (int) round(($respondedCounterpartyDeals / $counterpartyDeals) * 100);
            } else {
                $sentMessages = Message::where('sender_id', $user->id)->count();
                if ($sentMessages > 0 || $completedDealsCount > 0) {
                    $responseRate = 100;
                }
            }
        }

        $allReviews = $user->reviewsReceived()
            ->with([
                'reviewer:id,name,display_name,username,profile_photo,verification_status',
                'deal:id,deal_id,title,initiator_id,counterparty_id,initiator_role,amount,status,completed_at',
            ])
            ->latest()
            ->get();

        $allCount = $allReviews->count();
        $commSum = 0;
        $behSum = 0;
        $delSum = 0;
        $relSum = 0;
        $buyerCount = 0;
        $sellerCount = 0;

        $mapped = $allReviews->map(function (Review $review) use ($user, &$commSum, &$behSum, &$delSum, &$relSum, &$buyerCount, &$sellerCount) {
            $ownerRole = self::resolveProfileOwnerRole($review, (int) $user->id);
            if ($ownerRole === 'buyer') {
                $buyerCount++;
            } else {
                $sellerCount++;
            }

            $comm = (float) $review->communication;
            $beh = (float) $review->behavior;
            $del = (float) $review->delivery;
            $rel = (float) $review->reliability;
            $commSum += $comm;
            $behSum += $beh;
            $delSum += $del;
            $relSum += $rel;

            return [
                'id'                  => $review->id,
                'deal_id'             => $review->deal_id,
                'deal_code'           => $review->deal?->deal_id,
                'deal_title'          => $review->deal?->title,
                'profile_owner_role'  => $ownerRole,
                'reviewer_role'       => $ownerRole === 'buyer' ? 'seller' : 'buyer',
                'overall_rating'      => round(($comm + $beh + $del + $rel) / 4, 1),
                'communication'       => (int) $review->communication,
                'behavior'            => (int) $review->behavior,
                'delivery'            => (int) $review->delivery,
                'reliability'         => (int) $review->reliability,
                'comment'             => $review->comment,
                'created_at'          => $review->created_at?->toIso8601String(),
                'reviewer'            => $review->reviewer ? [
                    'id'                  => $review->reviewer->id,
                    'name'                => $review->reviewer->display_name ?: $review->reviewer->name,
                    'username'            => $review->reviewer->username,
                    'profile_photo'       => $review->reviewer->profile_photo,
                    'verification_status' => $review->reviewer->verification_status,
                ] : null,
            ];
        });

        $normalizedFilter = in_array($roleFilter, ['all', 'buyer', 'seller'], true) ? $roleFilter : 'all';
        $filtered = $normalizedFilter === 'all'
            ? $mapped->values()
            : $mapped->where('profile_owner_role', $normalizedFilter)->values();

        $totalFiltered = $filtered->count();
        $page = max(1, $page);
        $perPage = max(1, min(50, $perPage));
        $lastPage = max(1, (int) ceil($totalFiltered / $perPage));
        $paginatedReviews = $filtered->slice(($page - 1) * $perPage, $perPage)->values();

        $ratingBreakdown = [
            'communication' => $allCount > 0 ? round($commSum / $allCount, 1) : 0,
            'behavior'      => $allCount > 0 ? round($behSum / $allCount, 1) : 0,
            'delivery'      => $allCount > 0 ? round($delSum / $allCount, 1) : 0,
            'reliability'   => $allCount > 0 ? round($relSum / $allCount, 1) : 0,
        ];

        $overallRating = $allCount > 0
            ? round(($commSum + $behSum + $delSum + $relSum) / ($allCount * 4), 1)
            : null;

        return [
            'success'               => true,
            'user'                  => $user,
            'completed_deals_count' => $completedDealsCount,
            'total_reviews'         => $allCount,
            'overall_rating'        => $overallRating,
            'response_rate'         => $responseRate,
            'rating_breakdown'      => $ratingBreakdown,
            'review_counts'         => [
                'all'    => $allCount,
                'buyer'  => $buyerCount,
                'seller' => $sellerCount,
            ],
            'reviews'               => $paginatedReviews,
            'reviews_meta'          => [
                'filter'       => $normalizedFilter,
                'current_page' => $page,
                'per_page'     => $perPage,
                'total'        => $totalFiltered,
                'last_page'    => $lastPage,
                'has_more'     => $page < $lastPage,
            ],
        ];
    }

    /**
     * List public user profiles (excluding administrators).
     */
    public function index(Request $request)
    {
        $query = User::with('reviewsReceived')
            ->whereNotIn('role', ['admin', 'co-admin', 'editorial', 'editorial-team', 'support', 'support-team']);

        if ($request->filled('search')) {
            $search = $request->input('search');
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('display_name', 'like', "%{$search}%")
                  ->orWhere('username', 'like', "%{$search}%")
                  ->orWhere('user_id_string', 'like', "%{$search}%");
            });
        }

        if ($request->filled('location')) {
            $location = $request->input('location');
            $query->where(function ($q) use ($location) {
                $q->where('division', 'like', "%{$location}%")
                  ->orWhere('district', 'like', "%{$location}%")
                  ->orWhere('city', 'like', "%{$location}%")
                  ->orWhere('country', 'like', "%{$location}%")
                  ->orWhere('location', 'like', "%{$location}%");
            });
        }

        $profiles = $query->orderBy('created_at', 'desc')->paginate(12)->withQueryString();

        // Sanitize sensitive attributes
        $profiles->getCollection()->transform(function ($u) {
            $hidden = self::PUBLIC_HIDDEN_ATTRIBUTES;
            if (!$u->show_email_publicly) {
                $hidden[] = 'email';
            }
            $u->makeHidden($hidden);
            return $u;
        });

        if ($request->wantsJson() || $request->is('api/*')) {
            return response()->json([
                'success'  => true,
                'profiles' => $profiles,
            ]);
        }

        return view('pages.profiles', compact('profiles'));
    }

    /**
     * Show public profile for a user (web page or JSON API).
     */
    public function show(Request $request, string $identifier)
    {
        $user = User::where(function ($q) use ($identifier) {
            $q->where('user_id_string', $identifier)
              ->orWhere('username', $identifier)
              ->orWhere('id', $identifier);
        })->firstOrFail();

        if ($user->isStaff()) {
            abort(404, 'User profile not found.');
        }

        $roleFilter = (string) $request->query('role', 'all');
        $page = (int) $request->query('page', 1);
        $perPage = (int) $request->query('per_page', 6);

        $data = self::buildPublicProfileData($user, $roleFilter, $page, $perPage);

        if ($request->wantsJson() || $request->is('api/*')) {
            return response()->json($data);
        }

        return view('pages.profile-show', $data);
    }

    /**
     * Authenticated dashboard endpoint to view sanitized Public Profile View (self by default or target identifier).
     */
    public function dashboardPublicProfile(Request $request, ?string $identifier = null): JsonResponse
    {
        $authUser = Auth::user();
        if (!$authUser) {
            return response()->json(['success' => false, 'message' => 'Unauthenticated.'], 401);
        }

        if ($identifier) {
            $target = User::where(function ($q) use ($identifier) {
                $q->where('user_id_string', $identifier)
                  ->orWhere('username', $identifier)
                  ->orWhere('id', $identifier);
            })->firstOrFail();

            if ($target->isStaff() && (int) $target->id !== (int) $authUser->id) {
                return response()->json(['success' => false, 'message' => 'User profile not found.'], 404);
            }
        } else {
            $target = User::findOrFail($authUser->id);
        }

        $roleFilter = (string) $request->query('role', 'all');
        $page = (int) $request->query('page', 1);
        $perPage = (int) $request->query('per_page', 6);

        return response()->json(self::buildPublicProfileData($target, $roleFilter, $page, $perPage));
    }
}
