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
    DepositIcon,
    ClockIcon,
    CheckCircleIcon,
    CloseIcon,
    WalletIcon,
    DownloadIcon,
} from '../../../components/common/Icons';

const WalletCoinHeroSvg = () => (
    <svg width="96" height="72" viewBox="0 0 96 72" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="52" cy="18" r="11" fill="#FBBF24" stroke="#FEF08A" strokeWidth="2" />
        <circle cx="67" cy="24" r="9" fill="#F59E0B" stroke="#FDE68A" strokeWidth="2" />
        <rect x="14" y="20" width="58" height="44" rx="12" fill="#3B82F6" stroke="#93C5FD" strokeWidth="1.5" />
        <rect x="14" y="20" width="58" height="14" rx="8" fill="#1D4ED8" />
        <rect x="48" y="36" width="26" height="14" rx="7" fill="#60A5FA" stroke="#DBEAFE" strokeWidth="1.5" />
        <circle cx="56" cy="43" r="3" fill="#FFFFFF" />
    </svg>
);

const GatewayBadge = ({ gateway }) => {
    const g = String(gateway || 'Manual');
    const gl = g.toLowerCase();
    const color = gl.includes('bkash')
        ? '#E2136E'
        : gl.includes('nagad')
            ? '#F05A28'
            : gl.includes('rocket')
                ? '#8C3494'
                : gl.includes('bank')
                    ? '#1D4ED8'
                    : '#155EEF';

    return (
        <HStack gap={1.5}>
            <Box w="8px" h="8px" borderRadius="full" bg={color} flexShrink={0} />
            <Text fontSize="xs" fontWeight="700" color="#101828">{g}</Text>
        </HStack>
    );
};

export const DepositsManagementModule = ({ onNavigate }) => {
    const [deposits, setDeposits] = useState([]);
    const [summary, setSummary] = useState({
        total_requests: 0,
        pending_count: 0,
        approved_count: 0,
        rejected_count: 0,
        long_pending_count: 0,
        approved_amount: '0.00',
        pending_amount: '0.00',
        methods: [],
        recent_activity: [],
    });
    const [loading, setLoading] = useState(true);

    // Filters
    const [search, setSearch] = useState('');
    const [gatewayFilter, setGatewayFilter] = useState('all');
    const [statusFilter, setStatusFilter] = useState('all');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [minAmount, setMinAmount] = useState('');
    const [maxAmount, setMaxAmount] = useState('');
    const [requestIdFilter, setRequestIdFilter] = useState('');
    const [trxIdFilter, setTrxIdFilter] = useState('');
    const [longPendingOnly, setLongPendingOnly] = useState(false);
    const [sortBy, setSortBy] = useState('newest');
    const [showMoreFilters, setShowMoreFilters] = useState(false);

    // Selection & Pagination
    const [selectedRows, setSelectedRows] = useState([]);
    const [page, setPage] = useState(1);
    const pageSize = 10;

    // Verification Modal / Drawer State
    const [activeDeposit, setActiveDeposit] = useState(null);
    const [adminNote, setAdminNote] = useState('');
    const [decisionMessage, setDecisionMessage] = useState('');
    const [submitting, setSubmitting] = useState(false);

    // Full-size Zoom Viewer Modal
    const [zoomUrl, setZoomUrl] = useState(null);
    const [zoomScale, setZoomScale] = useState(1);

    const fetchDeposits = useCallback(async () => {
        setLoading(true);
        try {
            const res = await adminApi.getDeposits({
                search: search.trim() || undefined,
                gateway: gatewayFilter !== 'all' ? gatewayFilter : undefined,
                status: statusFilter !== 'all' ? statusFilter : undefined,
                date_from: dateFrom || undefined,
                date_to: dateTo || undefined,
                min_amount: minAmount || undefined,
                max_amount: maxAmount || undefined,
                request_id: requestIdFilter.trim() || undefined,
                transaction_id: trxIdFilter.trim() || undefined,
                long_pending: longPendingOnly ? 1 : undefined,
                sort: sortBy,
            });
            setDeposits(res.deposits || []);
            if (res.summary) setSummary(res.summary);
            setPage(1);
        } catch (err) {
            toaster.error({
                title: 'Load Failed',
                description: err?.response?.data?.message || 'Unable to load deposit requests.',
            });
        } finally {
            setLoading(false);
        }
    }, [search, gatewayFilter, statusFilter, dateFrom, dateTo, minAmount, maxAmount, requestIdFilter, trxIdFilter, longPendingOnly, sortBy]);

    useEffect(() => {
        fetchDeposits();
    }, [fetchDeposits]);

    const openVerificationModal = async (dep) => {
        setActiveDeposit(dep);
        setAdminNote(dep.admin_note || '');
        setDecisionMessage(dep.decision_message || '');
        try {
            if (!dep.admin_read && dep.status === 'pending') {
                await adminApi.markDepositRead(dep.id);
            }
            const res = await adminApi.getDepositDetail(dep.id);
            if (res.deposit) setActiveDeposit(res.deposit);
        } catch {
            // Keep optimistic view
        }
    };

    const handleApprove = async () => {
        if (!activeDeposit) return;
        setSubmitting(true);
        try {
            const res = await adminApi.approveDeposit(
                activeDeposit.id,
                adminNote.trim(),
                decisionMessage.trim()
            );
            toaster.success({
                title: 'Deposit Approved',
                description: `#DEP-${String(activeDeposit.id).padStart(4, '0')} credited to wallet atomically.`,
            });
            setActiveDeposit(res.deposit || null);
            fetchDeposits();
        } catch (err) {
            toaster.error({
                title: 'Approval Blocked',
                description: err?.response?.data?.message || 'Unable to approve deposit.',
            });
        } finally {
            setSubmitting(false);
        }
    };

    const handleReject = async () => {
        if (!activeDeposit) return;
        if (!adminNote.trim()) {
            toaster.error({
                title: 'Reason Required',
                description: 'Please enter a rejection reason in Admin Notes before rejecting.',
            });
            return;
        }
        setSubmitting(true);
        try {
            const res = await adminApi.rejectDeposit(
                activeDeposit.id,
                adminNote.trim(),
                decisionMessage.trim()
            );
            toaster.success({
                title: 'Deposit Rejected',
                description: `#DEP-${String(activeDeposit.id).padStart(4, '0')} rejected. User wallet unchanged.`,
            });
            setActiveDeposit(res.deposit || null);
            fetchDeposits();
        } catch (err) {
            toaster.error({
                title: 'Rejection Failed',
                description: err?.response?.data?.message || 'Unable to reject deposit.',
            });
        } finally {
            setSubmitting(false);
        }
    };

    const handleBulkApprove = async () => {
        const pendingIds = selectedRows.filter((id) => {
            const d = deposits.find((x) => x.id === id);
            return d && d.status === 'pending';
        });
        if (pendingIds.length === 0) {
            setStatusFilter('pending');
            toaster.info({ title: 'Filtered to Pending', description: 'Select one or more pending rows via checkboxes to bulk approve.' });
            return;
        }
        setSubmitting(true);
        let ok = 0;
        for (const id of pendingIds) {
            try {
                await adminApi.approveDeposit(id, 'Bulk verified & approved by admin');
                ok += 1;
            } catch {
                // Skip locked or already processed row safely
            }
        }
        setSubmitting(false);
        setSelectedRows([]);
        toaster.success({ title: 'Bulk Approval Complete', description: `${ok} pending deposit(s) approved & credited.` });
        fetchDeposits();
    };

    const handleResetFilters = () => {
        setSearch('');
        setGatewayFilter('all');
        setStatusFilter('all');
        setDateFrom('');
        setDateTo('');
        setMinAmount('');
        setMaxAmount('');
        setRequestIdFilter('');
        setTrxIdFilter('');
        setLongPendingOnly(false);
        setSortBy('newest');
    };

    const handleExportCsv = () => {
        const headers = ['Request ID', 'User', 'Username', 'Method', 'Amount', 'Transaction ID', 'Submitted', 'Status'];
        const rows = deposits.map((d) => [
            `#DEP-${String(d.id).padStart(4, '0')}`,
            d.user?.name || '—',
            d.user?.username || d.user?.email || '—',
            d.gateway,
            d.amount,
            d.proof_note || '—',
            formatDateTime(d.created_at),
            d.status,
        ]);
        exportRowsToCsv(`migratepay-deposits-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
        toaster.success({ title: 'Exported', description: `${rows.length} deposit record(s) exported.` });
    };

    const totalPages = Math.max(1, Math.ceil(deposits.length / pageSize));
    const pagedDeposits = useMemo(() => {
        const start = (page - 1) * pageSize;
        return deposits.slice(start, start + pageSize);
    }, [deposits, page]);

    const formatBytes = (bytes) => {
        if (!bytes) return '';
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
        return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    };

    return (
        <Box maxW="1440px" mx="auto" spaceY={5}>
            {/* 1. Blue Wallet-Coin Hero Banner */}
            <AdminHeroBanner
                illustration={<WalletCoinHeroSvg />}
                title="Deposit Requests"
                subtitle="Review incoming deposit requests, inspect payment proof receipts, and verify wallet credits."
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
                        onClick={fetchDeposits}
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
                    icon={<DepositIcon size={18} />}
                    iconBg="#155EEF"
                    gradient="linear-gradient(145deg, #EFF6FF 0%, #FFFFFF 84%)"
                    borderColor="#DBEAFE"
                    waveColor="#3B82F6"
                    onClick={() => setStatusFilter('all')}
                />
                <AdminKpiCard
                    stacked
                    label="Pending Verification"
                    value={summary.pending_count}
                    icon={<ClockIcon size={18} />}
                    iconBg="#F79009"
                    gradient="linear-gradient(145deg, #FFFAEB 0%, #FFFFFF 84%)"
                    borderColor="#FEDF89"
                    waveColor="#F59E0B"
                    onClick={() => setStatusFilter('pending')}
                />
                <AdminKpiCard
                    stacked
                    label="Approved Deposits"
                    value={summary.approved_count}
                    icon={<CheckCircleIcon size={18} />}
                    iconBg="#12B76A"
                    gradient="linear-gradient(145deg, #ECFDF3 0%, #FFFFFF 84%)"
                    borderColor="#D1FADF"
                    waveColor="#10B981"
                    onClick={() => setStatusFilter('approved')}
                />
                <AdminKpiCard
                    stacked
                    label="Rejected Deposits"
                    value={summary.rejected_count}
                    icon={<CloseIcon size={18} />}
                    iconBg="#F04438"
                    gradient="linear-gradient(145deg, #FEF2F2 0%, #FFFFFF 84%)"
                    borderColor="#FECDCA"
                    waveColor="#EF4444"
                    onClick={() => setStatusFilter('rejected')}
                />
                <AdminKpiCard
                    stacked
                    label="Approved Volume"
                    value={formatMoney(summary.approved_amount)}
                    icon={<WalletIcon size={18} />}
                    iconBg="#7C3AED"
                    gradient="linear-gradient(145deg, #F5F3FF 0%, #FFFFFF 84%)"
                    borderColor="#E9D5FF"
                    waveColor="#8B5CF6"
                />
                <AdminKpiCard
                    stacked
                    label="Pending Volume"
                    value={formatMoney(summary.pending_amount)}
                    icon={<ClockIcon size={18} />}
                    iconBg="#0284C7"
                    gradient="linear-gradient(145deg, #ECFEFF 0%, #FFFFFF 84%)"
                    borderColor="#A5F3FC"
                    waveColor="#06B6D4"
                    subLabel={summary.long_pending_count > 0 ? `${summary.long_pending_count} over 24h` : null}
                />
            </SimpleGrid>

            {/* 3. Filter Bar & Table */}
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
                            placeholder="Search by username, request ID, or transaction ID..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />

                        <select
                            aria-label="Filter payment method"
                            value={gatewayFilter}
                            onChange={(e) => setGatewayFilter(e.target.value)}
                            style={{ height: '40px', padding: '0 12px', borderRadius: '12px', border: '1px solid #D0D5DD', background: '#FFFFFF', fontSize: '13px', fontWeight: 600 }}
                        >
                            <option value="all">All Methods</option>
                            {Array.from(new Set(['bKash', 'Nagad', 'Rocket', 'Bank Transfer', ...(summary.methods || [])])).map((m) => (
                                <option key={m} value={m}>{m}</option>
                            ))}
                        </select>

                        <select
                            aria-label="Filter status"
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            style={{ height: '40px', padding: '0 12px', borderRadius: '12px', border: '1px solid #D0D5DD', background: '#FFFFFF', fontSize: '13px', fontWeight: 600 }}
                        >
                            <option value="all">All Statuses</option>
                            <option value="pending">Pending</option>
                            <option value="approved">Approved</option>
                            <option value="rejected">Rejected</option>
                        </select>

                        <select
                            aria-label="Sort deposits"
                            value={sortBy}
                            onChange={(e) => setSortBy(e.target.value)}
                            style={{ height: '40px', padding: '0 12px', borderRadius: '12px', border: '1px solid #D0D5DD', background: '#FFFFFF', fontSize: '13px', fontWeight: 600 }}
                        >
                            <option value="newest">Newest First</option>
                            <option value="oldest">Oldest First</option>
                            <option value="highest">Highest Amount</option>
                            <option value="lowest">Lowest Amount</option>
                        </select>

                        <Button h="40px" px={5} bg="#155EEF" color="white" borderRadius="xl" fontWeight="700" fontSize="sm" onClick={fetchDeposits}>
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
                            <Input size="sm" bg="white" borderRadius="lg" value={requestIdFilter} onChange={(e) => setRequestIdFilter(e.target.value)} placeholder="e.g. #DEP-1048" />
                        </Box>
                        <Box>
                            <Text fontSize="11px" fontWeight="700" color="#475467" mb={1}>Transaction ID / Reference</Text>
                            <Input size="sm" bg="white" borderRadius="lg" value={trxIdFilter} onChange={(e) => setTrxIdFilter(e.target.value)} placeholder="TRX..." />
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
                        <Box>
                            <Text fontSize="11px" fontWeight="700" color="#475467" mb={1}>Submission Date Range</Text>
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
                        <Flex align="center" gap={2} gridColumn={{ md: '1 / -1' }}>
                            <input id="dep-long-pending" type="checkbox" checked={longPendingOnly} onChange={(e) => setLongPendingOnly(e.target.checked)} />
                            <label htmlFor="dep-long-pending" style={{ fontSize: '12px', fontWeight: 700, color: '#B54708', cursor: 'pointer' }}>
                                Show Long-Pending Requests (&gt; 24 hours awaiting review)
                            </label>
                        </Flex>
                    </SimpleGrid>
                )}

                {loading ? (
                    <Flex py={14} justify="center" align="center" gap={3}>
                        <Spinner color="#155EEF" />
                        <Text fontSize="sm" color="#475467" fontWeight="600">Loading deposit queue...</Text>
                    </Flex>
                ) : pagedDeposits.length === 0 ? (
                    <Flex direction="column" align="center" py={14} bg="#F8FAFC" borderRadius="2xl" borderWidth="1px" borderStyle="dashed" borderColor="#CBD5E1">
                        <DepositIcon size={28} color="#94A3B8" />
                        <Text fontSize="md" fontWeight="800" color="#101828" mt={2}>No Deposit Requests Found</Text>
                        <Text fontSize="xs" color="#667085" mt={1}>Try resetting filters or wait for new user deposit submissions.</Text>
                    </Flex>
                ) : (
                    <Box overflowX="auto" borderWidth="1px" borderColor="#E5EAF2" borderRadius="xl">
                        <Table.Root size="sm">
                            <Table.Header bg="#F8FAFC">
                                <Table.Row>
                                    <Table.ColumnHeader py={3} w="36px">
                                        <input
                                            type="checkbox"
                                            aria-label="Select all deposits on page"
                                            checked={pagedDeposits.length > 0 && pagedDeposits.every((d) => selectedRows.includes(d.id))}
                                            onChange={() => {
                                                const ids = pagedDeposits.map((d) => d.id);
                                                const all = ids.every((id) => selectedRows.includes(id));
                                                setSelectedRows((prev) => (all ? prev.filter((x) => !ids.includes(x)) : Array.from(new Set([...prev, ...ids]))));
                                            }}
                                        />
                                    </Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">REQUEST ID</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">USER</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">PAYMENT METHOD</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">AMOUNT</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">TRANSACTION ID</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">PROOF</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">SUBMITTED</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">STATUS</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467" textAlign="right">VIEW</Table.ColumnHeader>
                                </Table.Row>
                            </Table.Header>
                            <Table.Body>
                                {pagedDeposits.map((d) => {
                                    const code = `#DEP-${String(d.id).padStart(4, '0')}`;
                                    const proofUrl = d.proof_meta?.has_proof ? d.proof_meta.stream_url : null;
                                    return (
                                        <Table.Row key={d.id} _hover={{ bg: '#F8FAFC' }}>
                                            <Table.Cell py={3}>
                                                <input
                                                    type="checkbox"
                                                    checked={selectedRows.includes(d.id)}
                                                    onChange={() => setSelectedRows((prev) => (prev.includes(d.id) ? prev.filter((x) => x !== d.id) : [...prev, d.id]))}
                                                />
                                            </Table.Cell>
                                            <Table.Cell py={3}>
                                                <Button variant="plain" px={0} h="auto" fontSize="xs" fontWeight="800" color="#155EEF" onClick={() => openVerificationModal(d)}>
                                                    {code}
                                                </Button>
                                            </Table.Cell>
                                            <Table.Cell py={3}>
                                                <HStack gap={2.5}>
                                                    <UserAvatarBadge name={d.user?.name} photo={d.user?.profile_photo} size="30px" />
                                                    <Box>
                                                        <Text fontSize="xs" fontWeight="800" color="#101828">{d.user?.name || 'User'}</Text>
                                                        <Text fontSize="10px" color="#667085">
                                                            {d.user?.username ? `@${d.user.username}` : d.user?.email}
                                                        </Text>
                                                    </Box>
                                                </HStack>
                                            </Table.Cell>
                                            <Table.Cell py={3}><GatewayBadge gateway={d.gateway} /></Table.Cell>
                                            <Table.Cell py={3} fontSize="xs" fontWeight="900" color="#101828" whiteSpace="nowrap">
                                                {formatMoney(d.amount)}
                                            </Table.Cell>
                                            <Table.Cell py={3}>
                                                <Text fontFamily="mono" fontSize="xs" color="#344054" fontWeight="600">
                                                    {d.proof_note || '—'}
                                                </Text>
                                            </Table.Cell>
                                            <Table.Cell py={3}>
                                                {proofUrl ? (
                                                    <Box
                                                        w="38px"
                                                        h="28px"
                                                        borderRadius="md"
                                                        overflow="hidden"
                                                        borderWidth="1px"
                                                        borderColor="#CBD5E1"
                                                        cursor="pointer"
                                                        bg="#F1F5F9"
                                                        onClick={() => {
                                                            setZoomScale(1);
                                                            setZoomUrl(proofUrl);
                                                        }}
                                                    >
                                                        <img src={proofUrl} alt="Proof" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                                    </Box>
                                                ) : (
                                                    <Badge bg="#F2F4F7" color="#667085" borderRadius="md" fontSize="10px">None</Badge>
                                                )}
                                            </Table.Cell>
                                            <Table.Cell py={3} fontSize="11px" color="#475467" whiteSpace="nowrap">
                                                {formatDateTime(d.created_at)}
                                            </Table.Cell>
                                            <Table.Cell py={3}>
                                                <StatusPill status={d.status} />
                                            </Table.Cell>
                                            <Table.Cell py={3} textAlign="right">
                                                <Button
                                                    size="xs"
                                                    bg={d.status === 'pending' ? '#155EEF' : '#F8FAFC'}
                                                    color={d.status === 'pending' ? 'white' : '#344054'}
                                                    borderWidth="1px"
                                                    borderColor={d.status === 'pending' ? '#155EEF' : '#D0D5DD'}
                                                    borderRadius="lg"
                                                    fontWeight="700"
                                                    onClick={() => openVerificationModal(d)}
                                                >
                                                    {d.status === 'pending' ? 'Verify' : 'Details'}
                                                </Button>
                                            </Table.Cell>
                                        </Table.Row>
                                    );
                                })}
                            </Table.Body>
                        </Table.Root>
                    </Box>
                )}

                {/* Pagination Footer */}
                <Flex justify="space-between" align="center" mt={4} pt={3} borderTopWidth="1px" borderColor="#F1F5F9" flexWrap="wrap" gap={3}>
                    <Text fontSize="xs" color="#667085" fontWeight="600">
                        Showing {deposits.length === 0 ? 0 : (page - 1) * pageSize + 1} to {Math.min(page * pageSize, deposits.length)} of {deposits.length} requests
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
                    <Text fontSize="xs" color="#667085" mb={4}>Manage deposit verification queues efficiently.</Text>
                    <SimpleGrid columns={{ base: 2, sm: 4 }} gap={3}>
                        <Button h="auto" py={4} flexDirection="column" gap={2} borderRadius="xl" bg="#EFF6FF" color="#155EEF" borderWidth="1px" borderColor="#DBEAFE" onClick={() => setStatusFilter('all')}>
                            <DepositIcon size={20} />
                            <Text fontSize="11px" fontWeight="800" whiteSpace="normal">View All</Text>
                        </Button>
                        <Button h="auto" py={4} flexDirection="column" gap={2} borderRadius="xl" bg="#ECFDF3" color="#027A48" borderWidth="1px" borderColor="#D1FADF" onClick={handleBulkApprove} disabled={submitting}>
                            <CheckCircleIcon size={20} />
                            <Text fontSize="11px" fontWeight="800" whiteSpace="normal">Bulk Approve</Text>
                        </Button>
                        <Button h="auto" py={4} flexDirection="column" gap={2} borderRadius="xl" bg="#FEF3F2" color="#D92D20" borderWidth="1px" borderColor="#FECDCA" onClick={() => setLongPendingOnly((v) => !v)}>
                            <ClockIcon size={20} />
                            <Text fontSize="11px" fontWeight="800" whiteSpace="normal">Long-Pending</Text>
                        </Button>
                        <Button h="auto" py={4} flexDirection="column" gap={2} borderRadius="xl" bg="#F5F3FF" color="#6D28D9" borderWidth="1px" borderColor="#E9D5FF" onClick={handleExportCsv}>
                            <DownloadIcon size={20} />
                            <Text fontSize="11px" fontWeight="800" whiteSpace="normal">Export List</Text>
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
                    <Text fontSize="xs" color="#667085" mb={3.5}>Latest deposit reviews and incoming submissions.</Text>
                    <VStack align="stretch" gap={2.5}>
                        {(summary.recent_activity || []).length === 0 ? (
                            <Text fontSize="xs" color="#667085">No deposit activity recorded yet.</Text>
                        ) : (
                            summary.recent_activity.map((act) => (
                                <Flex key={act.id} align="center" justify="space-between" gap={3} p={2.5} borderRadius="xl" bg="#F8FAFC">
                                    <HStack gap={2.5} minW={0}>
                                        <Box w="8px" h="8px" borderRadius="full" bg={act.status === 'approved' ? '#12B76A' : act.status === 'rejected' ? '#F04438' : '#155EEF'} flexShrink={0} />
                                        <Text fontSize="xs" fontWeight="700" color="#101828" truncate>{act.message}</Text>
                                    </HStack>
                                    <Text fontSize="11px" color="#667085" whiteSpace="nowrap">{formatRelativeTime(act.at)}</Text>
                                </Flex>
                            ))
                        )}
                    </VStack>
                </Box>
            </Grid>

            {/* 5. Deposit Verification Modal / Drawer (matches approved mockup + History + Full-Size Zoom) */}
            {activeDeposit && (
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
                        onClick={() => !submitting && setActiveDeposit(null)}
                    >
                        <Box
                            bg="white"
                            borderRadius="2xl"
                            borderWidth="1px"
                            borderColor="#E5EAF2"
                            boxShadow="0 25px 60px rgba(15, 23, 42, 0.25)"
                            w="full"
                            maxW="500px"
                            maxH="94vh"
                            display="flex"
                            flexDirection="column"
                            overflow="hidden"
                            onClick={(e) => e.stopPropagation()}
                        >
                            {/* Drawer Header */}
                            <Flex px={5} py={4} justify="space-between" align="center" borderBottomWidth="1px" borderColor="#F1F5F9" bg="#F8FAFC">
                                <HStack gap={3}>
                                    <Flex w="40px" h="40px" borderRadius="xl" bg="#155EEF" color="white" align="center" justify="center">
                                        <WalletIcon size={20} />
                                    </Flex>
                                    <Box>
                                        <HStack gap={2}>
                                            <Text fontSize="md" fontWeight="900" color="#101828">Deposit Verification</Text>
                                            <StatusPill
                                                status={activeDeposit.status === 'pending' ? 'pending_review' : activeDeposit.status}
                                                label={activeDeposit.status === 'pending' ? 'Pending Review' : undefined}
                                            />
                                        </HStack>
                                        <Text fontSize="11px" color="#667085">
                                            #DEP-{String(activeDeposit.id).padStart(4, '0')} • Review request details and take action.
                                        </Text>
                                    </Box>
                                </HStack>
                                <Button variant="ghost" size="sm" onClick={() => setActiveDeposit(null)} disabled={submitting}>
                                    <CloseIcon size={16} />
                                </Button>
                            </Flex>

                            {/* Drawer Scrollable Body */}
                            <VStack px={5} py={4} gap={4} align="stretch" overflowY="auto" flex="1">
                                {/* User Information */}
                                <Box p={3.5} borderRadius="xl" borderWidth="1px" borderColor="#E5EAF2" bg="#FFFFFF">
                                    <Text fontSize="11px" fontWeight="800" color="#155EEF" textTransform="uppercase" mb={2.5}>
                                        User Information
                                    </Text>
                                    <HStack gap={3}>
                                        <UserAvatarBadge name={activeDeposit.user?.name} photo={activeDeposit.user?.profile_photo} size="46px" />
                                        <Box minW={0}>
                                            <HStack gap={2} flexWrap="wrap">
                                                <Text fontSize="sm" fontWeight="800" color="#101828">{activeDeposit.user?.name}</Text>
                                                {activeDeposit.user?.username && (
                                                    <Badge bg="#EFF6FF" color="#155EEF" borderRadius="full" px={2} fontSize="10px">
                                                        @{activeDeposit.user.username}
                                                    </Badge>
                                                )}
                                            </HStack>
                                            <Text fontSize="xs" color="#475467" truncate>{activeDeposit.user?.email}</Text>
                                            <Text fontSize="11px" color="#667085" mt={0.5}>
                                                User ID: {activeDeposit.user?.user_id_string || `#U-${activeDeposit.user_id}`}
                                            </Text>
                                        </Box>
                                    </HStack>
                                </Box>

                                {/* Payment Information */}
                                <Box p={3.5} borderRadius="xl" borderWidth="1px" borderColor="#E5EAF2" bg="#F8FAFC">
                                    <Text fontSize="11px" fontWeight="800" color="#155EEF" textTransform="uppercase" mb={2.5}>
                                        Payment Information
                                    </Text>
                                    <SimpleGrid columns={2} gap={3}>
                                        <Box>
                                            <Text fontSize="11px" color="#667085" fontWeight="600">Requested Amount</Text>
                                            <Text fontSize="xl" fontWeight="900" color="#027A48">{formatMoney(activeDeposit.amount)}</Text>
                                        </Box>
                                        <Box>
                                            <Text fontSize="11px" color="#667085" fontWeight="600">Transaction / Sender Ref</Text>
                                            <Text fontSize="xs" fontWeight="800" fontFamily="mono" color="#101828" mt={0.5}>
                                                {activeDeposit.proof_note || '—'}
                                            </Text>
                                        </Box>
                                        <Box>
                                            <Text fontSize="11px" color="#667085" fontWeight="600">Payment Method</Text>
                                            <Box mt={0.5}><GatewayBadge gateway={activeDeposit.gateway} /></Box>
                                        </Box>
                                        <Box>
                                            <Text fontSize="11px" color="#667085" fontWeight="600">Submitted At</Text>
                                            <Text fontSize="xs" fontWeight="700" color="#101828" mt={0.5}>
                                                {formatDateTime(activeDeposit.created_at)}
                                            </Text>
                                        </Box>
                                    </SimpleGrid>
                                </Box>

                                {/* Payment Proof Screenshot */}
                                <Box p={3.5} borderRadius="xl" borderWidth="1px" borderColor="#E5EAF2" bg="#FFFFFF">
                                    <Text fontSize="11px" fontWeight="800" color="#155EEF" textTransform="uppercase" mb={2.5}>
                                        Payment Proof
                                    </Text>
                                    {activeDeposit.proof_meta?.has_proof ? (
                                        <Flex gap={3.5} align="center">
                                            <Box
                                                w="128px"
                                                h="86px"
                                                borderRadius="xl"
                                                overflow="hidden"
                                                borderWidth="1px"
                                                borderColor="#CBD5E1"
                                                bg="#0F172A"
                                                cursor="pointer"
                                                flexShrink={0}
                                                onClick={() => {
                                                    setZoomScale(1);
                                                    setZoomUrl(activeDeposit.proof_meta.stream_url);
                                                }}
                                            >
                                                <img
                                                    src={activeDeposit.proof_meta.stream_url}
                                                    alt="Deposit Proof"
                                                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                                />
                                            </Box>
                                            <VStack align="flex-start" gap={1.5}>
                                                <Button
                                                    size="xs"
                                                    variant="plain"
                                                    px={0}
                                                    color="#155EEF"
                                                    fontWeight="800"
                                                    onClick={() => {
                                                        setZoomScale(1);
                                                        setZoomUrl(activeDeposit.proof_meta.stream_url);
                                                    }}
                                                >
                                                    View Full Size & Zoom ↗
                                                </Button>
                                                <Text fontSize="11px" color="#667085">
                                                    {activeDeposit.proof_meta.extension}
                                                    {activeDeposit.proof_meta.size_bytes ? ` • ${formatBytes(activeDeposit.proof_meta.size_bytes)}` : ''}
                                                </Text>
                                                <Button
                                                    as="a"
                                                    href={activeDeposit.proof_meta.download_url}
                                                    target="_blank"
                                                    size="xs"
                                                    variant="outline"
                                                    borderRadius="lg"
                                                >
                                                    Download Proof
                                                </Button>
                                            </VStack>
                                        </Flex>
                                    ) : (
                                        <Box p={3} borderRadius="xl" bg="#F8FAFC" borderWidth="1px" borderStyle="dashed" borderColor="#CBD5E1">
                                            <Text fontSize="xs" color="#667085" fontWeight="600">
                                                No screenshot proof file uploaded with this request.
                                            </Text>
                                        </Box>
                                    )}
                                </Box>

                                {/* Notes & Decision Inputs */}
                                <Box>
                                    <Flex justify="space-between" mb={1}>
                                        <Text fontSize="xs" fontWeight="700" color="#344054">Admin Notes (Internal)</Text>
                                        <Text fontSize="11px" color="#667085">{adminNote.length}/500</Text>
                                    </Flex>
                                    <Textarea
                                        rows={2}
                                        maxLength={500}
                                        borderRadius="xl"
                                        fontSize="xs"
                                        placeholder="Add internal audit notes (required when rejecting)..."
                                        value={adminNote}
                                        disabled={activeDeposit.status !== 'pending'}
                                        onChange={(e) => setAdminNote(e.target.value)}
                                    />
                                </Box>

                                <Box>
                                    <Text fontSize="xs" fontWeight="700" color="#344054" mb={1}>
                                        User-Facing Decision Message (Optional)
                                    </Text>
                                    <Input
                                        size="sm"
                                        borderRadius="xl"
                                        maxLength={500}
                                        placeholder="Optional message sent in user notification..."
                                        value={decisionMessage}
                                        disabled={activeDeposit.status !== 'pending'}
                                        onChange={(e) => setDecisionMessage(e.target.value)}
                                    />
                                </Box>

                                {/* Verification History */}
                                <Box p={3.5} borderRadius="xl" borderWidth="1px" borderColor="#E5EAF2" bg="#F8FAFC">
                                    <Text fontSize="11px" fontWeight="800" color="#101828" textTransform="uppercase" mb={2.5}>
                                        Verification History
                                    </Text>
                                    <VStack align="stretch" gap={2}>
                                        {(activeDeposit.verification_history || []).map((ev, i) => (
                                            <Flex key={i} justify="space-between" align="flex-start" gap={2} fontSize="xs">
                                                <HStack gap={2} align="flex-start">
                                                    <Box
                                                        mt={1.5}
                                                        w="7px"
                                                        h="7px"
                                                        borderRadius="full"
                                                        bg={ev.action === 'approved' ? '#12B76A' : ev.action === 'rejected' ? '#F04438' : '#155EEF'}
                                                        flexShrink={0}
                                                    />
                                                    <Box>
                                                        <Text fontWeight="700" color="#101828">{ev.label}</Text>
                                                        {ev.note && <Text fontSize="11px" color="#475467">{ev.note}</Text>}
                                                        <Text fontSize="10px" color="#667085">{formatDateTime(ev.at)}</Text>
                                                    </Box>
                                                </HStack>
                                                <Text fontSize="11px" fontWeight="600" color="#667085">{ev.actor_name}</Text>
                                            </Flex>
                                        ))}
                                    </VStack>
                                </Box>
                            </VStack>

                            {/* Drawer Footer Actions */}
                            <Box px={5} py={4} borderTopWidth="1px" borderColor="#F1F5F9" bg="#FFFFFF">
                                {activeDeposit.status === 'pending' ? (
                                    <VStack align="stretch" gap={2}>
                                        <Text fontSize="11px" fontWeight="700" color="#475467">Your Decision</Text>
                                        <SimpleGrid columns={2} gap={2.5}>
                                            <Button
                                                h="auto"
                                                py={2.5}
                                                bg="#12B76A"
                                                color="white"
                                                borderRadius="xl"
                                                _hover={{ bg: '#059669' }}
                                                flexDirection="column"
                                                gap={0.5}
                                                disabled={submitting}
                                                onClick={handleApprove}
                                            >
                                                <Text fontSize="xs" fontWeight="800">✓ Approve Deposit</Text>
                                                <Text fontSize="10px" fontWeight="500" color="whiteAlpha.900">
                                                    Add balance to user wallet
                                                </Text>
                                            </Button>
                                            <Button
                                                h="auto"
                                                py={2.5}
                                                bg="#FEF3F2"
                                                color="#D92D20"
                                                borderWidth="1px"
                                                borderColor="#FECDCA"
                                                borderRadius="xl"
                                                _hover={{ bg: '#FEE4E2' }}
                                                flexDirection="column"
                                                gap={0.5}
                                                disabled={submitting}
                                                onClick={handleReject}
                                            >
                                                <Text fontSize="xs" fontWeight="800">✕ Reject Deposit</Text>
                                                <Text fontSize="10px" fontWeight="500" color="#B42318">
                                                    Keep balance unchanged
                                                </Text>
                                            </Button>
                                        </SimpleGrid>
                                    </VStack>
                                ) : (
                                    <Flex p={3} borderRadius="xl" bg={activeDeposit.status === 'approved' ? '#ECFDF3' : '#FEF3F2'} align="center" justify="space-between">
                                        <Text fontSize="xs" fontWeight="800" color={activeDeposit.status === 'approved' ? '#027A48' : '#B42318'}>
                                            Already {activeDeposit.status.toUpperCase()} — Protected against duplicate processing.
                                        </Text>
                                        <Button size="xs" variant="outline" bg="white" onClick={() => setActiveDeposit(null)}>Close</Button>
                                    </Flex>
                                )}
                            </Box>
                        </Box>
                    </Flex>
                </Portal>
            )}

            {/* 6. Full-Size Zoomable Proof Viewer Modal */}
            {zoomUrl && (
                <Portal>
                    <Flex
                        position="fixed"
                        inset={0}
                        zIndex={1700}
                        bg="rgba(15, 23, 42, 0.84)"
                        align="center"
                        justify="center"
                        p={4}
                        onClick={() => setZoomUrl(null)}
                    >
                        <Box
                            bg="#0F172A"
                            borderRadius="2xl"
                            borderWidth="1px"
                            borderColor="whiteAlpha.200"
                            maxW="920px"
                            w="full"
                            overflow="hidden"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <Flex px={4} py={3} bg="#1E293B" justify="space-between" align="center" flexWrap="wrap" gap={2}>
                                <Text fontSize="xs" fontWeight="800" color="white">Payment Proof Full-Size Inspector</Text>
                                <HStack gap={2}>
                                    <Button size="xs" variant="outline" color="white" borderColor="whiteAlpha.300" onClick={() => setZoomScale((z) => Math.max(0.5, z - 0.25))}>-</Button>
                                    <Text fontSize="xs" color="white" fontWeight="700">{Math.round(zoomScale * 100)}%</Text>
                                    <Button size="xs" variant="outline" color="white" borderColor="whiteAlpha.300" onClick={() => setZoomScale((z) => Math.min(3, z + 0.25))}>+</Button>
                                    <Button size="xs" variant="outline" color="white" borderColor="whiteAlpha.300" onClick={() => setZoomScale(1)}>Reset</Button>
                                    <Button as="a" href={`${zoomUrl}?download=1`} target="_blank" size="xs" bg="#155EEF" color="white">Download</Button>
                                    <Button size="xs" variant="ghost" color="white" onClick={() => setZoomUrl(null)}><CloseIcon size={16} /></Button>
                                </HStack>
                            </Flex>
                            <Flex maxH="78vh" overflow="auto" p={5} align="center" justify="center">
                                <img
                                    src={zoomUrl}
                                    alt="Full-Size Payment Proof"
                                    style={{
                                        transform: `scale(${zoomScale})`,
                                        transformOrigin: 'center center',
                                        transition: 'transform 0.15s ease',
                                        maxHeight: '70vh',
                                        borderRadius: '8px',
                                    }}
                                />
                            </Flex>
                        </Box>
                    </Flex>
                </Portal>
            )}
        </Box>
    );
};

export default DepositsManagementModule;
