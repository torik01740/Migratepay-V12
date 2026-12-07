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
    Badge,
    Input,
    Spinner,
} from '@chakra-ui/react';
import { useAuth } from '../../../hooks/useAuth';
import adminApi from '../../../services/adminApi';
import authService from '../../../services/auth';
import { MigratePayDateRangePicker } from '../../../components/common/MigratePayCalendar';
import {
    WalletIcon,
    DealsIcon,
    CheckCircleIcon,
    AnalyticsIcon,
    DepositIcon,
    WithdrawalIcon,
    SupportIcon,
    UsersIcon,
    ActivityIcon,
    ChevronRightIcon,
    ClockIcon,
} from '../../../components/common/Icons';

const PERIOD_OPTIONS = [
    { value: 'all', label: 'All Time' },
    { value: 'today', label: 'Today' },
    { value: 'yesterday', label: 'Yesterday' },
    { value: '7d', label: 'Last 7 Days' },
    { value: '30d', label: 'Last 30 Days' },
    { value: '90d', label: 'Last 90 Days' },
    { value: 'this_month', label: 'This Month' },
    { value: 'last_month', label: 'Last Month' },
    { value: 'this_year', label: 'This Year' },
    { value: 'custom', label: 'Custom Date Range' },
];

const CHART_RANGES = [
    { value: '7d', label: '7D' },
    { value: '30d', label: '30D' },
    { value: '90d', label: '90D' },
    { value: '1y', label: '1Y' },
    { value: 'all', label: 'All' },
];

const STATS_RANGES = [
    { value: 'all', label: 'All Time' },
    { value: '7d', label: 'Last 7 Days' },
    { value: '30d', label: 'Last 30 Days' },
    { value: 'this_month', label: 'This Month' },
    { value: 'this_year', label: 'This Year' },
];

const HeroShieldChartSvg = () => (
    <svg width="74" height="74" viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
            <linearGradient id="ctShieldGrad" x1="12" y1="8" x2="68" y2="72" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#3B82F6" />
                <stop offset="100%" stopColor="#1D4ED8" />
            </linearGradient>
        </defs>
        <circle cx="40" cy="40" r="36" fill="#DBEAFE" fillOpacity="0.6" />
        <path d="M40 12L17 21.5V39C17 53.5 26.8 66.2 40 70C53.2 66.2 63 53.5 63 39V21.5L40 12Z" fill="url(#ctShieldGrad)" />
        <rect x="28" y="42" width="5.5" height="12" rx="2" fill="#FFFFFF" fillOpacity="0.92" />
        <rect x="37" y="34" width="5.5" height="20" rx="2" fill="#FFFFFF" fillOpacity="0.95" />
        <rect x="46" y="27" width="5.5" height="27" rx="2" fill="#93C5FD" />
    </svg>
);

const MiniWaveSvg = ({ color }) => (
    <svg viewBox="0 0 180 42" fill="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, width: '100%', height: '38px', pointerEvents: 'none' }}>
        <path
            d="M0 32 C 28 20, 48 36, 78 22 C 108 8, 134 28, 180 12 L 180 42 L 0 42 Z"
            fill={color}
            fillOpacity="0.16"
        />
        <path
            d="M0 32 C 28 20, 48 36, 78 22 C 108 8, 134 28, 180 12"
            stroke={color}
            strokeOpacity="0.45"
            strokeWidth="2"
            fill="none"
        />
    </svg>
);

function formatAxisCompact(val) {
    const n = Number(val || 0);
    if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
    if (n >= 1000) return `${(n / 1000).toFixed(0)}K`;
    return String(Math.round(n));
}

const FinancialOverviewChart = ({ series = [], currency = '৳' }) => {
    const [hoverIdx, setHoverIdx] = useState(null);
    const [visibleSeries, setVisibleSeries] = useState({
        revenue: true,
        active_deals: true,
        completed_deals: true,
    });

    const hasData = series.length > 0 && series.some((pt) => pt.revenue > 0 || pt.active_deals > 0 || pt.completed_deals > 0);
    const width = 680;
    const height = 220;
    const padL = 48;
    const padR = 16;
    const padT = 18;
    const padB = 28;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const maxVal = Math.max(
        100,
        ...series.map((pt) => Math.max(
            visibleSeries.revenue ? Number(pt.revenue || 0) : 0,
            visibleSeries.active_deals ? Number(pt.active_deals || 0) : 0,
            visibleSeries.completed_deals ? Number(pt.completed_deals || 0) : 0
        ))
    );

    const buildPath = (key) => {
        if (series.length === 0) return { line: '', area: '', pts: [] };
        const pts = series.map((d, i) => {
            const x = series.length === 1 ? padL + plotW / 2 : padL + (i / (series.length - 1)) * plotW;
            const y = padT + plotH - (Math.min(maxVal, Number(d[key] || 0)) / maxVal) * plotH;
            return { x, y, raw: d };
        });

        let line = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
        for (let i = 1; i < pts.length; i++) {
            const prev = pts[i - 1];
            const curr = pts[i];
            const cx = ((prev.x + curr.x) / 2).toFixed(1);
            line += ` C ${cx} ${prev.y.toFixed(1)}, ${cx} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
        }
        const baseY = (padT + plotH).toFixed(1);
        const area = `${line} L ${pts[pts.length - 1].x.toFixed(1)} ${baseY} L ${pts[0].x.toFixed(1)} ${baseY} Z`;
        return { line, area, pts };
    };

    const revPath = visibleSeries.revenue ? buildPath('revenue') : null;
    const actPath = visibleSeries.active_deals ? buildPath('active_deals') : null;
    const compPath = visibleSeries.completed_deals ? buildPath('completed_deals') : null;
    const hovered = hoverIdx !== null && series[hoverIdx] ? series[hoverIdx] : null;
    const hoverX = hovered && series.length > 1 ? padL + (hoverIdx / (series.length - 1)) * plotW : padL + plotW / 2;

    return (
        <Box>
            <HStack justify="flex-end" gap={4} mb={3} flexWrap="wrap">
                {[
                    { key: 'revenue', label: 'Revenue', color: '#7C3AED' },
                    { key: 'active_deals', label: 'Active Deals', color: '#155EEF' },
                    { key: 'completed_deals', label: 'Completed Deals', color: '#12B76A' },
                ].map((item) => (
                    <Flex
                        key={item.key}
                        as="button"
                        type="button"
                        align="center"
                        gap={1.5}
                        fontSize="xs"
                        fontWeight="700"
                        color={visibleSeries[item.key] ? '#344054' : '#98A2B3'}
                        opacity={visibleSeries[item.key] ? 1 : 0.55}
                        cursor="pointer"
                        onClick={() => setVisibleSeries((prev) => ({ ...prev, [item.key]: !prev[item.key] }))}
                    >
                        <Box w={2.5} h={2.5} borderRadius="full" bg={item.color} />
                        <Text>{item.label}</Text>
                    </Flex>
                ))}
            </HStack>

            {!hasData ? (
                <Flex
                    h="220px"
                    bg="#F8FAFC"
                    borderRadius="xl"
                    borderWidth="1px"
                    borderColor="#E5EAF2"
                    direction="column"
                    align="center"
                    justify="center"
                    textAlign="center"
                    px={6}
                >
                    <AnalyticsIcon size={28} color="#98A2B3" />
                    <Text fontSize="sm" fontWeight="700" color="#344054" mt={2}>
                        No financial series activity recorded in this window
                    </Text>
                    <Text fontSize="xs" color="#667085" mt={1}>
                        Select a wider period or create deals to visualize revenue, active volume, and completed settlements.
                    </Text>
                </Flex>
            ) : (
                <Box position="relative" w="100%">
                    <svg
                        viewBox={`0 0 ${width} ${height}`}
                        style={{ width: '100%', height: '220px', overflow: 'visible' }}
                        onMouseLeave={() => setHoverIdx(null)}
                    >
                        <defs>
                            <linearGradient id="ctAreaActive" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#155EEF" stopOpacity="0.18" />
                                <stop offset="100%" stopColor="#155EEF" stopOpacity="0.01" />
                            </linearGradient>
                            <linearGradient id="ctAreaRev" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#7C3AED" stopOpacity="0.14" />
                                <stop offset="100%" stopColor="#7C3AED" stopOpacity="0.01" />
                            </linearGradient>
                            <linearGradient id="ctAreaComp" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#12B76A" stopOpacity="0.16" />
                                <stop offset="100%" stopColor="#12B76A" stopOpacity="0.01" />
                            </linearGradient>
                        </defs>

                        {[0, 0.33, 0.66, 1].map((frac, idx) => {
                            const y = padT + plotH - frac * plotH;
                            return (
                                <g key={idx}>
                                    <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#EEF2F6" strokeDasharray="3 3" />
                                    <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#98A2B3" fontWeight="600">
                                        {formatAxisCompact(maxVal * frac)}
                                    </text>
                                </g>
                            );
                        })}

                        {actPath && (
                            <>
                                <path d={actPath.area} fill="url(#ctAreaActive)" />
                                <path d={actPath.line} stroke="#155EEF" strokeWidth="2.4" fill="none" />
                            </>
                        )}
                        {compPath && (
                            <>
                                <path d={compPath.area} fill="url(#ctAreaComp)" />
                                <path d={compPath.line} stroke="#12B76A" strokeWidth="2.4" fill="none" />
                            </>
                        )}
                        {revPath && (
                            <>
                                <path d={revPath.area} fill="url(#ctAreaRev)" />
                                <path d={revPath.line} stroke="#7C3AED" strokeWidth="2.4" fill="none" />
                            </>
                        )}

                        {/* X-Axis Labels (sample cleanly to avoid crowding) */}
                        {series.map((d, i) => {
                            const step = Math.max(1, Math.ceil(series.length / 7));
                            if (i % step !== 0 && i !== series.length - 1) return null;
                            const x = series.length === 1 ? padL + plotW / 2 : padL + (i / (series.length - 1)) * plotW;
                            return (
                                <text key={d.key || i} x={x} y={height - 6} textAnchor="middle" fontSize="10" fill="#98A2B3" fontWeight="600">
                                    {d.label}
                                </text>
                            );
                        })}

                        {/* Hover Guide & Interactive Targets */}
                        {hovered && (
                            <line x1={hoverX} y1={padT} x2={hoverX} y2={padT + plotH} stroke="#CBD5E1" strokeDasharray="4 4" />
                        )}
                        {series.map((d, i) => {
                            const x = series.length === 1 ? padL + plotW / 2 : padL + (i / (series.length - 1)) * plotW;
                            const colW = Math.max(14, plotW / Math.max(1, series.length));
                            return (
                                <rect
                                    key={d.key || i}
                                    x={x - colW / 2}
                                    y={padT}
                                    width={colW}
                                    height={plotH}
                                    fill="transparent"
                                    style={{ cursor: 'crosshair' }}
                                    onMouseEnter={() => setHoverIdx(i)}
                                />
                            );
                        })}
                    </svg>

                    {hovered && (
                        <Box
                            position="absolute"
                            top="8px"
                            right="12px"
                            bg="white"
                            borderWidth="1px"
                            borderColor="#E5EAF2"
                            borderRadius="xl"
                            px={3.5}
                            py={2.5}
                            boxShadow="0 10px 25px rgba(16, 24, 40, 0.12)"
                            pointerEvents="none"
                            zIndex={5}
                        >
                            <Text fontSize="2xs" fontWeight="800" color="#101828" mb={1}>
                                {hovered.label}
                            </Text>
                            {visibleSeries.revenue && (
                                <Text fontSize="2xs" fontWeight="700" color="#7C3AED">
                                    Revenue: {authService.formatCurrency(hovered.revenue, currency)}
                                </Text>
                            )}
                            {visibleSeries.active_deals && (
                                <Text fontSize="2xs" fontWeight="700" color="#155EEF">
                                    Active Deals: {authService.formatCurrency(hovered.active_deals, currency)}
                                </Text>
                            )}
                            {visibleSeries.completed_deals && (
                                <Text fontSize="2xs" fontWeight="700" color="#12B76A">
                                    Completed: {authService.formatCurrency(hovered.completed_deals, currency)}
                                </Text>
                            )}
                        </Box>
                    )}
                </Box>
            )}
        </Box>
    );
};

export const DashboardHome = ({ onNavigate }) => {
    const { currency } = useAuth();
    const [period, setPeriod] = useState('all');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [chartRange, setChartRange] = useState('30d');
    const [statsRange, setStatsRange] = useState('30d');
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);

    const loadControlTower = useCallback(async ({ showSpinner = false } = {}) => {
        if (showSpinner) setLoading(true);
        try {
            const params = {
                period,
                chart_range: chartRange,
                stats_range: statsRange,
            };
            if (period === 'custom' && dateFrom && dateTo) {
                params.date_from = dateFrom;
                params.date_to = dateTo;
            }
            const res = await adminApi.getControlTower(params);
            if (res?.success) {
                setData(res);
            }
        } catch (err) {
            console.error('Failed to load Admin Control Tower:', err);
        } finally {
            setLoading(false);
        }
    }, [period, dateFrom, dateTo, chartRange, statsRange]);

    useEffect(() => {
        loadControlTower({ showSpinner: !data });
        const handleSynced = () => loadControlTower({ showSpinner: false });
        window.addEventListener('migratepay:synced', handleSynced);
        const timer = setInterval(() => {
            if (document.visibilityState === 'visible') {
                loadControlTower({ showSpinner: false });
            }
        }, 20000);
        return () => {
            window.removeEventListener('migratepay:synced', handleSynced);
            clearInterval(timer);
        };
    }, [loadControlTower]); // eslint-disable-line react-hooks/exhaustive-deps

    const cards = data?.cards || {};
    const pendingQueue = data?.pending_requests || { total_count: 0, items: [] };
    const stats = data?.platform_stats || {};
    const activity = data?.recent_activity || [];
    const chartSeries = data?.chart?.series || [];

    const kpiCards = [
        {
            key: 'wallet',
            title: 'Total User Wallet Balance',
            value: authService.formatCurrency(cards.total_user_wallet_balance || 0, currency),
            sub: 'Live settled user wallets',
            bg: 'linear-gradient(135deg, #ECFDF3 0%, #D1FAE5 100%)',
            border: '#A6F4C5',
            iconBg: '#12B76A',
            waveColor: '#12B76A',
            icon: WalletIcon,
        },
        {
            key: 'active_deals',
            title: 'Active Deal Funds',
            value: authService.formatCurrency(cards.active_deal_funds || 0, currency),
            sub: `${cards.active_deals_count || 0} active contract${(cards.active_deals_count || 0) === 1 ? '' : 's'}`,
            bg: 'linear-gradient(135deg, #EFF6FF 0%, #DBEAFE 100%)',
            border: '#B2DDFF',
            iconBg: '#155EEF',
            waveColor: '#155EEF',
            icon: DealsIcon,
        },
        {
            key: 'ready_withdrawal',
            title: 'Ready for Withdrawal',
            value: authService.formatCurrency(cards.ready_for_withdrawal || 0, currency),
            sub: cards.pending_withdrawals_amount > 0
                ? `${authService.formatCurrency(cards.pending_withdrawals_amount, currency)} pending review`
                : 'Settled deal proceeds',
            bg: 'linear-gradient(135deg, #FFF7ED 0%, #FFEDD5 100%)',
            border: '#FED7AA',
            iconBg: '#F79009',
            waveColor: '#F79009',
            icon: CheckCircleIcon,
        },
        {
            key: 'revenue',
            title: 'Total Platform Revenue',
            value: authService.formatCurrency(cards.total_platform_revenue || 0, currency),
            sub: cards?.deltas?.revenue !== null && cards?.deltas?.revenue !== undefined
                ? `${cards.deltas.revenue > 0 ? '+' : ''}${cards.deltas.revenue}% vs prior period`
                : `Fee earnings (${data?.period?.label || 'All Time'})`,
            bg: 'linear-gradient(135deg, #F5F3FF 0%, #EDE9FE 100%)',
            border: '#DDD6FE',
            iconBg: '#7C3AED',
            waveColor: '#7C3AED',
            icon: AnalyticsIcon,
        },
    ];

    const quickActions = [
        { label: 'Review Deposits', nav: 'Deposits', bg: '#EFF6FF', border: '#DBEAFE', iconBg: '#155EEF', icon: DepositIcon },
        { label: 'Approve Withdrawals', nav: 'Withdrawals', bg: '#ECFDF3', border: '#D1FAE5', iconBg: '#12B76A', icon: WithdrawalIcon },
        { label: 'Resolve Disputes', nav: 'Reports', bg: '#F5F3FF', border: '#EDE9FE', iconBg: '#7C3AED', icon: SupportIcon },
        { label: 'View Reports', nav: 'Ledger', bg: '#FFF7ED', border: '#FFEDD5', iconBg: '#F79009', icon: ActivityIcon },
    ];

    if (loading && !data) {
        return (
            <Flex justify="center" align="center" minH="360px">
                <Spinner size="lg" color="#155EEF" />
            </Flex>
        );
    }

    return (
        <VStack align="stretch" gap={5} pb={8}>
            {/* Hero Header + Global Time Filter */}
            <Box
                borderRadius="2xl"
                bg="linear-gradient(125deg, #FFFFFF 0%, #EFF6FF 55%, #E0EAFF 100%)"
                borderWidth="1px"
                borderColor="#E5EAF2"
                p={{ base: 5, md: 6 }}
                boxShadow="0 6px 22px rgba(16, 24, 40, 0.04)"
            >
                <Flex
                    justify="space-between"
                    align={{ base: 'flex-start', lg: 'center' }}
                    direction={{ base: 'column', lg: 'row' }}
                    gap={4}
                >
                    <HStack gap={4} align="center">
                        <Box flexShrink={0} display={{ base: 'none', sm: 'block' }}>
                            <HeroShieldChartSvg />
                        </Box>
                        <Box>
                            <Text as="h1" fontSize={{ base: 'xl', md: '2xl' }} fontWeight="900" color="#101828" letterSpacing="-0.02em">
                                MigratePay Control Tower
                            </Text>
                            <Text fontSize="sm" color="#667085" mt={0.5}>
                                Real-time financial overview and platform operations at your fingertips.
                            </Text>
                        </Box>
                    </HStack>

                    {/* Global Date-Range Selector */}
                    <HStack gap={2} flexWrap="wrap">
                        <MigratePayDateRangePicker
                            id="control-tower-period-picker"
                            size="sm"
                            h="38px"
                            borderRadius="xl"
                            borderColor="#D0D5DD"
                            bg="white"
                            color="#101828"
                            align="right"
                            preset={period}
                            dateFrom={dateFrom}
                            dateTo={dateTo}
                            presets={[
                                { id: 'all', label: 'All Time' },
                                { id: 'today', label: 'Today' },
                                { id: 'yesterday', label: 'Yesterday' },
                                { id: '7d', label: 'Last 7 Days' },
                                { id: '30d', label: 'Last 30 Days' },
                                { id: '90d', label: 'Last 90 Days' },
                                { id: 'this_month', label: 'This Month' },
                                { id: 'last_month', label: 'Last Month' },
                                { id: 'this_quarter', label: 'This Quarter' },
                                { id: 'this_year', label: 'This Year' },
                                { id: 'custom', label: 'Custom Date Range' },
                            ]}
                            onApply={({ preset, dateFrom: f, dateTo: t }) => {
                                if (preset === 'this_quarter' || preset === 'custom') {
                                    setPeriod('custom');
                                    setDateFrom(f);
                                    setDateTo(t);
                                } else {
                                    setPeriod(preset);
                                    setDateFrom('');
                                    setDateTo('');
                                }
                            }}
                            onClear={() => {
                                setPeriod('all');
                                setDateFrom('');
                                setDateTo('');
                            }}
                        />

                        <Button
                            size="sm"
                            h="38px"
                            px={3.5}
                            borderRadius="xl"
                            bg="white"
                            borderWidth="1px"
                            borderColor="#D0D5DD"
                            color="#344054"
                            fontWeight="700"
                            _hover={{ bg: '#F8FAFC' }}
                            onClick={() => loadControlTower({ showSpinner: false })}
                        >
                            Refresh
                        </Button>
                    </HStack>
                </Flex>

                {/* Primary 4 Financial Intelligence Cards */}
                <SimpleGrid columns={{ base: 1, sm: 2, xl: 4 }} gap={4} mt={5}>
                    {kpiCards.map((card) => {
                        const IconComp = card.icon;
                        return (
                            <Box
                                key={card.key}
                                position="relative"
                                overflow="hidden"
                                borderRadius="2xl"
                                bg={card.bg}
                                borderWidth="1px"
                                borderColor={card.border}
                                p={4}
                                pb={6}
                            >
                                <MiniWaveSvg color={card.waveColor} />
                                <HStack gap={3} align="flex-start" position="relative" zIndex={2}>
                                    <Flex
                                        w={10}
                                        h={10}
                                        borderRadius="xl"
                                        bg={card.iconBg}
                                        align="center"
                                        justify="center"
                                        flexShrink={0}
                                        boxShadow="0 4px 12px rgba(16, 24, 40, 0.12)"
                                    >
                                        <IconComp size={18} color="#FFFFFF" />
                                    </Flex>
                                    <Box minW={0} flex={1}>
                                        <Text fontSize="xs" fontWeight="700" color="#344054" truncate>
                                            {card.title}
                                        </Text>
                                        <Text fontSize={{ base: 'lg', md: 'xl' }} fontWeight="900" color="#101828" mt={1} whiteSpace="nowrap">
                                            {card.value}
                                        </Text>
                                        <Text fontSize="2xs" fontWeight="700" color="#475467" mt={1} truncate>
                                            {card.sub}
                                        </Text>
                                    </Box>
                                </HStack>
                            </Box>
                        );
                    })}
                </SimpleGrid>

                {/* Card 5: Total Financial Activity Strip */}
                <Flex
                    mt={4}
                    borderRadius="2xl"
                    bg="linear-gradient(95deg, #071B3A 0%, #0D2D62 60%, #0F528A 100%)"
                    color="white"
                    px={{ base: 4, md: 6 }}
                    py={4}
                    align={{ base: 'flex-start', md: 'center' }}
                    justify="space-between"
                    direction={{ base: 'column', md: 'row' }}
                    gap={3}
                >
                    <HStack gap={3.5} flexWrap="wrap">
                        <Flex w={10} h={10} borderRadius="xl" bg="rgba(255, 255, 255, 0.12)" align="center" justify="center" flexShrink={0}>
                            <ActivityIcon size={19} color="#FDE047" />
                        </Flex>
                        <Box>
                            <Text fontSize="sm" fontWeight="800" color="white">
                                Total Financial Activity
                            </Text>
                            <Text fontSize="2xs" color="whiteAlpha.700">
                                Ledger volume moved ({data?.period?.label || 'All Time'})
                            </Text>
                        </Box>
                        <Text fontSize={{ base: 'xl', md: '2xl' }} fontWeight="900" letterSpacing="-0.02em" ml={{ base: 0, md: 4 }}>
                            {authService.formatCurrency(cards.total_financial_activity || 0, currency)}
                        </Text>
                        {cards?.deltas?.activity !== null && cards?.deltas?.activity !== undefined && (
                            <Badge bg="#12B76A" color="white" borderRadius="full" px={2.5} py={0.5} fontSize="2xs" fontWeight="800">
                                {cards.deltas.activity > 0 ? `+${cards.deltas.activity}%` : `${cards.deltas.activity}%`}
                            </Badge>
                        )}
                    </HStack>

                    <Box textAlign={{ base: 'left', md: 'right' }}>
                        <HStack gap={1.5} justify={{ base: 'flex-start', md: 'flex-end' }}>
                            <Box w={2} h={2} borderRadius="full" bg="#12B76A" />
                            <Text fontSize="xs" fontWeight="700" color="#6EE7B7">
                                Live Data
                            </Text>
                        </HStack>
                        <Text fontSize="2xs" color="whiteAlpha.700" mt={0.5}>
                            Last updated: {data?.synced_at ? new Date(data.synced_at).toLocaleString() : 'Just now'}
                        </Text>
                    </Box>
                </Flex>
            </Box>

            {/* Row 2: Financial Overview Chart + Quick Actions */}
            <Grid templateColumns={{ base: '1fr', xl: '1.75fr 1fr' }} gap={5}>
                <Box
                    bg="white"
                    borderRadius="2xl"
                    borderWidth="1px"
                    borderColor="#E5EAF2"
                    p={{ base: 4, md: 6 }}
                    boxShadow="0 2px 10px rgba(16, 24, 40, 0.02)"
                >
                    <Flex justify="space-between" align={{ base: 'flex-start', sm: 'center' }} gap={3} mb={4} flexWrap="wrap">
                        <HStack gap={2.5}>
                            <Flex w={9} h={9} borderRadius="xl" bg="#EFF6FF" align="center" justify="center">
                                <AnalyticsIcon size={18} color="#155EEF" />
                            </Flex>
                            <Box>
                                <Text fontSize="md" fontWeight="800" color="#101828">
                                    Financial Overview
                                </Text>
                                <Text fontSize="xs" color="#667085">
                                    Platform performance over selected period
                                </Text>
                            </Box>
                        </HStack>

                        <HStack gap={1} bg="#F8FAFC" p={1} borderRadius="xl" borderWidth="1px" borderColor="#E5EAF2">
                            {CHART_RANGES.map((r) => (
                                <Button
                                    key={r.value}
                                    size="xs"
                                    h="28px"
                                    px={2.5}
                                    borderRadius="lg"
                                    bg={chartRange === r.value ? '#155EEF' : 'transparent'}
                                    color={chartRange === r.value ? 'white' : '#475467'}
                                    fontWeight="700"
                                    _hover={{ bg: chartRange === r.value ? '#155EEF' : 'white' }}
                                    onClick={() => setChartRange(r.value)}
                                >
                                    {r.label}
                                </Button>
                            ))}
                        </HStack>
                    </Flex>

                    <FinancialOverviewChart series={chartSeries} currency={currency} />
                </Box>

                <Box
                    bg="white"
                    borderRadius="2xl"
                    borderWidth="1px"
                    borderColor="#E5EAF2"
                    p={{ base: 4, md: 6 }}
                    boxShadow="0 2px 10px rgba(16, 24, 40, 0.02)"
                >
                    <Text fontSize="md" fontWeight="800" color="#101828">
                        Quick Actions
                    </Text>
                    <Text fontSize="xs" color="#667085" mb={4}>
                        Manage critical operations
                    </Text>

                    <SimpleGrid columns={{ base: 1, sm: 2 }} gap={3}>
                        {quickActions.map((qa) => {
                            const IconComp = qa.icon;
                            return (
                                <Flex
                                    key={qa.label}
                                    as="button"
                                    type="button"
                                    align="center"
                                    justify="space-between"
                                    p={4}
                                    borderRadius="xl"
                                    bg={qa.bg}
                                    borderWidth="1px"
                                    borderColor={qa.border}
                                    cursor="pointer"
                                    textAlign="left"
                                    transition="all 0.16s ease"
                                    _hover={{ transform: 'translateY(-2px)', boxShadow: '0 8px 16px rgba(16, 24, 40, 0.06)' }}
                                    onClick={() => onNavigate && onNavigate(qa.nav)}
                                >
                                    <HStack gap={2.5} minW={0}>
                                        <Flex w={9} h={9} borderRadius="lg" bg={qa.iconBg} align="center" justify="center" flexShrink={0}>
                                            <IconComp size={17} color="#FFFFFF" />
                                        </Flex>
                                        <Text fontSize="xs" fontWeight="800" color="#101828" lineHeight="1.25">
                                            {qa.label}
                                        </Text>
                                    </HStack>
                                    <ChevronRightIcon size={14} color="#667085" />
                                </Flex>
                            );
                        })}
                    </SimpleGrid>
                </Box>
            </Grid>

            {/* Row 3: Pending Requests + Platform Statistics + Recent Activity */}
            <Grid templateColumns={{ base: '1fr', lg: 'repeat(3, 1fr)' }} gap={5}>
                {/* Pending Requests */}
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5}>
                    <Flex justify="space-between" align="center" mb={4}>
                        <HStack gap={2}>
                            <Text fontSize="sm" fontWeight="800" color="#101828">
                                Pending Requests
                            </Text>
                            <Badge bg="#FEF3F2" color="#F04438" borderRadius="full" px={2} fontSize="2xs" fontWeight="800">
                                {pendingQueue.total_count}
                            </Badge>
                        </HStack>
                        <Button
                            variant="ghost"
                            size="xs"
                            color="#155EEF"
                            fontWeight="700"
                            onClick={() => onNavigate && onNavigate('Deposits')}
                        >
                            View All →
                        </Button>
                    </Flex>

                    {pendingQueue.items.length === 0 ? (
                        <Flex direction="column" align="center" justify="center" py={8} bg="#F8FAFC" borderRadius="xl">
                            <CheckCircleIcon size={24} color="#12B76A" />
                            <Text fontSize="xs" fontWeight="700" color="#344054" mt={2}>
                                All queues clear
                            </Text>
                            <Text fontSize="2xs" color="#667085">
                                No pending deposits, withdrawals, or disputes.
                            </Text>
                        </Flex>
                    ) : (
                        <VStack align="stretch" gap={2.5}>
                            {pendingQueue.items.map((item) => (
                                <Flex
                                    key={`${item.kind}-${item.id}`}
                                    align="center"
                                    justify="space-between"
                                    gap={2.5}
                                    p={3}
                                    borderRadius="xl"
                                    bg="#F8FAFC"
                                    borderWidth="1px"
                                    borderColor="#EEF2F6"
                                    cursor="pointer"
                                    _hover={{ bg: '#EFF6FF', borderColor: '#B2DDFF' }}
                                    onClick={() => onNavigate && onNavigate(item.nav)}
                                >
                                    <Box minW={0} flex={1}>
                                        <Text fontSize="xs" fontWeight="800" color="#101828" truncate>
                                            {item.title}
                                        </Text>
                                        <Text fontSize="2xs" color="#667085" mt={0.5}>
                                            {item.amount > 0 ? authService.formatCurrency(item.amount, currency) : item.ref} • {item.time_ago}
                                        </Text>
                                    </Box>
                                    <Badge
                                        fontSize="2xs"
                                        borderRadius="full"
                                        px={2.5}
                                        py={0.5}
                                        bg={item.kind === 'dispute' ? '#FEF3F2' : item.kind === 'withdrawal' ? '#FFFAEB' : '#EFF6FF'}
                                        color={item.kind === 'dispute' ? '#B42318' : item.kind === 'withdrawal' ? '#B54708' : '#155EEF'}
                                    >
                                        {item.status}
                                    </Badge>
                                </Flex>
                            ))}
                        </VStack>
                    )}
                </Box>

                {/* Platform Statistics */}
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5}>
                    <Flex justify="space-between" align="center" mb={4} gap={2}>
                        <Text fontSize="sm" fontWeight="800" color="#101828">
                            Platform Statistics
                        </Text>
                        <Box
                            as="select"
                            value={statsRange}
                            onChange={(e) => setStatsRange(e.target.value)}
                            h="28px"
                            px={2}
                            borderRadius="lg"
                            borderWidth="1px"
                            borderColor="#E5EAF2"
                            bg="#F8FAFC"
                            fontSize="2xs"
                            fontWeight="700"
                            color="#344054"
                        >
                            {STATS_RANGES.map((s) => (
                                <option key={s.value} value={s.value}>{s.label}</option>
                            ))}
                        </Box>
                    </Flex>

                    <SimpleGrid columns={2} gap={3}>
                        {[
                            { label: 'Total Users', val: stats.total_users || 0, bg: '#EFF6FF', color: '#155EEF' },
                            { label: 'New Users', val: stats.new_users || 0, bg: '#ECFDF3', color: '#12B76A' },
                            { label: 'Verified Users', val: stats.verified_users || 0, bg: '#F5F3FF', color: '#7C3AED' },
                            { label: 'Suspended Users', val: stats.suspended_users || 0, bg: '#FEF3F2', color: '#F04438' },
                        ].map((s) => (
                            <Box key={s.label} p={3.5} borderRadius="xl" bg={s.bg}>
                                <Text fontSize="2xs" fontWeight="700" color="#475467">
                                    {s.label}
                                </Text>
                                <Text fontSize="xl" fontWeight="900" color={s.color} mt={1}>
                                    {Number(s.val).toLocaleString()}
                                </Text>
                            </Box>
                        ))}
                    </SimpleGrid>
                </Box>

                {/* Recent Activity */}
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5}>
                    <Flex justify="space-between" align="center" mb={4}>
                        <Text fontSize="sm" fontWeight="800" color="#101828">
                            Recent Activity
                        </Text>
                        <Button
                            variant="ghost"
                            size="xs"
                            color="#155EEF"
                            fontWeight="700"
                            onClick={() => onNavigate && onNavigate('Ledger')}
                        >
                            View All →
                        </Button>
                    </Flex>

                    {activity.length === 0 ? (
                        <Flex direction="column" align="center" justify="center" py={8} bg="#F8FAFC" borderRadius="xl">
                            <ClockIcon size={22} color="#98A2B3" />
                            <Text fontSize="xs" fontWeight="600" color="#667085" mt={2}>
                                No recent platform activity recorded yet.
                            </Text>
                        </Flex>
                    ) : (
                        <VStack align="stretch" gap={3}>
                            {activity.slice(0, 6).map((ev) => {
                                const dotColor = ev.tone === 'green' ? '#12B76A' : ev.tone === 'orange' ? '#F79009' : ev.tone === 'red' ? '#F04438' : ev.tone === 'purple' ? '#7C3AED' : '#155EEF';
                                return (
                                    <HStack key={ev.id} align="flex-start" gap={2.5}>
                                        <Box w={2} h={2} borderRadius="full" bg={dotColor} mt={1.5} flexShrink={0} />
                                        <Box minW={0} flex={1}>
                                            <Text fontSize="xs" fontWeight="700" color="#101828" truncate>
                                                {ev.text}
                                            </Text>
                                            <Text fontSize="2xs" color="#667085">
                                                {ev.time_ago}
                                            </Text>
                                        </Box>
                                    </HStack>
                                );
                            })}
                        </VStack>
                    )}
                </Box>
            </Grid>
        </VStack>
    );
};

export const AdminDashboardHome = DashboardHome;

export default DashboardHome;
