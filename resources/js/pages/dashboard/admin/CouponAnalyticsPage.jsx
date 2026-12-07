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
import { AdminKpiCard, formatMoney, formatDateTime, exportRowsToCsv } from '../../../components/admin/AdminUiPrimitives';
import {
    AnalyticsIcon,
    TagIcon,
    DownloadIcon,
    DealsIcon,
    TrendingUpIcon,
    CheckCircleIcon,
    CloseIcon,
} from '../../../components/common/Icons';

export const CouponAnalyticsPage = ({ initialCouponId = null, onBackToCoupons }) => {
    const [range, setRange] = useState('30d');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [selectedCouponId, setSelectedCouponId] = useState(initialCouponId);
    const [data, setData] = useState({
        overview: { total_redemptions: 0, total_discount_granted: '0.00', deals_generated: 0, conversion_rate: 0, remaining_uses: 0 },
        chart: [],
        top_coupons: [],
        recent_activity: [],
    });
    const [couponDetail, setCouponDetail] = useState(null);
    const [loading, setLoading] = useState(true);

    const fetchAnalytics = useCallback(async () => {
        setLoading(true);
        try {
            const res = await adminApi.getCouponAnalytics({
                range,
                start_date: range === 'custom' && startDate ? startDate : undefined,
                end_date: range === 'custom' && endDate ? endDate : undefined,
            });
            setData({
                overview: res.overview || data.overview,
                chart: res.chart || [],
                top_coupons: res.top_coupons || [],
                recent_activity: res.recent_activity || [],
            });
        } catch (err) {
            toaster.error({ title: 'Analytics Error', description: err?.response?.data?.message || 'Unable to load coupon analytics.' });
        } finally {
            setLoading(false);
        }
    }, [range, startDate, endDate]);

    useEffect(() => {
        fetchAnalytics();
    }, [fetchAnalytics]);

    useEffect(() => {
        if (!selectedCouponId) {
            setCouponDetail(null);
            return;
        }
        adminApi.getCoupon(selectedCouponId).then((res) => setCouponDetail(res)).catch(() => {});
    }, [selectedCouponId]);

    const handleExport = () => {
        const headers = ['Date', 'Coupon Code', 'User', 'Original Fee', 'Discount Granted', 'Final Fee', 'Deal ID'];
        const rows = (data.recent_activity || []).map((r) => [
            formatDateTime(r.created_at),
            r.coupon_code,
            r.user_ref,
            r.original_charge,
            r.discount_amount,
            r.final_charge,
            r.deal_code,
        ]);
        exportRowsToCsv(`migratepay-coupon-analytics-${range}.csv`, headers, rows);
        toaster.success({ title: 'Report Exported', description: `${rows.length} redemption row(s) exported.` });
    };

    const chart = data.chart || [];
    const maxRedemptions = Math.max(1, ...chart.map((c) => c.redemptions));
    const maxDiscount = Math.max(1, ...chart.map((c) => c.discount));

    return (
        <Box maxW="1440px" mx="auto" spaceY={5}>
            {/* Header Bar */}
            <Flex bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" px={5} py={4} justify="space-between" align="center" flexWrap="wrap" gap={3}>
                <HStack gap={3}>
                    <Flex w="44px" h="44px" borderRadius="xl" bg="linear-gradient(135deg, #6366F1, #4338CA)" color="white" align="center" justify="center">
                        <AnalyticsIcon size={20} />
                    </Flex>
                    <Box>
                        <Text fontSize="lg" fontWeight="900" color="#101828">Coupon Analytics</Text>
                        <Text fontSize="xs" color="#667085">Track authoritative redemptions, fee savings, and deal conversion.</Text>
                    </Box>
                </HStack>

                <HStack gap={2} flexWrap="wrap">
                    <MigratePayDateRangePicker
                        size="sm"
                        h="36px"
                        borderRadius="xl"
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
                    <Button size="sm" variant="outline" borderRadius="xl" onClick={handleExport}>
                        <HStack gap={1.5}><DownloadIcon size={14} /><Text>Export Report</Text></HStack>
                    </Button>
                    {onBackToCoupons && (
                        <Button size="sm" variant="ghost" onClick={onBackToCoupons}>All Coupons</Button>
                    )}
                </HStack>
            </Flex>

            {/* Overview Cards */}
            <SimpleGrid columns={{ base: 2, md: 3, xl: 5 }} gap={3.5}>
                <AdminKpiCard
                    label="Total Redemptions"
                    value={data.overview.total_redemptions}
                    icon={<TagIcon size={18} />}
                    iconBg="#155EEF"
                    gradient="linear-gradient(145deg, #EFF6FF 0%, #FFFFFF 84%)"
                    borderColor="#DBEAFE"
                    waveColor="#3B82F6"
                />
                <AdminKpiCard
                    label="Total Discount Granted"
                    value={formatMoney(data.overview.total_discount_granted)}
                    icon={<AnalyticsIcon size={18} />}
                    iconBg="#12B76A"
                    gradient="linear-gradient(145deg, #ECFDF3 0%, #FFFFFF 84%)"
                    borderColor="#D1FADF"
                    waveColor="#10B981"
                />
                <AdminKpiCard
                    label="Deals Generated"
                    value={data.overview.deals_generated}
                    icon={<DealsIcon size={18} />}
                    iconBg="#7C3AED"
                    gradient="linear-gradient(145deg, #F5F3FF 0%, #FFFFFF 84%)"
                    borderColor="#E9D5FF"
                    waveColor="#8B5CF6"
                />
                <AdminKpiCard
                    label="Conversion Rate"
                    value={`${data.overview.conversion_rate}%`}
                    icon={<TrendingUpIcon size={18} />}
                    iconBg="#F79009"
                    gradient="linear-gradient(145deg, #FFFAEB 0%, #FFFFFF 84%)"
                    borderColor="#FEDF89"
                    waveColor="#F59E0B"
                />
                <AdminKpiCard
                    label="Remaining Uses"
                    value={data.overview.remaining_uses}
                    icon={<CheckCircleIcon size={18} />}
                    iconBg="#0284C7"
                    gradient="linear-gradient(145deg, #ECFEFF 0%, #FFFFFF 84%)"
                    borderColor="#A5F3FC"
                    waveColor="#06B6D4"
                />
            </SimpleGrid>

            {/* Chart & Top Performing Coupons */}
            <Grid templateColumns={{ base: '1fr', lg: '1.6fr 1fr' }} gap={5}>
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5}>
                    <Flex justify="space-between" align="center" mb={4}>
                        <Box>
                            <Text fontSize="md" fontWeight="800" color="#101828">Performance Overview</Text>
                            <Text fontSize="xs" color="#667085">Real coupon redemptions & discount volume across deals.</Text>
                        </Box>
                        <HStack gap={4} fontSize="xs" fontWeight="700">
                            <HStack gap={1.5}><Box w="8px" h="8px" borderRadius="full" bg="#155EEF" /><Text>Redemptions</Text></HStack>
                            <HStack gap={1.5}><Box w="8px" h="8px" borderRadius="full" bg="#7C3AED" /><Text>Discount</Text></HStack>
                        </HStack>
                    </Flex>

                    {loading ? (
                        <Flex h="220px" justify="center" align="center"><Spinner color="#155EEF" /></Flex>
                    ) : chart.length === 0 ? (
                        <Flex h="220px" direction="column" align="center" justify="center" bg="#F8FAFC" borderRadius="xl" borderWidth="1px" borderStyle="dashed" borderColor="#CBD5E1">
                            <AnalyticsIcon size={26} color="#94A3B8" />
                            <Text fontSize="sm" fontWeight="700" color="#101828" mt={2}>No Coupon Redemptions in Period</Text>
                            <Text fontSize="xs" color="#667085">Redemption activity will populate automatically as deals apply coupons.</Text>
                        </Flex>
                    ) : (
                        <Box overflowX="auto">
                            <svg width="100%" viewBox="0 0 640 220" style={{ minWidth: '420px', height: '220px' }}>
                                <defs>
                                    <linearGradient id="caArea" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="0%" stopColor="#155EEF" stopOpacity="0.22" />
                                        <stop offset="100%" stopColor="#155EEF" stopOpacity="0" />
                                    </linearGradient>
                                </defs>
                                {[0.25, 0.5, 0.75, 1].map((f, i) => (
                                    <line key={i} x1="40" y1={185 - f * 150} x2="620" y2={185 - f * 150} stroke="#F1F5F9" />
                                ))}
                                {(() => {
                                    const ptsR = chart.map((c, idx) => {
                                        const x = chart.length === 1 ? 330 : 40 + (idx / (chart.length - 1)) * 580;
                                        const y = 185 - (c.redemptions / maxRedemptions) * 145;
                                        return `${x},${y}`;
                                    });
                                    const ptsD = chart.map((c, idx) => {
                                        const x = chart.length === 1 ? 330 : 40 + (idx / (chart.length - 1)) * 580;
                                        const y = 185 - (c.discount / maxDiscount) * 145;
                                        return `${x},${y}`;
                                    });
                                    return (
                                        <>
                                            <polyline fill="none" stroke="#155EEF" strokeWidth="2.8" points={ptsR.join(' ')} />
                                            <polyline fill="none" stroke="#7C3AED" strokeWidth="2.4" strokeDasharray="4 3" points={ptsD.join(' ')} />
                                            {chart.map((c, idx) => {
                                                const x = chart.length === 1 ? 330 : 40 + (idx / (chart.length - 1)) * 580;
                                                const y = 185 - (c.redemptions / maxRedemptions) * 145;
                                                return (
                                                    <g key={idx}>
                                                        <circle cx={x} cy={y} r="4" fill="#155EEF" stroke="white" strokeWidth="2" />
                                                        <text x={x} y="206" textAnchor="middle" fontSize="10" fill="#667085">{c.label}</text>
                                                    </g>
                                                );
                                            })}
                                        </>
                                    );
                                })()}
                            </svg>
                        </Box>
                    )}
                </Box>

                {/* Top Performing Coupons */}
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5}>
                    <Text fontSize="md" fontWeight="800" color="#101828" mb={3}>Top Performing Coupons</Text>
                    {(data.top_coupons || []).length === 0 ? (
                        <Box py={10} textAlign="center" bg="#F8FAFC" borderRadius="xl">
                            <Text fontSize="xs" color="#667085">No redemptions recorded yet.</Text>
                        </Box>
                    ) : (
                        <VStack align="stretch" gap={2.5}>
                            {data.top_coupons.map((tc, idx) => (
                                <Flex
                                    key={tc.coupon_id}
                                    p={3}
                                    borderRadius="xl"
                                    bg="#F8FAFC"
                                    borderWidth="1px"
                                    borderColor="#E5EAF2"
                                    justify="space-between"
                                    align="center"
                                    cursor="pointer"
                                    _hover={{ borderColor: '#155EEF', bg: '#EFF6FF' }}
                                    onClick={() => setSelectedCouponId(tc.coupon_id)}
                                >
                                    <HStack gap={2.5}>
                                        <Badge bg="#155EEF" color="white" borderRadius="full" px={2}>#{idx + 1}</Badge>
                                        <Box>
                                            <Text fontSize="xs" fontWeight="900" fontFamily="mono" color="#101828">{tc.code}</Text>
                                            <Text fontSize="11px" color="#667085">{tc.redemptions} redemptions</Text>
                                        </Box>
                                    </HStack>
                                    <Text fontSize="xs" fontWeight="800" color="#027A48">{formatMoney(tc.discount_total)}</Text>
                                </Flex>
                            ))}
                        </VStack>
                    )}
                </Box>
            </Grid>

            {/* Recent Activity Table */}
            <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5}>
                <Text fontSize="md" fontWeight="800" color="#101828" mb={3}>Recent Coupon Redemptions</Text>
                {(data.recent_activity || []).length === 0 ? (
                    <Text fontSize="xs" color="#667085" py={6} textAlign="center">No coupon usage activity logged in selected period.</Text>
                ) : (
                    <Box overflowX="auto" borderWidth="1px" borderColor="#E5EAF2" borderRadius="xl">
                        <Table.Root size="sm">
                            <Table.Header bg="#F8FAFC">
                                <Table.Row>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">DATE & TIME</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">COUPON CODE</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">USER</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">ORIGINAL FEE</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">DISCOUNT</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">FINAL FEE</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">DEAL ID</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">STATUS</Table.ColumnHeader>
                                </Table.Row>
                            </Table.Header>
                            <Table.Body>
                                {data.recent_activity.map((r) => (
                                    <Table.Row key={r.id}>
                                        <Table.Cell py={3} fontSize="xs">{formatDateTime(r.created_at)}</Table.Cell>
                                        <Table.Cell py={3}><Text fontSize="xs" fontWeight="900" fontFamily="mono" color="#155EEF">{r.coupon_code}</Text></Table.Cell>
                                        <Table.Cell py={3} fontSize="xs">{r.user_ref}</Table.Cell>
                                        <Table.Cell py={3} fontSize="xs">{formatMoney(r.original_charge)}</Table.Cell>
                                        <Table.Cell py={3} fontSize="xs" fontWeight="800" color="#027A48">-{formatMoney(r.discount_amount)}</Table.Cell>
                                        <Table.Cell py={3} fontSize="xs" fontWeight="700">{formatMoney(r.final_charge)}</Table.Cell>
                                        <Table.Cell py={3} fontSize="xs" fontFamily="mono" fontWeight="700">{r.deal_code}</Table.Cell>
                                        <Table.Cell py={3}><Badge bg="#ECFDF3" color="#027A48" borderRadius="full" px={2} fontSize="10px">Redeemed</Badge></Table.Cell>
                                    </Table.Row>
                                ))}
                            </Table.Body>
                        </Table.Root>
                    </Box>
                )}
            </Box>

            {/* Individual Coupon Analytics Modal */}
            {couponDetail && (
                <Portal>
                    <Flex position="fixed" inset={0} zIndex={1600} bg="rgba(15,23,42,0.58)" align="center" justify="center" p={4} onClick={() => setSelectedCouponId(null)}>
                        <Box bg="white" borderRadius="2xl" maxW="640px" w="full" p={6} maxH="85vh" overflowY="auto" onClick={(e) => e.stopPropagation()}>
                            <Flex justify="space-between" align="center" mb={4}>
                                <Box>
                                    <Text fontSize="md" fontWeight="900" color="#101828">Coupon Report: {couponDetail.coupon?.code}</Text>
                                    <Text fontSize="xs" color="#667085">{couponDetail.coupon?.name}</Text>
                                </Box>
                                <Button size="xs" variant="ghost" onClick={() => setSelectedCouponId(null)}><CloseIcon size={16} /></Button>
                            </Flex>
                            <SimpleGrid columns={4} gap={3} mb={4}>
                                <Box p={3} bg="#F8FAFC" borderRadius="xl"><Text fontSize="10px" color="#667085" fontWeight="700">Total Uses</Text><Text fontSize="md" fontWeight="900">{couponDetail.stats?.total_uses ?? 0}</Text></Box>
                                <Box p={3} bg="#F8FAFC" borderRadius="xl"><Text fontSize="10px" color="#667085" fontWeight="700">Remaining</Text><Text fontSize="md" fontWeight="900">{couponDetail.stats?.remaining_uses ?? '∞'}</Text></Box>
                                <Box p={3} bg="#F8FAFC" borderRadius="xl"><Text fontSize="10px" color="#667085" fontWeight="700">Unique Users</Text><Text fontSize="md" fontWeight="900">{couponDetail.stats?.unique_users ?? 0}</Text></Box>
                                <Box p={3} bg="#ECFDF3" borderRadius="xl"><Text fontSize="10px" color="#027A48" fontWeight="700">Discount Total</Text><Text fontSize="md" fontWeight="900" color="#027A48">{formatMoney(couponDetail.stats?.total_discount_given || 0)}</Text></Box>
                            </SimpleGrid>
                            <Text fontSize="xs" fontWeight="800" mb={2}>Redemption History</Text>
                            <VStack align="stretch" gap={2}>
                                {(couponDetail.usages || []).length === 0 ? (
                                    <Text fontSize="xs" color="#667085">No redemptions recorded.</Text>
                                ) : (
                                    couponDetail.usages.map((u) => (
                                        <Flex key={u.id} p={2.5} bg="#F8FAFC" borderRadius="xl" justify="space-between" fontSize="xs">
                                            <Box>
                                                <Text fontWeight="700">{u.user?.email || 'User'} • Deal {u.deal?.deal_id || `#${u.deal_id}`}</Text>
                                                <Text fontSize="10px" color="#667085">{formatDateTime(u.created_at)}</Text>
                                            </Box>
                                            <Text fontWeight="800" color="#027A48">-{formatMoney(u.discount_amount)}</Text>
                                        </Flex>
                                    ))
                                )}
                            </VStack>
                        </Box>
                    </Flex>
                </Portal>
            )}
        </Box>
    );
};

export default CouponAnalyticsPage;
