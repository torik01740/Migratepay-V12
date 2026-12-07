<?php

namespace App\Services;

use App\Models\Deal;
use App\Models\Deposit;
use App\Models\Notification;
use App\Models\PaymentGateway;
use App\Models\PaymentWebhookIdempotency;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class PaymentGatewayService
{
    public function __construct(
        protected WalletService $walletService,
        protected DealService $dealService
    ) {}

    /**
     * Initiate a gateway checkout session (supports Manual QR/MFS/Bank, Bangla QR & SSLCommerz v4).
     */
    public function createCheckout(User $user, string $gatewayIdentifier, string $amount, string $purpose = 'deposit', ?int $dealId = null): array
    {
        $gateway = is_numeric($gatewayIdentifier)
            ? PaymentGateway::find((int) $gatewayIdentifier)
            : PaymentGateway::where('slug', $gatewayIdentifier)->first();

        if (!$gateway) {
            throw new RuntimeException("Payment gateway '{$gatewayIdentifier}' was not found.");
        }
        if ($gateway->status === 'maintenance') {
            throw new RuntimeException($gateway->maintenance_message ?: "{$gateway->name} is temporarily under maintenance.");
        }
        if (!$gateway->is_active || $gateway->status === 'inactive') {
            throw new RuntimeException("Payment gateway '{$gateway->name}' is disabled.");
        }

        $cleanAmount = DecimalSafeMath::canonicalize($amount, 2);
        $minDep = DecimalSafeMath::canonicalize((string) ($gateway->min_deposit ?? '10.00'), 2);
        $maxDep = DecimalSafeMath::canonicalize((string) ($gateway->max_deposit ?? '5000000.00'), 2);

        if (DecimalSafeMath::comp($cleanAmount, $minDep) < 0) {
            throw new RuntimeException("Minimum payment amount for {$gateway->name} is ৳{$minDep}.");
        }
        if (DecimalSafeMath::comp($maxDep, '0.00') > 0 && DecimalSafeMath::comp($cleanAmount, $maxDep) > 0) {
            throw new RuntimeException("Maximum payment amount for {$gateway->name} is ৳{$maxDep}.");
        }

        // Calculate gateway fee (percentage + fixed)
        $feePct = DecimalSafeMath::canonicalize((string) ($gateway->fee_percentage ?? '0.00'), 2);
        $feeFixed = DecimalSafeMath::canonicalize((string) ($gateway->fee_fixed ?? '0.00'), 2);
        $fraction = DecimalSafeMath::div($feePct, '100.00', 4);
        $gatewayFee = DecimalSafeMath::add(DecimalSafeMath::mul($cleanAmount, $fraction, 2), $feeFixed, 2);
        $totalPayable = DecimalSafeMath::add($cleanAmount, $gatewayFee, 2);

        $paymentRef = 'PAY-' . strtoupper(substr(bin2hex(random_bytes(5)), 0, 10));

        // Create pending deposit record (never credited until verified!)
        $deposit = null;
        if ($purpose === 'deposit') {
            $deposit = Deposit::create([
                'user_id'         => $user->id,
                'gateway_id'      => $gateway->id,
                'amount'          => $cleanAmount,
                'fee'             => $gatewayFee,
                'net_amount'      => $cleanAmount,
                'gateway'         => $gateway->slug,
                'transaction_ref' => $paymentRef,
                'proof_note'      => "Initiated online checkout Ref: {$paymentRef}",
                'status'          => 'pending',
                'admin_read'      => false,
            ]);
        }

        $checkoutUrl = route('payments.checkout.redirect', ['ref' => $paymentRef]);
        $cfg = is_array($gateway->config) ? $gateway->config : [];

        // Real SSLCommerz Session Initiation
        if (str_contains(strtolower($gateway->slug), 'sslcommerz')) {
            if (empty($gateway->store_id) || empty($gateway->store_password)) {
                throw new RuntimeException('SSLCommerz Store ID and Store Password must be configured by an administrator.');
            }

            $baseEndpoint = $gateway->sandbox_mode
                ? 'https://sandbox.sslcommerz.com/gwprocess/v4/api.php'
                : 'https://securepay.sslcommerz.com/gwprocess/v4/api.php';

            $response = Http::asForm()->timeout(20)->post($baseEndpoint, [
                'store_id'         => $gateway->store_id,
                'store_passwd'     => $gateway->store_password,
                'total_amount'     => $totalPayable,
                'currency'         => $gateway->currency ?: 'BDT',
                'tran_id'          => $paymentRef,
                'success_url'      => ($cfg['success_url'] ?? url('/api/payments/callback/sslcommerz')) . '?deposit_id=' . ($deposit?->id ?? 0),
                'fail_url'         => $cfg['fail_url'] ?? url('/dashboard/deposit?payment=failed'),
                'cancel_url'       => $cfg['cancel_url'] ?? url('/dashboard/deposit?payment=cancelled'),
                'ipn_url'          => $cfg['ipn_url'] ?? url('/api/payments/webhook/sslcommerz'),
                'cus_name'         => $user->name,
                'cus_email'        => $user->email,
                'cus_add1'         => $user->address ?: 'Dhaka',
                'cus_city'         => $user->city ?: 'Dhaka',
                'cus_country'      => $user->country ?: 'Bangladesh',
                'cus_phone'        => $user->phone ?: '01700000000',
                'shipping_method'  => 'NO',
                'product_name'     => 'MigratePay Wallet Funding',
                'product_category' => 'Wallet',
                'product_profile'  => 'non-physical-goods',
                'value_a'          => (string) $user->id,
                'value_b'          => (string) ($deposit?->id ?? 0),
                'value_c'          => $cleanAmount,
            ]);

            $body = $response->json() ?: [];
            if (!$response->successful() || empty($body['GatewayPageURL'])) {
                $reason = $body['failedreason'] ?? 'SSLCommerz session initiation rejected.';
                $this->appendGatewayLog($gateway, 'checkout_init', 'failed', $reason);
                throw new RuntimeException($reason);
            }

            $checkoutUrl = $body['GatewayPageURL'];
            $this->appendGatewayLog($gateway, 'checkout_init', 'ok', "Session initiated {$paymentRef}");
        }

        $secretKey = $gateway->secret_key ?: config('app.key');
        $signature = hash_hmac('sha256', "{$paymentRef}|{$cleanAmount}|{$gateway->slug}|{$user->id}", $secretKey);

        return [
            'payment_reference' => $paymentRef,
            'deposit_id'        => $deposit?->id,
            'deal_id'           => $dealId,
            'amount'            => $cleanAmount,
            'fee'               => $gatewayFee,
            'total_payable'     => $totalPayable,
            'currency'          => $gateway->currency ?? 'BDT',
            'gateway'           => $gateway->toPublicArray(),
            'signature'         => $signature,
            'checkout_url'      => $checkoutUrl,
        ];
    }

    /**
     * Authoritative SSLCommerz server-side validation API call.
     */
    protected function validateSslCommerzServer(PaymentGateway $gateway, array $payload): array
    {
        $valId = (string) ($payload['val_id'] ?? '');
        if ($valId === '') {
            throw new RuntimeException('SSLCommerz validation ID (val_id) is missing. Browser return alone cannot confirm payment.');
        }

        $validatorUrl = $gateway->sandbox_mode
            ? 'https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php'
            : 'https://securepay.sslcommerz.com/validator/api/validationserverAPI.php';

        $res = Http::timeout(15)->get($validatorUrl, [
            'val_id'       => $valId,
            'store_id'     => $gateway->store_id,
            'store_passwd' => $gateway->store_password,
            'format'       => 'json',
        ]);

        $data = $res->json() ?: [];
        $valStatus = strtoupper((string) ($data['status'] ?? ''));
        if (!$res->successful() || !in_array($valStatus, ['VALID', 'VALIDATED'], true)) {
            $msg = "SSLCommerz server validation declined ({$valStatus}).";
            $this->appendGatewayLog($gateway, 'server_validation', 'failed', $msg);
            throw new RuntimeException($msg);
        }

        return $data;
    }

    /**
     * Test gateway connection & configuration readiness safely server-side.
     */
    public function testConnection(PaymentGateway $gateway): array
    {
        $slug = strtolower((string) $gateway->slug);

        if (str_contains($slug, 'sslcommerz')) {
            if (empty($gateway->store_id) || empty($gateway->store_password)) {
                $status = 'missing_credentials';
                $msg = 'Store ID and Store Password are required to connect to SSLCommerz.';
                $gateway->update([
                    'last_connection_status' => $status,
                    'last_tested_at'         => now(),
                ]);
                $this->appendGatewayLog($gateway, 'connection_test', 'failed', $msg);
                return ['ok' => false, 'status' => $status, 'message' => $msg];
            }

            $baseEndpoint = $gateway->sandbox_mode
                ? 'https://sandbox.sslcommerz.com/gwprocess/v4/api.php'
                : 'https://securepay.sslcommerz.com/gwprocess/v4/api.php';

            try {
                $res = Http::asForm()->timeout(10)->post($baseEndpoint, [
                    'store_id'         => $gateway->store_id,
                    'store_passwd'     => $gateway->store_password,
                    'total_amount'     => '10.00',
                    'currency'         => $gateway->currency ?: 'BDT',
                    'tran_id'          => 'PROBE-' . uniqid(),
                    'success_url'      => url('/api/payments/callback/sslcommerz'),
                    'fail_url'         => url('/dashboard/deposit'),
                    'cancel_url'       => url('/dashboard/deposit'),
                    'cus_name'         => 'Connection Probe',
                    'cus_email'        => 'probe@migratepay.local',
                    'cus_add1'         => 'Dhaka',
                    'cus_city'         => 'Dhaka',
                    'cus_country'      => 'Bangladesh',
                    'cus_phone'        => '01700000000',
                    'shipping_method'  => 'NO',
                    'product_name'     => 'Probe',
                    'product_category' => 'Verification',
                    'product_profile'  => 'non-physical-goods',
                ]);
                $json = $res->json() ?: [];
                if ($res->successful() && !empty($json['status']) && strtoupper((string) $json['status']) === 'SUCCESS') {
                    $status = $gateway->sandbox_mode ? 'sandbox_connected' : 'live_connected';
                    $msg = 'SSLCommerz ' . ($gateway->sandbox_mode ? 'Sandbox' : 'Live') . ' handshake succeeded.';
                    $gateway->update([
                        'last_connection_status' => $status,
                        'last_tested_at'         => now(),
                    ]);
                    $this->appendGatewayLog($gateway, 'connection_test', 'ok', $msg);
                    return ['ok' => true, 'status' => $status, 'message' => $msg];
                }

                $reason = $json['failedreason'] ?? 'SSLCommerz returned authentication failure.';
                $gateway->update([
                    'last_connection_status' => 'auth_failed',
                    'last_tested_at'         => now(),
                ]);
                $this->appendGatewayLog($gateway, 'connection_test', 'failed', $reason);
                return ['ok' => false, 'status' => 'auth_failed', 'message' => $reason];
            } catch (\Throwable $e) {
                $msg = 'Network error reaching SSLCommerz API: ' . $e->getMessage();
                $gateway->update([
                    'last_connection_status' => 'unreachable',
                    'last_tested_at'         => now(),
                ]);
                $this->appendGatewayLog($gateway, 'connection_test', 'error', $msg);
                return ['ok' => false, 'status' => 'unreachable', 'message' => $msg];
            }
        }

        // Generic Automated API / Integrated QR / Manual readiness check
        $configured = $gateway->isConfigured();
        $status = $configured ? 'configured_ready' : 'incomplete_config';
        $msg = $configured
            ? "{$gateway->name} configuration verified and ready."
            : "{$gateway->name} is missing required account, QR, or API details.";

        $gateway->update([
            'last_connection_status' => $status,
            'last_tested_at'         => now(),
        ]);
        $this->appendGatewayLog($gateway, 'config_check', $configured ? 'ok' : 'warning', $msg);

        return ['ok' => $configured, 'status' => $status, 'message' => $msg];
    }

    protected function appendGatewayLog(PaymentGateway $gateway, string $action, string $outcome, string $detail): void
    {
        $logs = is_array($gateway->integration_logs) ? $gateway->integration_logs : [];
        array_unshift($logs, [
            'action'  => $action,
            'outcome' => $outcome,
            'detail'  => $detail,
            'at'      => now()->toIso8601String(),
        ]);
        $gateway->update(['integration_logs' => array_slice($logs, 0, 25)]);
    }

    /**
     * Process gateway webhook or server callback idempotently.
     */
    public function processCallback(string $gatewaySlug, array $payload, ?string $signatureHeader = null): array
    {
        $gateway = PaymentGateway::where('slug', $gatewaySlug)->first();
        if (!$gateway) {
            throw new RuntimeException("Payment gateway '{$gatewaySlug}' not found.");
        }

        $isSslCommerz = str_contains(strtolower($gateway->slug), 'sslcommerz');

        // For SSLCommerz callbacks without a custom webhook HMAC header, ALWAYS require server-side validation API!
        if ($isSslCommerz && !$signatureHeader) {
            $verified = $this->validateSslCommerzServer($gateway, $payload);
            $payload['status'] = $verified['status'] ?? 'VALID';
            $payload['tran_id'] = $verified['tran_id'] ?? ($payload['tran_id'] ?? null);
            if (!isset($payload['amount']) && isset($verified['value_c'])) {
                $payload['amount'] = $verified['value_c'];
            }
            if (!isset($payload['user_id']) && isset($verified['value_a'])) {
                $payload['user_id'] = $verified['value_a'];
            }
            if (!isset($payload['deposit_id']) && isset($verified['value_b'])) {
                $payload['deposit_id'] = $verified['value_b'];
            }
        } elseif ($signatureHeader) {
            $secretKey = $gateway->secret_key ?: config('app.key');
            $expectedSignature = hash_hmac('sha256', json_encode($payload), $secretKey);
            if (!hash_equals($expectedSignature, $signatureHeader)) {
                Log::warning("PaymentGateway webhook signature mismatch for {$gatewaySlug}");
                throw new RuntimeException("Invalid webhook signature.");
            }
        } elseif ($gateway->type === 'automated_api') {
            throw new RuntimeException("Automated payment callback requires verifiable signature or provider validation token.");
        }

        $paymentRef = $payload['payment_reference'] ?? $payload['tran_id'] ?? $payload['paymentID'] ?? $payload['trxID'] ?? null;
        $status = strtolower((string) ($payload['status'] ?? ''));
        $amount = isset($payload['amount']) ? DecimalSafeMath::canonicalize((string) $payload['amount'], 2) : '0.00';
        $userId = (int) ($payload['user_id'] ?? $payload['customer_id'] ?? $payload['value_a'] ?? 0);
        $depositId = (int) ($payload['deposit_id'] ?? $payload['value_b'] ?? 0);

        if (!$paymentRef) {
            throw new RuntimeException("Missing payment reference in gateway callback.");
        }

        // 1. Idempotency check
        $existingIdempotency = PaymentWebhookIdempotency::where('gateway_slug', $gatewaySlug)
            ->where('payment_reference', $paymentRef)
            ->where('status', 'completed')
            ->first();

        if ($existingIdempotency) {
            return [
                'success'        => true,
                'status'         => 'already_processed',
                'message'        => 'Payment has already been processed successfully.',
                'transaction_id' => $existingIdempotency->transaction_id,
            ];
        }

        $existingTxn = Transaction::where('description', 'LIKE', "%[PAYMENT_REF:{$paymentRef}]%")->first();
        if ($existingTxn) {
            return [
                'success'        => true,
                'status'         => 'already_processed',
                'message'        => 'Payment has already been processed successfully.',
                'transaction_id' => $existingTxn->id,
            ];
        }

        if (!in_array($status, ['success', 'completed', 'paid', 'valid', 'validated'], true)) {
            return [
                'success' => false,
                'status'  => 'failed',
                'message' => "Payment status reported as '{$status}'.",
            ];
        }

        $staleRecord = PaymentWebhookIdempotency::where('gateway_slug', $gatewaySlug)
            ->where('payment_reference', $paymentRef)
            ->where(function ($q) {
                $q->where('status', 'failed')
                  ->orWhere(function ($sub) {
                      $sub->where('status', 'processing')
                          ->where('updated_at', '<', now()->subSeconds(60));
                  });
            })
            ->first();

        if ($staleRecord) {
            $staleRecord->delete();
        }

        try {
            $idempotency = PaymentWebhookIdempotency::create([
                'gateway_slug'      => $gatewaySlug,
                'payment_reference' => $paymentRef,
                'status'            => 'processing',
                'user_id'           => $userId ?: null,
                'amount'            => $amount,
                'response_payload'  => $payload,
            ]);
        } catch (UniqueConstraintViolationException|QueryException $e) {
            $pollAttempts = 0;
            while ($pollAttempts < 15) {
                $existing = PaymentWebhookIdempotency::where('gateway_slug', $gatewaySlug)
                    ->where('payment_reference', $paymentRef)
                    ->first();

                if (!$existing) {
                    break;
                }
                if ($existing->status === 'completed') {
                    return [
                        'success'        => true,
                        'status'         => 'already_processed',
                        'message'        => 'Payment has already been processed successfully.',
                        'transaction_id' => $existing->transaction_id,
                    ];
                }
                if ($existing->status === 'failed') {
                    $existing->delete();
                    break;
                }
                usleep(200000);
                $pollAttempts++;
            }

            $existing = PaymentWebhookIdempotency::where('gateway_slug', $gatewaySlug)
                ->where('payment_reference', $paymentRef)
                ->first();

            if ($existing && $existing->status === 'completed') {
                return [
                    'success'        => true,
                    'status'         => 'already_processed',
                    'message'        => 'Payment has already been processed successfully.',
                    'transaction_id' => $existing->transaction_id,
                ];
            }
            if (!$existing) {
                return $this->processCallback($gatewaySlug, $payload, $signatureHeader);
            }
            throw new RuntimeException("Concurrent payment settlement is currently in progress. Please retry shortly.");
        }

        try {
            $result = DB::transaction(function () use ($gateway, $paymentRef, $amount, $userId, $depositId, $idempotency) {
                $deposit = $depositId
                    ? Deposit::lockForUpdate()->find($depositId)
                    : Deposit::where('transaction_ref', $paymentRef)->lockForUpdate()->first();

                $targetUserId = $userId ?: ($deposit?->user_id ?? 0);
                $user = User::lockForUpdate()->find($targetUserId);

                if (!$user) {
                    throw new RuntimeException("User account not found for payment reference {$paymentRef}");
                }

                $creditAmount = ($deposit && DecimalSafeMath::comp((string) $deposit->amount, '0.00') > 0)
                    ? DecimalSafeMath::canonicalize((string) $deposit->amount, 2)
                    : $amount;

                if ($deposit && $deposit->status === 'pending') {
                    $deposit->update([
                        'status'      => 'approved',
                        'admin_note'  => "Verified online settlement (Ref: {$paymentRef})",
                        'reviewed_at' => now(),
                    ]);
                }

                $transaction = $this->walletService->credit(
                    $user,
                    $creditAmount,
                    'deposit',
                    Deposit::class,
                    $deposit?->id ?: 0,
                    "Online payment deposit via {$gateway->name} [PAYMENT_REF:{$paymentRef}]",
                    "payment_{$paymentRef}"
                );

                $gateway->update(['last_successful_tx_at' => now()]);

                Notification::create([
                    'user_id' => $user->id,
                    'type'    => 'deposit_approved',
                    'title'   => 'Deposit Credited',
                    'message' => "Your payment of ৳{$creditAmount} via {$gateway->name} has been verified and credited to your wallet.",
                ]);

                $idempotency->update([
                    'status'         => 'completed',
                    'transaction_id' => $transaction->id,
                    'user_id'        => $user->id,
                ]);

                return [
                    'success'        => true,
                    'status'         => 'credited',
                    'payment_ref'    => $paymentRef,
                    'amount'         => $creditAmount,
                    'wallet_balance' => $this->walletService->getBalance($user->id),
                    'transaction_id' => $transaction->id,
                ];
            });

            $this->appendGatewayLog($gateway, 'settlement', 'ok', "Credited {$result['amount']} Ref={$paymentRef}");
            return $result;
        } catch (\Throwable $e) {
            $idempotency->delete();
            $this->appendGatewayLog($gateway, 'settlement', 'failed', $e->getMessage());
            throw $e;
        }
    }
}
