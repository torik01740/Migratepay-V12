<?php

namespace App\Services;

use App\Models\Coupon;
use App\Models\CouponUsage;
use App\Models\Deal;
use App\Models\DisputeActivityLog;
use App\Models\DisputeMessage;
use App\Models\Notification;
use App\Models\Report;
use App\Models\SystemSetting;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;

class DealService
{
    public function __construct(
        protected WalletService $walletService
    ) {}

    /**
     * Authoritative default commission tiers preserving existing platform rates.
     */
    public function getDefaultCommissionTiers(): array
    {
        return [
            ['id' => 1, 'name' => 'Tier 1', 'min_amount' => 0, 'max_amount' => 5000, 'rate' => 5.0, 'status' => 'active'],
            ['id' => 2, 'name' => 'Tier 2', 'min_amount' => 5001, 'max_amount' => 10000, 'rate' => 4.5, 'status' => 'active'],
            ['id' => 3, 'name' => 'Tier 3', 'min_amount' => 10001, 'max_amount' => 15000, 'rate' => 4.0, 'status' => 'active'],
            ['id' => 4, 'name' => 'Tier 4', 'min_amount' => 15001, 'max_amount' => null, 'rate' => 3.0, 'status' => 'active'],
        ];
    }

    /**
     * Load active commission tiers and platform pricing settings from SystemSetting cleanly.
     */
    public function getCommissionConfiguration(): array
    {
        $storedTiers = SystemSetting::get('commission.tiers');
        $tiers = (is_array($storedTiers) && count($storedTiers) > 0)
            ? array_values($storedTiers)
            : $this->getDefaultCommissionTiers();

        $storedSettings = SystemSetting::get('commission.settings');
        $settings = array_merge([
            'apply_on_platform_fee' => true,
            'allow_tier_override'   => false,
        ], is_array($storedSettings) ? $storedSettings : []);

        return [
            'tiers'    => $tiers,
            'settings' => $settings,
        ];
    }

    /**
     * Get charge percentage tier based on amount from authoritative configured tiers.
     */
    public function getChargePercentage(string $amount): string
    {
        $amt = DecimalSafeMath::canonicalize($amount, 2);
        $config = $this->getCommissionConfiguration();
        $activeTiers = array_values(array_filter($config['tiers'], fn ($t) => ($t['status'] ?? 'active') === 'active'));
        if (empty($activeTiers)) {
            $activeTiers = $this->getDefaultCommissionTiers();
        }

        usort($activeTiers, fn ($a, $b) => ((float) ($a['min_amount'] ?? 0)) <=> ((float) ($b['min_amount'] ?? 0)));

        foreach ($activeTiers as $tier) {
            $min = DecimalSafeMath::canonicalize((string) ($tier['min_amount'] ?? 0), 2);
            $max = isset($tier['max_amount']) && $tier['max_amount'] !== null && $tier['max_amount'] !== ''
                ? DecimalSafeMath::canonicalize((string) $tier['max_amount'], 2)
                : null;

            $aboveMin = DecimalSafeMath::comp($amt, $min) >= 0;
            $belowMax = $max === null || DecimalSafeMath::comp($amt, $max) <= 0;
            if ($aboveMin && $belowMax) {
                return DecimalSafeMath::canonicalize((string) ($tier['rate'] ?? 5.0), 2);
            }
        }

        $fallbackRate = $activeTiers[0]['rate'] ?? 5.0;
        return DecimalSafeMath::canonicalize((string) $fallbackRate, 2);
    }

    /**
     * Calculate transaction charge, coupons, and settlement split with exact decimal arithmetic.
     */
    public function calculateCharge(
        string $amount,
        string $chargePayer = 'shared_50',
        ?string $couponCode = null,
        ?User $user = null,
        string $sellerPct = '0',
        string $buyerPct = '0',
        ?int $categoryId = null
    ): array {
        $cleanAmount = DecimalSafeMath::canonicalize($amount, 2);
        $chargePct = $this->getChargePercentage($cleanAmount);

        // originalCharge = amount * (chargePct / 100)
        $pctFraction = DecimalSafeMath::div($chargePct, '100.00', 4);
        $originalCharge = DecimalSafeMath::mul($cleanAmount, $pctFraction, 2);
        $totalCharge = $originalCharge;

        // First compute base buyer/seller split BEFORE side-scoped coupons
        $baseSellerCharge = '0.00';
        $baseBuyerCharge = '0.00';
        switch ($chargePayer) {
            case 'seller_100':
                $baseSellerCharge = $originalCharge;
                break;
            case 'buyer_100':
                $baseBuyerCharge = $originalCharge;
                break;
            case 'shared_50':
                $baseSellerCharge = DecimalSafeMath::div($originalCharge, '2.00', 2);
                $baseBuyerCharge = DecimalSafeMath::sub($originalCharge, $baseSellerCharge, 2);
                break;
            case 'custom':
                $sFraction = DecimalSafeMath::div($sellerPct, '100.00', 4);
                $baseSellerCharge = DecimalSafeMath::mul($originalCharge, $sFraction, 2);
                $baseBuyerCharge = DecimalSafeMath::sub($originalCharge, $baseSellerCharge, 2);
                break;
        }

        $coupon = null;
        $couponDiscount = '0.00';
        $couponError = null;
        $sellerCharge = $baseSellerCharge;
        $buyerCharge = $baseBuyerCharge;

        if (!empty($couponCode)) {
            $normalizedCode = strtoupper(trim($couponCode));
            $coupon = Coupon::whereRaw('UPPER(code) = ?', [$normalizedCode])->first();
            if ($coupon) {
                if (!$coupon->isValidForUse()) {
                    $couponError = 'Coupon is invalid, inactive, expired, or depleted.';
                } elseif ($coupon->min_deal_amount && DecimalSafeMath::comp($cleanAmount, DecimalSafeMath::canonicalize($coupon->min_deal_amount, 2)) < 0) {
                    $couponError = 'Minimum deal amount of ৳' . DecimalSafeMath::canonicalize($coupon->min_deal_amount, 2) . ' is required for this coupon.';
                } elseif ($coupon->require_verified && (!$user || !$user->isVerified())) {
                    $couponError = 'Verified account status (KYC) is required to redeem this coupon.';
                } elseif ($coupon->new_users_only && $user && Deal::where('initiator_id', $user->id)->where('status', '!=', 'declined')->exists()) {
                    $couponError = 'This coupon is restricted to new users on their first deal.';
                } elseif (!empty($coupon->eligible_categories) && is_array($coupon->eligible_categories) && $categoryId && !in_array((int) $categoryId, array_map('intval', $coupon->eligible_categories), true)) {
                    $couponError = 'This coupon is not valid for the selected deal category.';
                } else {
                    if ($user) {
                        $userUsage = CouponUsage::where('coupon_id', $coupon->id)
                            ->where('user_id', $user->id)
                            ->count();
                        if ($coupon->usage_per_user && $userUsage >= $coupon->usage_per_user) {
                            $couponError = 'You have reached the usage limit for this coupon.';
                        }
                    }

                    if (!$couponError) {
                        $feeSide = $coupon->applies_to_fee_side ?: 'all';
                        $eligibleFeePool = match ($feeSide) {
                            'buyer'  => $baseBuyerCharge,
                            'seller' => $baseSellerCharge,
                            default  => $originalCharge,
                        };

                        if (DecimalSafeMath::comp($eligibleFeePool, '0.00') <= 0) {
                            $couponError = "This coupon applies only to {$feeSide}-side fees, which are ৳0.00 under this split.";
                        } else {
                            if ($coupon->discount_type === 'fee_waiver') {
                                $couponDiscount = $eligibleFeePool;
                            } elseif ($coupon->discount_type === 'percentage') {
                                $discFraction = DecimalSafeMath::div((string) $coupon->discount_value, '100.00', 4);
                                $couponDiscount = DecimalSafeMath::mul($eligibleFeePool, $discFraction, 2);
                            } else {
                                $couponDiscount = DecimalSafeMath::canonicalize($coupon->discount_value, 2);
                            }

                            // Enforce maximum discount cap if configured
                            if ($coupon->max_discount_amount && DecimalSafeMath::comp((string) $coupon->max_discount_amount, '0.00') > 0) {
                                $cap = DecimalSafeMath::canonicalize($coupon->max_discount_amount, 2);
                                if (DecimalSafeMath::comp($couponDiscount, $cap) > 0) {
                                    $couponDiscount = $cap;
                                }
                            }

                            // Never exceed eligible platform fee pool (never discount principal or go negative)
                            if (DecimalSafeMath::comp($couponDiscount, $eligibleFeePool) > 0) {
                                $couponDiscount = $eligibleFeePool;
                            }

                            if ($feeSide === 'buyer') {
                                $buyerCharge = DecimalSafeMath::sub($baseBuyerCharge, $couponDiscount, 2);
                                $sellerCharge = $baseSellerCharge;
                                $totalCharge = DecimalSafeMath::add($buyerCharge, $sellerCharge, 2);
                            } elseif ($feeSide === 'seller') {
                                $sellerCharge = DecimalSafeMath::sub($baseSellerCharge, $couponDiscount, 2);
                                $buyerCharge = $baseBuyerCharge;
                                $totalCharge = DecimalSafeMath::add($buyerCharge, $sellerCharge, 2);
                            } else {
                                $totalCharge = DecimalSafeMath::sub($originalCharge, $couponDiscount, 2);
                                switch ($chargePayer) {
                                    case 'seller_100':
                                        $sellerCharge = $totalCharge;
                                        $buyerCharge = '0.00';
                                        break;
                                    case 'buyer_100':
                                        $buyerCharge = $totalCharge;
                                        $sellerCharge = '0.00';
                                        break;
                                    case 'shared_50':
                                        $sellerCharge = DecimalSafeMath::div($totalCharge, '2.00', 2);
                                        $buyerCharge = DecimalSafeMath::sub($totalCharge, $sellerCharge, 2);
                                        break;
                                    case 'custom':
                                        $sFraction = DecimalSafeMath::div($sellerPct, '100.00', 4);
                                        $sellerCharge = DecimalSafeMath::mul($totalCharge, $sFraction, 2);
                                        $buyerCharge = DecimalSafeMath::sub($totalCharge, $sellerCharge, 2);
                                        break;
                                }
                            }
                        }
                    }
                }
            } else {
                $couponError = 'Coupon not found.';
            }
        }

        $buyerSettlement = DecimalSafeMath::add($cleanAmount, $buyerCharge, 2);
        $sellerSettlement = DecimalSafeMath::sub($cleanAmount, $sellerCharge, 2);

        $config = $this->getCommissionConfiguration();
        $tiers = collect($config['tiers'])
            ->filter(fn ($t) => ($t['status'] ?? 'active') === 'active')
            ->values()
            ->map(function ($t) {
                $min = number_format((float) ($t['min_amount'] ?? 0), 0);
                $max = isset($t['max_amount']) && $t['max_amount'] !== null && $t['max_amount'] !== ''
                    ? '৳' . number_format((float) $t['max_amount'], 0)
                    : null;
                return [
                    'name'   => $t['name'] ?? 'Tier',
                    'range'  => $max ? "৳{$min} – {$max}" : "৳{$min}+",
                    'charge' => rtrim(rtrim(number_format((float) ($t['rate'] ?? 0), 2), '0'), '.') . '%',
                ];
            })
            ->all();

        return [
            'amount'            => $cleanAmount,
            'charge_percentage' => $chargePct,
            'original_charge'   => $originalCharge,
            'coupon_discount'   => $couponDiscount,
            'total_charge'      => $totalCharge,
            'buyer_charge'      => $buyerCharge,
            'seller_charge'     => $sellerCharge,
            'buyer_settlement'  => $buyerSettlement,
            'seller_settlement' => $sellerSettlement,
            'tiers'             => $tiers,
            'coupon_error'      => $couponError,
            'coupon_applied'    => $coupon && !$couponError,
            'coupon_model'      => ($coupon && !$couponError) ? $coupon : null,
        ];
    }

    /**
     * Create a new deal and atomically lock escrow if initiator is the buyer.
     */
    public function createDeal(User $user, array $data): Deal
    {
        if (!$user->isVerified()) {
            throw new RuntimeException('Profile verification is required before initiating an escrow deal.');
        }

        $counterpartyEmail = strtolower(trim($data['counterparty_email']));

        if ($counterpartyEmail === strtolower(trim($user->email))) {
            throw new RuntimeException('You cannot initiate a deal with yourself.');
        }

        $dealAmount = DecimalSafeMath::canonicalize($data['amount'], 2);
        if (DecimalSafeMath::comp($dealAmount, '0.00') <= 0) {
            throw new RuntimeException('Deal amount must be greater than zero.');
        }

        $chargePayer = $data['charge_payer'] ?? 'shared_50';
        $sellerPct = (string)($data['seller_pct'] ?? '0');
        $buyerPct = (string)($data['buyer_pct'] ?? '0');

        if ($chargePayer === 'custom') {
            $sumPct = DecimalSafeMath::add($sellerPct, $buyerPct, 2);
            if (DecimalSafeMath::comp($sumPct, '100.00') !== 0) {
                throw new RuntimeException('Custom charge percentages must equal 100%.');
            }
        }

        $categoryId = isset($data['category_id']) ? (int)$data['category_id'] : null;

        $calc = $this->calculateCharge(
            $dealAmount,
            $chargePayer,
            $data['coupon_code'] ?? null,
            $user,
            $sellerPct,
            $buyerPct,
            $categoryId
        );

        if (!empty($data['coupon_code']) && !empty($calc['coupon_error'])) {
            throw new RuntimeException($calc['coupon_error']);
        }

        $buyerPays = $calc['buyer_settlement'];
        $sellerGets = $calc['seller_settlement'];
        $totalCharge = $calc['total_charge'];
        $originalCharge = $calc['original_charge'];
        $couponDiscount = $calc['coupon_discount'];
        $coupon = $calc['coupon_model'];

        return DB::transaction(function () use (
            $user, $data, $counterpartyEmail, $dealAmount, $buyerPays,
            $sellerGets, $totalCharge, $originalCharge, $couponDiscount, $coupon
        ) {
            if ($coupon) {
                // Concurrency-safe pessimistic lock preventing race-condition over-redemption
                $lockedCoupon = Coupon::lockForUpdate()->find($coupon->id);
                if (!$lockedCoupon || !$lockedCoupon->isValidForUse()) {
                    throw new RuntimeException('This coupon is no longer valid or its usage limit has been exhausted.');
                }
                if ($lockedCoupon->usage_per_user) {
                    $userRedemptions = CouponUsage::where('coupon_id', $lockedCoupon->id)
                        ->where('user_id', $user->id)
                        ->count();
                    if ($userRedemptions >= $lockedCoupon->usage_per_user) {
                        throw new RuntimeException('You have reached the maximum per-user limit for this coupon.');
                    }
                }
            }
            $counterparty = User::where('email', $counterpartyEmail)->first();

            $deal = Deal::create([
                'deal_id'            => 'DX-' . mt_rand(100000, 999999),
                'title'              => $data['title'],
                'category_id'        => $data['category_id'] ?? null,
                'amount'             => $dealAmount,
                'buyer_pays'         => $buyerPays,
                'seller_gets'        => $sellerGets,
                'charge_total'       => $totalCharge,
                'initiator_id'       => $user->id,
                'counterparty_id'    => $counterparty?->id,
                'counterparty_email' => $counterpartyEmail,
                'initiator_role'     => $data['initiator_role'],
                'status'             => 'awaiting_acceptance',
                'deadline'           => $data['deadline'] ?? now()->addDays(7)->toDateString(),
                'workspace'          => [
                    'messages'        => [],
                    'submissions'     => [],
                    'extensions'      => [],
                    'custom_category' => $data['custom_category'] ?? null,
                ],
                'coupon_id'          => $coupon?->id,
                'original_charge'    => $coupon ? $originalCharge : null,
                'coupon_discount'    => $coupon ? $couponDiscount : null,
            ]);

            // If initiator is buyer, lock funds atomically
            if ($data['initiator_role'] === 'buyer') {
                $this->walletService->lockForEscrow(
                    $user,
                    $buyerPays,
                    $deal,
                    "Escrow locked for deal: {$data['title']}"
                );
            }

            if ($coupon) {
                CouponUsage::create([
                    'coupon_id'       => $coupon->id,
                    'user_id'         => $user->id,
                    'deal_id'         => $deal->id,
                    'original_charge' => $originalCharge,
                    'discount_amount' => $couponDiscount,
                    'final_charge'    => $totalCharge,
                ]);
                $coupon->increment('current_usage');
            }

            if ($counterparty) {
                Notification::create([
                    'user_id'        => $counterparty->id,
                    'type'           => 'deal_invitation',
                    'title'          => 'New Deal Invitation',
                    'message'        => "{$user->name} ({$user->email}) invited you to deal: {$data['title']} (৳{$dealAmount}).",
                    'reference_type' => Deal::class,
                    'reference_id'   => $deal->id,
                ]);
            }

            app(ConnectService::class)->ensureDealConversation($deal);

            return $deal->fresh(['initiator', 'counterparty']);
        });
    }

    /**
     * Get user deals.
     */
    public function getUserDeals(User $user)
    {
        return Deal::with(['initiator', 'counterparty', 'category'])
            ->where(function ($query) use ($user) {
                $query->where('initiator_id', $user->id)
                    ->orWhere('counterparty_id', $user->id)
                    ->orWhere('counterparty_email', strtolower($user->email));
            })
            ->orderBy('created_at', 'desc')
            ->get();
    }

    /**
     * Get single deal ensuring user is a party or administrator.
     */
    public function getDealForUser(int $id, User $user): Deal
    {
        $deal = Deal::with(['initiator', 'counterparty', 'category'])->findOrFail($id);

        if (!$this->isParty($deal, $user) && $user->role !== 'admin') {
            throw new RuntimeException('You are not a party to this deal.');
        }

        return $deal;
    }

    /**
     * Counterparty accepts the deal. If counterparty is the buyer, funds are locked atomically.
     */
    public function acceptDeal(int $id, User $user): Deal
    {
        return DB::transaction(function () use ($id, $user) {
            $deal = Deal::lockForUpdate()->findOrFail($id);

            if ($deal->status !== 'awaiting_acceptance') {
                throw new RuntimeException('This deal is not awaiting acceptance.');
            }

            if (
                $deal->counterparty_id !== $user->id &&
                strtolower($deal->counterparty_email) !== strtolower($user->email)
            ) {
                throw new RuntimeException('You are not the counterparty of this deal.');
            }

            if ($deal->initiator_role === 'seller') {
                // Counterparty is buyer and needs to fund escrow
                $buyerPays = DecimalSafeMath::canonicalize($deal->buyer_pays, 2);
                $this->walletService->lockForEscrow(
                    $user,
                    $buyerPays,
                    $deal,
                    "Deal accepted - escrow funded: {$deal->title}"
                );
            }

            $deal->counterparty_id = $user->id;
            $deal->status = 'funds_secured';
            $deal->accepted_at = now();
            $deal->save();

            app(ConnectService::class)->ensureDealConversation($deal);

            if ($deal->initiator_id) {
                Notification::create([
                    'user_id'        => $deal->initiator_id,
                    'type'           => 'deal_accepted',
                    'title'          => 'Deal Accepted',
                    'message'        => "Your deal '{$deal->title}' was accepted by {$user->name}. Funds are secured in escrow.",
                    'reference_type' => Deal::class,
                    'reference_id'   => $deal->id,
                ]);
            }

            return $deal->fresh(['initiator', 'counterparty']);
        });
    }

    /**
     * Counterparty declines the deal. If initiator funded escrow, funds are atomically refunded.
     */
    public function declineDeal(int $id, User $user): Deal
    {
        return DB::transaction(function () use ($id, $user) {
            $deal = Deal::lockForUpdate()->findOrFail($id);

            if ($deal->status !== 'awaiting_acceptance') {
                throw new RuntimeException('This deal is no longer awaiting acceptance.');
            }

            if (
                $deal->counterparty_id !== $user->id &&
                strtolower($deal->counterparty_email) !== strtolower($user->email)
            ) {
                throw new RuntimeException('You are not the counterparty of this deal.');
            }

            // Refund initiator if initiator was buyer who locked escrow
            if ($deal->initiator_role === 'buyer' && $deal->initiator) {
                $buyerPays = DecimalSafeMath::canonicalize($deal->buyer_pays, 2);
                $this->walletService->refundEscrow(
                    $deal->initiator,
                    $buyerPays,
                    $deal,
                    "Deal declined by counterparty - escrow refunded: {$deal->title}"
                );
            }

            $deal->counterparty_id = $user->id;
            $deal->status = 'declined';
            $deal->save();

            if ($deal->initiator_id) {
                Notification::create([
                    'user_id'        => $deal->initiator_id,
                    'type'           => 'deal_declined',
                    'title'          => 'Deal Declined',
                    'message'        => "Your deal invitation '{$deal->title}' was declined by the counterparty.",
                    'reference_type' => Deal::class,
                    'reference_id'   => $deal->id,
                ]);
            }

            return $deal->fresh(['initiator', 'counterparty']);
        });
    }

    /**
     * Buyer releases funds to seller upon satisfactory work.
     */
    public function releaseFunds(int $id, User $user): array
    {
        return DB::transaction(function () use ($id, $user) {
            $deal = Deal::lockForUpdate()->findOrFail($id);

            // Explicit allowlist of valid source states for buyer fund release
            $permittedStates = ['funds_secured', 'buyer_review'];
            if (!in_array($deal->status, $permittedStates, true)) {
                if (in_array($deal->status, ['completed', 'released'], true)) {
                    throw new RuntimeException('Funds already released.');
                }
                throw new RuntimeException("Funds cannot be released at this stage (current status: '{$deal->status}').");
            }

            if (!$this->isBuyer($deal, $user)) {
                throw new RuntimeException('Only the buyer can release funds.');
            }

            $seller = $this->getSeller($deal);
            if (!$seller) {
                throw new RuntimeException('Seller account not found. Cannot release funds.');
            }

            $sellerGets = DecimalSafeMath::canonicalize($deal->seller_gets, 2);

            $transaction = $this->walletService->releaseEscrow(
                $seller,
                $sellerGets,
                $deal,
                "Deal completed - funds released: {$deal->title}"
            );

            $deal->update([
                'status'       => 'completed',
                'completed_at' => now(),
            ]);

            Notification::create([
                'user_id'        => $seller->id,
                'type'           => 'funds_received',
                'title'          => 'Funds Received',
                'message'        => "৳{$sellerGets} has been released for deal: {$deal->title}.",
                'reference_type' => Deal::class,
                'reference_id'   => $deal->id,
            ]);

            return [
                'deal'           => $deal->fresh(['initiator', 'counterparty']),
                'wallet_balance' => $this->walletService->getBalance($seller->id),
                'transaction'    => $transaction,
            ];
        });
    }

    /**
     * Admin approves fund release for deal.
     */
    public function adminApproveFunds(int $id, User $admin): array
    {
        return DB::transaction(function () use ($id, $admin) {
            $deal = Deal::lockForUpdate()->findOrFail($id);

            // Workstream B: Explicit allowlist of valid source states for admin fund release
            $permittedStates = ['funds_secured', 'buyer_review', 'disputed'];
            if (!in_array($deal->status, $permittedStates, true)) {
                if (in_array($deal->status, ['completed', 'released'], true)) {
                    throw new RuntimeException('Funds already released.');
                }
                throw new RuntimeException("Cannot release funds: deal is currently in '{$deal->status}' status. Escrow funds must be in " . implode(', ', $permittedStates) . ".");
            }

            if ($deal->admin_approved) {
                throw new RuntimeException('Funds already approved.');
            }

            $seller = $this->getSeller($deal);
            if (!$seller) {
                throw new RuntimeException('Seller not found.');
            }

            $sellerGets = DecimalSafeMath::canonicalize($deal->seller_gets, 2);

            $transaction = $this->walletService->releaseEscrow(
                $seller,
                $sellerGets,
                $deal,
                "Admin approved funds release: {$deal->title}"
            );

            $deal->update([
                'admin_approved' => true,
                'status'         => 'completed',
                'completed_at'   => now(),
            ]);

            Notification::create([
                'user_id'        => $seller->id,
                'type'           => 'funds_received',
                'title'          => 'Funds Released by Admin',
                'message'        => "৳{$sellerGets} has been released for: {$deal->title}.",
                'reference_type' => Deal::class,
                'reference_id'   => $deal->id,
            ]);

            return [
                'deal'           => $deal->fresh(['initiator', 'counterparty']),
                'wallet_balance' => $this->walletService->getBalance($seller->id),
                'transaction'    => $transaction,
            ];
        });
    }

    /**
     * Submit work or deliverables for a deal into private storage.
     */
    public function submitWorkDeliverable(int $id, User $user, array $files = [], ?string $fileName = null, ?string $fileSize = null): Deal
    {
        $deal = Deal::findOrFail($id);

        if (!$this->isParty($deal, $user)) {
            throw new RuntimeException('Not authorized.');
        }

        if ($deal->status !== 'funds_secured') {
            throw new RuntimeException('Deal is not active.');
        }

        $workspace = $deal->workspace ?? ['messages' => [], 'submissions' => [], 'extensions' => []];

        if (!empty($files)) {
            foreach ($files as $file) {
                $path = $file->store("deals/{$deal->id}/deliverables", 'private');
                $size = number_format($file->getSize() / 1024 / 1024, 2) . ' MB';

                $workspace['submissions'][] = [
                    'file_name' => $file->getClientOriginalName(),
                    'file_path' => $path,
                    'file_size' => $size,
                    'status'    => 'Pending Approval',
                    'by'        => $user->email,
                    'at'        => now()->toISOString(),
                ];
            }
        } elseif ($fileName) {
            $workspace['submissions'][] = [
                'file_name' => $fileName,
                'file_size' => $fileSize ?? 'N/A',
                'file_path' => null,
                'status'    => 'Pending Approval',
                'by'        => $user->email,
                'at'        => now()->toISOString(),
            ];
        } else {
            throw new RuntimeException('No files provided.');
        }

        $deal->workspace = $workspace;
        $deal->save();

        return $deal;
    }

    /**
     * Buyer reviews submission.
     */
    public function reviewSubmission(int $id, User $user, string $decision): array
    {
        $deal = Deal::findOrFail($id);

        if (!$this->isParty($deal, $user)) {
            throw new RuntimeException('Not authorized.');
        }

        if ($deal->status !== 'funds_secured') {
            throw new RuntimeException('Deal is not active.');
        }

        if (!$this->isBuyer($deal, $user)) {
            throw new RuntimeException('Only buyer can review submissions.');
        }

        $workspace = $deal->workspace ?? ['messages' => [], 'submissions' => [], 'extensions' => []];

        if ($decision === 'approved') {
            foreach ($workspace['submissions'] as &$sub) {
                if ($sub['status'] === 'Pending Approval') {
                    $sub['status'] = 'Approved';
                }
            }

            $deal->update([
                'status'         => 'buyer_review',
                'buyer_accepted' => true,
                'workspace'      => $workspace,
            ]);

            return [
                'message' => 'Project accepted. Funds ready for release.',
                'deal'    => $deal,
            ];
        } else {
            foreach ($workspace['submissions'] as &$sub) {
                if ($sub['status'] === 'Pending Approval') {
                    $sub['status'] = 'Rejected';
                }
            }

            $deal->update([
                'status'    => 'disputed',
                'workspace' => $workspace,
            ]);

            return [
                'message' => 'Project rejected. Deal marked as disputed.',
                'deal'    => $deal,
            ];
        }
    }

    /**
     * Send workspace chat message.
     */
    public function sendWorkspaceMessage(int $id, User $user, string $text): Deal
    {
        $deal = Deal::findOrFail($id);

        if (!$this->isParty($deal, $user)) {
            throw new RuntimeException('Not authorized.');
        }

        $nowIso = now()->toISOString();
        $workspace = $deal->workspace ?? ['messages' => [], 'submissions' => [], 'extensions' => []];
        $workspace['messages'][] = [
            'sender_id'   => $user->id,
            'sender'      => $user->email,
            'sender_name' => $user->name,
            'text'        => $text,
            'created_at'  => $nowIso,
            'at'          => $nowIso,
        ];

        $deal->workspace = $workspace;
        $deal->save();

        app(ConnectService::class)->mirrorDealWorkspaceMessage($deal, $user, $text);

        return $deal;
    }

    /**
     * Request deadline extension.
     */
    public function requestExtension(int $id, User $user, int $days): Deal
    {
        $deal = Deal::findOrFail($id);

        if (!$this->isParty($deal, $user)) {
            throw new RuntimeException('Not authorized.');
        }

        $workspace = $deal->workspace ?? ['messages' => [], 'submissions' => [], 'extensions' => []];
        $workspace['extensions'][] = [
            'days'   => $days,
            'status' => 'Pending',
            'by'     => $user->email,
            'at'     => now()->toISOString(),
        ];

        $deal->workspace = $workspace;
        $deal->save();

        return $deal;
    }

    /**
     * Buyer approves deadline extension.
     */
    public function approveExtension(int $id, User $user, int $extensionIndex): Deal
    {
        $deal = Deal::findOrFail($id);

        if (!$this->isParty($deal, $user)) {
            throw new RuntimeException('Not authorized.');
        }

        if (!$this->isBuyer($deal, $user)) {
            throw new RuntimeException('Only buyer can approve extensions.');
        }

        $workspace = $deal->workspace ?? ['messages' => [], 'submissions' => [], 'extensions' => []];

        if (!isset($workspace['extensions'][$extensionIndex])) {
            throw new RuntimeException('Extension not found.');
        }

        $ext = &$workspace['extensions'][$extensionIndex];
        $ext['status'] = 'Approved';

        $currentDeadline = Carbon::parse($deal->deadline);
        $deal->deadline = $currentDeadline->addDays($ext['days'])->toDateString();
        $deal->workspace = $workspace;
        $deal->save();

        return $deal;
    }

    /**
     * Request custom service for a deal (1% charge).
     */
    public function requestCustomService(int $id, User $user): array
    {
        $deal = Deal::findOrFail($id);

        if (!$this->isParty($deal, $user)) {
            throw new RuntimeException('Not authorized.');
        }

        if (!$this->isBuyer($deal, $user)) {
            throw new RuntimeException('Only buyer can request custom service.');
        }

        if ($deal->custom_service) {
            throw new RuntimeException('Custom service already requested.');
        }

        $charge = DecimalSafeMath::mul($deal->amount, '0.01', 2);

        $deal->update([
            'custom_service'        => true,
            'custom_service_charge' => $charge,
        ]);

        return [
            'charge' => $charge,
            'deal'   => $deal,
        ];
    }

    /**
     * Store private dispute evidence files safely and return normalized metadata.
     */
    public function storeDisputeAttachments(int $reportId, array $files): array
    {
        $stored = [];
        foreach ($files as $file) {
            if (!$file instanceof UploadedFile || !$file->isValid()) {
                continue;
            }
            $origName = $file->getClientOriginalName();
            $ext = strtolower($file->getClientOriginalExtension() ?: $file->guessExtension() ?: 'bin');
            $safeName = Str::uuid() . '.' . preg_replace('/[^a-z0-9]/', '', $ext);
            $path = $file->storeAs("dispute_evidence/{$reportId}", $safeName, 'private');
            if ($path) {
                $stored[] = [
                    'disk'          => 'private',
                    'path'          => $path,
                    'original_name' => $origName,
                    'mime_type'     => $file->getMimeType() ?: $file->getClientMimeType(),
                    'size_bytes'    => (int) $file->getSize(),
                ];
            }
        }
        return $stored;
    }

    /**
     * Format dispute message for safe API exposure with secure streaming URLs.
     */
    public function formatDisputeMessage(DisputeMessage $m): array
    {
        $rawAtts = is_array($m->attachments) ? $m->attachments : [];
        $formattedAtts = [];
        foreach ($rawAtts as $idx => $att) {
            $url = route('private.files.stream', ['type' => 'dispute_attachment', 'id' => $m->id]) . '?index=' . $idx;
            $formattedAtts[] = [
                'index'         => $idx,
                'original_name' => $att['original_name'] ?? ('evidence-' . ($idx + 1)),
                'mime_type'     => $att['mime_type'] ?? 'application/octet-stream',
                'size_bytes'    => (int) ($att['size_bytes'] ?? 0),
                'url'           => $url,
                'download_url'  => $url . '&download=1',
            ];
        }

        return [
            'id'               => $m->id,
            'report_id'        => $m->report_id,
            'deal_id'          => $m->deal_id,
            'sender_id'        => $m->sender_id,
            'sender_role'      => $m->sender_role,
            'sender_name'      => $m->sender?->display_name ?: $m->sender?->name ?: ($m->sender_role === 'admin' ? 'MigratePay Admin' : ucfirst($m->sender_role)),
            'sender_username'  => $m->sender?->username,
            'sender_avatar'    => $m->sender?->profile_photo,
            'message'          => $m->message,
            'is_internal_note' => (bool) $m->is_internal_note,
            'attachments'      => $formattedAtts,
            'created_at'       => $m->created_at?->toISOString(),
        ];
    }

    /**
     * Notify all active staff members (avoiding duplicates and omitting self).
     */
    public function notifyStaffMembers(string $type, string $title, string $message, string $refType, int $refId, ?int $excludeUserId = null, ?int $preferredStaffId = null): void
    {
        $staff = User::whereIn('role', ['admin', 'co-admin', 'co_admin', 'support', 'support-team'])
            ->where('status', 'active')
            ->get();

        $recipients = $preferredStaffId
            ? $staff->filter(fn ($u) => $u->id === $preferredStaffId || $u->isAdmin())
            : $staff;

        foreach ($recipients as $member) {
            if ($excludeUserId && $member->id === $excludeUserId) {
                continue;
            }
            Notification::create([
                'user_id'        => $member->id,
                'type'           => $type,
                'title'          => $title,
                'message'        => $message,
                'reference_type' => $refType,
                'reference_id'   => $refId,
            ]);
        }
    }

    /**
     * Admin refunds escrowed deal funds atomically to buyer (using authoritative WalletService).
     */
    public function adminRefundFunds(int $id, User $admin, ?string $reason = null): array
    {
        return DB::transaction(function () use ($id, $admin, $reason) {
            $deal = Deal::lockForUpdate()->findOrFail($id);

            $permittedStates = ['funds_secured', 'buyer_review', 'disputed'];
            if (!in_array($deal->status, $permittedStates, true)) {
                throw new RuntimeException("Cannot refund funds: deal is currently in '{$deal->status}' status.");
            }
            if ($deal->admin_approved) {
                throw new RuntimeException('Funds already released to seller.');
            }

            $buyer = $this->getBuyer($deal);
            if (!$buyer) {
                throw new RuntimeException('Buyer account could not be resolved for escrow refund.');
            }

            $refundAmount = DecimalSafeMath::canonicalize($deal->buyer_pays, 2);
            $transaction = $this->walletService->refundEscrow(
                $buyer,
                $refundAmount,
                $deal,
                $reason ?: "Admin dispute resolution refund: {$deal->title}"
            );

            $deal->update([
                'status'       => 'cancelled',
                'completed_at' => now(),
            ]);

            Notification::create([
                'user_id'        => $buyer->id,
                'type'           => 'dispute_resolved',
                'title'          => 'Escrow Refunded by Admin',
                'message'        => "৳{$refundAmount} has been refunded to your wallet for deal: {$deal->title}.",
                'reference_type' => Deal::class,
                'reference_id'   => $deal->id,
            ]);

            if ($seller = $this->getSeller($deal)) {
                Notification::create([
                    'user_id'        => $seller->id,
                    'type'           => 'dispute_resolved',
                    'title'          => 'Deal Refunded to Buyer',
                    'message'        => "Admin resolved the dispute and refunded escrow for '{$deal->title}'.",
                    'reference_type' => Deal::class,
                    'reference_id'   => $deal->id,
                ]);
            }

            AuditLogService::log(
                'deal.admin_refund',
                "Admin {$admin->email} refunded ৳{$refundAmount} for deal #{$deal->id} ({$deal->deal_id})",
                'Deal',
                $deal->id
            );

            return [
                'deal'           => $deal->fresh(['initiator', 'counterparty']),
                'wallet_balance' => $this->walletService->getBalance($buyer->id),
                'transaction'    => $transaction,
            ];
        });
    }

    /**
     * Report an issue / open a formal dispute in a deal.
     */
    public function reportIssue(int $id, User $user, array $data, array $files = []): Report
    {
        return DB::transaction(function () use ($id, $user, $data, $files) {
            $deal = Deal::lockForUpdate()->findOrFail($id);

            if (!$this->isParty($deal, $user)) {
                throw new RuntimeException('Not authorized.');
            }

            $senderRole = $this->isBuyer($deal, $user) ? 'buyer' : 'seller';
            $report = Report::create([
                'deal_id'          => $deal->id,
                'reported_by'      => $user->id,
                'reason'           => $data['reason'],
                'category'         => $data['category'] ?? 'Escrow Dispute',
                'priority'         => strtolower((string) ($data['priority'] ?? 'normal')),
                'description'      => $data['description'] ?? '',
                'status'           => 'open',
                'last_activity_at' => now(),
            ]);

            $code = 'DSP-' . str_pad((string) $report->id, 4, '0', STR_PAD_LEFT);
            $report->update(['dispute_code' => $code]);

            $attachments = !empty($files) ? $this->storeDisputeAttachments($report->id, $files) : [];

            $initialText = trim((string) ($data['description'] ?? ''));
            if ($initialText === '') {
                $initialText = "Dispute opened for reason: {$data['reason']}";
            }

            DisputeMessage::create([
                'report_id'        => $report->id,
                'deal_id'          => $deal->id,
                'sender_id'        => $user->id,
                'sender_role'      => $senderRole,
                'message'          => $initialText,
                'is_internal_note' => false,
                'attachments'      => $attachments ?: null,
                'read_by_buyer_at' => $senderRole === 'buyer' ? now() : null,
                'read_by_seller_at'=> $senderRole === 'seller' ? now() : null,
            ]);

            DisputeActivityLog::create([
                'report_id' => $report->id,
                'actor_id'  => $user->id,
                'action'    => 'created',
                'to_value'  => 'open',
                'details'   => "Opened by {$senderRole}: {$data['reason']}",
            ]);

            if (in_array($deal->status, ['funds_secured', 'buyer_review'], true)) {
                $deal->update(['status' => 'disputed']);
            }

            // Notify creator confirmation + counterparty + staff
            Notification::create([
                'user_id'        => $user->id,
                'type'           => 'dispute_received',
                'title'          => "Dispute {$code} Received",
                'message'        => "Your dispute regarding '{$deal->title}' has been submitted to our mediation team.",
                'reference_type' => Deal::class,
                'reference_id'   => $deal->id,
            ]);

            $otherParty = $senderRole === 'buyer' ? $this->getSeller($deal) : $this->getBuyer($deal);
            if ($otherParty && $otherParty->id !== $user->id) {
                Notification::create([
                    'user_id'        => $otherParty->id,
                    'type'           => 'dispute_opened',
                    'title'          => "Dispute Filed on Deal {$deal->deal_id}",
                    'message'        => "{$user->name} opened dispute {$code} ({$data['reason']}) on '{$deal->title}'.",
                    'reference_type' => Deal::class,
                    'reference_id'   => $deal->id,
                ]);
            }

            $this->notifyStaffMembers(
                'dispute_submitted',
                "New Dispute {$code}",
                "Dispute submitted on deal {$deal->deal_id} ('{$deal->title}') by {$user->name}.",
                Report::class,
                $report->id,
                $user->id
            );

            return $report->fresh(['reporter', 'messages.sender', 'deal']);
        });
    }

    /**
     * Get reports for a deal (stripping admin-only internal notes for non-staff).
     */
    public function getReports(int $id, User $user)
    {
        $deal = Deal::findOrFail($id);

        if (!$this->isParty($deal, $user) && !$user->isStaff()) {
            throw new RuntimeException('Not authorized.');
        }

        $isStaff = $user->isStaff();
        $isBuyer = $this->isBuyer($deal, $user);

        $reports = Report::with([
            'reporter:id,name,username,display_name,profile_photo',
            'resolver:id,name,username,display_name',
            'assignedStaff:id,name,username,display_name',
            'messages' => function ($q) use ($isStaff) {
                if (!$isStaff) {
                    $q->where('is_internal_note', false);
                }
                $q->with('sender:id,name,username,display_name,profile_photo,role')->orderBy('created_at', 'asc');
            },
            'activityLogs' => function ($q) use ($isStaff) {
                if (!$isStaff) {
                    $q->where('action', '!=', 'internal_note');
                }
                $q->with('actor:id,name,username,display_name')->orderBy('created_at', 'desc');
            },
        ])
            ->where('deal_id', $deal->id)
            ->orderBy('created_at', 'desc')
            ->get();

        // Mark participant read timestamps on visible messages
        if (!$isStaff && $reports->isNotEmpty()) {
            $col = $isBuyer ? 'read_by_buyer_at' : 'read_by_seller_at';
            DisputeMessage::whereIn('report_id', $reports->pluck('id'))
                ->where('is_internal_note', false)
                ->whereNull($col)
                ->update([$col => now()]);
        }

        return $reports->map(function (Report $r) {
            $arr = $r->toArray();
            $arr['formatted_messages'] = $r->messages->map(fn ($m) => $this->formatDisputeMessage($m))->values()->all();
            return $arr;
        });
    }

    /**
     * Buyer or Seller replies to an active dispute thread (with optional evidence attachments).
     */
    public function replyUserDispute(int $dealId, int $reportId, User $user, string $message, array $files = []): array
    {
        return DB::transaction(function () use ($dealId, $reportId, $user, $message, $files) {
            $deal = Deal::findOrFail($dealId);
            if (!$this->isParty($deal, $user)) {
                throw new RuntimeException('Unauthorized access to this dispute.');
            }

            $report = Report::lockForUpdate()->where('deal_id', $deal->id)->findOrFail($reportId);
            if (strtolower((string) $report->status) === 'closed') {
                throw new RuntimeException('This dispute has been closed and can no longer receive replies.');
            }

            $senderRole = $this->isBuyer($deal, $user) ? 'buyer' : 'seller';

            $msg = DisputeMessage::create([
                'report_id'         => $report->id,
                'deal_id'           => $deal->id,
                'sender_id'         => $user->id,
                'sender_role'       => $senderRole,
                'message'           => trim($message),
                'is_internal_note'  => false,
                'attachments'       => null,
                'read_by_buyer_at'  => $senderRole === 'buyer' ? now() : null,
                'read_by_seller_at' => $senderRole === 'seller' ? now() : null,
            ]);

            if (!empty($files)) {
                $stored = $this->storeDisputeAttachments($report->id, $files);
                if (!empty($stored)) {
                    $msg->update(['attachments' => $stored]);
                }
            }

            $prevStatus = strtolower((string) $report->status);
            $nextStatus = $report->status;
            if (
                ($prevStatus === 'awaiting_buyer' && $senderRole === 'buyer') ||
                ($prevStatus === 'awaiting_seller' && $senderRole === 'seller') ||
                $prevStatus === 'open'
            ) {
                $nextStatus = 'under_review';
            }

            $report->update([
                'status'           => $nextStatus,
                'last_activity_at' => now(),
            ]);

            DisputeActivityLog::create([
                'report_id'  => $report->id,
                'actor_id'   => $user->id,
                'action'     => !empty($files) ? 'evidence_uploaded' : 'message',
                'from_value' => $prevStatus !== $nextStatus ? $prevStatus : null,
                'to_value'   => $prevStatus !== $nextStatus ? $nextStatus : null,
                'details'    => !empty($files)
                    ? "{$senderRole} replied with " . count($files) . " evidence file(s)."
                    : "{$senderRole} posted a message.",
            ]);

            $otherParty = $senderRole === 'buyer' ? $this->getSeller($deal) : $this->getBuyer($deal);
            if ($otherParty && $otherParty->id !== $user->id) {
                Notification::create([
                    'user_id'        => $otherParty->id,
                    'type'           => 'dispute_message',
                    'title'          => "New Reply on Dispute {$report->dispute_code}",
                    'message'        => "{$user->name} added an update to dispute {$report->dispute_code} ({$deal->title}).",
                    'reference_type' => Deal::class,
                    'reference_id'   => $deal->id,
                ]);
            }

            $this->notifyStaffMembers(
                'dispute_reply',
                "Participant Reply • {$report->dispute_code}",
                "{$user->name} ({$senderRole}) posted a new message" . (!empty($files) ? ' with evidence' : '') . " in {$report->dispute_code}.",
                Report::class,
                $report->id,
                $user->id,
                $report->assigned_to
            );

            return $this->formatDisputeMessage($msg->fresh('sender'));
        });
    }

    /**
     * Admin: Resolve a report.
     */
    public function resolveReport(int $id, User $admin, string $resolutionNote): Report
    {
        $report = Report::findOrFail($id);

        $report->update([
            'status'          => 'resolved',
            'resolution_note' => $resolutionNote,
            'resolved_by'     => $admin->id,
            'resolved_at'     => now(),
        ]);

        return $report;
    }

    /**
     * Admin: List all deals with optional status filter.
     */
    public function getAdminDeals(?string $status = null)
    {
        $query = Deal::with(['initiator', 'counterparty', 'category'])->orderBy('created_at', 'desc');

        if ($status && in_array($status, ['awaiting_acceptance', 'funds_secured', 'released', 'completed', 'disputed', 'buyer_review'])) {
            $query->where('status', $status);
        }

        return $query->get();
    }

    /**
     * Admin: List all reports.
     */
    public function getAdminReports(?string $status = null)
    {
        $query = Report::with(['deal', 'reporter', 'resolver'])->orderBy('created_at', 'desc');

        if ($status && in_array($status, ['open', 'resolved'])) {
            $query->where('status', $status);
        }

        return $query->get();
    }

    /**
     * Check if user is a party to the deal.
     */
    public function isParty(Deal $deal, User $user): bool
    {
        return $deal->initiator_id === $user->id
            || $deal->counterparty_id === $user->id
            || strtolower(trim($deal->counterparty_email)) === strtolower(trim($user->email));
    }

    /**
     * Check if user is the buyer in the deal.
     */
    public function isBuyer(Deal $deal, User $user): bool
    {
        if ($deal->initiator_role === 'buyer') {
            return $deal->initiator_id === $user->id;
        }
        return $deal->counterparty_id === $user->id
            || strtolower(trim($deal->counterparty_email)) === strtolower(trim($user->email));
    }

    /**
     * Get the seller user model.
     */
    public function getSeller(Deal $deal): ?User
    {
        if ($deal->initiator_role === 'seller') {
            return $deal->initiator;
        }
        if ($deal->counterparty_id) {
            return $deal->counterparty;
        }
        return User::where('email', strtolower(trim($deal->counterparty_email)))->first();
    }

    /**
     * Get the buyer user model.
     */
    public function getBuyer(Deal $deal): ?User
    {
        $buyerId = $this->getBuyerId($deal);
        if ($buyerId) {
            return User::find($buyerId);
        }
        if ($deal->initiator_role === 'seller' && $deal->counterparty_email) {
            return User::where('email', strtolower(trim($deal->counterparty_email)))->first();
        }
        return null;
    }

    /**
     * Get the buyer user ID.
     */
    public function getBuyerId(Deal $deal): ?int
    {
        if ($deal->initiator_role === 'buyer') {
            return $deal->initiator_id;
        }
        return $deal->counterparty_id;
    }
}
