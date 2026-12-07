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
    Portal,
} from '@chakra-ui/react';
import adminApi from '../../../services/adminApi';
import { toaster } from '../../../components/feedback/toaster';
import { AdminKpiCard, formatShortDate } from '../../../components/admin/AdminUiPrimitives';
import {
    MegaphoneIcon,
    PlusIcon,
    SearchIcon,
    EyeIcon,
    EditIcon,
    CopyIcon,
    TrashIcon,
    CheckCircleIcon,
    ClockIcon,
    AlertCircleIcon,
    StarIcon,
    CalendarIcon,
    CloseIcon,
    FileIcon,
    RefreshIcon,
} from '../../../components/common/Icons';
import { BannerEditorPage } from './BannerEditorPage';

const MegaphoneHeroSvg = () => (
    <svg width="104" height="74" viewBox="0 0 104 74" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
            <linearGradient id="bnHeroMeg" x1="18" y1="10" x2="86" y2="62" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#E0E7FF" />
                <stop offset="100%" stopColor="#6366F1" />
            </linearGradient>
        </defs>
        <circle cx="54" cy="37" r="32" fill="#FFFFFF" fillOpacity="0.14" />
        <path d="M22 33C22 29.6863 24.6863 27 28 27H42L70 15V59L42 47H28C24.6863 47 22 44.3137 22 41V33Z" fill="url(#bnHeroMeg)" stroke="#FFFFFF" strokeWidth="1.5" />
        <path d="M32 47L36 62H45L41 47" fill="#312E81" />
        <path d="M77 28C80.5 31 82.5 34 82.5 37C82.5 40 80.5 43 77 46" stroke="#FDE047" strokeWidth="2.8" strokeLinecap="round" />
        <circle cx="85" cy="18" r="4" fill="#FACC15" />
    </svg>
);

const PLACEMENT_LABELS = {
    above_header: 'Top Banner',
    below_header: 'Below Header',
    between_sections: 'Between Sections',
    promo_section: 'Promo Spotlight',
    above_footer: 'Above Footer',
    below_footer: 'Footer Bar',
};

const BannerMiniThumbnail = ({ banner }) => {
    const design = banner.design || {};
    const elements = Array.isArray(banner.elements) ? banner.elements : [];
    const bg = design.bg_gradient || design.bg_color || 'linear-gradient(135deg, #1E3A8A 0%, #2563EB 100%)';
    const textColor = design.text_color || '#FFFFFF';
    const heading = elements.find((e) => e.type === 'heading')?.content || banner.name || 'Promo Banner';
    const sub = elements.find((e) => ['subheading', 'description', 'text', 'coupon'].includes(e.type))?.content || '';
    const imgSrc = elements.find((e) => e.type === 'image' && e.src)?.src;

    return (
        <Flex
            w="104px"
            h="46px"
            borderRadius="xl"
            background={bg}
            color={textColor}
            px={2.5}
            py={1.5}
            align="center"
            justify="space-between"
            gap={1.5}
            overflow="hidden"
            position="relative"
            boxShadow="0 4px 10px rgba(15, 23, 42, 0.14)"
            flexShrink={0}
        >
            <Box minW={0} flex="1">
                <Text fontSize="9px" fontWeight="900" lineHeight="1.15" truncate textTransform="uppercase">
                    {heading}
                </Text>
                {sub && (
                    <Text fontSize="8px" fontWeight="600" opacity={0.9} truncate mt={0.5}>
                        {String(sub).replace(/<[^>]+>/g, '')}
                    </Text>
                )}
            </Box>
            {imgSrc && (
                <Box w="28px" h="28px" borderRadius="md" overflow="hidden" flexShrink={0}>
                    <img src={imgSrc} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                </Box>
            )}
        </Flex>
    );
};

const BannerStatusBadge = ({ status }) => {
    const map = {
        active: { label: 'Published', bg: '#ECFDF3', color: '#027A48', border: '#ABEFC6', dot: '#12B76A' },
        scheduled: { label: 'Scheduled', bg: '#FFFAEB', color: '#B54708', border: '#FEDF89', dot: '#F79009' },
        draft: { label: 'Draft', bg: '#EFF6FF', color: '#175CD3', border: '#B2DDFF', dot: '#155EEF' },
        expired: { label: 'Expired', bg: '#F2F4F7', color: '#475467', border: '#E4E7EC', dot: '#667085' },
        paused: { label: 'Paused', bg: '#FEF3F2', color: '#B42318', border: '#FECDCA', dot: '#F04438' },
    };
    const st = map[status] || map.draft;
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

export const BannersModule = ({ initialEditBannerId = null }) => {
    const [mode, setMode] = useState(initialEditBannerId ? 'editor' : 'list'); // 'list' | 'editor'
    const [editingBannerId, setEditingBannerId] = useState(initialEditBannerId);

    const [banners, setBanners] = useState([]);
    const [summary, setSummary] = useState({ total: 0, published: 0, scheduled: 0, drafts: 0, expired: 0, paused: 0 });
    const [loading, setLoading] = useState(true);

    // Filters
    const [statusTab, setStatusTab] = useState('all');
    const [search, setSearch] = useState('');
    const [placementFilter, setPlacementFilter] = useState('all');
    const [campaignTypeFilter, setCampaignTypeFilter] = useState('all');
    const [sortBy, setSortBy] = useState('newest');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(8);

    // Modals
    const [previewBanner, setPreviewBanner] = useState(null);
    const [deletingBanner, setDeletingBanner] = useState(null);
    const [busyId, setBusyId] = useState(null);

    const fetchBanners = useCallback(async () => {
        setLoading(true);
        try {
            const res = await adminApi.getBanners({
                search: search.trim() || undefined,
                status: statusTab !== 'all' ? statusTab : undefined,
                placement: placementFilter !== 'all' ? placementFilter : undefined,
                campaign_type: campaignTypeFilter !== 'all' ? campaignTypeFilter : undefined,
                sort: sortBy,
            });
            setBanners(res.banners || res.data || []);
            if (res.summary) setSummary(res.summary);
            setPage(1);
        } catch (err) {
            toaster.error({
                title: 'Failed to Load Banners',
                description: err?.response?.data?.message || 'Unable to load promotional banners.',
            });
        } finally {
            setLoading(false);
        }
    }, [search, statusTab, placementFilter, campaignTypeFilter, sortBy]);

    useEffect(() => {
        if (mode === 'list') {
            fetchBanners();
        }
    }, [mode, fetchBanners]);

    const openEditor = (bannerId = null) => {
        setEditingBannerId(bannerId);
        setMode('editor');
    };

    const handleDuplicate = async (banner) => {
        setBusyId(banner.id);
        try {
            await adminApi.duplicateBanner(banner.id);
            toaster.success({ title: 'Banner Duplicated', description: `"${banner.name}" copied cleanly as Draft.` });
            fetchBanners();
        } catch (err) {
            toaster.error({ title: 'Duplicate Failed', description: err?.response?.data?.message || 'Unable to duplicate banner.' });
        } finally {
            setBusyId(null);
        }
    };

    const handleQuickToggle = async (banner) => {
        const eff = banner.effective_status || banner.status;
        const nextStatus = eff === 'active' ? 'disabled' : 'active';
        setBusyId(banner.id);
        try {
            await adminApi.toggleBannerStatus(banner.id, nextStatus);
            toaster.success({
                title: nextStatus === 'active' ? 'Banner Published' : 'Banner Paused',
                description: `"${banner.name}" is now ${nextStatus === 'active' ? 'live on homepage' : 'paused'}.`,
            });
            fetchBanners();
        } catch (err) {
            toaster.error({ title: 'Update Failed', description: err?.response?.data?.message || 'Unable to toggle banner status.' });
        } finally {
            setBusyId(null);
        }
    };

    const handleConfirmDelete = async () => {
        if (!deletingBanner) return;
        setBusyId(deletingBanner.id);
        try {
            await adminApi.deleteBanner(deletingBanner.id);
            toaster.success({ title: 'Banner Deleted', description: `"${deletingBanner.name}" removed cleanly.` });
            setDeletingBanner(null);
            fetchBanners();
        } catch (err) {
            toaster.error({ title: 'Delete Failed', description: err?.response?.data?.message || 'Unable to delete banner.' });
        } finally {
            setBusyId(null);
        }
    };

    const totalPages = Math.max(1, Math.ceil(banners.length / pageSize));
    const pagedBanners = useMemo(() => {
        const start = (page - 1) * pageSize;
        return banners.slice(start, start + pageSize);
    }, [banners, page, pageSize]);

    if (mode === 'editor') {
        return (
            <BannerEditorPage
                bannerId={editingBannerId}
                onBack={() => {
                    setMode('list');
                    setEditingBannerId(null);
                }}
                onSaved={() => {
                    setMode('list');
                    setEditingBannerId(null);
                    fetchBanners();
                }}
            />
        );
    }

    return (
        <Box maxW="1440px" mx="auto" spaceY={5}>
            {/* Top Violet-Blue Promotional Banner Hero */}
            <Box
                position="relative"
                overflow="hidden"
                borderRadius="2xl"
                bg="linear-gradient(125deg, #4338CA 0%, #4F46E5 52%, #2563EB 100%)"
                px={{ base: 5, md: 7 }}
                py={{ base: 5, md: 6 }}
                color="white"
                boxShadow="0 10px 28px rgba(67, 56, 202, 0.24)"
            >
                <Box position="absolute" right="-40px" top="-60px" w="260px" h="260px" borderRadius="full" bg="radial-gradient(circle, rgba(255,255,255,0.16) 0%, transparent 70%)" pointerEvents="none" />
                <Flex direction={{ base: 'column', md: 'row' }} align={{ base: 'flex-start', md: 'center' }} justify="space-between" gap={4} position="relative" zIndex={1}>
                    <Flex align="center" gap={{ base: 4, md: 5 }}>
                        <Box display={{ base: 'none', sm: 'block' }} flexShrink={0}>
                            <MegaphoneHeroSvg />
                        </Box>
                        <Box>
                            <Text fontSize={{ base: 'xl', md: '2xl' }} fontWeight="900" letterSpacing="-0.02em">
                                Promotional Banners
                            </Text>
                            <Text fontSize={{ base: 'xs', md: 'sm' }} color="whiteAlpha.900" mt={1}>
                                Create, design, schedule and deploy high-converting homepage promotions with ease.
                            </Text>
                        </Box>
                    </Flex>
                    <Button
                        bg="white"
                        color="#4338CA"
                        fontWeight="800"
                        fontSize="sm"
                        px={5}
                        h="42px"
                        borderRadius="xl"
                        boxShadow="0 4px 12px rgba(15, 23, 42, 0.16)"
                        _hover={{ bg: '#F8FAFC', transform: 'translateY(-1px)' }}
                        onClick={() => openEditor(null)}
                    >
                        <HStack gap={2}>
                            <PlusIcon size={16} />
                            <Text>Create New Banner</Text>
                        </HStack>
                    </Button>
                </Flex>
            </Box>

            {/* 5 Authoritative Overview Cards */}
            <SimpleGrid columns={{ base: 2, md: 3, xl: 5 }} gap={3.5}>
                <AdminKpiCard
                    label="Total Banners"
                    value={summary.total}
                    icon={<MegaphoneIcon size={19} />}
                    iconBg="#155EEF"
                    gradient="linear-gradient(145deg, #EFF6FF 0%, #FFFFFF 84%)"
                    borderColor="#DBEAFE"
                    waveColor="#3B82F6"
                    onClick={() => setStatusTab('all')}
                />
                <AdminKpiCard
                    label="Published"
                    value={summary.published}
                    icon={<CheckCircleIcon size={19} />}
                    iconBg="#12B76A"
                    gradient="linear-gradient(145deg, #ECFDF3 0%, #FFFFFF 84%)"
                    borderColor="#D1FADF"
                    waveColor="#10B981"
                    onClick={() => setStatusTab('published')}
                />
                <AdminKpiCard
                    label="Scheduled"
                    value={summary.scheduled}
                    icon={<ClockIcon size={19} />}
                    iconBg="#F79009"
                    gradient="linear-gradient(145deg, #FFFAEB 0%, #FFFFFF 84%)"
                    borderColor="#FEDF89"
                    waveColor="#F59E0B"
                    onClick={() => setStatusTab('scheduled')}
                />
                <AdminKpiCard
                    label="Drafts"
                    value={summary.drafts}
                    icon={<FileIcon size={19} />}
                    iconBg="#7C3AED"
                    gradient="linear-gradient(145deg, #F5F3FF 0%, #FFFFFF 84%)"
                    borderColor="#E9D5FF"
                    waveColor="#8B5CF6"
                    onClick={() => setStatusTab('drafts')}
                />
                <AdminKpiCard
                    label="Expired"
                    value={summary.expired}
                    icon={<AlertCircleIcon size={19} />}
                    iconBg="#F04438"
                    gradient="linear-gradient(145deg, #FEF2F2 0%, #FFFFFF 84%)"
                    borderColor="#FECDCA"
                    waveColor="#EF4438"
                    onClick={() => setStatusTab('expired')}
                />
            </SimpleGrid>

            {/* Filter Tabs, Search & Table Card */}
            <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={{ base: 4, md: 5 }} boxShadow="0 2px 12px rgba(15, 23, 42, 0.03)">
                <Flex justify="space-between" align="center" gap={3} flexWrap="wrap" mb={4}>
                    {/* Pill Status Tabs */}
                    <HStack gap={1.5} bg="#F8FAFC" p={1} borderRadius="xl" borderWidth="1px" borderColor="#E5EAF2" flexWrap="wrap">
                        {[
                            { id: 'all', label: `All (${summary.total})` },
                            { id: 'published', label: `Published (${summary.published})` },
                            { id: 'scheduled', label: `Scheduled (${summary.scheduled})` },
                            { id: 'drafts', label: `Drafts (${summary.drafts})` },
                            { id: 'expired', label: `Expired (${summary.expired})` },
                        ].map((tab) => {
                            const active = statusTab === tab.id;
                            return (
                                <Button
                                    key={tab.id}
                                    size="xs"
                                    h="32px"
                                    px={3}
                                    borderRadius="lg"
                                    bg={active ? '#155EEF' : 'transparent'}
                                    color={active ? 'white' : '#475467'}
                                    fontWeight="700"
                                    _hover={{ bg: active ? '#155EEF' : '#E2E8F0' }}
                                    onClick={() => setStatusTab(tab.id)}
                                >
                                    {tab.label}
                                </Button>
                            );
                        })}
                    </HStack>

                    {/* Search & Selectors */}
                    <HStack gap={2} flexWrap="wrap">
                        <Box position="relative" w={{ base: '100%', sm: '210px' }}>
                            <Box position="absolute" left={3} top="50%" transform="translateY(-50%)" color="#667085" pointerEvents="none">
                                <SearchIcon size={14} />
                            </Box>
                            <Input
                                pl={8}
                                h="36px"
                                size="sm"
                                borderRadius="xl"
                                borderColor="#D0D5DD"
                                placeholder="Search banners..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </Box>

                        <select
                            aria-label="Filter placement"
                            value={placementFilter}
                            onChange={(e) => setPlacementFilter(e.target.value)}
                            style={{ height: '36px', padding: '0 10px', borderRadius: '10px', border: '1px solid #D0D5DD', background: '#FFFFFF', fontSize: '12px', fontWeight: 600 }}
                        >
                            <option value="all">All Positions</option>
                            {Object.entries(PLACEMENT_LABELS).map(([k, v]) => (
                                <option key={k} value={k}>{v}</option>
                            ))}
                        </select>

                        <select
                            aria-label="Filter campaign type"
                            value={campaignTypeFilter}
                            onChange={(e) => setCampaignTypeFilter(e.target.value)}
                            style={{ height: '36px', padding: '0 10px', borderRadius: '10px', border: '1px solid #D0D5DD', background: '#FFFFFF', fontSize: '12px', fontWeight: 600 }}
                        >
                            <option value="all">All Types</option>
                            <option value="promotional">Promotional</option>
                            <option value="coupon">Coupon Offer</option>
                            <option value="seasonal">Seasonal Sale</option>
                            <option value="announcement">Announcement</option>
                        </select>

                        <select
                            aria-label="Sort banners"
                            value={sortBy}
                            onChange={(e) => setSortBy(e.target.value)}
                            style={{ height: '36px', padding: '0 10px', borderRadius: '10px', border: '1px solid #D0D5DD', background: '#FFFFFF', fontSize: '12px', fontWeight: 600 }}
                        >
                            <option value="newest">Newest</option>
                            <option value="priority">Priority Order</option>
                            <option value="performance">Top Performance</option>
                            <option value="oldest">Oldest</option>
                        </select>

                        <Button size="sm" h="36px" variant="outline" borderRadius="xl" onClick={fetchBanners} title="Refresh banners">
                            <RefreshIcon size={14} />
                        </Button>
                    </HStack>
                </Flex>

                {loading ? (
                    <Flex py={16} justify="center" align="center" gap={3}>
                        <Spinner color="#155EEF" />
                        <Text fontSize="sm" fontWeight="600" color="#475467">Loading promotional banners...</Text>
                    </Flex>
                ) : pagedBanners.length === 0 ? (
                    <Flex
                        direction="column"
                        align="center"
                        justify="center"
                        py={14}
                        px={6}
                        borderRadius="2xl"
                        borderWidth="1px"
                        borderStyle="dashed"
                        borderColor="#CBD5E1"
                        bg="linear-gradient(180deg, #F8FAFF 0%, #FFFFFF 100%)"
                        textAlign="center"
                    >
                        <Flex w="64px" h="64px" borderRadius="2xl" bg="#EEF2FF" color="#4338CA" align="center" justify="center" mb={3}>
                            <MegaphoneIcon size={30} />
                        </Flex>
                        <Text fontSize="md" fontWeight="800" color="#101828">No Promotional Banners Yet</Text>
                        <Text fontSize="xs" color="#667085" mt={1} maxW="420px">
                            Launch interactive homepage campaigns, seasonal coupon strips, and timed announcements directly onto MigratePay storefront slots.
                        </Text>
                        <Button mt={4} bg="#155EEF" color="white" borderRadius="xl" px={5} onClick={() => openEditor(null)}>
                            <HStack gap={2}><PlusIcon size={15} /><Text>Create New Banner</Text></HStack>
                        </Button>
                    </Flex>
                ) : (
                    <Box overflowX="auto" borderWidth="1px" borderColor="#E5EAF2" borderRadius="xl">
                        <Table.Root size="sm">
                            <Table.Header bg="#F8FAFC">
                                <Table.Row>
                                    <Table.ColumnHeader py={3} px={2.5} fontSize="11px" fontWeight="800" color="#475467">BANNER</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={2.5} fontSize="11px" fontWeight="800" color="#475467">TITLE & CAMPAIGN</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={2.5} fontSize="11px" fontWeight="800" color="#475467">PLACEMENT</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={2.5} fontSize="11px" fontWeight="800" color="#475467">STATUS</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={2.5} fontSize="11px" fontWeight="800" color="#475467">SCHEDULE</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={2} fontSize="11px" fontWeight="800" color="#475467">PRIORITY</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={2.5} fontSize="11px" fontWeight="800" color="#475467">PERFORMANCE</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} px={2.5} fontSize="11px" fontWeight="800" color="#475467" textAlign="right">ACTIONS</Table.ColumnHeader>
                                </Table.Row>
                            </Table.Header>
                            <Table.Body>
                                {pagedBanners.map((b) => {
                                    const eff = b.effective_status || b.status;
                                    const scheduleText = b.start_date || b.end_date
                                        ? `${b.start_date ? formatShortDate(b.start_date) : 'Now'} – ${b.end_date ? formatShortDate(b.end_date) : 'No end'}`
                                        : 'Always On';
                                    return (
                                        <Table.Row key={b.id} _hover={{ bg: '#F8FAFC' }}>
                                            <Table.Cell py={3} px={2.5}>
                                                <BannerMiniThumbnail banner={b} />
                                            </Table.Cell>
                                            <Table.Cell py={3} px={2.5} maxW="175px">
                                                <Text fontSize="sm" fontWeight="800" color="#101828" truncate>{b.name}</Text>
                                                <Text fontSize="xs" color="#667085" truncate>
                                                    {b.description || (b.campaign_type ? `${b.campaign_type} campaign` : 'Homepage promotional campaign')}
                                                </Text>
                                            </Table.Cell>
                                            <Table.Cell py={3} px={2.5}>
                                                <Badge bg="#EFF6FF" color="#155EEF" borderRadius="lg" px={2} py={1} fontSize="11px" fontWeight="700" whiteSpace="nowrap">
                                                    {PLACEMENT_LABELS[b.placement] || b.placement}
                                                </Badge>
                                            </Table.Cell>
                                            <Table.Cell py={3} px={2.5}>
                                                <BannerStatusBadge status={eff} />
                                            </Table.Cell>
                                            <Table.Cell py={3} px={2.5} whiteSpace="nowrap">
                                                <HStack gap={1} color="#475467" fontSize="11.5px">
                                                    <CalendarIcon size={12} />
                                                    <Text fontWeight="600">{scheduleText}</Text>
                                                </HStack>
                                            </Table.Cell>
                                            <Table.Cell py={3} px={2}>
                                                <HStack gap={1} color="#F79009">
                                                    <StarIcon size={13} />
                                                    <Text fontSize="xs" fontWeight="800" color="#101828">{b.priority ?? 10}</Text>
                                                </HStack>
                                            </Table.Cell>
                                            <Table.Cell py={3} px={2.5} fontSize="xs" whiteSpace="nowrap">
                                                <Text fontWeight="800" color="#101828">{b.clicks_count ?? 0} clicks</Text>
                                                <Text fontSize="10px" color="#667085">{b.views_count ?? 0} views</Text>
                                            </Table.Cell>
                                            <Table.Cell py={3} px={2.5} textAlign="right">
                                                <HStack justify="flex-end" gap={1}>
                                                    <Button size="xs" minW="28px" h="28px" px={1.5} variant="outline" borderRadius="lg" title="Preview Banner" aria-label="Preview Banner" onClick={() => setPreviewBanner(b)}>
                                                        <EyeIcon size={13} />
                                                    </Button>
                                                    <Button size="xs" minW="28px" h="28px" px={1.5} variant="outline" borderRadius="lg" title="Edit in Visual Studio" aria-label="Edit Banner" onClick={() => openEditor(b.id)}>
                                                        <EditIcon size={13} />
                                                    </Button>
                                                    <Button size="xs" minW="28px" h="28px" px={1.5} variant="outline" borderRadius="lg" title="Duplicate Banner" aria-label="Duplicate Banner" disabled={busyId === b.id} onClick={() => handleDuplicate(b)}>
                                                        <CopyIcon size={13} />
                                                    </Button>
                                                    <Button
                                                        size="xs"
                                                        h="28px"
                                                        px={2}
                                                        variant="outline"
                                                        borderRadius="lg"
                                                        bg={eff === 'active' ? '#ECFDF3' : '#F8FAFC'}
                                                        color={eff === 'active' ? '#027A48' : '#475467'}
                                                        borderColor={eff === 'active' ? '#ABEFC6' : '#D0D5DD'}
                                                        title={eff === 'active' ? 'Pause Banner' : 'Publish Banner'}
                                                        disabled={busyId === b.id}
                                                        onClick={() => handleQuickToggle(b)}
                                                    >
                                                        {eff === 'active' ? 'Live' : 'Off'}
                                                    </Button>
                                                    <Button size="xs" minW="28px" h="28px" px={1.5} bg="#FEF3F2" color="#D92D20" borderRadius="lg" title="Delete Banner" aria-label="Delete Banner" onClick={() => setDeletingBanner(b)}>
                                                        <TrashIcon size={13} />
                                                    </Button>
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
                <Flex justify="space-between" align="center" mt={4} pt={3} borderTopWidth="1px" borderColor="#F1F5F9" flexWrap="wrap" gap={3}>
                    <HStack gap={2.5}>
                        <Text fontSize="xs" color="#667085" fontWeight="600">
                            Showing {banners.length === 0 ? 0 : (page - 1) * pageSize + 1} to {Math.min(page * pageSize, banners.length)} of {banners.length} banners
                        </Text>
                        <select
                            aria-label="Rows per page"
                            value={pageSize}
                            onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
                            style={{ height: '28px', borderRadius: '8px', border: '1px solid #D0D5DD', fontSize: '12px', padding: '0 6px' }}
                        >
                            <option value={5}>5 / page</option>
                            <option value={8}>8 / page</option>
                            <option value={20}>20 / page</option>
                        </select>
                    </HStack>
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

            {/* Preview Modal */}
            {previewBanner && (
                <Portal>
                    <Flex position="fixed" inset={0} zIndex={1600} bg="rgba(15, 23, 42, 0.65)" align="center" justify="center" p={4} onClick={() => setPreviewBanner(null)}>
                        <Box bg="white" borderRadius="2xl" maxW="760px" w="full" overflow="hidden" onClick={(e) => e.stopPropagation()}>
                            <Flex px={5} py={3.5} justify="space-between" align="center" borderBottomWidth="1px" borderColor="#E5EAF2">
                                <Box>
                                    <Text fontSize="sm" fontWeight="800" color="#101828">{previewBanner.name}</Text>
                                    <Text fontSize="xs" color="#667085">Slot: {PLACEMENT_LABELS[previewBanner.placement] || previewBanner.placement}</Text>
                                </Box>
                                <HStack gap={2}>
                                    <Button size="xs" bg="#155EEF" color="white" borderRadius="lg" onClick={() => { const id = previewBanner.id; setPreviewBanner(null); openEditor(id); }}>
                                        Open in Editor
                                    </Button>
                                    <Button size="xs" variant="ghost" onClick={() => setPreviewBanner(null)}><CloseIcon size={16} /></Button>
                                </HStack>
                            </Flex>
                            <Box p={6} bg="#F8FAFC">
                                {(() => {
                                    const design = previewBanner.design || {};
                                    const els = Array.isArray(previewBanner.elements) ? previewBanner.elements : [];
                                    const bg = design.bg_gradient || design.bg_color || 'linear-gradient(135deg, #1E3A8A 0%, #2563EB 100%)';
                                    return (
                                        <Flex borderRadius="2xl" background={bg} color={design.text_color || '#FFFFFF'} p={6} align="center" justify="space-between" gap={4} flexWrap="wrap">
                                            {els.filter((e) => e.type === 'image' && e.src).map((img, i) => (
                                                <img key={i} src={img.src} alt={img.alt || ''} style={{ maxHeight: '110px', borderRadius: '12px' }} />
                                            ))}
                                            <VStack align="flex-start" gap={2} flex="1">
                                                {els.map((el, i) => {
                                                    if (el.type === 'image') return null;
                                                    if (el.type === 'button' || el.type === 'cta') {
                                                        return <Badge key={i} bg={el.bgColor || '#FACC15'} color={el.textColor || '#0F172A'} px={4} py={1.5} borderRadius="full" fontSize="xs" fontWeight="800">{el.content}</Badge>;
                                                    }
                                                    return <Text key={i} fontSize={el.type === 'heading' ? 'xl' : 'sm'} fontWeight={el.type === 'heading' ? '900' : '600'}>{el.content}</Text>;
                                                })}
                                            </VStack>
                                        </Flex>
                                    );
                                })()}
                            </Box>
                        </Box>
                    </Flex>
                </Portal>
            )}

            {/* Safe Delete Confirmation Modal */}
            {deletingBanner && (
                <Portal>
                    <Flex position="fixed" inset={0} zIndex={1600} bg="rgba(15, 23, 42, 0.55)" align="center" justify="center" p={4} onClick={() => setDeletingBanner(null)}>
                        <Box bg="white" borderRadius="2xl" maxW="420px" w="full" p={6} onClick={(e) => e.stopPropagation()}>
                            <Text fontSize="md" fontWeight="800" color="#101828">Delete Banner?</Text>
                            <Text fontSize="xs" color="#475467" mt={1.5}>
                                Are you sure you want to delete "{deletingBanner.name}"? If you only want to stop showing it temporarily, pause it instead.
                            </Text>
                            <HStack justify="flex-end" gap={2} mt={5}>
                                <Button size="sm" variant="outline" borderRadius="xl" onClick={() => setDeletingBanner(null)}>Cancel</Button>
                                <Button size="sm" bg="#D92D20" color="white" borderRadius="xl" onClick={handleConfirmDelete} disabled={busyId === deletingBanner.id}>
                                    Delete Banner
                                </Button>
                            </HStack>
                        </Box>
                    </Flex>
                </Portal>
            )}
        </Box>
    );
};

export default BannersModule;
