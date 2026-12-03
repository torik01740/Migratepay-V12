<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\SystemSetting;
use App\Services\AuditLogService;
use App\Services\DealService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

class CommissionController extends Controller
{
    public function __construct(
        protected DealService $dealService
    ) {}

    /**
     * Return authoritative commission tiers, settings, computed KPI summary, and change audit history.
     */
    public function index(): JsonResponse
    {
        $config = $this->dealService->getCommissionConfiguration();
        $tiers = $config['tiers'];
        $activeTiers = array_values(array_filter($tiers, fn ($t) => ($t['status'] ?? 'active') === 'active'));
        $rates = array_map(fn ($t) => (float) ($t['rate'] ?? 0), $activeTiers);

        $summary = [
            'base_commission' => !empty($activeTiers) ? (float) ($activeTiers[0]['rate'] ?? 0) : 0.0,
            'max_commission'  => !empty($rates) ? max($rates) : 0.0,
            'min_commission'  => !empty($rates) ? min($rates) : 0.0,
            'total_tiers'     => count($tiers),
            'active_tiers'    => count($activeTiers),
            'avg_commission'  => !empty($rates) ? round(array_sum($rates) / count($rates), 2) : 0.0,
        ];

        $canManage = Auth::user()?->hasRole('admin', 'co-admin') ?? false;

        return response()->json([
            'success'        => true,
            'tiers'          => $tiers,
            'settings'       => $config['settings'],
            'summary'        => $summary,
            'recent_changes' => $this->readCommissionAuditLogs(),
            'can_manage'     => $canManage,
        ]);
    }

    /**
     * Atomically validate and persist commission structure & global settings.
     * Note: Changes apply only to new calculations; historical deals & transactions retain recorded values.
     */
    public function update(Request $request): JsonResponse
    {
        $admin = Auth::user();
        if (!$admin || !$admin->hasRole('admin', 'co-admin')) {
            return response()->json([
                'success' => false,
                'message' => 'Only Administrator or Co-Admin roles may modify platform commission pricing.',
            ], 403);
        }

        $validated = $request->validate([
            'tiers'                               => 'required|array|min:1|max:12',
            'tiers.*.id'                          => 'nullable|integer',
            'tiers.*.name'                        => 'required|string|max:60',
            'tiers.*.min_amount'                  => 'required|numeric|min:0',
            'tiers.*.max_amount'                  => 'nullable|numeric|min:0',
            'tiers.*.rate'                        => 'required|numeric|min:0|max:50',
            'tiers.*.status'                      => 'required|in:active,inactive',
            'settings'                            => 'nullable|array',
            'settings.apply_on_platform_fee'      => 'nullable|boolean',
            'settings.allow_tier_override'        => 'nullable|boolean',
        ]);

        $tiers = collect($validated['tiers'])
            ->values()
            ->map(function ($t, $idx) {
                $min = round((float) $t['min_amount'], 2);
                $max = isset($t['max_amount']) && $t['max_amount'] !== null && $t['max_amount'] !== ''
                    ? round((float) $t['max_amount'], 2)
                    : null;
                return [
                    'id'         => $t['id'] ?? ($idx + 1),
                    'name'       => trim((string) $t['name']),
                    'min_amount' => $min,
                    'max_amount' => $max,
                    'rate'       => round((float) $t['rate'], 2),
                    'status'     => $t['status'],
                ];
            })
            ->all();

        // Financial integrity validation on active tiers: no overlaps, valid min <= max, at least one active
        $activeTiers = array_values(array_filter($tiers, fn ($t) => $t['status'] === 'active'));
        if (empty($activeTiers)) {
            return response()->json([
                'success' => false,
                'message' => 'At least one commission tier must remain active.',
            ], 422);
        }

        usort($activeTiers, fn ($a, $b) => $a['min_amount'] <=> $b['min_amount']);
        $openEndedSeen = false;
        foreach ($activeTiers as $idx => $tier) {
            if ($openEndedSeen) {
                return response()->json([
                    'success' => false,
                    'message' => "Active tier '{$tier['name']}' conflicts with an earlier open-ended range.",
                ], 422);
            }
            if ($tier['max_amount'] !== null && $tier['max_amount'] < $tier['min_amount']) {
                return response()->json([
                    'success' => false,
                    'message' => "Tier '{$tier['name']}' maximum amount cannot be less than minimum amount.",
                ], 422);
            }
            if ($tier['max_amount'] === null) {
                $openEndedSeen = true;
            }
            if ($idx > 0) {
                $prev = $activeTiers[$idx - 1];
                if ($prev['max_amount'] !== null && $tier['min_amount'] <= $prev['max_amount']) {
                    return response()->json([
                        'success' => false,
                        'message' => "Transaction range of '{$tier['name']}' overlaps with '{$prev['name']}'.",
                    ], 422);
                }
            }
        }

        $previousConfig = $this->dealService->getCommissionConfiguration();
        $newSettings = [
            'apply_on_platform_fee' => (bool) ($validated['settings']['apply_on_platform_fee'] ?? $previousConfig['settings']['apply_on_platform_fee']),
            'allow_tier_override'   => (bool) ($validated['settings']['allow_tier_override'] ?? $previousConfig['settings']['allow_tier_override']),
        ];

        $changesSummary = $this->buildChangesSummary($previousConfig['tiers'], $tiers, $previousConfig['settings'], $newSettings);

        DB::transaction(function () use ($tiers, $newSettings, $admin, $changesSummary) {
            SystemSetting::set('commission.tiers', $tiers, 'commission', 'json');
            SystemSetting::set('commission.settings', $newSettings, 'commission', 'json');

            AuditLogService::log(
                'commission.updated',
                "Commission structure updated by {$admin->name}",
                'SystemSetting',
                null,
                [
                    'changes'      => $changesSummary,
                    'tiers_count'  => count($tiers),
                    'updated_by'   => $admin->name,
                ]
            );
        });

        return response()->json([
            'success'        => true,
            'message'        => 'Commission configuration validated and saved.',
            'tiers'          => $tiers,
            'settings'       => $newSettings,
            'recent_changes' => $this->readCommissionAuditLogs(),
        ]);
    }

    /**
     * Authoritative commission simulator backed directly by DealService::calculateCharge.
     */
    public function simulate(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'amount'       => 'required|numeric|min:1|max:999999999',
            'charge_payer' => 'nullable|in:shared_50,buyer_100,seller_100',
            'coupon'       => 'nullable|string|max:50',
        ]);

        $amountStr = number_format((float) $validated['amount'], 2, '.', '');
        $payer = $validated['charge_payer'] ?? 'buyer_100';

        $calc = $this->dealService->calculateCharge(
            $amountStr,
            $payer,
            $validated['coupon'] ?? null,
            null
        );

        // Identify matching active tier label
        $config = $this->dealService->getCommissionConfiguration();
        $matchedTierName = 'Standard Tier';
        $amtFloat = (float) $validated['amount'];
        foreach ($config['tiers'] as $tier) {
            if (($tier['status'] ?? 'active') !== 'active') {
                continue;
            }
            $min = (float) ($tier['min_amount'] ?? 0);
            $max = isset($tier['max_amount']) && $tier['max_amount'] !== null ? (float) $tier['max_amount'] : null;
            if ($amtFloat >= $min && ($max === null || $amtFloat <= $max)) {
                $matchedTierName = $tier['name'];
                break;
            }
        }

        return response()->json([
            'success'    => true,
            'tier_name'  => $matchedTierName,
            'simulation' => $calc,
        ]);
    }

    protected function buildChangesSummary(array $oldTiers, array $newTiers, array $oldSettings, array $newSettings): array
    {
        $changes = [];
        $oldMap = collect($oldTiers)->keyBy('name');
        foreach ($newTiers as $nt) {
            $old = $oldMap->get($nt['name']);
            if (!$old) {
                $changes[] = ['parameter' => "{$nt['name']} Added", 'previous' => '—', 'new' => "{$nt['rate']}%"];
                continue;
            }
            if ((float) $old['rate'] !== (float) $nt['rate']) {
                $changes[] = ['parameter' => "{$nt['name']} Commission", 'previous' => "{$old['rate']}%", 'new' => "{$nt['rate']}%"];
            }
            if ((float) $old['min_amount'] !== (float) $nt['min_amount'] || ($old['max_amount'] ?? null) !== ($nt['max_amount'] ?? null)) {
                $oldMax = $old['max_amount'] ? '৳' . number_format((float) $old['max_amount']) : '+';
                $newMax = $nt['max_amount'] ? '৳' . number_format((float) $nt['max_amount']) : '+';
                $changes[] = [
                    'parameter' => "{$nt['name']} Range",
                    'previous'  => '৳' . number_format((float) $old['min_amount']) . "–{$oldMax}",
                    'new'       => '৳' . number_format((float) $nt['min_amount']) . "–{$newMax}",
                ];
            }
            if (($old['status'] ?? 'active') !== $nt['status']) {
                $changes[] = ['parameter' => "{$nt['name']} Status", 'previous' => $old['status'] ?? 'active', 'new' => $nt['status']];
            }
        }
        if (($oldSettings['apply_on_platform_fee'] ?? true) !== $newSettings['apply_on_platform_fee']) {
            $changes[] = [
                'parameter' => 'Apply Commission on Platform Fee',
                'previous'  => ($oldSettings['apply_on_platform_fee'] ?? true) ? 'Enabled' : 'Disabled',
                'new'       => $newSettings['apply_on_platform_fee'] ? 'Enabled' : 'Disabled',
            ];
        }
        if (($oldSettings['allow_tier_override'] ?? false) !== $newSettings['allow_tier_override']) {
            $changes[] = [
                'parameter' => 'Allow Tier Override',
                'previous'  => ($oldSettings['allow_tier_override'] ?? false) ? 'Enabled' : 'Disabled',
                'new'       => $newSettings['allow_tier_override'] ? 'Enabled' : 'Disabled',
            ];
        }
        if (empty($changes)) {
            $changes[] = ['parameter' => 'Configuration Reviewed', 'previous' => 'Unchanged', 'new' => 'Re-verified'];
        }
        return $changes;
    }

    protected function readCommissionAuditLogs(): array
    {
        $logPath = storage_path('logs/audit.log');
        if (!is_file($logPath)) {
            return [];
        }

        $lines = @file($logPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [];
        $entries = [];
        foreach (array_reverse($lines) as $line) {
            $decoded = json_decode($line, true);
            if (!is_array($decoded) || !str_starts_with((string) ($decoded['action'] ?? ''), 'commission.')) {
                continue;
            }
            $changes = $decoded['details']['changes'] ?? [];
            $first = is_array($changes) && !empty($changes) ? $changes[0] : ['parameter' => 'Commission Configuration', 'previous' => '—', 'new' => 'Updated'];
            $entries[] = [
                'timestamp'  => $decoded['timestamp'] ?? null,
                'admin'      => $decoded['staff_name'] ?? 'Administrator',
                'parameter'  => $first['parameter'] ?? 'Commission Configuration',
                'previous'   => $first['previous'] ?? '—',
                'new'        => $first['new'] ?? 'Updated',
                'changes'    => $changes,
            ];
            if (count($entries) >= 12) {
                break;
            }
        }
        return $entries;
    }
}
