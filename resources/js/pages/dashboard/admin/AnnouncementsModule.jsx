import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    Box,
    Flex,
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
import { AdminKpiCard, formatShortDate, exportRowsToCsv } from '../../../components/admin/AdminUiPrimitives';
import {
    MegaphoneIcon,
    SendIcon,
    UsersIcon,
    CheckCircleIcon,
    AlertCircleIcon,
    ClockIcon,
    EditIcon,
    CopyIcon,
    CloseIcon,
    RefreshIcon,
    AnalyticsIcon,
    SearchIcon,
    PlusIcon,
    DownloadIcon,
    EyeIcon,
} from '../../../components/common/Icons';

const BroadcastHeroMegaphoneSvg = () => (
    <svg width="110" height="76" viewBox="0 0 110 76" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="88" cy="24" r="18" fill="white" fillOpacity="0.12" />
        <path d="M22 36L64 16V56L22 44V36Z" fill="white" fillOpacity="0.92" />
        <path d="M64 16L74 12V60L64 56V16Z" fill="#93C5FD" />
        <rect x="26" y="42" width="10" height="16" rx="4" transform="rotate(8 26 42)" fill="#E0E7FF" />
        <path d="M81 26C86 30 86 42 81 46" stroke="#FDE047" strokeWidth="3" strokeLinecap="round" />
        <path d="M89 20C97 27 97 45 89 52" stroke="#FDE047" strokeWidth="2.5" strokeLinecap="round" strokeOpacity="0.7" />
        <circle cx="16" cy="20" r="3" fill="#FDE047" />
    </svg>
);

const CATEGORY_META = {
    announcement: { label: 'Announcement', bg: '#EFF6FF', color: '#175CD3', border: '#B2DDFF', thumbBg: 'linear-gradient(135deg, #1D4ED8 0%, #3B82F6 100%)' },
    maintenance: { label: 'Maintenance', bg: '#F0F9FF', color: '#026AA2', border: '#B9E6FE', thumbBg: 'linear-gradient(135deg, #0284C7 0%, #0EA5E9 100%)' },
    security: { label: 'Security', bg: '#ECFDF3', color: '#027A48', border: '#ABEFC6', thumbBg: 'linear-gradient(135deg, #059669 0%, #10B981 100%)' },
    financial: { label: 'Financial', bg: '#EEF2FF', color: '#3730A3', border: '#C7D2FE', thumbBg: 'linear-gradient(135deg, #4338CA 0%, #6366F1 100%)' },
    account: { label: 'Account', bg: '#F8FAFC', color: '#334155', border: '#CBD5E1', thumbBg: 'linear-gradient(135deg, #334155 0%, #64748B 100%)' },
    promotional: { label: 'Promotional', bg: '#FFF7ED', color: '#C2410C', border: '#FED7AA', thumbBg: 'linear-gradient(135deg, #EA580C 0%, #F59E0B 100%)' },
    policy: { label: 'Policy Update', bg: '#FAF5FF', color: '#6B21A8', border: '#E9D5FF', thumbBg: 'linear-gradient(135deg, #7C3AED 0%, #9333EA 100%)' },
    warning: { label: 'Warning', bg: '#FEF3F2', color: '#B42318', border: '#FECDCA', thumbBg: 'linear-gradient(135deg, #DC2626 0%, #EF4444 100%)' },
    welcome: { label: 'Welcome', bg: '#F0FDFA', color: '#0F766E', border: '#99F6E4', thumbBg: 'linear-gradient(135deg, #0D9488 0%, #14B8A6 100%)' },
};

const STATUS_META = {
    sent: { label: 'Sent', bg: '#ECFDF3', color: '#027A48', border: '#ABEFC6', dot: '#12B76A' },
    scheduled: { label: 'Scheduled', bg: '#FFFAEB', color: '#B54708', border: '#FEDF89', dot: '#F79009' },
    draft: { label: 'Draft', bg: '#F2F4F7', color: '#475467', border: '#E4E7EC', dot: '#667085' },
    queued: { label: 'Queued', bg: '#EFF6FF', color: '#175CD3', border: '#B2DDFF', dot: '#155EEF' },
    sending: { label: 'Sending', bg: '#EFF6FF', color: '#175CD3', border: '#B2DDFF', dot: '#155EEF' },
    partially_failed: { label: 'Partial Failed', bg: '#FFF7ED', color: '#C2410C', border: '#FED7AA', dot: '#F97316' },
    failed: { label: 'Failed', bg: '#FEF3F2', color: '#B42318', border: '#FECDCA', dot: '#F04438' },
    cancelled: { label: 'Cancelled', bg: '#F2F4F7', color: '#667085', border: '#D0D5DD', dot: '#98A2B3' },
};

const StatusPill = ({ status }) => {
    const st = STATUS_META[status] || STATUS_META.draft;
    return (
        <Badge
            display="inline-flex"
            alignItems="center"
            gap={1.5}
            bg={st.bg}
            color={st.color}
            borderWidth="1px"
            borderColor={st.border}
            borderRadius="full"
            px={2.5}
            py={0.5}
            fontSize="11px"
            fontWeight="700"
            textTransform="none"
        >
            <Box w="6px" h="6px" borderRadius="full" bg={st.dot} />
            {st.label}
        </Badge>
    );
};

export const AnnouncementsModule = ({ onOpenComposer, onOpenAnalytics, onViewBroadcastAnalytics }) => {
    const [broadcasts, setBroadcasts] = useState([]);
    const [summary, setSummary] = useState({
        total_broadcasts: 0,
        total_recipients: 0,
        delivered: 0,
        failed: 0,
        scheduled: 0,
        drafts: 0,
        sent: 0,
    });
    const [audiencesMap, setAudiencesMap] = useState({});
    const [categoriesMap, setCategoriesMap] = useState({});
    const [loading, setLoading] = useState(true);
    const [actionLoadingId, setActionLoadingId] = useState(null);

    const [statusTab, setStatusTab] = useState('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [categoryFilter, setCategoryFilter] = useState('all');
    const [sortBy, setSortBy] = useState('newest');
    const [page, setPage] = useState(1);
    const perPage = 8;

    const loadBroadcasts = useCallback(async () => {
        setLoading(true);
        try {
            const res = await adminApi.getBroadcasts({
                search: searchQuery || undefined,
                category: categoryFilter !== 'all' ? categoryFilter : undefined,
                sort: sortBy,
            });
            setBroadcasts(res.broadcasts || []);
            if (res.summary) setSummary(res.summary);
            if (res.audiences) setAudiencesMap(res.audiences);
            if (res.categories) setCategoriesMap(res.categories);
        } catch (err) {
            toaster.error({
                title: 'Load Failed',
                description: err?.response?.data?.message || 'Unable to load broadcast campaigns.',
            });
        } finally {
            setLoading(false);
        }
    }, [searchQuery, categoryFilter, sortBy]);

    useEffect(() => {
        const t = setTimeout(() => loadBroadcasts(), 180);
        return () => clearTimeout(t);
    }, [loadBroadcasts]);

    const filteredBroadcasts = useMemo(() => {
        return broadcasts.filter((b) => {
            if (statusTab === 'all') return true;
            if (statusTab === 'sent') return b.status === 'sent' || b.status === 'partially_failed';
            if (statusTab === 'failed') return b.status === 'failed' || b.status === 'partially_failed';
            return b.status === statusTab;
        });
    }, [broadcasts, statusTab]);

    const totalPages = Math.max(1, Math.ceil(filteredBroadcasts.length / perPage));
    const currentPage = Math.min(page, totalPages);
    const paginatedRows = useMemo(() => {
        const start = (currentPage - 1) * perPage;
        return filteredBroadcasts.slice(start, start + perPage);
    }, [filteredBroadcasts, currentPage]);

    useEffect(() => {
        setPage(1);
    }, [statusTab, searchQuery, categoryFilter, sortBy]);

    const handleDuplicate = async (item) => {
        setActionLoadingId(item.id);
        try {
            await adminApi.duplicateBroadcast(item.id);
            toaster.success({ title: 'Broadcast Duplicated', description: `"${item.title} (Copy)" saved as Draft.` });
            loadBroadcasts();
        } catch (err) {
            toaster.error({ title: 'Duplicate Failed', description: err?.response?.data?.message || 'Could not duplicate campaign.' });
        } finally {
            setActionLoadingId(null);
        }
    };

    const handleCancel = async (item) => {
        setActionLoadingId(item.id);
        try {
            await adminApi.cancelBroadcast(item.id);
            toaster.success({ title: 'Schedule Cancelled', description: `"${item.title}" has been cancelled.` });
            loadBroadcasts();
        } catch (err) {
            toaster.error({ title: 'Cancel Failed', description: err?.response?.data?.message || 'Unable to cancel scheduled broadcast.' });
        } finally {
            setActionLoadingId(null);
        }
    };

    const handleRetry = async (item) => {
        setActionLoadingId(item.id);
        try {
            await adminApi.retryBroadcast(item.id);
            toaster.success({ title: 'Retry Executed', description: `Retried failed deliveries for "${item.title}".` });
            loadBroadcasts();
        } catch (err) {
            toaster.error({ title: 'Retry Failed', description: err?.response?.data?.message || 'No failed deliveries to retry.' });
        } finally {
            setActionLoadingId(null);
        }
    };

    const handleExportCsv = () => {
        const headers = ['ID', 'Title', 'Category', 'Audience', 'Status', 'Recipients', 'Delivered', 'Failed', 'Read', 'Clicks', 'Created At'];
        const rows = filteredBroadcasts.map((b) => [
            b.id,
            b.title,
            categoriesMap[b.category] || b.category,
            audiencesMap[b.audience_type] || b.audience_type,
            b.status,
            b.estimated_recipients || 0,
            b.delivered_count || 0,
            b.failed_count || 0,
            b.read_count || 0,
            b.click_count || 0,
            b.sent_at || b.created_at,
        ]);
        exportRowsToCsv('migratepay-broadcast-alerts.csv', headers, rows);
        toaster.success({ title: 'CSV Exported', description: `${rows.length} broadcast record(s) exported.` });
    };

    const overallDeliveryRate = summary.total_recipients > 0
        ? ((summary.delivered / summary.total_recipients) * 100).toFixed(1)
        : '0.0';

    const tabs = [
        { id: 'all', label: `All (${summary.total_broadcasts || 0})` },
        { id: 'sent', label: `Sent (${summary.sent || 0})` },
        { id: 'scheduled', label: `Scheduled (${summary.scheduled || 0})` },
        { id: 'draft', label: `Drafts (${summary.drafts || 0})` },
        { id: 'failed', label: `Failed (${broadcasts.filter((b) => b.status === 'failed' || b.status === 'partially_failed').length})` },
    ];

    return (
        <VStack align="stretch" gap={5}>
            {/* Hero Banner */}
            <Flex
                direction={{ base: 'column', md: 'row' }}
                align={{ base: 'flex-start', md: 'center' }}
                justify="space-between"
                gap={4}
                px={{ base: 5, md: 7 }}
                py={{ base: 5, md: 6 }}
                borderRadius="2xl"
                background="linear-gradient(115deg, #2563EB 0%, #3B82F6 48%, #4F46E5 100%)"
                color="white"
                boxShadow="0 12px 30px rgba(37, 99, 235, 0.22)"
                position="relative"
                overflow="hidden"
            >
                <HStack gap={5} position="relative" zIndex={1}>
                    <Box display={{ base: 'none', sm: 'block' }} flexShrink={0}>
                        <BroadcastHeroMegaphoneSvg />
                    </Box>
                    <Box>
                        <Text fontSize={{ base: '20px', md: '24px' }} fontWeight="900" letterSpacing="-0.02em">
                            Broadcast Alerts
                        </Text>
                        <Text fontSize="13.5px" color="whiteAlpha.900" mt={0.5}>
                            Send announcements, security notices, and important notifications to your users
                        </Text>
                    </Box>
                </HStack>

                <HStack gap={2.5} position="relative" zIndex={1} flexWrap="wrap">
                    <Button
                        size="sm"
                        h="38px"
                        px={4}
                        borderRadius="xl"
                        bg="whiteAlpha.200"
                        color="white"
                        borderWidth="1px"
                        borderColor="whiteAlpha.400"
                        fontWeight="700"
                        fontSize="13px"
                        _hover={{ bg: 'whiteAlpha.300' }}
                        onClick={() => onOpenAnalytics?.()}
                    >
                        <HStack gap={1.5}>
                            <AnalyticsIcon size={15} color="white" />
                            <span>Analytics</span>
                        </HStack>
                    </Button>
                    <Button
                        size="sm"
                        h="38px"
                        px={4}
                        borderRadius="xl"
                        bg="white"
                        color="#1D4ED8"
                        fontWeight="800"
                        fontSize="13px"
                        boxShadow="0 4px 12px rgba(15, 23, 42, 0.15)"
                        _hover={{ bg: '#EFF6FF' }}
                        onClick={() => onOpenComposer?.(null)}
                    >
                        <HStack gap={1.5}>
                            <PlusIcon size={15} color="#1D4ED8" />
                            <span>Create Broadcast</span>
                        </HStack>
                    </Button>
                </HStack>
            </Flex>

            {/* 6 KPI Summary Cards (Strictly DB-driven, zero fake % trends) */}
            <SimpleGrid columns={{ base: 2, md: 3, xl: 6 }} gap={3.5}>
                <AdminKpiCard
                    stacked
                    label="Total Broadcasts"
                    value={summary.total_broadcasts}
                    subLabel={`${summary.sent} dispatched`}
                    icon={<SendIcon size={18} color="white" />}
                    iconBg="#2563EB"
                    gradient="linear-gradient(155deg, #EFF6FF 0%, #FFFFFF 80%)"
                    borderColor="#DBEAFE"
                    waveColor="#2563EB"
                />
                <AdminKpiCard
                    stacked
                    label="Total Recipients"
                    value={Number(summary.total_recipients || 0).toLocaleString()}
                    subLabel="Targeted users"
                    icon={<UsersIcon size={18} color="white" />}
                    iconBg="#10B981"
                    gradient="linear-gradient(155deg, #ECFDF3 0%, #FFFFFF 80%)"
                    borderColor="#D1FAE5"
                    waveColor="#10B981"
                />
                <AdminKpiCard
                    stacked
                    label="Delivered"
                    value={Number(summary.delivered || 0).toLocaleString()}
                    subLabel={`${overallDeliveryRate}% rate`}
                    icon={<CheckCircleIcon size={18} color="white" />}
                    iconBg="#7C3AED"
                    gradient="linear-gradient(155deg, #F5F3FF 0%, #FFFFFF 80%)"
                    borderColor="#EDE9FE"
                    waveColor="#7C3AED"
                />
                <AdminKpiCard
                    stacked
                    label="Failed"
                    value={Number(summary.failed || 0).toLocaleString()}
                    subLabel={summary.failed > 0 ? 'Retry eligible' : 'No failures'}
                    icon={<AlertCircleIcon size={18} color="white" />}
                    iconBg="#EF4444"
                    gradient="linear-gradient(155deg, #FEF2F2 0%, #FFFFFF 80%)"
                    borderColor="#FECACA"
                    waveColor="#EF4444"
                />
                <AdminKpiCard
                    stacked
                    label="Scheduled"
                    value={summary.scheduled}
                    subLabel="Queued for send"
                    icon={<ClockIcon size={18} color="white" />}
                    iconBg="#F59E0B"
                    gradient="linear-gradient(155deg, #FFFBEB 0%, #FFFFFF 80%)"
                    borderColor="#FDE68A"
                    waveColor="#F59E0B"
                />
                <AdminKpiCard
                    stacked
                    label="Drafts"
                    value={summary.drafts}
                    subLabel="Editable drafts"
                    icon={<EditIcon size={18} color="white" />}
                    iconBg="#0D9488"
                    gradient="linear-gradient(155deg, #F0FDFA 0%, #FFFFFF 80%)"
                    borderColor="#CCFBF1"
                    waveColor="#0D9488"
                />
            </SimpleGrid>

            {/* Filter + Table Card */}
            <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" boxShadow="0 2px 12px rgba(15, 23, 42, 0.04)" overflow="hidden">
                {/* Tabs & Filters */}
                <Flex
                    direction={{ base: 'column', lg: 'row' }}
                    align={{ base: 'stretch', lg: 'center' }}
                    justify="space-between"
                    gap={3}
                    p={4}
                    borderBottomWidth="1px"
                    borderColor="#F2F4F7"
                >
                    <HStack gap={1.5} flexWrap="wrap">
                        {tabs.map((tab) => {
                            const active = statusTab === tab.id;
                            return (
                                <Button
                                    key={tab.id}
                                    size="xs"
                                    h="32px"
                                    px={3.5}
                                    borderRadius="xl"
                                    bg={active ? '#155EEF' : '#F8FAFC'}
                                    color={active ? 'white' : '#475467'}
                                    borderWidth="1px"
                                    borderColor={active ? '#155EEF' : '#E2E8F0'}
                                    fontWeight="700"
                                    fontSize="12px"
                                    _hover={{ bg: active ? '#1D4ED8' : '#F1F5F9' }}
                                    onClick={() => setStatusTab(tab.id)}
                                >
                                    {tab.label}
                                </Button>
                            );
                        })}
                    </HStack>

                    <HStack gap={2.5} flexWrap="wrap">
                        <Box position="relative" w={{ base: 'full', sm: '215px' }}>
                            <Box position="absolute" left={3} top="50%" transform="translateY(-50%)" pointerEvents="none">
                                <SearchIcon size={14} color="#94A3B8" />
                            </Box>
                            <Input
                                h="34px"
                                pl={8}
                                pr={3}
                                fontSize="12.5px"
                                borderRadius="xl"
                                borderColor="#E2E8F0"
                                bg="#F8FAFC"
                                placeholder="Search broadcasts..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                        </Box>

                        <Box
                            as="select"
                            h="34px"
                            px={3}
                            fontSize="12.5px"
                            fontWeight="600"
                            borderRadius="xl"
                            borderWidth="1px"
                            borderColor="#E2E8F0"
                            bg="white"
                            color="#334155"
                            value={categoryFilter}
                            onChange={(e) => setCategoryFilter(e.target.value)}
                        >
                            <option value="all">All Categories</option>
                            {Object.entries(categoriesMap).map(([key, label]) => (
                                <option key={key} value={key}>{label}</option>
                            ))}
                        </Box>

                        <Box
                            as="select"
                            h="34px"
                            px={3}
                            fontSize="12.5px"
                            fontWeight="600"
                            borderRadius="xl"
                            borderWidth="1px"
                            borderColor="#E2E8F0"
                            bg="white"
                            color="#334155"
                            value={sortBy}
                            onChange={(e) => setSortBy(e.target.value)}
                        >
                            <option value="newest">Newest First</option>
                            <option value="oldest">Oldest First</option>
                            <option value="recipients">Most Recipients</option>
                            <option value="delivered">Highest Delivered</option>
                        </Box>

                        <Button
                            size="xs"
                            h="34px"
                            px={3}
                            borderRadius="xl"
                            variant="outline"
                            borderColor="#E2E8F0"
                            color="#334155"
                            fontWeight="700"
                            onClick={handleExportCsv}
                        >
                            <HStack gap={1.5}>
                                <DownloadIcon size={13} color="#475467" />
                                <span>CSV</span>
                            </HStack>
                        </Button>
                    </HStack>
                </Flex>

                {/* Broadcasts Table */}
                {loading ? (
                    <Flex py={16} justify="center" align="center" gap={3}>
                        <Spinner size="sm" color="#155EEF" />
                        <Text fontSize="13px" color="#64748B" fontWeight="600">Loading broadcast campaigns...</Text>
                    </Flex>
                ) : paginatedRows.length === 0 ? (
                    <Flex direction="column" align="center" justify="center" py={14} px={6} textAlign="center" gap={3}>
                        <Flex w="54px" h="54px" borderRadius="2xl" bg="#EFF6FF" align="center" justify="center">
                            <MegaphoneIcon size={24} color="#2563EB" />
                        </Flex>
                        <Box>
                            <Text fontSize="15px" fontWeight="800" color="#0F172A">No broadcast campaigns found</Text>
                            <Text fontSize="13px" color="#64748B" mt={1}>
                                Create an announcement, maintenance notice, or security alert for your MigratePay users.
                            </Text>
                        </Box>
                        <Button
                            size="sm"
                            borderRadius="xl"
                            bg="#155EEF"
                            color="white"
                            fontWeight="700"
                            onClick={() => onOpenComposer?.(null)}
                        >
                            <HStack gap={1.5}>
                                <PlusIcon size={14} color="white" />
                                <span>Create First Broadcast</span>
                            </HStack>
                        </Button>
                    </Flex>
                ) : (
                    <Box overflowX="auto">
                        <Table.Root size="sm">
                            <Table.Header bg="#F8FAFC">
                                <Table.Row>
                                    <Table.ColumnHeader py={3} px={4} fontSize="11px" fontWeight="800" color="#64748B" textTransform="uppercase">Title</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={3} fontSize="11px" fontWeight="800" color="#64748B" textTransform="uppercase">Category</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={3} fontSize="11px" fontWeight="800" color="#64748B" textTransform="uppercase">Audience</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={3} fontSize="11px" fontWeight="800" color="#64748B" textTransform="uppercase">Status</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={3} fontSize="11px" fontWeight="800" color="#64748B" textTransform="uppercase" textAlign="right">Recipients</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={3} fontSize="11px" fontWeight="800" color="#64748B" textTransform="uppercase">Delivery Rate</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={4} fontSize="11px" fontWeight="800" color="#64748B" textTransform="uppercase" textAlign="right">Actions</Table.ColumnHeader>
                                </Table.Row>
                            </Table.Header>
                            <Table.Body>
                                {paginatedRows.map((item) => {
                                    const catMeta = CATEGORY_META[item.category] || CATEGORY_META.announcement;
                                    const canEdit = item.status === 'draft' || item.status === 'scheduled';
                                    const canCancel = item.status === 'scheduled' || item.status === 'queued';
                                    const canRetry = (item.failed_count > 0) || item.status === 'failed' || item.status === 'partially_failed';
                                    const isSentState = ['sent', 'partially_failed', 'failed'].includes(item.status);
                                    const rate = item.estimated_recipients > 0
                                        ? Math.round((item.delivered_count / item.estimated_recipients) * 1000) / 10
                                        : 0;
                                    const barColor = rate >= 85 ? '#10B981' : rate >= 50 ? '#F59E0B' : '#EF4444';

                                    return (
                                        <Table.Row key={item.id} _hover={{ bg: '#F8FAFC' }} borderBottomWidth="1px" borderColor="#F1F5F9">
                                            <Table.Cell py={3.5} px={4}>
                                                <HStack gap={3}>
                                                    <Flex
                                                        w="96px"
                                                        h="42px"
                                                        borderRadius="xl"
                                                        background={catMeta.thumbBg}
                                                        color="white"
                                                        px={2.5}
                                                        align="center"
                                                        justify="center"
                                                        flexShrink={0}
                                                        boxShadow="0 3px 10px rgba(15,23,42,0.12)"
                                                    >
                                                        <Text fontSize="10px" fontWeight="800" textAlign="center" lineHeight="1.2" noOfLines={2}>
                                                            {catMeta.label.toUpperCase()}
                                                        </Text>
                                                    </Flex>
                                                    <Box minW="170px" maxW="250px">
                                                        <Text fontSize="13px" fontWeight="800" color="#0F172A" truncate>
                                                            {item.title}
                                                        </Text>
                                                        <Text fontSize="11.5px" color="#64748B" truncate>
                                                            {item.plain_text || 'Rich broadcast message'}
                                                        </Text>
                                                        {item.scheduled_at && item.status === 'scheduled' && (
                                                            <Text fontSize="10.5px" color="#B54708" fontWeight="700" mt={0.5}>
                                                                Scheduled: {formatShortDate(item.scheduled_at)}
                                                            </Text>
                                                        )}
                                                    </Box>
                                                </HStack>
                                            </Table.Cell>

                                            <Table.Cell py={3.5} px={3}>
                                                <Badge
                                                    bg={catMeta.bg}
                                                    color={catMeta.color}
                                                    borderWidth="1px"
                                                    borderColor={catMeta.border}
                                                    borderRadius="full"
                                                    px={2.5}
                                                    py={0.5}
                                                    fontSize="11px"
                                                    fontWeight="700"
                                                    textTransform="none"
                                                >
                                                    {categoriesMap[item.category] || catMeta.label}
                                                </Badge>
                                            </Table.Cell>

                                            <Table.Cell py={3.5} px={3}>
                                                <HStack gap={1.5}>
                                                    <UsersIcon size={13} color="#64748B" />
                                                    <Text fontSize="12px" fontWeight="600" color="#334155">
                                                        {audiencesMap[item.audience_type] || item.audience_type}
                                                    </Text>
                                                </HStack>
                                            </Table.Cell>

                                            <Table.Cell py={3.5} px={3}>
                                                <StatusPill status={item.status} />
                                            </Table.Cell>

                                            <Table.Cell py={3.5} px={3} textAlign="right">
                                                <Text fontSize="13px" fontWeight="700" color="#0F172A">
                                                    {item.status === 'draft' && !item.estimated_recipients
                                                        ? '—'
                                                        : Number(item.estimated_recipients || 0).toLocaleString()}
                                                </Text>
                                            </Table.Cell>

                                            <Table.Cell py={3.5} px={3}>
                                                {isSentState && item.estimated_recipients > 0 ? (
                                                    <HStack gap={2} minW="120px">
                                                        <Text fontSize="12px" fontWeight="800" color="#0F172A" w="40px">
                                                            {rate}%
                                                        </Text>
                                                        <Box flex={1} h="6px" bg="#E2E8F0" borderRadius="full" overflow="hidden">
                                                            <Box h="full" w={`${Math.min(100, rate)}%`} bg={barColor} borderRadius="full" />
                                                        </Box>
                                                    </HStack>
                                                ) : (
                                                    <Text fontSize="12px" color="#94A3B8" fontWeight="600">—</Text>
                                                )}
                                            </Table.Cell>

                                            <Table.Cell py={3.5} px={4} textAlign="right">
                                                <HStack gap={1} justify="flex-end">
                                                    <Button
                                                        size="xs"
                                                        variant="ghost"
                                                        p={1.5}
                                                        minW="28px"
                                                        h="28px"
                                                        borderRadius="lg"
                                                        title={isSentState ? 'View Delivery Analytics' : 'View Details'}
                                                        onClick={() => onViewBroadcastAnalytics?.(item.id)}
                                                    >
                                                        {isSentState ? <AnalyticsIcon size={14} color="#2563EB" /> : <EyeIcon size={14} color="#475467" />}
                                                    </Button>

                                                    {canEdit && (
                                                        <Button
                                                            size="xs"
                                                            variant="ghost"
                                                            p={1.5}
                                                            minW="28px"
                                                            h="28px"
                                                            borderRadius="lg"
                                                            title="Edit Broadcast"
                                                            onClick={() => onOpenComposer?.(item.id)}
                                                        >
                                                            <EditIcon size={14} color="#475467" />
                                                        </Button>
                                                    )}

                                                    <Button
                                                        size="xs"
                                                        variant="ghost"
                                                        p={1.5}
                                                        minW="28px"
                                                        h="28px"
                                                        borderRadius="lg"
                                                        title="Duplicate Broadcast"
                                                        disabled={actionLoadingId === item.id}
                                                        onClick={() => handleDuplicate(item)}
                                                    >
                                                        <CopyIcon size={14} color="#475467" />
                                                    </Button>

                                                    {canRetry && (
                                                        <Button
                                                            size="xs"
                                                            variant="ghost"
                                                            p={1.5}
                                                            minW="28px"
                                                            h="28px"
                                                            borderRadius="lg"
                                                            title="Retry Failed Deliveries"
                                                            disabled={actionLoadingId === item.id}
                                                            onClick={() => handleRetry(item)}
                                                        >
                                                            <RefreshIcon size={14} color="#EA580C" />
                                                        </Button>
                                                    )}

                                                    {canCancel && (
                                                        <Button
                                                            size="xs"
                                                            variant="ghost"
                                                            p={1.5}
                                                            minW="28px"
                                                            h="28px"
                                                            borderRadius="lg"
                                                            title="Cancel Scheduled Broadcast"
                                                            disabled={actionLoadingId === item.id}
                                                            onClick={() => handleCancel(item)}
                                                        >
                                                            <CloseIcon size={14} color="#DC2626" />
                                                        </Button>
                                                    )}
                                                </HStack>
                                            </Table.Cell>
                                        </Table.Row>
                                    );
                                })}
                            </Table.Body>
                        </Table.Root>
                    </Box>
                )}

                {/* Pagination */}
                {filteredBroadcasts.length > 0 && (
                    <Flex px={4} py={3} borderTopWidth="1px" borderColor="#F2F4F7" justify="space-between" align="center" flexWrap="wrap" gap={2}>
                        <Text fontSize="12px" color="#64748B" fontWeight="600">
                            Showing {(currentPage - 1) * perPage + 1} to {Math.min(currentPage * perPage, filteredBroadcasts.length)} of {filteredBroadcasts.length} broadcasts
                        </Text>
                        <HStack gap={1.5}>
                            <Button
                                size="xs"
                                variant="outline"
                                borderRadius="lg"
                                disabled={currentPage <= 1}
                                onClick={() => setPage((p) => Math.max(1, p - 1))}
                            >
                                Prev
                            </Button>
                            <Badge bg="#155EEF" color="white" borderRadius="lg" px={2.5} py={1} fontSize="11px">
                                {currentPage} / {totalPages}
                            </Badge>
                            <Button
                                size="xs"
                                variant="outline"
                                borderRadius="lg"
                                disabled={currentPage >= totalPages}
                                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                            >
                                Next
                            </Button>
                        </HStack>
                    </Flex>
                )}
            </Box>
        </VStack>
    );
};
