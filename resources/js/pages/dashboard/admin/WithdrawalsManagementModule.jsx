import React, { useState, useEffect, useCallback, useMemo } from 'react';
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
import { MigratePayDateRangePicker } from '../../../components/common/MigratePayCalendar';
import {
    AdminHeroBanner,
    AdminKpiCard,
    StatusPill,
    UserAvatarBadge,
    formatMoney,
    formatDateTime,
    formatRelativeTime,
    exportRowsToCsv,
} from '../../../components/admin/AdminUiPrimitives';
import {
    WithdrawalIcon,
    ClockIcon,
    CheckCircleIcon,
    CloseIcon,
    WalletIcon,
    AnalyticsIcon,
    DownloadIcon,
    ShieldIcon,
} from '../../../components/common/Icons';

const WithdrawalHeroSvg = () => (
    <svg width="96" height="72" viewBox="0 0 96 72" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="12" y="16" width="60" height="44" rx="12" fill="#3B82F6" stroke="#93C5FD" strokeWidth="1.5" />
        <rect x="12" y="16" width="60" height="14" rx="8" fill="#1D4ED8" />
        <rect x="46" y="34" width="28" height="14" rx="7" fill="#60A5FA" stroke="#DBEAFE" strokeWidth="1.5" />
        <circle cx="54" cy="41" r="3" fill="#FFFFFF" />
        <circle cx="67" cy="20" r="12" fill="#FBBF24" stroke="#FEF08A" strokeWidth="2" />
        <path d="M67 25V15M63 19L67 15L71 19" stroke="#1E3A8A" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);

const MethodPill = ({ details, type }) => {
    const label = details?.provider_label || (type === 'mobile' ? 'Mobile Wallet' : 'Bank Transfer');
    const l = label.toLowerCase();
    const color = l.includes('bkash')
        ? '#E2136E'
        : l.includes('nagad')
            ? '#F05A28'
            : l.includes('rocket')
                ? '#8C3494'
                : '#1D4ED8';
    return (
        <HStack gap={1.5}>
            <Box w="8px" h="8px" borderRadius="full" bg={color} flexShrink={0} />
            <Text fontSize="xs" fontWeight="700" color="#101828">{label}</Text>
        </HStack>
    );
};

export const WithdrawalsManagementModule = ({ onNavigate }) => {
    const [withdrawals, setWithdrawals] = useState([]);
    const [summary, setSummary] = useState({
        total_requests: 0,
        pending_count: 0,
        approved_count: 0,
        processing_count: 0,
        completed_count: 0,
        rejected_count: 0,
        failed_count: 0,
        total_paid_amount: '0.00',
        pending_amount: '0.00',
        methods: [],
        recent_activity: [],
    });
    const [loading, setLoading] = useState(true);

    // Filters
    const [search, setSearch] = useState('');
    const [methodFilter, setMethodFilter] = useState('all');
    const [statusFilter, setStatusFilter] = useState('all');
    const [requestIdFilter, setRequestIdFilter] = useState('');
    const [minAmount, setMinAmount] = useState('');
    const [maxAmount, setMaxAmount] = useState('');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [highValueOnly, setHighValueOnly] = useState(false);
    const [flaggedOnly, setFlaggedOnly] = useState(false);
    const [sortBy, setSortBy] = useState('newest');
    const [showMoreFilters, setShowMoreFilters] = useState(false);

    // Pagination
    const [page, setPage] = useState(1);
    const pageSize = 10;

    // Active Drawer/Modal State
    const [activeWdr, setActiveWdr] = useState(null);
    const [revealedDetails, setRevealedDetails] = useState(null);
    const [adminNote, setAdminNote] = useState('');
    const [decisionMessage, setDecisionMessage] = useState('');
    const [payoutReference, setPayoutReference] = useState('');
    const [checklist, setChecklist] = useState({
        recipient_verified: false,
        amount_verified: false,
        reference_recorded: false,
        payment_confirmed: false,
    });
    const [submitting, setSubmitting] = useState(false);

    const fetchWithdrawals = useCallback(async () => {
        setLoading(true);
        try {
            const res = await adminApi.getWithdrawals({
                search: search.trim() || undefined,
                method: methodFilter !== 'all' ? methodFilter : undefined,
                status: statusFilter !== 'all' ? statusFilter : undefined,
                request_id: requestIdFilter.trim() || undefined,
                min_amount: minAmount || undefined,
                max_amount: maxAmount || undefined,
                date_from: dateFrom || undefined,
                date_to: dateTo || undefined,
                high_value: highValueOnly ? 1 : undefined,
                flagged: flaggedOnly ? 1 : undefined,
                sort: sortBy,
            });
            setWithdrawals(res.withdrawals || []);
            if (res.summary) setSummary(res.summary);
            setPage(1);
        } catch (err) {
            toaster.error({
                title: 'Load Failed',
                description: err?.response?.data?.message || 'Unable to load withdrawal queue.',
            });
        } finally {
            setLoading(false);
        }
    }, [search, methodFilter, statusFilter, requestIdFilter, minAmount, maxAmount, dateFrom, dateTo, highValueOnly, flaggedOnly, sortBy]);

    useEffect(() => {
        fetchWithdrawals();
    }, [fetchWithdrawals]);

    const openDrawer = async (wdr) => {
        setActiveWdr(wdr);
        setRevealedDetails(null);
        setAdminNote(wdr.admin_note || '');
        setDecisionMessage(wdr.decision_message || '');
        setPayoutReference(wdr.payout_reference || '');
        setChecklist({
            recipient_verified: Boolean(wdr.verification_checklist?.recipient_verified),
            amount_verified: Boolean(wdr.verification_checklist?.amount_verified),
            reference_recorded: Boolean(wdr.verification_checklist?.reference_recorded),
            payment_confirmed: Boolean(wdr.verification_checklist?.payment_confirmed),
        });
        try {
            const res = await adminApi.getWithdrawalDetail(wdr.id, false);
            if (res.withdrawal) setActiveWdr(res.withdrawal);
        } catch {
            // Keep existing row data cleanly
        }
    };

    const handleRevealRecipient = async () => {
        if (!activeWdr) return;
        try {
            const res = await adminApi.getWithdrawalDetail(activeWdr.id, true);
            if (res.withdrawal) {
                setActiveWdr(res.withdrawal);
                setRevealedDetails(res.withdrawal.recipient_details);
                toaster.info({ title: 'Recipient Revealed', description: 'Access recorded in platform audit log.' });
            }
        } catch (err) {
            toaster.error({ title: 'Access Denied', description: err?.response?.data?.message || 'Insufficient permissions to reveal account details.' });
        }
    };

    const handleApprove = async () => {
        if (!activeWdr) return;
        setSubmitting(true);
        try {
            const res = await adminApi.approveWithdrawal(activeWdr.id, adminNote.trim(), decisionMessage.trim());
            toaster.success({ title: 'Withdrawal Approved', description: `${activeWdr.reference_id} queued for payout.` });
            setActiveWdr(res.withdrawal);
            fetchWithdrawals();
        } catch (err) {
            toaster.error({ title: 'Action Failed', description: err?.response?.data?.message || 'Unable to approve withdrawal.' });
        } finally {
            setSubmitting(false);
        }
    };

    const handleMarkProcessing = async () => {
        if (!activeWdr) return;
        setSubmitting(true);
        try {
            const res = await adminApi.processWithdrawal(activeWdr.id, {
                payout_reference: payoutReference.trim() || undefined,
                admin_note: adminNote.trim() || undefined,
                decision_message: decisionMessage.trim() || undefined,
            });
            toaster.success({ title: 'Payout Processing', description: `${activeWdr.reference_id} marked as Processing.` });
            setActiveWdr(res.withdrawal);
            fetchWithdrawals();
        } catch (err) {
            toaster.error({ title: 'Action Failed', description: err?.response?.data?.message || 'Unable to move withdrawal to Processing.' });
        } finally {
            setSubmitting(false);
        }
    };

    const checklistComplete =
        checklist.recipient_verified &&
        checklist.amount_verified &&
        checklist.reference_recorded &&
        checklist.payment_confirmed &&
        payoutReference.trim().length >= 2;

    const handleComplete = async () => {
        if (!activeWdr) return;
        if (!payoutReference.trim()) {
            toaster.error({ title: 'Reference Required', description: 'Enter the payout transaction reference before completing.' });
            return;
        }
        if (!checklistComplete) {
            toaster.error({ title: 'Checklist Incomplete', description: 'Confirm all 4 payout verification items before marking Completed.' });
            return;
        }
        setSubmitting(true);
        try {
            const res = await adminApi.completeWithdrawal(activeWdr.id, {
                payout_reference: payoutReference.trim(),
                verification_checklist: checklist,
                admin_note: adminNote.trim() || undefined,
                decision_message: decisionMessage.trim() || undefined,
            });
            toaster.success({ title: 'Payout Completed', description: `${activeWdr.reference_id} marked Completed.` });
            setActiveWdr(res.withdrawal);
            fetchWithdrawals();
        } catch (err) {
            toaster.error({ title: 'Completion Failed', description: err?.response?.data?.message || 'Unable to complete withdrawal.' });
        } finally {
            setSubmitting(false);
        }
    };

    const handleReject = async () => {
        if (!activeWdr) return;
        if (!adminNote.trim()) {
            toaster.error({ title: 'Reason Required', description: 'Enter a clear rejection reason before rejecting and refunding.' });
            return;
        }
        setSubmitting(true);
        try {
            const res = await adminApi.rejectWithdrawal(activeWdr.id, adminNote.trim(), decisionMessage.trim());
            toaster.success({ title: 'Withdrawal Rejected & Refunded', description: `${activeWdr.reference_id} refunded to wallet once.` });
            setActiveWdr(res.withdrawal);
            fetchWithdrawals();
        } catch (err) {
            toaster.error({ title: 'Rejection Failed', description: err?.response?.data?.message || 'Unable to reject withdrawal.' });
        } finally {
            setSubmitting(false);
        }
    };

    const handleMarkFailed = async () => {
        if (!activeWdr) return;
        if (!adminNote.trim()) {
            toaster.error({ title: 'Failure Reason Required', description: 'Enter the failure reason in Admin Notes to refund funds safely.' });
            return;
        }
        setSubmitting(true);
        try {
            const res = await adminApi.failWithdrawal(activeWdr.id, adminNote.trim(), decisionMessage.trim());
            toaster.success({ title: 'Marked Failed & Refunded', description: `${activeWdr.reference_id} funds returned to user wallet.` });
            setActiveWdr(res.withdrawal);
            fetchWithdrawals();
        } catch (err) {
            toaster.error({ title: 'Update Failed', description: err?.response?.data?.message || 'Unable to mark withdrawal failed.' });
        } finally {
            setSubmitting(false);
        }
    };

    const handleResetFilters = () => {
        setSearch('');
        setMethodFilter('all');
        setStatusFilter('all');
        setRequestIdFilter('');
        setMinAmount('');
        setMaxAmount('');
        setDateFrom('');
        setDateTo('');
        setHighValueOnly(false);
        setFlaggedOnly(false);
        setSortBy('newest');
    };

    const handleExportCsv = () => {
        const headers = ['Request ID', 'User', 'Available Balance', 'Requested Amount', 'Method', 'Recipient (Masked)', 'Fee', 'Net Amount', 'Date', 'Status'];
        const rows = withdrawals.map((w) => [
            w.reference_id,
            w.user?.name || '—',
            w.user?.wallet_balance ?? '0.00',
            w.amount,
            w.recipient_details?.provider_label || w.type,
            w.recipient_details?.masked_account || '—',
            w.fee,
            w.net_amount,
            formatDateTime(w.created_at),
            w.status,
        ]);
        exportRowsToCsv(`migratepay-withdrawals-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
        toaster.success({ title: 'Exported', description: `${rows.length} withdrawal row(s) exported.` });
    };

    const totalPages = Math.max(1, Math.ceil(withdrawals.length / pageSize));
    const pagedWithdrawals = useMemo(() => {
        const start = (page - 1) * pageSize;
        return withdrawals.slice(start, start + pageSize);
    }, [withdrawals, page]);

    const formatStatusLabel = (status) => {
        if (status === 'pending') return 'Pending Review';
        return String(status || '').replace(/\b\w/g, (m) => m.toUpperCase());
    };

    return (
        <Box maxW="1440px" mx="auto" spaceY={5}>
            {/* 1. Blue Wallet Hero Banner */}
            <AdminHeroBanner
                illustration={<WithdrawalHeroSvg />}
                title="Withdrawal Management Center"
                subtitle="Review withdrawal requests, verify masked recipient payout details, and execute multi-stage disbursements."
                actions={
                    <Button
                        bg="white"
                        color="#155EEF"
                        fontWeight="800"
                        fontSize="sm"
                        px={5}
                        h="42px"
                        borderRadius="xl"
                        boxShadow="0 4px 12px rgba(15, 23, 42, 0.14)"
                        _hover={{ bg: '#F8FAFC' }}
                        onClick={fetchWithdrawals}
                    >
                        ↻ Refresh
                    </Button>
                }
            />

            {/* 2. Six Authoritative KPI Cards */}
            <SimpleGrid columns={{ base: 2, md: 3, xl: 6 }} gap={3.5}>
                <AdminKpiCard
                    stacked
                    label="Total Requests"
                    value={summary.total_requests}
                    icon={<WithdrawalIcon size={18} />}
                    iconBg="#155EEF"
                    gradient="linear-gradient(145deg, #EFF6FF 0%, #FFFFFF 84%)"
                    borderColor="#DBEAFE"
                    waveColor="#3B82F6"
                    onClick={() => setStatusFilter('all')}
                />
                <AdminKpiCard
                    stacked
                    label="Pending Review"
                    value={summary.pending_count}
                    subLabel={summary.approved_count + summary.processing_count > 0 ? `${summary.approved_count + summary.processing_count} in payout` : null}
                    icon={<ClockIcon size={18} />}
                    iconBg="#F79009"
                    gradient="linear-gradient(145deg, #FFFAEB 0%, #FFFFFF 84%)"
                    borderColor="#FEDF89"
                    waveColor="#F59E0B"
                    onClick={() => setStatusFilter('pending')}
                />
                <AdminKpiCard
                    stacked
                    label="Completed"
                    value={summary.completed_count}
                    icon={<CheckCircleIcon size={18} />}
                    iconBg="#12B76A"
                    gradient="linear-gradient(145deg, #ECFDF3 0%, #FFFFFF 84%)"
                    borderColor="#D1FADF"
                    waveColor="#10B981"
                    onClick={() => setStatusFilter('completed')}
                />
                <AdminKpiCard
                    stacked
                    label="Rejected / Failed"
                    value={(summary.rejected_count || 0) + (summary.failed_count || 0)}
                    icon={<CloseIcon size={18} />}
                    iconBg="#F04438"
                    gradient="linear-gradient(145deg, #FEF2F2 0%, #FFFFFF 84%)"
                    borderColor="#FECDCA"
                    waveColor="#EF4444"
                    onClick={() => setStatusFilter('rejected')}
                />
                <AdminKpiCard
                    stacked
                    label="Total Paid"
                    value={formatMoney(summary.total_paid_amount)}
                    icon={<WalletIcon size={18} />}
                    iconBg="#7C3AED"
                    gradient="linear-gradient(145deg, #F5F3FF 0%, #FFFFFF 84%)"
                    borderColor="#E9D5FF"
                    waveColor="#8B5CF6"
                />
                <AdminKpiCard
                    stacked
                    label="Pending Amount"
                    value={formatMoney(summary.pending_amount)}
                    icon={<ClockIcon size={18} />}
                    iconBg="#0284C7"
                    gradient="linear-gradient(145deg, #ECFEFF 0%, #FFFFFF 84%)"
                    borderColor="#A5F3FC"
                    waveColor="#06B6D4"
                />
            </SimpleGrid>

            {/* 3. Filter Bar & 11-Column Table */}
            <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={{ base: 4, md: 5 }} boxShadow="0 2px 12px rgba(15, 23, 42, 0.03)">
                <Flex direction={{ base: 'column', lg: 'row' }} gap={3} mb={showMoreFilters ? 4 : 5} align={{ lg: 'center' }} justify="space-between">
                    <HStack gap={2.5} flex="1" flexWrap="wrap">
                        <Input
                            flex="1"
                            minW="220px"
                            maxW={{ lg: '360px' }}
                            h="40px"
                            borderRadius="xl"
                            borderColor="#D0D5DD"
                            bg="#F8FAFC"
                            fontSize="sm"
                            placeholder="Search by username, request ID, or payout ref..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />

                        <select
                            aria-label="Filter withdrawal method"
                            value={methodFilter}
                            onChange={(e) => setMethodFilter(e.target.value)}
                            style={{ height: '40px', padding: '0 12px', borderRadius: '12px', border: '1px solid #D0D5DD', background: '#FFFFFF', fontSize: '13px', fontWeight: 600 }}
                        >
                            <option value="all">All Methods</option>
                            <option value="mobile">Mobile Wallets</option>
                            <option value="bank">Bank Transfers</option>
                            {(summary.methods || []).map((m) => (
                                <option key={m} value={m}>{m}</option>
                            ))}
                        </select>

                        <select
                            aria-label="Filter withdrawal status"
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            style={{ height: '40px', padding: '0 12px', borderRadius: '12px', border: '1px solid #D0D5DD', background: '#FFFFFF', fontSize: '13px', fontWeight: 600 }}
                        >
                            <option value="all">All Status</option>
                            <option value="pending">Pending Review</option>
                            <option value="approved">Approved</option>
                            <option value="processing">Processing</option>
                            <option value="completed">Completed</option>
                            <option value="rejected">Rejected</option>
                            <option value="failed">Failed</option>
                        </select>

                        <select
                            aria-label="Sort withdrawals"
                            value={sortBy}
                            onChange={(e) => setSortBy(e.target.value)}
                            style={{ height: '40px', padding: '0 12px', borderRadius: '12px', border: '1px solid #D0D5DD', background: '#FFFFFF', fontSize: '13px', fontWeight: 600 }}
                        >
                            <option value="newest">Newest First</option>
                            <option value="oldest">Oldest First</option>
                            <option value="highest">Highest Amount</option>
                            <option value="lowest">Lowest Amount</option>
                        </select>

                        <Button h="40px" px={5} bg="#155EEF" color="white" borderRadius="xl" fontWeight="700" fontSize="sm" onClick={fetchWithdrawals}>
                            Apply Filters
                        </Button>
                    </HStack>

                    <HStack gap={2}>
                        <Button size="sm" variant="ghost" color="#155EEF" fontWeight="700" onClick={() => setShowMoreFilters((v) => !v)}>
                            {showMoreFilters ? 'Less Filters ▲' : 'More Filters ⌄'}
                        </Button>
                        <Button size="sm" variant="ghost" color="#667085" onClick={handleResetFilters}>
                            Reset
                        </Button>
                    </HStack>
                </Flex>

                {showMoreFilters && (
                    <SimpleGrid columns={{ base: 1, sm: 2, md: 4 }} gap={3} p={4} mb={5} bg="#F8FAFC" borderRadius="xl" borderWidth="1px" borderColor="#E5EAF2">
                        <Box>
                            <Text fontSize="11px" fontWeight="700" color="#475467" mb={1}>Request ID</Text>
                            <Input size="sm" bg="white" borderRadius="lg" value={requestIdFilter} onChange={(e) => setRequestIdFilter(e.target.value)} placeholder="WDR-..." />
                        </Box>
                        <HStack gap={2}>
                            <Box flex="1">
                                <Text fontSize="11px" fontWeight="700" color="#475467" mb={1}>Min Amount</Text>
                                <Input size="sm" type="number" bg="white" borderRadius="lg" value={minAmount} onChange={(e) => setMinAmount(e.target.value)} />
                            </Box>
                            <Box flex="1">
                                <Text fontSize="11px" fontWeight="700" color="#475467" mb={1}>Max Amount</Text>
                                <Input size="sm" type="number" bg="white" borderRadius="lg" value={maxAmount} onChange={(e) => setMaxAmount(e.target.value)} />
                            </Box>
                        </HStack>
                        <Box gridColumn={{ base: 'span 1', sm: 'span 2' }}>
                            <Text fontSize="11px" fontWeight="700" color="#475467" mb={1}>Withdrawal Date Range</Text>
                            <MigratePayDateRangePicker
                                w="100%"
                                size="sm"
                                bg="white"
                                borderRadius="lg"
                                align="right"
                                placeholder="All Dates"
                                preset={dateFrom || dateTo ? 'custom' : 'all'}
                                dateFrom={dateFrom}
                                dateTo={dateTo}
                                onApply={({ preset, dateFrom: f, dateTo: t }) => {
                                    setDateFrom(preset === 'all' ? '' : f);
                                    setDateTo(preset === 'all' ? '' : t);
                                }}
                                onClear={() => {
                                    setDateFrom('');
                                    setDateTo('');
                                }}
                            />
                        </Box>
                        <HStack gap={5} gridColumn={{ md: '1 / -1' }} flexWrap="wrap">
                            <HStack gap={2}>
                                <input id="wdr-high" type="checkbox" checked={highValueOnly} onChange={(e) => setHighValueOnly(e.target.checked)} />
                                <label htmlFor="wdr-high" style={{ fontSize: '12px', fontWeight: 700, color: '#344054', cursor: 'pointer' }}>
                                    High-Value Withdrawals (≥ ৳25,000)
                                </label>
                            </HStack>
                            <HStack gap={2}>
                                <input id="wdr-flag" type="checkbox" checked={flaggedOnly} onChange={(e) => setFlaggedOnly(e.target.checked)} />
                                <label htmlFor="wdr-flag" style={{ fontSize: '12px', fontWeight: 700, color: '#B42318', cursor: 'pointer' }}>
                                    Flagged / Unverified KYC Accounts
                                </label>
                            </HStack>
                        </HStack>
                    </SimpleGrid>
                )}

                {loading ? (
                    <Flex py={14} justify="center" align="center" gap={3}>
                        <Spinner color="#155EEF" />
                        <Text fontSize="sm" color="#475467" fontWeight="600">Loading withdrawal approvals...</Text>
                    </Flex>
                ) : pagedWithdrawals.length === 0 ? (
                    <Flex direction="column" align="center" py={14} bg="#F8FAFC" borderRadius="2xl" borderWidth="1px" borderStyle="dashed" borderColor="#CBD5E1">
                        <WithdrawalIcon size={28} color="#94A3B8" />
                        <Text fontSize="md" fontWeight="800" color="#101828" mt={2}>No Withdrawal Requests Found</Text>
                        <Text fontSize="xs" color="#667085" mt={1}>Try resetting filters or wait for new payout requests.</Text>
                    </Flex>
                ) : (
                    <Box overflowX="auto" borderWidth="1px" borderColor="#E5EAF2" borderRadius="xl">
                        <Table.Root size="sm">
                            <Table.Header bg="#F8FAFC">
                                <Table.Row>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">REQUEST ID</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">USER</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">AVAILABLE BALANCE</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">WITHDRAWAL AMOUNT</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">METHOD</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">RECIPIENT DETAILS</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">FEE</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">NET AMOUNT</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">DATE</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">STATUS</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467" textAlign="right">ACTION</Table.ColumnHeader>
                                </Table.Row>
                            </Table.Header>
                            <Table.Body>
                                {pagedWithdrawals.map((w) => (
                                    <Table.Row key={w.id} _hover={{ bg: '#F8FAFC' }}>
                                        <Table.Cell py={3}>
                                            <Button variant="plain" px={0} h="auto" fontSize="xs" fontWeight="800" color="#155EEF" onClick={() => openDrawer(w)}>
                                                #{w.reference_id}
                                            </Button>
                                        </Table.Cell>
                                        <Table.Cell py={3}>
                                            <HStack gap={2}>
                                                <UserAvatarBadge name={w.user?.name} photo={w.user?.profile_photo} size="28px" />
                                                <Box>
                                                    <HStack gap={1}>
                                                        <Text fontSize="xs" fontWeight="800" color="#101828">{w.user?.name}</Text>
                                                        {w.is_flagged && (
                                                            <Badge bg="#FEF3F2" color="#B42318" borderRadius="full" px={1.5} fontSize="9px">Flag</Badge>
                                                        )}
                                                    </HStack>
                                                    <Text fontSize="10px" color="#667085">
                                                        {w.user?.username ? `@${w.user.username}` : w.user?.email}
                                                    </Text>
                                                </Box>
                                            </HStack>
                                        </Table.Cell>
                                        <Table.Cell py={3} fontSize="xs" fontWeight="700" color="#344054" whiteSpace="nowrap">
                                            {formatMoney(w.user?.wallet_balance)}
                                        </Table.Cell>
                                        <Table.Cell py={3} fontSize="xs" fontWeight="900" color="#101828" whiteSpace="nowrap">
                                            {formatMoney(w.amount)}
                                        </Table.Cell>
                                        <Table.Cell py={3}>
                                            <MethodPill details={w.recipient_details} type={w.type} />
                                        </Table.Cell>
                                        <Table.Cell py={3}>
                                            <Text fontFamily="mono" fontSize="xs" color="#475467">
                                                {w.recipient_details?.masked_account || 'Protected'}
                                            </Text>
                                        </Table.Cell>
                                        <Table.Cell py={3} fontSize="xs" color="#667085" whiteSpace="nowrap">
                                            {formatMoney(w.fee)}
                                        </Table.Cell>
                                        <Table.Cell py={3} fontSize="xs" fontWeight="900" color="#027A48" whiteSpace="nowrap">
                                            {formatMoney(w.net_amount)}
                                        </Table.Cell>
                                        <Table.Cell py={3} fontSize="11px" color="#475467" whiteSpace="nowrap">
                                            {formatDateTime(w.created_at)}
                                        </Table.Cell>
                                        <Table.Cell py={3}>
                                            <StatusPill status={w.status} label={formatStatusLabel(w.status)} />
                                        </Table.Cell>
                                        <Table.Cell py={3} textAlign="right">
                                            <Button
                                                size="xs"
                                                bg="#F8FAFC"
                                                borderWidth="1px"
                                                borderColor="#D0D5DD"
                                                borderRadius="lg"
                                                fontWeight="800"
                                                color="#344054"
                                                _hover={{ bg: '#155EEF', color: 'white', borderColor: '#155EEF' }}
                                                onClick={() => openDrawer(w)}
                                            >
                                                •••
                                            </Button>
                                        </Table.Cell>
                                    </Table.Row>
                                ))}
                            </Table.Body>
                        </Table.Root>
                    </Box>
                )}

                {/* Pagination */}
                <Flex justify="space-between" align="center" mt={4} pt={3} borderTopWidth="1px" borderColor="#F1F5F9" flexWrap="wrap" gap={3}>
                    <Text fontSize="xs" color="#667085" fontWeight="600">
                        Showing {withdrawals.length === 0 ? 0 : (page - 1) * pageSize + 1} to {Math.min(page * pageSize, withdrawals.length)} of {withdrawals.length} requests
                    </Text>
                    <HStack gap={1.5}>
                        <Button size="xs" variant="outline" borderRadius="lg" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>‹</Button>
                        {Array.from({ length: Math.min(5, totalPages) }).map((_, i) => (
                            <Button
                                key={i + 1}
                                size="xs"
                                borderRadius="lg"
                                bg={page === i + 1 ? '#155EEF' : 'white'}
                                color={page === i + 1 ? 'white' : '#344054'}
                                borderWidth="1px"
                                borderColor={page === i + 1 ? '#155EEF' : '#D0D5DD'}
                                onClick={() => setPage(i + 1)}
                            >
                                {i + 1}
                            </Button>
                        ))}
                        <Button size="xs" variant="outline" borderRadius="lg" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>›</Button>
                    </HStack>
                </Flex>
            </Box>

            {/* 4. Bottom Grid: Quick Actions & Recent Activity */}
            <Grid templateColumns={{ base: '1fr', lg: '1fr 1.25fr' }} gap={5}>
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5}>
                    <Text fontSize="md" fontWeight="800" color="#101828">⚡ Quick Actions</Text>
                    <Text fontSize="xs" color="#667085" mb={4}>Manage withdrawal requests and payout stages efficiently.</Text>
                    <SimpleGrid columns={{ base: 2, sm: 4 }} gap={3}>
                        <Button h="auto" py={4} flexDirection="column" gap={2} borderRadius="xl" bg="#EFF6FF" color="#155EEF" borderWidth="1px" borderColor="#DBEAFE" onClick={() => setStatusFilter('pending')}>
                            <ClockIcon size={20} />
                            <Text fontSize="11px" fontWeight="800" whiteSpace="normal" textAlign="center">Review Pending</Text>
                        </Button>
                        <Button h="auto" py={4} flexDirection="column" gap={2} borderRadius="xl" bg="#ECFDF3" color="#027A48" borderWidth="1px" borderColor="#D1FADF" onClick={() => setStatusFilter('approved')}>
                            <WithdrawalIcon size={20} />
                            <Text fontSize="11px" fontWeight="800" whiteSpace="normal" textAlign="center">Process Payouts</Text>
                        </Button>
                        <Button h="auto" py={4} flexDirection="column" gap={2} borderRadius="xl" bg="#FEF3F2" color="#D92D20" borderWidth="1px" borderColor="#FECDCA" onClick={() => onNavigate?.('Ledger')}>
                            <AnalyticsIcon size={20} />
                            <Text fontSize="11px" fontWeight="800" whiteSpace="normal" textAlign="center">Master Ledger</Text>
                        </Button>
                        <Button h="auto" py={4} flexDirection="column" gap={2} borderRadius="xl" bg="#F5F3FF" color="#6D28D9" borderWidth="1px" borderColor="#E9D5FF" onClick={handleExportCsv}>
                            <DownloadIcon size={20} />
                            <Text fontSize="11px" fontWeight="800" whiteSpace="normal" textAlign="center">Export List</Text>
                        </Button>
                    </SimpleGrid>
                </Box>

                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5}>
                    <Flex justify="space-between" align="center" mb={1}>
                        <Text fontSize="md" fontWeight="800" color="#101828">🕒 Recent Activity</Text>
                        <Button size="xs" variant="ghost" color="#155EEF" fontWeight="700" onClick={() => onNavigate?.('Ledger')}>
                            View All →
                        </Button>
                    </Flex>
                    <Text fontSize="xs" color="#667085" mb={3.5}>Latest withdrawal lifecycle events.</Text>
                    <VStack align="stretch" gap={2.5}>
                        {(summary.recent_activity || []).length === 0 ? (
                            <Text fontSize="xs" color="#667085">No withdrawal activity recorded yet.</Text>
                        ) : (
                            summary.recent_activity.map((act) => (
                                <Flex key={act.id} align="center" justify="space-between" gap={3} p={2.5} borderRadius="xl" bg="#F8FAFC">
                                    <HStack gap={2.5} minW={0}>
                                        <Box
                                            w="8px"
                                            h="8px"
                                            borderRadius="full"
                                            bg={
                                                act.status === 'completed' || act.status === 'approved'
                                                    ? '#12B76A'
                                                    : act.status === 'processing'
                                                        ? '#155EEF'
                                                        : act.status === 'rejected' || act.status === 'failed'
                                                            ? '#F04438'
                                                            : '#F79009'
                                            }
                                            flexShrink={0}
                                        />
                                        <Text fontSize="xs" fontWeight="700" color="#101828" truncate>{act.message}</Text>
                                    </HStack>
                                    <Text fontSize="11px" color="#667085" whiteSpace="nowrap">{formatRelativeTime(act.at)}</Text>
                                </Flex>
                            ))
                        )}
                    </VStack>
                </Box>
            </Grid>

            {/* 5. Withdrawal Request Details Drawer (Lifecycle + Masked Recipient Reveal + 4-Item Payout Checklist) */}
            {activeWdr && (
                <Portal>
                    <Flex
                        position="fixed"
                        inset={0}
                        zIndex={1500}
                        bg="rgba(15, 23, 42, 0.52)"
                        backdropFilter="blur(3px)"
                        align="center"
                        justify="flex-end"
                        p={{ base: 2, md: 4 }}
                        onClick={() => !submitting && setActiveWdr(null)}
                    >
                        <Box
                            bg="white"
                            borderRadius="2xl"
                            borderWidth="1px"
                            borderColor="#E5EAF2"
                            boxShadow="0 25px 60px rgba(15, 23, 42, 0.25)"
                            w="full"
                            maxW="520px"
                            maxH="94vh"
                            display="flex"
                            flexDirection="column"
                            overflow="hidden"
                            onClick={(e) => e.stopPropagation()}
                        >
                            {/* Drawer Header */}
                            <Flex px={5} py={4} justify="space-between" align="center" borderBottomWidth="1px" borderColor="#F1F5F9" bg="#F8FAFC">
                                <Box>
                                    <HStack gap={2}>
                                        <Text fontSize="md" fontWeight="900" color="#101828">Withdrawal Request Details</Text>
                                        <StatusPill status={activeWdr.status} label={formatStatusLabel(activeWdr.status)} />
                                    </HStack>
                                    <Text fontSize="11px" color="#667085" mt={0.5}>#{activeWdr.reference_id}</Text>
                                </Box>
                                <Button variant="ghost" size="sm" onClick={() => setActiveWdr(null)} disabled={submitting}>
                                    <CloseIcon size={16} />
                                </Button>
                            </Flex>

                            {/* Drawer Body */}
                            <VStack px={5} py={4} gap={4} align="stretch" overflowY="auto" flex="1">
                                {/* User & KYC Card */}
                                <Flex p={3.5} borderRadius="xl" borderWidth="1px" borderColor="#E5EAF2" bg="#FFFFFF" justify="space-between" gap={3} flexWrap="wrap">
                                    <HStack gap={3}>
                                        <UserAvatarBadge name={activeWdr.user?.name} photo={activeWdr.user?.profile_photo} size="46px" />
                                        <Box>
                                            <Text fontSize="sm" fontWeight="800" color="#101828">{activeWdr.user?.name}</Text>
                                            <Text fontSize="xs" color="#667085">
                                                {activeWdr.user?.username ? `@${activeWdr.user.username}` : activeWdr.user?.email}
                                            </Text>
                                            <Badge
                                                mt={1}
                                                bg={String(activeWdr.user?.verification_status || '').toLowerCase() === 'verified' ? '#ECFDF3' : '#FFFAEB'}
                                                color={String(activeWdr.user?.verification_status || '').toLowerCase() === 'verified' ? '#027A48' : '#B54708'}
                                                borderRadius="full"
                                                px={2}
                                                fontSize="10px"
                                                fontWeight="700"
                                            >
                                                {String(activeWdr.user?.verification_status || '').toLowerCase() === 'verified' ? '✓ Verified KYC' : '⚠ Unverified KYC'}
                                            </Badge>
                                        </Box>
                                    </HStack>
                                    <VStack align="flex-end" gap={0.5} fontSize="11px">
                                        <Text color="#667085">User ID: <strong>{activeWdr.user?.user_id_string || `#U-${activeWdr.user_id}`}</strong></Text>
                                        <Text color="#667085">{activeWdr.user?.email}</Text>
                                    </VStack>
                                </Flex>

                                {/* Withdrawal Financial Summary */}
                                <Box p={3.5} borderRadius="xl" borderWidth="1px" borderColor="#E5EAF2" bg="#F8FAFC">
                                    <Text fontSize="11px" fontWeight="800" color="#155EEF" textTransform="uppercase" mb={2.5}>
                                        Withdrawal Information
                                    </Text>
                                    <SimpleGrid columns={2} gap={3}>
                                        <Box>
                                            <Text fontSize="11px" color="#667085" fontWeight="600">Wallet Available / Escrow Hold</Text>
                                            <Text fontSize="sm" fontWeight="800" color="#101828">
                                                {formatMoney(activeWdr.user?.wallet_balance)} / {formatMoney(activeWdr.held_balance)}
                                            </Text>
                                        </Box>
                                        <Box>
                                            <Text fontSize="11px" color="#667085" fontWeight="600">Method</Text>
                                            <Box mt={0.5}><MethodPill details={activeWdr.recipient_details} type={activeWdr.type} /></Box>
                                        </Box>
                                        <Box>
                                            <Text fontSize="11px" color="#667085" fontWeight="600">Requested Amount</Text>
                                            <Text fontSize="md" fontWeight="900" color="#101828">{formatMoney(activeWdr.amount)}</Text>
                                        </Box>
                                        <Box>
                                            <Text fontSize="11px" color="#667085" fontWeight="600">Fee → Net Payout</Text>
                                            <Text fontSize="sm" fontWeight="800" color="#027A48">
                                                -{formatMoney(activeWdr.fee)} → {formatMoney(activeWdr.net_amount)}
                                            </Text>
                                        </Box>
                                    </SimpleGrid>
                                </Box>

                                {/* Masked Recipient Details + Audited Reveal */}
                                <SimpleGrid columns={2} gap={3}>
                                    <Box p={3.5} borderRadius="xl" borderWidth="1px" borderColor="#E5EAF2" bg="#FFFFFF">
                                        <Flex justify="space-between" align="center" mb={1.5}>
                                            <Text fontSize="11px" fontWeight="800" color="#101828">Recipient Details</Text>
                                            <ShieldIcon size={14} color="#155EEF" />
                                        </Flex>
                                        <Text fontFamily="mono" fontSize="xs" fontWeight="800" color="#101828">
                                            {revealedDetails?.raw_account || activeWdr.recipient_details?.masked_account || 'N/A'}
                                        </Text>
                                        <Text fontSize="11px" color="#667085" mt={0.5}>
                                            {activeWdr.recipient_details?.account_name || activeWdr.recipient_details?.provider_label}
                                        </Text>
                                        {revealedDetails?.raw_routing && (
                                            <Text fontSize="10px" color="#475467" fontFamily="mono">Routing: {revealedDetails.raw_routing}</Text>
                                        )}
                                        {!revealedDetails && (
                                            <Button
                                                size="xs"
                                                variant="plain"
                                                px={0}
                                                mt={1.5}
                                                color="#155EEF"
                                                fontWeight="700"
                                                onClick={handleRevealRecipient}
                                            >
                                                👁 Reveal Full Details
                                            </Button>
                                        )}
                                    </Box>

                                    <Box p={3.5} borderRadius="xl" borderWidth="1px" borderColor="#E5EAF2" bg="#FFFFFF">
                                        <Text fontSize="11px" fontWeight="800" color="#101828" mb={1.5}>Request Timeline</Text>
                                        <Text fontSize="xs" fontWeight="700" color="#101828">{formatDateTime(activeWdr.created_at)}</Text>
                                        {activeWdr.payout_reference && (
                                            <Text fontSize="11px" color="#027A48" fontFamily="mono" fontWeight="700" mt={1}>
                                                Ref: {activeWdr.payout_reference}
                                            </Text>
                                        )}
                                    </Box>
                                </SimpleGrid>

                                {/* Active Lifecycle Inputs when not Terminal */}
                                {!['completed', 'rejected', 'failed'].includes(activeWdr.status) && (
                                    <VStack align="stretch" gap={3} p={3.5} borderRadius="xl" borderWidth="1px" borderColor="#DBEAFE" bg="#F8FAFC">
                                        {['approved', 'processing'].includes(activeWdr.status) && (
                                            <>
                                                <Box>
                                                    <Text fontSize="xs" fontWeight="800" color="#101828" mb={1}>
                                                        Payout Transaction Reference <Text as="span" color="#F04438">*</Text>
                                                    </Text>
                                                    <Input
                                                        size="sm"
                                                        bg="white"
                                                        borderRadius="xl"
                                                        fontFamily="mono"
                                                        placeholder="Enter external bKash/Nagad/Bank TRX reference..."
                                                        value={payoutReference}
                                                        onChange={(e) => setPayoutReference(e.target.value)}
                                                    />
                                                </Box>

                                                <Box p={3} borderRadius="xl" bg="white" borderWidth="1px" borderColor="#E5EAF2">
                                                    <Text fontSize="11px" fontWeight="800" color="#155EEF" textTransform="uppercase" mb={2}>
                                                        4-Point Payout Verification Checklist
                                                    </Text>
                                                    <VStack align="stretch" gap={2} fontSize="xs">
                                                        {[
                                                            ['recipient_verified', 'Recipient payout account details verified'],
                                                            ['amount_verified', `Exact net amount (${formatMoney(activeWdr.net_amount)}) transferred`],
                                                            ['reference_recorded', 'External transaction reference accurately recorded'],
                                                            ['payment_confirmed', 'Successful settlement confirmed with provider'],
                                                        ].map(([key, label]) => (
                                                            <HStack key={key} gap={2}>
                                                                <input
                                                                    id={`chk-${key}`}
                                                                    type="checkbox"
                                                                    checked={Boolean(checklist[key])}
                                                                    onChange={(e) => setChecklist((p) => ({ ...p, [key]: e.target.checked }))}
                                                                />
                                                                <label htmlFor={`chk-${key}`} style={{ cursor: 'pointer', fontWeight: 600, color: '#344054' }}>
                                                                    {label}
                                                                </label>
                                                            </HStack>
                                                        ))}
                                                    </VStack>
                                                </Box>
                                            </>
                                        )}

                                        <Box>
                                            <Flex justify="space-between" mb={1}>
                                                <Text fontSize="xs" fontWeight="700" color="#344054">Admin Notes / Reason</Text>
                                                <Text fontSize="11px" color="#667085">{adminNote.length}/500</Text>
                                            </Flex>
                                            <Textarea
                                                rows={2}
                                                bg="white"
                                                maxLength={500}
                                                borderRadius="xl"
                                                fontSize="xs"
                                                placeholder="Add internal review notes (mandatory if rejecting or marking failed)..."
                                                value={adminNote}
                                                onChange={(e) => setAdminNote(e.target.value)}
                                            />
                                        </Box>

                                        <Box>
                                            <Text fontSize="xs" fontWeight="700" color="#344054" mb={1}>User Notification Note (Optional)</Text>
                                            <Input
                                                size="sm"
                                                bg="white"
                                                borderRadius="xl"
                                                placeholder="Message shown to user on payout update..."
                                                value={decisionMessage}
                                                onChange={(e) => setDecisionMessage(e.target.value)}
                                            />
                                        </Box>
                                    </VStack>
                                )}

                                {/* Withdrawal History */}
                                <Box p={3.5} borderRadius="xl" borderWidth="1px" borderColor="#E5EAF2" bg="#F8FAFC">
                                    <Text fontSize="11px" fontWeight="800" color="#101828" textTransform="uppercase" mb={2.5}>
                                        Verification History
                                    </Text>
                                    <VStack align="stretch" gap={2}>
                                        {(activeWdr.withdrawal_history || []).map((ev, i) => (
                                            <Flex key={i} justify="space-between" align="flex-start" gap={2} fontSize="xs">
                                                <HStack gap={2} align="flex-start">
                                                    <Box
                                                        mt={1.5}
                                                        w="7px"
                                                        h="7px"
                                                        borderRadius="full"
                                                        bg={
                                                            ev.action === 'completed' || ev.action === 'approved'
                                                                ? '#12B76A'
                                                                : ev.action === 'processing'
                                                                    ? '#155EEF'
                                                                    : ev.action === 'rejected' || ev.action === 'failed'
                                                                        ? '#F04438'
                                                                        : '#F79009'
                                                        }
                                                        flexShrink={0}
                                                    />
                                                    <Box>
                                                        <Text fontWeight="700" color="#101828">{ev.label}</Text>
                                                        {ev.note && <Text fontSize="11px" color="#475467">{ev.note}</Text>}
                                                        {ev.payout_reference && (
                                                            <Text fontSize="10px" color="#027A48" fontFamily="mono">Payout Ref: {ev.payout_reference}</Text>
                                                        )}
                                                        <Text fontSize="10px" color="#667085">{formatDateTime(ev.at)}</Text>
                                                    </Box>
                                                </HStack>
                                                <Text fontSize="11px" fontWeight="600" color="#667085">{ev.actor_name}</Text>
                                            </Flex>
                                        ))}
                                    </VStack>
                                </Box>
                            </VStack>

                            {/* Drawer Lifecycle Action Footer */}
                            <Box px={5} py={4} borderTopWidth="1px" borderColor="#F1F5F9" bg="#FFFFFF">
                                {activeWdr.status === 'pending' && (
                                    <SimpleGrid columns={2} gap={2.5}>
                                        <Button
                                            h="auto"
                                            py={2.5}
                                            bg="#12B76A"
                                            color="white"
                                            borderRadius="xl"
                                            flexDirection="column"
                                            gap={0.5}
                                            disabled={submitting}
                                            onClick={handleApprove}
                                        >
                                            <Text fontSize="xs" fontWeight="800">✓ Approve Withdrawal</Text>
                                            <Text fontSize="10px" fontWeight="500" color="whiteAlpha.900">Authorize & queue payout</Text>
                                        </Button>
                                        <Button
                                            h="auto"
                                            py={2.5}
                                            bg="#FEF3F2"
                                            color="#D92D20"
                                            borderWidth="1px"
                                            borderColor="#FECDCA"
                                            borderRadius="xl"
                                            flexDirection="column"
                                            gap={0.5}
                                            disabled={submitting}
                                            onClick={handleReject}
                                        >
                                            <Text fontSize="xs" fontWeight="800">✕ Reject Withdrawal</Text>
                                            <Text fontSize="10px" fontWeight="500" color="#B42318">Refund balance to wallet</Text>
                                        </Button>
                                    </SimpleGrid>
                                )}

                                {activeWdr.status === 'approved' && (
                                    <VStack align="stretch" gap={2}>
                                        <SimpleGrid columns={2} gap={2.5}>
                                            <Button bg="#155EEF" color="white" borderRadius="xl" size="sm" fontWeight="800" disabled={submitting} onClick={handleMarkProcessing}>
                                                ✈ Mark Processing
                                            </Button>
                                            <Button
                                                bg={checklistComplete ? '#12B76A' : '#94A3B8'}
                                                color="white"
                                                borderRadius="xl"
                                                size="sm"
                                                fontWeight="800"
                                                disabled={submitting || !checklistComplete}
                                                onClick={handleComplete}
                                            >
                                                ✓ Mark Completed
                                            </Button>
                                        </SimpleGrid>
                                        <SimpleGrid columns={2} gap={2.5}>
                                            <Button size="xs" bg="#FEF3F2" color="#D92D20" borderWidth="1px" borderColor="#FECDCA" borderRadius="xl" disabled={submitting} onClick={handleReject}>
                                                Reject & Refund
                                            </Button>
                                            <Button size="xs" bg="#FEF3F2" color="#B42318" borderWidth="1px" borderColor="#FECDCA" borderRadius="xl" disabled={submitting} onClick={handleMarkFailed}>
                                                Mark Failed & Refund
                                            </Button>
                                        </SimpleGrid>
                                    </VStack>
                                )}

                                {activeWdr.status === 'processing' && (
                                    <SimpleGrid columns={2} gap={2.5}>
                                        <Button
                                            h="auto"
                                            py={2.5}
                                            bg={checklistComplete ? '#12B76A' : '#94A3B8'}
                                            color="white"
                                            borderRadius="xl"
                                            flexDirection="column"
                                            gap={0.5}
                                            disabled={submitting || !checklistComplete}
                                            onClick={handleComplete}
                                        >
                                            <Text fontSize="xs" fontWeight="800">✓ Verify & Complete</Text>
                                            <Text fontSize="10px" fontWeight="500" color="whiteAlpha.900">Requires ref + 4 checks</Text>
                                        </Button>
                                        <Button
                                            h="auto"
                                            py={2.5}
                                            bg="#FEF3F2"
                                            color="#D92D20"
                                            borderWidth="1px"
                                            borderColor="#FECDCA"
                                            borderRadius="xl"
                                            flexDirection="column"
                                            gap={0.5}
                                            disabled={submitting}
                                            onClick={handleMarkFailed}
                                        >
                                            <Text fontSize="xs" fontWeight="800">⚠ Mark Failed & Refund</Text>
                                            <Text fontSize="10px" fontWeight="500" color="#B42318">Returns balance safely</Text>
                                        </Button>
                                    </SimpleGrid>
                                )}

                                {['completed', 'rejected', 'failed'].includes(activeWdr.status) && (
                                    <Flex
                                        p={3}
                                        borderRadius="xl"
                                        bg={activeWdr.status === 'completed' ? '#ECFDF3' : '#FEF3F2'}
                                        align="center"
                                        justify="space-between"
                                    >
                                        <Text fontSize="xs" fontWeight="800" color={activeWdr.status === 'completed' ? '#027A48' : '#B42318'}>
                                            Terminal State: {formatStatusLabel(activeWdr.status)}
                                            {activeWdr.payout_reference ? ` • Ref: ${activeWdr.payout_reference}` : ''}
                                        </Text>
                                        <Button size="xs" variant="outline" bg="white" onClick={() => setActiveWdr(null)}>Close</Button>
                                    </Flex>
                                )}
                            </Box>
                        </Box>
                    </Flex>
                </Portal>
            )}
        </Box>
    );
};

export default WithdrawalsManagementModule;
