<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Deal;
use App\Models\Deposit;
use App\Models\PlatformExpense;
use App\Models\Transaction;
use App\Models\WithdrawalRequest;
use App\Services\AdminFinanceExcelExporter;
use App\Services\AdminFinancialService;
use App\Services\AuditLogService;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\Response as SymfonyResponse;

class AdminFinancialController extends Controller
{
    public function __construct(
        protected AdminFinancialService $financialService,
        protected AdminFinanceExcelExporter $excelExporter
    ) {}

    public function overview(Request $request): JsonResponse
    {
        $data = $this->financialService->getOverview([
            'period'      => $request->query('period', '30d'),
            'date_from'   => $request->query('date_from'),
            'date_to'     => $request->query('date_to'),
            'granularity' => $request->query('granularity', 'monthly'),
        ]);

        return response()->json(['success' => true] + $data);
    }

    public function transactions(Request $request): JsonResponse
    {
        $res = $this->financialService->queryTransactions([
            'search'     => $request->query('search'),
            'user_id'    => $request->query('user_id'),
            'deal_id'    => $request->query('deal_id'),
            'type'       => $request->query('type'),
            'gateway'    => $request->query('gateway'),
            'date_from'  => $request->query('date_from'),
            'date_to'    => $request->query('date_to'),
            'min_amount' => $request->query('min_amount'),
            'max_amount' => $request->query('max_amount'),
            'per_page'   => $request->query('per_page', 15),
            'page'       => $request->query('page', 1),
        ]);

        return response()->json(['success' => true] + $res);
    }

    public function transactionDetail(int $id): JsonResponse
    {
        $tx = Transaction::with('user:id,name,username,email,user_id_string')->findOrFail($id);

        $related = Transaction::where('reference_type', $tx->reference_type)
            ->where('reference_id', $tx->reference_id)
            ->whereNotNull('reference_type')
            ->where('reference_id', '>', 0)
            ->with('user:id,name,user_id_string')
            ->orderBy('id')
            ->get();

        $entity = null;
        if ($tx->reference_type === Deal::class && $tx->reference_id) {
            $entity = Deal::with(['initiator:id,name,email', 'counterparty:id,name,email'])->find($tx->reference_id);
        } elseif ($tx->reference_type === Deposit::class && $tx->reference_id) {
            $entity = Deposit::with('reviewer:id,name')->find($tx->reference_id);
        } elseif ($tx->reference_type === WithdrawalRequest::class && $tx->reference_id) {
            $entity = WithdrawalRequest::with(['withdrawalMethod', 'reviewer:id,name'])->find($tx->reference_id);
        }

        return response()->json([
            'success'      => true,
            'transaction'  => $tx,
            'is_credit'    => $this->financialService->isCreditType((string) $tx->type),
            'related_txns' => $related,
            'entity'       => $entity,
        ]);
    }

    public function reconciliation(Request $request): JsonResponse
    {
        $data = $this->financialService->runReconciliation(
            $request->query('date_from'),
            $request->query('date_to')
        );

        return response()->json(['success' => true, 'reconciliation' => $data]);
    }

    public function expensesIndex(Request $request): JsonResponse
    {
        $query = PlatformExpense::with(['creator:id,name', 'updater:id,name', 'reverser:id,name']);

        if ($cat = trim((string) $request->query('category', ''))) {
            if ($cat !== 'all') {
                $query->where('category', $cat);
            }
        }
        if ($status = trim((string) $request->query('status', ''))) {
            if ($status !== 'all') {
                $query->where('status', $status);
            }
        }
        if ($from = $request->query('date_from')) {
            $query->whereDate('expense_date', '>=', $from);
        }
        if ($to = $request->query('date_to')) {
            $query->whereDate('expense_date', '<=', $to);
        }
        if ($q = trim((string) $request->query('search', ''))) {
            $query->where(fn ($sub) => $sub->where('title', 'like', "%{$q}%")->orWhere('expense_ref', 'like', "%{$q}%")->orWhere('description', 'like', "%{$q}%"));
        }

        $expenses = $query->orderByDesc('expense_date')->orderByDesc('id')->get();

        return response()->json([
            'success'    => true,
            'expenses'   => $expenses,
            'categories' => PlatformExpense::CATEGORIES,
            'totals'     => [
                'posted_total'   => round((float) $expenses->where('status', 'posted')->sum('amount'), 2),
                'reversed_total' => round((float) $expenses->where('status', 'reversed')->sum('amount'), 2),
            ],
        ]);
    }

    public function expenseStore(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'title'          => 'required|string|max:200',
            'category'       => 'required|string|in:' . implode(',', array_keys(PlatformExpense::CATEGORIES)),
            'amount'         => 'required|numeric|min:0.01|max:50000000',
            'expense_date'   => 'required|date',
            'description'    => 'nullable|string|max:2000',
            'internal_notes' => 'nullable|string|max:2000',
            'receipt'        => 'nullable|file|mimes:jpg,jpeg,png,pdf,webp|max:5120',
        ]);

        $receiptPath = null;
        if ($request->hasFile('receipt')) {
            $receiptPath = $request->file('receipt')->store('expenses', 'private');
        }

        $expense = PlatformExpense::create([
            'expense_ref'    => 'EXP-' . strtoupper(substr(bin2hex(random_bytes(4)), 0, 8)),
            'title'          => trim($validated['title']),
            'category'       => $validated['category'],
            'amount'         => $validated['amount'],
            'expense_date'   => $validated['expense_date'],
            'description'    => $validated['description'] ?? null,
            'internal_notes' => $validated['internal_notes'] ?? null,
            'receipt_path'   => $receiptPath,
            'status'         => 'posted',
            'created_by'     => Auth::id(),
            'updated_by'     => Auth::id(),
        ]);

        AuditLogService::log(
            'admin.expense_created',
            "Admin " . Auth::user()?->email . " recorded expense {$expense->expense_ref} (BDT {$expense->amount})",
            ['expense_id' => $expense->id, 'category' => $expense->category]
        );

        return response()->json([
            'success' => true,
            'message' => 'Expense recorded.',
            'expense' => $expense->load(['creator:id,name']),
        ], 201);
    }

    public function expenseUpdate(Request $request, PlatformExpense $expense): JsonResponse
    {
        if ($expense->status === 'reversed') {
            return response()->json(['success' => false, 'message' => 'Reversed expense records are immutable.'], 422);
        }

        $validated = $request->validate([
            'title'          => 'required|string|max:200',
            'category'       => 'required|string|in:' . implode(',', array_keys(PlatformExpense::CATEGORIES)),
            'amount'         => 'required|numeric|min:0.01|max:50000000',
            'expense_date'   => 'required|date',
            'description'    => 'nullable|string|max:2000',
            'internal_notes' => 'nullable|string|max:2000',
            'receipt'        => 'nullable|file|mimes:jpg,jpeg,png,pdf,webp|max:5120',
        ]);

        if ($request->hasFile('receipt')) {
            $validated['receipt_path'] = $request->file('receipt')->store('expenses', 'private');
        }
        unset($validated['receipt']);
        $validated['updated_by'] = Auth::id();

        $expense->update($validated);

        AuditLogService::log(
            'admin.expense_updated',
            "Admin " . Auth::user()?->email . " updated expense {$expense->expense_ref}",
            ['expense_id' => $expense->id]
        );

        return response()->json([
            'success' => true,
            'message' => 'Expense updated.',
            'expense' => $expense->fresh()->load(['creator:id,name', 'updater:id,name']),
        ]);
    }

    public function expenseReverse(Request $request, PlatformExpense $expense): JsonResponse
    {
        if ($expense->status === 'reversed') {
            return response()->json(['success' => false, 'message' => 'Expense is already reversed.'], 422);
        }

        $validated = $request->validate([
            'reason' => 'required|string|min:3|max:500',
        ]);

        $expense->update([
            'status'          => 'reversed',
            'reversed_by'     => Auth::id(),
            'reversed_at'     => now(),
            'reversal_reason' => trim($validated['reason']),
        ]);

        AuditLogService::log(
            'admin.expense_reversed',
            "Admin " . Auth::user()?->email . " reversed expense {$expense->expense_ref}. Reason: {$validated['reason']}",
            ['expense_id' => $expense->id]
        );

        return response()->json([
            'success' => true,
            'message' => 'Expense marked as reversed cleanly.',
            'expense' => $expense->fresh()->load(['creator:id,name', 'reverser:id,name']),
        ]);
    }

    public function expenseReceipt(PlatformExpense $expense): SymfonyResponse
    {
        if (empty($expense->receipt_path) || !Storage::disk('private')->exists($expense->receipt_path)) {
            return response()->json(['success' => false, 'message' => 'Expense receipt not found.'], 404);
        }
        return Storage::disk('private')->response($expense->receipt_path, basename($expense->receipt_path), [
            'Cache-Control' => 'private, no-cache, no-store, must-revalidate',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /**
     * Download A4 Portrait Official Financial Statement PDF.
     */
    public function exportPdf(Request $request): Response
    {
        $period = (string) $request->query('period', '30d');
        $from = $request->query('date_from');
        $to = $request->query('date_to');

        $overview = $this->financialService->getOverview([
            'period'    => $period,
            'date_from' => $from,
            'date_to'   => $to,
        ]);
        $reconciliation = $this->financialService->runReconciliation(
            $overview['window']['date_from'] ?: null,
            $overview['window']['date_to'] ?: null
        );
        $txList = $this->financialService->queryTransactions([
            'date_from' => $overview['window']['date_from'] ?: null,
            'date_to'   => $overview['window']['date_to'] ?: null,
            'per_page'  => 100,
        ]);

        $expensesQuery = PlatformExpense::query()->orderByDesc('expense_date');
        if ($overview['window']['date_from']) {
            $expensesQuery->whereDate('expense_date', '>=', $overview['window']['date_from']);
        }
        if ($overview['window']['date_to']) {
            $expensesQuery->whereDate('expense_date', '<=', $overview['window']['date_to']);
        }

        $reportRef = 'MP-FIN-' . now()->format('Ymd-His');

        AuditLogService::log(
            'admin.financial_pdf_exported',
            "Admin " . Auth::user()?->email . " exported PDF Financial Statement ({$overview['window']['label']})",
            ['period' => $period, 'ref' => $reportRef]
        );

        $pdf = Pdf::loadView('pdf.admin-financial-report', [
            'reportRef'      => $reportRef,
            'overview'       => $overview,
            'reconciliation' => $reconciliation,
            'expenses'       => $expensesQuery->get(),
            'transactions'   => $txList['rows'],
        ])->setPaper('a4', 'portrait');

        return $pdf->download("migratepay-financial-report-{$period}.pdf");
    }

    /**
     * Download multi-sheet Excel (.xlsx) Workbook across all 10 mandatory worksheets.
     */
    public function exportExcel(Request $request): Response
    {
        $period = (string) $request->query('period', '30d');
        $from = $request->query('date_from');
        $to = $request->query('date_to');

        $overview = $this->financialService->getOverview([
            'period'    => $period,
            'date_from' => $from,
            'date_to'   => $to,
        ]);
        $dFrom = $overview['window']['date_from'] ?: null;
        $dTo = $overview['window']['date_to'] ?: null;

        $reconciliation = $this->financialService->runReconciliation($dFrom, $dTo);
        $txList = $this->financialService->queryTransactions([
            'date_from' => $dFrom,
            'date_to'   => $dTo,
            'per_page'  => 100,
        ]);

        $applyDate = function ($q, string $col = 'created_at') use ($dFrom, $dTo) {
            if ($dFrom) {
                $q->whereDate($col, '>=', $dFrom);
            }
            if ($dTo) {
                $q->whereDate($col, '<=', $dTo);
            }
            return $q;
        };

        $deals = $applyDate(Deal::with(['initiator:id,name,email', 'counterparty:id,name,email']))->orderByDesc('created_at')->limit(500)->get();
        $deposits = $applyDate(Deposit::with('user:id,name,email'))->orderByDesc('created_at')->limit(500)->get();
        $withdrawals = $applyDate(WithdrawalRequest::with('user:id,name,email'))->orderByDesc('created_at')->limit(500)->get();
        $expenses = $applyDate(PlatformExpense::with('creator:id,name'), 'expense_date')->orderByDesc('expense_date')->limit(500)->get();

        $sheets = [
            'Executive Summary' => array_merge(
                [
                    ['MigratePay Financial Control Center — Executive Summary'],
                    ['Reporting Period: ' . $overview['window']['label'], 'Generated: ' . now()->toDateTimeString()],
                    ['Metric', 'Value (BDT)', 'Category'],
                ],
                [
                    ['Available User Wallet Balances', (float) $overview['kpis']['total_wallet_balance'], 'User Liability'],
                    ['Escrow Locked Funds', (float) $overview['kpis']['escrow_locked'], 'Escrow Liability'],
                    ['Reserved / Pending Withdrawals', (float) $overview['wallet_summary']['reserved_balance'], 'Payout Liability'],
                    ['Pending Deposit Requests', (float) $overview['wallet_summary']['pending_deposits'], 'Unsettled Queue'],
                    ['Gross Platform Revenue', (float) $overview['kpis']['platform_revenue'], 'Platform Revenue'],
                    ['Operating Expenses (Posted)', (float) $overview['kpis']['total_expenses'], 'Platform Expense'],
                    ['Net Platform Profit / Loss', (float) $overview['kpis']['net_profit'], 'Platform Equity'],
                    ['Approved Deposits Total', (float) $overview['kpis']['total_deposits'], 'Cash Inflow'],
                    ['Paid Withdrawals Total', (float) $overview['kpis']['total_withdrawals'], 'Cash Outflow'],
                ]
            ),
            'Profit and Loss' => array_merge(
                [
                    ['Profit & Loss Statement'],
                    ['Period: ' . $overview['window']['label']],
                    ['Line Item', 'Classification', 'Amount (BDT)'],
                    ['Deal Commission Revenue', 'Revenue', (float) $overview['profit_loss']['revenue_breakdown']['deal_commissions']],
                    ['Deposit Fees', 'Revenue', (float) $overview['profit_loss']['revenue_breakdown']['deposit_fees']],
                    ['Withdrawal Charges', 'Revenue', (float) $overview['profit_loss']['revenue_breakdown']['withdrawal_fees']],
                    ['Gross Revenue', 'Subtotal', (float) $overview['profit_loss']['revenue_breakdown']['gross_revenue']],
                ],
                array_map(fn ($e) => [$e['label'], 'Expense', -(float) $e['amount']], $overview['profit_loss']['expenses_by_category']),
                [
                    ['Total Expenses', 'Subtotal', -(float) $overview['profit_loss']['total_expenses']],
                    ['Net Profit / Loss', $overview['financial_health']['status'], (float) $overview['profit_loss']['net_profit']],
                ]
            ),
            'Wallet Position' => [
                ['Authoritative User Wallet Position'],
                ['Period: ' . $overview['window']['label']],
                ['Position Line', 'Value (BDT)'],
                ['Total User Wallet Liabilities (Available + Reserved + Escrow)', (float) $overview['wallet_summary']['user_liabilities']],
                ['Available User Wallet Balances', (float) $overview['wallet_summary']['available_balance']],
                ['Reserved Withdrawals Held', (float) $overview['wallet_summary']['reserved_balance']],
                ['Escrow Locked Funds', (float) $overview['wallet_summary']['escrow_locked']],
                ['Pending Deposits (Not Yet Credited)', (float) $overview['wallet_summary']['pending_deposits']],
                ['Total Wallet Credits (Period)', (float) $overview['wallet_summary']['total_credits']],
                ['Total Wallet Debits (Period)', (float) $overview['wallet_summary']['total_debits']],
                ['Refunds Issued', (float) $overview['wallet_summary']['refunds']],
                ['Reversals', (float) $overview['wallet_summary']['reversals']],
                ['Administrative Adjustments', (float) $overview['wallet_summary']['adjustments']],
            ],
            'Escrow Summary' => [
                ['Escrow & Deal Performance Summary'],
                ['Period: ' . $overview['window']['label']],
                ['Metric', 'Count / Amount'],
                ['Total Deals', $overview['deal_summary']['total_deals']],
                ['Deals In Progress', $overview['deal_summary']['in_progress']],
                ['Completed Deals', $overview['deal_summary']['completed']],
                ['Cancelled / Declined Deals', $overview['deal_summary']['cancelled']],
                ['Disputed Deals', $overview['deal_summary']['disputed']],
                ['Total Deal Value (BDT)', (float) $overview['deal_summary']['total_deal_value']],
                ['Escrow Currently Locked (BDT)', (float) $overview['deal_summary']['escrow_locked']],
                ['Escrow Released to Sellers (BDT)', (float) $overview['deal_summary']['escrow_released']],
                ['Platform Commissions Earned (BDT)', (float) $overview['deal_summary']['platform_charges']],
                ['Disputed Funds Value (BDT)', (float) $overview['deal_summary']['disputes_value']],
            ],
            'Deal Transactions' => array_merge(
                [
                    ['Deal Transactions Register'],
                    ['Count: ' . $deals->count()],
                    ['Deal Code', 'Title', 'Initiator', 'Counterparty', 'Amount', 'Commission Fee', 'Status', 'Created At'],
                ],
                $deals->map(fn (Deal $d) => [
                    $d->deal_id,
                    $d->title,
                    $d->initiator?->name ?? 'User #' . $d->initiator_id,
                    $d->counterparty?->name ?? $d->counterparty_email,
                    (float) $d->amount,
                    (float) $d->charge_total,
                    $d->status,
                    $d->created_at?->format('Y-m-d H:i'),
                ])->all()
            ),
            'Deposits' => array_merge(
                [
                    ['Deposits Register'],
                    ['Count: ' . $deposits->count()],
                    ['ID', 'User', 'Gateway', 'Reference', 'Amount', 'Fee', 'Status', 'Created At'],
                ],
                $deposits->map(fn (Deposit $d) => [
                    '#DEP-' . str_pad((string) $d->id, 4, '0', STR_PAD_LEFT),
                    $d->user?->name ?? 'User #' . $d->user_id,
                    $d->gateway,
                    $d->transaction_ref ?? $d->proof_note ?? '-',
                    (float) $d->amount,
                    (float) ($d->fee ?? 0),
                    $d->status,
                    $d->created_at?->format('Y-m-d H:i'),
                ])->all()
            ),
            'Withdrawals' => array_merge(
                [
                    ['Withdrawals Register'],
                    ['Count: ' . $withdrawals->count()],
                    ['Reference ID', 'User', 'Amount', 'Fee', 'Net Payout', 'Status', 'Payout Ref', 'Created At'],
                ],
                $withdrawals->map(fn (WithdrawalRequest $w) => [
                    $w->reference_id ?: ('WDR-' . $w->id),
                    $w->user?->name ?? 'User #' . $w->user_id,
                    (float) $w->amount,
                    (float) ($w->fee ?? 0),
                    (float) ($w->net_amount ?? $w->amount),
                    $w->status,
                    $w->payout_reference ?? '-',
                    $w->created_at?->format('Y-m-d H:i'),
                ])->all()
            ),
            'Expenses' => array_merge(
                [
                    ['Platform Operating Expenses'],
                    ['Count: ' . $expenses->count()],
                    ['Expense Ref', 'Date', 'Category', 'Title', 'Amount', 'Status', 'Recorded By', 'Notes'],
                ],
                $expenses->map(fn (PlatformExpense $e) => [
                    $e->expense_ref,
                    optional($e->expense_date)->format('Y-m-d'),
                    PlatformExpense::CATEGORIES[$e->category] ?? $e->category,
                    $e->title,
                    (float) $e->amount,
                    $e->status,
                    $e->creator?->name ?? 'Admin',
                    $e->description ?? '',
                ])->all()
            ),
            'Master Ledger' => array_merge(
                [
                    ['Master Ledger Double-Entry Register'],
                    ['Rows Included: ' . count($txList['rows'])],
                    ['TXN ID', 'Date & Time', 'User', 'UID', 'Type', 'Debit', 'Credit', 'Balance After', 'Description'],
                ],
                array_map(fn ($t) => [
                    $t['txn_code'],
                    $t['date_time'],
                    $t['user_name'],
                    $t['user_uid'],
                    $t['type'],
                    (float) $t['debit'],
                    (float) $t['credit'],
                    (float) $t['balance_after'],
                    $t['description'],
                ], $txList['rows'])
            ),
            'Reconciliation' => array_merge(
                [
                    ['Double-Entry Financial Reconciliation Audit'],
                    ['Checked At: ' . $reconciliation['checked_at'], 'Status: ' . $reconciliation['status']],
                    ['Audit Check', 'Value / Count', 'Notes'],
                    ['Reconciliation Status', $reconciliation['status'], 'Total Anomalies: ' . $reconciliation['anomaly_count']],
                    ['Opening Ledger Balance (BDT)', (float) $reconciliation['opening_balance'], ''],
                    ['Closing Ledger Balance (BDT)', (float) $reconciliation['closing_balance'], ''],
                    ['Actual User Wallet Sum (BDT)', (float) $reconciliation['actual_wallet_sum'], 'Drift: ' . $reconciliation['wallet_ledger_diff']],
                    ['Wallet Liability Discrepancies', count($reconciliation['wallet_discrepancies']), 'Per-user ledger sum mismatch count'],
                    ['Unmatched Escrow Deals', count($reconciliation['unmatched_escrow']), 'Active deals missing escrow_hold entry'],
                    ['Duplicate Ledger Entries', count($reconciliation['duplicate_entries']), 'Same reference & amount duplicates'],
                    ['Unmatched Withdrawals', count($reconciliation['unmatched_withdrawals']), 'Pending withdrawals missing debit entry'],
                ]
            ),
        ];

        $binary = $this->excelExporter->buildXlsxBinary($sheets);

        AuditLogService::log(
            'admin.financial_excel_exported',
            "Admin " . Auth::user()?->email . " exported 10-sheet Excel workbook ({$overview['window']['label']})",
            ['period' => $period]
        );

        return response($binary, 200, [
            'Content-Type'        => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition' => 'attachment; filename="migratepay-financial-workbook-' . $period . '.xlsx"',
            'Cache-Control'       => 'no-store, no-cache',
        ]);
    }
}
