import React, { useState, useEffect, useCallback } from 'react';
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
    Portal,
} from '@chakra-ui/react';
import adminApi from '../../../services/adminApi';
import { toaster } from '../../../components/feedback/toaster';
import { MigratePayDateRangePicker } from '../../../components/common/MigratePayCalendar';
import { AdminKpiCard, formatDateTime, exportRowsToCsv } from '../../../components/admin/AdminUiPrimitives';
import {
    AnalyticsIcon,
    UsersIcon,
    CheckCircleIcon,
    EyeIcon,
    MousePointerIcon,
    TrendingUpIcon,
    DownloadIcon,
    ArrowLeftIcon,
    CloseIcon,
    RefreshIcon,
    SearchIcon,
} from '../../../components/common/Icons';

const AnalyticsHeaderIllustration = () => (
    <svg width="96" height="66" viewBox="0 0 96 66" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="10" y="10" width="76" height="48" rx="14" fill="white" fillOpacity="0.16" stroke="white" strokeOpacity="0.28" />
        <rect x="24" y="34" width="8" height="16" rx="3" fill="#FDE047" />
        <rect x="38" y="26" width="8" height="24" rx="3" fill="white" />
        <rect x="52" y="20" width="8" height="30" rx="3" fill="#93C5FD" />
        <rect x="66" y="16" width="8" height="34" rx="3" fill="#A7F3D0" />
    </svg>
);

export const BroadcastAnalyticsPage = ({ initialCampaignId = null, onBackToDashboard }) => {
    const [range, setRange] = useState('30d');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [loading, setLoading] = useState(true);
    const [hoverIdx, setHoverIdx] = useState(null);

    const [analytics, setAnalytics] = useState({
        overview: {
            total_recipients: 0,
            delivered: 0,
            read: 0,
            clicks: 0,
            failed: 0,
            pending: 0,
            delivery_rate: 0,
            read_rate: 0,
            click_rate: 0,
        },
        chart: [],
        top_broadcasts: [],
        recent_activity: [],
    });

    // Individual Broadcast Report Modal state
    const [selectedCampaignId, setSelectedCampaignId] = useState(initialCampaignId);
    const [campaignReport, setCampaignReport] = useState(null);
    const [loadingReport, setLoadingReport] = useState(false);
    const [recipientFilter, setRecipientFilter] = useState('all');
    const [recipientSearch, setRecipientSearch] = useState('');
    const [retrying, setRetrying] = useState(false);

    const fetchAnalytics = useCallback(async () => {
        setLoading(true);
        try {
            const res = await adminApi.getBroadcastAnalytics({
                range,
                start_date: range === 'custom' && startDate ? startDate : undefined,
                end_date: range === 'custom' && endDate ? endDate : undefined,
            });
            setAnalytics({
                overview: res.overview || analytics.overview,
                chart: res.chart || [],
                top_broadcasts: res.top_broadcasts || [],
                recent_activity: res.recent_activity || [],
            });
        } catch (err) {
            toaster.error({
                title: 'Analytics Failed',
                description: err?.response?.data?.message || 'Unable to load broadcast analytics.',
            });
        } finally {
            setLoading(false);
        }
    }, [range, startDate, endDate]);

    useEffect(() => {
        fetchAnalytics();
    }, [fetchAnalytics]);

    const loadCampaignReport = useCallback(async (id) => {
        if (!id) {
            setCampaignReport(null);
            return;
        }
        setLoadingReport(true);
        try {
            const res = await adminApi.getBroadcast(id);
            setCampaignReport({
                broadcast: res.broadcast,
                recipients: res.recipients || [],
            });
        } catch (err) {
            toaster.error({ title: 'Report Error', description: err?.response?.data?.message || 'Unable to load broadcast report.' });
        } finally {
            setLoadingReport(false);
        }
    }, []);

    useEffect(() => {
        if (selectedCampaignId) {
            loadCampaignReport(selectedCampaignId);
        } else {
            setCampaignReport(null);
        }
    }, [selectedCampaignId, loadCampaignReport]);

    const handleRetryCampaign = async (id) => {
        setRetrying(true);
        try {
            await adminApi.retryBroadcast(id);
            toaster.success({ title: 'Retries Complete', description: 'Failed recipient deliveries retried.' });
            await loadCampaignReport(id);
            await fetchAnalytics();
        } catch (err) {
            toaster.error({ title: 'Retry Error', description: err?.response?.data?.message || 'No failed deliveries to retry.' });
        } finally {
            setRetrying(false);
        }
    };

    const handleExportOverview = () => {
        const headers = ['Campaign ID', 'Title', 'Category', 'Status', 'Recipients', 'Delivered', 'Read', 'Clicks', 'Delivery Rate %', 'Sent At'];
        const rows = (analytics.top_broadcasts || []).map((b) => [
            b.id,
            b.title,
            b.category,
            b.status,
            b.estimated_recipients,
            b.delivered_count,
            b.read_count,
            b.click_count,
            b.delivery_rate,
            formatDateTime(b.sent_at),
        ]);
        exportRowsToCsv(`migratepay-broadcast-analytics-${range}.csv`, headers, rows);
        toaster.success({ title: 'Report Exported', description: `${rows.length} broadcast performance row(s) exported.` });
    };

    const ov = analytics.overview;
    const chart = analytics.chart || [];
    const maxY = Math.max(5, ...chart.map((c) => Math.max(c.delivered || 0, c.read || 0)));

    // Build SVG polyline points (viewBox 560 x 195)
    const chartW = 540;
    const chartH = 155;
    const padX = 32;
    const padY = 18;
    const innerW = chartW - padX * 2;
    const innerH = chartH - padY;

    const getX = (idx) => (chart.length <= 1 ? padX + innerW / 2 : padX + (idx / (chart.length - 1)) * innerW);
    const getY = (val) => padY + innerH - ((val || 0) / maxY) * innerH;

    const deliveredPts = chart.map((pt, i) => `${getX(i)},${getY(pt.delivered)}`).join(' ');
    const readPts = chart.map((pt, i) => `${getX(i)},${getY(pt.read)}`).join(' ');
    const deliveredArea = chart.length > 0
        ? `${getX(0)},${chartH} ${deliveredPts} ${getX(chart.length - 1)},${chartH}`
        : '';

    const filteredRecipients = (campaignReport?.recipients || []).filter((r) => {
        if (recipientFilter === 'delivered' && r.status !== 'delivered') return false;
        if (recipientFilter === 'failed' && r.status !== 'failed') return false;
        if (recipientFilter === 'read' && !r.read_at) return false;
        if (recipientFilter === 'unread' && r.read_at) return false;
        if (recipientSearch.trim()) {
            const q = recipientSearch.toLowerCase();
            const name = (r.user?.name || '').toLowerCase();
            const email = (r.user?.email || '').toLowerCase();
            const uid = String(r.user?.user_id_string || r.user_id || '').toLowerCase();
            return name.includes(q) || email.includes(q) || uid.includes(q);
        }
        return true;
    });

    return (
        <VStack align="stretch" gap={5}>
            {/* Top Analytics Hero */}
            <Flex
                direction={{ base: 'column', md: 'row' }}
                align={{ base: 'flex-start', md: 'center' }}
                justify="space-between"
                gap={4}
                px={{ base: 5, md: 7 }}
                py={{ base: 5, md: 5 }}
                borderRadius="2xl"
                background="linear-gradient(115deg, #4338CA 0%, #6366F1 50%, #7C3AED 100%)"
                color="white"
                boxShadow="0 12px 30px rgba(79, 70, 229, 0.22)"
            >
                <HStack gap={4}>
                    <Box display={{ base: 'none', sm: 'block' }}><AnalyticsHeaderIllustration /></Box>
                    <Box>
                        <HStack gap={2} mb={1}>
                            <Button
                                size="xs"
                                variant="ghost"
                                color="whiteAlpha.900"
                                px={1.5}
                                _hover={{ bg: 'whiteAlpha.200' }}
                                onClick={onBackToDashboard}
                            >
                                <HStack gap={1}>
                                    <ArrowLeftIcon size={12} color="white" />
                                    <span>Broadcast Alerts</span>
                                </HStack>
                            </Button>
                            <Text fontSize="12px" color="whiteAlpha.700">/</Text>
                            <Text fontSize="12px" fontWeight="700" color="white">Broadcast Analytics</Text>
                        </HStack>
                        <Text fontSize={{ base: '20px', md: '24px' }} fontWeight="900">Broadcast Analytics</Text>
                        <Text fontSize="13px" color="whiteAlpha.900">
                            Track delivery, read rates, and click engagement across your campaigns
                        </Text>
                    </Box>
                </HStack>

                <HStack gap={2.5} flexWrap="wrap">
                    <MigratePayDateRangePicker
                        size="sm"
                        h="36px"
                        borderRadius="xl"
                        bg="white"
                        color="#0F172A"
                        align="right"
                        preset={range}
                        dateFrom={startDate}
                        dateTo={endDate}
                        presets={[
                            { id: 'today', label: 'Today' },
                            { id: 'yesterday', label: 'Yesterday' },
                            { id: '7d', label: 'Last 7 Days' },
                            { id: '30d', label: 'Last 30 Days' },
                            { id: '90d', label: 'Last 90 Days' },
                            { id: 'this_month', label: 'This Month' },
                            { id: 'last_month', label: 'Last Month' },
                            { id: 'this_quarter', label: 'This Quarter' },
                            { id: 'this_year', label: 'This Year' },
                            { id: 'custom', label: 'Custom Range' },
                        ]}
                        onApply={({ preset, dateFrom, dateTo }) => {
                            if (preset === '7d' || preset === '30d' || preset === '90d') {
                                setRange(preset);
                                setStartDate('');
                                setEndDate('');
                            } else {
                                setRange('custom');
                                setStartDate(dateFrom);
                                setEndDate(dateTo);
                            }
                        }}
                        onClear={() => {
                            setRange('30d');
                            setStartDate('');
                            setEndDate('');
                        }}
                    />

                    <Button
                        size="sm"
                        h="36px"
                        px={4}
                        borderRadius="xl"
                        bg="white"
                        color="#4338CA"
                        fontWeight="800"
                        onClick={handleExportOverview}
                    >
                        <HStack gap={1.5}>
                            <DownloadIcon size={14} color="#4338CA" />
                            <span>Export Report</span>
                        </HStack>
                    </Button>
                </HStack>
            </Flex>

            {/* 5 Real KPI Summary Cards */}
            <SimpleGrid columns={{ base: 2, md: 3, xl: 5 }} gap={3.5}>
                <AdminKpiCard
                    label="Total Recipients"
                    value={Number(ov.total_recipients || 0).toLocaleString()}
                    subLabel={`${ov.pending} pending`}
                    icon={<UsersIcon size={18} color="white" />}
                    iconBg="#2563EB"
                    gradient="linear-gradient(145deg, #EFF6FF 0%, #FFFFFF 82%)"
                    borderColor="#DBEAFE"
                    waveColor="#2563EB"
                />
                <AdminKpiCard
                    label="Delivered"
                    value={Number(ov.delivered || 0).toLocaleString()}
                    subLabel={`${ov.delivery_rate}% delivery rate`}
                    icon={<CheckCircleIcon size={18} color="white" />}
                    iconBg="#10B981"
                    gradient="linear-gradient(145deg, #ECFDF3 0%, #FFFFFF 82%)"
                    borderColor="#D1FAE5"
                    waveColor="#10B981"
                />
                <AdminKpiCard
                    label="Read"
                    value={Number(ov.read || 0).toLocaleString()}
                    subLabel={`${ov.read_rate}% read rate`}
                    icon={<EyeIcon size={18} color="white" />}
                    iconBg="#7C3AED"
                    gradient="linear-gradient(145deg, #F5F3FF 0%, #FFFFFF 82%)"
                    borderColor="#EDE9FE"
                    waveColor="#7C3AED"
                />
                <AdminKpiCard
                    label="Clicks"
                    value={Number(ov.clicks || 0).toLocaleString()}
                    subLabel={`${ov.failed} failed deliveries`}
                    icon={<MousePointerIcon size={18} color="white" />}
                    iconBg="#F59E0B"
                    gradient="linear-gradient(145deg, #FFFBEB 0%, #FFFFFF 82%)"
                    borderColor="#FDE68A"
                    waveColor="#F59E0B"
                />
                <AdminKpiCard
                    label="Click Rate"
                    value={`${ov.click_rate}%`}
                    subLabel="Based on delivered"
                    icon={<TrendingUpIcon size={18} color="white" />}
                    iconBg="#0D9488"
                    gradient="linear-gradient(145deg, #F0FDFA 0%, #FFFFFF 82%)"
                    borderColor="#CCFBF1"
                    waveColor="#0D9488"
                />
            </SimpleGrid>

            {/* Chart + Top Broadcasts + Recent Activity */}
            <Grid templateColumns={{ base: '1fr', xl: '7fr 5fr' }} gap={5}>
                {/* Performance Overview Chart */}
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" p={5} boxShadow="0 2px 12px rgba(15,23,42,0.04)">
                    <Flex justify="space-between" align="center" mb={4} flexWrap="wrap" gap={2}>
                        <Box>
                            <Text fontSize="15px" fontWeight="800" color="#0F172A">Performance Overview</Text>
                            <Text fontSize="12px" color="#64748B">Delivered notifications vs. confirmed user reads over time</Text>
                        </Box>
                        <HStack gap={4} fontSize="12px" fontWeight="700">
                            <HStack gap={1.5}><Box w="9px" h="9px" borderRadius="full" bg="#2563EB" /><Text color="#334155">Delivered</Text></HStack>
                            <HStack gap={1.5}><Box w="9px" h="9px" borderRadius="full" bg="#7C3AED" /><Text color="#334155">Read</Text></HStack>
                        </HStack>
                    </Flex>

                    {loading ? (
                        <Flex h="220px" justify="center" align="center"><Spinner size="sm" color="#4F46E5" /></Flex>
                    ) : chart.length === 0 ? (
                        <Flex h="220px" direction="column" justify="center" align="center" bg="#F8FAFC" borderRadius="xl" textAlign="center" p={6}>
                            <AnalyticsIcon size={28} color="#94A3B8" />
                            <Text fontSize="13.5px" fontWeight="700" color="#475467" mt={2}>No sent broadcasts in selected period</Text>
                            <Text fontSize="12px" color="#94A3B8">Delivery and read curves appear once campaigns are dispatched.</Text>
                        </Flex>
                    ) : (
                        <Box position="relative">
                            <svg viewBox={`0 0 ${chartW} ${chartH + 26}`} style={{ width: '100%', height: 'auto', overflow: 'visible' }}>
                                <defs>
                                    <linearGradient id="broadcastDeliveredGrad" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="0%" stopColor="#2563EB" stopOpacity="0.22" />
                                        <stop offset="100%" stopColor="#2563EB" stopOpacity="0.01" />
                                    </linearGradient>
                                </defs>
                                {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                                    const y = padY + t * innerH;
                                    const tickVal = Math.round(maxY * (1 - t));
                                    return (
                                        <g key={t}>
                                            <line x1={padX} y1={y} x2={chartW - padX} y2={y} stroke="#F1F5F9" strokeWidth="1" />
                                            <text x={padX - 6} y={y + 3} textAnchor="end" fontSize="9.5" fill="#94A3B8">{tickVal}</text>
                                        </g>
                                    );
                                })}

                                {deliveredArea && <polygon points={deliveredArea} fill="url(#broadcastDeliveredGrad)" />}
                                {chart.length > 1 && (
                                    <>
                                        <polyline fill="none" stroke="#2563EB" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" points={deliveredPts} />
                                        <polyline fill="none" stroke="#7C3AED" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" points={readPts} />
                                    </>
                                )}

                                {chart.map((pt, i) => (
                                    <g key={pt.date || i} onMouseEnter={() => setHoverIdx(i)} onMouseLeave={() => setHoverIdx(null)} style={{ cursor: 'pointer' }}>
                                        <circle cx={getX(i)} cy={getY(pt.delivered)} r={hoverIdx === i ? 5 : 3.5} fill="#2563EB" stroke="white" strokeWidth="1.5" />
                                        <circle cx={getX(i)} cy={getY(pt.read)} r={hoverIdx === i ? 5 : 3.5} fill="#7C3AED" stroke="white" strokeWidth="1.5" />
                                        {(chart.length <= 7 || i % Math.ceil(chart.length / 6) === 0 || i === chart.length - 1) && (
                                            <text x={getX(i)} y={chartH + 16} textAnchor="middle" fontSize="9.5" fill="#64748B" fontWeight="600">
                                                {pt.label}
                                            </text>
                                        )}
                                    </g>
                                ))}
                            </svg>

                            {hoverIdx !== null && chart[hoverIdx] && (
                                <Box mt={2} px={3} py={1.5} bg="#F8FAFC" borderRadius="xl" borderWidth="1px" borderColor="#E2E8F0" fontSize="11.5px">
                                    <Text fontWeight="800" color="#0F172A">
                                        {chart[hoverIdx].label}: {chart[hoverIdx].delivered} delivered · {chart[hoverIdx].read} read · {chart[hoverIdx].clicks} clicks
                                    </Text>
                                </Box>
                            )}
                        </Box>
                    )}
                </Box>

                {/* Right Column: Top Broadcasts + Recent Activity */}
                <VStack align="stretch" gap={4}>
                    <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" p={4} boxShadow="0 2px 12px rgba(15,23,42,0.04)">
                        <Flex justify="space-between" align="center" mb={3}>
                            <Text fontSize="14.5px" fontWeight="800" color="#0F172A">Top Broadcasts</Text>
                            <Text fontSize="11px" color="#64748B" fontWeight="700">Click row for recipient report</Text>
                        </Flex>

                        {(analytics.top_broadcasts || []).length === 0 ? (
                            <Text fontSize="12.5px" color="#94A3B8" py={4} textAlign="center">No completed broadcasts yet.</Text>
                        ) : (
                            <VStack align="stretch" gap={2.5}>
                                {analytics.top_broadcasts.map((b, idx) => (
                                    <Flex
                                        key={b.id}
                                        align="center"
                                        justify="space-between"
                                        gap={3}
                                        p={2.5}
                                        borderRadius="xl"
                                        borderWidth="1px"
                                        borderColor="#F1F5F9"
                                        cursor="pointer"
                                        _hover={{ bg: '#F8FAFC', borderColor: '#BFDBFE' }}
                                        onClick={() => setSelectedCampaignId(b.id)}
                                    >
                                        <HStack gap={2.5} minW={0} flex={1}>
                                            <Flex w="24px" h="24px" borderRadius="lg" bg="#EFF6FF" color="#1D4ED8" fontSize="11px" fontWeight="800" align="center" justify="center" flexShrink={0}>
                                                {idx + 1}
                                            </Flex>
                                            <Box minW={0} flex={1}>
                                                <Text fontSize="12.5px" fontWeight="800" color="#0F172A" truncate>{b.title}</Text>
                                                <Text fontSize="11px" color="#64748B">{b.delivered_count} delivered · {b.read_count} read</Text>
                                            </Box>
                                        </HStack>
                                        <HStack gap={2} w="92px" flexShrink={0}>
                                            <Box flex={1} h="6px" bg="#E2E8F0" borderRadius="full" overflow="hidden">
                                                <Box h="full" w={`${Math.min(100, b.delivery_rate || 0)}%`} bg="#10B981" borderRadius="full" />
                                            </Box>
                                            <Text fontSize="11.5px" fontWeight="800" color="#0F172A">{b.delivery_rate}%</Text>
                                        </HStack>
                                    </Flex>
                                ))}
                            </VStack>
                        )}
                    </Box>

                    <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" p={4} boxShadow="0 2px 12px rgba(15,23,42,0.04)">
                        <Text fontSize="14.5px" fontWeight="800" color="#0F172A" mb={3}>Recent Activity</Text>
                        {(analytics.recent_activity || []).length === 0 ? (
                            <Text fontSize="12.5px" color="#94A3B8" py={3} textAlign="center">No delivery activity logged yet.</Text>
                        ) : (
                            <VStack align="stretch" gap={2.5}>
                                {analytics.recent_activity.slice(0, 5).map((act) => (
                                    <Flex
                                        key={act.id}
                                        align="center"
                                        justify="space-between"
                                        gap={2.5}
                                        p={2}
                                        borderRadius="xl"
                                        cursor="pointer"
                                        _hover={{ bg: '#F8FAFC' }}
                                        onClick={() => setSelectedCampaignId(act.id)}
                                    >
                                        <HStack gap={2.5} minW={0}>
                                            <Flex w="28px" h="28px" borderRadius="full" bg="#ECFDF3" align="center" justify="center" flexShrink={0}>
                                                <CheckCircleIcon size={14} color="#10B981" />
                                            </Flex>
                                            <Box minW={0}>
                                                <Text fontSize="12px" fontWeight="700" color="#0F172A" truncate>{act.title}</Text>
                                                <Text fontSize="11px" color="#64748B">
                                                    {act.delivered} delivered · {act.read} read · {act.clicks} clicks
                                                </Text>
                                            </Box>
                                        </HStack>
                                        <Text fontSize="10.5px" color="#94A3B8" whiteSpace="nowrap">{formatDateTime(act.at)}</Text>
                                    </Flex>
                                ))}
                            </VStack>
                        )}
                    </Box>
                </VStack>
            </Grid>

            {/* Individual Broadcast Recipient Report Modal */}
            {selectedCampaignId && (
                <Portal>
                    <Flex position="fixed" inset={0} bg="blackAlpha.600" zIndex={1400} align="center" justify="center" p={4}>
                        <Box bg="white" borderRadius="2xl" maxW="920px" w="full" maxH="90vh" overflowY="auto" p={6} boxShadow="2xl">
                            <Flex justify="space-between" align="flex-start" mb={4} gap={3}>
                                <Box>
                                    <Text fontSize="17px" fontWeight="900" color="#0F172A">
                                        {campaignReport?.broadcast?.title || 'Broadcast Delivery Report'}
                                    </Text>
                                    <Text fontSize="12px" color="#64748B" mt={0.5}>
                                        Audience: {campaignReport?.broadcast?.audience_type || '—'} · Sent: {formatDateTime(campaignReport?.broadcast?.sent_at || campaignReport?.broadcast?.created_at)}
                                    </Text>
                                </Box>
                                <HStack gap={2}>
                                    {campaignReport?.broadcast?.failed_count > 0 && (
                                        <Button
                                            size="xs"
                                            bg="#EA580C"
                                            color="white"
                                            borderRadius="lg"
                                            disabled={retrying}
                                            onClick={() => handleRetryCampaign(selectedCampaignId)}
                                        >
                                            <HStack gap={1}><RefreshIcon size={12} color="white" /><span>{retrying ? 'Retrying...' : 'Retry Failed'}</span></HStack>
                                        </Button>
                                    )}
                                    <Button size="xs" variant="ghost" onClick={() => setSelectedCampaignId(null)}>
                                        <CloseIcon size={16} />
                                    </Button>
                                </HStack>
                            </Flex>

                            {loadingReport ? (
                                <Flex py={12} justify="center"><Spinner size="md" color="#2563EB" /></Flex>
                            ) : campaignReport?.broadcast && (
                                <VStack align="stretch" gap={4}>
                                    <SimpleGrid columns={{ base: 2, sm: 5 }} gap={3}>
                                        {[
                                            { label: 'Recipients', val: campaignReport.broadcast.estimated_recipients },
                                            { label: 'Delivered', val: campaignReport.broadcast.delivered_count, color: '#059669' },
                                            { label: 'Read', val: campaignReport.broadcast.read_count, color: '#7C3AED' },
                                            { label: 'Clicks', val: campaignReport.broadcast.click_count, color: '#2563EB' },
                                            { label: 'Failed', val: campaignReport.broadcast.failed_count, color: '#DC2626' },
                                        ].map((st) => (
                                            <Box key={st.label} bg="#F8FAFC" borderRadius="xl" p={3} borderWidth="1px" borderColor="#E2E8F0">
                                                <Text fontSize="11px" color="#64748B" fontWeight="700">{st.label}</Text>
                                                <Text fontSize="18px" fontWeight="900" color={st.color || '#0F172A'}>{st.val || 0}</Text>
                                            </Box>
                                        ))}
                                    </SimpleGrid>

                                    <Flex gap={2.5} flexWrap="wrap" justify="space-between" align="center">
                                        <HStack gap={1.5}>
                                            {['all', 'delivered', 'read', 'unread', 'failed'].map((f) => (
                                                <Button
                                                    key={f}
                                                    size="xs"
                                                    borderRadius="lg"
                                                    bg={recipientFilter === f ? '#155EEF' : '#F1F5F9'}
                                                    color={recipientFilter === f ? 'white' : '#475467'}
                                                    textTransform="capitalize"
                                                    onClick={() => setRecipientFilter(f)}
                                                >
                                                    {f}
                                                </Button>
                                            ))}
                                        </HStack>

                                        <Box position="relative" w="230px">
                                            <Box position="absolute" left={2.5} top="50%" transform="translateY(-50%)"><SearchIcon size={12} color="#94A3B8" /></Box>
                                            <Input
                                                size="xs"
                                                h="30px"
                                                pl={7}
                                                borderRadius="lg"
                                                placeholder="Search recipient..."
                                                value={recipientSearch}
                                                onChange={(e) => setRecipientSearch(e.target.value)}
                                            />
                                        </Box>
                                    </Flex>

                                    <Box borderWidth="1px" borderColor="#E2E8F0" borderRadius="xl" overflowX="auto" maxH="340px" overflowY="auto">
                                        <Table.Root size="sm">
                                            <Table.Header bg="#F8FAFC">
                                                <Table.Row>
                                                    <Table.ColumnHeader py={2.5} px={3} fontSize="11px">User ID</Table.ColumnHeader>
                                                    <Table.ColumnHeader py={2.5} px={3} fontSize="11px">Recipient Name</Table.ColumnHeader>
                                                    <Table.ColumnHeader py={2.5} px={3} fontSize="11px">Delivery Status</Table.ColumnHeader>
                                                    <Table.ColumnHeader py={2.5} px={3} fontSize="11px">Read Status</Table.ColumnHeader>
                                                    <Table.ColumnHeader py={2.5} px={3} fontSize="11px">Timestamp</Table.ColumnHeader>
                                                    <Table.ColumnHeader py={2.5} px={3} fontSize="11px">Failure Reason</Table.ColumnHeader>
                                                </Table.Row>
                                            </Table.Header>
                                            <Table.Body>
                                                {filteredRecipients.length === 0 ? (
                                                    <Table.Row>
                                                        <Table.Cell colSpan={6} py={6} textAlign="center" fontSize="12px" color="#94A3B8">
                                                            No matching recipient delivery records.
                                                        </Table.Cell>
                                                    </Table.Row>
                                                ) : (
                                                    filteredRecipients.map((r) => (
                                                        <Table.Row key={r.id}>
                                                            <Table.Cell py={2.5} px={3} fontSize="12px" fontWeight="700">
                                                                {r.user?.user_id_string || `#${r.user_id}`}
                                                            </Table.Cell>
                                                            <Table.Cell py={2.5} px={3}>
                                                                <Text fontSize="12px" fontWeight="700">{r.user?.name || `User #${r.user_id}`}</Text>
                                                                <Text fontSize="10.5px" color="#64748B">{r.user?.email || ''}</Text>
                                                            </Table.Cell>
                                                            <Table.Cell py={2.5} px={3}>
                                                                <Badge
                                                                    bg={r.status === 'delivered' ? '#ECFDF3' : r.status === 'failed' ? '#FEF2F2' : '#F1F5F9'}
                                                                    color={r.status === 'delivered' ? '#027A48' : r.status === 'failed' ? '#B91C1C' : '#475467'}
                                                                    borderRadius="full"
                                                                    px={2}
                                                                    fontSize="10.5px"
                                                                >
                                                                    {r.status}
                                                                </Badge>
                                                            </Table.Cell>
                                                            <Table.Cell py={2.5} px={3} fontSize="11.5px">
                                                                {r.read_at ? (
                                                                    <Badge bg="#F5F3FF" color="#6D28D9" borderRadius="full" px={2} fontSize="10.5px">Read</Badge>
                                                                ) : (
                                                                    <Text color="#94A3B8">Unread</Text>
                                                                )}
                                                            </Table.Cell>
                                                            <Table.Cell py={2.5} px={3} fontSize="11.5px" color="#475467">
                                                                {formatDateTime(r.read_at || r.delivered_at || r.updated_at)}
                                                            </Table.Cell>
                                                            <Table.Cell py={2.5} px={3} fontSize="11.5px" color="#B91C1C">
                                                                {r.failure_reason || '—'}
                                                            </Table.Cell>
                                                        </Table.Row>
                                                    ))
                                                )}
                                            </Table.Body>
                                        </Table.Root>
                                    </Box>
                                </VStack>
                            )}
                        </Box>
                    </Flex>
                </Portal>
            )}
        </VStack>
    );
};
