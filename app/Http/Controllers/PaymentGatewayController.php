<?php

namespace App\Http\Controllers;

use App\Models\Deposit;
use App\Models\PaymentGateway;
use App\Services\AuditLogService;
use App\Services\PaymentGatewayService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class PaymentGatewayController extends Controller
{
    public function __construct(
        protected PaymentGatewayService $gatewayService
    ) {}

    /**
     * Public & User Add Balance endpoint: synchronized real gateway configurations.
     */
    public function publicSettings(): JsonResponse
    {
        $gateways = PaymentGateway::publiclyVisible()->get();

        $publicList = $gateways->map(fn (PaymentGateway $g) => $g->toPublicArray())->values();

        return response()->json($publicList);
    }

    /**
     * Initiate online payment checkout session.
     */
    public function initiateCheckout(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'gateway' => 'required|string|max:100',
            'amount'  => 'required|numeric|min:1',
            'purpose' => 'nullable|string|in:deposit,deal',
            'deal_id' => 'nullable|integer',
        ]);

        try {
            $result = $this->gatewayService->createCheckout(
                Auth::user(),
                $validated['gateway'],
                (string) $validated['amount'],
                $validated['purpose'] ?? 'deposit',
                $validated['deal_id'] ?? null
            );

            return response()->json([
                'success'  => true,
                'checkout' => $result,
            ]);
        } catch (\RuntimeException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    /**
     * Process incoming gateway webhook.
     */
    public function handleWebhook(Request $request, string $gateway): JsonResponse
    {
        $signature = $request->header('X-Signature') ?? $request->header('X-Webhook-Signature');
        $result = $this->gatewayService->processCallback($gateway, $request->all(), $signature);

        return response()->json($result);
    }

    /**
     * Process incoming browser callback (server verifies with gateway API).
     */
    public function handleCallback(Request $request, string $gateway): JsonResponse
    {
        try {
            $result = $this->gatewayService->processCallback($gateway, $request->all());
            return response()->json($result);
        } catch (\RuntimeException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    /**
     * Helper: compute real deposit stats for a gateway without losing historical records.
     */
    protected function computeGatewayStats(PaymentGateway $gateway): array
    {
        $slug = strtolower((string) $gateway->slug);
        $name = strtolower((string) $gateway->name);

        $query = Deposit::query()->where(function ($q) use ($gateway, $slug, $name) {
            $q->where('gateway_id', $gateway->id)
                ->orWhereRaw('LOWER(gateway) = ?', [$slug])
                ->orWhereRaw('LOWER(gateway) = ?', [$name]);
        });

        $total = (int) (clone $query)->count();
        $approved = (int) (clone $query)->where('status', 'approved')->count();
        $pending = (int) (clone $query)->where('status', 'pending')->count();
        $rejected = (int) (clone $query)->where('status', 'rejected')->count();
        $approvedAmount = (float) ((clone $query)->where('status', 'approved')->sum('amount') ?? 0);
        $totalFees = (float) ((clone $query)->where('status', 'approved')->sum('fee') ?? 0);
        $decided = $approved + $rejected;
        $successRate = $decided > 0 ? round(($approved / $decided) * 100, 1) : ($approved > 0 ? 100.0 : 0.0);

        return [
            'total_transactions' => $total,
            'approved_count'     => $approved,
            'pending_count'      => $pending,
            'rejected_count'     => $rejected,
            'total_volume'       => number_format($approvedAmount, 2, '.', ''),
            'total_fees'         => number_format($totalFees, 2, '.', ''),
            'success_rate'       => $successRate,
        ];
    }

    /**
     * Helper: sanitize admin payload (masking credentials, hiding raw secrets).
     */
    protected function formatGatewayForAdmin(PaymentGateway $gateway, bool $includeMaskedCredentials): array
    {
        $data = $gateway->toArray();
        $data['is_configured'] = $gateway->isConfigured();
        $data['type_label'] = PaymentGateway::TYPES[$gateway->type] ?? 'Payment Gateway';
        $data['stats'] = $this->computeGatewayStats($gateway);

        if ($includeMaskedCredentials) {
            $data['has_api_key'] = !empty($gateway->api_key);
            $data['has_secret_key'] = !empty($gateway->secret_key);
            $data['has_store_password'] = !empty($gateway->store_password);
            $data['api_key_masked'] = $gateway->api_key ? substr($gateway->api_key, 0, 4) . '••••••••' : null;
            $data['secret_key_masked'] = $gateway->secret_key ? substr($gateway->secret_key, 0, 4) . '••••••••' : null;
            $data['store_password_masked'] = $gateway->store_password ? '••••••••' : null;
        } else {
            unset($data['store_id']);
            $data['has_api_key'] = !empty($gateway->api_key);
            $data['has_secret_key'] = !empty($gateway->secret_key);
            $data['has_store_password'] = !empty($gateway->store_password);
        }

        return $data;
    }

    /**
     * Admin: List all payment gateways + vault KPI summary.
     */
    public function adminIndex(Request $request): JsonResponse
    {
        $actor = $request->user();
        $canViewSecrets = $actor && $actor->isAdmin();

        $gateways = PaymentGateway::orderBy('display_order', 'asc')
            ->orderBy('id', 'asc')
            ->get();

        $formatted = $gateways->map(fn (PaymentGateway $g) => $this->formatGatewayForAdmin($g, $canViewSecrets))->values();

        $allApproved = Deposit::where('status', 'approved')->count();
        $allRejected = Deposit::where('status', 'rejected')->count();
        $allDecided = $allApproved + $allRejected;

        $summary = [
            'total_gateways'       => $gateways->count(),
            'active_gateways'      => $gateways->where('is_active', true)->where('status', 'active')->count(),
            'inactive_gateways'    => $gateways->filter(fn (PaymentGateway $g) => !$g->is_active || $g->status === 'inactive')->count(),
            'maintenance_gateways' => $gateways->where('status', 'maintenance')->count(),
            'success_rate'         => $allDecided > 0 ? round(($allApproved / $allDecided) * 100, 1) : 0.0,
            'total_transactions'   => Deposit::count(),
        ];

        return response()->json([
            'success'  => true,
            'gateways' => $formatted,
            'summary'  => $summary,
            'types'    => PaymentGateway::TYPES,
        ]);
    }

    /**
     * Admin: Create a new custom payment gateway (Manual, Bank, QR, API, or Other).
     */
    public function adminStore(Request $request): JsonResponse
    {
        $validated = $this->validateGatewayPayload($request, null);

        $slug = !empty($validated['slug'])
            ? Str::slug($validated['slug'], '_')
            : Str::slug($validated['name'], '_');

        // Ensure unique slug safely
        $baseSlug = $slug ?: 'gateway';
        $i = 1;
        while (PaymentGateway::withTrashed()->where('slug', $slug)->exists()) {
            $slug = "{$baseSlug}_{$i}";
            $i++;
        }

        $validated['slug'] = $slug;
        $status = $validated['status'] ?? (($validated['is_active'] ?? true) ? 'active' : 'inactive');
        $validated['status'] = $status;
        $validated['is_active'] = $status === 'active';

        $gateway = PaymentGateway::create($validated);

        AuditLogService::log(
            'admin.gateway_created',
            "Admin " . Auth::user()?->email . " created payment gateway '{$gateway->name}' ({$gateway->type})",
            ['gateway_id' => $gateway->id, 'slug' => $gateway->slug]
        );

        return response()->json([
            'success' => true,
            'message' => "Gateway '{$gateway->name}' created.",
            'gateway' => $this->formatGatewayForAdmin($gateway, (bool) Auth::user()?->isAdmin()),
        ], 201);
    }

    /**
     * Admin: Update gateway configuration and credentials.
     */
    public function adminUpdate(Request $request, PaymentGateway $gateway): JsonResponse
    {
        $validated = $this->validateGatewayPayload($request, $gateway->id);

        foreach (['api_key', 'secret_key', 'store_password'] as $secret) {
            if (!isset($validated[$secret]) || trim((string) $validated[$secret]) === '' || str_contains((string) $validated[$secret], '••••')) {
                unset($validated[$secret]);
            }
        }

        if (isset($validated['status'])) {
            $validated['is_active'] = $validated['status'] === 'active';
        } elseif (isset($validated['is_active'])) {
            $validated['status'] = $validated['is_active'] ? 'active' : 'inactive';
        }

        $gateway->update($validated);

        AuditLogService::log(
            'admin.gateway_updated',
            "Admin " . Auth::user()?->email . " updated gateway '{$gateway->name}' configuration",
            ['gateway_id' => $gateway->id, 'status' => $gateway->status]
        );

        return response()->json([
            'success' => true,
            'message' => "Payment gateway '{$gateway->name}' configuration saved.",
            'gateway' => $this->formatGatewayForAdmin($gateway->fresh(), (bool) Auth::user()?->isAdmin()),
        ]);
    }

    /**
     * Admin: Duplicate any gateway cleanly as an inactive draft copy.
     */
    public function adminDuplicate(PaymentGateway $gateway): JsonResponse
    {
        $copy = $gateway->replicate(['slug', 'api_key', 'secret_key', 'store_password', 'last_connection_status', 'last_tested_at', 'last_successful_tx_at', 'integration_logs']);
        $copy->name = $gateway->name . ' (Copy)';
        $baseSlug = Str::slug($copy->name, '_') ?: 'gateway_copy';
        $slug = $baseSlug;
        $i = 1;
        while (PaymentGateway::withTrashed()->where('slug', $slug)->exists()) {
            $slug = "{$baseSlug}_{$i}";
            $i++;
        }
        $copy->slug = $slug;
        $copy->status = 'inactive';
        $copy->is_active = false;
        $copy->display_order = ($gateway->display_order ?? 10) + 1;
        $copy->save();

        AuditLogService::log(
            'admin.gateway_duplicated',
            "Admin " . Auth::user()?->email . " duplicated gateway #{$gateway->id} -> #{$copy->id}",
            ['source_id' => $gateway->id, 'new_id' => $copy->id]
        );

        return response()->json([
            'success' => true,
            'message' => "Duplicated '{$gateway->name}' as inactive copy.",
            'gateway' => $this->formatGatewayForAdmin($copy, (bool) Auth::user()?->isAdmin()),
        ], 201);
    }

    /**
     * Admin: Toggle active / inactive / maintenance status immediately.
     */
    public function adminToggleStatus(Request $request, PaymentGateway $gateway): JsonResponse
    {
        $validated = $request->validate([
            'status'              => 'required|in:active,inactive,maintenance',
            'maintenance_message' => 'nullable|string|max:500',
        ]);

        $gateway->update([
            'status'              => $validated['status'],
            'is_active'           => $validated['status'] === 'active',
            'maintenance_message' => $validated['maintenance_message'] ?? $gateway->maintenance_message,
        ]);

        AuditLogService::log(
            'admin.gateway_status_toggled',
            "Admin " . Auth::user()?->email . " set gateway '{$gateway->name}' to {$validated['status']}",
            ['gateway_id' => $gateway->id, 'status' => $validated['status']]
        );

        return response()->json([
            'success' => true,
            'message' => "Gateway '{$gateway->name}' is now {$validated['status']}.",
            'gateway' => $this->formatGatewayForAdmin($gateway->fresh(), (bool) Auth::user()?->isAdmin()),
        ]);
    }

    /**
     * Admin: Test connection / readiness safely.
     */
    public function adminTestConnection(PaymentGateway $gateway): JsonResponse
    {
        $res = $this->gatewayService->testConnection($gateway);

        return response()->json([
            'success' => true,
            'test'    => $res,
            'gateway' => $this->formatGatewayForAdmin($gateway->fresh(), (bool) Auth::user()?->isAdmin()),
        ]);
    }

    /**
     * Admin: Safe delete/archive protecting historical deposit records.
     */
    public function adminDestroy(PaymentGateway $gateway): JsonResponse
    {
        $hasHistory = Deposit::where('gateway_id', $gateway->id)
            ->orWhereRaw('LOWER(gateway) = ?', [strtolower((string) $gateway->slug)])
            ->exists();

        if ($hasHistory) {
            $gateway->update(['status' => 'inactive', 'is_active' => false]);
            $gateway->delete(); // Soft archive preserves all foreign/historical identity
            AuditLogService::log(
                'admin.gateway_archived',
                "Admin " . Auth::user()?->email . " archived gateway '{$gateway->name}' cleanly (financial history preserved).",
                ['gateway_id' => $gateway->id]
            );
            return response()->json([
                'success'  => true,
                'archived' => true,
                'message'  => "Gateway '{$gateway->name}' has historical transactions and was safely archived.",
            ]);
        }

        $name = $gateway->name;
        $id = $gateway->id;
        $gateway->forceDelete();

        AuditLogService::log(
            'admin.gateway_deleted',
            "Admin " . Auth::user()?->email . " permanently deleted unused gateway '{$name}'.",
            ['gateway_id' => $id]
        );

        return response()->json([
            'success'  => true,
            'archived' => false,
            'message'  => "Gateway '{$name}' deleted cleanly.",
        ]);
    }

    /**
     * Admin: Upload gateway logo or QR image into public storage cleanly.
     */
    public function uploadAsset(Request $request): JsonResponse
    {
        $request->validate([
            'file' => 'required|image|mimes:jpg,jpeg,png,webp,svg|max:4096',
            'kind' => 'nullable|in:logo,qr',
        ]);

        $path = $request->file('file')->store('gateways', 'public');
        $url = '/storage/' . ltrim($path, '/');

        return response()->json([
            'success' => true,
            'url'     => $url,
            'path'    => $path,
        ]);
    }

    /**
     * Admin: Real transactions & performance analytics per gateway (or all gateways comparison).
     */
    public function adminTransactions(Request $request): JsonResponse
    {
        $gatewayId = $request->query('gateway_id');
        $search = trim((string) $request->query('search', ''));
        $status = trim((string) $request->query('status', 'all'));
        $dateFrom = $request->query('date_from');
        $dateTo = $request->query('date_to');

        $query = Deposit::with(['user:id,name,email,user_id_string', 'gatewayRecord:id,name,slug,type']);

        if ($gatewayId && $gatewayId !== 'all') {
            $gw = PaymentGateway::withTrashed()->find((int) $gatewayId);
            if ($gw) {
                $query->where(function ($q) use ($gw) {
                    $q->where('gateway_id', $gw->id)
                        ->orWhereRaw('LOWER(gateway) = ?', [strtolower((string) $gw->slug)])
                        ->orWhereRaw('LOWER(gateway) = ?', [strtolower((string) $gw->name)]);
                });
            }
        }

        if ($status !== 'all') {
            $query->where('status', $status);
        }
        if ($dateFrom) {
            $query->whereDate('created_at', '>=', $dateFrom);
        }
        if ($dateTo) {
            $query->whereDate('created_at', '<=', $dateTo);
        }
        if ($search !== '') {
            $query->where(function ($q) use ($search) {
                $q->where('transaction_ref', 'like', "%{$search}%")
                    ->orWhere('proof_note', 'like', "%{$search}%")
                    ->orWhere('gateway', 'like', "%{$search}%")
                    ->orWhereHas('user', fn ($u) => $u->where('name', 'like', "%{$search}%")->orWhere('email', 'like', "%{$search}%"));
            });
        }

        $transactions = $query->orderByDesc('created_at')->limit(150)->get();

        $comparison = PaymentGateway::withTrashed()->orderBy('display_order')->get()->map(function (PaymentGateway $gw) {
            return [
                'id'    => $gw->id,
                'name'  => $gw->name,
                'slug'  => $gw->slug,
                'type'  => $gw->type,
                'stats' => $this->computeGatewayStats($gw),
            ];
        })->values();

        return response()->json([
            'success'      => true,
            'transactions' => $transactions,
            'comparison'   => $comparison,
        ]);
    }

    protected function validateGatewayPayload(Request $request, ?int $ignoreId): array
    {
        return $request->validate([
            'name'                  => ($ignoreId ? 'sometimes' : 'required') . '|string|max:120',
            'slug'                  => ['nullable', 'string', 'max:60', Rule::unique('payment_gateways', 'slug')->ignore($ignoreId)],
            'type'                  => 'nullable|string|in:' . implode(',', array_keys(PaymentGateway::TYPES)),
            'description'           => 'nullable|string|max:500',
            'icon'                  => 'nullable|string|max:60',
            'logo_url'              => 'nullable|string|max:500',
            'qr_image_url'          => 'nullable|string|max:500',
            'currency'              => 'nullable|string|max:10',
            'instructions'          => 'nullable|string|max:3000',
            'fee_percentage'        => 'nullable|numeric|min:0|max:100',
            'fee_fixed'             => 'nullable|numeric|min:0|max:100000',
            'min_deposit'           => 'nullable|numeric|min:1|max:50000000',
            'max_deposit'           => 'nullable|numeric|min:1|max:50000000',
            'display_order'         => 'nullable|integer|min:1|max:999',
            'status'                => 'nullable|in:active,inactive,maintenance',
            'maintenance_message'   => 'nullable|string|max:500',
            'is_active'             => 'nullable|boolean',
            'sandbox_mode'          => 'nullable|boolean',
            'account_number'        => 'nullable|string|max:150',
            'bank_name'             => 'nullable|string|max:150',
            'account_name'          => 'nullable|string|max:150',
            'branch_name'           => 'nullable|string|max:150',
            'routing_number'        => 'nullable|string|max:100',
            'api_key'               => 'nullable|string|max:500',
            'secret_key'            => 'nullable|string|max:500',
            'store_id'              => 'nullable|string|max:150',
            'store_password'        => 'nullable|string|max:500',
            'supported_user_groups' => 'nullable|array',
            'language_instructions' => 'nullable|array',
            'confirmation_message'  => 'nullable|string|max:500',
            'config'                => 'nullable|array',
        ]);
    }
}
