<?php

namespace App\Services;

use App\Models\Deal;
use App\Models\Deposit;
use App\Models\Transaction;
use App\Models\User;
use App\Models\WithdrawalRequest;
use Carbon\Carbon;
use Illuminate\Support\Collection;

class LedgerService
{
    /**
     * Resolve effective date window from preset or explicit dates.
     *
     * @return array{from: ?Carbon, to: ?Carbon, label: string, date_from: string, date_to: string}
     */
    public function resolveDateRange(array $filters): array
    {
        $preset = (string) ($filters['date_preset'] ?? 'all');
        $rawFrom = !empty($filters['date_from']) ? (string) $filters['date_from'] : null;
        $rawTo = !empty($filters['date_to']) ? (string) $filters['date_to'] : null;

        $from = null;
        $to = null;

        if ($preset === '7d') {
            $from = now()->subDays(7)->startOfDay();
            $to = now()->endOfDay();
        } elseif ($preset === '30d') {
            $from = now()->subDays(30)->startOfDay();
            $to = now()->endOfDay();
        } elseif ($preset === '90d') {
            $from = now()->subDays(90)->startOfDay();
            $to = now()->endOfDay();
        } elseif ($preset === 'this_month') {
            $from = now()->startOfMonth();
            $to = now()->endOfDay();
        } else {
            if ($rawFrom) {
                $from = Carbon::parse($rawFrom)->startOfDay();
            }
            if ($rawTo) {
                $to = Carbon::parse($rawTo)->endOfDay();
            }
        }

        if ($from && $to && $from->gt($to)) {
            [$from, $to] = [$to->copy()->startOfDay(), $from->copy()->endOfDay()];
        }

        $label = 'All Time';
        if ($from && $to) {
            $label = $from->format('d M Y') . ' – ' . $to->format('d M Y');
        } elseif ($from) {
            $label = 'From ' . $from->format('d M Y');
        } elseif ($to) {
            $label = 'Until ' . $to->format('d M Y');
        }

        return [
            'from'      => $from,
            'to'        => $to,
            'label'     => $label,
            'date_from' => $from ? $from->toDateString() : '',
            'date_to'   => $to ? $to->toDateString() : '',
        ];
    }

    /**
     * Build normalized authoritative ledger records for a given authenticated user without N+1 queries.
     *
     * @return array{
     *     all_posted: Collection,
     *     all_records: Collection,
     *     overview: array,
     *     counts: array
     * }
     */
    public function collectUserLedger(User $user): array
    {
        $rawTxns = Transaction::where('user_id', $user->id)
            ->orderBy('created_at', 'asc')
            ->orderBy('id', 'asc')
            ->get();

        // Batch-load morph targets cleanly to prevent N+1 queries
        $depositIds = $rawTxns->where('reference_type', Deposit::class)->pluck('reference_id')->filter()->unique()->values();
        $withdrawalIds = $rawTxns->where('reference_type', WithdrawalRequest::class)->pluck('reference_id')->filter()->unique()->values();
        $dealIds = $rawTxns->where('reference_type', Deal::class)->pluck('reference_id')->filter()->unique()->values();

        $depositsMap = $depositIds->isNotEmpty()
            ? Deposit::whereIn('id', $depositIds)->where('user_id', $user->id)->get()->keyBy('id')
            : collect();

        $withdrawalsMap = $withdrawalIds->isNotEmpty()
            ? WithdrawalRequest::with('withdrawalMethod')
                ->whereIn('id', $withdrawalIds)
                ->where('user_id', $user->id)
                ->get()
                ->keyBy('id')
            : collect();

        $dealsMap = $dealIds->isNotEmpty()
            ? Deal::whereIn('id', $dealIds)
                ->where(function ($q) use ($user) {
                    $q->where('initiator_id', $user->id)
                      ->orWhere('counterparty_id', $user->id);
                })
                ->get()
                ->keyBy('id')
            : collect();

        $postedEntries = $rawTxns->map(function (Transaction $tx) use ($depositsMap, $withdrawalsMap, $dealsMap) {
            return $this->normalizeTransaction($tx, $depositsMap, $withdrawalsMap, $dealsMap);
        });

        // Also include non-posted deposits (pending / rejected) strictly as non-balance-affecting informational rows
        $pendingOrRejectedDeposits = Deposit::where('user_id', $user->id)
            ->whereIn('status', ['pending', 'rejected'])
            ->orderBy('created_at', 'asc')
            ->orderBy('id', 'asc')
            ->get()
            ->map(function (Deposit $dep) {
                $statusLabel = $dep->status === 'rejected' ? 'Failed' : 'Pending';
                $ref = $this->extractPaymentRef($dep->proof_note) ?: 'DEP-' . str_pad((string) $dep->id, 5, '0', STR_PAD_LEFT);
                $gatewayName = $dep->gateway ?: 'Manual Deposit';

                return [
                    'id'              => 'DEP-REQ-' . $dep->id,
                    'source_id'       => $dep->id,
                    'is_posted'       => false,
                    'date'            => $dep->created_at?->toIso8601String(),
                    'timestamp_unix'  => $dep->created_at?->timestamp ?? 0,
                    'sort_order'      => (int) ($dep->created_at?->timestamp ?? 0) * 100000 + $dep->id,
                    'description'     => ($dep->status === 'rejected' ? 'Deposit Rejected via ' : 'Deposit Pending Verification via ') . $gatewayName,
                    'subtext'         => $dep->admin_note ? trim((string) $dep->admin_note) : ($dep->status === 'rejected' ? 'Did not affect wallet balance' : 'Awaiting admin verification'),
                    'reference'       => $ref,
                    'raw_type'        => 'deposit_request',
                    'category'        => 'deposits',
                    'direction'       => 'credit',
                    'amount'          => (float) $dep->amount,
                    'debit'           => null,
                    'credit'          => null,
                    'pending_amount'  => (float) $dep->amount,
                    'fee'             => 0.0,
                    'balance_before'  => null,
                    'balance'         => null,
                    'status'          => $statusLabel,
                ];
            });

        $allRecords = $postedEntries
            ->concat($pendingOrRejectedDeposits)
            ->sortBy('sort_order')
            ->values();

        // Compute authoritative lifetime overview metrics strictly from posted Transaction rows & user wallet
        $totalDeposits = '0.00';
        $totalAllCredits = '0.00';
        $totalWithdrawals = '0.00';
        $totalAllDebits = '0.00';
        $totalFees = '0.00';

        foreach ($postedEntries as $row) {
            if ($row['direction'] === 'credit') {
                $amtStr = DecimalSafeMath::canonicalize((string) $row['credit'], 2);
                $totalAllCredits = DecimalSafeMath::add($totalAllCredits, $amtStr, 2);
                if ($row['raw_type'] === 'deposit') {
                    $totalDeposits = DecimalSafeMath::add($totalDeposits, $amtStr, 2);
                }
            } else {
                $amtStr = DecimalSafeMath::canonicalize((string) $row['debit'], 2);
                $totalAllDebits = DecimalSafeMath::add($totalAllDebits, $amtStr, 2);
                if ($row['raw_type'] === 'withdrawal') {
                    $totalWithdrawals = DecimalSafeMath::add($totalWithdrawals, $amtStr, 2);
                }
            }
            if ($row['fee'] > 0) {
                $totalFees = DecimalSafeMath::add($totalFees, DecimalSafeMath::canonicalize((string) $row['fee'], 2), 2);
            }
        }

        $totalVolume = DecimalSafeMath::add($totalAllCredits, $totalAllDebits, 2);
        $availableBalance = DecimalSafeMath::canonicalize((string) ($user->wallet_balance ?? '0.00'), 2);

        $counts = [
            'all'         => $allRecords->count(),
            'deposits'    => $allRecords->where('category', 'deposits')->count(),
            'withdrawals' => $allRecords->where('category', 'withdrawals')->count(),
            'escrow'      => $allRecords->where('category', 'escrow')->count(),
            'fees'        => $allRecords->filter(fn ($r) => ($r['fee'] ?? 0) > 0)->count(),
        ];

        return [
            'all_posted'  => $postedEntries,
            'all_records' => $allRecords,
            'overview'    => [
                'available_balance'  => (float) $availableBalance,
                'total_deposits'     => (float) $totalDeposits,
                'total_credits'      => (float) $totalAllCredits,
                'total_withdrawals'  => (float) $totalWithdrawals,
                'total_debits'       => (float) $totalAllDebits,
                'total_volume'       => (float) $totalVolume,
                'total_fees'         => (float) $totalFees,
                'total_transactions' => $allRecords->count(),
                'posted_count'       => $postedEntries->count(),
            ],
            'counts'      => $counts,
        ];
    }

    /**
     * Filter normalized records and calculate reconcilable statement balances.
     */
    public function queryFilteredLedger(User $user, array $filters, bool $postedOnly = false): array
    {
        $collected = $this->collectUserLedger($user);
        $dateWindow = $this->resolveDateRange($filters);

        $category = strtolower(trim((string) ($filters['category'] ?? 'all')));
        $statusFilter = strtolower(trim((string) ($filters['status'] ?? 'all')));
        $search = strtolower(trim((string) ($filters['search'] ?? '')));
        $minAmount = isset($filters['min_amount']) && $filters['min_amount'] !== '' ? (float) $filters['min_amount'] : null;
        $maxAmount = isset($filters['max_amount']) && $filters['max_amount'] !== '' ? (float) $filters['max_amount'] : null;

        $sourceCollection = $postedOnly ? $collected['all_posted'] : $collected['all_records'];

        $filteredAsc = $sourceCollection->filter(function (array $row) use (
            $category,
            $statusFilter,
            $search,
            $minAmount,
            $maxAmount,
            $dateWindow
        ) {
            if ($dateWindow['from'] && $row['timestamp_unix'] < $dateWindow['from']->timestamp) {
                return false;
            }
            if ($dateWindow['to'] && $row['timestamp_unix'] > $dateWindow['to']->timestamp) {
                return false;
            }

            if ($category !== 'all' && $category !== '') {
                if ($category === 'credit' || $category === 'credits') {
                    if (!$row['is_posted'] || $row['direction'] !== 'credit') {
                        return false;
                    }
                } elseif ($category === 'debit' || $category === 'debits') {
                    if (!$row['is_posted'] || $row['direction'] !== 'debit') {
                        return false;
                    }
                } elseif ($category === 'fees') {
                    if (($row['fee'] ?? 0) <= 0) {
                        return false;
                    }
                } elseif ($row['category'] !== $category) {
                    return false;
                }
            }

            if ($statusFilter !== 'all' && $statusFilter !== '') {
                if (strtolower((string) $row['status']) !== $statusFilter) {
                    return false;
                }
            }

            if ($minAmount !== null && $row['amount'] < $minAmount) {
                return false;
            }
            if ($maxAmount !== null && $row['amount'] > $maxAmount) {
                return false;
            }

            if ($search !== '') {
                $haystack = strtolower(implode(' ', [
                    $row['reference'] ?? '',
                    $row['description'] ?? '',
                    $row['subtext'] ?? '',
                    $row['status'] ?? '',
                    $row['raw_type'] ?? '',
                ]));
                if (!str_contains($haystack, $search)) {
                    return false;
                }
            }

            return true;
        })->values();

        // Statement period reconciliation strictly against authoritative posted movements
        $postedMatches = $filteredAsc->where('is_posted', true)->values();

        $statementCredits = '0.00';
        $statementDebits = '0.00';
        foreach ($postedMatches as $p) {
            if ($p['direction'] === 'credit') {
                $statementCredits = DecimalSafeMath::add($statementCredits, DecimalSafeMath::canonicalize((string) $p['credit'], 2), 2);
            } else {
                $statementDebits = DecimalSafeMath::add($statementDebits, DecimalSafeMath::canonicalize((string) $p['debit'], 2), 2);
            }
        }

        // Determine authoritative Opening Balance before window/selection
        $openingBalance = $this->resolveOpeningBalance($user, $collected['all_posted'], $postedMatches, $dateWindow);
        $netChange = DecimalSafeMath::sub($statementCredits, $statementDebits, 2);

        $isFilteredSubset = ($category !== 'all' && $category !== '') || ($statusFilter !== 'all' && $statusFilter !== '') || $search !== '' || $minAmount !== null || $maxAmount !== null;

        if ($postedMatches->isEmpty()) {
            $closingBalance = $openingBalance;
        } elseif (!$isFilteredSubset) {
            // Exact contiguous period: Opening + Credits - Debits === Last Transaction's balance_after
            $closingBalance = DecimalSafeMath::add($openingBalance, $netChange, 2);
        } else {
            // Filtered category/search subset: Opening Balance + Matched Credits - Matched Debits reconciles table rows cleanly
            $closingBalance = DecimalSafeMath::add($openingBalance, $netChange, 2);
        }

        $actualWalletBalance = DecimalSafeMath::canonicalize((string) ($user->wallet_balance ?? '0.00'), 2);

        return [
            'overview'          => $collected['overview'],
            'counts'            => $collected['counts'],
            'date_window'       => $dateWindow,
            'rows_asc'          => $filteredAsc,
            'rows_desc'         => $filteredAsc->reverse()->values(),
            'is_filtered_subset'=> $isFilteredSubset,
            'statement_summary' => [
                'opening_balance' => (float) $openingBalance,
                'total_credits'   => (float) $statementCredits,
                'total_debits'    => (float) $statementDebits,
                'closing_balance' => (float) $closingBalance,
                'wallet_balance'  => (float) $actualWalletBalance,
                'matched_count'   => $filteredAsc->count(),
                'posted_count'    => $postedMatches->count(),
            ],
        ];
    }

    protected function resolveOpeningBalance(
        User $user,
        Collection $allPosted,
        Collection $postedMatches,
        array $dateWindow
    ): string {
        if ($allPosted->isEmpty()) {
            return DecimalSafeMath::canonicalize((string) ($user->wallet_balance ?? '0.00'), 2);
        }

        if ($dateWindow['from']) {
            $prior = $allPosted->filter(fn ($r) => $r['timestamp_unix'] < $dateWindow['from']->timestamp)->last();
            if ($prior) {
                return DecimalSafeMath::canonicalize((string) $prior['balance'], 2);
            }
            $firstInRange = $allPosted->filter(fn ($r) => $r['timestamp_unix'] >= $dateWindow['from']->timestamp)->first();
            if ($firstInRange) {
                return DecimalSafeMath::canonicalize((string) $firstInRange['balance_before'], 2);
            }
        }

        if ($postedMatches->isNotEmpty()) {
            return DecimalSafeMath::canonicalize((string) $postedMatches->first()['balance_before'], 2);
        }

        return DecimalSafeMath::canonicalize((string) $allPosted->first()['balance_before'], 2);
    }

    protected function normalizeTransaction(
        Transaction $tx,
        Collection $depositsMap,
        Collection $withdrawalsMap,
        Collection $dealsMap
    ): array {
        $type = strtolower((string) $tx->type);
        $before = (float) $tx->balance_before;
        $after = (float) $tx->balance_after;
        $amount = (float) $tx->amount;

        $isCredit = in_array($type, ['deposit', 'escrow_release', 'escrow_refund', 'withdrawal_rejected'], true)
            || ($after > $before);

        $category = match ($type) {
            'deposit'                         => 'deposits',
            'withdrawal', 'withdrawal_rejected' => 'withdrawals',
            'escrow_lock', 'escrow_release', 'escrow_refund' => 'escrow',
            default                           => $isCredit ? 'deposits' : 'withdrawals',
        };

        $cleanDesc = trim((string) preg_replace('/\s*\[IDEMPOTENCY:[^\]]+\]/', '', (string) $tx->description));
        $subtext = '';
        $reference = 'TXN-' . str_pad((string) $tx->id, 6, '0', STR_PAD_LEFT);
        $status = 'Completed';
        $fee = 0.0;

        if ($tx->reference_type === Deposit::class && $depositsMap->has($tx->reference_id)) {
            /** @var Deposit $dep */
            $dep = $depositsMap->get($tx->reference_id);
            $gateway = $dep->gateway ?: 'Payment Gateway';
            $reference = $this->extractPaymentRef($tx->description)
                ?: $this->extractPaymentRef($dep->proof_note)
                ?: 'DEP-' . str_pad((string) $dep->id, 5, '0', STR_PAD_LEFT);
            if ($cleanDesc === '') {
                $cleanDesc = "Deposit via {$gateway}";
            }
            $subtext = $gateway;
            $status = $dep->status === 'rejected' ? 'Failed' : ($dep->status === 'pending' ? 'Pending' : 'Completed');
        } elseif ($tx->reference_type === WithdrawalRequest::class && $withdrawalsMap->has($tx->reference_id)) {
            /** @var WithdrawalRequest $w */
            $w = $withdrawalsMap->get($tx->reference_id);
            $reference = $w->reference_id ?: 'WDR-' . str_pad((string) $w->id, 5, '0', STR_PAD_LEFT);
            $methodLabel = $w->withdrawalMethod?->provider_label
                ?: ($w->type === 'mobile' ? 'Mobile Wallet' : 'Bank Account');
            $masked = $w->withdrawalMethod?->masked_account ? ' (' . $w->withdrawalMethod->masked_account . ')' : '';

            if ($type === 'withdrawal_rejected') {
                $cleanDesc = "Withdrawal Reversed — Refunded ({$methodLabel})";
                $status = 'Reversed';
            } else {
                $cleanDesc = "Withdrawal via {$methodLabel}{$masked}";
                $fee = (float) ($w->fee ?? 0);
                $subtext = $fee > 0
                    ? 'Net payout: ' . number_format((float) $w->net_amount, 2) . ' (Fee: ' . number_format($fee, 2) . ')'
                    : '0% settlement fee';
                $status = match (strtolower((string) $w->status)) {
                    'pending'              => 'Pending',
                    'processing'           => 'Processing',
                    'rejected'             => 'Reversed',
                    'approved', 'completed'=> 'Completed',
                    default                => 'Completed',
                };
            }
        } elseif ($tx->reference_type === Deal::class && $dealsMap->has($tx->reference_id)) {
            /** @var Deal $deal */
            $deal = $dealsMap->get($tx->reference_id);
            $reference = $deal->deal_id ?: 'ESC-' . str_pad((string) $deal->id, 5, '0', STR_PAD_LEFT);
            $cleanDesc = match ($type) {
                'escrow_lock'    => 'Escrow Locked: ' . $deal->title,
                'escrow_release' => 'Escrow Released: ' . $deal->title,
                'escrow_refund'  => 'Escrow Refunded: ' . $deal->title,
                default          => $cleanDesc ?: $deal->title,
            };
            if ($type === 'escrow_lock' && (float) ($deal->charge_total ?? 0) > 0) {
                $fee = (float) $deal->charge_total;
                $subtext = 'Includes escrow protection fee: ' . number_format($fee, 2);
            } else {
                $subtext = 'Deal #' . $reference;
            }
            $status = $type === 'escrow_refund' ? 'Reversed' : 'Completed';
        } elseif ($payRef = $this->extractPaymentRef($tx->description)) {
            $reference = $payRef;
        }

        // Remove raw internal [PAYMENT_REF:...] tag from description after extracting reference
        $cleanDesc = trim((string) preg_replace('/\s*\[PAYMENT_REF:[^\]]+\]/', '', $cleanDesc));

        return [
            'id'             => 'TRX-' . $tx->id,
            'source_id'      => $tx->id,
            'is_posted'      => true,
            'date'           => $tx->created_at?->toIso8601String(),
            'timestamp_unix' => $tx->created_at?->timestamp ?? 0,
            'sort_order'     => (int) ($tx->created_at?->timestamp ?? 0) * 100000 + $tx->id,
            'description'    => $cleanDesc ?: ucfirst(str_replace('_', ' ', $type)),
            'subtext'        => $subtext,
            'reference'      => $reference,
            'raw_type'       => $type,
            'category'       => $category,
            'direction'      => $isCredit ? 'credit' : 'debit',
            'amount'         => $amount,
            'debit'          => $isCredit ? null : $amount,
            'credit'         => $isCredit ? $amount : null,
            'pending_amount' => null,
            'fee'            => $fee,
            'balance_before' => $before,
            'balance'        => $after,
            'status'         => $status,
        ];
    }

    protected function extractPaymentRef(?string $text): ?string
    {
        if (!$text) {
            return null;
        }
        if (preg_match('/\[PAYMENT_REF:([A-Za-z0-9._-]+)\]/', $text, $m)) {
            return $m[1];
        }
        if (preg_match('/\b(?:TrxID|TRX|REF)[:\s#]+([A-Za-z0-9_-]{4,32})/i', $text, $m)) {
            return strtoupper($m[1]);
        }
        return null;
    }
}
