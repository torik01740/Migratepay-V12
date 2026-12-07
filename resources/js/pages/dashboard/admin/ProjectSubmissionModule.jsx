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
    Badge,
    Spinner,
    Table,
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
    formatShortDate,
    formatRelativeTime,
    exportRowsToCsv,
} from '../../../components/admin/AdminUiPrimitives';
import {
    DealsIcon,
    ClockIcon,
    CheckCircleIcon,
    CloseIcon,
    DownloadIcon,
    AnalyticsIcon,
    SupportIcon,
} from '../../../components/common/Icons';
import { ProjectDetailsWorkspace } from './ProjectDetailsWorkspace';

const ProjectHeroSvg = () => (
    <svg width="96" height="72" viewBox="0 0 96 72" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="20" y="6" width="52" height="60" rx="10" fill="#DBEAFE" />
        <rect x="28" y="16" width="36" height="5" rx="2.5" fill="#60A5FA" />
        <rect x="28" y="26" width="28" height="4" rx="2" fill="#93C5FD" />
        <rect x="28" y="34" width="32" height="4" rx="2" fill="#93C5FD" />
        <circle cx="68" cy="50" r="14" fill="#12B76A" stroke="#FFFFFF" strokeWidth="3" />
        <path d="M62 50L66 54L74 46" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);

const LIFECYCLE_PRESETS = [
    { value: 'all', label: 'All Workflow States' },
    { value: 'awaiting_approval', label: 'Awaiting Buyer/Seller Approval' },
    { value: 'active', label: 'Active Escrow' },
    { value: 'awaiting_delivery', label: 'Awaiting Delivery' },
    { value: 'awaiting_review', label: 'Awaiting Buyer Review' },
    { value: 'revision_requested', label: 'Revision Requested' },
    { value: 'extension_requested', label: 'Extension Requested' },
    { value: 'disputed', label: 'Disputed Projects' },
    { value: 'with_reports', label: 'With Reports' },
    { value: 'unread_messages', label: 'With Unread Messages' },
    { value: 'with_deliverables', label: 'With Deliverables' },
];

export const ProjectSubmissionModule = ({ initialProjectId = null, onNavigate }) => {
    const [selectedProjectId, setSelectedProjectId] = useState(initialProjectId);

    const [projects, setProjects] = useState([]);
    const [categories, setCategories] = useState([]);
    const [summary, setSummary] = useState({
        total_projects: 0,
        pending_approval: 0,
        ongoing_projects: 0,
        completed_projects: 0,
        disputed_projects: 0,
        cancelled_projects: 0,
        open_reports: 0,
    });
    const [recentActivity, setRecentActivity] = useState([]);
    const [loading, setLoading] = useState(true);

    // Filter state
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [preset, setPreset] = useState('all');
    const [buyerQ, setBuyerQ] = useState('');
    const [sellerQ, setSellerQ] = useState('');
    const [categoryId, setCategoryId] = useState('');
    const [minAmount, setMinAmount] = useState('');
    const [maxAmount, setMaxAmount] = useState('');
    const [createdFrom, setCreatedFrom] = useState('');
    const [createdTo, setCreatedTo] = useState('');
    const [completedFrom, setCompletedFrom] = useState('');
    const [completedTo, setCompletedTo] = useState('');
    const [sortBy, setSortBy] = useState('newest');
    const [showMoreFilters, setShowMoreFilters] = useState(false);

    // Selection & Pagination
    const [selectedRows, setSelectedRows] = useState([]);
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    useEffect(() => {
        if (initialProjectId) {
            setSelectedProjectId(initialProjectId);
        }
    }, [initialProjectId]);

    useEffect(() => {
        adminApi.getCategories().then((res) => setCategories(res.categories || [])).catch(() => {});
    }, []);

    const fetchProjects = useCallback(async () => {
        setLoading(true);
        try {
            const res = await adminApi.getProjects({
                search: search.trim() || undefined,
                status: statusFilter !== 'all' ? statusFilter : undefined,
                preset: preset !== 'all' ? preset : undefined,
                buyer: buyerQ.trim() || undefined,
                seller: sellerQ.trim() || undefined,
                category_id: categoryId || undefined,
                min_amount: minAmount || undefined,
                max_amount: maxAmount || undefined,
                created_from: createdFrom || undefined,
                created_to: createdTo || undefined,
                completed_from: completedFrom || undefined,
                completed_to: completedTo || undefined,
                sort: sortBy,
            });
            setProjects(res.projects || []);
            if (res.summary) setSummary(res.summary);
            setRecentActivity(res.recent_activity || []);
            setPage(1);
        } catch (err) {
            toaster.error({
                title: 'Load Failed',
                description: err?.response?.data?.message || 'Unable to load project submissions.',
            });
        } finally {
            setLoading(false);
        }
    }, [search, statusFilter, preset, buyerQ, sellerQ, categoryId, minAmount, maxAmount, createdFrom, createdTo, completedFrom, completedTo, sortBy]);

    useEffect(() => {
        fetchProjects();
    }, [fetchProjects]);

    const handleResetFilters = () => {
        setSearch('');
        setStatusFilter('all');
        setPreset('all');
        setBuyerQ('');
        setSellerQ('');
        setCategoryId('');
        setMinAmount('');
        setMaxAmount('');
        setCreatedFrom('');
        setCreatedTo('');
        setCompletedFrom('');
        setCompletedTo('');
        setSortBy('newest');
    };

    const openProjectWorkspace = (projectId) => {
        setSelectedProjectId(projectId);
        if (typeof window !== 'undefined') {
            window.history.pushState({ navId: 'ProjectSubmissions', projectId }, '', `/faitor/projectsubmissions/${projectId}`);
        }
    };

    const handleBackToList = () => {
        setSelectedProjectId(null);
        if (typeof window !== 'undefined') {
            window.history.pushState({ navId: 'ProjectSubmissions' }, '', '/faitor/projectsubmissions');
        }
        fetchProjects();
    };

    const handleExportCsv = () => {
        const headers = [
            'Project ID',
            'Project Name',
            'Buyer',
            'Seller',
            'Deal Amount',
            'Platform Fee',
            'Buyer Pays',
            'Seller Receives',
            'Status',
            'Created Date',
        ];
        const rows = projects.map((p) => [
            `#${p.deal_id}`,
            p.title,
            p.buyer?.name || '—',
            p.seller?.name || '—',
            p.amount,
            p.charge_total,
            p.buyer_pays,
            p.seller_gets,
            p.display_status,
            formatShortDate(p.created_at),
        ]);
        exportRowsToCsv(`migratepay-projects-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
        toaster.success({ title: 'Exported', description: `${rows.length} project row(s) exported as CSV.` });
    };

    const totalPages = Math.max(1, Math.ceil(projects.length / pageSize));
    const pagedProjects = useMemo(() => {
        const start = (page - 1) * pageSize;
        return projects.slice(start, start + pageSize);
    }, [projects, page, pageSize]);

    const toggleRowSelection = (id) => {
        setSelectedRows((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };

    const toggleAllOnPage = () => {
        const ids = pagedProjects.map((p) => p.id);
        const allSelected = ids.length > 0 && ids.every((id) => selectedRows.includes(id));
        if (allSelected) {
            setSelectedRows((prev) => prev.filter((id) => !ids.includes(id)));
        } else {
            setSelectedRows((prev) => Array.from(new Set([...prev, ...ids])));
        }
    };

    if (selectedProjectId) {
        return (
            <ProjectDetailsWorkspace
                projectId={selectedProjectId}
                onBack={handleBackToList}
                onNavigate={onNavigate}
            />
        );
    }

    return (
        <Box maxW="1440px" mx="auto" spaceY={5}>
            {/* 1. Blue Hero Banner */}
            <AdminHeroBanner
                illustration={<ProjectHeroSvg />}
                title="Project Submissions"
                subtitle="Monitor projects, track deliverables, review financial activity and oversee buyer-seller interactions."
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
                        onClick={() => onNavigate?.('Analytics')}
                    >
                        View Analytics →
                    </Button>
                }
            />

            {/* 2. Six Authoritative KPI Summary Cards */}
            <SimpleGrid columns={{ base: 2, md: 3, xl: 6 }} gap={3.5}>
                <AdminKpiCard
                    stacked
                    label="Total Projects"
                    value={summary.total_projects}
                    icon={<DealsIcon size={18} />}
                    iconBg="#155EEF"
                    gradient="linear-gradient(145deg, #EFF6FF 0%, #FFFFFF 84%)"
                    borderColor="#DBEAFE"
                    waveColor="#3B82F6"
                    onClick={() => setStatusFilter('all')}
                />
                <AdminKpiCard
                    stacked
                    label="Pending Approval"
                    value={summary.pending_approval}
                    icon={<ClockIcon size={18} />}
                    iconBg="#F79009"
                    gradient="linear-gradient(145deg, #FFFAEB 0%, #FFFFFF 84%)"
                    borderColor="#FEDF89"
                    waveColor="#F59E0B"
                    onClick={() => setStatusFilter('pending')}
                />
                <AdminKpiCard
                    stacked
                    label="Ongoing Projects"
                    value={summary.ongoing_projects}
                    icon={
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                            <polygon points="6,4 20,12 6,20" />
                        </svg>
                    }
                    iconBg="#12B76A"
                    gradient="linear-gradient(145deg, #ECFDF3 0%, #FFFFFF 84%)"
                    borderColor="#D1FADF"
                    waveColor="#10B981"
                    onClick={() => setStatusFilter('ongoing')}
                />
                <AdminKpiCard
                    stacked
                    label="Completed"
                    value={summary.completed_projects}
                    icon={<CheckCircleIcon size={18} />}
                    iconBg="#7C3AED"
                    gradient="linear-gradient(145deg, #F5F3FF 0%, #FFFFFF 84%)"
                    borderColor="#E9D5FF"
                    waveColor="#8B5CF6"
                    onClick={() => setStatusFilter('completed')}
                />
                <AdminKpiCard
                    stacked
                    label="Disputed"
                    value={summary.disputed_projects}
                    icon={
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                            <line x1="12" y1="9" x2="12" y2="13" />
                            <line x1="12" y1="17" x2="12.01" y2="17" />
                        </svg>
                    }
                    iconBg="#F04438"
                    gradient="linear-gradient(145deg, #FEF2F2 0%, #FFFFFF 84%)"
                    borderColor="#FECDCA"
                    waveColor="#EF4438"
                    onClick={() => setStatusFilter('disputed')}
                />
                <AdminKpiCard
                    stacked
                    label="Cancelled"
                    value={summary.cancelled_projects}
                    icon={<CloseIcon size={18} />}
                    iconBg="#64748B"
                    gradient="linear-gradient(145deg, #F8FAFC 0%, #FFFFFF 84%)"
                    borderColor="#E2E8F0"
                    waveColor="#94A3B8"
                    onClick={() => setStatusFilter('cancelled')}
                />
            </SimpleGrid>

            {/* 3. Search & Filters + 11-Column Table Container */}
            <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={{ base: 4, md: 5 }} boxShadow="0 2px 12px rgba(15, 23, 42, 0.03)">
                <Flex justify="space-between" align="center" mb={4} flexWrap="wrap" gap={3}>
                    <HStack gap={2}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#155EEF" strokeWidth="2.4">
                            <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
                        </svg>
                        <Text fontSize="md" fontWeight="800" color="#101828">Search & Filters</Text>
                    </HStack>

                    <HStack gap={2}>
                        <Button
                            size="sm"
                            variant="outline"
                            borderRadius="xl"
                            borderColor="#D0D5DD"
                            onClick={() => setShowMoreFilters((v) => !v)}
                        >
                            {showMoreFilters ? 'Hide Filters ▲' : 'More Filters ▼'}
                        </Button>
                        <Button
                            size="sm"
                            variant="outline"
                            borderRadius="xl"
                            borderColor="#D0D5DD"
                            onClick={handleExportCsv}
                        >
                            <HStack gap={1.5}><DownloadIcon size={14} /><Text>Export</Text></HStack>
                        </Button>
                        <Button
                            size="sm"
                            variant="outline"
                            borderRadius="xl"
                            borderColor="#D0D5DD"
                            onClick={fetchProjects}
                        >
                            Refresh
                        </Button>
                    </HStack>
                </Flex>

                {/* Primary Search Strip */}
                <Flex direction={{ base: 'column', lg: 'row' }} gap={3} mb={showMoreFilters ? 4 : 5}>
                    <Box position="relative" flex="1">
                        <Input
                            h="40px"
                            borderRadius="xl"
                            borderColor="#D0D5DD"
                            bg="#F8FAFC"
                            fontSize="sm"
                            placeholder="Search by Project ID, Title, Buyer or Seller..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                    </Box>

                    <HStack gap={2.5} flexWrap="wrap">
                        <select
                            aria-label="Filter workflow preset"
                            value={preset}
                            onChange={(e) => setPreset(e.target.value)}
                            style={{
                                height: '40px',
                                padding: '0 12px',
                                borderRadius: '12px',
                                border: '1px solid #D0D5DD',
                                background: '#FFFFFF',
                                fontSize: '13px',
                                fontWeight: 600,
                                color: '#344054',
                            }}
                        >
                            {LIFECYCLE_PRESETS.map((opt) => (
                                <option key={opt.value} value={opt.value}>{opt.label}</option>
                            ))}
                        </select>

                        <select
                            aria-label="Filter project status"
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            style={{
                                height: '40px',
                                padding: '0 12px',
                                borderRadius: '12px',
                                border: '1px solid #D0D5DD',
                                background: '#FFFFFF',
                                fontSize: '13px',
                                fontWeight: 600,
                                color: '#344054',
                            }}
                        >
                            <option value="all">All Status</option>
                            <option value="pending">Pending Approval</option>
                            <option value="ongoing">Ongoing</option>
                            <option value="completed">Completed</option>
                            <option value="disputed">Disputed</option>
                            <option value="cancelled">Cancelled</option>
                        </select>

                        <select
                            aria-label="Sort projects"
                            value={sortBy}
                            onChange={(e) => setSortBy(e.target.value)}
                            style={{
                                height: '40px',
                                padding: '0 12px',
                                borderRadius: '12px',
                                border: '1px solid #D0D5DD',
                                background: '#FFFFFF',
                                fontSize: '13px',
                                fontWeight: 600,
                                color: '#344054',
                            }}
                        >
                            <option value="newest">Newest First</option>
                            <option value="oldest">Oldest First</option>
                            <option value="highest">Highest Amount</option>
                            <option value="lowest">Lowest Amount</option>
                        </select>

                        <Button
                            h="40px"
                            px={5}
                            bg="#155EEF"
                            color="white"
                            borderRadius="xl"
                            fontWeight="700"
                            fontSize="sm"
                            onClick={fetchProjects}
                        >
                            Apply Filters
                        </Button>
                        <Button h="40px" variant="ghost" fontSize="xs" fontWeight="700" color="#667085" onClick={handleResetFilters}>
                            Reset
                        </Button>
                    </HStack>
                </Flex>

                {/* Collapsible Advanced Filters */}
                {showMoreFilters && (
                    <SimpleGrid columns={{ base: 1, sm: 2, md: 4 }} gap={3} p={4} mb={5} bg="#F8FAFC" borderRadius="xl" borderWidth="1px" borderColor="#E5EAF2">
                        <Box>
                            <Text fontSize="11px" fontWeight="700" color="#475467" mb={1}>Buyer (Name/Email)</Text>
                            <Input size="sm" bg="white" borderRadius="lg" value={buyerQ} onChange={(e) => setBuyerQ(e.target.value)} placeholder="Filter buyer..." />
                        </Box>
                        <Box>
                            <Text fontSize="11px" fontWeight="700" color="#475467" mb={1}>Seller (Name/Email)</Text>
                            <Input size="sm" bg="white" borderRadius="lg" value={sellerQ} onChange={(e) => setSellerQ(e.target.value)} placeholder="Filter seller..." />
                        </Box>
                        <Box>
                            <Text fontSize="11px" fontWeight="700" color="#475467" mb={1}>Deal Category</Text>
                            <select
                                value={categoryId}
                                onChange={(e) => setCategoryId(e.target.value)}
                                style={{ width: '100%', height: '32px', padding: '0 8px', borderRadius: '8px', border: '1px solid #D0D5DD', background: 'white', fontSize: '12px' }}
                            >
                                <option value="">All Categories</option>
                                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </select>
                        </Box>
                        <HStack gap={2}>
                            <Box flex="1">
                                <Text fontSize="11px" fontWeight="700" color="#475467" mb={1}>Min Amount</Text>
                                <Input size="sm" type="number" bg="white" borderRadius="lg" value={minAmount} onChange={(e) => setMinAmount(e.target.value)} placeholder="0" />
                            </Box>
                            <Box flex="1">
                                <Text fontSize="11px" fontWeight="700" color="#475467" mb={1}>Max Amount</Text>
                                <Input size="sm" type="number" bg="white" borderRadius="lg" value={maxAmount} onChange={(e) => setMaxAmount(e.target.value)} placeholder="Max" />
                            </Box>
                        </HStack>
                        <Box gridColumn={{ base: 'span 1', sm: 'span 2' }}>
                            <Text fontSize="11px" fontWeight="700" color="#475467" mb={1}>Created Date Range</Text>
                            <MigratePayDateRangePicker
                                w="100%"
                                size="sm"
                                bg="white"
                                borderRadius="lg"
                                align="left"
                                placeholder="Any Created Date"
                                preset={createdFrom || createdTo ? 'custom' : 'all'}
                                dateFrom={createdFrom}
                                dateTo={createdTo}
                                onApply={({ preset, dateFrom: f, dateTo: t }) => {
                                    setCreatedFrom(preset === 'all' ? '' : f);
                                    setCreatedTo(preset === 'all' ? '' : t);
                                }}
                                onClear={() => {
                                    setCreatedFrom('');
                                    setCreatedTo('');
                                }}
                            />
                        </Box>
                        <Box gridColumn={{ base: 'span 1', sm: 'span 2' }}>
                            <Text fontSize="11px" fontWeight="700" color="#475467" mb={1}>Completed Date Range</Text>
                            <MigratePayDateRangePicker
                                w="100%"
                                size="sm"
                                bg="white"
                                borderRadius="lg"
                                align="right"
                                placeholder="Any Completed Date"
                                preset={completedFrom || completedTo ? 'custom' : 'all'}
                                dateFrom={completedFrom}
                                dateTo={completedTo}
                                onApply={({ preset, dateFrom: f, dateTo: t }) => {
                                    setCompletedFrom(preset === 'all' ? '' : f);
                                    setCompletedTo(preset === 'all' ? '' : t);
                                }}
                                onClear={() => {
                                    setCompletedFrom('');
                                    setCompletedTo('');
                                }}
                            />
                        </Box>
                    </SimpleGrid>
                )}

                {/* 11-Column Data Table */}
                {loading ? (
                    <Flex py={14} justify="center" align="center" gap={3}>
                        <Spinner color="#155EEF" />
                        <Text fontSize="sm" color="#475467" fontWeight="600">Loading project submissions...</Text>
                    </Flex>
                ) : pagedProjects.length === 0 ? (
                    <Flex
                        direction="column"
                        align="center"
                        py={14}
                        bg="#F8FAFC"
                        borderRadius="2xl"
                        borderWidth="1px"
                        borderStyle="dashed"
                        borderColor="#CBD5E1"
                    >
                        <DealsIcon size={28} color="#94A3B8" />
                        <Text fontSize="md" fontWeight="800" color="#101828" mt={2}>No Matching Projects Found</Text>
                        <Text fontSize="xs" color="#667085" mt={1}>Adjust or clear your filters to see all platform escrow projects.</Text>
                    </Flex>
                ) : (
                    <Box overflowX="auto" borderWidth="1px" borderColor="#E5EAF2" borderRadius="xl">
                        <Table.Root size="sm">
                            <Table.Header bg="#F8FAFC">
                                <Table.Row>
                                    <Table.ColumnHeader py={3} w="36px">
                                        <input
                                            type="checkbox"
                                            aria-label="Select all on page"
                                            checked={pagedProjects.length > 0 && pagedProjects.every((p) => selectedRows.includes(p.id))}
                                            onChange={toggleAllOnPage}
                                        />
                                    </Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">PROJECT ID</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">PROJECT NAME</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">BUYER</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">SELLER</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">DEAL AMOUNT</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">PLATFORM FEE</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">BUYER PAYS</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">SELLER RECEIVES</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">STATUS</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">CREATED</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467" textAlign="right">MORE DETAILS</Table.ColumnHeader>
                                </Table.Row>
                            </Table.Header>
                            <Table.Body>
                                {pagedProjects.map((p) => (
                                    <Table.Row key={p.id} _hover={{ bg: '#F8FAFC' }}>
                                        <Table.Cell py={3}>
                                            <input
                                                type="checkbox"
                                                checked={selectedRows.includes(p.id)}
                                                onChange={() => toggleRowSelection(p.id)}
                                            />
                                        </Table.Cell>
                                        <Table.Cell py={3}>
                                            <Button
                                                variant="plain"
                                                px={0}
                                                h="auto"
                                                fontSize="xs"
                                                fontWeight="800"
                                                color="#155EEF"
                                                _hover={{ textDecoration: 'underline' }}
                                                onClick={() => openProjectWorkspace(p.id)}
                                            >
                                                #{p.deal_id}
                                            </Button>
                                        </Table.Cell>
                                        <Table.Cell py={3} maxW="210px">
                                            <Text fontSize="xs" fontWeight="700" color="#101828" truncate>{p.title}</Text>
                                            {p.category?.name && (
                                                <Text fontSize="10px" color="#667085">{p.category.name}</Text>
                                            )}
                                        </Table.Cell>
                                        <Table.Cell py={3}>
                                            <HStack gap={2}>
                                                <UserAvatarBadge
                                                    name={p.buyer?.name}
                                                    photo={p.buyer?.profile_photo}
                                                    size="26px"
                                                    gradient="linear-gradient(135deg, #4F46E5 0%, #7C3AED 100%)"
                                                />
                                                <Text fontSize="xs" fontWeight="600" color="#344054" truncate maxW="110px">
                                                    {p.buyer?.name}
                                                </Text>
                                            </HStack>
                                        </Table.Cell>
                                        <Table.Cell py={3}>
                                            <HStack gap={2}>
                                                <UserAvatarBadge
                                                    name={p.seller?.name}
                                                    photo={p.seller?.profile_photo}
                                                    size="26px"
                                                    gradient="linear-gradient(135deg, #EA580C 0%, #DC2626 100%)"
                                                />
                                                <Text fontSize="xs" fontWeight="600" color="#344054" truncate maxW="110px">
                                                    {p.seller?.name}
                                                </Text>
                                            </HStack>
                                        </Table.Cell>
                                        <Table.Cell py={3} fontSize="xs" fontWeight="700" color="#101828" whiteSpace="nowrap">
                                            {formatMoney(p.amount)}
                                        </Table.Cell>
                                        <Table.Cell py={3} fontSize="xs" color="#475467" whiteSpace="nowrap">
                                            {formatMoney(p.charge_total)}
                                        </Table.Cell>
                                        <Table.Cell py={3} fontSize="xs" fontWeight="700" color="#344054" whiteSpace="nowrap">
                                            {formatMoney(p.buyer_pays)}
                                        </Table.Cell>
                                        <Table.Cell py={3} fontSize="xs" fontWeight="700" color="#027A48" whiteSpace="nowrap">
                                            {formatMoney(p.seller_gets)}
                                        </Table.Cell>
                                        <Table.Cell py={3}>
                                            <StatusPill status={p.status} label={p.display_status} />
                                        </Table.Cell>
                                        <Table.Cell py={3} fontSize="11px" color="#475467" whiteSpace="nowrap">
                                            {formatShortDate(p.created_at)}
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
                                                onClick={() => openProjectWorkspace(p.id)}
                                            >
                                                Details •••
                                            </Button>
                                        </Table.Cell>
                                    </Table.Row>
                                ))}
                            </Table.Body>
                        </Table.Root>
                    </Box>
                )}

                {/* Pagination Bar */}
                <Flex justify="space-between" align="center" mt={4} pt={3} borderTopWidth="1px" borderColor="#F1F5F9" flexWrap="wrap" gap={3}>
                    <HStack gap={3}>
                        <Text fontSize="xs" color="#667085" fontWeight="600">
                            Showing {projects.length === 0 ? 0 : (page - 1) * pageSize + 1} to {Math.min(page * pageSize, projects.length)} of {projects.length} projects
                        </Text>
                        <select
                            aria-label="Rows per page"
                            value={pageSize}
                            onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
                            style={{ height: '30px', borderRadius: '8px', border: '1px solid #D0D5DD', fontSize: '12px', padding: '0 6px' }}
                        >
                            <option value={5}>5 / page</option>
                            <option value={10}>10 / page</option>
                            <option value={25}>25 / page</option>
                        </select>
                    </HStack>

                    <HStack gap={1.5}>
                        <Button size="xs" variant="outline" borderRadius="lg" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                            ‹
                        </Button>
                        {Array.from({ length: Math.min(5, totalPages) }).map((_, i) => {
                            const pNum = i + 1;
                            return (
                                <Button
                                    key={pNum}
                                    size="xs"
                                    borderRadius="lg"
                                    bg={page === pNum ? '#155EEF' : 'white'}
                                    color={page === pNum ? 'white' : '#344054'}
                                    borderWidth="1px"
                                    borderColor={page === pNum ? '#155EEF' : '#D0D5DD'}
                                    onClick={() => setPage(pNum)}
                                >
                                    {pNum}
                                </Button>
                            );
                        })}
                        <Button size="xs" variant="outline" borderRadius="lg" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                            ›
                        </Button>
                    </HStack>
                </Flex>
            </Box>

            {/* 4. Bottom Grid: Quick Actions & Recent Activity */}
            <Grid templateColumns={{ base: '1fr', lg: '1fr 1.25fr' }} gap={5}>
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5}>
                    <Flex align="center" gap={2} mb={1}>
                        <Text fontSize="md" fontWeight="800" color="#101828">⚡ Quick Actions</Text>
                    </Flex>
                    <Text fontSize="xs" color="#667085" mb={4}>Frequently used actions for project management.</Text>
                    <SimpleGrid columns={{ base: 2, sm: 4 }} gap={3}>
                        <Button
                            h="auto"
                            py={4}
                            flexDirection="column"
                            gap={2}
                            borderRadius="xl"
                            bg="#EFF6FF"
                            color="#155EEF"
                            borderWidth="1px"
                            borderColor="#DBEAFE"
                            _hover={{ bg: '#DBEAFE' }}
                            onClick={() => setStatusFilter('pending')}
                        >
                            <DealsIcon size={20} />
                            <Text fontSize="11px" fontWeight="800" whiteSpace="normal" textAlign="center">Review Projects</Text>
                        </Button>
                        <Button
                            h="auto"
                            py={4}
                            flexDirection="column"
                            gap={2}
                            borderRadius="xl"
                            bg="#ECFDF3"
                            color="#027A48"
                            borderWidth="1px"
                            borderColor="#D1FADF"
                            _hover={{ bg: '#D1FADF' }}
                            onClick={() => setStatusFilter('disputed')}
                        >
                            <CheckCircleIcon size={20} />
                            <Text fontSize="11px" fontWeight="800" whiteSpace="normal" textAlign="center">Resolve Disputes</Text>
                        </Button>
                        <Button
                            h="auto"
                            py={4}
                            flexDirection="column"
                            gap={2}
                            borderRadius="xl"
                            bg="#FFF7ED"
                            color="#C2410C"
                            borderWidth="1px"
                            borderColor="#FED7AA"
                            _hover={{ bg: '#FED7AA' }}
                            onClick={() => onNavigate?.('Reports')}
                        >
                            <SupportIcon size={20} />
                            <Text fontSize="11px" fontWeight="800" whiteSpace="normal" textAlign="center">View Reports ({summary.open_reports})</Text>
                        </Button>
                        <Button
                            h="auto"
                            py={4}
                            flexDirection="column"
                            gap={2}
                            borderRadius="xl"
                            bg="#F5F3FF"
                            color="#6D28D9"
                            borderWidth="1px"
                            borderColor="#E9D5FF"
                            _hover={{ bg: '#E9D5FF' }}
                            onClick={() => onNavigate?.('Analytics')}
                        >
                            <AnalyticsIcon size={20} />
                            <Text fontSize="11px" fontWeight="800" whiteSpace="normal" textAlign="center">Analytics</Text>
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
                    <Text fontSize="xs" color="#667085" mb={3.5}>Latest project activities across the platform.</Text>
                    <VStack align="stretch" gap={2.5}>
                        {recentActivity.length === 0 ? (
                            <Text fontSize="xs" color="#667085">No recent project events recorded yet.</Text>
                        ) : (
                            recentActivity.map((item) => (
                                <Flex
                                    key={item.id}
                                    align="center"
                                    justify="space-between"
                                    gap={3}
                                    p={2.5}
                                    borderRadius="xl"
                                    bg="#F8FAFC"
                                    cursor="pointer"
                                    _hover={{ bg: '#EFF6FF' }}
                                    onClick={() => openProjectWorkspace(item.id)}
                                >
                                    <HStack gap={2.5} minW={0}>
                                        <Box
                                            w="8px"
                                            h="8px"
                                            borderRadius="full"
                                            bg={
                                                item.status === 'funds_secured'
                                                    ? '#12B76A'
                                                    : item.status === 'disputed'
                                                        ? '#F04438'
                                                        : item.status === 'released' || item.status === 'completed'
                                                            ? '#7C3AED'
                                                            : '#155EEF'
                                            }
                                            flexShrink={0}
                                        />
                                        <Text fontSize="xs" fontWeight="700" color="#101828" truncate>{item.message}</Text>
                                    </HStack>
                                    <Text fontSize="11px" color="#667085" whiteSpace="nowrap">{formatRelativeTime(item.at)}</Text>
                                </Flex>
                            ))
                        )}
                    </VStack>
                </Box>
            </Grid>
        </Box>
    );
};

export default ProjectSubmissionModule;
