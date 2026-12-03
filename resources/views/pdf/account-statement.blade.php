<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>MigratePay Account Statement - {{ $statementRef }}</title>
    <style>
        @page {
            size: A4 portrait;
            margin: 44mm 12mm 28mm 12mm;
        }

        * {
            box-sizing: border-box;
        }

        body {
            font-family: Helvetica, Arial, sans-serif;
            font-size: 9pt;
            color: #0F172A;
            margin: 0;
            padding: 0;
            background: #FFFFFF;
        }

        /* Fixed Top Header & Corner Artwork (Repeated on Every Page) */
        .pdf-fixed-header {
            position: fixed;
            top: -44mm;
            left: -12mm;
            width: 210mm;
            height: 42mm;
        }

        .pdf-top-waves-img {
            position: absolute;
            top: 0;
            left: 0;
            width: 210mm;
            height: 30mm;
            display: block;
        }

        .brand-row {
            position: absolute;
            top: 5.5mm;
            left: 12mm;
            width: 110mm;
        }

        .brand-table {
            border-collapse: collapse;
        }

        .brand-logo-img {
            height: 11.5mm;
            width: auto;
            display: block;
        }

        .brand-title {
            font-size: 16pt;
            font-weight: bold;
            color: #0A2463;
            letter-spacing: 0.4px;
            line-height: 1.05;
        }

        .brand-title span {
            color: #1769FF;
        }

        .brand-tagline {
            font-size: 7.5pt;
            color: #64748B;
            margin-top: 1px;
            letter-spacing: 0.3px;
        }

        .statement-heading-wrap {
            position: absolute;
            top: 23.5mm;
            left: 12mm;
            right: 12mm;
            text-align: center;
        }

        .statement-heading {
            font-size: 16pt;
            font-weight: bold;
            color: #0A2463;
            letter-spacing: 0.7px;
            margin: 0;
            text-transform: uppercase;
        }

        .statement-subheading {
            font-size: 8.5pt;
            color: #64748B;
            margin: 2px 0 0 0;
        }

        /* Fixed Bottom Footer & Both Bottom-Corner Artwork (Repeated on Every Page) */
        .pdf-fixed-footer {
            position: fixed;
            bottom: -28mm;
            left: -12mm;
            width: 210mm;
            height: 27mm;
        }

        .pdf-bottom-waves-img {
            position: absolute;
            bottom: 0;
            left: 0;
            width: 210mm;
            height: 22mm;
            display: block;
        }

        .footer-content-wrap {
            position: absolute;
            bottom: 7mm;
            left: 12mm;
            right: 40mm;
        }

        .footer-table {
            width: 100%;
            border-collapse: collapse;
        }

        .footer-logo-img {
            height: 6.5mm;
            width: auto;
            vertical-align: middle;
        }

        .footer-brand {
            font-size: 8.5pt;
            font-weight: bold;
            color: #0A2463;
        }

        .footer-sub {
            font-size: 7pt;
            color: #475569;
        }

        .footer-disclaimer {
            font-size: 7pt;
            color: #475569;
            line-height: 1.35;
        }

        /* Section Bars */
        .section-bar {
            background-color: #0A2463;
            color: #FFFFFF;
            font-size: 8.5pt;
            font-weight: bold;
            letter-spacing: 0.6px;
            text-transform: uppercase;
            padding: 5px 10px;
            border-radius: 3px;
            margin: 0 0 7px 0;
        }

        /* Account Information Grid */
        .info-box {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 10px;
        }

        .info-box td {
            padding: 2.5px 4px;
            font-size: 8.2pt;
            vertical-align: top;
        }

        .info-label {
            color: #64748B;
            font-weight: bold;
            width: 22%;
        }

        .info-colon {
            color: #94A3B8;
            width: 2%;
        }

        .info-val {
            color: #0F172A;
            font-weight: normal;
            width: 26%;
        }

        /* Account Summary 4 Cards */
        .summary-grid {
            width: 100%;
            border-collapse: separate;
            border-spacing: 6px 0;
            margin: 0 -6px 11px -6px;
        }

        .summary-card {
            width: 25%;
            border-radius: 6px;
            padding: 8px 6px;
            text-align: center;
            vertical-align: middle;
        }

        .card-open {
            background-color: #EAF3FF;
            border: 1px solid #C7DFFE;
        }

        .card-credits {
            background-color: #E6F9F0;
            border: 1px solid #BCEFD7;
        }

        .card-debits {
            background-color: #FDECEC;
            border: 1px solid #FAD1D1;
        }

        .card-close {
            background-color: #EEF0FF;
            border: 1px solid #D3D7FE;
        }

        .card-dot {
            display: inline-block;
            width: 16px;
            height: 16px;
            line-height: 16px;
            border-radius: 8px;
            color: #FFFFFF;
            font-size: 8.5pt;
            font-weight: bold;
            margin-bottom: 4px;
            text-align: center;
        }

        .card-label {
            font-size: 7.4pt;
            color: #334155;
            font-weight: bold;
            margin-bottom: 3px;
        }

        .card-amount {
            font-size: 10.5pt;
            font-weight: bold;
        }

        .filter-note {
            font-size: 7.4pt;
            color: #475569;
            background: #F8FAFC;
            border: 1px solid #E2E8F0;
            padding: 4px 8px;
            border-radius: 3px;
            margin-bottom: 8px;
        }

        /* Transaction History Table */
        .ledger-table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 2px;
        }

        .ledger-table thead {
            display: table-header-group;
        }

        .ledger-table tr {
            page-break-inside: avoid;
        }

        .ledger-table th {
            background-color: #F1F5F9;
            color: #0F172A;
            font-size: 7.6pt;
            font-weight: bold;
            text-align: left;
            padding: 6px 5px;
            border-top: 1px solid #CBD5E1;
            border-bottom: 1.5px solid #94A3B8;
        }

        .ledger-table td {
            font-size: 7.9pt;
            color: #1E293B;
            padding: 8px 6px;
            border-bottom: 1px solid #E2E8F0;
            vertical-align: top;
        }

        .ledger-table tbody tr:nth-child(even) {
            background-color: #FAFCFF;
        }

        .num-col {
            text-align: right !important;
            white-space: nowrap;
        }

        .debit-text {
            color: #DC2626;
            font-weight: bold;
        }

        .credit-text {
            color: #059669;
            font-weight: bold;
        }

        .bal-text {
            color: #0F172A;
            font-weight: bold;
        }

        .ref-text {
            font-family: "Courier New", Courier, monospace;
            font-size: 7.3pt;
            color: #0A2463;
            font-weight: bold;
            white-space: nowrap;
        }

        .subtext {
            font-size: 6.7pt;
            color: #64748B;
            margin-top: 1.5px;
        }

        .empty-state {
            text-align: center;
            padding: 24px 12px;
            background: #F8FAFC;
            border: 1px solid #E2E8F0;
            border-radius: 5px;
            color: #475569;
            font-size: 8.5pt;
        }
    </style>
</head>
<body>
    <!-- Fixed Repeating Header & Top Corner Artwork -->
    <div class="pdf-fixed-header">
        @if(!empty($topCornerBase64))
            <img src="{{ $topCornerBase64 }}" class="pdf-top-waves-img" alt="">
        @endif

        <div class="brand-row">
            <table class="brand-table">
                <tr>
                    @if(!empty($logoBase64))
                        <td style="padding-right: 7px;">
                            <img src="{{ $logoBase64 }}" class="brand-logo-img" alt="MigratePay">
                        </td>
                    @endif
                    <td>
                        <div class="brand-title">MIGRATE<span>PAY</span></div>
                        <div class="brand-tagline">Secure &bull; Fast &bull; Reliable</div>
                    </td>
                </tr>
            </table>
        </div>

        <div class="statement-heading-wrap">
            <h1 class="statement-heading">ACCOUNT STATEMENT</h1>
            <p class="statement-subheading">Official Transaction Record &bull; Ref: {{ $statementRef }}</p>
        </div>
    </div>

    <!-- Fixed Repeating Footer & Bottom-Left / Bottom-Right Corner Artwork -->
    <div class="pdf-fixed-footer">
        @if(!empty($bottomCornerBase64))
            <img src="{{ $bottomCornerBase64 }}" class="pdf-bottom-waves-img" alt="">
        @endif

        <div class="footer-content-wrap">
            <table class="footer-table">
                <tr>
                    @if(!empty($logoBase64))
                        <td style="width: 30px; vertical-align: middle;">
                            <img src="{{ $logoBase64 }}" class="footer-logo-img" alt="MigratePay">
                        </td>
                    @endif
                    <td style="width: 145px; vertical-align: middle; padding-right: 10px;">
                        <div class="footer-brand">MigratePay</div>
                        <div class="footer-sub">Your Trusted Financial Partner</div>
                    </td>
                    <td style="vertical-align: middle;">
                        <div class="footer-disclaimer">
                            This statement is generated electronically by MigratePay (Ref: {{ $statementRef }}).<br>
                            Authorized system ledger record. Thank you for using our services.
                        </div>
                    </td>
                </tr>
            </table>
        </div>
    </div>

    <!-- Account Information Section -->
    <div class="section-bar">ACCOUNT INFORMATION</div>
    <table class="info-box">
        <tr>
            <td class="info-label">Account Holder</td>
            <td class="info-colon">:</td>
            <td class="info-val"><strong>{{ $account['holder'] }}</strong></td>
            <td class="info-label">Statement Period</td>
            <td class="info-colon">:</td>
            <td class="info-val">{{ $periodLabel }}</td>
        </tr>
        <tr>
            <td class="info-label">Username</td>
            <td class="info-colon">:</td>
            <td class="info-val">{{ $account['username'] }}</td>
            <td class="info-label">Generated On</td>
            <td class="info-colon">:</td>
            <td class="info-val">{{ $generatedAt }}</td>
        </tr>
        <tr>
            <td class="info-label">Account ID</td>
            <td class="info-colon">:</td>
            <td class="info-val">{{ $account['account_id'] }}</td>
            <td class="info-label">Currency</td>
            <td class="info-colon">:</td>
            <td class="info-val">{{ $account['currency'] }} ({{ $account['type'] }})</td>
        </tr>
    </table>

    <!-- Account Summary Section -->
    <div class="section-bar">ACCOUNT SUMMARY</div>
    <table class="summary-grid">
        <tr>
            <td class="summary-card card-open">
                <div class="card-dot" style="background-color: #1769FF; padding-top: 2px; height: 14px; line-height: 14px;">
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><polyline points="19 12 12 19 5 12"/></svg>
                </div>
                <div class="card-label">Opening Balance</div>
                <div class="card-amount" style="color: #0369A1;">
                    {{ $account['currency'] }} {{ number_format($summary['opening_balance'], 2) }}
                </div>
            </td>
            <td class="summary-card card-credits">
                <div class="card-dot" style="background-color: #10B981; padding-top: 2px; height: 14px; line-height: 14px;">
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></svg>
                </div>
                <div class="card-label">Total Credits</div>
                <div class="card-amount" style="color: #047857;">
                    {{ $account['currency'] }} {{ number_format($summary['total_credits'], 2) }}
                </div>
            </td>
            <td class="summary-card card-debits">
                <div class="card-dot" style="background-color: #EF4444; padding-top: 2px; height: 14px; line-height: 14px;">
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>
                </div>
                <div class="card-label">Total Debits</div>
                <div class="card-amount" style="color: #DC2626;">
                    {{ $account['currency'] }} {{ number_format($summary['total_debits'], 2) }}
                </div>
            </td>
            <td class="summary-card card-close">
                <div class="card-dot" style="background-color: #3730A3; padding-top: 2px; height: 14px; line-height: 14px;">
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="16" cy="12" r="2"/></svg>
                </div>
                <div class="card-label">Closing Balance</div>
                <div class="card-amount" style="color: #0A2463;">
                    {{ $account['currency'] }} {{ number_format($summary['closing_balance'], 2) }}
                </div>
            </td>
        </tr>
    </table>

    @if(!empty($filterSummary) || !empty($isFilteredSubset))
        <div class="filter-note">
            <strong>Applied Statement Filters:</strong> {{ $filterSummary ?: 'Custom filtered subset' }}
            &bull; Actual Current Wallet Balance: <strong>{{ $account['currency'] }} {{ number_format($summary['wallet_balance'], 2) }}</strong>
        </div>
    @endif

    <!-- Transaction Details Table -->
    <div class="section-bar">TRANSACTION DETAILS</div>

    @if($transactions->isEmpty())
        <div class="empty-state">
            <strong>No posted financial movements found for this statement criteria.</strong><br>
            Opening Balance: {{ $account['currency'] }} {{ number_format($summary['opening_balance'], 2) }}
            &nbsp;&bull;&nbsp;
            Closing Balance: {{ $account['currency'] }} {{ number_format($summary['closing_balance'], 2) }}
        </div>
    @else
        <table class="ledger-table">
            <thead>
                <tr>
                    <th style="width: 4%;">#</th>
                    <th style="width: 15%;">Date &amp; Time</th>
                    <th style="width: 31%;">Description</th>
                    <th style="width: 15%;">Reference ID</th>
                    <th class="num-col" style="width: 11.5%;">Debit</th>
                    <th class="num-col" style="width: 11.5%;">Credit</th>
                    <th class="num-col" style="width: 12%;">Balance</th>
                </tr>
            </thead>
            <tbody>
                @foreach($transactions as $idx => $row)
                    <tr>
                        <td style="color: #64748B;">{{ $idx + 1 }}</td>
                        <td style="white-space: nowrap; color: #334155;">
                            {{ \Carbon\Carbon::parse($row['date'])->format('d M Y, H:i') }}
                        </td>
                        <td>
                            <div style="font-weight: bold; color: #0F172A;">{{ $row['description'] }}</div>
                            @if(!empty($row['subtext']))
                                <div class="subtext">{{ $row['subtext'] }} ({{ $row['status'] }})</div>
                            @elseif(!empty($row['status']) && $row['status'] !== 'Completed')
                                <div class="subtext">Status: {{ $row['status'] }}</div>
                            @endif
                        </td>
                        <td class="ref-text">{{ $row['reference'] }}</td>
                        <td class="num-col">
                            @if($row['debit'] !== null)
                                <span class="debit-text">{{ number_format($row['debit'], 2) }}</span>
                            @else
                                <span style="color: #94A3B8;">&mdash;</span>
                            @endif
                        </td>
                        <td class="num-col">
                            @if($row['credit'] !== null)
                                <span class="credit-text">{{ number_format($row['credit'], 2) }}</span>
                            @else
                                <span style="color: #94A3B8;">&mdash;</span>
                            @endif
                        </td>
                        <td class="num-col">
                            <span class="bal-text">{{ number_format($row['balance'], 2) }}</span>
                        </td>
                    </tr>
                @endforeach
            </tbody>
        </table>
    @endif

    <script type="text/php">
        if (isset($pdf)) {
            $font = $fontMetrics->get_font("Helvetica", "bold");
            $size = 8.5;
            $text = "Page {PAGE_NUM} of {PAGE_COUNT}";
            $pdf->page_text(520, 816, $text, $font, $size, array(1, 1, 1));
        }
    </script>
</body>
</html>
