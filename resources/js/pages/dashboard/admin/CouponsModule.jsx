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
import { AdminKpiCard, formatMoney, formatShortDate, exportRowsToCsv } from '../../../components/admin/AdminUiPrimitives';
import {
    TagIcon,
    PlusIcon,
    SearchIcon,
    EyeIcon,
    EditIcon,
    CopyIcon,
    TrashIcon,
    CheckCircleIcon,
    ClockIcon,
    AlertCircleIcon,
    AnalyticsIcon,
    DownloadIcon,
    PauseIcon,
    PlayIcon,
    RefreshIcon,
} from '../../../components/common/Icons';

const CouponHeroGiftSvg = () => (
    <svg width="104" height="74" viewBox="0 0 104 74" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="24" y="26" width="54" height="36" rx="10" fill="#A855F7" stroke="#E9D5FF" strokeWidth="1.5" />
        <rect x="20" y="18" width="62" height="12" rx="5" fill="#7C3AED" />
        <rect x="47" y="18" width="8" height="44" fill="#FACC15" />
        <path d="M46 18C38 18 36 8 44 8C49 8 51 14 51 18" stroke="#FACC15" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M56 18C64 18 66 8 58 8C53 8 51 14 51 18" stroke="#FACC15" strokeWidth="3.5" strokeLinecap="round" />
        <circle cx="84" cy="24" r="4" fill="#FDE047" />
        <circle cx="16" cy="48" r="3" fill="#93C5FD" />
    </svg>
);

const CouponThumb = ({ coupon }) => {
    const type = coupon.discount_type;
    const bg = type === 'fee_waiver'
        ? 'linear-gradient(135deg, #4F46E5 0%, #7C3AED 100%)'
        : type === 'fixed'
            ? 'linear-gradient(135deg, #0F172A 0%, #1D4ED8 100%)'
            : 'linear-gradient(135deg, #1E1B4B 0%, #3730A3 100%)';

    const label = type === 'fee_waiver'
        ? 'FEE WAIVED'
        : type === 'fixed'
            ? `৳${Number(coupon.discount_value || 0)} OFF`
            : `${Number(coupon.discount_value || 0)}% OFF`;

    return (
        <Flex w="108px" h="44px" borderRadius="xl" background={bg} color="white" px={2.5} align="center" justify="space-between" boxShadow="0 4px 10px rgba(15,23,42,0.14)" flexShrink={0}>
            <Box minW={0}>
                <Text fontSize="11px" fontWeight="900" color="#FACC15" lineHeight="1.1">{label}</Text>
                <Text fontSize="9px" fontWeight="600" color="whiteAlpha.850" truncate>{coupon.code}</Text>
            </Box>
            <TagIcon size={14} color="#FDE047" />
        </Flex>
    );
};

const CouponStatusBadge = ({ status }) => {
    const map = {
        active: { label: 'Active', bg: '#ECFDF3', color: '#027A48', border: '#ABEFC6', dot: '#12B76A' },
        scheduled: { label: 'Scheduled', bg: '#FFFAEB', color: '#B54708', border: '#FEDF89', dot: '#F79009' },
        expired: { label: 'Expired', bg: '#FEF3F2', color: '#B42318', border: '#FECDCA', dot: '#F04438' },
        depleted: { label: 'Depleted', bg: '#FEF3F2', color: '#B42318', border: '#FECDCA', dot: '#F04438' },
        paused: { label: 'Paused', bg: '#F2F4F7', color: '#475467', border: '#E4E7EC', dot: '#667085' },
        disabled: { label: 'Draft', bg: '#EFF6FF', color: '#175CD3', border: '#B2DDFF', dot: '#155EEF' },
    };
    const st = map[status] || map.disabled;
    return (
        <Badge display="inline-flex" alignItems="center" gap={1.5} bg={st.bg} color={st.color} borderWidth="1px" borderColor={st.border} borderRadius="full" px={2.5} py={0.5} fontSize="11px" fontWeight="700" textTransform="none">
            <Box w="6px" h="6px" borderRadius="full" bg={st.dot} />
            {st.label}
        </Badge>
    );
};

export const CouponsModule = ({ onOpenEditor, onOpenAnalytics, onViewCouponAnalytics }) => {
    const [coupons, setCoupons] = useState([]);
    const [summary, setSummary] = useState({
        total_coupons: 0,
        active_coupons: 0,
        scheduled_coupons: 0,
        expired_coupons: 0,
        draft_coupons: 0,
        paused_coupons: 0,
        total_uses: 0,
        total_discount_given: '0.00',
        total_deals_using_coupons: 0,
    });
    const [loading, setLoading] = useState(true);

    const [statusTab, setStatusTab] = useState('all');
    const [search, setSearch] = useState('');
    const [typeFilter, setTypeFilter] = useState('all');
    const [sortBy, setSortBy] = useState('newest');
    const [page, setPage] = useState(1);
    const pageSize = 8;
    const [deletingCoupon, setDeletingCoupon] = useState(null);
    const [busyId, setBusyId] = useState(null);

    const fetchCoupons = useCallback(async () => {
        setLoading(true);
        try {
            const res = await adminApi.getCoupons({
                search: search.trim() || undefined,
                status: statusTab !== 'all' ? statusTab : undefined,
                discount_type: typeFilter !== 'all' ? typeFilter : undefined,
                sort: sortBy,
            });
            setCoupons(res.coupons || []);
            if (res.summary) setSummary(res.summary);
            setPage(1);
        } catch (err) {
            toaster.error({ title: 'Load Failed', description: err?.response?.data?.message || 'Unable to load coupons.' });
        } finally {
            setLoading(false);
        }
    }, [search, statusTab, typeFilter, sortBy]);

    useEffect(() => {
        fetchCoupons();
    }, [fetchCoupons]);

    const handleDuplicate = async (c) => {
        setBusyId(c.id);
        try {
            await adminApi.duplicateCoupon(c.id);
            toaster.success({ title: 'Coupon Duplicated', description: `"${c.code}" cloned as inactive draft.` });
            fetchCoupons();
        } catch (err) {
            toaster.error({ title: 'Duplicate Failed', description: err?.response?.data?.message || 'Unable to duplicate coupon.' });
        } finally {
            setBusyId(null);
        }
    };

    const handleToggle = async (c) => {
        setBusyId(c.id);
        try {
            await adminApi.toggleCouponStatus(c.id);
            toaster.success({ title: 'Status Updated', description: `Coupon "${c.code}" state toggled.` });
            fetchCoupons();
        } catch (err) {
            toaster.error({ title: 'Update Failed', description: err?.response?.data?.message || 'Unable to change status.' });
        } finally {
            setBusyId(null);
        }
    };

    const handleConfirmDelete = async () => {
        if (!deletingCoupon) return;
        setBusyId(deletingCoupon.id);
        try {
            const res = await adminApi.deleteCoupon(deletingCoupon.id);
            toaster.success({ title: res.archived ? 'Coupon Archived' : 'Coupon Deleted', description: res.message });
            setDeletingCoupon(null);
            fetchCoupons();
        } catch (err) {
            toaster.error({ title: 'Action Failed', description: err?.response?.data?.message || 'Unable to delete coupon.' });
        } finally {
            setBusyId(null);
        }
    };

    const handleExport = () => {
        const headers = ['Code', 'Name', 'Type', 'Discount Value', 'Usages', 'Max Usage', 'Status', 'Total Discount Granted'];
        const rows = coupons.map((c) => [
            c.code,
            c.name || c.code,
            c.discount_type,
            c.discount_value,
            c.current_usage ?? 0,
            c.total_usage_limit ?? 'Unlimited',
            c.status,
            c.total_discount_sum ?? '0.00',
        ]);
        exportRowsToCsv(`migratepay-coupons-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
        toaster.success({ title: 'Exported', description: `${rows.length} coupon record(s) exported.` });
    };

    const totalPages = Math.max(1, Math.ceil(coupons.length / pageSize));
    const paged = useMemo(() => coupons.slice((page - 1) * pageSize, page * pageSize), [coupons, page]);

    return (
        <Box maxW="1440px" mx="auto" spaceY={5}>
            {/* Top Gradient Hero Banner */}
            <Box
                position="relative"
                overflow="hidden"
                borderRadius="2xl"
                bg="linear-gradient(125deg, #4338CA 0%, #6366F1 52%, #2563EB 100%)"
                px={{ base: 5, md: 7 }}
                py={{ base: 5, md: 6 }}
                color="white"
                boxShadow="0 10px 28px rgba(79, 70, 229, 0.24)"
            >
                <Flex direction={{ base: 'column', md: 'row' }} align={{ base: 'flex-start', md: 'center' }} justify="space-between" gap={4}>
                    <Flex align="center" gap={{ base: 4, md: 5 }}>
                        <Box display={{ base: 'none', sm: 'block' }}><CouponHeroGiftSvg /></Box>
                        <Box>
                            <Text fontSize={{ base: 'xl', md: '2xl' }} fontWeight="900">Promotional Coupons</Text>
                            <Text fontSize={{ base: 'xs', md: 'sm' }} color="whiteAlpha.900" mt={1}>
                                Create, target, and audit platform-fee discount codes across escrow deals.
                            </Text>
                        </Box>
                    </Flex>
                    <HStack gap={2.5} flexWrap="wrap">
                        <Button
                            variant="outline"
                            borderColor="whiteAlpha.500"
                            color="white"
                            fontWeight="700"
                            size="sm"
                            h="42px"
                            borderRadius="xl"
                            _hover={{ bg: 'whiteAlpha.200' }}
                            onClick={() => onOpenAnalytics?.()}
                        >
                            <HStack gap={1.5}><AnalyticsIcon size={15} /><Text>Analytics</Text></HStack>
                        </Button>
                        <Button
                            bg="white"
                            color="#4338CA"
                            fontWeight="800"
                            fontSize="sm"
                            px={5}
                            h="42px"
                            borderRadius="xl"
                            _hover={{ bg: '#F8FAFC' }}
                            onClick={() => onOpenEditor?.(null)}
                        >
                            <HStack gap={1.5}><PlusIcon size={16} /><Text>Create New Coupon</Text></HStack>
                        </Button>
                    </HStack>
                </Flex>
            </Box>

            {/* 5 Authoritative KPI Overview Cards */}
            <SimpleGrid columns={{ base: 2, md: 3, xl: 5 }} gap={3.5}>
                <AdminKpiCard
                    label="Total Coupons"
                    value={summary.total_coupons}
                    subLabel={`${summary.draft_coupons} drafts • ${summary.total_deals_using_coupons} deals`}
                    icon={<TagIcon size={18} />}
                    iconBg="#155EEF"
                    gradient="linear-gradient(145deg, #EFF6FF 0%, #FFFFFF 84%)"
                    borderColor="#DBEAFE"
                    waveColor="#3B82F6"
                    onClick={() => setStatusTab('all')}
                />
                <AdminKpiCard
                    label="Active Coupons"
                    value={summary.active_coupons}
                    icon={<CheckCircleIcon size={18} />}
                    iconBg="#12B76A"
                    gradient="linear-gradient(145deg, #ECFDF3 0%, #FFFFFF 84%)"
                    borderColor="#D1FADF"
                    waveColor="#10B981"
                    onClick={() => setStatusTab('active')}
                />
                <AdminKpiCard
                    label="Scheduled Coupons"
                    value={summary.scheduled_coupons}
                    icon={<ClockIcon size={18} />}
                    iconBg="#F79009"
                    gradient="linear-gradient(145deg, #FFFAEB 0%, #FFFFFF 84%)"
                    borderColor="#FEDF89"
                    waveColor="#F59E0B"
                    onClick={() => setStatusTab('scheduled')}
                />
                <AdminKpiCard
                    label="Expired / Depleted"
                    value={summary.expired_coupons}
                    icon={<AlertCircleIcon size={18} />}
                    iconBg="#7C3AED"
                    gradient="linear-gradient(145deg, #F5F3FF 0%, #FFFFFF 84%)"
                    borderColor="#E9D5FF"
                    waveColor="#8B5CF6"
                    onClick={() => setStatusTab('expired')}
                />
                <AdminKpiCard
                    label="Total Discounts Granted"
                    value={formatMoney(summary.total_discount_given)}
                    subLabel={`${summary.total_uses} redemptions`}
                    icon={<AnalyticsIcon size={18} />}
                    iconBg="#059669"
                    gradient="linear-gradient(145deg, #ECFDF5 0%, #FFFFFF 84%)"
                    borderColor="#A7F3D0"
                    waveColor="#10B981"
                    onClick={() => onOpenAnalytics?.()}
                />
            </SimpleGrid>

            {/* Filter & Table Card */}
            <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={{ base: 4, md: 5 }} boxShadow="0 2px 12px rgba(15,23,42,0.03)">
                <Flex justify="space-between" align="center" gap={3} flexWrap="wrap" mb={4}>
                    <HStack gap={1.5} bg="#F8FAFC" p={1} borderRadius="xl" borderWidth="1px" borderColor="#E5EAF2" flexWrap="wrap">
                        {[
                            { id: 'all', label: `All (${summary.total_coupons})` },
                            { id: 'active', label: `Active (${summary.active_coupons})` },
                            { id: 'scheduled', label: `Scheduled (${summary.scheduled_coupons})` },
                            { id: 'expired', label: `Expired (${summary.expired_coupons})` },
                            { id: 'draft', label: `Draft (${summary.draft_coupons})` },
                        ].map((tab) => (
                            <Button
                                key={tab.id}
                                size="xs"
                                h="32px"
                                px={3}
                                borderRadius="lg"
                                bg={statusTab === tab.id ? '#155EEF' : 'transparent'}
                                color={statusTab === tab.id ? 'white' : '#475467'}
                                fontWeight="700"
                                onClick={() => setStatusTab(tab.id)}
                            >
                                {tab.label}
                            </Button>
                        ))}
                    </HStack>

                    <HStack gap={2} flexWrap="wrap">
                        <Box position="relative" w={{ base: '100%', sm: '200px' }}>
                            <Box position="absolute" left={3} top="50%" transform="translateY(-50%)" color="#667085"><SearchIcon size={14} /></Box>
                            <Input pl={8} h="36px" size="sm" borderRadius="xl" placeholder="Search coupons..." value={search} onChange={(e) => setSearch(e.target.value)} />
                        </Box>
                        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} style={{ height: '36px', padding: '0 10px', borderRadius: '10px', border: '1px solid #D0D5DD', fontSize: '12px', fontWeight: 600 }}>
                            <option value="all">All Types</option>
                            <option value="percentage">Percentage</option>
                            <option value="fixed">Fixed Amount</option>
                            <option value="fee_waiver">Fee Waiver</option>
                        </select>
                        <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} style={{ height: '36px', padding: '0 10px', borderRadius: '10px', border: '1px solid #D0D5DD', fontSize: '12px', fontWeight: 600 }}>
                            <option value="newest">Newest First</option>
                            <option value="usage">Most Used</option>
                            <option value="highest">Highest Value</option>
                            <option value="oldest">Oldest First</option>
                        </select>
                        <Button size="sm" h="36px" variant="outline" borderRadius="xl" onClick={handleExport} title="Export CSV">
                            <HStack gap={1}><DownloadIcon size={14} /><Text>Export</Text></HStack>
                        </Button>
                        <Button size="sm" h="36px" variant="outline" borderRadius="xl" onClick={fetchCoupons} title="Refresh">
                            <RefreshIcon size={14} />
                        </Button>
                    </HStack>
                </Flex>

                {loading ? (
                    <Flex py={14} justify="center" align="center" gap={3}>
                        <Spinner color="#155EEF" />
                        <Text fontSize="sm" color="#475467" fontWeight="600">Loading fee coupons...</Text>
                    </Flex>
                ) : paged.length === 0 ? (
                    <Flex direction="column" align="center" py={14} bg="#F8FAFC" borderRadius="2xl" borderWidth="1px" borderStyle="dashed" borderColor="#CBD5E1" textAlign="center">
                        <TagIcon size={28} color="#94A3B8" />
                        <Text fontSize="md" fontWeight="800" color="#101828" mt={2}>No Coupons Found</Text>
                        <Text fontSize="xs" color="#667085" mt={1}>Create a percentage, fixed, or full fee-waiver coupon for MigratePay escrow fees.</Text>
                        <Button mt={4} bg="#155EEF" color="white" borderRadius="xl" onClick={() => onOpenEditor?.(null)}>+ Create New Coupon</Button>
                    </Flex>
                ) : (
                    <Box overflowX="auto" borderWidth="1px" borderColor="#E5EAF2" borderRadius="xl">
                        <Table.Root size="sm">
                            <Table.Header bg="#F8FAFC">
                                <Table.Row>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">COUPON</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">NAME & CODE</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">TYPE</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">USAGE</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">VALIDITY</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">STATUS</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">DISCOUNTS</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467" textAlign="right">ACTIONS</Table.ColumnHeader>
                                </Table.Row>
                            </Table.Header>
                            <Table.Body>
                                {paged.map((c) => {
                                    const validity = c.start_date || c.expiry_date
                                        ? `${c.start_date ? formatShortDate(c.start_date) : 'Now'} – ${c.expiry_date ? formatShortDate(c.expiry_date) : 'Open'}`
                                        : 'No Expiry';
                                    return (
                                        <Table.Row key={c.id} _hover={{ bg: '#F8FAFC' }}>
                                            <Table.Cell py={3}><CouponThumb coupon={c} /></Table.Cell>
                                            <Table.Cell py={3}>
                                                <Text fontSize="xs" fontWeight="900" fontFamily="mono" color="#155EEF">{c.code}</Text>
                                                <Text fontSize="xs" fontWeight="700" color="#101828">{c.name || c.description || 'Platform Fee Offer'}</Text>
                                            </Table.Cell>
                                            <Table.Cell py={3}>
                                                <Badge bg={c.discount_type === 'fee_waiver' ? '#F5F3FF' : c.discount_type === 'fixed' ? '#EFF8FF' : '#ECFDF3'} color={c.discount_type === 'fee_waiver' ? '#6D28D9' : c.discount_type === 'fixed' ? '#175CD3' : '#027A48'} borderRadius="full" px={2.5} py={0.5} fontSize="11px" fontWeight="700">
                                                    {c.discount_type === 'fee_waiver' ? 'Fee Waiver' : c.discount_type === 'fixed' ? 'Fixed Amount' : 'Percentage'}
                                                </Badge>
                                            </Table.Cell>
                                            <Table.Cell py={3} fontSize="xs" fontWeight="700" color="#344054">
                                                {c.current_usage ?? 0} / {c.total_usage_limit ?? '∞'}
                                            </Table.Cell>
                                            <Table.Cell py={3} fontSize="11px" color="#475467" whiteSpace="nowrap">{validity}</Table.Cell>
                                            <Table.Cell py={3}><CouponStatusBadge status={c.status} /></Table.Cell>
                                            <Table.Cell py={3} fontSize="xs" fontWeight="800" color="#027A48">
                                                {formatMoney(c.total_discount_sum || 0)}
                                            </Table.Cell>
                                            <Table.Cell py={3} textAlign="right">
                                                <HStack justify="flex-end" gap={1.5}>
                                                    <Button size="xs" variant="outline" borderRadius="lg" title="View Coupon Analytics" aria-label="View Analytics" onClick={() => onViewCouponAnalytics?.(c.id)}>
                                                        <EyeIcon size={14} />
                                                    </Button>
                                                    <Button size="xs" variant="outline" borderRadius="lg" title="Edit Coupon" aria-label="Edit Coupon" onClick={() => onOpenEditor?.(c.id)}>
                                                        <EditIcon size={14} />
                                                    </Button>
                                                    <Button size="xs" variant="outline" borderRadius="lg" title="Duplicate Coupon" aria-label="Duplicate Coupon" disabled={busyId === c.id} onClick={() => handleDuplicate(c)}>
                                                        <CopyIcon size={14} />
                                                    </Button>
                                                    <Button size="xs" variant="outline" borderRadius="lg" title={c.is_active ? 'Pause Coupon' : 'Activate Coupon'} aria-label="Toggle Status" disabled={busyId === c.id} onClick={() => handleToggle(c)}>
                                                        {c.is_active ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
                                                    </Button>
                                                    <Button size="xs" bg="#FEF3F2" color="#D92D20" borderRadius="lg" title="Archive / Delete Coupon" aria-label="Delete Coupon" onClick={() => setDeletingCoupon(c)}>
                                                        <TrashIcon size={14} />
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

                <Flex justify="space-between" align="center" mt={4} pt={3} borderTopWidth="1px" borderColor="#F1F5F9">
                    <Text fontSize="xs" color="#667085" fontWeight="600">
                        Showing {coupons.length === 0 ? 0 : (page - 1) * pageSize + 1} to {Math.min(page * pageSize, coupons.length)} of {coupons.length} coupons
                    </Text>
                    <HStack gap={1.5}>
                        <Button size="xs" variant="outline" borderRadius="lg" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>‹</Button>
                        {Array.from({ length: Math.min(5, totalPages) }).map((_, i) => (
                            <Button key={i + 1} size="xs" borderRadius="lg" bg={page === i + 1 ? '#155EEF' : 'white'} color={page === i + 1 ? 'white' : '#344054'} borderWidth="1px" borderColor={page === i + 1 ? '#155EEF' : '#D0D5DD'} onClick={() => setPage(i + 1)}>
                                {i + 1}
                            </Button>
                        ))}
                        <Button size="xs" variant="outline" borderRadius="lg" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>›</Button>
                    </HStack>
                </Flex>
            </Box>

            {deletingCoupon && (
                <Portal>
                    <Flex position="fixed" inset={0} zIndex={1600} bg="rgba(15,23,42,0.55)" align="center" justify="center" p={4} onClick={() => setDeletingCoupon(null)}>
                        <Box bg="white" borderRadius="2xl" maxW="440px" w="full" p={6} onClick={(e) => e.stopPropagation()}>
                            <Text fontSize="md" fontWeight="800" color="#101828">
                                {(deletingCoupon.current_usage || 0) > 0 ? 'Archive Redeemed Coupon?' : 'Delete Coupon?'}
                            </Text>
                            <Text fontSize="xs" color="#475467" mt={2}>
                                {(deletingCoupon.current_usage || 0) > 0
                                    ? `"${deletingCoupon.code}" has ${deletingCoupon.current_usage} redemption(s). Archiving disables new redemptions while preserving all historical deal and financial transaction records.`
                                    : `Permanently delete unused coupon "${deletingCoupon.code}"?`}
                            </Text>
                            <HStack justify="flex-end" gap={2} mt={5}>
                                <Button size="sm" variant="outline" borderRadius="xl" onClick={() => setDeletingCoupon(null)}>Cancel</Button>
                                <Button size="sm" bg="#D92D20" color="white" borderRadius="xl" onClick={handleConfirmDelete} disabled={busyId === deletingCoupon.id}>
                                    {(deletingCoupon.current_usage || 0) > 0 ? 'Archive Safely' : 'Delete Coupon'}
                                </Button>
                            </HStack>
                        </Box>
                    </Flex>
                </Portal>
            )}
        </Box>
    );
};

export default CouponsModule;
