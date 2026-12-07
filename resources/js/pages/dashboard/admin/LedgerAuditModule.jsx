import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
    Box,
    Flex,
    Grid,
    SimpleGrid,
    HStack,
    VStack,
    Text,
    Button,
    Input,
    Textarea,
    Badge,
    Spinner,
    Table,
    Portal,
} from '@chakra-ui/react';
import adminApi from '../../../services/adminApi';
import { toaster } from '../../../components/feedback/toaster';
import { AdminKpiCard, formatMoney, formatDateTime, exportRowsToCsv } from '../../../components/admin/AdminUiPrimitives';
import { MigratePayDatePicker, MigratePayDateRangePicker } from '../../../components/common/MigratePayCalendar';
import { getTodayString } from '../../../utils/calendarDate';
import {
    WalletIcon,
    LockIcon,
    TrendingUpIcon,
    WithdrawalIcon,
    DepositIcon,
    StarIcon,
    AnalyticsIcon,
    DownloadIcon,
    RefreshIcon,
    CalendarIcon,
    SearchIcon,
    CheckCircleIcon,
    AlertCircleIcon,
    FileTextIcon,
    SlidersIcon,
    PlusIcon,
    CloseIcon,
    EyeIcon,
    ShieldIcon,
} from '../../../components/common/Icons';

const FinanceHeroIllustration = () => (
    <svg width="96" height="68" viewBox="0 0 96 68" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="12" y="34" width="12" height="24" rx="4" fill="#93C5FD" />
        <rect x="28" y="24" width="12" height="34" rx="4" fill="#60A5FA" />
        <rect x="44" y="16" width="12" height="42" rx="4" fill="#3B82F6" />
        <path d="M14 28L34 16L48 10" stroke="#FDE047" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <ellipse cx="72" cy="52" rx="14" ry="5" fill="#F59E0B" />
        <ellipse cx="72" cy="45" rx="14" ry="5" fill="#FBBF24" />
        <ellipse cx="72" cy="38" rx="14" ry="5" fill="#FDE047" />
        <ellipse cx="72" cy="31" rx="14" ry="5" fill="#FEF08A" />
    </svg>
);

const LedgerCoinsIllustration = () => (
    <svg width="92" height="84" viewBox="0 0 92 84" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="18" y="10" width="52" height="64" rx="10" fill="#EFF6FF" stroke="#BFDBFE" strokeWidth="1.5" />
        <rect x="26" y="20" width="36" height="6" rx="3" fill="#93C5FD" />
        <rect x="26" y="32" width="26" height="5" rx="2.5" fill="#CBD5E1" />
        <rect x="26" y="42" width="32" height="5" rx="2.5" fill="#CBD5E1" />
        <ellipse cx="24" cy="64" rx="12" ry="5" fill="#F59E0B" />
        <ellipse cx="24" cy="58" rx="12" ry="5" fill="#FBBF24" />
        <rect x="52" y="36" width="28" height="38" rx="6" fill="#4F46E5" />
        <rect x="57" y="42" width="18" height="8" rx="2" fill="#E0E7FF" />
        <circle cx="61" cy="57" r="2" fill="white" />
        <circle cx="67" cy="57" r="2" fill="white" />
        <circle cx="61" cy="64" r="2" fill="white" />
        <circle cx="67" cy="64" r="2" fill="#FACC15" />
    </svg>
);

const EXPENSE_CATEGORY_LABELS = {
    gateway_charges: 'Payment Gateway Charges',
    server_infrastructure: 'Server & Infrastructure',
    salaries: 'Employee Salaries',
    marketing: 'Marketing & Promotions',
    subscriptions: 'Software Subscriptions',
    operational: 'Operational Expenses',
    other: 'Other Authorized Expenses',
};

export const LedgerAuditModule = () => {
    const receiptInputRef = useRef(null);

    const [period, setPeriod] = useState('30d');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [granularity, setGranularity] = useState('monthly');

    const [overview, setOverview] = useState(null);
    const [loadingOverview, setLoadingOverview] = useState(true);
    const [hoverPerfIdx, setHoverPerfIdx] = useState(null);

    // Master Ledger Transaction Register state
    const [txRows, setTxRows] = useState([]);
    const [txPagination, setTxPagination] = useState({ total: 0, per_page: 10, current_page: 1, last_page: 1 });
    const [loadingTx, setLoadingTx] = useState(false);
    const [showFullRegister, setShowFullRegister] = useState(false);
    const [txFilters, setTxFilters] = useState({
        search: '',
        type: 'all',
        gateway: 'all',
        deal_id: '',
        user_id: '',
        min_amount: '',
        max_amount: '',
        date_from: '',
        date_to: '',
        page: 1,
        per_page: 10,
    });

    // Sub-modals: Transaction Detail, Reconciliation, Expense Manager, Detailed P&L Report
    const [txDetail, setTxDetail] = useState(null);
    const [reconciliationModal, setReconciliationModal] = useState(false);
    const [reconciliation, setReconciliation] = useState(null);
    const [loadingRecon, setLoadingRecon] = useState(false);

    const [reportModalOpen, setReportModalOpen] = useState(false);

    const [expenseModalOpen, setExpenseModalOpen] = useState(false);
    const [expenses, setExpenses] = useState([]);
    const [loadingExpenses, setLoadingExpenses] = useState(false);
    const [expenseFilterCat, setExpenseFilterCat] = useState('all');
    const [expenseForm, setExpenseForm] = useState({
        id: null,
        title: '',
        category: 'operational',
        amount: '',
        expense_date: new Date().toISOString().slice(0, 10),
        description: '',
        internal_notes: '',
        receiptFile: null,
    });
    const [savingExpense, setSavingExpense] = useState(false);
    const [reversingExpense, setReversingExpense] = useState(null);
    const [reversalReason, setReversalReason] = useState('');

    const [exportingType, setExportingType] = useState(null);

    const loadOverview = useCallback(async () => {
        setLoadingOverview(true);
        try {
            const res = await adminApi.getFinancialOverview({
                period,
                granularity,
                date_from: period === 'custom' && dateFrom ? dateFrom : undefined,
                date_to: period === 'custom' && dateTo ? dateTo : undefined,
            });
            setOverview(res);
        } catch (err) {
            toaster.error({ title: 'Financial Sync Error', description: err?.response?.data?.message || 'Unable to load financial control center.' });
        } finally {
            setLoadingOverview(false);
        }
    }, [period, granularity, dateFrom, dateTo]);

    const loadTransactions = useCallback(async () => {
        setLoadingTx(true);
        try {
            const res = await adminApi.getFinancialTransactions({
                search: txFilters.search || undefined,
                type: txFilters.type !== 'all' ? txFilters.type : undefined,
                gateway: txFilters.gateway !== 'all' ? txFilters.gateway : undefined,
                deal_id: txFilters.deal_id || undefined,
                user_id: txFilters.user_id || undefined,
                min_amount: txFilters.min_amount || undefined,
                max_amount: txFilters.max_amount || undefined,
                date_from: txFilters.date_from || undefined,
                date_to: txFilters.date_to || undefined,
                page: txFilters.page,
                per_page: showFullRegister ? 15 : 8,
            });
            setTxRows(res.rows || []);
            if (res.pagination) setTxPagination(res.pagination);
        } catch (err) {
            toaster.error({ title: 'Ledger Load Failed', description: err?.response?.data?.message || 'Unable to fetch ledger register.' });
        } finally {
            setLoadingTx(false);
        }
    }, [txFilters, showFullRegister]);

    useEffect(() => {
        loadOverview();
    }, [loadOverview]);

    useEffect(() => {
        const t = setTimeout(() => loadTransactions(), 200);
        return () => clearTimeout(t);
    }, [loadTransactions]);

    // Periodic near-real-time synchronization every 30s
    useEffect(() => {
        const interval = setInterval(() => {
            loadOverview();
            loadTransactions();
        }, 30000);
        return () => clearInterval(interval);
    }, [loadOverview, loadTransactions]);

    const handleOpenTxDetail = async (id) => {
        try {
            const res = await adminApi.getFinancialTransactionDetail(id);
            setTxDetail(res);
        } catch (err) {
            toaster.error({ title: 'Detail Error', description: err?.response?.data?.message || 'Unable to load ledger breakdown.' });
        }
    };

    const handleRunReconciliation = async () => {
        setReconciliationModal(true);
        setLoadingRecon(true);
        try {
            const res = await adminApi.getFinancialReconciliation({
                date_from: overview?.window?.date_from || undefined,
                date_to: overview?.window?.date_to || undefined,
            });
            setReconciliation(res.reconciliation);
        } catch (err) {
            toaster.error({ title: 'Reconciliation Failed', description: err?.response?.data?.message || 'Unable to run audit check.' });
        } finally {
            setLoadingRecon(false);
        }
    };

    const loadExpenses = useCallback(async () => {
        setLoadingExpenses(true);
        try {
            const res = await adminApi.getExpenses({
                category: expenseFilterCat !== 'all' ? expenseFilterCat : undefined,
            });
            setExpenses(res.expenses || []);
        } catch (err) {
            toaster.error({ title: 'Expenses Error', description: err?.response?.data?.message || 'Unable to load platform expenses.' });
        } finally {
            setLoadingExpenses(false);
        }
    }, [expenseFilterCat]);

    const openExpensesWorkspace = () => {
        setExpenseModalOpen(true);
        loadExpenses();
    };

    useEffect(() => {
        if (expenseModalOpen) {
            loadExpenses();
        }
    }, [expenseModalOpen, expenseFilterCat, loadExpenses]);

    const handleSaveExpense = async () => {
        if (!expenseForm.title.trim() || !expenseForm.amount || Number(expenseForm.amount) <= 0) {
            toaster.error({ title: 'Invalid Expense', description: 'Title and positive amount are required.' });
            return;
        }
        setSavingExpense(true);
        try {
            const fd = new FormData();
            fd.append('title', expenseForm.title.trim());
            fd.append('category', expenseForm.category);
            fd.append('amount', expenseForm.amount);
            fd.append('expense_date', expenseForm.expense_date);
            if (expenseForm.description) fd.append('description', expenseForm.description);
            if (expenseForm.internal_notes) fd.append('internal_notes', expenseForm.internal_notes);
            if (expenseForm.receiptFile) fd.append('receipt', expenseForm.receiptFile);

            if (expenseForm.id) {
                await adminApi.updateExpense(expenseForm.id, fd);
                toaster.success({ title: 'Expense Updated', description: 'Expense record updated cleanly.' });
            } else {
                await adminApi.createExpense(fd);
                toaster.success({ title: 'Expense Recorded', description: 'Net Profit updated.' });
            }
            setExpenseForm({
                id: null,
                title: '',
                category: 'operational',
                amount: '',
                expense_date: new Date().toISOString().slice(0, 10),
                description: '',
                internal_notes: '',
                receiptFile: null,
            });
            await Promise.all([loadExpenses(), loadOverview()]);
        } catch (err) {
            toaster.error({ title: 'Save Failed', description: err?.response?.data?.message || 'Unable to record expense.' });
        } finally {
            setSavingExpense(false);
        }
    };

    const handleConfirmReverseExpense = async () => {
        if (!reversingExpense || !reversalReason.trim()) {
            toaster.error({ title: 'Reason Required', description: 'Provide a clear audit reason to reverse an expense.' });
            return;
        }
        try {
            await adminApi.reverseExpense(reversingExpense.id, reversalReason.trim());
            toaster.success({ title: 'Expense Reversed', description: `${reversingExpense.expense_ref} marked as reversed cleanly.` });
            setReversingExpense(null);
            setReversalReason('');
            await Promise.all([loadExpenses(), loadOverview()]);
        } catch (err) {
            toaster.error({ title: 'Reversal Failed', description: err?.response?.data?.message || 'Unable to reverse expense.' });
        }
    };

    const handleDownloadExport = async (kind) => {
        setExportingType(kind);
        try {
            const params = {
                period,
                date_from: period === 'custom' && dateFrom ? dateFrom : undefined,
                date_to: period === 'custom' && dateTo ? dateTo : undefined,
            };
            const response = kind === 'pdf'
                ? await adminApi.downloadFinancialPdf(params)
                : await adminApi.downloadFinancialExcel(params);

            const blob = new Blob([response.data], {
                type: kind === 'pdf'
                    ? 'application/pdf'
                    : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = kind === 'pdf'
                ? `migratepay-financial-statement-${period}.pdf`
                : `migratepay-financial-workbook-${period}.xlsx`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
            toaster.success({ title: kind === 'pdf' ? 'PDF Statement Ready' : 'Excel Workbook Ready', description: 'Export downloaded cleanly.' });
        } catch (err) {
            toaster.error({ title: 'Export Failed', description: err?.response?.data?.message || 'Unable to generate financial export.' });
        } finally {
            setExportingType(null);
        }
    };

    const kpis = overview?.kpis || {};
    const walletSum = overview?.wallet_summary || {};
    const dealSum = overview?.deal_summary || {};
    const health = overview?.financial_health || { status: 'Break-Even', margin_pct: 0, summary: 'Synchronizing ledger...' };
    const perfSeries = overview?.charts?.performance || [];
    const distSeries = overview?.charts?.distribution || [];
    const distTotal = overview?.charts?.dist_total || 0;

    // SVG Chart Helpers (Performance)
    const chartW = 460;
    const chartH = 148;
    const padX = 44;
    const padY = 16;
    const innerW = chartW - padX - 14;
    const innerH = chartH - padY;
    const maxPerfVal = Math.max(100, ...perfSeries.map((p) => Math.max(p.revenue || 0, p.expenses || 0)));
    const pGetX = (idx) => (perfSeries.length <= 1 ? padX + innerW / 2 : padX + (idx / (perfSeries.length - 1)) * innerW);
    const pGetY = (v) => padY + innerH - ((v || 0) / maxPerfVal) * innerH;
    const revPoints = perfSeries.map((p, i) => `${pGetX(i)},${pGetY(p.revenue)}`).join(' ');
    const expPoints = perfSeries.map((p, i) => `${pGetX(i)},${pGetY(p.expenses)}`).join(' ');
    const revArea = perfSeries.length > 0 ? `${pGetX(0)},${chartH} ${revPoints} ${pGetX(perfSeries.length - 1)},${chartH}` : '';

    // SVG Donut Ring Helpers
    const donutRadius = 46;
    const donutCirc = 2 * Math.PI * donutRadius;
    let accumPct = 0;

    const deltaSub = (pct, fallback) => {
        if (pct === null || pct === undefined) return fallback;
        const sign = pct >= 0 ? '+' : '';
        return `${sign}${pct}% vs prev`;
    };

    return (
        <VStack align="stretch" gap={5}>
            {/* Top Hero Banner */}
            <Flex
                direction={{ base: 'column', lg: 'row' }}
                align={{ base: 'flex-start', lg: 'center' }}
                justify="space-between"
                gap={4}
                px={{ base: 5, md: 7 }}
                py={5}
                borderRadius="2xl"
                background="linear-gradient(115deg, #2563EB 0%, #3B82F6 48%, #4F46E5 100%)"
                color="white"
                boxShadow="0 12px 30px rgba(37, 99, 235, 0.22)"
            >
                <HStack gap={4}>
                    <Box display={{ base: 'none', sm: 'block' }}><FinanceHeroIllustration /></Box>
                    <Box>
                        <HStack gap={2.5} flexWrap="wrap">
                            <Text fontSize={{ base: '20px', md: '24px' }} fontWeight="900">Financial Control Center</Text>
                            <Badge bg="rgba(15, 23, 42, 0.35)" color="white" fontSize="10px" px={2.5} py={0.5} borderRadius="full">
                                {overview?.synced_at ? `Synced ${new Date(overview.synced_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Live Sync'}
                            </Badge>
                        </HStack>
                        <Text fontSize="13.5px" color="whiteAlpha.900" mt={0.5}>
                            Authoritative wallet liabilities, escrow funds, P&amp;L, reconciliation &amp; audit ledger
                        </Text>
                    </Box>
                </HStack>

                <HStack gap={2.5} flexWrap="wrap">
                    <MigratePayDateRangePicker
                        size="sm"
                        h="38px"
                        borderRadius="xl"
                        bg="white"
                        color="#0F172A"
                        align="right"
                        preset={period}
                        dateFrom={dateFrom}
                        dateTo={dateTo}
                        presets={[
                            { id: 'today', label: 'Today' },
                            { id: 'yesterday', label: 'Yesterday' },
                            { id: '7d', label: 'Last 7 Days' },
                            { id: '30d', label: 'Last 30 Days' },
                            { id: 'this_month', label: 'This Month' },
                            { id: 'last_month', label: 'Last Month' },
                            { id: 'this_quarter', label: 'This Quarter' },
                            { id: 'this_year', label: 'This Year' },
                            { id: 'all', label: 'All Time' },
                            { id: 'custom', label: 'Custom Range' },
                        ]}
                        onApply={({ preset, dateFrom: f, dateTo: t }) => {
                            if (preset !== 'custom') {
                                setPeriod(preset);
                                setDateFrom('');
                                setDateTo('');
                            } else {
                                setPeriod('custom');
                                setDateFrom(f);
                                setDateTo(t);
                            }
                        }}
                        onClear={() => {
                            setPeriod('30d');
                            setDateFrom('');
                            setDateTo('');
                        }}
                    />

                    <Button
                        size="sm"
                        h="38px"
                        px={3.5}
                        borderRadius="xl"
                        bg="#10B981"
                        color="white"
                        fontWeight="800"
                        disabled={exportingType === 'excel'}
                        _hover={{ bg: '#059669' }}
                        onClick={() => handleDownloadExport('excel')}
                    >
                        <HStack gap={1.5}>
                            <DownloadIcon size={14} color="white" />
                            <span>{exportingType === 'excel' ? 'Building...' : 'Export Excel'}</span>
                        </HStack>
                    </Button>

                    <Button
                        size="sm"
                        h="38px"
                        px={3.5}
                        borderRadius="xl"
                        bg="#7C3AED"
                        color="white"
                        fontWeight="800"
                        disabled={exportingType === 'pdf'}
                        _hover={{ bg: '#6D28D9' }}
                        onClick={() => handleDownloadExport('pdf')}
                    >
                        <HStack gap={1.5}>
                            <FileTextIcon size={14} color="white" />
                            <span>{exportingType === 'pdf' ? 'Rendering...' : 'Export PDF'}</span>
                        </HStack>
                    </Button>
                </HStack>
            </Flex>

            {/* 6 KPI Overview Cards */}
            <SimpleGrid columns={{ base: 2, md: 3, xl: 6 }} gap={3.5}>
                <AdminKpiCard
                    label="Total Wallet Balance"
                    value={formatMoney(kpis.total_wallet_balance)}
                    subLabel="User liabilities"
                    icon={<WalletIcon size={17} color="white" />}
                    iconBg="#2563EB"
                    gradient="linear-gradient(145deg, #EFF6FF 0%, #FFFFFF 82%)"
                    borderColor="#DBEAFE"
                    waveColor="#2563EB"
                />
                <AdminKpiCard
                    label="Escrow Locked"
                    value={formatMoney(kpis.escrow_locked)}
                    subLabel={`${dealSum.in_progress || 0} active deals`}
                    icon={<LockIcon size={17} color="white" />}
                    iconBg="#7C3AED"
                    gradient="linear-gradient(145deg, #F5F3FF 0%, #FFFFFF 82%)"
                    borderColor="#EDE9FE"
                    waveColor="#7C3AED"
                />
                <AdminKpiCard
                    label="Platform Revenue"
                    value={formatMoney(kpis.platform_revenue)}
                    subLabel={deltaSub(kpis.comparisons?.revenue_pct, 'Fees & commissions')}
                    icon={<TrendingUpIcon size={17} color="white" />}
                    iconBg="#10B981"
                    gradient="linear-gradient(145deg, #ECFDF3 0%, #FFFFFF 82%)"
                    borderColor="#D1FAE5"
                    waveColor="#10B981"
                />
                <AdminKpiCard
                    label="Total Withdrawals"
                    value={formatMoney(kpis.total_withdrawals)}
                    subLabel={deltaSub(kpis.comparisons?.withdrawals_pct, 'Completed payouts')}
                    icon={<WithdrawalIcon size={17} color="white" />}
                    iconBg="#F59E0B"
                    gradient="linear-gradient(145deg, #FFFBEB 0%, #FFFFFF 82%)"
                    borderColor="#FDE68A"
                    waveColor="#F59E0B"
                />
                <AdminKpiCard
                    label="Total Deposits"
                    value={formatMoney(kpis.total_deposits)}
                    subLabel={deltaSub(kpis.comparisons?.deposits_pct, 'Approved inflows')}
                    icon={<DepositIcon size={17} color="white" />}
                    iconBg="#0D9488"
                    gradient="linear-gradient(145deg, #F0FDFA 0%, #FFFFFF 82%)"
                    borderColor="#CCFBF1"
                    waveColor="#0D9488"
                />
                <AdminKpiCard
                    label="Net Profit"
                    value={formatMoney(kpis.net_profit)}
                    subLabel={deltaSub(kpis.comparisons?.profit_pct, `Exp: ${formatMoney(kpis.total_expenses)}`)}
                    icon={<StarIcon size={17} color="white" />}
                    iconBg="#4F46E5"
                    gradient="linear-gradient(145deg, #EEF2FF 0%, #FFFFFF 82%)"
                    borderColor="#E0E7FF"
                    waveColor="#4F46E5"
                />
            </SimpleGrid>

            {/* Charts Row: Financial Performance + Transaction Distribution + Financial Health */}
            <Grid templateColumns={{ base: '1fr', xl: '5fr 4fr 3fr' }} gap={4}>
                {/* 1. Financial Performance Line Chart */}
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" p={5} boxShadow="0 2px 12px rgba(15,23,42,0.04)">
                    <Flex justify="space-between" align="center" mb={3} flexWrap="wrap" gap={2}>
                        <Box>
                            <Text fontSize="14.5px" fontWeight="800" color="#0F172A">Financial Performance</Text>
                            <HStack gap={3} fontSize="11px" fontWeight="700" mt={0.5}>
                                <HStack gap={1}><Box w="8px" h="8px" borderRadius="full" bg="#2563EB" /><Text color="#334155">Revenue</Text></HStack>
                                <HStack gap={1}><Box w="8px" h="8px" borderRadius="full" bg="#7C3AED" /><Text color="#334155">Expenses</Text></HStack>
                            </HStack>
                        </Box>
                        <HStack gap={1} bg="#F1F5F9" p={1} borderRadius="xl">
                            {['monthly', 'quarterly', 'yearly'].map((g) => (
                                <Button
                                    key={g}
                                    size="xs"
                                    h="26px"
                                    px={2.5}
                                    borderRadius="lg"
                                    bg={granularity === g ? '#2563EB' : 'transparent'}
                                    color={granularity === g ? 'white' : '#475467'}
                                    fontWeight="700"
                                    textTransform="capitalize"
                                    onClick={() => setGranularity(g)}
                                >
                                    {g}
                                </Button>
                            ))}
                        </HStack>
                    </Flex>

                    {loadingOverview && !overview ? (
                        <Flex h="180px" justify="center" align="center"><Spinner size="sm" color="#2563EB" /></Flex>
                    ) : (
                        <Box>
                            <svg viewBox={`0 0 ${chartW} ${chartH + 24}`} style={{ width: '100%', height: 'auto', overflow: 'visible' }}>
                                <defs>
                                    <linearGradient id="finPerfRevGrad" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="0%" stopColor="#2563EB" stopOpacity="0.2" />
                                        <stop offset="100%" stopColor="#2563EB" stopOpacity="0.01" />
                                    </linearGradient>
                                </defs>
                                {[0, 0.5, 1].map((t) => {
                                    const y = padY + t * innerH;
                                    const val = Math.round(maxPerfVal * (1 - t));
                                    return (
                                        <g key={t}>
                                            <line x1={padX} y1={y} x2={chartW - 14} y2={y} stroke="#F1F5F9" strokeWidth="1" />
                                            <text x={padX - 6} y={y + 3} textAnchor="end" fontSize="9" fill="#94A3B8">৳{val}</text>
                                        </g>
                                    );
                                })}
                                {revArea && <polygon points={revArea} fill="url(#finPerfRevGrad)" />}
                                {perfSeries.length > 1 && (
                                    <>
                                        <polyline fill="none" stroke="#2563EB" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" points={revPoints} />
                                        <polyline fill="none" stroke="#7C3AED" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" points={expPoints} />
                                    </>
                                )}
                                {perfSeries.map((pt, i) => (
                                    <g key={pt.label} onMouseEnter={() => setHoverPerfIdx(i)} onMouseLeave={() => setHoverPerfIdx(null)} style={{ cursor: 'pointer' }}>
                                        <circle cx={pGetX(i)} cy={pGetY(pt.revenue)} r={hoverPerfIdx === i ? 5 : 3.5} fill="#2563EB" stroke="white" strokeWidth="1.5" />
                                        <circle cx={pGetX(i)} cy={pGetY(pt.expenses)} r={hoverPerfIdx === i ? 5 : 3.5} fill="#7C3AED" stroke="white" strokeWidth="1.5" />
                                        <text x={pGetX(i)} y={chartH + 15} textAnchor="middle" fontSize="9" fill="#64748B" fontWeight="600">
                                            {pt.label}
                                        </text>
                                    </g>
                                ))}
                            </svg>
                            {hoverPerfIdx !== null && perfSeries[hoverPerfIdx] && (
                                <Box mt={1.5} px={3} py={1.5} bg="#F8FAFC" borderRadius="lg" fontSize="11px" fontWeight="700" color="#0F172A">
                                    {perfSeries[hoverPerfIdx].label}: Rev {formatMoney(perfSeries[hoverPerfIdx].revenue)} · Exp {formatMoney(perfSeries[hoverPerfIdx].expenses)} · Net {formatMoney(perfSeries[hoverPerfIdx].net)}
                                </Box>
                            )}
                        </Box>
                    )}
                </Box>

                {/* 2. Transaction Distribution Donut */}
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" p={5} boxShadow="0 2px 12px rgba(15,23,42,0.04)">
                    <Text fontSize="14.5px" fontWeight="800" color="#0F172A" mb={3}>Transaction Distribution</Text>
                    <Flex align="center" justify="space-between" gap={4} flexWrap="wrap">
                        <Box position="relative" w="124px" h="124px" flexShrink={0}>
                            <svg viewBox="0 0 120 120" width="124" height="124">
                                <circle cx="60" cy="60" r={donutRadius} fill="transparent" stroke="#F1F5F9" strokeWidth="16" />
                                {distSeries.map((seg) => {
                                    if (!seg.pct || seg.pct <= 0) return null;
                                    const dash = (seg.pct / 100) * donutCirc;
                                    const offset = -((accumPct / 100) * donutCirc);
                                    accumPct += seg.pct;
                                    return (
                                        <circle
                                            key={seg.label}
                                            cx="60"
                                            cy="60"
                                            r={donutRadius}
                                            fill="transparent"
                                            stroke={seg.color}
                                            strokeWidth="16"
                                            strokeDasharray={`${dash} ${donutCirc}`}
                                            strokeDashoffset={offset}
                                            transform="rotate(-90 60 60)"
                                        />
                                    );
                                })}
                            </svg>
                            <Flex position="absolute" inset={0} direction="column" align="center" justify="center" textAlign="center">
                                <Text fontSize="12px" fontWeight="900" color="#0F172A">{formatMoney(distTotal)}</Text>
                                <Text fontSize="9.5px" color="#64748B" fontWeight="600">Total Volume</Text>
                            </Flex>
                        </Box>

                        <VStack align="stretch" flex={1} gap={2} minW="140px">
                            {distSeries.map((seg) => (
                                <Flex key={seg.label} justify="space-between" align="center" fontSize="12px">
                                    <HStack gap={2}>
                                        <Box w="9px" h="9px" borderRadius="full" bg={seg.color} />
                                        <Text fontWeight="600" color="#334155">{seg.label}</Text>
                                    </HStack>
                                    <Text fontWeight="800" color="#0F172A">{seg.pct}%</Text>
                                </Flex>
                            ))}
                        </VStack>
                    </Flex>
                </Box>

                {/* 3. Financial Health Card */}
                <Flex
                    direction="column"
                    justify="space-between"
                    borderRadius="2xl"
                    borderWidth="1px"
                    borderColor={health.status === 'Deficit' ? '#FECACA' : '#BBF7D0'}
                    background={health.status === 'Deficit'
                        ? 'linear-gradient(155deg, #FEF2F2 0%, #FFFFFF 80%)'
                        : 'linear-gradient(155deg, #DCFCE7 0%, #F0FDF4 65%, #FFFFFF 100%)'}
                    p={5}
                    boxShadow="0 2px 12px rgba(15,23,42,0.04)"
                >
                    <Box>
                        <HStack gap={2} mb={2.5}>
                            <CheckCircleIcon size={18} color={health.status === 'Deficit' ? '#DC2626' : '#059669'} />
                            <Text fontSize="14px" fontWeight="800" color="#0F172A">Financial Health</Text>
                        </HStack>
                        <Text fontSize="22px" fontWeight="900" color={health.status === 'Deficit' ? '#B91C1C' : '#047857'}>
                            {health.status}
                        </Text>
                        <Text fontSize="12px" color="#475467" mt={1} lineHeight="1.5">
                            {health.summary} (Net margin: {health.margin_pct}%)
                        </Text>
                    </Box>

                    <Button
                        mt={4}
                        size="sm"
                        w="full"
                        borderRadius="xl"
                        bg="white"
                        color="#0F172A"
                        borderWidth="1px"
                        borderColor="#E2E8F0"
                        fontWeight="800"
                        _hover={{ bg: '#F8FAFC' }}
                        onClick={() => setReportModalOpen(true)}
                    >
                        View Detailed Report →
                    </Button>
                </Flex>
            </Grid>

            {/* Summary Row: Wallet Summary + Deal Summary + Quick Actions */}
            <SimpleGrid columns={{ base: 1, lg: 3 }} gap={4}>
                {/* Wallet Summary */}
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" p={5} boxShadow="0 2px 12px rgba(15,23,42,0.04)">
                    <HStack gap={2} mb={3.5}>
                        <WalletIcon size={18} color="#2563EB" />
                        <Text fontSize="14.5px" fontWeight="800" color="#0F172A">Wallet Summary (Liabilities)</Text>
                    </HStack>
                    <VStack align="stretch" gap={2.5} fontSize="12.5px">
                        <Flex justify="space-between"><Text color="#475467">Available User Balances</Text><Text fontWeight="800" color="#1D4ED8">{formatMoney(walletSum.available_balance)}</Text></Flex>
                        <Flex justify="space-between"><Text color="#475467">Reserved Withdrawals Held</Text><Text fontWeight="700" color="#0F172A">{formatMoney(walletSum.reserved_balance)}</Text></Flex>
                        <Flex justify="space-between"><Text color="#475467">Escrow Locked Liabilities</Text><Text fontWeight="700" color="#7C3AED">{formatMoney(walletSum.escrow_locked)}</Text></Flex>
                        <Flex justify="space-between"><Text color="#475467">Pending Deposits ({walletSum.pending_dep_count || 0})</Text><Text fontWeight="700" color="#D97706">{formatMoney(walletSum.pending_deposits)}</Text></Flex>
                        <Flex justify="space-between" pt={2} borderTopWidth="1px" borderColor="#F1F5F9">
                            <Text fontWeight="700" color="#0F172A">Total Credits / Debits</Text>
                            <Text fontWeight="800" color="#0F172A">{formatMoney(walletSum.total_credits)} / {formatMoney(walletSum.total_debits)}</Text>
                        </Flex>
                    </VStack>
                </Box>

                {/* Deal Summary */}
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" p={5} boxShadow="0 2px 12px rgba(15,23,42,0.04)">
                    <HStack gap={2} mb={3.5}>
                        <ShieldIcon size={18} color="#4F46E5" />
                        <Text fontSize="14.5px" fontWeight="800" color="#0F172A">Deal Financial Summary</Text>
                    </HStack>
                    <SimpleGrid columns={2} gap={3} fontSize="12px">
                        <Flex justify="space-between" gap={2}><Text color="#64748B">Total Deals</Text><Text fontWeight="800">{dealSum.total_deals || 0}</Text></Flex>
                        <Flex justify="space-between" gap={2}><Text color="#64748B">Platform Charges</Text><Text fontWeight="800">{formatMoney(dealSum.platform_charges)}</Text></Flex>
                        <Flex justify="space-between" gap={2}><Text color="#64748B">In Progress</Text><Text fontWeight="800" color="#2563EB">{dealSum.in_progress || 0}</Text></Flex>
                        <Flex justify="space-between" gap={2}><Text color="#64748B">Platform Profit</Text><Text fontWeight="800" color="#059669">{formatMoney(dealSum.platform_profit)}</Text></Flex>
                        <Flex justify="space-between" gap={2}><Text color="#64748B">Completed</Text><Text fontWeight="800" color="#059669">{dealSum.completed || 0}</Text></Flex>
                        <Flex justify="space-between" gap={2}><Text color="#64748B">Refunds</Text><Text fontWeight="800">{formatMoney(dealSum.buyer_refunds)}</Text></Flex>
                        <Flex justify="space-between" gap={2}><Text color="#64748B">Total Value</Text><Text fontWeight="800">{formatMoney(dealSum.total_deal_value)}</Text></Flex>
                        <Flex justify="space-between" gap={2}><Text color="#64748B">Disputes</Text><Text fontWeight="800" color="#DC2626">{dealSum.disputed || 0}</Text></Flex>
                    </SimpleGrid>
                </Box>

                {/* Quick Actions */}
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" p={5} boxShadow="0 2px 12px rgba(15,23,42,0.04)">
                    <Text fontSize="14.5px" fontWeight="800" color="#0F172A" mb={3}>Quick Actions</Text>
                    <Flex justify="space-between" align="center" gap={3}>
                        <VStack align="stretch" gap={2} flex={1}>
                            <Button
                                size="xs"
                                h="32px"
                                justifyContent="flex-start"
                                borderRadius="xl"
                                bg="#F8FAFC"
                                color="#1E293B"
                                borderWidth="1px"
                                borderColor="#E2E8F0"
                                fontWeight="700"
                                _hover={{ bg: '#EFF6FF', borderColor: '#BFDBFE' }}
                                onClick={() => setShowFullRegister((v) => !v)}
                            >
                                <HStack gap={2}><FileTextIcon size={13} color="#2563EB" /><span>{showFullRegister ? 'Compact Register' : 'View All Transactions'}</span></HStack>
                            </Button>
                            <Button
                                size="xs"
                                h="32px"
                                justifyContent="flex-start"
                                borderRadius="xl"
                                bg="#F8FAFC"
                                color="#1E293B"
                                borderWidth="1px"
                                borderColor="#E2E8F0"
                                fontWeight="700"
                                _hover={{ bg: '#EFF6FF', borderColor: '#BFDBFE' }}
                                onClick={() => setReportModalOpen(true)}
                            >
                                <HStack gap={2}><AnalyticsIcon size={13} color="#7C3AED" /><span>Generate Financial Report</span></HStack>
                            </Button>
                            <Button
                                size="xs"
                                h="32px"
                                justifyContent="flex-start"
                                borderRadius="xl"
                                bg="#F8FAFC"
                                color="#1E293B"
                                borderWidth="1px"
                                borderColor="#E2E8F0"
                                fontWeight="700"
                                _hover={{ bg: '#EFF6FF', borderColor: '#BFDBFE' }}
                                onClick={handleRunReconciliation}
                            >
                                <HStack gap={2}><CheckCircleIcon size={13} color="#10B981" /><span>Check Reconciliation</span></HStack>
                            </Button>
                            <Button
                                size="xs"
                                h="32px"
                                justifyContent="flex-start"
                                borderRadius="xl"
                                bg="#F8FAFC"
                                color="#1E293B"
                                borderWidth="1px"
                                borderColor="#E2E8F0"
                                fontWeight="700"
                                _hover={{ bg: '#EFF6FF', borderColor: '#BFDBFE' }}
                                onClick={openExpensesWorkspace}
                            >
                                <HStack gap={2}><SlidersIcon size={13} color="#EA580C" /><span>Manage Expenses</span></HStack>
                            </Button>
                        </VStack>

                        <Box display={{ base: 'none', sm: 'block' }} flexShrink={0}>
                            <LedgerCoinsIllustration />
                        </Box>
                    </Flex>
                </Box>
            </SimpleGrid>

            {/* Recent Transactions / Master Ledger Transaction Register */}
            <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" boxShadow="0 2px 12px rgba(15,23,42,0.04)" overflow="hidden">
                <Flex p={4} borderBottomWidth="1px" borderColor="#F1F5F9" justify="space-between" align="center" flexWrap="wrap" gap={3}>
                    <Box>
                        <Text fontSize="15px" fontWeight="800" color="#0F172A">
                            {showFullRegister ? 'Master Ledger Transaction Register' : 'Recent Transactions'}
                        </Text>
                        <Text fontSize="12px" color="#64748B">
                            Read-only double-entry financial ledger ({txPagination.total} total posted movements)
                        </Text>
                    </Box>

                    <HStack gap={2} flexWrap="wrap">
                        <Box position="relative" w={{ base: 'full', sm: '210px' }}>
                            <Box position="absolute" left={2.5} top="50%" transform="translateY(-50%)"><SearchIcon size={13} color="#94A3B8" /></Box>
                            <Input
                                size="xs"
                                h="32px"
                                pl={7}
                                borderRadius="lg"
                                placeholder="Search TXN, user, description..."
                                value={txFilters.search}
                                onChange={(e) => setTxFilters((p) => ({ ...p, search: e.target.value, page: 1 }))}
                            />
                        </Box>
                        <Box
                            as="select"
                            h="32px"
                            px={2.5}
                            borderWidth="1px"
                            borderColor="#E2E8F0"
                            borderRadius="lg"
                            fontSize="12px"
                            value={txFilters.type}
                            onChange={(e) => setTxFilters((p) => ({ ...p, type: e.target.value, page: 1 }))}
                        >
                            <option value="all">All Event Types</option>
                            <option value="deposit">Deposit</option>
                            <option value="withdrawal">Withdrawal</option>
                            <option value="escrow_hold">Escrow Hold</option>
                            <option value="escrow_release">Escrow Release</option>
                            <option value="fee">Platform Fee</option>
                            <option value="refund">Refund</option>
                            <option value="admin_adjustment_credit">Admin Credit</option>
                            <option value="admin_adjustment_debit">Admin Debit</option>
                        </Box>
                        <Button size="xs" h="32px" variant="outline" borderRadius="lg" onClick={() => setShowFullRegister((v) => !v)}>
                            {showFullRegister ? 'Show Compact' : 'Advanced Register'}
                        </Button>
                    </HStack>
                </Flex>

                {showFullRegister && (
                    <Flex px={4} py={2.5} bg="#F8FAFC" borderBottomWidth="1px" borderColor="#E2E8F0" gap={2.5} flexWrap="wrap">
                        <Input size="xs" h="30px" w="130px" bg="white" borderRadius="lg" placeholder="Deal Code" value={txFilters.deal_id} onChange={(e) => setTxFilters((p) => ({ ...p, deal_id: e.target.value, page: 1 }))} />
                        <Input size="xs" h="30px" w="100px" bg="white" borderRadius="lg" placeholder="User ID" value={txFilters.user_id} onChange={(e) => setTxFilters((p) => ({ ...p, user_id: e.target.value, page: 1 }))} />
                        <Input type="number" size="xs" h="30px" w="110px" bg="white" borderRadius="lg" placeholder="Min Amt" value={txFilters.min_amount} onChange={(e) => setTxFilters((p) => ({ ...p, min_amount: e.target.value, page: 1 }))} />
                        <Input type="number" size="xs" h="30px" w="110px" bg="white" borderRadius="lg" placeholder="Max Amt" value={txFilters.max_amount} onChange={(e) => setTxFilters((p) => ({ ...p, max_amount: e.target.value, page: 1 }))} />
                        <MigratePayDateRangePicker
                            size="xs"
                            h="30px"
                            minW="215px"
                            bg="white"
                            borderRadius="lg"
                            align="left"
                            placeholder="Transaction Date Range"
                            preset={txFilters.date_from || txFilters.date_to ? 'custom' : 'all'}
                            dateFrom={txFilters.date_from}
                            dateTo={txFilters.date_to}
                            presets={[
                                { id: 'today', label: 'Today' },
                                { id: 'yesterday', label: 'Yesterday' },
                                { id: 'last_7_days', label: 'Last 7 Days' },
                                { id: 'last_30_days', label: 'Last 30 Days' },
                                { id: 'this_month', label: 'This Month' },
                                { id: 'last_month', label: 'Last Month' },
                                { id: 'this_quarter', label: 'This Quarter' },
                                { id: 'this_year', label: 'This Year' },
                                { id: 'all', label: 'All Dates' },
                                { id: 'custom', label: 'Custom Range' },
                            ]}
                            onApply={({ preset, dateFrom: f, dateTo: t }) => {
                                setTxFilters((p) => ({
                                    ...p,
                                    date_from: preset === 'all' ? '' : f,
                                    date_to: preset === 'all' ? '' : t,
                                    page: 1,
                                }));
                            }}
                            onClear={() => setTxFilters((p) => ({ ...p, date_from: '', date_to: '', page: 1 }))}
                        />
                    </Flex>
                )}

                {loadingTx ? (
                    <Flex py={12} justify="center"><Spinner size="sm" color="#2563EB" /></Flex>
                ) : txRows.length === 0 ? (
                    <Flex py={12} direction="column" align="center" gap={2} textAlign="center">
                        <FileTextIcon size={28} color="#94A3B8" />
                        <Text fontSize="13.5px" fontWeight="700" color="#475467">No ledger transactions match the current filters</Text>
                        <Text fontSize="12px" color="#94A3B8">Ledger events populate automatically from deposits, withdrawals, escrow holds, releases, fees, and adjustments.</Text>
                    </Flex>
                ) : (
                    <Box overflowX="auto">
                        <Table.Root size="sm">
                            <Table.Header bg="#F8FAFC">
                                <Table.Row>
                                    <Table.ColumnHeader py={3} px={3} fontSize="11px">TXN ID</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={3} fontSize="11px">Date &amp; Time</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={3} fontSize="11px">User</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={3} fontSize="11px">Type</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={3} fontSize="11px">Description</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={3} fontSize="11px" textAlign="right">Debit</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={3} fontSize="11px" textAlign="right">Credit</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={3} fontSize="11px" textAlign="right">Balance</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={3} fontSize="11px">Status</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={3} fontSize="11px" textAlign="right">Action</Table.ColumnHeader>
                                </Table.Row>
                            </Table.Header>
                            <Table.Body>
                                {txRows.map((tx) => (
                                    <Table.Row key={tx.id} _hover={{ bg: '#F8FAFC' }}>
                                        <Table.Cell py={3} px={3} fontSize="12px" fontWeight="800" color="#1D4ED8">{tx.txn_code}</Table.Cell>
                                        <Table.Cell py={3} px={3} fontSize="11.5px" color="#64748B" whiteSpace="nowrap">{formatDateTime(tx.date_time)}</Table.Cell>
                                        <Table.Cell py={3} px={3} fontSize="12px" fontWeight="700">{tx.user_name}</Table.Cell>
                                        <Table.Cell py={3} px={3}>
                                            <Badge bg={tx.direction === 'credit' ? '#ECFDF3' : '#EFF6FF'} color={tx.direction === 'credit' ? '#027A48' : '#1D4ED8'} borderRadius="full" px={2} fontSize="10.5px">
                                                {tx.type}
                                            </Badge>
                                        </Table.Cell>
                                        <Table.Cell py={3} px={3} fontSize="12px" maxW="240px" truncate>{tx.description}</Table.Cell>
                                        <Table.Cell py={3} px={3} textAlign="right" fontSize="12px" fontWeight="700" color="#DC2626">
                                            {Number(tx.debit) > 0 ? `-${formatMoney(tx.debit)}` : '—'}
                                        </Table.Cell>
                                        <Table.Cell py={3} px={3} textAlign="right" fontSize="12px" fontWeight="700" color="#059669">
                                            {Number(tx.credit) > 0 ? `+${formatMoney(tx.credit)}` : '—'}
                                        </Table.Cell>
                                        <Table.Cell py={3} px={3} textAlign="right" fontSize="12px" fontWeight="800">{formatMoney(tx.balance_after)}</Table.Cell>
                                        <Table.Cell py={3} px={3}>
                                            <Badge bg="#ECFDF3" color="#027A48" borderRadius="full" px={2} fontSize="10px">● Posted</Badge>
                                        </Table.Cell>
                                        <Table.Cell py={3} px={3} textAlign="right">
                                            <Button size="xs" variant="outline" borderRadius="lg" onClick={() => handleOpenTxDetail(tx.id)}>View</Button>
                                        </Table.Cell>
                                    </Table.Row>
                                ))}
                            </Table.Body>
                        </Table.Root>
                    </Box>
                )}

                {txPagination.last_page > 1 && (
                    <Flex px={4} py={3} borderTopWidth="1px" borderColor="#F1F5F9" justify="space-between" align="center">
                        <Text fontSize="12px" color="#64748B">Page {txPagination.current_page} of {txPagination.last_page}</Text>
                        <HStack gap={1.5}>
                            <Button size="xs" variant="outline" disabled={txFilters.page <= 1} onClick={() => setTxFilters((p) => ({ ...p, page: p.page - 1 }))}>Prev</Button>
                            <Button size="xs" variant="outline" disabled={txFilters.page >= txPagination.last_page} onClick={() => setTxFilters((p) => ({ ...p, page: p.page + 1 }))}>Next</Button>
                        </HStack>
                    </Flex>
                )}
            </Box>

            {/* TRANSACTION BREAKDOWN MODAL */}
            {txDetail && (
                <Portal>
                    <Flex position="fixed" inset={0} bg="blackAlpha.600" zIndex={1400} align="center" justify="center" p={4}>
                        <Box bg="white" borderRadius="2xl" maxW="640px" w="full" p={6} boxShadow="2xl" maxH="88vh" overflowY="auto">
                            <Flex justify="space-between" align="center" mb={4}>
                                <Text fontSize="16px" fontWeight="900">Transaction Detail — TXN-{String(txDetail.transaction.id).padStart(6, '0')}</Text>
                                <Button size="xs" variant="ghost" onClick={() => setTxDetail(null)}><CloseIcon size={16} /></Button>
                            </Flex>
                            <VStack align="stretch" gap={2.5} bg="#F8FAFC" p={4} borderRadius="xl" fontSize="12.5px" mb={4}>
                                <Flex justify="space-between"><Text color="#64748B">User:</Text><Text fontWeight="800">{txDetail.transaction.user?.name} ({txDetail.transaction.user?.email})</Text></Flex>
                                <Flex justify="space-between"><Text color="#64748B">Event Type:</Text><Badge>{txDetail.transaction.type}</Badge></Flex>
                                <Flex justify="space-between"><Text color="#64748B">Amount:</Text><Text fontWeight="900">{formatMoney(txDetail.transaction.amount)}</Text></Flex>
                                <Flex justify="space-between"><Text color="#64748B">Balance Before → After:</Text><Text fontWeight="700">{formatMoney(txDetail.transaction.balance_before)} → {formatMoney(txDetail.transaction.balance_after)}</Text></Flex>
                                <Flex justify="space-between"><Text color="#64748B">Timestamp:</Text><Text>{formatDateTime(txDetail.transaction.created_at)}</Text></Flex>
                                <Box><Text color="#64748B" fontSize="11px">Description</Text><Text fontWeight="600">{txDetail.transaction.description}</Text></Box>
                            </VStack>
                            {txDetail.related_txns?.length > 1 && (
                                <Box>
                                    <Text fontSize="12.5px" fontWeight="800" mb={2}>Related Ledger Entries for Reference</Text>
                                    <VStack align="stretch" gap={1.5}>
                                        {txDetail.related_txns.map((rt) => (
                                            <Flex key={rt.id} justify="space-between" px={3} py={2} borderWidth="1px" borderColor="#E2E8F0" borderRadius="lg" fontSize="12px">
                                                <Text fontWeight="700">TXN-{String(rt.id).padStart(6, '0')} · {rt.user?.name} ({rt.type})</Text>
                                                <Text fontWeight="800">{formatMoney(rt.amount)}</Text>
                                            </Flex>
                                        ))}
                                    </VStack>
                                </Box>
                            )}
                        </Box>
                    </Flex>
                </Portal>
            )}

            {/* RECONCILIATION AUDIT MODAL */}
            {reconciliationModal && (
                <Portal>
                    <Flex position="fixed" inset={0} bg="blackAlpha.600" zIndex={1400} align="center" justify="center" p={4}>
                        <Box bg="white" borderRadius="2xl" maxW="760px" w="full" maxH="90vh" overflowY="auto" p={6} boxShadow="2xl">
                            <Flex justify="space-between" align="center" mb={4}>
                                <Box>
                                    <Text fontSize="17px" fontWeight="900">Double-Entry Financial Reconciliation Audit</Text>
                                    <Text fontSize="12px" color="#64748B">Verifies wallet liability totals, escrow locks, withdrawal holds, and duplicate references.</Text>
                                </Box>
                                <Button size="xs" variant="ghost" onClick={() => setReconciliationModal(false)}><CloseIcon size={16} /></Button>
                            </Flex>

                            {loadingRecon ? (
                                <Flex py={12} justify="center"><Spinner size="md" color="#2563EB" /></Flex>
                            ) : reconciliation && (
                                <VStack align="stretch" gap={4}>
                                    <Flex p={4} borderRadius="xl" bg={reconciliation.is_balanced ? '#ECFDF3' : '#FEF2F2'} borderWidth="1px" borderColor={reconciliation.is_balanced ? '#ABEFC6' : '#FECACA'} justify="space-between" align="center">
                                        <HStack gap={3}>
                                            <CheckCircleIcon size={24} color={reconciliation.is_balanced ? '#059669' : '#DC2626'} />
                                            <Box>
                                                <Text fontSize="15px" fontWeight="900" color={reconciliation.is_balanced ? '#065F46' : '#991B1B'}>
                                                    {reconciliation.status}
                                                </Text>
                                                <Text fontSize="12px" color="#475467">Anomalies detected: {reconciliation.anomaly_count} · Checked at {formatDateTime(reconciliation.checked_at)}</Text>
                                            </Box>
                                        </HStack>
                                        <Badge colorScheme={reconciliation.is_balanced ? 'green' : 'red'} fontSize="11px" px={3} py={1} borderRadius="full">
                                            Drift: {formatMoney(reconciliation.wallet_ledger_diff)}
                                        </Badge>
                                    </Flex>

                                    <SimpleGrid columns={{ base: 2, sm: 4 }} gap={3}>
                                        <Box p={3} bg="#F8FAFC" borderRadius="xl"><Text fontSize="11px" color="#64748B">Opening Balance</Text><Text fontWeight="900">{formatMoney(reconciliation.opening_balance)}</Text></Box>
                                        <Box p={3} bg="#F8FAFC" borderRadius="xl"><Text fontSize="11px" color="#64748B">Period Credits</Text><Text fontWeight="900" color="#059669">+{formatMoney(reconciliation.period_credits)}</Text></Box>
                                        <Box p={3} bg="#F8FAFC" borderRadius="xl"><Text fontSize="11px" color="#64748B">Period Debits</Text><Text fontWeight="900" color="#DC2626">-{formatMoney(reconciliation.period_debits)}</Text></Box>
                                        <Box p={3} bg="#F8FAFC" borderRadius="xl"><Text fontSize="11px" color="#64748B">Closing Balance</Text><Text fontWeight="900">{formatMoney(reconciliation.closing_balance)}</Text></Box>
                                    </SimpleGrid>

                                    {reconciliation.wallet_discrepancies?.length > 0 && (
                                        <Box borderWidth="1px" borderColor="#FECACA" borderRadius="xl" p={3}>
                                            <Text fontSize="12.5px" fontWeight="800" color="#B91C1C" mb={2}>Wallet Liability Drift Accounts</Text>
                                            {reconciliation.wallet_discrepancies.map((d) => (
                                                <Flex key={d.user_id} justify="space-between" fontSize="12px" py={1}>
                                                    <Text>{d.user_name} ({d.user_uid})</Text>
                                                    <Text fontWeight="800">Wallet {formatMoney(d.wallet_balance)} vs Ledger {formatMoney(d.ledger_net)} (Drift {formatMoney(d.drift)})</Text>
                                                </Flex>
                                            ))}
                                        </Box>
                                    )}
                                </VStack>
                            )}
                        </Box>
                    </Flex>
                </Portal>
            )}

            {/* DETAILED PROFIT & LOSS + DEPOSITS/WITHDRAWALS MODAL */}
            {reportModalOpen && overview && (
                <Portal>
                    <Flex position="fixed" inset={0} bg="blackAlpha.600" zIndex={1400} align="center" justify="center" p={4}>
                        <Box bg="white" borderRadius="2xl" maxW="820px" w="full" maxH="90vh" overflowY="auto" p={6} boxShadow="2xl">
                            <Flex justify="space-between" align="center" mb={4}>
                                <Box>
                                    <Text fontSize="17px" fontWeight="900">Detailed Profit &amp; Loss Statement — {overview.window.label}</Text>
                                    <Text fontSize="12px" color="#64748B">Authoritative revenue vs operating expenses &amp; settlement breakdown</Text>
                                </Box>
                                <Button size="xs" variant="ghost" onClick={() => setReportModalOpen(false)}><CloseIcon size={16} /></Button>
                            </Flex>

                            <SimpleGrid columns={{ base: 1, md: 2 }} gap={4} mb={4}>
                                <Box borderWidth="1px" borderColor="#DBEAFE" borderRadius="xl" p={4}>
                                    <Text fontSize="13px" fontWeight="800" color="#1E3A8A" mb={2.5}>Revenue Categories</Text>
                                    <VStack align="stretch" gap={2} fontSize="12.5px">
                                        <Flex justify="space-between"><Text>Deal Commission Revenue</Text><Text fontWeight="700">{formatMoney(overview.profit_loss.revenue_breakdown.deal_commissions)}</Text></Flex>
                                        <Flex justify="space-between"><Text>Deposit Gateway Fees</Text><Text fontWeight="700">{formatMoney(overview.profit_loss.revenue_breakdown.deposit_fees)}</Text></Flex>
                                        <Flex justify="space-between"><Text>Withdrawal Charges</Text><Text fontWeight="700">{formatMoney(overview.profit_loss.revenue_breakdown.withdrawal_fees)}</Text></Flex>
                                        <Flex justify="space-between" pt={2} borderTopWidth="1px" fontWeight="900"><Text>Gross Revenue</Text><Text color="#059669">{formatMoney(overview.profit_loss.revenue_breakdown.gross_revenue)}</Text></Flex>
                                    </VStack>
                                </Box>

                                <Box borderWidth="1px" borderColor="#E9D5FF" borderRadius="xl" p={4}>
                                    <Text fontSize="13px" fontWeight="800" color="#581C87" mb={2.5}>Operating Expense Categories</Text>
                                    <VStack align="stretch" gap={1.5} fontSize="12px">
                                        {overview.profit_loss.expenses_by_category.map((ec) => (
                                            <Flex key={ec.category} justify="space-between"><Text>{ec.label}</Text><Text fontWeight="700">{formatMoney(ec.amount)}</Text></Flex>
                                        ))}
                                        <Flex justify="space-between" pt={2} borderTopWidth="1px" fontWeight="900"><Text>Total Posted Expenses</Text><Text color="#DC2626">-{formatMoney(overview.profit_loss.total_expenses)}</Text></Flex>
                                    </VStack>
                                </Box>
                            </SimpleGrid>

                            <Flex p={4} borderRadius="xl" bg="#F8FAFC" borderWidth="1px" borderColor="#CBD5E1" justify="space-between" align="center" mb={4}>
                                <Text fontSize="14px" fontWeight="900">Net Platform Profit / Loss ({overview.financial_health.status})</Text>
                                <Text fontSize="20px" fontWeight="900" color={overview.profit_loss.net_profit >= 0 ? '#059669' : '#DC2626'}>
                                    {formatMoney(overview.profit_loss.net_profit)}
                                </Text>
                            </Flex>

                            <Flex justify="flex-end" gap={2}>
                                <Button size="sm" bg="#10B981" color="white" borderRadius="xl" onClick={() => handleDownloadExport('excel')}>Download 10-Sheet Excel</Button>
                                <Button size="sm" bg="#7C3AED" color="white" borderRadius="xl" onClick={() => handleDownloadExport('pdf')}>Download A4 PDF</Button>
                            </Flex>
                        </Box>
                    </Flex>
                </Portal>
            )}

            {/* EXPENSE MANAGEMENT WORKSPACE MODAL */}
            {expenseModalOpen && (
                <Portal>
                    <Flex position="fixed" inset={0} bg="blackAlpha.600" zIndex={1400} align="center" justify="center" p={4}>
                        <Box bg="white" borderRadius="2xl" maxW="940px" w="full" maxH="92vh" overflowY="auto" p={6} boxShadow="2xl">
                            <Flex justify="space-between" align="center" mb={4}>
                                <Box>
                                    <Text fontSize="17px" fontWeight="900">Platform Expense Management</Text>
                                    <Text fontSize="12px" color="#64748B">Record, categorize, attach receipts, filter, or safely reverse operating expenses.</Text>
                                </Box>
                                <HStack gap={2}>
                                    <Button
                                        size="xs"
                                        variant="outline"
                                        onClick={() => {
                                            exportRowsToCsv(
                                                'migratepay-expenses.csv',
                                                ['Ref', 'Date', 'Category', 'Title', 'Amount', 'Status', 'Created By'],
                                                expenses.map((e) => [e.expense_ref, e.expense_date, e.category, e.title, e.amount, e.status, e.creator?.name || 'Admin'])
                                            );
                                        }}
                                    >
                                        Export CSV
                                    </Button>
                                    <Button size="xs" variant="ghost" onClick={() => setExpenseModalOpen(false)}><CloseIcon size={16} /></Button>
                                </HStack>
                            </Flex>

                            {/* Add / Edit Expense Form */}
                            <Box bg="#F8FAFC" borderRadius="xl" borderWidth="1px" borderColor="#E2E8F0" p={4} mb={4}>
                                <Text fontSize="13px" fontWeight="800" mb={2.5}>{expenseForm.id ? 'Update Expense Record' : 'Record New Platform Expense'}</Text>
                                <SimpleGrid columns={{ base: 1, sm: 4 }} gap={2.5} mb={2.5}>
                                    <Input size="sm" bg="white" borderRadius="lg" placeholder="Expense Title *" value={expenseForm.title} onChange={(e) => setExpenseForm((p) => ({ ...p, title: e.target.value }))} />
                                    <Box as="select" h="34px" px={2} bg="white" borderWidth="1px" borderColor="#CBD5E1" borderRadius="lg" fontSize="12px" value={expenseForm.category} onChange={(e) => setExpenseForm((p) => ({ ...p, category: e.target.value }))}>
                                        {Object.entries(EXPENSE_CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                                    </Box>
                                    <Input type="number" step="0.01" size="sm" bg="white" borderRadius="lg" placeholder="Amount (BDT) *" value={expenseForm.amount} onChange={(e) => setExpenseForm((p) => ({ ...p, amount: e.target.value }))} />
                                    <MigratePayDatePicker
                                        size="sm"
                                        h="34px"
                                        bg="white"
                                        borderRadius="lg"
                                        maxDate={getTodayString()}
                                        clearable={false}
                                        placeholder="Expense date"
                                        value={expenseForm.expense_date}
                                        onChange={(val) => setExpenseForm((p) => ({ ...p, expense_date: val }))}
                                    />
                                </SimpleGrid>
                                <SimpleGrid columns={{ base: 1, sm: 2 }} gap={2.5} mb={2.5}>
                                    <Input size="sm" bg="white" borderRadius="lg" placeholder="Description" value={expenseForm.description} onChange={(e) => setExpenseForm((p) => ({ ...p, description: e.target.value }))} />
                                    <Input size="sm" bg="white" borderRadius="lg" placeholder="Internal Audit Notes" value={expenseForm.internal_notes} onChange={(e) => setExpenseForm((p) => ({ ...p, internal_notes: e.target.value }))} />
                                </SimpleGrid>
                                <Flex justify="space-between" align="center" flexWrap="wrap" gap={2}>
                                    <HStack gap={2}>
                                        <input ref={receiptInputRef} type="file" accept="image/*,.pdf" style={{ display: 'none' }} onChange={(e) => setExpenseForm((p) => ({ ...p, receiptFile: e.target.files?.[0] || null }))} />
                                        <Button size="xs" variant="outline" bg="white" onClick={() => receiptInputRef.current?.click()}>
                                            {expenseForm.receiptFile ? `Receipt: ${expenseForm.receiptFile.name}` : 'Attach Receipt (Optional)'}
                                        </Button>
                                    </HStack>
                                    <HStack gap={2}>
                                        {expenseForm.id && (
                                            <Button size="xs" variant="ghost" onClick={() => setExpenseForm({ id: null, title: '', category: 'operational', amount: '', expense_date: new Date().toISOString().slice(0, 10), description: '', internal_notes: '', receiptFile: null })}>Cancel Edit</Button>
                                        )}
                                        <Button size="xs" bg="#155EEF" color="white" borderRadius="lg" px={4} disabled={savingExpense} onClick={handleSaveExpense}>
                                            {savingExpense ? 'Saving...' : expenseForm.id ? 'Update Expense' : 'Record Expense'}
                                        </Button>
                                    </HStack>
                                </Flex>
                            </Box>

                            <Flex justify="space-between" align="center" mb={2.5}>
                                <Text fontSize="13px" fontWeight="800">Recorded Expenses ({expenses.length})</Text>
                                <Box as="select" h="30px" px={2} borderWidth="1px" borderColor="#CBD5E1" borderRadius="lg" fontSize="12px" value={expenseFilterCat} onChange={(e) => setExpenseFilterCat(e.target.value)}>
                                    <option value="all">All Categories</option>
                                    {Object.entries(EXPENSE_CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                                </Box>
                            </Flex>

                            {loadingExpenses ? (
                                <Flex py={8} justify="center"><Spinner size="sm" /></Flex>
                            ) : (
                                <Box borderWidth="1px" borderColor="#E2E8F0" borderRadius="xl" overflowX="auto" maxH="280px" overflowY="auto">
                                    <Table.Root size="sm">
                                        <Table.Header bg="#F8FAFC">
                                            <Table.Row>
                                                <Table.ColumnHeader py={2} px={3} fontSize="11px">Ref</Table.ColumnHeader>
                                                <Table.ColumnHeader py={2} px={3} fontSize="11px">Date</Table.ColumnHeader>
                                                <Table.ColumnHeader py={2} px={3} fontSize="11px">Title &amp; Category</Table.ColumnHeader>
                                                <Table.ColumnHeader py={2} px={3} fontSize="11px" textAlign="right">Amount</Table.ColumnHeader>
                                                <Table.ColumnHeader py={2} px={3} fontSize="11px">Status</Table.ColumnHeader>
                                                <Table.ColumnHeader py={2} px={3} fontSize="11px" textAlign="right">Actions</Table.ColumnHeader>
                                            </Table.Row>
                                        </Table.Header>
                                        <Table.Body>
                                            {expenses.length === 0 ? (
                                                <Table.Row><Table.Cell colSpan={6} py={6} textAlign="center" fontSize="12px" color="#94A3B8">No expenses recorded yet.</Table.Cell></Table.Row>
                                            ) : expenses.map((ex) => (
                                                <Table.Row key={ex.id}>
                                                    <Table.Cell py={2} px={3} fontSize="11.5px" fontWeight="800">{ex.expense_ref}</Table.Cell>
                                                    <Table.Cell py={2} px={3} fontSize="11.5px">{String(ex.expense_date).slice(0, 10)}</Table.Cell>
                                                    <Table.Cell py={2} px={3}>
                                                        <Text fontSize="12px" fontWeight="700">{ex.title}</Text>
                                                        <Text fontSize="10.5px" color="#64748B">{EXPENSE_CATEGORY_LABELS[ex.category] || ex.category}</Text>
                                                    </Table.Cell>
                                                    <Table.Cell py={2} px={3} textAlign="right" fontSize="12px" fontWeight="800">{formatMoney(ex.amount)}</Table.Cell>
                                                    <Table.Cell py={2} px={3}>
                                                        <Badge bg={ex.status === 'posted' ? '#ECFDF3' : '#FEF2F2'} color={ex.status === 'posted' ? '#027A48' : '#B91C1C'} borderRadius="full" px={2} fontSize="10px">
                                                            {ex.status}
                                                        </Badge>
                                                    </Table.Cell>
                                                    <Table.Cell py={2} px={3} textAlign="right">
                                                        {ex.status === 'posted' && (
                                                            <HStack justify="flex-end" gap={1}>
                                                                <Button size="xs" variant="outline" onClick={() => setExpenseForm({ id: ex.id, title: ex.title, category: ex.category, amount: String(ex.amount), expense_date: String(ex.expense_date).slice(0, 10), description: ex.description || '', internal_notes: ex.internal_notes || '', receiptFile: null })}>Edit</Button>
                                                                <Button size="xs" color="#DC2626" variant="outline" onClick={() => setReversingExpense(ex)}>Reverse</Button>
                                                            </HStack>
                                                        )}
                                                    </Table.Cell>
                                                </Table.Row>
                                            ))}
                                        </Table.Body>
                                    </Table.Root>
                                </Box>
                            )}

                            {reversingExpense && (
                                <Box mt={4} p={3.5} bg="#FEF2F2" borderRadius="xl" borderWidth="1px" borderColor="#FECACA">
                                    <Text fontSize="12.5px" fontWeight="800" color="#991B1B" mb={2}>Reverse Expense {reversingExpense.expense_ref}</Text>
                                    <HStack gap={2}>
                                        <Input size="sm" bg="white" placeholder="Audit reason for reversal *" value={reversalReason} onChange={(e) => setReversalReason(e.target.value)} />
                                        <Button size="sm" bg="#DC2626" color="white" onClick={handleConfirmReverseExpense}>Confirm Reversal</Button>
                                        <Button size="sm" variant="ghost" onClick={() => setReversingExpense(null)}>Cancel</Button>
                                    </HStack>
                                </Box>
                            )}
                        </Box>
                    </Flex>
                </Portal>
            )}
        </VStack>
    );
};
