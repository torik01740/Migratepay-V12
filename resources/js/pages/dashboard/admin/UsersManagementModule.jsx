import React, { useState, useEffect, useCallback } from 'react';
import {
    Box,
    Flex,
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
import { useAuth } from '../../../hooks/useAuth';
import adminApi from '../../../services/adminApi';
import { toaster } from '../../../components/feedback/toaster';
import { AdminKpiCard, formatMoney, formatShortDate } from '../../../components/admin/AdminUiPrimitives';
import { UserProfileWorkspace } from './UserProfileWorkspace';
import {
    UsersIcon,
    CheckCircleIcon,
    PauseIcon,
    VerifiedBadgeIcon,
    ClockIcon,
    BanIcon,
    DownloadIcon,
    SearchIcon,
    FilterIcon,
    RefreshIcon,
    MoreVerticalIcon,
    CloseIcon,
} from '../../../components/common/Icons';

const DirectoryHeroIllustration = () => (
    <svg width="112" height="68" viewBox="0 0 112 68" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="34" cy="24" r="11" fill="#93C5FD" />
        <path d="M16 56C16 44 24 38 34 38C44 38 52 44 52 56" fill="#60A5FA" />
        <circle cx="78" cy="24" r="11" fill="#A7F3D0" />
        <path d="M60 56C60 44 68 38 78 38C88 38 96 44 96 56" fill="#34D399" />
        <circle cx="56" cy="20" r="14" fill="white" />
        <path d="M33 58C33 43 43 36 56 36C69 36 79 43 79 58" fill="#E0E7FF" />
    </svg>
);

const INITIAL_FILTERS = {
    search: '',
    status: 'All',
    kyc_status: 'All',
    user_type: 'all',
    with_deals: 'all',
    registration: 'all',
    min_balance: '',
    max_balance: '',
    min_completion: '',
    role: 'All',
    sort: 'newest',
    per_page: 10,
    page: 1,
};

export const UsersManagementModule = ({ initialUserId = null }) => {
    const { user: currentAdmin } = useAuth();
    const isReadOnlySupport = ['support', 'support-team', 'editorial', 'editorial-team'].includes(
        String(currentAdmin?.role || '').toLowerCase().replace(/\s+/g, '-')
    );

    const [activeUserId, setActiveUserId] = useState(initialUserId || null);
    const [activeUserTab, setActiveUserTab] = useState('overview');

    useEffect(() => {
        if (initialUserId) {
            setActiveUserId(initialUserId);
            setActiveUserTab('overview');
        }
    }, [initialUserId]);

    const [users, setUsers] = useState([]);
    const [summary, setSummary] = useState({
        total_users: 0,
        active_users: 0,
        suspended_users: 0,
        banned_users: 0,
        verified_users: 0,
        pending_kyc: 0,
        rejected_kyc: 0,
        unverified_users: 0,
        new_registrations: 0,
    });
    const [pagination, setPagination] = useState({ total: 0, per_page: 10, current_page: 1, last_page: 1 });
    const [loading, setLoading] = useState(true);

    const [filters, setFilters] = useState(INITIAL_FILTERS);
    const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

    const [selectedIds, setSelectedIds] = useState([]);
    const [bulkMenuOpen, setBulkMenuOpen] = useState(false);
    const [bulkModal, setBulkModal] = useState(null); // { action, title }
    const [bulkReason, setBulkReason] = useState('');
    const [runningBulk, setRunningBulk] = useState(false);

    const [rowMenuId, setRowMenuId] = useState(null);
    const [rowStatusModal, setRowStatusModal] = useState(null); // { user, nextStatus }
    const [rowStatusReason, setRowStatusReason] = useState('');

    const loadDirectory = useCallback(async () => {
        setLoading(true);
        try {
            const res = await adminApi.getUsers({
                search: filters.search || undefined,
                status: filters.status !== 'All' ? filters.status : undefined,
                kyc_status: filters.kyc_status !== 'All' ? filters.kyc_status : undefined,
                user_type: filters.user_type !== 'all' ? filters.user_type : undefined,
                with_deals: filters.with_deals !== 'all' ? filters.with_deals : undefined,
                registration: filters.registration !== 'all' ? filters.registration : undefined,
                min_balance: filters.min_balance || undefined,
                max_balance: filters.max_balance || undefined,
                min_completion: filters.min_completion || undefined,
                role: filters.role !== 'All' ? filters.role : undefined,
                sort: filters.sort,
                per_page: filters.per_page,
                page: filters.page,
            });
            setUsers(res.users || []);
            if (res.summary) setSummary(res.summary);
            if (res.pagination) setPagination(res.pagination);
        } catch (err) {
            toaster.error({ title: 'Directory Load Failed', description: err?.response?.data?.message || 'Unable to fetch registered users.' });
        } finally {
            setLoading(false);
        }
    }, [filters]);

    useEffect(() => {
        const t = setTimeout(() => loadDirectory(), 200);
        return () => clearTimeout(t);
    }, [loadDirectory]);

    const openProfile = (uid, tab = 'overview') => {
        setRowMenuId(null);
        setActiveUserTab(tab);
        setActiveUserId(uid);
    };

    const toggleSelectAll = () => {
        if (selectedIds.length === users.length && users.length > 0) {
            setSelectedIds([]);
        } else {
            setSelectedIds(users.map((u) => u.id));
        }
    };

    const toggleSelectOne = (uid) => {
        setSelectedIds((prev) => (prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]));
    };

    const handleQuickRowStatus = async () => {
        if (!rowStatusModal) return;
        const { user: target, nextStatus } = rowStatusModal;
        if (['Suspended', 'Banned'].includes(nextStatus) && !rowStatusReason.trim()) {
            toaster.error({ title: 'Reason Required', description: `Please specify a reason for ${nextStatus}.` });
            return;
        }
        try {
            const res = await adminApi.updateUserStatus(target.id, nextStatus, rowStatusReason.trim());
            toaster.success({ title: 'Account Updated', description: res.message });
            setRowStatusModal(null);
            setRowStatusReason('');
            loadDirectory();
        } catch (err) {
            toaster.error({ title: 'Action Failed', description: err?.response?.data?.message || 'Unable to update user status.' });
        }
    };

    const handleConfirmBulk = async () => {
        if (!bulkModal || selectedIds.length === 0) return;
        if (bulkModal.action !== 'reactivate' && !bulkReason.trim()) {
            toaster.error({ title: 'Reason Required', description: 'Enter an administrative reason for bulk status action.' });
            return;
        }
        setRunningBulk(true);
        try {
            const res = await adminApi.bulkUsersAction({
                user_ids: selectedIds,
                action: bulkModal.action,
                reason: bulkReason.trim() || undefined,
            });
            toaster.success({ title: 'Bulk Operation Complete', description: res.message });
            setBulkModal(null);
            setBulkReason('');
            setSelectedIds([]);
            loadDirectory();
        } catch (err) {
            toaster.error({ title: 'Bulk Action Failed', description: err?.response?.data?.message || 'Unable to process bulk selection.' });
        } finally {
            setRunningBulk(false);
        }
    };

    if (activeUserId) {
        return (
            <UserProfileWorkspace
                userId={activeUserId}
                initialTab={activeUserTab}
                onBack={() => {
                    setActiveUserId(null);
                    loadDirectory();
                }}
                onUserMutated={loadDirectory}
            />
        );
    }

    const renderStatusPill = (status) => {
        const low = String(status || 'Active').toLowerCase();
        if (low === 'suspended') return <Badge bg="#FFFAEB" color="#B54708" borderWidth="1px" borderColor="#FEDF89" borderRadius="full" px={2.5} fontSize="10.5px">Suspended</Badge>;
        if (low === 'banned') return <Badge bg="#FEF3F2" color="#B42318" borderWidth="1px" borderColor="#FECDCA" borderRadius="full" px={2.5} fontSize="10.5px">Banned</Badge>;
        if (low === 'inactive') return <Badge bg="#F2F4F7" color="#475467" borderWidth="1px" borderColor="#E4E7EC" borderRadius="full" px={2.5} fontSize="10.5px">Inactive</Badge>;
        return <Badge bg="#ECFDF3" color="#027A48" borderWidth="1px" borderColor="#ABEFC6" borderRadius="full" px={2.5} fontSize="10.5px">Active</Badge>;
    };

    const renderKycPill = (kycStatus) => {
        const s = String(kycStatus || 'NOT_VERIFIED').toUpperCase();
        if (s === 'VERIFIED') return <Badge bg="#ECFDF3" color="#027A48" borderWidth="1px" borderColor="#ABEFC6" borderRadius="full" px={2.5} fontSize="10.5px">Verified</Badge>;
        if (s === 'PENDING') return <Badge bg="#FFFAEB" color="#B54708" borderWidth="1px" borderColor="#FEDF89" borderRadius="full" px={2.5} fontSize="10.5px">Pending</Badge>;
        if (s === 'REJECTED') return <Badge bg="#FEF3F2" color="#B42318" borderWidth="1px" borderColor="#FECDCA" borderRadius="full" px={2.5} fontSize="10.5px">Rejected</Badge>;
        return <Badge bg="#F2F4F7" color="#475467" borderWidth="1px" borderColor="#E4E7EC" borderRadius="full" px={2.5} fontSize="10.5px">Unverified</Badge>;
    };

    return (
        <VStack align="stretch" gap={5}>
            {/* Hero Banner */}
            <Flex
                direction={{ base: 'column', md: 'row' }}
                align={{ base: 'flex-start', md: 'center' }}
                justify="space-between"
                gap={4}
                px={{ base: 5, md: 7 }}
                py={5}
                borderRadius="2xl"
                background="linear-gradient(115deg, #2563EB 0%, #4F46E5 55%, #6366F1 100%)"
                color="white"
                boxShadow="0 12px 30px rgba(37, 99, 235, 0.22)"
            >
                <HStack gap={5}>
                    <Box display={{ base: 'none', sm: 'block' }}><DirectoryHeroIllustration /></Box>
                    <Box>
                        <Text fontSize={{ base: '20px', md: '24px' }} fontWeight="900">User Directory</Text>
                        <Text fontSize="13.5px" color="whiteAlpha.900" mt={0.5}>
                            Manage and monitor all registered users, wallet standings &amp; KYC verification requests
                        </Text>
                    </Box>
                </HStack>

                <Button
                    size="sm"
                    h="38px"
                    px={4}
                    borderRadius="xl"
                    bg="white"
                    color="#1D4ED8"
                    fontWeight="800"
                    onClick={() => adminApi.exportUsersCsv(selectedIds)}
                >
                    <HStack gap={1.5}>
                        <DownloadIcon size={15} color="#1D4ED8" />
                        <span>{selectedIds.length > 0 ? `Export Selected (${selectedIds.length})` : 'Export Users'}</span>
                    </HStack>
                </Button>
            </Flex>

            {/* 6 Overview KPI Cards */}
            <SimpleGrid columns={{ base: 2, md: 3, xl: 6 }} gap={3.5}>
                <AdminKpiCard
                    label="Total Users"
                    value={summary.total_users}
                    subLabel={`${summary.new_registrations} new (30d)`}
                    icon={<UsersIcon size={17} color="white" />}
                    iconBg="#2563EB"
                    gradient="linear-gradient(145deg, #EFF6FF 0%, #FFFFFF 82%)"
                    borderColor="#DBEAFE"
                    waveColor="#2563EB"
                    onClick={() => setFilters((p) => ({ ...p, status: 'All', kyc_status: 'All', page: 1 }))}
                />
                <AdminKpiCard
                    label="Active Users"
                    value={summary.active_users}
                    subLabel="Good standing"
                    icon={<CheckCircleIcon size={17} color="white" />}
                    iconBg="#10B981"
                    gradient="linear-gradient(145deg, #ECFDF3 0%, #FFFFFF 82%)"
                    borderColor="#D1FAE5"
                    waveColor="#10B981"
                    onClick={() => setFilters((p) => ({ ...p, status: 'Active', page: 1 }))}
                />
                <AdminKpiCard
                    label="Suspended Users"
                    value={summary.suspended_users}
                    subLabel="Temporarily restricted"
                    icon={<PauseIcon size={17} color="white" />}
                    iconBg="#F59E0B"
                    gradient="linear-gradient(145deg, #FFFBEB 0%, #FFFFFF 82%)"
                    borderColor="#FDE68A"
                    waveColor="#F59E0B"
                    onClick={() => setFilters((p) => ({ ...p, status: 'Suspended', page: 1 }))}
                />
                <AdminKpiCard
                    label="Verified Users"
                    value={summary.verified_users}
                    subLabel={`${summary.unverified_users} unverified`}
                    icon={<VerifiedBadgeIcon size={17} color="white" />}
                    iconBg="#7C3AED"
                    gradient="linear-gradient(145deg, #F5F3FF 0%, #FFFFFF 82%)"
                    borderColor="#EDE9FE"
                    waveColor="#7C3AED"
                    onClick={() => setFilters((p) => ({ ...p, kyc_status: 'VERIFIED', page: 1 }))}
                />
                <AdminKpiCard
                    label="Pending KYC"
                    value={summary.pending_kyc}
                    subLabel={`${summary.rejected_kyc} rejected`}
                    icon={<ClockIcon size={17} color="white" />}
                    iconBg="#0D9488"
                    gradient="linear-gradient(145deg, #F0FDFA 0%, #FFFFFF 82%)"
                    borderColor="#CCFBF1"
                    waveColor="#0D9488"
                    onClick={() => setFilters((p) => ({ ...p, kyc_status: 'PENDING', page: 1 }))}
                />
                <AdminKpiCard
                    label="Banned Users"
                    value={summary.banned_users}
                    subLabel="Permanently blocked"
                    icon={<BanIcon size={17} color="white" />}
                    iconBg="#EF4444"
                    gradient="linear-gradient(145deg, #FEF2F2 0%, #FFFFFF 82%)"
                    borderColor="#FECACA"
                    waveColor="#EF4444"
                    onClick={() => setFilters((p) => ({ ...p, status: 'Banned', page: 1 }))}
                />
            </SimpleGrid>

            {/* Filter Card */}
            <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" p={4} boxShadow="0 2px 10px rgba(15,23,42,0.03)">
                <Flex gap={2.5} flexWrap="wrap" align="center">
                    <Box position="relative" flex={{ base: '1 1 240px', xl: '1.5' }}>
                        <Box position="absolute" left={3} top="50%" transform="translateY(-50%)"><SearchIcon size={14} color="#94A3B8" /></Box>
                        <Input
                            h="36px"
                            pl={8}
                            fontSize="12.5px"
                            borderRadius="xl"
                            placeholder="Search by name, email, phone or User ID..."
                            value={filters.search}
                            onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value, page: 1 }))}
                        />
                    </Box>

                    <Box as="select" h="36px" px={2.5} borderWidth="1px" borderColor="#E2E8F0" borderRadius="xl" fontSize="12px" fontWeight="600" bg="white" value={filters.status} onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value, page: 1 }))}>
                        <option value="All">Account Status: All</option>
                        <option value="Active">Active</option>
                        <option value="Suspended">Suspended</option>
                        <option value="Banned">Banned</option>
                        <option value="Inactive">Inactive</option>
                    </Box>

                    <Box as="select" h="36px" px={2.5} borderWidth="1px" borderColor="#E2E8F0" borderRadius="xl" fontSize="12px" fontWeight="600" bg="white" value={filters.kyc_status} onChange={(e) => setFilters((p) => ({ ...p, kyc_status: e.target.value, page: 1 }))}>
                        <option value="All">KYC Status: All</option>
                        <option value="VERIFIED">Verified</option>
                        <option value="PENDING">Pending KYC</option>
                        <option value="REJECTED">Rejected KYC</option>
                        <option value="NOT_VERIFIED">Unverified</option>
                    </Box>

                    <Box as="select" h="36px" px={2.5} borderWidth="1px" borderColor="#E2E8F0" borderRadius="xl" fontSize="12px" fontWeight="600" bg="white" value={filters.user_type} onChange={(e) => setFilters((p) => ({ ...p, user_type: e.target.value, page: 1 }))}>
                        <option value="all">User Type: All</option>
                        <option value="buyer">Buyers</option>
                        <option value="seller">Sellers</option>
                        <option value="regular">Regular Users</option>
                        <option value="staff">Staff</option>
                    </Box>

                    <Box as="select" h="36px" px={2.5} borderWidth="1px" borderColor="#E2E8F0" borderRadius="xl" fontSize="12px" fontWeight="600" bg="white" value={filters.with_deals} onChange={(e) => setFilters((p) => ({ ...p, with_deals: e.target.value, page: 1 }))}>
                        <option value="all">With Deals: All</option>
                        <option value="ongoing">Ongoing Deals</option>
                        <option value="completed">Completed Deals</option>
                        <option value="disputed">Disputed Deals</option>
                        <option value="flagged">Flagged / Restricted</option>
                    </Box>

                    <Box as="select" h="36px" px={2.5} borderWidth="1px" borderColor="#E2E8F0" borderRadius="xl" fontSize="12px" fontWeight="600" bg="white" value={filters.registration} onChange={(e) => setFilters((p) => ({ ...p, registration: e.target.value, page: 1 }))}>
                        <option value="all">Registration: All Time</option>
                        <option value="today">Today</option>
                        <option value="7d">Last 7 Days</option>
                        <option value="30d">Last 30 Days</option>
                        <option value="90d">Last 90 Days</option>
                    </Box>

                    <Button size="sm" h="36px" bg="#155EEF" color="white" borderRadius="xl" px={4} fontWeight="700" onClick={() => setShowAdvancedFilters((v) => !v)}>
                        <HStack gap={1.5}><FilterIcon size={13} color="white" /><span>{showAdvancedFilters ? 'Less' : 'Filter'}</span></HStack>
                    </Button>

                    <Button size="sm" h="36px" variant="outline" borderRadius="xl" px={3.5} onClick={() => setFilters(INITIAL_FILTERS)}>
                        Reset
                    </Button>
                </Flex>

                {showAdvancedFilters && (
                    <Flex gap={3} mt={3} pt={3} borderTopWidth="1px" borderColor="#F1F5F9" flexWrap="wrap">
                        <Input type="number" size="xs" h="32px" w="140px" borderRadius="lg" placeholder="Min Balance (BDT)" value={filters.min_balance} onChange={(e) => setFilters((p) => ({ ...p, min_balance: e.target.value, page: 1 }))} />
                        <Input type="number" size="xs" h="32px" w="140px" borderRadius="lg" placeholder="Max Balance (BDT)" value={filters.max_balance} onChange={(e) => setFilters((p) => ({ ...p, max_balance: e.target.value, page: 1 }))} />
                        <Input type="number" size="xs" h="32px" w="140px" borderRadius="lg" placeholder="Min Completion %" value={filters.min_completion} onChange={(e) => setFilters((p) => ({ ...p, min_completion: e.target.value, page: 1 }))} />
                        <Box as="select" h="32px" px={2.5} borderWidth="1px" borderColor="#CBD5E1" borderRadius="lg" fontSize="12px" value={filters.sort} onChange={(e) => setFilters((p) => ({ ...p, sort: e.target.value }))}>
                            <option value="newest">Sort: Newest Registered</option>
                            <option value="oldest">Sort: Oldest Registered</option>
                            <option value="highest_balance">Sort: Highest Balance</option>
                            <option value="most_deals">Sort: Most Deals</option>
                            <option value="name_asc">Sort: Name (A-Z)</option>
                        </Box>
                    </Flex>
                )}
            </Box>

            {/* Users Table Card */}
            <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" boxShadow="0 2px 12px rgba(15,23,42,0.04)" overflow="hidden">
                <Flex px={5} py={4} borderBottomWidth="1px" borderColor="#F1F5F9" justify="space-between" align="center" flexWrap="wrap" gap={3}>
                    <Box>
                        <Text fontSize="15.5px" fontWeight="900" color="#0F172A">Users ({pagination.total})</Text>
                        <Text fontSize="12px" color="#64748B">Authoritative accounts linked to Wallet, Escrow Deals &amp; KYC Verification.</Text>
                    </Box>

                    <HStack gap={2} position="relative">
                        {!isReadOnlySupport && (
                            <Box position="relative">
                                <Button
                                    size="xs"
                                    h="32px"
                                    px={3}
                                    variant="outline"
                                    borderRadius="xl"
                                    fontWeight="700"
                                    disabled={selectedIds.length === 0}
                                    onClick={() => setBulkMenuOpen((v) => !v)}
                                >
                                    Bulk Actions {selectedIds.length > 0 ? `(${selectedIds.length})` : ''} ▾
                                </Button>
                                {bulkMenuOpen && selectedIds.length > 0 && (
                                    <VStack position="absolute" right={0} top="36px" w="180px" bg="white" borderRadius="xl" borderWidth="1px" borderColor="#E2E8F0" boxShadow="xl" p={1.5} align="stretch" gap={0.5} zIndex={20}>
                                        <Button size="xs" variant="ghost" justifyContent="flex-start" onClick={() => { setBulkMenuOpen(false); setBulkModal({ action: 'suspend', title: 'Bulk Suspend Users' }); }}>Suspend Selected</Button>
                                        <Button size="xs" variant="ghost" justifyContent="flex-start" onClick={() => { setBulkMenuOpen(false); setBulkModal({ action: 'reactivate', title: 'Bulk Reactivate Users' }); }}>Reactivate Selected</Button>
                                        <Button size="xs" variant="ghost" justifyContent="flex-start" color="#DC2626" onClick={() => { setBulkMenuOpen(false); setBulkModal({ action: 'ban', title: 'Bulk Ban Users' }); }}>Ban Selected</Button>
                                        <Button size="xs" variant="ghost" justifyContent="flex-start" onClick={() => { setBulkMenuOpen(false); adminApi.exportUsersCsv(selectedIds); }}>Export Selected CSV</Button>
                                    </VStack>
                                )}
                            </Box>
                        )}
                        <Button size="xs" h="32px" px={3} variant="outline" borderRadius="xl" fontWeight="700" onClick={loadDirectory}>
                            <HStack gap={1.5}><RefreshIcon size={12} /><span>Refresh</span></HStack>
                        </Button>
                    </HStack>
                </Flex>

                {loading ? (
                    <Flex py={16} justify="center" gap={3}><Spinner size="sm" color="#2563EB" /><Text fontSize="13px" color="#64748B">Loading directory...</Text></Flex>
                ) : users.length === 0 ? (
                    <Flex py={14} direction="column" align="center" gap={2}>
                        <UsersIcon size={28} color="#94A3B8" />
                        <Text fontWeight="800" fontSize="14px">No users match your filters</Text>
                    </Flex>
                ) : (
                    <Box overflowX="auto">
                        <Table.Root size="sm">
                            <Table.Header bg="#F8FAFC">
                                <Table.Row>
                                    <Table.ColumnHeader py={3} px={2} w="32px">
                                        <input type="checkbox" checked={selectedIds.length === users.length && users.length > 0} onChange={toggleSelectAll} />
                                    </Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={2} fontSize="11px">User</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={1.5} fontSize="11px">ID</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={2} fontSize="11px">Email</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={1.5} fontSize="11px">Phone</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={1.5} fontSize="11px" textAlign="center">Deals</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={1.5} fontSize="11px" textAlign="center">Ongoing</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={1.5} fontSize="11px" textAlign="center">Done</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={2} fontSize="11px" textAlign="right">Wallet Balance</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={1.5} fontSize="11px">Joined</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={1.5} fontSize="11px">Status</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={1.5} fontSize="11px">KYC</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={2} fontSize="11px" textAlign="right">Actions</Table.ColumnHeader>
                                </Table.Row>
                            </Table.Header>
                            <Table.Body>
                                {users.map((u) => {
                                    const uidStr = u.user_id_string || `USR-${u.id}`;
                                    const initials = String(u.name || 'U').split(' ').map((x) => x[0]).slice(0, 2).join('').toUpperCase();
                                    const isRestricted = ['suspended', 'banned', 'inactive'].includes(String(u.status || '').toLowerCase());
                                    return (
                                        <Table.Row key={u.id} _hover={{ bg: '#F8FAFC' }}>
                                            <Table.Cell py={3} px={2}>
                                                <input type="checkbox" checked={selectedIds.includes(u.id)} onChange={() => toggleSelectOne(u.id)} />
                                            </Table.Cell>
                                            <Table.Cell py={3} px={2} cursor="pointer" onClick={() => openProfile(u.id, 'overview')}>
                                                <HStack gap={2}>
                                                    <Flex w="30px" h="30px" borderRadius="full" bg="#EFF6FF" color="#1D4ED8" fontSize="10.5px" fontWeight="900" align="center" justify="center" flexShrink={0} overflow="hidden">
                                                        {u.profile_photo ? <img src={u.profile_photo} alt={u.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : initials}
                                                    </Flex>
                                                    <Box minW={0}>
                                                        <Text fontSize="12px" fontWeight="800" color="#155EEF" truncate maxW="118px">{u.name}</Text>
                                                        <Text fontSize="10px" color="#64748B" truncate maxW="118px">@{u.username || 'user'}</Text>
                                                    </Box>
                                                </HStack>
                                            </Table.Cell>
                                            <Table.Cell py={3} px={1.5} fontSize="11px" fontWeight="700" color="#475467" whiteSpace="nowrap">{uidStr}</Table.Cell>
                                            <Table.Cell py={3} px={2} fontSize="11.5px" maxW="138px" truncate>{u.email}</Table.Cell>
                                            <Table.Cell py={3} px={1.5} fontSize="11px" whiteSpace="nowrap">{u.phone || '—'}</Table.Cell>
                                            <Table.Cell py={3} px={1.5} textAlign="center" fontSize="12px" fontWeight="700">{u.total_deals_count ?? 0}</Table.Cell>
                                            <Table.Cell py={3} px={1.5} textAlign="center" fontSize="12px" fontWeight="700" color="#2563EB">{u.ongoing_deals_count ?? 0}</Table.Cell>
                                            <Table.Cell py={3} px={1.5} textAlign="center" fontSize="12px" fontWeight="700" color="#059669">{u.completed_deals_count ?? 0}</Table.Cell>
                                            <Table.Cell py={3} px={2} textAlign="right" fontSize="11.5px" fontWeight="800" whiteSpace="nowrap">{formatMoney(u.wallet_balance)}</Table.Cell>
                                            <Table.Cell py={3} px={1.5} fontSize="11px" color="#64748B" whiteSpace="nowrap">{formatShortDate(u.created_at)}</Table.Cell>
                                            <Table.Cell py={3} px={1.5}>{renderStatusPill(u.status)}</Table.Cell>
                                            <Table.Cell py={3} px={1.5}>{renderKycPill(u.verification_status)}</Table.Cell>
                                            <Table.Cell py={3} px={2} textAlign="right" position="relative">
                                                <Button
                                                    size="xs"
                                                    w="28px"
                                                    h="28px"
                                                    p={0}
                                                    variant="ghost"
                                                    borderRadius="lg"
                                                    aria-label="User actions"
                                                    onClick={() => setRowMenuId((p) => (p === u.id ? null : u.id))}
                                                >
                                                    <MoreVerticalIcon size={15} color="#475467" />
                                                </Button>

                                                {rowMenuId === u.id && (
                                                    <VStack
                                                        position="absolute"
                                                        right={4}
                                                        top="36px"
                                                        w="205px"
                                                        bg="white"
                                                        borderRadius="xl"
                                                        borderWidth="1px"
                                                        borderColor="#E2E8F0"
                                                        boxShadow="0 12px 30px rgba(15,23,42,0.16)"
                                                        p={1.5}
                                                        align="stretch"
                                                        gap={0.5}
                                                        zIndex={30}
                                                    >
                                                        <Button size="xs" variant="ghost" justifyContent="flex-start" onClick={() => openProfile(u.id, 'overview')}>View Full Profile</Button>
                                                        <Button size="xs" variant="ghost" justifyContent="flex-start" onClick={() => openProfile(u.id, 'personal')}>Edit User Information</Button>
                                                        <Button size="xs" variant="ghost" justifyContent="flex-start" onClick={() => openProfile(u.id, 'kyc')}>Manage KYC Verification</Button>
                                                        {!isReadOnlySupport && (
                                                            isRestricted ? (
                                                                <Button size="xs" variant="ghost" justifyContent="flex-start" color="#059669" onClick={() => { setRowMenuId(null); setRowStatusModal({ user: u, nextStatus: 'Active' }); }}>Reactivate Account</Button>
                                                            ) : (
                                                                <Button size="xs" variant="ghost" justifyContent="flex-start" color="#D97706" onClick={() => { setRowMenuId(null); setRowStatusModal({ user: u, nextStatus: 'Suspended' }); }}>Suspend Account</Button>
                                                            )
                                                        )}
                                                        {!isReadOnlySupport && String(u.status || '').toLowerCase() !== 'banned' && (
                                                            <Button size="xs" variant="ghost" justifyContent="flex-start" color="#DC2626" onClick={() => { setRowMenuId(null); setRowStatusModal({ user: u, nextStatus: 'Banned' }); }}>Ban User</Button>
                                                        )}
                                                        <Button size="xs" variant="ghost" justifyContent="flex-start" onClick={() => openProfile(u.id, 'financial')}>View Wallet &amp; Transactions</Button>
                                                        <Button size="xs" variant="ghost" justifyContent="flex-start" onClick={() => openProfile(u.id, 'deals')}>View Deal History</Button>
                                                        <Button size="xs" variant="ghost" justifyContent="flex-start" onClick={() => openProfile(u.id, 'communications')}>View Communication History</Button>
                                                        <Button size="xs" variant="ghost" justifyContent="flex-start" onClick={() => openProfile(u.id, 'security')}>View Admin Activity History</Button>
                                                    </VStack>
                                                )}
                                            </Table.Cell>
                                        </Table.Row>
                                    );
                                })}
                            </Table.Body>
                        </Table.Root>
                    </Box>
                )}

                {/* Pagination & Page Size Footer */}
                <Flex px={5} py={3.5} borderTopWidth="1px" borderColor="#F1F5F9" justify="space-between" align="center" flexWrap="wrap" gap={3}>
                    <HStack gap={2} fontSize="12px" color="#64748B">
                        <Text>Show</Text>
                        <Box as="select" h="28px" px={2} borderWidth="1px" borderColor="#CBD5E1" borderRadius="lg" fontSize="12px" value={filters.per_page} onChange={(e) => setFilters((p) => ({ ...p, per_page: Number(e.target.value), page: 1 }))}>
                            <option value={10}>10</option>
                            <option value={25}>25</option>
                            <option value={50}>50</option>
                        </Box>
                        <Text>per page · {pagination.total} matching</Text>
                    </HStack>

                    <HStack gap={1.5}>
                        <Button size="xs" variant="outline" borderRadius="lg" disabled={pagination.current_page <= 1} onClick={() => setFilters((p) => ({ ...p, page: p.page - 1 }))}>Prev</Button>
                        <Badge bg="#155EEF" color="white" borderRadius="lg" px={2.5} py={1}>{pagination.current_page} / {pagination.last_page}</Badge>
                        <Button size="xs" variant="outline" borderRadius="lg" disabled={pagination.current_page >= pagination.last_page} onClick={() => setFilters((p) => ({ ...p, page: p.page + 1 }))}>Next</Button>
                    </HStack>
                </Flex>
            </Box>

            {/* Quick Row Status Modal */}
            {rowStatusModal && (
                <Portal>
                    <Flex position="fixed" inset={0} bg="blackAlpha.600" zIndex={1400} align="center" justify="center" p={4}>
                        <Box bg="white" borderRadius="2xl" maxW="440px" w="full" p={6} boxShadow="2xl">
                            <Text fontSize="16px" fontWeight="900" mb={1}>{rowStatusModal.nextStatus} — {rowStatusModal.user.name}</Text>
                            <Text fontSize="12px" color="#64748B" mb={3}>Provide a reason to log and notify the user.</Text>
                            <Textarea rows={3} borderRadius="xl" placeholder="Reason / note..." value={rowStatusReason} onChange={(e) => setRowStatusReason(e.target.value)} />
                            <HStack justify="flex-end" gap={2} mt={4}>
                                <Button size="sm" variant="outline" borderRadius="xl" onClick={() => setRowStatusModal(null)}>Cancel</Button>
                                <Button size="sm" bg={rowStatusModal.nextStatus === 'Active' ? '#10B981' : '#DC2626'} color="white" borderRadius="xl" onClick={handleQuickRowStatus}>
                                    Confirm {rowStatusModal.nextStatus}
                                </Button>
                            </HStack>
                        </Box>
                    </Flex>
                </Portal>
            )}

            {/* Bulk Action Modal */}
            {bulkModal && (
                <Portal>
                    <Flex position="fixed" inset={0} bg="blackAlpha.600" zIndex={1400} align="center" justify="center" p={4}>
                        <Box bg="white" borderRadius="2xl" maxW="450px" w="full" p={6} boxShadow="2xl">
                            <Text fontSize="16px" fontWeight="900" mb={1}>{bulkModal.title} ({selectedIds.length} users)</Text>
                            <Text fontSize="12px" color="#64748B" mb={3}>Every affected user account and audit entry will be recorded.</Text>
                            <Textarea rows={3} borderRadius="xl" placeholder="Audit reason..." value={bulkReason} onChange={(e) => setBulkReason(e.target.value)} />
                            <HStack justify="flex-end" gap={2} mt={4}>
                                <Button size="sm" variant="outline" borderRadius="xl" onClick={() => setBulkModal(null)}>Cancel</Button>
                                <Button size="sm" bg={bulkModal.action === 'reactivate' ? '#10B981' : '#DC2626'} color="white" borderRadius="xl" disabled={runningBulk} onClick={handleConfirmBulk}>
                                    {runningBulk ? 'Executing...' : 'Confirm Bulk Action'}
                                </Button>
                            </HStack>
                        </Box>
                    </Flex>
                </Portal>
            )}
        </VStack>
    );
};
