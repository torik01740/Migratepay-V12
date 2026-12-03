import React, { useEffect, useState, useCallback } from 'react';
import {
    Box,
    Flex,
    VStack,
    HStack,
    Text,
    Badge,
    Button,
    SimpleGrid,
    Grid,
    Spinner,
} from '@chakra-ui/react';
import { useAuth } from '../../../hooks/useAuth';
import authService from '../../../services/auth';
import { dashboardApi } from '../../../services/dashboardApi';
import {
    WalletIcon,
    DepositIcon,
    WithdrawalIcon,
    ActivityIcon,
    DealsIcon,
    PlusIcon,
    SecurityIcon,
    ShieldIcon,
    CheckCircleIcon,
    ClockIcon,
    AlertCircleIcon,
    ChevronRightIcon,
    SupportIcon,
    UsersIcon,
    LockIcon,
} from '../../../components/common/Icons';

const STATUS_BADGE_MAP = {
    awaiting_acceptance: { label: 'Awaiting Acceptance', bg: '#FEF3C7', color: '#B45309' },
    funds_secured: { label: 'Funds Secured', bg: '#DBEAFE', color: '#1D4ED8' },
    in_progress: { label: 'In Progress', bg: '#E0E7FF', color: '#4338CA' },
    submitted: { label: 'Submitted', bg: '#F3E8FF', color: '#7E22CE' },
    buyer_review: { label: 'Under Review', bg: '#FCE7F3', color: '#BE185D' },
    disputed: { label: 'Disputed', bg: '#FEE2E2', color: '#B91C1C' },
};

const EyeIcon = ({ off = false, size = 16, color = 'currentColor' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {off ? (
            <>
                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                <line x1="1" y1="1" x2="23" y2="23" />
            </>
        ) : (
            <>
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                <circle cx="12" cy="12" r="3" />
            </>
        )}
    </svg>
);

const BoltIcon = ({ size = 18, color = '#1769FF' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
        <path d="M13 2L3 14h8l-1 8 10-12h-8l1-8z" />
    </svg>
);

const HeroWorldGlobeSvg = () => (
    <svg
        viewBox="0 0 480 220"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        style={{ width: '100%', height: '100%', pointerEvents: 'none' }}
    >
        <defs>
            <radialGradient id="globeSphereGrad" cx="42%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#38BDF8" />
                <stop offset="50%" stopColor="#1D4ED8" />
                <stop offset="100%" stopColor="#082F49" />
            </radialGradient>
            <radialGradient id="globeGlowGrad" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#22D3EE" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="landMassGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#34D399" />
                <stop offset="100%" stopColor="#059669" />
            </linearGradient>
        </defs>

        {/* Ambient World Map Dot Matrix */}
        <g opacity="0.22" fill="#93C5FD">
            {[
                [30, 35], [44, 30], [58, 34], [72, 42], [46, 52], [60, 56], [76, 62],
                [108, 36], [122, 32], [136, 38], [150, 46], [134, 58], [148, 66],
                [188, 28], [204, 32], [220, 40], [198, 52], [216, 60], [234, 48],
                [395, 32], [412, 36], [428, 44], [444, 50], [418, 62], [436, 68],
                [84, 118], [98, 128], [112, 138], [96, 152], [435, 138], [448, 148],
            ].map(([cx, cy], idx) => (
                <circle key={idx} cx={cx} cy={cy} r="2.2" />
            ))}
        </g>

        {/* Orbital Connection Arcs */}
        <path
            d="M110 155 C 185 45, 315 35, 435 120"
            stroke="#38BDF8"
            strokeOpacity="0.4"
            strokeWidth="1.5"
            strokeDasharray="5 5"
        />
        <path
            d="M145 182 C 235 140, 325 145, 408 82"
            stroke="#34D399"
            strokeOpacity="0.45"
            strokeWidth="1.5"
        />

        {/* Atmospheric Globe Halo */}
        <circle cx="320" cy="126" r="108" fill="url(#globeGlowGrad)" />

        {/* Main 3D Globe Sphere */}
        <circle cx="320" cy="126" r="78" fill="url(#globeSphereGrad)" stroke="#67E8F9" strokeOpacity="0.5" strokeWidth="1.5" />

        {/* Latitude / Longitude Rings */}
        <ellipse cx="320" cy="126" rx="78" ry="26" stroke="#BAE6FD" strokeOpacity="0.22" strokeWidth="1" />
        <ellipse cx="320" cy="126" rx="34" ry="78" stroke="#BAE6FD" strokeOpacity="0.22" strokeWidth="1" />

        {/* Stylized Emerald Continents */}
        <path
            d="M276 86 C294 74, 322 76, 336 92 C345 104, 338 118, 324 122 C312 126, 315 142, 304 152 C292 162, 274 148, 270 128 C266 108, 266 94, 276 86 Z"
            fill="url(#landMassGrad)"
            opacity="0.92"
        />
        <path
            d="M348 82 C368 86, 384 106, 382 130 C380 148, 362 166, 344 162 C336 160, 336 144, 346 132 C354 122, 338 102, 348 82 Z"
            fill="url(#landMassGrad)"
            opacity="0.88"
        />
        <path
            d="M294 166 C312 164, 334 170, 342 182 C332 194, 306 196, 290 184 Z"
            fill="url(#landMassGrad)"
            opacity="0.78"
        />

        {/* Floating Security Shield Emblem on Left Orbit */}
        <g transform="translate(210, 62)">
            <circle cx="20" cy="20" r="20" fill="#0EA5E9" fillOpacity="0.25" stroke="#7DD3FC" strokeOpacity="0.65" />
            <path d="M20 9L11 13V19C11 24.5 14.8 29.6 20 31C25.2 29.6 29 24.5 29 19V13L20 9Z" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1.4" />
            <path d="M16.5 19.5L19 22L24 16.5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </g>

        {/* Floating Transaction Check Badge on Top-Right Orbit */}
        <g transform="translate(384, 52)">
            <circle cx="15" cy="15" r="15" fill="#10B981" fillOpacity="0.28" stroke="#6EE7B7" strokeOpacity="0.8" />
            <path d="M10.5 15.5L13.5 18.5L19.5 12" stroke="#6EE7B7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </g>

        {/* Floating Paper Plane on Lower-Right Orbit */}
        <g transform="translate(396, 134)">
            <circle cx="16" cy="16" r="16" fill="#38BDF8" fillOpacity="0.22" />
            <path d="M24 9L10 15.5L15 17.5L17 22.5L24 9Z" fill="#7DD3FC" stroke="#FFFFFF" strokeWidth="1.2" strokeLinejoin="round" />
        </g>

        {/* Sparkle Nodes */}
        <circle cx="256" cy="48" r="2.8" fill="#67E8F9" />
        <circle cx="428" cy="96" r="2.5" fill="#34D399" />
        <circle cx="174" cy="126" r="2.2" fill="#93C5FD" />
    </svg>
);

const EmptyDealsIllustrationSvg = () => (
    <svg width="118" height="90" viewBox="0 0 118 90" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="59" cy="47" rx="46" ry="34" fill="#EFF6FF" />
        <circle cx="24" cy="30" r="3" fill="#BFDBFE" />
        <circle cx="96" cy="24" r="2.5" fill="#93C5FD" />
        <circle cx="94" cy="64" r="3" fill="#A7F3D0" />
        {/* Document card */}
        <rect x="34" y="18" width="42" height="54" rx="7" fill="#FFFFFF" stroke="#DBEAFE" strokeWidth="2" />
        <rect x="42" y="29" width="24" height="4" rx="2" fill="#93C5FD" />
        <rect x="42" y="38" width="18" height="4" rx="2" fill="#DBEAFE" />
        <rect x="42" y="47" width="20" height="4" rx="2" fill="#DBEAFE" />
        {/* Padlock overlay */}
        <g transform="translate(59, 44)">
            <rect x="2" y="10" width="26" height="22" rx="6" fill="#2563EB" />
            <path d="M8 10V7C8 3.13 11.13 0 15 0C18.87 0 22 3.13 22 7V10" stroke="#60A5FA" strokeWidth="3" strokeLinecap="round" />
            <circle cx="15" cy="21" r="2.6" fill="#FFFFFF" />
        </g>
    </svg>
);

const CardWaveArtwork = ({ variant = 'area' }) => {
    if (variant === 'bars') {
        return (
            <svg width="96" height="58" viewBox="0 0 96 58" fill="none" style={{ position: 'absolute', right: '12px', bottom: '8px', opacity: 0.22, pointerEvents: 'none' }}>
                <rect x="6" y="34" width="11" height="20" rx="3" fill="#FFFFFF" />
                <rect x="23" y="24" width="11" height="30" rx="3" fill="#FFFFFF" />
                <rect x="40" y="14" width="11" height="40" rx="3" fill="#FFFFFF" />
                <rect x="57" y="20" width="11" height="34" rx="3" fill="#FFFFFF" />
                <rect x="74" y="6" width="11" height="48" rx="3" fill="#FFFFFF" />
            </svg>
        );
    }
    return (
        <svg width="118" height="62" viewBox="0 0 118 62" fill="none" style={{ position: 'absolute', right: 0, bottom: 0, opacity: 0.22, pointerEvents: 'none' }}>
            <path
                d="M4 50 C 24 44, 34 26, 52 32 C 68 38, 82 14, 114 8 L 114 60 L 4 60 Z"
                fill="#FFFFFF"
            />
            <path
                d="M4 50 C 24 44, 34 26, 52 32 C 68 38, 82 14, 114 8"
                stroke="#FFFFFF"
                strokeWidth="2.5"
                strokeLinecap="round"
            />
        </svg>
    );
};

export const DashboardHome = ({ onNavigate }) => {
    const { user, currency, syncWallet } = useAuth();
    const [summary, setSummary] = useState(null);
    const [loading, setLoading] = useState(true);
    const [showBalance, setShowBalance] = useState(true);
    const [heroSlide, setHeroSlide] = useState(0);

    const loadSummary = useCallback(async ({ showSpinner = false } = {}) => {
        if (showSpinner) setLoading(true);
        try {
            const res = await dashboardApi.getSummary();
            if (res?.success) {
                setSummary(res);
            }
        } catch (err) {
            console.error('Failed to load Command Center summary:', err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadSummary({ showSpinner: !summary });

        const handleSynced = () => {
            loadSummary({ showSpinner: false });
        };

        window.addEventListener('migratepay:synced', handleSynced);
        return () => window.removeEventListener('migratepay:synced', handleSynced);
    }, [loadSummary]); // eslint-disable-line react-hooks/exhaustive-deps

    const cards = summary?.cards || {};
    const activeDeals = summary?.active_deals || [];
    const compliance = summary?.security_compliance || {
        verification_status: user?.verification_status || 'NOT_VERIFIED',
        is_verified: user?.verification_status === 'VERIFIED',
        two_factor_enabled: Boolean(user?.has_two_factor || user?.two_factor_confirmed_at),
        email_verified: Boolean(user?.email_verified_at),
        phone_verified: Boolean(user?.phone_verified_at),
        fully_compliant: user?.verification_status === 'VERIFIED' && Boolean(user?.email_verified_at || user?.two_factor_confirmed_at),
    };

    const verificationStatus = String(compliance.verification_status || 'NOT_VERIFIED').toUpperCase();
    const isVerified = verificationStatus === 'VERIFIED';
    const isPendingKyc = verificationStatus === 'PENDING';

    // Always prefer authoritative user.wallet_balance synchronized by useAuth
    const liveAvailableBalance = Number(user?.wallet_balance ?? cards.available_balance ?? 0);
    const totalDeposits = Number(cards.total_deposits || 0);
    const totalWithdrawals = Number(cards.total_withdrawals || 0);
    const totalTransactions = Number(cards.total_transactions || 0);
    const displayName = user?.display_name || user?.name || user?.username || 'Member';

    const heroSlides = [
        {
            heading: `Welcome back, ${displayName}!`,
            emoji: '👋',
            subtitle: 'Manage your MigratePay transactions, wallet funds, and account security all in one place.',
        },
        {
            heading: 'Real-Time Wallet & Escrow Protection',
            emoji: '🛡️',
            subtitle: `Available wallet balance: ${authService.formatCurrency(liveAvailableBalance, currency)} • ${activeDeals.length} active protected deal${activeDeals.length === 1 ? '' : 's'}.`,
        },
        {
            heading: isVerified ? 'Verified Counterparty Status Active' : 'Complete Identity Verification',
            emoji: isVerified ? '✅' : '📋',
            subtitle: isVerified
                ? 'Your national KYC identity is confirmed. Full deal creation and bank payouts are unlocked.'
                : 'Verify your NID or Birth Certificate to unlock full escrow creation and trusted counterparty status.',
        },
    ];

    const currentSlide = heroSlides[heroSlide] || heroSlides[0];

    const formatTrendText = (trendValue, fallbackText) => {
        if (trendValue !== null && trendValue !== undefined) {
            const sign = trendValue > 0 ? '+' : '';
            return `${sign}${trendValue}% vs last month`;
        }
        return fallbackText;
    };

    const summaryCards = [
        {
            key: 'balance',
            title: 'Available Balance',
            value: showBalance ? authService.formatCurrency(liveAvailableBalance, currency) : `${currency} ••••••`,
            subtext: cards.pending_deposits_count > 0
                ? `${cards.pending_deposits_count} pending deposit review`
                : 'Synchronized live wallet',
            gradient: 'linear-gradient(135deg, #2575FC 0%, #0D47C7 100%)',
            shadow: '0 12px 26px rgba(23, 105, 255, 0.24)',
            icon: WalletIcon,
            artwork: 'area',
            hasEyeToggle: true,
        },
        {
            key: 'deposits',
            title: 'Total Deposits',
            value: authService.formatCurrency(totalDeposits, currency),
            subtext: formatTrendText(
                cards?.trends?.deposits,
                `${cards.approved_deposits_count || 0} approved deposit${(cards.approved_deposits_count || 0) === 1 ? '' : 's'}`
            ),
            gradient: 'linear-gradient(135deg, #10B981 0%, #047857 100%)',
            shadow: '0 12px 26px rgba(16, 185, 129, 0.24)',
            icon: DepositIcon,
            artwork: 'bars',
        },
        {
            key: 'withdrawals',
            title: 'Total Withdrawals',
            value: authService.formatCurrency(totalWithdrawals, currency),
            subtext: cards.pending_withdrawals_amount > 0
                ? `${authService.formatCurrency(cards.pending_withdrawals_amount, currency)} pending review`
                : formatTrendText(cards?.trends?.withdrawals, 'Approved wallet payouts'),
            gradient: 'linear-gradient(135deg, #8B5CF6 0%, #5B21B6 100%)',
            shadow: '0 12px 26px rgba(124, 58, 237, 0.24)',
            icon: WithdrawalIcon,
            artwork: 'bars',
        },
        {
            key: 'transactions',
            title: 'Total Transactions',
            value: String(totalTransactions),
            subtext: formatTrendText(
                cards?.trends?.transactions,
                `${cards.posted_transactions ?? totalTransactions} posted ledger record${(cards.posted_transactions ?? totalTransactions) === 1 ? '' : 's'}`
            ),
            gradient: 'linear-gradient(135deg, #06B6D4 0%, #0E7490 100%)',
            shadow: '0 12px 26px rgba(6, 182, 212, 0.24)',
            icon: ActivityIcon,
            artwork: 'area',
        },
    ];

    const quickOperations = [
        {
            id: 'Deposit',
            title: 'Deposit Funds',
            subtitle: 'Manual / Instant bKash, Nagad, Rocket',
            icon: DepositIcon,
            iconBg: '#DCFCE7',
            iconColor: '#059669',
            cardBg: '#F4FBF8',
            borderColor: '#D1FAE5',
        },
        {
            id: 'Withdraw',
            title: 'Withdraw to Bank',
            subtitle: 'Direct payout to verified method',
            icon: WithdrawalIcon,
            iconBg: '#DBEAFE',
            iconColor: '#1D4ED8',
            cardBg: '#F4F8FF',
            borderColor: '#DBEAFE',
        },
        {
            id: 'Support',
            title: 'Dispute & Support',
            subtitle: 'Escalate issues to official mediators',
            icon: UsersIcon,
            iconBg: '#EDE9FE',
            iconColor: '#6D28D9',
            cardBg: '#F8F5FF',
            borderColor: '#E9D5FF',
        },
        {
            id: 'Help',
            navTarget: 'Support',
            title: 'Get Help',
            subtitle: 'Contact our support team',
            icon: SupportIcon,
            iconBg: '#FEF3C7',
            iconColor: '#D97706',
            cardBg: '#FFFBF2',
            borderColor: '#FDE68A',
        },
    ];

    const complianceTiles = [
        {
            title: isVerified ? 'KYC Verified' : isPendingKyc ? 'KYC Pending' : 'KYC Required',
            subtitle: isVerified ? 'Identity Confirmed' : isPendingKyc ? 'Documents Under Review' : 'Submit NID / Birth Cert',
            icon: ShieldIcon,
            iconBg: isVerified ? '#D1FAE5' : isPendingKyc ? '#FEF3C7' : '#FEE2E2',
            iconColor: isVerified ? '#059669' : isPendingKyc ? '#D97706' : '#DC2626',
        },
        {
            title: 'Secure Transactions',
            subtitle: 'Bank-Grade Protection',
            icon: LockIcon,
            iconBg: '#DBEAFE',
            iconColor: '#1D4ED8',
        },
        {
            title: compliance.two_factor_enabled ? '2FA Protected' : '2FA Recommended',
            subtitle: compliance.two_factor_enabled ? 'Authenticator Active' : 'Enable TOTP Security',
            icon: SecurityIcon,
            iconBg: compliance.two_factor_enabled ? '#D1FAE5' : '#FEF3C7',
            iconColor: compliance.two_factor_enabled ? '#059669' : '#D97706',
        },
        {
            title: compliance.email_verified ? 'Verified Account' : 'Email Unverified',
            subtitle: compliance.phone_verified ? 'Email & Phone Confirmed' : 'Safe & Monitored Platform',
            icon: CheckCircleIcon,
            iconBg: '#E0F2FE',
            iconColor: '#0284C7',
        },
    ];

    if (loading && !summary) {
        return (
            <Flex justify="center" align="center" minH="360px">
                <Spinner size="lg" color="#1769FF" />
            </Flex>
        );
    }

    return (
        <VStack align="stretch" gap={5}>
            {/* Row 1: Welcome Hero Banner */}
            <Box
                position="relative"
                borderRadius="2xl"
                overflow="hidden"
                bg="linear-gradient(120deg, #061331 0%, #0A2558 46%, #0D568B 76%, #0A7B6D 100%)"
                px={{ base: 5, md: 8 }}
                py={{ base: 6, md: 7 }}
                color="white"
                boxShadow="0 16px 36px rgba(10, 17, 40, 0.16)"
            >
                {/* Right-side custom World Map & Glowing Globe Artwork */}
                <Box
                    position="absolute"
                    top={0}
                    right={0}
                    bottom={0}
                    w={{ base: '220px', md: '440px', lg: '500px' }}
                    opacity={{ base: 0.28, md: 0.96 }}
                    pointerEvents="none"
                >
                    <HeroWorldGlobeSvg />
                </Box>

                <Box position="relative" zIndex={2} maxW={{ base: '100%', md: '560px' }}>
                    <HeadingHero title={`${currentSlide.heading} ${currentSlide.emoji}`} />
                    <Text
                        fontSize={{ base: 'xs', md: 'sm' }}
                        color="whiteAlpha.850"
                        mt={2}
                        lineHeight="1.55"
                        maxW="480px"
                    >
                        {currentSlide.subtitle}
                    </Text>

                    <HStack mt={4} gap={3} flexWrap="wrap">
                        <Button
                            size="sm"
                            borderRadius="full"
                            px={4}
                            bg={isVerified ? '#10B981' : isPendingKyc ? '#F59E0B' : '#EF4444'}
                            color="white"
                            fontWeight="700"
                            fontSize="xs"
                            _hover={{ opacity: 0.92 }}
                            boxShadow="0 6px 16px rgba(16, 185, 129, 0.35)"
                            onClick={() => onNavigate('Profile')}
                        >
                            <CheckCircleIcon size={14} style={{ marginRight: '6px' }} />
                            {isVerified ? 'Verified Counterparty' : isPendingKyc ? 'KYC Pending Review' : 'Complete Verification'}
                        </Button>
                    </HStack>
                </Box>

                {/* Carousel / Highlight Dots */}
                <HStack justify="center" gap={1.5} mt={5} position="relative" zIndex={2}>
                    {heroSlides.map((_, idx) => (
                        <Box
                            key={idx}
                            as="button"
                            type="button"
                            h="6px"
                            w={heroSlide === idx ? '22px' : '6px'}
                            borderRadius="full"
                            bg={heroSlide === idx ? 'white' : 'whiteAlpha.400'}
                            transition="all 0.2s ease"
                            onClick={() => setHeroSlide(idx)}
                            aria-label={`Banner highlight ${idx + 1}`}
                        />
                    ))}
                </HStack>
            </Box>

            {/* Row 2: 4 Gradient Financial Summary Cards */}
            <SimpleGrid columns={{ base: 1, sm: 2, xl: 4 }} gap={4}>
                {summaryCards.map((card) => {
                    const IconComp = card.icon;
                    return (
                        <Box
                            key={card.key}
                            position="relative"
                            overflow="hidden"
                            borderRadius="2xl"
                            bg={card.gradient}
                            color="white"
                            p={5}
                            boxShadow={card.shadow}
                            transition="transform 0.18s ease, box-shadow 0.18s ease"
                            _hover={{ transform: 'translateY(-2px)' }}
                        >
                            <CardWaveArtwork variant={card.artwork} />

                            <Flex align="flex-start" gap={3.5} position="relative" zIndex={2}>
                                <Flex
                                    w={11}
                                    h={11}
                                    borderRadius="xl"
                                    bg="rgba(255, 255, 255, 0.18)"
                                    borderWidth="1px"
                                    borderColor="rgba(255, 255, 255, 0.25)"
                                    align="center"
                                    justify="center"
                                    flexShrink={0}
                                >
                                    <IconComp size={20} color="#FFFFFF" />
                                </Flex>

                                <Box flex={1} minW={0}>
                                    <Text fontSize="xs" fontWeight="600" color="whiteAlpha.850">
                                        {card.title}
                                    </Text>
                                    <HStack gap={2} mt={1} align="center" flexWrap="wrap">
                                        <Text fontSize={{ base: 'xl', xl: 'xl', '2xl': '2xl' }} fontWeight="900" letterSpacing="-0.02em" lineHeight="1.15" whiteSpace="nowrap">
                                            {card.value}
                                        </Text>
                                        {card.hasEyeToggle && (
                                            <Box
                                                as="button"
                                                type="button"
                                                p={1}
                                                borderRadius="full"
                                                bg="rgba(255, 255, 255, 0.16)"
                                                _hover={{ bg: 'rgba(255, 255, 255, 0.28)' }}
                                                onClick={() => setShowBalance((prev) => !prev)}
                                                aria-label={showBalance ? 'Hide balance' : 'Show balance'}
                                                title={showBalance ? 'Hide balance' : 'Show balance'}
                                            >
                                                <EyeIcon off={!showBalance} size={14} color="#FFFFFF" />
                                            </Box>
                                        )}
                                    </HStack>
                                    <Text fontSize="2xs" fontWeight="600" color="whiteAlpha.850" mt={2} truncate>
                                        {card.subtext}
                                    </Text>
                                </Box>
                            </Flex>
                        </Box>
                    );
                })}
            </SimpleGrid>

            {/* Row 3: Active MigratePay Deals + Quick Operations */}
            <Grid templateColumns={{ base: '1fr', xl: '1.85fr 1fr' }} gap={5} alignItems="stretch">
                {/* Left: Active MigratePay Deals */}
                <Box
                    bg="white"
                    borderRadius="2xl"
                    borderWidth="1px"
                    borderColor="gray.200"
                    p={{ base: 4, md: 6 }}
                    boxShadow="0 4px 16px rgba(15, 23, 42, 0.03)"
                    display="flex"
                    flexDirection="column"
                >
                    <Flex justify="space-between" align={{ base: 'flex-start', sm: 'center' }} gap={3} mb={5} flexWrap="wrap">
                        <HStack gap={3}>
                            <Flex
                                w={10}
                                h={10}
                                borderRadius="xl"
                                bg="#EFF6FF"
                                align="center"
                                justify="center"
                                flexShrink={0}
                            >
                                <DealsIcon size={20} color="#1769FF" />
                            </Flex>
                            <Box>
                                <Text fontSize="md" fontWeight="800" color="#0A1128">
                                    Active MigratePay Deals
                                </Text>
                                <Text fontSize="xs" color="gray.500">
                                    Transactions currently protected under MigratePay security.
                                </Text>
                            </Box>
                        </HStack>

                        <Button
                            size="xs"
                            variant="outline"
                            borderRadius="xl"
                            borderColor="gray.200"
                            color="gray.700"
                            fontWeight="700"
                            px={3}
                            h="32px"
                            _hover={{ bg: '#F8FAFC', borderColor: '#1769FF', color: '#1769FF' }}
                            onClick={() => onNavigate('Deals')}
                        >
                            View All Deals
                            <ChevronRightIcon size={13} style={{ marginLeft: '4px' }} />
                        </Button>
                    </Flex>

                    {activeDeals.length === 0 ? (
                        <Flex
                            flex={1}
                            direction="column"
                            align="center"
                            justify="center"
                            bg="#F8FAFC"
                            borderRadius="xl"
                            borderWidth="1px"
                            borderColor="gray.100"
                            py={8}
                            px={5}
                            textAlign="center"
                        >
                            <EmptyDealsIllustrationSvg />
                            <Text fontSize="sm" fontWeight="800" color="gray.900" mt={3}>
                                No active MigratePay deals
                            </Text>
                            <Text fontSize="xs" color="gray.500" mt={1} maxW="360px" lineHeight="1.5">
                                You do not have any pending or active deal agreements right now. Initiate a new deal to begin safe trading.
                            </Text>
                            <Button
                                mt={4}
                                size="sm"
                                borderRadius="full"
                                px={6}
                                bg="linear-gradient(90deg, #1769FF 0%, #10B981 100%)"
                                color="white"
                                fontWeight="700"
                                fontSize="xs"
                                boxShadow="0 8px 20px rgba(23, 105, 255, 0.25)"
                                _hover={{ opacity: 0.94 }}
                                onClick={() => onNavigate('CreateDeal')}
                            >
                                Initiate MigratePay Deal
                                <ChevronRightIcon size={14} style={{ marginLeft: '6px' }} />
                            </Button>
                        </Flex>
                    ) : (
                        <VStack align="stretch" gap={2.5} flex={1}>
                            {activeDeals.map((deal) => {
                                const badge = STATUS_BADGE_MAP[deal.status] || {
                                    label: String(deal.status || 'Active').replace(/_/g, ' '),
                                    bg: '#EFF6FF',
                                    color: '#1D4ED8',
                                };
                                return (
                                    <Flex
                                        key={deal.id}
                                        align={{ base: 'flex-start', sm: 'center' }}
                                        justify="space-between"
                                        direction={{ base: 'column', sm: 'row' }}
                                        gap={3}
                                        p={3.5}
                                        borderRadius="xl"
                                        bg="#F8FAFC"
                                        borderWidth="1px"
                                        borderColor="gray.100"
                                        _hover={{ bg: '#F1F5F9', borderColor: '#CBD5E1' }}
                                        cursor="pointer"
                                        transition="all 0.15s ease"
                                        onClick={() => onNavigate('Deals')}
                                    >
                                        <Box minW={0} flex={1}>
                                            <HStack gap={2} flexWrap="wrap">
                                                <Text fontSize="xs" fontWeight="800" color="#1769FF">
                                                    {deal.deal_id || `#${deal.id}`}
                                                </Text>
                                                <Badge fontSize="2xs" borderRadius="full" px={2} bg="#E2E8F0" color="gray.700">
                                                    {deal.user_role}
                                                </Badge>
                                                <Badge fontSize="2xs" borderRadius="full" px={2} bg={badge.bg} color={badge.color}>
                                                    {badge.label}
                                                </Badge>
                                            </HStack>
                                            <Text fontSize="sm" fontWeight="700" color="gray.900" mt={1} truncate>
                                                {deal.title}
                                            </Text>
                                            <Text fontSize="2xs" color="gray.500" mt={0.5}>
                                                Counterparty: {deal.counterparty}
                                            </Text>
                                        </Box>

                                        <HStack gap={3} alignSelf={{ base: 'flex-end', sm: 'center' }} flexShrink={0}>
                                            <Text fontSize="sm" fontWeight="900" color="#0A1128">
                                                {authService.formatCurrency(deal.amount, currency)}
                                            </Text>
                                            <Button size="xs" variant="outline" borderRadius="lg" borderColor="gray.200" color="#1769FF" fontWeight="700">
                                                Manage
                                            </Button>
                                        </HStack>
                                    </Flex>
                                );
                            })}
                        </VStack>
                    )}
                </Box>

                {/* Right: Quick Operations */}
                <Box
                    bg="white"
                    borderRadius="2xl"
                    borderWidth="1px"
                    borderColor="gray.200"
                    p={{ base: 4, md: 6 }}
                    boxShadow="0 4px 16px rgba(15, 23, 42, 0.03)"
                >
                    <HStack gap={3} mb={4}>
                        <Flex
                            w={10}
                            h={10}
                            borderRadius="xl"
                            bg="#EFF6FF"
                            align="center"
                            justify="center"
                            flexShrink={0}
                        >
                            <BoltIcon size={19} color="#1769FF" />
                        </Flex>
                        <Box>
                            <Text fontSize="md" fontWeight="800" color="#0A1128">
                                Quick Operations
                            </Text>
                            <Text fontSize="xs" color="gray.500">
                                Frequently used actions.
                            </Text>
                        </Box>
                    </HStack>

                    <SimpleGrid columns={{ base: 1, sm: 2 }} gap={3}>
                        {quickOperations.map((op) => {
                            const IconComp = op.icon;
                            const navDest = op.navTarget || op.id;
                            return (
                                <Flex
                                    key={op.id}
                                    as="button"
                                    type="button"
                                    direction="column"
                                    align="flex-start"
                                    textAlign="left"
                                    p={4}
                                    borderRadius="xl"
                                    bg={op.cardBg}
                                    borderWidth="1px"
                                    borderColor={op.borderColor}
                                    cursor="pointer"
                                    transition="all 0.16s ease"
                                    _hover={{ transform: 'translateY(-2px)', boxShadow: '0 8px 18px rgba(15, 23, 42, 0.06)' }}
                                    onClick={() => {
                                        syncWallet({ silent: true, includeNotifications: false });
                                        onNavigate(navDest);
                                    }}
                                >
                                    <Flex
                                        w={9}
                                        h={9}
                                        borderRadius="lg"
                                        bg={op.iconBg}
                                        align="center"
                                        justify="center"
                                        mb={3}
                                    >
                                        <IconComp size={18} color={op.iconColor} />
                                    </Flex>
                                    <Flex w="100%" align="center" justify="space-between" gap={1}>
                                        <Text fontSize="xs" fontWeight="800" color="gray.900">
                                            {op.title}
                                        </Text>
                                        <ChevronRightIcon size={13} color="#64748B" />
                                    </Flex>
                                    <Text fontSize="2xs" color="gray.500" mt={1} lineHeight="1.35">
                                        {op.subtitle}
                                    </Text>
                                </Flex>
                            );
                        })}
                    </SimpleGrid>
                </Box>
            </Grid>

            {/* Row 4: Account Security & Compliance Strip */}
            <Box
                borderRadius="2xl"
                bg="linear-gradient(95deg, #E8FBF4 0%, #F0FDFA 55%, #E6F8FC 100%)"
                borderWidth="1px"
                borderColor="#BCEEE0"
                p={{ base: 4, md: 5 }}
            >
                <Flex
                    justify="space-between"
                    align={{ base: 'flex-start', md: 'center' }}
                    direction={{ base: 'column', md: 'row' }}
                    gap={3}
                >
                    <HStack gap={3.5}>
                        <Flex
                            w={12}
                            h={12}
                            borderRadius="2xl"
                            bg="linear-gradient(135deg, #10B981 0%, #059669 100%)"
                            align="center"
                            justify="center"
                            flexShrink={0}
                            boxShadow="0 8px 18px rgba(16, 185, 129, 0.3)"
                        >
                            <ShieldIcon size={24} color="#FFFFFF" />
                        </Flex>
                        <Box>
                            <Text fontSize="md" fontWeight="800" color="#0A1128">
                                Account Security & Compliance
                            </Text>
                            <Text fontSize="xs" color="gray.600">
                                National KYC, two-factor authentication, and transaction protection status.
                            </Text>
                        </Box>
                    </HStack>

                    <HStack gap={2.5} flexWrap="wrap">
                        <Badge
                            px={3}
                            py={1.5}
                            borderRadius="full"
                            fontSize="xs"
                            fontWeight="700"
                            bg={compliance.fully_compliant ? '#DCFCE7' : isPendingKyc ? '#DBEAFE' : '#FEF3C7'}
                            color={compliance.fully_compliant ? '#047857' : isPendingKyc ? '#1D4ED8' : '#B45309'}
                            borderWidth="1px"
                            borderColor={compliance.fully_compliant ? '#86EFAC' : isPendingKyc ? '#93C5FD' : '#FCD34D'}
                        >
                            {compliance.fully_compliant
                                ? '✓ Fully Compliant'
                                : isPendingKyc
                                ? '⏳ KYC Under Review'
                                : '⚠ Action Required'}
                        </Badge>
                        <Button
                            size="xs"
                            h="32px"
                            px={3.5}
                            borderRadius="xl"
                            bg="white"
                            borderWidth="1px"
                            borderColor="gray.200"
                            color="gray.800"
                            fontWeight="700"
                            _hover={{ bg: '#F8FAFC', borderColor: '#1769FF', color: '#1769FF' }}
                            onClick={() => onNavigate(isVerified ? 'Security' : 'Profile')}
                        >
                            View Details
                            <ChevronRightIcon size={13} style={{ marginLeft: '4px' }} />
                        </Button>
                    </HStack>
                </Flex>

                <SimpleGrid columns={{ base: 1, sm: 2, lg: 4 }} gap={3} mt={4}>
                    {complianceTiles.map((tile) => {
                        const IconComp = tile.icon;
                        return (
                            <HStack
                                key={tile.title}
                                gap={3}
                                bg="rgba(255, 255, 255, 0.72)"
                                borderWidth="1px"
                                borderColor="rgba(188, 238, 224, 0.85)"
                                borderRadius="xl"
                                px={3.5}
                                py={2.5}
                            >
                                <Flex
                                    w={8}
                                    h={8}
                                    borderRadius="lg"
                                    bg={tile.iconBg}
                                    align="center"
                                    justify="center"
                                    flexShrink={0}
                                >
                                    <IconComp size={16} color={tile.iconColor} />
                                </Flex>
                                <Box minW={0}>
                                    <Text fontSize="xs" fontWeight="800" color="#0A1128" truncate>
                                        {tile.title}
                                    </Text>
                                    <Text fontSize="2xs" color="gray.500" truncate>
                                        {tile.subtitle}
                                    </Text>
                                </Box>
                            </HStack>
                        );
                    })}
                </SimpleGrid>
            </Box>
        </VStack>
    );
};

const HeadingHero = ({ title }) => (
    <Text
        as="h1"
        fontSize={{ base: 'xl', sm: '2xl', md: '28px' }}
        fontWeight="900"
        letterSpacing="-0.025em"
        lineHeight="1.2"
        color="white"
    >
        {title}
    </Text>
);

export default DashboardHome;
