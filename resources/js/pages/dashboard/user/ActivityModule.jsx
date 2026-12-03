import React, { useState, useEffect, useCallback } from 'react';
import {
    Box,
    Flex,
    VStack,
    HStack,
    Heading,
    Text,
    Button,
    Badge,
    Grid,
    Input,
    Spinner,
} from '@chakra-ui/react';
import { useAuth } from '../../../hooks/useAuth';
import { financeApi } from '../../../services/dashboardApi';
import authService from '../../../services/auth';
import { toaster } from '../../../components/feedback/toaster';
import {
    WalletIcon,
    DepositIcon,
    WithdrawalIcon,
    SecurityIcon,
    SearchIcon,
    CheckCircleIcon,
    ClockIcon,
    AlertCircleIcon,
    ChevronRightIcon,
} from '../../../components/common/Icons';

const ChevronLeftSvg = ({ size = 14, color = 'currentColor' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
        <polyline points="15 18 9 12 15 6" />
    </svg>
);

// Bespoke inline icons ensuring crisp visibility across all breakpoints
const FunnelIcon = ({ size = 16, color = '#0A1128' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
        <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
    </svg>
);

const ResetIcon = ({ size = 14, color = '#1769FF' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
        <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
        <path d="M3 3v5h5" />
    </svg>
);

const CopyRefIcon = ({ size = 13, color = 'currentColor' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
        <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
);

const DownloadDocIcon = ({ size = 15, color = 'currentColor' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        <polyline points="7 10 12 15 17 10" />
        <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
);

const DocumentVolumeIcon = ({ size = 20, color = '#D97706' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="16" y1="13" x2="8" y2="13" />
        <line x1="16" y1="17" x2="8" y2="17" />
    </svg>
);

const ScaleBalanceIcon = ({ size = 20, color = '#4F46E5' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
        <path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
        <path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
        <path d="M7 21h10" />
        <path d="M12 3v18" />
        <path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2" />
    </svg>
);

// Bespoke Top Banner Illustration matching the approved reference (3D Blue Fintech Wallet + Gold Coins + Curved Waves)
const BannerWalletArtwork = () => (
    <svg
        width="255"
        height="136"
        viewBox="0 0 255 136"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        style={{ flexShrink: 0, display: 'block', maxWidth: '100%' }}
        aria-hidden="true"
    >
        <defs>
            <linearGradient id="bannerWalletBody" x1="65" y1="26" x2="185" y2="122" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#3B82F6" />
                <stop offset="55%" stopColor="#1D4ED8" />
                <stop offset="100%" stopColor="#0A2463" />
            </linearGradient>
            <linearGradient id="bannerWalletFlap" x1="72" y1="24" x2="178" y2="70" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#60A5FA" />
                <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
            <linearGradient id="bannerWalletClasp" x1="158" y1="62" x2="200" y2="90" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#93C5FD" />
                <stop offset="100%" stopColor="#3B82F6" />
            </linearGradient>
            <linearGradient id="coinGold" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FDE68A" />
                <stop offset="50%" stopColor="#FBBF24" />
                <stop offset="100%" stopColor="#D97706" />
            </linearGradient>
            <radialGradient id="bannerGlow" cx="50%" cy="55%" r="50%">
                <stop offset="0%" stopColor="#34D399" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#0EA5E9" stopOpacity="0" />
            </radialGradient>
        </defs>

        {/* Soft halo behind wallet */}
        <ellipse cx="142" cy="76" rx="88" ry="52" fill="url(#bannerGlow)" />

        {/* Back card peeking out */}
        <rect x="82" y="18" width="84" height="44" rx="9" transform="rotate(-11 82 18)" fill="#6EE7B7" opacity="0.92" />
        <rect x="92" y="25" width="42" height="5" rx="2.5" transform="rotate(-11 92 25)" fill="#047857" opacity="0.45" />

        {/* Floating gold coins left */}
        <g transform="translate(26, 76)">
            <circle cx="17" cy="17" r="17" fill="#B45309" opacity="0.35" transform="translate(2, 3)" />
            <circle cx="17" cy="17" r="16" fill="url(#coinGold)" stroke="#FEF3C7" strokeWidth="1.5" />
            <circle cx="17" cy="17" r="11.5" fill="none" stroke="#B45309" strokeWidth="1" strokeOpacity="0.45" />
            <text x="17" y="21.5" textAnchor="middle" fill="#92400E" fontSize="13" fontWeight="800" fontFamily="sans-serif">&#2547;</text>
        </g>

        <g transform="translate(18, 28)">
            <circle cx="12" cy="12" r="12" fill="url(#coinGold)" stroke="#FEF3C7" strokeWidth="1.2" />
            <circle cx="12" cy="12" r="8" fill="none" stroke="#B45309" strokeWidth="0.9" strokeOpacity="0.45" />
            <text x="12" y="15.5" textAnchor="middle" fill="#92400E" fontSize="10" fontWeight="800" fontFamily="sans-serif">&#2547;</text>
        </g>

        {/* Wallet drop shadow */}
        <ellipse cx="136" cy="122" rx="64" ry="8" fill="#041236" opacity="0.35" />

        {/* Main Wallet body */}
        <rect x="74" y="34" width="118" height="84" rx="18" fill="url(#bannerWalletBody)" stroke="#93C5FD" strokeWidth="1.5" strokeOpacity="0.6" />
        {/* Upper flap highlight */}
        <path d="M 74 50 C 74 41, 82 34, 92 34 L 174 34 C 184 34, 192 41, 192 50 L 192 56 L 74 56 Z" fill="url(#bannerWalletFlap)" opacity="0.85" />
        {/* Subtle stitching */}
        <rect x="81" y="41" width="104" height="70" rx="13" fill="none" stroke="#BFDBFE" strokeWidth="1" strokeDasharray="3 3" strokeOpacity="0.45" />

        {/* Wallet Clasp strap */}
        <rect x="158" y="61" width="42" height="28" rx="14" fill="url(#bannerWalletClasp)" stroke="#EFF6FF" strokeWidth="1.5" />
        <circle cx="172" cy="75" r="6" fill="#0A2463" />
        <circle cx="172" cy="75" r="3" fill="#34D399" />

        {/* Floating coins right */}
        <g transform="translate(206, 80)">
            <circle cx="14" cy="14" r="14" fill="url(#coinGold)" stroke="#FEF3C7" strokeWidth="1.3" />
            <circle cx="14" cy="14" r="9.5" fill="none" stroke="#B45309" strokeWidth="0.9" strokeOpacity="0.45" />
            <text x="14" y="18" textAnchor="middle" fill="#92400E" fontSize="11" fontWeight="800" fontFamily="sans-serif">&#2547;</text>
        </g>
        <g transform="translate(202, 24)">
            <circle cx="11" cy="11" r="11" fill="url(#coinGold)" stroke="#FEF3C7" strokeWidth="1.2" />
            <text x="11" y="14.5" textAnchor="middle" fill="#92400E" fontSize="9.5" fontWeight="800" fontFamily="sans-serif">&#2547;</text>
        </g>

        {/* Sparkle accents */}
        <circle cx="62" cy="34" r="2.5" fill="#A7F3D0" opacity="0.9" />
        <circle cx="235" cy="60" r="3" fill="#BAE6FD" opacity="0.85" />
        <path d="M 192 14 L 194 20 L 200 22 L 194 24 L 192 30 L 190 24 L 184 22 L 190 20 Z" fill="#FDE68A" opacity="0.9" />
    </svg>
);

const DEFAULT_FILTERS = {
    category: 'all',
    status: 'all',
    date_preset: 'all',
    date_from: '',
    date_to: '',
    search: '',
    min_amount: '',
    max_amount: '',
};

const getStatusPill = (status) => {
    const s = String(status || '').toLowerCase();
    if (s === 'completed' || s === 'approved') {
        return { bg: '#DCFCE7', color: '#15803D', border: '#BBF7D0', label: 'Completed' };
    }
    if (s === 'pending' || s === 'processing') {
        return { bg: '#FEF3C7', color: '#B45309', border: '#FDE68A', label: status };
    }
    if (s === 'failed' || s === 'rejected') {
        return { bg: '#FEE2E2', color: '#B91C1C', border: '#FECACA', label: status };
    }
    if (s === 'reversed' || s === 'refunded') {
        return { bg: '#E0E7FF', color: '#3730A3', border: '#C7D2FE', label: 'Reversed' };
    }
    return { bg: '#F1F5F9', color: '#334155', border: '#CBD5E1', label: status || 'Recorded' };
};

const getCategoryVisual = (row) => {
    if (row.raw_type === 'deposit' || row.category === 'deposits') {
        return { bg: '#DBEAFE', color: '#1D4ED8', symbol: '↓' };
    }
    if (row.raw_type === 'withdrawal_rejected' || row.raw_type === 'escrow_refund') {
        return { bg: '#E0E7FF', color: '#4338CA', symbol: '↺' };
    }
    if (row.category === 'withdrawals') {
        return { bg: '#FCE7F3', color: '#BE185D', symbol: '↑' };
    }
    if (row.category === 'escrow') {
        return { bg: '#D1FAE5', color: '#047857', symbol: '⛨' };
    }
    return { bg: '#FEF3C7', color: '#B45309', symbol: '•' };
};

export const ActivityModule = () => {
    const { user, currency, refreshUser } = useAuth();

    const [draftFilters, setDraftFilters] = useState(DEFAULT_FILTERS);
    const [appliedFilters, setAppliedFilters] = useState(DEFAULT_FILTERS);
    const [page, setPage] = useState(1);

    const [loading, setLoading] = useState(true);
    const [downloadingPdf, setDownloadingPdf] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');

    const [ledgerData, setLedgerData] = useState({
        overview: {
            available_balance: 0,
            total_deposits: 0,
            total_credits: 0,
            total_withdrawals: 0,
            total_debits: 0,
            total_volume: 0,
            total_fees: 0,
            total_transactions: 0,
        },
        counts: { all: 0, deposits: 0, withdrawals: 0, escrow: 0, fees: 0 },
        statement_summary: { opening_balance: 0, total_credits: 0, total_debits: 0, closing_balance: 0 },
        date_window: { label: 'All Time', date_from: '', date_to: '' },
        account: null,
        transactions: [],
        pagination: { total: 0, per_page: 10, current_page: 1, last_page: 1, from: 0, to: 0 },
    });

    const [copiedKey, setCopiedKey] = useState('');

    const buildQueryParams = useCallback((f, targetPage = 1) => {
        const params = { page: targetPage, per_page: 10 };
        if (f.category && f.category !== 'all') params.category = f.category;
        if (f.status && f.status !== 'all') params.status = f.status;
        if (f.date_preset && f.date_preset !== 'all') params.date_preset = f.date_preset;
        if (f.date_preset === 'custom') {
            if (f.date_from) params.date_from = f.date_from;
            if (f.date_to) params.date_to = f.date_to;
        }
        if (f.search.trim()) params.search = f.search.trim();
        if (f.min_amount !== '') params.min_amount = f.min_amount;
        if (f.max_amount !== '') params.max_amount = f.max_amount;
        return params;
    }, []);

    const fetchLedger = useCallback(async (filtersToUse, targetPage = 1) => {
        setLoading(true);
        setErrorMsg('');
        try {
            const res = await financeApi.getLedger(buildQueryParams(filtersToUse, targetPage));
            if (res?.success) {
                setLedgerData(res);
            } else {
                setErrorMsg(res?.message || 'Unable to load financial ledger.');
            }
        } catch (err) {
            setErrorMsg(err?.message || 'Failed to fetch authoritative ledger data.');
        } finally {
            setLoading(false);
        }
    }, [buildQueryParams]);

    useEffect(() => {
        fetchLedger(appliedFilters, page);
    }, [appliedFilters, page, fetchLedger]);

    useEffect(() => {
        refreshUser?.();
    }, []);

    const handleApplyFilters = (e) => {
        if (e) e.preventDefault();
        setPage(1);
        setAppliedFilters({ ...draftFilters });
    };

    const handleTabSelect = (categoryId) => {
        const next = { ...draftFilters, category: categoryId };
        setDraftFilters(next);
        setPage(1);
        setAppliedFilters(next);
    };

    const handleResetFilters = () => {
        setDraftFilters(DEFAULT_FILTERS);
        setPage(1);
        setAppliedFilters(DEFAULT_FILTERS);
    };

    const handleCopyText = async (value, key) => {
        const clean = String(value || '').trim();
        if (!clean) return;
        try {
            if (navigator.clipboard && window.isSecureContext) {
                await navigator.clipboard.writeText(clean);
            } else {
                const ta = document.createElement('textarea');
                ta.value = clean;
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.focus();
                ta.select();
                document.execCommand('copy');
                document.body.removeChild(ta);
            }
            setCopiedKey(key);
            toaster.create({
                title: 'Copied Reference',
                description: `${clean} copied to clipboard.`,
                type: 'success',
            });
            setTimeout(() => {
                setCopiedKey((curr) => (curr === key ? '' : curr));
            }, 1800);
        } catch (err) {
            toaster.create({ title: 'Copy Failed', description: 'Unable to access clipboard.', type: 'error' });
        }
    };

    const handleDownloadPdf = async () => {
        setDownloadingPdf(true);
        try {
            const params = buildQueryParams(appliedFilters, 1);
            delete params.page;
            delete params.per_page;

            const response = await financeApi.downloadLedgerPdf(params);
            const blob = new Blob([response.data], { type: 'application/pdf' });

            let filename = `MigratePay-Statement-${new Date().toISOString().slice(0, 10)}.pdf`;
            const disposition = response.headers?.['content-disposition'];
            if (disposition) {
                const match = disposition.match(/filename="?([^";]+)"?/i);
                if (match && match[1]) {
                    filename = match[1];
                }
            }

            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', filename);
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);

            toaster.create({
                title: 'Statement Downloaded',
                description: `Saved official A4 PDF statement (${filename}).`,
                type: 'success',
            });
        } catch (err) {
            toaster.create({
                title: 'Statement Download Failed',
                description: err?.message || 'Unable to generate PDF statement right now.',
                type: 'error',
            });
        } finally {
            setDownloadingPdf(false);
        }
    };

    const ov = ledgerData.overview || {};
    const counts = ledgerData.counts || {};
    const rows = ledgerData.transactions || [];
    const pag = ledgerData.pagination || { total: 0, current_page: 1, last_page: 1, from: 0, to: 0 };
    const accountId = ledgerData.account?.account_id || user?.user_id_string || `USR-${user?.id || ''}`;

    const formatDateTime = (iso) => {
        if (!iso) return 'N/A';
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return String(iso);
        return d.toLocaleString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
        });
    };

    const pageNumbers = (() => {
        const totalPages = pag.last_page || 1;
        const curr = pag.current_page || 1;
        const maxButtons = 5;
        let start = Math.max(1, curr - 2);
        let end = Math.min(totalPages, start + maxButtons - 1);
        start = Math.max(1, end - maxButtons + 1);
        const list = [];
        for (let i = start; i <= end; i++) list.push(i);
        return list;
    })();

    return (
        <VStack align="stretch" gap={5} maxW="100%" overflowX="hidden">
            {/* 1. APPROVED FINANCIAL OVERVIEW TOP BANNER */}
            <Box
                position="relative"
                overflow="hidden"
                borderRadius="2xl"
                bg="linear-gradient(125deg, #071B4E 0%, #103A96 42%, #0EA5E9 78%, #10B981 100%)"
                color="white"
                px={{ base: 5, md: 8 }}
                py={{ base: 5, md: 6 }}
                boxShadow="0 14px 34px rgba(10, 27, 78, 0.22)"
            >
                {/* Decorative Layered Vector Curves */}
                <Box
                    position="absolute"
                    inset={0}
                    pointerEvents="none"
                    aria-hidden="true"
                    overflow="hidden"
                >
                    <svg width="100%" height="100%" viewBox="0 0 1000 220" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0 }}>
                        <path
                            d="M 380,220 C 520,120 690,40 1000,15 L 1000,220 Z"
                            fill="#FFFFFF"
                            fillOpacity="0.06"
                        />
                        <path
                            d="M 520,220 C 660,130 810,75 1000,62 L 1000,220 Z"
                            fill="#34D399"
                            fillOpacity="0.14"
                        />
                        <circle cx="780" cy="48" r="110" fill="#60A5FA" fillOpacity="0.08" />
                    </svg>
                </Box>

                <Flex
                    position="relative"
                    zIndex={2}
                    direction={{ base: 'column', md: 'row' }}
                    align={{ base: 'flex-start', md: 'center' }}
                    justify="space-between"
                    gap={4}
                >
                    <Box maxW={{ base: '100%', md: '62%' }}>
                        <HStack gap={2.5} mb={2} flexWrap="wrap">
                            <Badge
                                bg="rgba(255,255,255,0.16)"
                                color="#E0F2FE"
                                px={2.5}
                                py={0.5}
                                borderRadius="full"
                                fontSize="2xs"
                                fontWeight="700"
                                borderWidth="1px"
                                borderColor="rgba(255,255,255,0.24)"
                            >
                                Statement History &bull; {ledgerData.date_window?.label || 'All Time'}
                            </Badge>

                            <Button
                                type="button"
                                size="2xs"
                                variant="ghost"
                                bg="rgba(255,255,255,0.12)"
                                color="white"
                                _hover={{ bg: 'rgba(255,255,255,0.22)' }}
                                borderRadius="full"
                                px={2.5}
                                fontSize="2xs"
                                fontFamily="mono"
                                onClick={() => handleCopyText(accountId, 'banner-acct')}
                                title="Copy Account ID"
                            >
                                <Text as="span" mr={1}>ID: {accountId}</Text>
                                {copiedKey === 'banner-acct' ? (
                                    <Text as="span" color="#6EE7B7" fontWeight="800">Copied!</Text>
                                ) : (
                                    <CopyRefIcon size={11} color="#E0F2FE" />
                                )}
                            </Button>
                        </HStack>

                        <Heading
                            as="h1"
                            fontSize={{ base: '2xl', md: '3xl' }}
                            fontWeight="800"
                            letterSpacing="-0.02em"
                            lineHeight="1.15"
                            mb={1.5}
                        >
                            Your Financial Overview
                        </Heading>
                        <Text fontSize={{ base: 'xs', md: 'sm' }} color="whiteAlpha.900" fontWeight="500" maxW="520px">
                            Track your transactions and manage your finances securely.
                        </Text>
                    </Box>

                    {/* Right Side Approved 3D Wallet + Coins Illustration */}
                    <Flex
                        align="center"
                        justify={{ base: 'center', md: 'flex-end' }}
                        w={{ base: '100%', md: 'auto' }}
                    >
                        <BannerWalletArtwork />
                    </Flex>
                </Flex>
            </Box>

            {/* 2. FOUR PASTEL FINANCIAL OVERVIEW CARDS */}
            <Grid templateColumns={{ base: '1fr', sm: 'repeat(2, 1fr)', xl: 'repeat(4, 1fr)' }} gap={4}>
                {/* Available Balance */}
                <Box
                    bg="linear-gradient(135deg, #FFFFFF 0%, #EEF0FF 100%)"
                    borderWidth="1px"
                    borderColor="#D9DDFD"
                    borderRadius="2xl"
                    p={5}
                    transition="all 0.2s ease"
                    _hover={{ transform: 'translateY(-2px)', boxShadow: '0 10px 24px rgba(79, 70, 229, 0.12)' }}
                >
                    <Flex justify="space-between" align="flex-start" mb={3}>
                        <Flex w="42px" h="42px" borderRadius="full" bg="#4F46E5" color="white" align="center" justify="center" boxShadow="0 6px 14px rgba(79, 70, 229, 0.28)">
                            <ScaleBalanceIcon size={20} color="white" />
                        </Flex>
                        <Badge bg="white" color="#4338CA" borderWidth="1px" borderColor="#C7D2FE" borderRadius="full" px={2.5} py={0.5} fontSize="2xs" fontWeight="700">
                            Available
                        </Badge>
                    </Flex>
                    <Text fontSize="xs" fontWeight="700" color="#475569" mb={0.5}>
                        Current Balance
                    </Text>
                    <Text fontSize={{ base: 'xl', md: '2xl' }} fontWeight="800" color="#0A1128" letterSpacing="-0.02em">
                        {authService.formatCurrency(ov.available_balance, currency)}
                    </Text>
                    <Text fontSize="2xs" color="#64748B" mt={1}>
                        Authoritative wallet balance in MySQL ledger
                    </Text>
                </Box>

                {/* Total Deposits / Credits */}
                <Box
                    bg="linear-gradient(135deg, #FFFFFF 0%, #EAF3FF 100%)"
                    borderWidth="1px"
                    borderColor="#C7E0FE"
                    borderRadius="2xl"
                    p={5}
                    transition="all 0.2s ease"
                    _hover={{ transform: 'translateY(-2px)', boxShadow: '0 10px 24px rgba(23, 105, 255, 0.12)' }}
                >
                    <Flex justify="space-between" align="flex-start" mb={3}>
                        <Flex w="42px" h="42px" borderRadius="full" bg="#1769FF" color="white" align="center" justify="center" boxShadow="0 6px 14px rgba(23, 105, 255, 0.28)">
                            <DepositIcon size={20} color="white" />
                        </Flex>
                        <Badge bg="white" color="#1D4ED8" borderWidth="1px" borderColor="#BFDBFE" borderRadius="full" px={2.5} py={0.5} fontSize="2xs" fontWeight="700">
                            Credits
                        </Badge>
                    </Flex>
                    <Text fontSize="xs" fontWeight="700" color="#475569" mb={0.5}>
                        Total Deposits / Credits
                    </Text>
                    <Text fontSize={{ base: 'xl', md: '2xl' }} fontWeight="800" color="#0A1128" letterSpacing="-0.02em">
                        {authService.formatCurrency(ov.total_credits, currency)}
                    </Text>
                    <Text fontSize="2xs" color="#64748B" mt={1}>
                        Deposits: {authService.formatCurrency(ov.total_deposits, currency)}
                    </Text>
                </Box>

                {/* Total Withdrawals / Debits */}
                <Box
                    bg="linear-gradient(135deg, #FFFFFF 0%, #E7FBF1 100%)"
                    borderWidth="1px"
                    borderColor="#B8EED3"
                    borderRadius="2xl"
                    p={5}
                    transition="all 0.2s ease"
                    _hover={{ transform: 'translateY(-2px)', boxShadow: '0 10px 24px rgba(16, 185, 129, 0.12)' }}
                >
                    <Flex justify="space-between" align="flex-start" mb={3}>
                        <Flex w="42px" h="42px" borderRadius="full" bg="#10B981" color="white" align="center" justify="center" boxShadow="0 6px 14px rgba(16, 185, 129, 0.28)">
                            <WithdrawalIcon size={20} color="white" />
                        </Flex>
                        <Badge bg="white" color="#047857" borderWidth="1px" borderColor="#A7F3D0" borderRadius="full" px={2.5} py={0.5} fontSize="2xs" fontWeight="700">
                            Debits
                        </Badge>
                    </Flex>
                    <Text fontSize="xs" fontWeight="700" color="#475569" mb={0.5}>
                        Total Withdrawals / Debits
                    </Text>
                    <Text fontSize={{ base: 'xl', md: '2xl' }} fontWeight="800" color="#0A1128" letterSpacing="-0.02em">
                        {authService.formatCurrency(ov.total_debits, currency)}
                    </Text>
                    <Text fontSize="2xs" color="#64748B" mt={1}>
                        Withdrawals: {authService.formatCurrency(ov.total_withdrawals, currency)}
                    </Text>
                </Box>

                {/* Total Transaction Volume */}
                <Box
                    bg="linear-gradient(135deg, #FFFFFF 0%, #FFF4E5 100%)"
                    borderWidth="1px"
                    borderColor="#FDE0B6"
                    borderRadius="2xl"
                    p={5}
                    transition="all 0.2s ease"
                    _hover={{ transform: 'translateY(-2px)', boxShadow: '0 10px 24px rgba(245, 158, 11, 0.12)' }}
                >
                    <Flex justify="space-between" align="flex-start" mb={3}>
                        <Flex w="42px" h="42px" borderRadius="full" bg="#F59E0B" color="white" align="center" justify="center" boxShadow="0 6px 14px rgba(245, 158, 11, 0.28)">
                            <DocumentVolumeIcon size={20} color="white" />
                        </Flex>
                        <Badge bg="white" color="#B45309" borderWidth="1px" borderColor="#FDE68A" borderRadius="full" px={2.5} py={0.5} fontSize="2xs" fontWeight="700">
                            {ov.total_transactions ?? 0} Records
                        </Badge>
                    </Flex>
                    <Text fontSize="xs" fontWeight="700" color="#475569" mb={0.5}>
                        Transaction Volume
                    </Text>
                    <Text fontSize={{ base: 'xl', md: '2xl' }} fontWeight="800" color="#0A1128" letterSpacing="-0.02em">
                        {authService.formatCurrency(ov.total_volume, currency)}
                    </Text>
                    <Text fontSize="2xs" color="#64748B" mt={1}>
                        Combined posted credits &amp; debits
                    </Text>
                </Box>
            </Grid>

            {/* 3. TRANSACTION FILTERS CARD */}
            <Box
                as="form"
                onSubmit={handleApplyFilters}
                bg="white"
                borderRadius="2xl"
                borderWidth="1px"
                borderColor="#E2E8F0"
                p={{ base: 4, md: 6 }}
                boxShadow="0 4px 18px rgba(10, 17, 40, 0.04)"
            >
                <Flex justify="space-between" align="center" mb={4} flexWrap="wrap" gap={2}>
                    <HStack gap={2}>
                        <FunnelIcon size={17} color="#0A1128" />
                        <Heading fontSize="md" fontWeight="800" color="#0A1128">
                            Filter Transactions
                        </Heading>
                    </HStack>

                    <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        color="#1769FF"
                        fontWeight="700"
                        _hover={{ bg: '#EFF6FF' }}
                        onClick={handleResetFilters}
                    >
                        <ResetIcon size={13} color="#1769FF" />
                        <Text as="span" ml={1.5}>Reset Filters</Text>
                    </Button>
                </Flex>

                <Grid templateColumns={{ base: '1fr', md: 'repeat(2, 1fr)', xl: 'repeat(4, 1fr)' }} gap={3.5} mb={3.5}>
                    <Box>
                        <Text fontSize="xs" fontWeight="700" color="#475569" mb={1}>Transaction Type</Text>
                        <select
                            aria-label="Transaction Type"
                            value={draftFilters.category}
                            onChange={(e) => setDraftFilters({ ...draftFilters, category: e.target.value })}
                            style={{
                                width: '100%',
                                height: '38px',
                                borderRadius: '10px',
                                border: '1px solid #CBD5E1',
                                padding: '0 10px',
                                fontSize: '13px',
                                fontWeight: '600',
                                color: '#0A1128',
                                backgroundColor: 'white',
                            }}
                        >
                            <option value="all">All Transactions</option>
                            <option value="deposits">Deposits</option>
                            <option value="withdrawals">Withdrawals</option>
                            <option value="escrow">Escrow Deals &amp; Releases</option>
                            <option value="fees">Fee-Bearing Transactions</option>
                            <option value="credits">All Credits (+)</option>
                            <option value="debits">All Debits (-)</option>
                        </select>
                    </Box>

                    <Box>
                        <Text fontSize="xs" fontWeight="700" color="#475569" mb={1}>Status</Text>
                        <select
                            aria-label="Transaction Status"
                            value={draftFilters.status}
                            onChange={(e) => setDraftFilters({ ...draftFilters, status: e.target.value })}
                            style={{
                                width: '100%',
                                height: '38px',
                                borderRadius: '10px',
                                border: '1px solid #CBD5E1',
                                padding: '0 10px',
                                fontSize: '13px',
                                fontWeight: '600',
                                color: '#0A1128',
                                backgroundColor: 'white',
                            }}
                        >
                            <option value="all">All Status</option>
                            <option value="completed">Completed</option>
                            <option value="pending">Pending</option>
                            <option value="failed">Failed</option>
                            <option value="reversed">Reversed</option>
                        </select>
                    </Box>

                    <Box>
                        <Text fontSize="xs" fontWeight="700" color="#475569" mb={1}>Date Range</Text>
                        <select
                            aria-label="Date Range"
                            value={draftFilters.date_preset}
                            onChange={(e) => setDraftFilters({ ...draftFilters, date_preset: e.target.value })}
                            style={{
                                width: '100%',
                                height: '38px',
                                borderRadius: '10px',
                                border: '1px solid #CBD5E1',
                                padding: '0 10px',
                                fontSize: '13px',
                                fontWeight: '600',
                                color: '#0A1128',
                                backgroundColor: 'white',
                            }}
                        >
                            <option value="all">All Time</option>
                            <option value="7d">Last 7 Days</option>
                            <option value="30d">Last 30 Days</option>
                            <option value="90d">Last 90 Days</option>
                            <option value="this_month">This Month</option>
                            <option value="custom">Custom Dates</option>
                        </select>
                    </Box>

                    <Box>
                        <Text fontSize="xs" fontWeight="700" color="#475569" mb={1}>Reference ID or Keywords</Text>
                        <Flex
                            align="center"
                            borderWidth="1px"
                            borderColor="#CBD5E1"
                            borderRadius="10px"
                            px={3}
                            h="38px"
                            bg="white"
                        >
                            <Input
                                border="none"
                                outline="none"
                                px={0}
                                h="34px"
                                fontSize="xs"
                                placeholder="Search by Reference ID..."
                                value={draftFilters.search}
                                onChange={(e) => setDraftFilters({ ...draftFilters, search: e.target.value })}
                            />
                            <SearchIcon size={15} color="#64748B" />
                        </Flex>
                    </Box>
                </Grid>

                {draftFilters.date_preset === 'custom' && (
                    <Grid templateColumns={{ base: '1fr', sm: '1fr 1fr' }} gap={3.5} mb={3.5}>
                        <Box>
                            <Text fontSize="xs" fontWeight="700" color="#475569" mb={1}>From Date</Text>
                            <Input
                                type="date"
                                size="sm"
                                borderRadius="10px"
                                borderColor="#CBD5E1"
                                value={draftFilters.date_from}
                                onChange={(e) => setDraftFilters({ ...draftFilters, date_from: e.target.value })}
                            />
                        </Box>
                        <Box>
                            <Text fontSize="xs" fontWeight="700" color="#475569" mb={1}>To Date</Text>
                            <Input
                                type="date"
                                size="sm"
                                borderRadius="10px"
                                borderColor="#CBD5E1"
                                value={draftFilters.date_to}
                                onChange={(e) => setDraftFilters({ ...draftFilters, date_to: e.target.value })}
                            />
                        </Box>
                    </Grid>
                )}

                <Flex
                    direction={{ base: 'column', md: 'row' }}
                    align={{ base: 'stretch', md: 'flex-end' }}
                    justify="space-between"
                    gap={3.5}
                >
                    <Box w={{ base: '100%', md: '360px' }}>
                        <Text fontSize="xs" fontWeight="700" color="#475569" mb={1}>Amount Range ({currency})</Text>
                        <HStack gap={2}>
                            <Input
                                type="number"
                                min="0"
                                step="0.01"
                                size="sm"
                                borderRadius="10px"
                                borderColor="#CBD5E1"
                                placeholder="Min"
                                value={draftFilters.min_amount}
                                onChange={(e) => setDraftFilters({ ...draftFilters, min_amount: e.target.value })}
                            />
                            <Text color="#94A3B8" fontWeight="700">&ndash;</Text>
                            <Input
                                type="number"
                                min="0"
                                step="0.01"
                                size="sm"
                                borderRadius="10px"
                                borderColor="#CBD5E1"
                                placeholder="Max"
                                value={draftFilters.max_amount}
                                onChange={(e) => setDraftFilters({ ...draftFilters, max_amount: e.target.value })}
                            />
                        </HStack>
                    </Box>

                    <Button
                        type="submit"
                        size="sm"
                        bg="linear-gradient(135deg, #0D9488 0%, #047857 100%)"
                        color="white"
                        _hover={{ opacity: 0.92 }}
                        borderRadius="xl"
                        px={6}
                        h="38px"
                        fontWeight="700"
                        loading={loading}
                    >
                        <FunnelIcon size={14} color="white" />
                        <Text as="span" ml={2}>Apply Filters</Text>
                    </Button>
                </Flex>
            </Box>

            {/* 4. PROFESSIONAL TRANSACTION LEDGER TABLE CARD */}
            <Box
                bg="white"
                borderRadius="2xl"
                borderWidth="1px"
                borderColor="#E2E8F0"
                p={{ base: 4, md: 6 }}
                boxShadow="0 4px 18px rgba(10, 17, 40, 0.04)"
            >
                {/* Category Pill Tabs + Download Official PDF Statement */}
                <Flex
                    direction={{ base: 'column', lg: 'row' }}
                    justify="space-between"
                    align={{ base: 'stretch', lg: 'center' }}
                    gap={3}
                    mb={4}
                >
                    <HStack gap={2} flexWrap="wrap">
                        {[
                            { id: 'all', label: 'All Transactions', count: counts.all ?? 0 },
                            { id: 'deposits', label: 'Deposits', count: counts.deposits ?? 0 },
                            { id: 'withdrawals', label: 'Withdrawals', count: counts.withdrawals ?? 0 },
                            { id: 'escrow', label: 'Escrow', count: counts.escrow ?? 0 },
                            { id: 'fees', label: 'Fees', count: counts.fees ?? 0 },
                        ].map((tab) => {
                            const active = appliedFilters.category === tab.id;
                            return (
                                <Button
                                    key={tab.id}
                                    type="button"
                                    size="xs"
                                    borderRadius="full"
                                    px={3.5}
                                    h="32px"
                                    fontWeight="700"
                                    bg={active ? 'linear-gradient(135deg, #0A2463 0%, #059669 100%)' : '#F1F5F9'}
                                    color={active ? 'white' : '#334155'}
                                    _hover={{ bg: active ? 'linear-gradient(135deg, #0A2463 0%, #059669 100%)' : '#E2E8F0' }}
                                    onClick={() => handleTabSelect(tab.id)}
                                >
                                    <Text as="span">{tab.label}</Text>
                                    <Badge
                                        ml={1.5}
                                        bg={active ? 'whiteAlpha.250' : 'white'}
                                        color={active ? 'white' : '#0A1128'}
                                        borderRadius="full"
                                        px={1.5}
                                        fontSize="2xs"
                                    >
                                        {tab.count}
                                    </Badge>
                                </Button>
                            );
                        })}
                    </HStack>

                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        borderColor="#CBD5E1"
                        bg="#F8FAFC"
                        color="#0A1128"
                        _hover={{ bg: '#EFF6FF', borderColor: '#1769FF', color: '#1769FF' }}
                        borderRadius="xl"
                        px={4}
                        fontWeight="700"
                        loading={downloadingPdf}
                        onClick={handleDownloadPdf}
                    >
                        <DownloadDocIcon size={15} />
                        <Text as="span" ml={2}>Download Statement (PDF)</Text>
                    </Button>
                </Flex>

                {errorMsg ? (
                    <Box bg="#FEF2F2" borderWidth="1px" borderColor="#FECACA" borderRadius="xl" p={5} textAlign="center">
                        <HStack justify="center" gap={2} mb={1} color="#B91C1C">
                            <AlertCircleIcon size={18} color="#B91C1C" />
                            <Text fontSize="sm" fontWeight="800">Unable to load ledger</Text>
                        </HStack>
                        <Text fontSize="xs" color="#DC2626" mb={3}>{errorMsg}</Text>
                        <Button size="xs" bg="#DC2626" color="white" onClick={() => fetchLedger(appliedFilters, page)}>
                            Retry Loading
                        </Button>
                    </Box>
                ) : loading ? (
                    <Flex justify="center" align="center" minH="240px">
                        <VStack gap={3}>
                            <Spinner size="lg" color="#1769FF" />
                            <Text fontSize="xs" color="#64748B" fontWeight="600">
                                Loading authoritative MySQL ledger...
                            </Text>
                        </VStack>
                    </Flex>
                ) : rows.length === 0 ? (
                    <Box bg="#F8FAFC" borderRadius="2xl" borderWidth="1px" borderColor="#E2E8F0" py={12} px={4} textAlign="center">
                        <Flex w="52px" h="52px" borderRadius="2xl" bg="#EFF6FF" color="#1769FF" align="center" justify="center" mx="auto" mb={3}>
                            <WalletIcon size={24} color="#1769FF" />
                        </Flex>
                        <Heading fontSize="md" fontWeight="800" color="#0A1128" mb={1}>
                            No matching financial records found
                        </Heading>
                        <Text fontSize="xs" color="#64748B" maxW="420px" mx="auto" mb={4}>
                            {counts.all === 0
                                ? 'Your financial ledger is currently empty. Deposits, escrow releases, and withdrawals will automatically record here.'
                                : 'No transactions matched your active filters. Try clearing or adjusting your filter criteria.'}
                        </Text>
                        {counts.all > 0 && (
                            <Button size="xs" bg="#0A1128" color="white" borderRadius="xl" px={4} onClick={handleResetFilters}>
                                Reset All Filters
                            </Button>
                        )}
                    </Box>
                ) : (
                    <>
                        {/* Desktop & Tablet Responsive Table */}
                        <Box overflowX="auto">
                            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '820px' }}>
                                <thead>
                                    <tr style={{ borderBottom: '2px solid #E2E8F0', backgroundColor: '#F8FAFC', textAlign: 'left' }}>
                                        <th style={{ padding: '11px 12px', fontSize: '12px', fontWeight: 700, color: '#475569' }}>Date &amp; Time</th>
                                        <th style={{ padding: '11px 12px', fontSize: '12px', fontWeight: 700, color: '#475569' }}>Description</th>
                                        <th style={{ padding: '11px 12px', fontSize: '12px', fontWeight: 700, color: '#475569' }}>Reference ID</th>
                                        <th style={{ padding: '11px 12px', fontSize: '12px', fontWeight: 700, color: '#475569', textAlign: 'right' }}>Debit</th>
                                        <th style={{ padding: '11px 12px', fontSize: '12px', fontWeight: 700, color: '#475569', textAlign: 'right' }}>Credit</th>
                                        <th style={{ padding: '11px 12px', fontSize: '12px', fontWeight: 700, color: '#475569', textAlign: 'right' }}>Balance</th>
                                        <th style={{ padding: '11px 12px', fontSize: '12px', fontWeight: 700, color: '#475569', textAlign: 'center' }}>Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.map((row) => {
                                        const catVis = getCategoryVisual(row);
                                        const pill = getStatusPill(row.status);
                                        const isCopied = copiedKey === row.id;

                                        return (
                                            <tr
                                                key={row.id}
                                                style={{
                                                    borderBottom: '1px solid #F1F5F9',
                                                    transition: 'background-color 0.15s ease',
                                                }}
                                            >
                                                <td style={{ padding: '12px', fontSize: '12.5px', color: '#334155', whiteSpace: 'nowrap' }}>
                                                    {formatDateTime(row.date)}
                                                </td>
                                                <td style={{ padding: '12px' }}>
                                                    <HStack gap={2.5} align="flex-start">
                                                        <Flex
                                                            w="28px"
                                                            h="28px"
                                                            borderRadius="full"
                                                            bg={catVis.bg}
                                                            color={catVis.color}
                                                            align="center"
                                                            justify="center"
                                                            fontWeight="800"
                                                            fontSize="12px"
                                                            flexShrink={0}
                                                            mt="1px"
                                                        >
                                                            {catVis.symbol}
                                                        </Flex>
                                                        <Box>
                                                            <Text fontSize="xs" fontWeight="700" color="#0A1128" lineHeight="1.35">
                                                                {row.description}
                                                            </Text>
                                                            {row.subtext && (
                                                                <Text fontSize="2xs" color="#64748B" mt={0.5}>
                                                                    {row.subtext}
                                                                </Text>
                                                            )}
                                                        </Box>
                                                    </HStack>
                                                </td>
                                                <td style={{ padding: '12px', whiteSpace: 'nowrap' }}>
                                                    <HStack gap={1.5} display="inline-flex">
                                                        <Text
                                                            as="span"
                                                            fontFamily="mono"
                                                            fontSize="xs"
                                                            fontWeight="700"
                                                            color="#0A2463"
                                                        >
                                                            {row.reference}
                                                        </Text>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleCopyText(row.reference, row.id)}
                                                            title={isCopied ? 'Copied!' : 'Copy reference'}
                                                            aria-label={`Copy reference ${row.reference}`}
                                                            style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: '3px',
                                                                padding: '3px 6px',
                                                                borderRadius: '6px',
                                                                border: isCopied ? '1px solid #A7F3D0' : '1px solid #E2E8F0',
                                                                background: isCopied ? '#ECFDF5' : '#F8FAFC',
                                                                color: isCopied ? '#047857' : '#64748B',
                                                                cursor: 'pointer',
                                                                fontSize: '10px',
                                                                fontWeight: 700,
                                                            }}
                                                        >
                                                            <CopyRefIcon size={12} color={isCopied ? '#047857' : '#64748B'} />
                                                            {isCopied && <span>Copied!</span>}
                                                        </button>
                                                    </HStack>
                                                </td>
                                                <td style={{ padding: '12px', textAlign: 'right', whiteSpace: 'nowrap', fontSize: '13px', fontWeight: 700, color: row.debit !== null ? '#DC2626' : '#94A3B8' }}>
                                                    {row.debit !== null ? authService.formatCurrency(row.debit, currency) : '—'}
                                                </td>
                                                <td style={{ padding: '12px', textAlign: 'right', whiteSpace: 'nowrap', fontSize: '13px', fontWeight: 700, color: row.credit !== null ? '#059669' : '#94A3B8' }}>
                                                    {row.credit !== null ? authService.formatCurrency(row.credit, currency) : '—'}
                                                </td>
                                                <td style={{ padding: '12px', textAlign: 'right', whiteSpace: 'nowrap', fontSize: '13px', fontWeight: 800, color: row.balance !== null ? '#0A1128' : '#94A3B8' }}>
                                                    {row.balance !== null ? authService.formatCurrency(row.balance, currency) : '—'}
                                                </td>
                                                <td style={{ padding: '12px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                                                    <Badge
                                                        bg={pill.bg}
                                                        color={pill.color}
                                                        borderWidth="1px"
                                                        borderColor={pill.border}
                                                        borderRadius="full"
                                                        px={2.5}
                                                        py={0.5}
                                                        fontSize="2xs"
                                                        fontWeight="700"
                                                    >
                                                        {pill.label}
                                                    </Badge>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </Box>

                        {/* Pagination Bar */}
                        <Flex
                            justify="space-between"
                            align={{ base: 'flex-start', sm: 'center' }}
                            direction={{ base: 'column', sm: 'row' }}
                            gap={3}
                            pt={4}
                            mt={2}
                            borderTopWidth="1px"
                            borderColor="#F1F5F9"
                        >
                            <Text fontSize="xs" color="#64748B" fontWeight="600">
                                Showing {pag.from} to {pag.to} of {pag.total} transactions
                            </Text>

                            <HStack gap={1.5}>
                                <Button
                                    size="xs"
                                    variant="outline"
                                    borderRadius="lg"
                                    disabled={pag.current_page <= 1}
                                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                                    aria-label="Previous page"
                                >
                                    <ChevronLeftSvg size={14} />
                                </Button>

                                {pageNumbers.map((num) => (
                                    <Button
                                        key={num}
                                        size="xs"
                                        borderRadius="lg"
                                        bg={num === pag.current_page ? '#0A1128' : 'white'}
                                        color={num === pag.current_page ? 'white' : '#334155'}
                                        borderWidth="1px"
                                        borderColor={num === pag.current_page ? '#0A1128' : '#E2E8F0'}
                                        fontWeight="700"
                                        onClick={() => setPage(num)}
                                    >
                                        {num}
                                    </Button>
                                ))}

                                <Button
                                    size="xs"
                                    variant="outline"
                                    borderRadius="lg"
                                    disabled={pag.current_page >= pag.last_page}
                                    onClick={() => setPage((p) => Math.min(pag.last_page, p + 1))}
                                    aria-label="Next page"
                                >
                                    <ChevronRightIcon size={14} />
                                </Button>
                            </HStack>
                        </Flex>
                    </>
                )}
            </Box>

            {/* 5. SECURITY TRUST FOOTER */}
            <Flex
                bg="linear-gradient(135deg, #ECFDF5 0%, #F0FDF4 100%)"
                borderWidth="1px"
                borderColor="#A7F3D0"
                borderRadius="2xl"
                px={{ base: 4, md: 6 }}
                py={4}
                justify="space-between"
                align={{ base: 'flex-start', md: 'center' }}
                direction={{ base: 'column', md: 'row' }}
                gap={3}
            >
                <HStack gap={3}>
                    <Flex w="38px" h="38px" borderRadius="full" bg="#10B981" color="white" align="center" justify="center" flexShrink={0}>
                        <SecurityIcon size={18} color="white" />
                    </Flex>
                    <Box>
                        <Text fontSize="sm" fontWeight="800" color="#0A1128">
                            Your Financial Data is Secure
                        </Text>
                        <Text fontSize="xs" color="#475569">
                            All transactions are protected with industry-standard security measures and immutable ledger reconciliation.
                        </Text>
                    </Box>
                </HStack>

                <HStack bg="white" px={3.5} py={1.5} borderRadius="xl" borderWidth="1px" borderColor="#CBD5E1" flexShrink={0} gap={2}>
                    <Flex w="20px" h="20px" borderRadius="md" bg="#1769FF" color="white" align="center" justify="center" fontSize="11px" fontWeight="900">
                        M
                    </Flex>
                    <Text fontSize="xs" color="#475569" fontWeight="600">
                        Powered by <strong style={{ color: '#0A2463' }}>MigratePay</strong>
                    </Text>
                </HStack>
            </Flex>
        </VStack>
    );
};

export default ActivityModule;
