import React, { useState, useEffect, useCallback } from 'react';
import {
    Box,
    Flex,
    Grid,
    HStack,
    VStack,
    Text,
    Button,
    Input,
    Spinner,
    Badge,
} from '@chakra-ui/react';
import adminApi from '../../../services/adminApi';
import { toaster } from '../../../components/feedback/toaster';
import { MigratePayDateRangePicker } from '../../../components/common/MigratePayCalendar';
import {
    AdminKpiCard,
    AdminHeroBanner,
    StatusPill,
    UserAvatarBadge,
    formatMoney,
    formatDateTime,
    exportRowsToCsv,
} from '../../../components/admin/AdminUiPrimitives';
import {
    DealsIcon,
    PlayIcon,
    AlertTriangleIcon,
    ClockIcon,
    CheckCircleIcon,
    DownloadIcon,
    SearchIcon,
    RefreshIcon,
    FilterIcon,
    EyeIcon,
    MoreVerticalIcon,
    SlidersIcon,
    ChatIcon,
} from '../../../components/common/Icons';
import { DisputeWorkspacePage } from './DisputeWorkspacePage';

const DisputesHeroIllustration = () => (
    <Box w="124px" h="88px" borderRadius="xl" overflow="hidden" bg="rgba(255,255,255,0.12)" borderWidth="1px" borderColor="whiteAlpha.300" p={1.5}>
        <svg viewBox="0 0 140 96" width="100%" height="100%" fill="none">
            <defs>
                <linearGradient id="dspHeroBg" x1="0" y1="0" x2="140" y2="96" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#1E40AF" />
                    <stop offset="100%" stopColor="#3B82F6" />
                </linearGradient>
            </defs>
            <rect width="140" height="96" rx="12" fill="url(#dspHeroBg)" />
            {/* Laptop / desk */}
            <rect x="44" y="64" width="52" height="24" rx="5" fill="#0F172A" />
            <rect x="52" y="69" width="36" height="3" rx="1.5" fill="#38BDF8" opacity="0.6" />
            {/* Support specialist silhouette with headset */}
            <path d="M22 92C22 76 34 68 48 68C62 68 72 76 72 92" fill="#1D4ED8" />
            <circle cx="46" cy="44" r="14" fill="#FDE68A" />
            <path d="M32 42C32 33 38 28 46 28C54 28 60 33 60 42" stroke="#1E293B" strokeWidth="4" strokeLinecap="round" />
            <circle cx="32" cy="45" r="4" fill="#1E293B" />
            <path d="M32 47C34 54 40 55 46 54" stroke="#1E293B" strokeWidth="2.5" strokeLinecap="round" />
            {/* Floating dispute message bubble */}
            <rect x="72" y="20" width="52" height="30" rx="8" fill="#FFFFFF" opacity="0.96" />
            <rect x="81" y="29" width="34" height="4" rx="2" fill="#155EEF" />
            <rect x="81" y="37" width="24" height="4" rx="2" fill="#94A3B8" />
            <path d="M78 50L72 56V46" fill="#FFFFFF" opacity="0.96" />
        </svg>
    </Box>
);

const ProjectThumbBadge = ({ category }) => {
    const label = String(category || 'Deal').slice(0, 2).toUpperCase();
    return (
        <Flex
            w="38px"
            h="38px"
            borderRadius="xl"
            bg="linear-gradient(135deg, #EFF6FF 0%, #DBEAFE 100%)"
            borderWidth="1px"
            borderColor="#BFDBFE"
            color="#155EEF"
            fontSize="11px"
            fontWeight="900"
            align="center"
            justify="center"
            flexShrink={0}
        >
            {label}
        </Flex>
    );
};

export const DealsManagementModule = ({ initialSubId = null, onNavigate = null }) => {
    const [summary, setSummary] = useState({
        total_deals: 0,
        ongoing_deals: 0,
        active_disputes: 0,
        awaiting_response: 0,
        resolved_disputes: 0,
    });
    const [rows, setRows] = useState([]);
    const [staff, setStaff] = useState([]);
    const [loading, setLoading] = useState(true);
    const [pagination, setPagination] = useState({ total: 0, per_page: 10, current_page: 1, last_page: 1 });

    // Filters matching approved Disputes & Deals design + full case filters
    const [search, setSearch] = useState('');
    const [dealStatus, setDealStatus] = useState('all');
    const [disputeStatus, setDisputeStatus] = useState('all');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [datePreset, setDatePreset] = useState('custom');
    const [priority, setPriority] = useState('all');
    const [assignedTo, setAssignedTo] = useState('all');
    const [unreadOnly, setUnreadOnly] = useState(false);
    const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(10);

    // Quick row menu + active Workspace view
    const [openMenuId, setOpenMenuId] = useState(null);
    const [workspaceTarget, setWorkspaceTarget] = useState(
        initialSubId ? { id: Number(initialSubId), by: 'deal' } : null
    );

    useEffect(() => {
        if (initialSubId) {
            setWorkspaceTarget({ id: Number(initialSubId), by: 'deal' });
        }
    }, [initialSubId]);

    const fetchDisputes = useCallback(async (customPage = page) => {
        setLoading(true);
        try {
            const res = await adminApi.getDisputes({
                search: search.trim() || undefined,
                deal_status: dealStatus,
                dispute_status: disputeStatus,
                date_from: dateFrom || undefined,
                date_to: dateTo || undefined,
                priority,
                assigned_to: assignedTo,
                unread_only: unreadOnly ? '1' : undefined,
                page: customPage,
                per_page: perPage,
            });
            if (res?.success) {
                setSummary(res.summary || {});
                setRows(Array.isArray(res.rows) ? res.rows : []);
                setStaff(Array.isArray(res.staff) ? res.staff : []);
                setPagination(res.pagination || { total: 0, per_page: perPage, current_page: customPage, last_page: 1 });
            }
        } catch (err) {
            toaster.create({
                title: 'Failed to Load Disputes & Deals',
                description: err?.response?.data?.message || 'Unable to query platform deals and disputes.',
                type: 'error',
            });
        } finally {
            setLoading(false);
        }
    }, [search, dealStatus, disputeStatus, dateFrom, dateTo, priority, assignedTo, unreadOnly, page, perPage]);

    useEffect(() => {
        if (!workspaceTarget) {
            fetchDisputes(page);
        }
    }, [page, perPage, dealStatus, disputeStatus, priority, assignedTo, unreadOnly, dateFrom, dateTo, workspaceTarget]);

    const handleResetFilters = () => {
        setSearch('');
        setDealStatus('all');
        setDisputeStatus('all');
        setDateFrom('');
        setDateTo('');
        setDatePreset('custom');
        setPriority('all');
        setAssignedTo('all');
        setUnreadOnly(false);
        setPage(1);
    };

    const handleExportCsv = () => {
        exportRowsToCsv(
            `migratepay-disputes-deals-${new Date().toISOString().slice(0, 10)}.csv`,
            ['Deal ID', 'Dispute ID', 'Project', 'Category', 'Buyer', 'Seller', 'Amount', 'Deal Status', 'Dispute Status', 'Priority', 'Last Activity'],
            rows.map((r) => [
                r.deal_id,
                r.dispute?.dispute_code || 'None',
                r.title,
                r.category,
                `${r.buyer?.name || ''} (@${r.buyer?.username || ''})`,
                `${r.seller?.name || ''} (@${r.seller?.username || ''})`,
                r.amount,
                r.deal_status,
                r.dispute?.status || 'none',
                r.dispute?.priority || '—',
                r.last_activity || '',
            ])
        );
        toaster.create({ title: 'Report Exported', description: `${rows.length} rows exported to CSV.`, type: 'success' });
    };

    const openRowWorkspace = (row) => {
        setOpenMenuId(null);
        if (row.dispute?.id) {
            setWorkspaceTarget({ id: row.dispute.id, by: 'report' });
        } else {
            setWorkspaceTarget({ id: row.deal_pk, by: 'deal' });
        }
    };

    if (workspaceTarget) {
        return (
            <DisputeWorkspacePage
                targetId={workspaceTarget.id}
                lookupBy={workspaceTarget.by}
                onBack={() => {
                    setWorkspaceTarget(null);
                    fetchDisputes(page);
                }}
                onOpenUser={onNavigate ? (userId) => onNavigate('Users', userId) : undefined}
                onOpenProject={onNavigate ? (dealId) => onNavigate('Projects', dealId) : undefined}
                onUpdated={() => fetchDisputes(page)}
            />
        );
    }

    const total = Number(pagination.total || 0);
    const startItem = total === 0 ? 0 : (pagination.current_page - 1) * pagination.per_page + 1;
    const endItem = Math.min(total, pagination.current_page * pagination.per_page);

    return (
        <VStack align="stretch" gap={5}>
            {/* Approved Blue Gradient Banner */}
            <AdminHeroBanner
                illustration={<DisputesHeroIllustration />}
                title="Disputes & Deals"
                subtitle="Manage deal disputes, support users and resolve issues efficiently."
                actions={
                    <Button
                        size="sm"
                        h="40px"
                        px={4}
                        bg="white"
                        color="#101828"
                        borderRadius="xl"
                        fontWeight="800"
                        fontSize="xs"
                        boxShadow="0 4px 12px rgba(15, 23, 42, 0.14)"
                        _hover={{ bg: '#F8FAFC' }}
                        leftIcon={<DownloadIcon size={15} color="#155EEF" />}
                        onClick={handleExportCsv}
                    >
                        Export Report
                    </Button>
                }
            />

            {/* 5 Distinct KPI Cards */}
            <Grid templateColumns={{ base: 'repeat(1, 1fr)', sm: 'repeat(2, 1fr)', lg: 'repeat(5, 1fr)' }} gap={4}>
                <AdminKpiCard
                    label="Total Deals"
                    value={Number(summary.total_deals || 0).toLocaleString()}
                    subLabel="All recorded contracts"
                    icon={<DealsIcon size={20} />}
                    iconBg="#155EEF"
                    gradient="linear-gradient(145deg, #EFF6FF 0%, #FFFFFF 82%)"
                    borderColor="#DBEAFE"
                    waveColor="#3B82F6"
                    onClick={() => { setDealStatus('all'); setDisputeStatus('all'); setPage(1); }}
                />
                <AdminKpiCard
                    label="Ongoing Deals"
                    value={Number(summary.ongoing_deals || 0).toLocaleString()}
                    subLabel="Active escrow flow"
                    icon={<PlayIcon size={18} />}
                    iconBg="#0EA5E9"
                    gradient="linear-gradient(145deg, #F0F9FF 0%, #FFFFFF 82%)"
                    borderColor="#BAE6FD"
                    waveColor="#0EA5E9"
                    onClick={() => { setDealStatus('ongoing'); setDisputeStatus('all'); setPage(1); }}
                />
                <AdminKpiCard
                    label="Active Disputes"
                    value={Number(summary.active_disputes || 0).toLocaleString()}
                    subLabel="Open & under review"
                    icon={<AlertTriangleIcon size={19} />}
                    iconBg="#F04438"
                    gradient="linear-gradient(145deg, #FEF3F2 0%, #FFFFFF 82%)"
                    borderColor="#FECDCA"
                    waveColor="#F04438"
                    onClick={() => { setDealStatus('all'); setDisputeStatus('active'); setPage(1); }}
                />
                <AdminKpiCard
                    label="Awaiting Response"
                    value={Number(summary.awaiting_response || 0).toLocaleString()}
                    subLabel="Pending party reply"
                    icon={<ClockIcon size={19} />}
                    iconBg="#7C3AED"
                    gradient="linear-gradient(145deg, #F5F3FF 0%, #FFFFFF 82%)"
                    borderColor="#DDD6FE"
                    waveColor="#7C3AED"
                    onClick={() => { setDealStatus('all'); setDisputeStatus('awaiting'); setPage(1); }}
                />
                <AdminKpiCard
                    label="Resolved Disputes"
                    value={Number(summary.resolved_disputes || 0).toLocaleString()}
                    subLabel="Resolved & closed"
                    icon={<CheckCircleIcon size={19} />}
                    iconBg="#12B76A"
                    gradient="linear-gradient(145deg, #ECFDF3 0%, #FFFFFF 82%)"
                    borderColor="#ABEFC6"
                    waveColor="#12B76A"
                    onClick={() => { setDealStatus('all'); setDisputeStatus('resolved'); setPage(1); }}
                />
            </Grid>

            {/* Filter & Search Bar Card */}
            <Box
                bg="white"
                borderRadius="2xl"
                borderWidth="1px"
                borderColor="#E5EAF2"
                p={4}
                boxShadow="0 2px 8px rgba(15, 23, 42, 0.03)"
            >
                <Flex gap={3} align="flex-end" flexWrap="wrap">
                    <Box flex="1 1 250px" minW="220px">
                        <Text fontSize="11px" fontWeight="700" color="#667085" mb={1}>Search</Text>
                        <Flex align="center" borderWidth="1px" borderColor="#D0D5DD" borderRadius="xl" px={3} h="38px" bg="#FFFFFF">
                            <SearchIcon size={15} color="#667085" />
                            <Input
                                border="none"
                                _focus={{ boxShadow: 'none' }}
                                fontSize="xs"
                                placeholder="Search by deal ID, project, buyer or seller..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        setPage(1);
                                        fetchDisputes(1);
                                    }
                                }}
                            />
                        </Flex>
                    </Box>

                    <Box minW="140px">
                        <Text fontSize="11px" fontWeight="700" color="#667085" mb={1}>Deal Status</Text>
                        <select
                            value={dealStatus}
                            onChange={(e) => { setDealStatus(e.target.value); setPage(1); }}
                            style={{
                                height: '38px',
                                borderRadius: '12px',
                                border: '1px solid #D0D5DD',
                                padding: '0 10px',
                                fontSize: '12px',
                                fontWeight: 700,
                                color: '#101828',
                                background: 'white',
                                width: '100%',
                            }}
                        >
                            <option value="all">All Deals</option>
                            <option value="ongoing">Ongoing</option>
                            <option value="buyer_review">Buyer Review</option>
                            <option value="disputed">Disputed</option>
                            <option value="completed">Completed</option>
                            <option value="cancelled">Cancelled</option>
                            <option value="awaiting_acceptance">Awaiting Acceptance</option>
                        </select>
                    </Box>

                    <Box minW="160px">
                        <Text fontSize="11px" fontWeight="700" color="#667085" mb={1}>Dispute Status</Text>
                        <select
                            value={disputeStatus}
                            onChange={(e) => { setDisputeStatus(e.target.value); setPage(1); }}
                            style={{
                                height: '38px',
                                borderRadius: '12px',
                                border: '1px solid #D0D5DD',
                                padding: '0 10px',
                                fontSize: '12px',
                                fontWeight: 700,
                                color: '#101828',
                                background: 'white',
                                width: '100%',
                            }}
                        >
                            <option value="all">All Status</option>
                            <option value="active">Active Disputes</option>
                            <option value="open">Open</option>
                            <option value="under_review">Under Review</option>
                            <option value="awaiting_buyer">Awaiting Buyer</option>
                            <option value="awaiting_seller">Awaiting Seller</option>
                            <option value="escalated">Escalated</option>
                            <option value="resolved">Resolved</option>
                            <option value="closed">Closed</option>
                            <option value="none">No Dispute</option>
                        </select>
                    </Box>

                    <Box>
                        <Text fontSize="11px" fontWeight="700" color="#667085" mb={1}>Date Range</Text>
                        <MigratePayDateRangePicker
                            dateFrom={dateFrom}
                            dateTo={dateTo}
                            preset={datePreset}
                            onApply={({ dateFrom: f, dateTo: t, preset: p }) => {
                                setDateFrom(f);
                                setDateTo(t);
                                setDatePreset(p || 'custom');
                                setPage(1);
                            }}
                            onClear={() => {
                                setDateFrom('');
                                setDateTo('');
                                setDatePreset('custom');
                                setPage(1);
                            }}
                            size="sm"
                            h="38px"
                            minW="210px"
                            placeholder="Last 30 Days / Range"
                        />
                    </Box>

                    <HStack gap={2}>
                        <Button
                            size="sm"
                            h="38px"
                            variant="outline"
                            borderColor="#D0D5DD"
                            borderRadius="xl"
                            fontSize="xs"
                            fontWeight="700"
                            leftIcon={<SlidersIcon size={13} />}
                            onClick={() => setShowAdvancedFilters((v) => !v)}
                        >
                            More
                        </Button>
                        <Button
                            size="sm"
                            h="38px"
                            variant="outline"
                            borderColor="#D0D5DD"
                            borderRadius="xl"
                            fontSize="xs"
                            fontWeight="700"
                            leftIcon={<RefreshIcon size={13} />}
                            onClick={handleResetFilters}
                        >
                            Reset
                        </Button>
                        <Button
                            size="sm"
                            h="38px"
                            bg="#155EEF"
                            color="white"
                            borderRadius="xl"
                            fontSize="xs"
                            fontWeight="800"
                            px={4}
                            _hover={{ bg: '#1D4ED8' }}
                            leftIcon={<FilterIcon size={13} />}
                            onClick={() => {
                                setPage(1);
                                fetchDisputes(1);
                            }}
                        >
                            Filter
                        </Button>
                    </HStack>
                </Flex>

                {showAdvancedFilters && (
                    <Flex mt={3} pt={3} borderTopWidth="1px" borderColor="#F1F5F9" gap={3} flexWrap="wrap" align="center">
                        <Box minW="160px">
                            <select
                                value={priority}
                                onChange={(e) => { setPriority(e.target.value); setPage(1); }}
                                style={{
                                    height: '34px',
                                    borderRadius: '10px',
                                    border: '1px solid #D0D5DD',
                                    padding: '0 10px',
                                    fontSize: '12px',
                                    fontWeight: 600,
                                    width: '100%',
                                }}
                            >
                                <option value="all">All Priorities</option>
                                <option value="urgent">Urgent</option>
                                <option value="high">High</option>
                                <option value="normal">Normal</option>
                                <option value="low">Low</option>
                            </select>
                        </Box>

                        <Box minW="180px">
                            <select
                                value={assignedTo}
                                onChange={(e) => { setAssignedTo(e.target.value); setPage(1); }}
                                style={{
                                    height: '34px',
                                    borderRadius: '10px',
                                    border: '1px solid #D0D5DD',
                                    padding: '0 10px',
                                    fontSize: '12px',
                                    fontWeight: 600,
                                    width: '100%',
                                }}
                            >
                                <option value="all">All Assigned Staff</option>
                                <option value="unassigned">Unassigned Cases</option>
                                {staff.map((st) => (
                                    <option key={st.id} value={st.id}>{st.name}</option>
                                ))}
                            </select>
                        </Box>

                        <Button
                            size="xs"
                            h="34px"
                            borderRadius="10px"
                            variant={unreadOnly ? 'solid' : 'outline'}
                            bg={unreadOnly ? '#155EEF' : 'white'}
                            color={unreadOnly ? 'white' : '#344054'}
                            borderColor="#D0D5DD"
                            leftIcon={<ChatIcon size={13} />}
                            onClick={() => { setUnreadOnly((u) => !u); setPage(1); }}
                        >
                            Unread Conversations Only
                        </Button>
                    </Flex>
                )}
            </Box>

            {/* Main Table Card */}
            <Box
                bg="white"
                borderRadius="2xl"
                borderWidth="1px"
                borderColor="#E5EAF2"
                boxShadow="0 2px 10px rgba(15, 23, 42, 0.04)"
                overflow="hidden"
            >
                {loading ? (
                    <Flex justify="center" align="center" py={16} gap={3}>
                        <Spinner color="#155EEF" />
                        <Text fontSize="sm" color="#667085" fontWeight="600">Loading platform deals &amp; disputes...</Text>
                    </Flex>
                ) : rows.length === 0 ? (
                    <Flex direction="column" align="center" py={14} px={6} textAlign="center" gap={2}>
                        <Flex w="52px" h="52px" borderRadius="full" bg="#EFF6FF" color="#155EEF" align="center" justify="center" mb={1}>
                            <DealsIcon size={24} />
                        </Flex>
                        <Text fontSize="md" fontWeight="800" color="#101828">No matching deals or disputes found</Text>
                        <Text fontSize="xs" color="#667085" maxW="420px">
                            Adjust your search terms or filter selections to inspect active deals and open dispute cases.
                        </Text>
                        <Button size="xs" mt={2} variant="outline" onClick={handleResetFilters}>Clear All Filters</Button>
                    </Flex>
                ) : (
                    <Box overflowX="auto">
                        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '1040px' }}>
                            <thead>
                                <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E5EAF2' }}>
                                    {['Deal ID', 'Project', 'Buyer', 'Seller', 'Amount', 'Deal Status', 'Dispute Status', 'Last Activity', 'Actions'].map((col) => (
                                        <th
                                            key={col}
                                            style={{
                                                padding: '13px 16px',
                                                textAlign: 'left',
                                                fontSize: '12px',
                                                fontWeight: 800,
                                                color: '#344054',
                                                whiteSpace: 'nowrap',
                                            }}
                                        >
                                            {col}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((row) => {
                                    const dispStatus = row.dispute?.status || 'none';
                                    const hasActiveDispute = row.dispute?.id && !['resolved', 'closed', 'none'].includes(String(dispStatus).toLowerCase());
                                    return (
                                        <tr
                                            key={row.deal_pk}
                                            style={{
                                                borderBottom: '1px solid #F1F5F9',
                                                transition: 'background 0.14s ease',
                                            }}
                                            onMouseEnter={(e) => { e.currentTarget.style.background = '#F8FAFC'; }}
                                            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                                        >
                                            <td style={{ padding: '14px 16px', whiteSpace: 'nowrap' }}>
                                                <HStack gap={3}>
                                                    <ProjectThumbBadge category={row.category} />
                                                    <Box>
                                                        <Text fontSize="xs" fontWeight="900" color="#101828">#{row.deal_id}</Text>
                                                        {row.dispute?.dispute_code && (
                                                            <Text fontSize="10.5px" fontWeight="700" color="#F04438">{row.dispute.dispute_code}</Text>
                                                        )}
                                                    </Box>
                                                </HStack>
                                            </td>

                                            <td style={{ padding: '14px 16px', maxWidth: '210px' }}>
                                                <Text fontSize="xs" fontWeight="800" color="#101828" noOfLines={1}>
                                                    {row.title}
                                                </Text>
                                                <Text fontSize="11px" color="#667085" noOfLines={1}>
                                                    {row.category || 'Standard Escrow'}
                                                </Text>
                                            </td>

                                            <td style={{ padding: '14px 16px' }}>
                                                <HStack gap={2.5}>
                                                    <UserAvatarBadge name={row.buyer?.name} photo={row.buyer?.avatar} size="32px" />
                                                    <Box minW={0}>
                                                        <Text fontSize="xs" fontWeight="800" color="#101828" noOfLines={1}>
                                                            {row.buyer?.name || 'Unlinked'}
                                                        </Text>
                                                        <Text fontSize="11px" color="#667085" noOfLines={1}>
                                                            @{row.buyer?.username || 'user'}
                                                        </Text>
                                                    </Box>
                                                </HStack>
                                            </td>

                                            <td style={{ padding: '14px 16px' }}>
                                                <HStack gap={2.5}>
                                                    <UserAvatarBadge name={row.seller?.name} photo={row.seller?.avatar} size="32px" />
                                                    <Box minW={0}>
                                                        <Text fontSize="xs" fontWeight="800" color="#101828" noOfLines={1}>
                                                            {row.seller?.name || 'Unlinked'}
                                                        </Text>
                                                        <Text fontSize="11px" color="#667085" noOfLines={1}>
                                                            {row.seller?.username ? `@${row.seller.username}` : row.seller?.email}
                                                        </Text>
                                                    </Box>
                                                </HStack>
                                            </td>

                                            <td style={{ padding: '14px 16px', whiteSpace: 'nowrap' }}>
                                                <Text fontSize="xs" fontWeight="900" color="#101828">
                                                    {formatMoney(row.amount)}
                                                </Text>
                                            </td>

                                            <td style={{ padding: '14px 16px', whiteSpace: 'nowrap' }}>
                                                <StatusPill status={row.deal_status} />
                                            </td>

                                            <td style={{ padding: '14px 16px', whiteSpace: 'nowrap' }}>
                                                <HStack gap={1.5}>
                                                    <StatusPill
                                                        status={dispStatus}
                                                        label={
                                                            !row.dispute?.id
                                                                ? 'None'
                                                                : String(dispStatus)
                                                                      .replace(/_/g, ' ')
                                                                      .replace(/\b\w/g, (m) => m.toUpperCase())
                                                        }
                                                    />
                                                    {Number(row.dispute?.unread_admin_count || 0) > 0 && (
                                                        <Badge bg="#155EEF" color="white" borderRadius="full" fontSize="10px" px={1.5}>
                                                            {row.dispute.unread_admin_count}
                                                        </Badge>
                                                    )}
                                                </HStack>
                                            </td>

                                            <td style={{ padding: '14px 16px', whiteSpace: 'nowrap' }}>
                                                <Text fontSize="11.5px" fontWeight="600" color="#475467">
                                                    {formatDateTime(row.last_activity)}
                                                </Text>
                                                {row.dispute?.assigned_name && (
                                                    <Text fontSize="10.5px" color="#667085">
                                                        Agent: {row.dispute.assigned_name}
                                                    </Text>
                                                )}
                                            </td>

                                            <td style={{ padding: '14px 16px', whiteSpace: 'nowrap', position: 'relative' }}>
                                                <HStack gap={1.5}>
                                                    <Button
                                                        size="xs"
                                                        h="30px"
                                                        px={3}
                                                        variant="outline"
                                                        borderColor={hasActiveDispute ? '#B2DDFF' : '#D0D5DD'}
                                                        bg={hasActiveDispute ? '#EFF8FF' : 'white'}
                                                        color={hasActiveDispute ? '#155EEF' : '#344054'}
                                                        borderRadius="lg"
                                                        fontWeight="800"
                                                        leftIcon={<EyeIcon size={13} />}
                                                        onClick={() => openRowWorkspace(row)}
                                                    >
                                                        {row.dispute?.id ? 'Manage' : 'View'}
                                                    </Button>

                                                    <Box position="relative">
                                                        <Button
                                                            size="xs"
                                                            h="30px"
                                                            w="28px"
                                                            p={0}
                                                            variant="ghost"
                                                            color="#667085"
                                                            onClick={() => setOpenMenuId((cur) => (cur === row.deal_pk ? null : row.deal_pk))}
                                                            aria-label="More deal actions"
                                                        >
                                                            <MoreVerticalIcon size={14} />
                                                        </Button>

                                                        {openMenuId === row.deal_pk && (
                                                            <Box
                                                                position="absolute"
                                                                right={0}
                                                                top="34px"
                                                                w="190px"
                                                                bg="white"
                                                                borderWidth="1px"
                                                                borderColor="#E2E8F0"
                                                                borderRadius="xl"
                                                                boxShadow="lg"
                                                                zIndex={30}
                                                                py={1.5}
                                                            >
                                                                <Box
                                                                    as="button"
                                                                    w="100%"
                                                                    textAlign="left"
                                                                    px={3}
                                                                    py={2}
                                                                    fontSize="xs"
                                                                    fontWeight="700"
                                                                    color="#101828"
                                                                    _hover={{ bg: '#F8FAFC' }}
                                                                    onClick={() => openRowWorkspace(row)}
                                                                >
                                                                    {row.dispute?.id ? 'Open Dispute Workspace' : 'Inspect Deal Case'}
                                                                </Box>
                                                                {onNavigate && (
                                                                    <Box
                                                                        as="button"
                                                                        w="100%"
                                                                        textAlign="left"
                                                                        px={3}
                                                                        py={2}
                                                                        fontSize="xs"
                                                                        fontWeight="700"
                                                                        color="#344054"
                                                                        _hover={{ bg: '#F8FAFC' }}
                                                                        onClick={() => {
                                                                            setOpenMenuId(null);
                                                                            onNavigate('Projects', row.deal_pk);
                                                                        }}
                                                                    >
                                                                        View Project Submission
                                                                    </Box>
                                                                )}
                                                                {onNavigate && row.buyer?.id && (
                                                                    <Box
                                                                        as="button"
                                                                        w="100%"
                                                                        textAlign="left"
                                                                        px={3}
                                                                        py={2}
                                                                        fontSize="xs"
                                                                        fontWeight="700"
                                                                        color="#344054"
                                                                        _hover={{ bg: '#F8FAFC' }}
                                                                        onClick={() => {
                                                                            setOpenMenuId(null);
                                                                            onNavigate('Users', row.buyer.id);
                                                                        }}
                                                                    >
                                                                        Inspect Buyer Profile
                                                                    </Box>
                                                                )}
                                                            </Box>
                                                        )}
                                                    </Box>
                                                </HStack>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </Box>
                )}

                {/* Pagination Footer */}
                <Flex
                    px={5}
                    py={3.5}
                    borderTopWidth="1px"
                    borderColor="#F1F5F9"
                    justify="space-between"
                    align="center"
                    flexWrap="wrap"
                    gap={3}
                    bg="#FCFCFD"
                >
                    <Text fontSize="xs" color="#475467" fontWeight="600">
                        Showing {startItem} to {endItem} of {total} deals
                    </Text>

                    <HStack gap={2} align="center">
                        <Button
                            size="xs"
                            variant="outline"
                            borderColor="#D0D5DD"
                            isDisabled={pagination.current_page <= 1}
                            onClick={() => setPage((p) => Math.max(1, p - 1))}
                        >
                            &lt;
                        </Button>
                        <Button
                            size="xs"
                            bg="#155EEF"
                            color="white"
                            minW="28px"
                            _hover={{ bg: '#1D4ED8' }}
                        >
                            {pagination.current_page}
                        </Button>
                        <Text fontSize="xs" color="#667085">/ {pagination.last_page}</Text>
                        <Button
                            size="xs"
                            variant="outline"
                            borderColor="#D0D5DD"
                            isDisabled={pagination.current_page >= pagination.last_page}
                            onClick={() => setPage((p) => Math.min(pagination.last_page, p + 1))}
                        >
                            &gt;
                        </Button>
                        <select
                            value={perPage}
                            onChange={(e) => { setPerPage(Number(e.target.value)); setPage(1); }}
                            style={{
                                height: '28px',
                                borderRadius: '8px',
                                border: '1px solid #D0D5DD',
                                padding: '0 8px',
                                fontSize: '12px',
                                fontWeight: 700,
                            }}
                        >
                            {[10, 25, 50].map((n) => (
                                <option key={n} value={n}>{n} / page</option>
                            ))}
                        </select>
                    </HStack>
                </Flex>
            </Box>
        </VStack>
    );
};
