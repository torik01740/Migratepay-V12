<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>MigratePay Financial Control Report - {{ $reportRef }}</title>
    <style>
        @page {
            size: A4 portrait;
            margin: 34mm 12mm 20mm 12mm;
        }
        * { box-sizing: border-box; }
        body {
            font-family: DejaVu Sans, Helvetica, Arial, sans-serif;
            font-size: 8.5pt;
            color: #0F172A;
            margin: 0;
            padding: 0;
        }
        .fixed-header {
            position: fixed;
            top: -34mm;
            left: -12mm;
            width: 210mm;
            height: 28mm;
            background: #0A1128;
            color: #FFFFFF;
            padding: 7mm 12mm;
        }
        .header-title { font-size: 14pt; font-weight: bold; color: #FFFFFF; }
        .header-sub { font-size: 8pt; color: #93C5FD; margin-top: 2px; }
        .header-meta { float: right; text-align: right; font-size: 7.5pt; color: #CBD5E1; }

        .fixed-footer {
            position: fixed;
            bottom: -14mm;
            left: 0;
            right: 0;
            font-size: 7.5pt;
            color: #64748B;
            border-top: 1px solid #E2E8F0;
            padding-top: 4px;
        }
        .page-num:after { content: counter(page); }

        h2 {
            font-size: 10.5pt;
            color: #1E3A8A;
            border-bottom: 1.5px solid #2563EB;
            padding-bottom: 3px;
            margin: 14px 0 8px 0;
            page-break-after: avoid;
        }
        table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 10px;
            page-break-inside: auto;
        }
        thead { display: table-header-group; }
        tr { page-break-inside: avoid; }
        th {
            background: #1E3A8A;
            color: #FFFFFF;
            text-align: left;
            padding: 5px 6px;
            font-size: 7.5pt;
            text-transform: uppercase;
        }
        td {
            padding: 5px 6px;
            border-bottom: 1px solid #E2E8F0;
            font-size: 8pt;
            vertical-align: top;
        }
        tr:nth-child(even) td { background: #F8FAFC; }
        .right { text-align: right; }
        .bold { font-weight: bold; }
        .kpi-grid { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
        .kpi-cell {
            width: 33.33%;
            border: 1px solid #DBEAFE;
            background: #F8FAFC;
            padding: 7px 9px;
        }
        .kpi-lbl { font-size: 7pt; color: #64748B; text-transform: uppercase; font-weight: bold; }
        .kpi-val { font-size: 11.5pt; font-weight: bold; color: #0F172A; margin-top: 2px; }
        .badge-ok { color: #047857; font-weight: bold; }
        .badge-warn { color: #B91C1C; font-weight: bold; }
    </style>
</head>
<body>
    <div class="fixed-header">
        <div class="header-meta">
            <div>Ref: <strong>{{ $reportRef }}</strong></div>
            <div>Period: {{ $overview['window']['label'] }}</div>
            <div>Generated: {{ now()->format('d M Y H:i') }}</div>
        </div>
        <div class="header-title">MigratePay Financial Control Center</div>
        <div class="header-sub">Official Master Ledger, Wallet Liability, Profit &amp; Loss &amp; Reconciliation Statement (Currency: BDT / &#2547;)</div>
    </div>

    <div class="fixed-footer">
        <span>MigratePay Escrow Technologies — Confidential Administrative Financial Statement</span>
        <span style="float: right;">Page <span class="page-num"></span></span>
    </div>

    <h2>1. Executive Financial Summary</h2>
    <table class="kpi-grid">
        <tr>
            <td class="kpi-cell">
                <div class="kpi-lbl">Available User Wallet Liabilities</div>
                <div class="kpi-val">BDT {{ number_format($overview['kpis']['total_wallet_balance'], 2) }}</div>
            </td>
            <td class="kpi-cell">
                <div class="kpi-lbl">Escrow Locked Funds</div>
                <div class="kpi-val">BDT {{ number_format($overview['kpis']['escrow_locked'], 2) }}</div>
            </td>
            <td class="kpi-cell">
                <div class="kpi-lbl">Gross Platform Revenue</div>
                <div class="kpi-val">BDT {{ number_format($overview['kpis']['platform_revenue'], 2) }}</div>
            </td>
        </tr>
        <tr>
            <td class="kpi-cell">
                <div class="kpi-lbl">Approved Deposits (Period)</div>
                <div class="kpi-val">BDT {{ number_format($overview['kpis']['total_deposits'], 2) }}</div>
            </td>
            <td class="kpi-cell">
                <div class="kpi-lbl">Paid Withdrawals (Period)</div>
                <div class="kpi-val">BDT {{ number_format($overview['kpis']['total_withdrawals'], 2) }}</div>
            </td>
            <td class="kpi-cell">
                <div class="kpi-lbl">Net Platform Profit / Loss</div>
                <div class="kpi-val">BDT {{ number_format($overview['kpis']['net_profit'], 2) }}</div>
            </td>
        </tr>
    </table>

    <h2>2. Reconciliation &amp; Wallet Position</h2>
    <table>
        <thead>
            <tr>
                <th>Financial Control Metric</th>
                <th class="right">Amount (BDT)</th>
                <th>Verification Status</th>
            </tr>
        </thead>
        <tbody>
            <tr><td>Opening Ledger Balance (Start of Period)</td><td class="right bold">{{ number_format($reconciliation['opening_balance'], 2) }}</td><td>Authoritative</td></tr>
            <tr><td>Total Wallet Credits (Period)</td><td class="right">{{ number_format($reconciliation['period_credits'], 2) }}</td><td>Posted</td></tr>
            <tr><td>Total Wallet Debits (Period)</td><td class="right">{{ number_format($reconciliation['period_debits'], 2) }}</td><td>Posted</td></tr>
            <tr><td>Closing Ledger Balance</td><td class="right bold">{{ number_format($reconciliation['closing_balance'], 2) }}</td><td>Authoritative</td></tr>
            <tr><td>Sum of Actual User Wallet Balances</td><td class="right bold">{{ number_format($reconciliation['actual_wallet_sum'], 2) }}</td><td class="{{ $reconciliation['is_balanced'] ? 'badge-ok' : 'badge-warn' }}">{{ $reconciliation['status'] }} ({{ $reconciliation['anomaly_count'] }} anomalies)</td></tr>
            <tr><td>Pending Deposit Requests ({{ $overview['wallet_summary']['pending_dep_count'] }})</td><td class="right">{{ number_format($overview['wallet_summary']['pending_deposits'], 2) }}</td><td>Not yet credited</td></tr>
            <tr><td>Outstanding Withdrawal Payouts ({{ $overview['wallet_summary']['pending_wdr_count'] }})</td><td class="right">{{ number_format($overview['wallet_summary']['pending_withdrawals'], 2) }}</td><td>Reserved Liability</td></tr>
        </tbody>
    </table>

    <h2>3. Profit &amp; Loss Statement</h2>
    <table>
        <thead>
            <tr>
                <th>Revenue / Expense Line Item</th>
                <th>Category</th>
                <th class="right">Amount (BDT)</th>
            </tr>
        </thead>
        <tbody>
            <tr><td>Escrow Deal Commission Revenue</td><td>Revenue</td><td class="right">{{ number_format($overview['profit_loss']['revenue_breakdown']['deal_commissions'], 2) }}</td></tr>
            <tr><td>Deposit Gateway Fees</td><td>Revenue</td><td class="right">{{ number_format($overview['profit_loss']['revenue_breakdown']['deposit_fees'], 2) }}</td></tr>
            <tr><td>Withdrawal Processing Charges</td><td>Revenue</td><td class="right">{{ number_format($overview['profit_loss']['revenue_breakdown']['withdrawal_fees'], 2) }}</td></tr>
            <tr><td class="bold">Total Gross Revenue</td><td class="bold">Revenue Subtotal</td><td class="right bold">{{ number_format($overview['profit_loss']['revenue_breakdown']['gross_revenue'], 2) }}</td></tr>
            @foreach($overview['profit_loss']['expenses_by_category'] as $expCat)
                @if($expCat['amount'] > 0)
                <tr><td>{{ $expCat['label'] }}</td><td>Operating Expense</td><td class="right">-{{ number_format($expCat['amount'], 2) }}</td></tr>
                @endif
            @endforeach
            <tr><td class="bold">Total Operating Expenses</td><td class="bold">Expense Subtotal</td><td class="right bold">-{{ number_format($overview['profit_loss']['total_expenses'], 2) }}</td></tr>
            <tr><td class="bold">Net Platform Profit / (Loss)</td><td class="bold">{{ $overview['financial_health']['status'] }}</td><td class="right bold">{{ number_format($overview['profit_loss']['net_profit'], 2) }}</td></tr>
        </tbody>
    </table>

    <h2>4. Deal, Deposit &amp; Withdrawal Performance</h2>
    <table>
        <thead>
            <tr>
                <th>Subsystem</th>
                <th class="right">Total Records</th>
                <th class="right">Completed / Approved</th>
                <th class="right">Pending / In Progress</th>
                <th class="right">Disputed / Failed</th>
                <th class="right">Settled Value (BDT)</th>
            </tr>
        </thead>
        <tbody>
            <tr>
                <td>Escrow Deals</td>
                <td class="right">{{ $overview['deal_summary']['total_deals'] }}</td>
                <td class="right">{{ $overview['deal_summary']['completed'] }}</td>
                <td class="right">{{ $overview['deal_summary']['in_progress'] }}</td>
                <td class="right">{{ $overview['deal_summary']['disputed'] }}</td>
                <td class="right">{{ number_format($overview['deal_summary']['total_deal_value'], 2) }}</td>
            </tr>
            <tr>
                <td>Deposits</td>
                <td class="right">{{ $overview['deposits_withdrawals']['deposits']['total_requests'] }}</td>
                <td class="right">{{ $overview['deposits_withdrawals']['deposits']['approved'] }}</td>
                <td class="right">{{ $overview['deposits_withdrawals']['deposits']['pending'] }}</td>
                <td class="right">{{ $overview['deposits_withdrawals']['deposits']['rejected'] }}</td>
                <td class="right">{{ number_format($overview['deposits_withdrawals']['deposits']['credited_total'], 2) }}</td>
            </tr>
            <tr>
                <td>Withdrawals</td>
                <td class="right">{{ $overview['deposits_withdrawals']['withdrawals']['total_requests'] }}</td>
                <td class="right">{{ $overview['deposits_withdrawals']['withdrawals']['completed'] }}</td>
                <td class="right">{{ $overview['deposits_withdrawals']['withdrawals']['approved'] + $overview['deposits_withdrawals']['withdrawals']['processing'] }}</td>
                <td class="right">{{ $overview['deposits_withdrawals']['withdrawals']['failed'] + $overview['deposits_withdrawals']['withdrawals']['rejected'] }}</td>
                <td class="right">{{ number_format($overview['deposits_withdrawals']['withdrawals']['paid_total'], 2) }}</td>
            </tr>
        </tbody>
    </table>

    @if(count($expenses) > 0)
    <h2>5. Operating Expenses Register</h2>
    <table>
        <thead>
            <tr>
                <th>Ref</th>
                <th>Date</th>
                <th>Category</th>
                <th>Title</th>
                <th>Status</th>
                <th class="right">Amount (BDT)</th>
            </tr>
        </thead>
        <tbody>
            @foreach($expenses as $e)
            <tr>
                <td>{{ $e->expense_ref }}</td>
                <td>{{ optional($e->expense_date)->format('Y-m-d') }}</td>
                <td>{{ \App\Models\PlatformExpense::CATEGORIES[$e->category] ?? $e->category }}</td>
                <td>{{ $e->title }}</td>
                <td>{{ ucfirst($e->status) }}</td>
                <td class="right">{{ number_format((float)$e->amount, 2) }}</td>
            </tr>
            @endforeach
        </tbody>
    </table>
    @endif

    <h2>{{ count($expenses) > 0 ? '6' : '5' }}. Master Ledger Transaction Register (Latest {{ count($transactions) }})</h2>
    <table>
        <thead>
            <tr>
                <th>TXN ID</th>
                <th>Date &amp; Time</th>
                <th>User</th>
                <th>Type</th>
                <th>Description</th>
                <th class="right">Debit</th>
                <th class="right">Credit</th>
                <th class="right">Balance</th>
            </tr>
        </thead>
        <tbody>
            @forelse($transactions as $tx)
            <tr>
                <td>{{ $tx['txn_code'] }}</td>
                <td>{{ \Carbon\Carbon::parse($tx['date_time'])->format('Y-m-d H:i') }}</td>
                <td>{{ $tx['user_name'] }}</td>
                <td>{{ $tx['type'] }}</td>
                <td>{{ $tx['description'] }}</td>
                <td class="right">{{ (float)$tx['debit'] > 0 ? number_format((float)$tx['debit'], 2) : '-' }}</td>
                <td class="right">{{ (float)$tx['credit'] > 0 ? number_format((float)$tx['credit'], 2) : '-' }}</td>
                <td class="right bold">{{ number_format((float)$tx['balance_after'], 2) }}</td>
            </tr>
            @empty
            <tr><td colspan="8" style="text-align:center;">No transactions recorded in selected window.</td></tr>
            @endforelse
        </tbody>
    </table>
</body>
</html>
