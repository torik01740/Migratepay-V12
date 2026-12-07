import React, { useState, useEffect } from 'react';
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
    Spinner,
} from '@chakra-ui/react';
import { useAuth } from '../../../hooks/useAuth';
import { financeApi } from '../../../services/dashboardApi';
import authService from '../../../services/auth';
import { EmptyState } from '../../../components/common/EmptyState';
import { toaster } from '../../../components/feedback/toaster';
import {
    DepositIcon,
    WalletIcon,
    CheckCircleIcon,
    SecurityIcon,
} from '../../../components/common/Icons';

// Explicit local SVG icon components (Chakra UI v3 compatible, guaranteed visible SVGs)
const StarIcon = ({ size = 22, color = '#7C3AED' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={color} stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'inline-block', flexShrink: 0 }}>
        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
);

const BankIcon = ({ size = 22, color = '#1D4ED8' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'inline-block', flexShrink: 0 }}>
        <path d="M3 21h18" />
        <path d="M3 10h18" />
        <path d="M5 6l7-3 7 3" />
        <path d="M4 10v11" />
        <path d="M20 10v11" />
        <path d="M8 14v3" />
        <path d="M12 14v3" />
        <path d="M16 14v3" />
    </svg>
);

const RocketMethodIcon = ({ size = 22, color = '#7C3AED' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'inline-block', flexShrink: 0 }}>
        <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" />
        <path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" />
        <path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0" />
        <path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" />
    </svg>
);

const HashIcon = ({ size = 16, color = '#64748B' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'inline-block', flexShrink: 0 }}>
        <line x1="4" y1="9" x2="20" y2="9" />
        <line x1="4" y1="15" x2="20" y2="15" />
        <line x1="10" y1="3" x2="8" y2="21" />
        <line x1="16" y1="3" x2="14" y2="21" />
    </svg>
);

const PaperclipIcon = ({ size = 16, color = '#64748B' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'inline-block', flexShrink: 0 }}>
        <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" />
    </svg>
);

const PhoneIcon = ({ size = 16, color = '#64748B' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'inline-block', flexShrink: 0 }}>
        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
);

const SendIcon = ({ size = 17, color = 'currentColor' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'inline-block', flexShrink: 0 }}>
        <line x1="22" y1="2" x2="11" y2="13" />
        <polygon points="22 2 15 22 11 13 2 9 22 2" />
    </svg>
);

const ArrowRightIcon = ({ size = 16, color = 'currentColor' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'inline-block', flexShrink: 0 }}>
        <line x1="5" y1="12" x2="19" y2="12" />
        <polyline points="12 5 19 12 12 19" />
    </svg>
);

const HeroWalletIllustration = () => (
    <svg width="78" height="72" viewBox="0 0 88 80" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
        <circle cx="64" cy="20" r="10" fill="#FBBF24" />
        <circle cx="64" cy="20" r="6" fill="#F59E0B" />
        <circle cx="75" cy="36" r="7" fill="#FCD34D" />
        <rect x="8" y="20" width="58" height="44" rx="12" fill="url(#heroWalletGrad)" />
        <path d="M14 20 L56 12 C60 11 64 14 64 18 L64 22 L14 22 Z" fill="#1E40AF" />
        <rect x="44" y="34" width="24" height="16" rx="6" fill="#60A5FA" />
        <circle cx="53" cy="42" r="3" fill="#FFFFFF" />
        <rect x="18" y="33" width="16" height="16" rx="4" fill="#FFFFFF" fillOpacity="0.2" />
        <text x="26" y="45" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="800" fontFamily="Inter, sans-serif">M</text>
        <defs>
            <linearGradient id="heroWalletGrad" x1="8" y1="20" x2="66" y2="64" gradientUnits="userSpaceOnUse">
                <stop stopColor="#2563EB" />
                <stop offset="1" stopColor="#1D4ED8" />
            </linearGradient>
        </defs>
    </svg>
);

const HeroShieldIllustration = () => (
    <svg width="108" height="92" viewBox="0 0 110 96" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
        <circle cx="56" cy="48" r="42" stroke="#93C5FD" strokeWidth="1" strokeOpacity="0.55" />
        <circle cx="56" cy="48" r="31" stroke="#60A5FA" strokeWidth="1" strokeDasharray="4 4" strokeOpacity="0.65" />
        <path
            d="M56 16 L80 26 V48 C80 64 69 75 56 81 C43 75 32 64 32 48 V26 L56 16 Z"
            fill="url(#heroShieldGrad)"
            stroke="#FFFFFF"
            strokeWidth="2"
        />
        <rect x="48" y="45" width="16" height="13" rx="3" fill="#FFFFFF" />
        <path d="M51 45 V40 A5 5 0 0 1 61 40 V45" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="56" cy="51.5" r="1.8" fill="#1D4ED8" />
        <defs>
            <linearGradient id="heroShieldGrad" x1="32" y1="16" x2="80" y2="81" gradientUnits="userSpaceOnUse">
                <stop stopColor="#60A5FA" />
                <stop offset="1" stopColor="#2563EB" />
            </linearGradient>
        </defs>
    </svg>
);

const BannerEscrowIllustration = () => (
    <svg width="96" height="84" viewBox="0 0 96 84" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
        <circle cx="72" cy="20" r="8" fill="#FBBF24" />
        <circle cx="80" cy="36" r="5.5" fill="#FDE047" />
        <rect x="16" y="24" width="54" height="40" rx="11" fill="#1E40AF" stroke="#60A5FA" strokeWidth="1.5" />
        <path d="M22 24 L60 16 C64 15 68 18 68 22 V25 H22 V24 Z" fill="#1D4ED8" />
        <rect x="48" y="37" width="24" height="14" rx="5" fill="#60A5FA" />
        <circle cx="56" cy="44" r="2.5" fill="#FFFFFF" />
        <path d="M30 44 L34 48 L42 39" stroke="#34D399" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);

const DEFAULT_GATEWAYS = [
    { id: 'bkash', name: 'bKash', number: '01700-000000', type: 'Personal' },
    { id: 'nagad', name: 'Nagad', number: '01800-000000', type: 'Merchant' },
    { id: 'rocket', name: 'Rocket', number: '01900-000000', type: 'Personal' },
    { id: 'bank', name: 'Bank Transfer', number: 'City Bank Ltd', type: 'Bank' },
];

const renderPaymentMethodVisual = (gw) => {
    if (gw?.logo_url) {
        return (
            <Flex
                w="36px"
                h="36px"
                borderRadius="lg"
                bg="white"
                borderWidth="1px"
                borderColor="#E2E8F0"
                align="center"
                justify="center"
                overflow="hidden"
                flexShrink={0}
            >
                <img
                    src={gw.logo_url}
                    alt={gw.name || 'Gateway'}
                    style={{ width: '28px', height: '28px', objectFit: 'contain' }}
                />
            </Flex>
        );
    }

    const key = `${gw.slug || ''} ${gw.id || ''} ${gw.name || ''} ${gw.title || ''}`.toLowerCase();

    if (key.includes('bkash')) {
        return (
            <Flex
                w="36px"
                h="36px"
                borderRadius="lg"
                bg="white"
                borderWidth="1px"
                borderColor="#FCE7F3"
                align="center"
                justify="center"
                overflow="hidden"
                flexShrink={0}
            >
                <img
                    src="/assets/images/bKash logo.jpg"
                    alt="bKash"
                    style={{ width: '28px', height: '28px', objectFit: 'contain' }}
                />
            </Flex>
        );
    }

    if (key.includes('nagad')) {
        return (
            <Flex
                w="36px"
                h="36px"
                borderRadius="lg"
                bg="white"
                borderWidth="1px"
                borderColor="#FFEDD5"
                align="center"
                justify="center"
                overflow="hidden"
                flexShrink={0}
            >
                <img
                    src="/assets/images/nagad logo.png"
                    alt="Nagad"
                    style={{ width: '28px', height: '28px', objectFit: 'contain' }}
                />
            </Flex>
        );
    }

    if (key.includes('rocket')) {
        return (
            <Flex
                w="36px"
                h="36px"
                borderRadius="lg"
                bg="#F5F3FF"
                borderWidth="1px"
                borderColor="#DDD6FE"
                align="center"
                justify="center"
                flexShrink={0}
            >
                <RocketMethodIcon size={20} color="#7C3AED" />
            </Flex>
        );
    }

    return (
        <Flex
            w="36px"
            h="36px"
            borderRadius="lg"
            bg="#EFF6FF"
            borderWidth="1px"
            borderColor="#DBEAFE"
            align="center"
            justify="center"
            flexShrink={0}
        >
            <BankIcon size={20} color="#1D4ED8" />
        </Flex>
    );
};

export const DepositModule = ({ onNavigate }) => {
    const { user, currency, refreshUser } = useAuth();
    const [deposits, setDeposits] = useState([]);
    const [gateways, setGateways] = useState([]);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [uploadingImage, setUploadingImage] = useState(false);

    // Form State (preserved verbatim)
    const [selectedGateway, setSelectedGateway] = useState(DEFAULT_GATEWAYS[0]);
    const [amount, setAmount] = useState('');
    const [trxId, setTrxId] = useState('');
    const [notes, setNotes] = useState('');
    const [screenshotFile, setScreenshotFile] = useState(null);
    const [screenshotPath, setScreenshotPath] = useState('');

    const loadData = async () => {
        try {
            const [depData, gwData] = await Promise.all([
                financeApi.getDeposits().catch(() => ({ deposits: [] })),
                financeApi.getGateways().catch(() => []),
            ]);

            if (depData.success) {
                setDeposits(depData.deposits || []);
            }
            if (Array.isArray(gwData)) {
                const active = gwData.filter((g) => g.isEnabled);
                setGateways(active);
                if (active.length > 0) {
                    setSelectedGateway(active[0]);
                    const visible = gwData
                        .filter((g) => g.is_active || g.isEnabled || g.status === 'active' || g.status === 'maintenance')
                        .sort((a, b) => (Number(a.display_order ?? 10) - Number(b.display_order ?? 10)));
                    setGateways(visible);
                    const firstUsable = visible.find((g) => g.status !== 'maintenance') || visible[0];
                    if (firstUsable) {
                        setSelectedGateway(firstUsable);
                    } else {
                        setSelectedGateway((prev) => prev || DEFAULT_GATEWAYS[0]);
                    }
                }
            }
        } catch (e) {
                console.error('Error loading deposit data:', e);
            } finally {
                setLoading(false);
            }
        };

        useEffect(() => {
            loadData();
        }, []);

        const handleScreenshotChange = async (e) => {
            const file = e.target.files[0];
            if (!file) return;

            setScreenshotFile(file);
            setUploadingImage(true);

            try {
                const formData = new FormData();
                formData.append('screenshot', file);

                const res = await financeApi.uploadScreenshot(formData);
                if (res.success && res.path) {
                    setScreenshotPath(res.path);
                    toaster.create({
                        title: 'Receipt Uploaded',
                        description: 'Screenshot stored securely in private vault.',
                        type: 'success',
                    });
                }
            } catch (err) {
                toaster.create({
                    title: 'Upload Failed',
                    description: err?.response?.data?.message || err.message || 'Error uploading receipt image.',
                    type: 'error',
                });
            } finally {
                setUploadingImage(false);
            }
        };

        const handleSubmit = async (e) => {
            e.preventDefault();
            if (submitting) return;

            const numAmount = parseFloat(amount) || 0;
            if (numAmount <= 0) {
                toaster.create({ title: 'Invalid Amount', description: 'Please specify a valid deposit amount.', type: 'error' });
                return;
            }
            if (!selectedGateway) {
                toaster.create({ title: 'Select Gateway', description: 'Please choose a deposit method.', type: 'error' });
                return;
            }
            if (selectedGateway.status === 'maintenance') {
                toaster.create({ title: 'Gateway Under Maintenance', description: selectedGateway.maintenance_message || `${selectedGateway.name} is temporarily unavailable.`, type: 'error' });
                return;
            }

            const minLim = parseFloat(selectedGateway.min_deposit || 0);
            const maxLim = parseFloat(selectedGateway.max_deposit || 0);
            if (minLim > 0 && numAmount < minLim) {
                toaster.create({ title: 'Below Minimum Limit', description: `Minimum deposit for ${selectedGateway.name} is ৳${minLim}.`, type: 'error' });
                return;
            }
            if (maxLim > 0 && numAmount > maxLim) {
                toaster.create({ title: 'Exceeds Maximum Limit', description: `Maximum deposit for ${selectedGateway.name} is ৳${maxLim}.`, type: 'error' });
                return;
            }

            setSubmitting(true);
            try {
                if (selectedGateway.is_automated) {
                    const res = await financeApi.initiateCheckout({
                        gateway: String(selectedGateway.slug || selectedGateway.id),
                        amount: numAmount,
                        purpose: 'deposit',
                    });
                    if (res?.success && res.checkout?.checkout_url) {
                        toaster.create({
                            title: 'Checkout Session Created',
                            description: `Reference ${res.checkout.payment_reference}. Redirecting to ${selectedGateway.name}...`,
                            type: 'success',
                        });
                        if (res.checkout.checkout_url.startsWith('http')) {
                            window.location.href = res.checkout.checkout_url;
                            return;
                        }
                    }
                    await Promise.all([refreshUser(), loadData()]);
                    return;
                }

                const proofParts = [
                    trxId.trim() ? `TrxID: ${trxId.trim().toUpperCase()}` : null,
                    notes.trim() || null,
                ].filter(Boolean);

                const payload = {
                    gateway: String(selectedGateway.id || selectedGateway.name),
                    gateway: String(selectedGateway.slug || selectedGateway.id || selectedGateway.name),
                    gateway_title: selectedGateway.name || selectedGateway.title,
                    amount: numAmount,
                    transaction_id: trxId.trim() || `MAN-${Date.now()}`,
                    proof_note: proofParts.join(' | ') || null,
                    screenshot_path: screenshotPath || null,
                    notes: notes.trim() || null,
                };

                const data = await financeApi.submitDeposit(payload);

                if (data.success) {
                    toaster.create({
                        title: 'Deposit Submitted!',
                        description: 'Our verification team has received your request and will approve it shortly.',
                        description: selectedGateway.confirmation_message || 'Our verification team has received your request and will approve it shortly.',
                        type: 'success',
                    });
                    setAmount('');
                    setTrxId('');
                    setNotes('');
                    setScreenshotFile(null);
                    setScreenshotPath('');
                    await Promise.all([refreshUser(), loadData()]);
                } else {
                    toaster.create({ title: 'Error', description: data.message || 'Deposit submission failed.', type: 'error' });
                }
            } catch (err) {
                toaster.create({
                    title: 'Deposit Error',
                    description: err?.response?.data?.message || err.message || 'Server error submitting deposit.',
                    type: 'error',
                });
            } finally {
                setSubmitting(false);
            }
        };

        const handleInitiateDealClick = () => {
            if (onNavigate && typeof window !== 'undefined' && window.location.origin === 'http://migratepay-v12.test') {
                onNavigate('CreateDeal');
            } else {
                window.location.href = 'http://migratepay-v12.test/dashboard/create-deal';
            }
        };

        const walletBalance = parseFloat(user?.wallet_balance || 0);
        const pendingDeposits = deposits.filter((d) => d.status === 'Pending' || d.status === 'pending');
        const totalDeposited = deposits
            .filter((d) => d.status === 'Approved' || d.status === 'approved')
            .reduce((sum, d) => sum + parseFloat(d.amount || 0), 0);

        const displayedGateways = gateways.length > 0 ? gateways : DEFAULT_GATEWAYS;

        const inputRowStyle = {
            display: 'flex',
            alignItems: 'center',
            width: '100%',
            backgroundColor: '#FFFFFF',
            border: '1px solid #CBD5E1',
            borderRadius: '12px',
            padding: '0 12px',
            minHeight: '46px',
            boxShadow: '0 1px 2px rgba(15, 23, 42, 0.03)',
        };

        const rawInputStyle = {
            width: '100%',
            border: 'none',
            outline: 'none',
            background: 'transparent',
            fontSize: '14px',
            color: '#0A1128',
            padding: '10px 0',
            fontFamily: 'inherit',
        };

        return (
            <Box maxW="100%" overflowX="hidden">
                {/* A. Hero Section — Add Balance to Wallet */}
                <Box
                    position="relative"
                    overflow="hidden"
                    borderRadius="2xl"
                    borderWidth="1px"
                    borderColor="#DBEAFE"
                    bg="linear-gradient(135deg, #EFF6FF 0%, #DCEBFF 48%, #EEF6FF 100%)"
                    px={{ base: 5, md: 7 }}
                    py={{ base: 5, md: 5 }}
                    mb={6}
                    boxShadow="0 6px 24px rgba(23, 105, 255, 0.08)"
                >
                    {/* Decorative translucent circles */}
                    <Box
                        position="absolute"
                        top="-35px"
                        left="24%"
                        w="140px"
                        h="140px"
                        borderRadius="full"
                        bg="whiteAlpha.400"
                        pointerEvents="none"
                    />
                    <Box
                        position="absolute"
                        bottom="-45px"
                        right="18%"
                        w="160px"
                        h="160px"
                        borderRadius="full"
                        bg="#BFDBFE"
                        opacity={0.35}
                        pointerEvents="none"
                    />

                    <Flex
                        align="center"
                        justify="space-between"
                        gap={{ base: 4, md: 6 }}
                        position="relative"
                        zIndex={1}
                    >
                        <Flex align="center" gap={{ base: 3.5, md: 5 }} minW={0}>
                            <Box display={{ base: 'none', sm: 'block' }}>
                                <HeroWalletIllustration />
                            </Box>
                            <Flex
                                display={{ base: 'flex', sm: 'none' }}
                                w="46px"
                                h="46px"
                                borderRadius="14px"
                                bg="#1769FF"
                                color="white"
                                align="center"
                                justify="center"
                                flexShrink={0}
                            >
                                <WalletIcon size={22} color="white" />
                            </Flex>
                            <Box minW={0}>
                                <Heading
                                    as="h1"
                                    fontSize={{ base: 'xl', md: '2xl' }}
                                    fontWeight="800"
                                    color="#0A1128"
                                    letterSpacing="-0.02em"
                                    lineHeight="1.2"
                                >
                                    Add Balance to Wallet
                                </Heading>
                                <Text fontSize={{ base: 'xs', md: 'sm' }} color="#475569" mt={1.5} maxW="560px">
                                    Instant or manual deposits via bKash, Nagad, Rocket, or direct Bank Transfer.
                                </Text>
                            </Box>
                        </Flex>

                        <Box display={{ base: 'none', md: 'block' }}>
                            <HeroShieldIllustration />
                        </Box>
                    </Flex>
                </Box>

                {/* B. Summary Cards Row */}
                <Grid templateColumns={{ base: '1fr', lg: 'repeat(3, 1fr)' }} gap={5} mb={6}>
                    {/* Card 1 — Current Wallet Balance (Blue-themed) */}
                    <Box
                        bg="linear-gradient(155deg, #FFFFFF 55%, #EFF6FF 100%)"
                        borderRadius="2xl"
                        borderWidth="1px"
                        borderColor="#E2E8F0"
                        boxShadow="0 4px 20px rgba(15, 23, 42, 0.04)"
                        p={5}
                        transition="all 0.2s ease"
                        _hover={{ boxShadow: '0 8px 24px rgba(23, 105, 255, 0.09)', transform: 'translateY(-1px)' }}
                    >
                        <HStack gap={4} align="center">
                            <Flex
                                w="48px"
                                h="48px"
                                borderRadius="xl"
                                bg="#DBEAFE"
                                color="#1D4ED8"
                                align="center"
                                justify="center"
                                flexShrink={0}
                            >
                                <WalletIcon size={22} color="#1D4ED8" />
                            </Flex>
                            <Box minW={0}>
                                <Text fontSize="xs" fontWeight="700" color="#64748B" textTransform="uppercase" letterSpacing="0.04em">
                                    Current Wallet Balance
                                </Text>
                                <Heading size="xl" fontWeight="800" color="#0A1128" mt={0.5} letterSpacing="-0.02em">
                                    {authService.formatCurrency(walletBalance, currency)}
                                </Heading>
                            </Box>
                        </HStack>
                        <HStack gap={1.5} mt={3.5} pt={3} borderTopWidth="1px" borderColor="#F1F5F9">
                            <CheckCircleIcon size={14} color="#10B981" />
                            <Text fontSize="xs" fontWeight="600" color="#475569">
                                Verified by MySQL Ledger
                            </Text>
                        </HStack>
                    </Box>

                    {/* Card 2 — Total Approved Deposits (Green-themed) */}
                    <Box
                        bg="linear-gradient(155deg, #FFFFFF 55%, #ECFDF5 100%)"
                        borderRadius="2xl"
                        borderWidth="1px"
                        borderColor="#E2E8F0"
                        boxShadow="0 4px 20px rgba(15, 23, 42, 0.04)"
                        p={5}
                        transition="all 0.2s ease"
                        _hover={{ boxShadow: '0 8px 24px rgba(16, 185, 129, 0.09)', transform: 'translateY(-1px)' }}
                    >
                        <HStack gap={4} align="center">
                            <Flex
                                w="48px"
                                h="48px"
                                borderRadius="xl"
                                bg="#D1FAE5"
                                color="#059669"
                                align="center"
                                justify="center"
                                flexShrink={0}
                            >
                                <DepositIcon size={22} color="#059669" />
                            </Flex>
                            <Box minW={0}>
                                <Text fontSize="xs" fontWeight="700" color="#64748B" textTransform="uppercase" letterSpacing="0.04em">
                                    Total Approved Deposits
                                </Text>
                                <Heading size="xl" fontWeight="800" color="#0A1128" mt={0.5} letterSpacing="-0.02em">
                                    {authService.formatCurrency(totalDeposited, currency)}
                                </Heading>
                            </Box>
                        </HStack>
                        <HStack gap={1.5} mt={3.5} pt={3} borderTopWidth="1px" borderColor="#F1F5F9">
                            <SecurityIcon size={14} color="#059669" />
                            <Text fontSize="xs" fontWeight="600" color="#475569">
                                Lifetime ledger credits
                            </Text>
                        </HStack>
                    </Box>

                    {/* Card 3 — Pending Reviews (Purple-themed) */}
                    <Box
                        bg="linear-gradient(155deg, #FFFFFF 55%, #F5F3FF 100%)"
                        borderRadius="2xl"
                        borderWidth="1px"
                        borderColor="#E2E8F0"
                        boxShadow="0 4px 20px rgba(15, 23, 42, 0.04)"
                        p={5}
                        transition="all 0.2s ease"
                        _hover={{ boxShadow: '0 8px 24px rgba(124, 58, 237, 0.09)', transform: 'translateY(-1px)' }}
                    >
                        <HStack gap={4} align="center">
                            <Flex
                                w="48px"
                                h="48px"
                                borderRadius="xl"
                                bg="#EDE9FE"
                                color="#7C3AED"
                                align="center"
                                justify="center"
                                flexShrink={0}
                            >
                                <StarIcon size={22} color="#7C3AED" />
                            </Flex>
                            <Box minW={0}>
                                <Text fontSize="xs" fontWeight="700" color="#64748B" textTransform="uppercase" letterSpacing="0.04em">
                                    Pending Reviews
                                </Text>
                                <Heading size="xl" fontWeight="800" color="#0A1128" mt={0.5} letterSpacing="-0.02em">
                                    {pendingDeposits.length} Requests
                                </Heading>
                            </Box>
                        </HStack>
                        <HStack gap={1.5} mt={3.5} pt={3} borderTopWidth="1px" borderColor="#F1F5F9">
                            <SecurityIcon size={14} color="#7C3AED" />
                            <Text fontSize="xs" fontWeight="600" color="#475569">
                                Currently under verification
                            </Text>
                        </HStack>
                    </Box>
                </Grid>

                {/* C. Main Two-Column Content Layout */}
                <Grid
                    templateColumns={{ base: '1fr', lg: '1.65fr 1fr' }}
                    gap={6}
                    alignItems="start"
                    mb={6}
                >
                    {/* D. Left Column: New Deposit Submission Card */}
                    <Box
                        bg="white"
                        borderRadius="2xl"
                        borderWidth="1px"
                        borderColor="#E2E8F0"
                        boxShadow="0 4px 24px rgba(15, 23, 42, 0.04)"
                        p={{ base: 5, md: 7 }}
                        minW={0}
                    >
                        <Flex
                            align="center"
                            gap={3.5}
                            pb={4}
                            mb={5}
                            borderBottomWidth="1px"
                            borderColor="#F1F5F9"
                        >
                            <Flex
                                w="42px"
                                h="42px"
                                borderRadius="xl"
                                bg="#EFF6FF"
                                color="#1769FF"
                                align="center"
                                justify="center"
                                flexShrink={0}
                            >
                                <WalletIcon size={20} color="#1769FF" />
                            </Flex>
                            <Box>
                                <Heading as="h2" fontSize="lg" fontWeight="800" color="#0A1128" lineHeight="1.25">
                                    New Deposit Submission
                                </Heading>
                                <Text fontSize="xs" color="#64748B" mt={0.5}>
                                    Complete the transfer, then submit your transaction details below.
                                </Text>
                            </Box>
                        </Flex>

                        <form onSubmit={handleSubmit}>
                            <VStack gap={5} align="stretch">
                                {/* Payment Method Selector */}
                                <Box>
                                    <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={2.5}>
                                        Select Payment Method{' '}
                                        <Box as="span" color="#EF4444">*</Box>
                                    </Text>
                                    <Grid templateColumns={{ base: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' }} gap={3}>
                                        {displayedGateways.map((gw) => {
                                            const isSel =
                                                selectedGateway?.id === gw.id ||
                                                selectedGateway?.name === gw.name;
                                            return (
                                                <Button
                                                    key={gw.id}
                                                    type="button"
                                                    onClick={() => setSelectedGateway(gw)}
                                                    bg={isSel ? '#F8FBFF' : 'white'}
                                                    color="#0A1128"
                                                    borderWidth={isSel ? '2px' : '1px'}
                                                    borderColor={isSel ? '#1769FF' : '#E2E8F0'}
                                                    boxShadow={
                                                        isSel
                                                            ? '0 4px 14px rgba(23, 105, 255, 0.14)'
                                                            : '0 1px 2px rgba(15, 23, 42, 0.03)'
                                                    }
                                                    borderRadius="xl"
                                                    px={2.5}
                                                    py={3}
                                                    h="auto"
                                                    minH="66px"
                                                    display="flex"
                                                    alignItems="center"
                                                    justifyContent="flex-start"
                                                    textAlign="left"
                                                    _hover={{
                                                        borderColor: isSel ? '#1769FF' : '#94A3B8',
                                                        bg: isSel ? '#F8FBFF' : '#F8FAFC',
                                                    }}
                                                    transition="all 0.18s ease"
                                                >
                                                    <HStack gap={2} w="100%" minW={0}>
                                                        {renderPaymentMethodVisual(gw)}
                                                        <Box minW={0} flex={1}>
                                                            <Text fontSize="xs" fontWeight="800" color="#0A1128" lineHeight="1.2" whiteSpace="normal">
                                                                {gw.name || gw.title}
                                                            </Text>
                                                            <Text fontSize="2xs" color="#64748B" fontWeight="600" mt={0.5}>
                                                                {gw.type || 'Manual'}
                                                                {gw.type_label || gw.type || 'Manual'}
                                                            </Text>
                                                        </Box>
                                                    </HStack>
                                                </Button>
                                            );
                                        })}
                                    </Grid>
                                </Box>

                                {/* Gateway Instructions Strip */}
                                {selectedGateway && (
                                    <Box
                                        p={3.5}
                                        bg={selectedGateway.status === 'maintenance' ? '#FFFBEB' : '#EFF6FF'}
                                        borderRadius="xl"
                                        borderWidth="1px"
                                        borderColor={selectedGateway.status === 'maintenance' ? '#FDE68A' : '#DBEAFE'}
                                    >
                                        {selectedGateway.status === 'maintenance' && (
                                            <Text fontSize="xs" fontWeight="800" color="#B45309" mb={2}>
                                                ⚠ {selectedGateway.maintenance_message || `${selectedGateway.name} is temporarily under maintenance.`}
                                            </Text>
                                        )}
                                        <Flex justify="space-between" align={{ base: 'flex-start', sm: 'center' }} direction={{ base: 'column', sm: 'row' }} gap={3}>
                                            <Box minW={0} flex={1}>
                                                <Text fontSize="xs" fontWeight="800" color="#002147">
                                                    Payment Instructions ({selectedGateway.name || selectedGateway.title})
                                                </Text>
                                                <Text fontSize="xs" color="#475569" mt={0.5}>
                                                    {selectedGateway.instructions ||
                                                        selectedGateway.instruction ||
                                                        selectedGateway.description ||
                                                        `Please Send Money or Transfer to our official ${selectedGateway.name || 'payment'} account:`}
                                                </Text>
                                                <Text fontSize="11px" color="#1E40AF" fontWeight="700" mt={1.5}>
                                                    Limits: {currency || '৳'}{selectedGateway.min_deposit || '10'} – {currency || '৳'}{selectedGateway.max_deposit || '500000'} · Fee: {selectedGateway.fee_percentage || '0'}%{Number(selectedGateway.fee_fixed || 0) > 0 ? ` + ৳${selectedGateway.fee_fixed}` : ''}
                                                </Text>
                                            </Box>

                                            <HStack gap={2.5} flexShrink={0}>
                                                {selectedGateway.qr_image_url && (
                                                    <Box bg="white" p={1.5} borderRadius="lg" borderWidth="1px" borderColor="#BFDBFE">
                                                        <img
                                                            src={selectedGateway.qr_image_url}
                                                            alt="Payment QR"
                                                            style={{ width: '58px', height: '58px', objectFit: 'contain', borderRadius: '6px' }}
                                                        />
                                                    </Box>
                                                )}

                                                {!selectedGateway.is_automated && (
                                                    <Box
                                                        px={3}
                                                        py={2}
                                                        bg="white"
                                                        borderRadius="lg"
                                                        borderWidth="1px"
                                                        borderColor="#BFDBFE"
                                                    >
                                                        <Text fontSize="2xs" color="#64748B" fontWeight="600" textTransform="uppercase">
                                                            {selectedGateway.bank_name ? selectedGateway.bank_name : 'Account Number / Name'}
                                                        </Text>
                                                        <Text fontSize="sm" fontWeight="800" color="#1D4ED8">
                                                            {selectedGateway.account_number || selectedGateway.accountNumber || selectedGateway.number || '—'}
                                                        </Text>
                                                        {selectedGateway.account_name && (
                                                            <Text fontSize="2xs" color="#334155" fontWeight="700">
                                                                {selectedGateway.account_name}
                                                            </Text>
                                                        )}
                                                        {(selectedGateway.branch_name || selectedGateway.branch || selectedGateway.routing_number) && (
                                                            <Text fontSize="2xs" color="#475569" fontWeight="600">
                                                                {[selectedGateway.branch_name || selectedGateway.branch, selectedGateway.routing_number ? `Routing: ${selectedGateway.routing_number}` : null].filter(Boolean).join(' · ')}
                                                            </Text>
                                                        )}
                                                    </Box>
                                                )}
                                            </HStack>
                                        </Flex>
                                    </Box>
                                )}

                                {/* Amount & TrxID */}
                                <Grid templateColumns={{ base: '1fr', sm: '1fr 1fr' }} gap={4}>
                                    <Box minW={0}>
                                        <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1.5}>
                                            Deposited Amount (BDT ৳){' '}
                                            <Box as="span" color="#EF4444">*</Box>
                                        </Text>
                                        <Box style={inputRowStyle}>
                                            <Text
                                                fontSize="sm"
                                                fontWeight="800"
                                                color="#475569"
                                                mr={2.5}
                                                flexShrink={0}
                                                userSelect="none"
                                            >
                                                {currency || '৳'}
                                            </Text>
                                            <input
                                                type="number"
                                                name="amount"
                                                min="10"
                                                step="0.01"
                                                value={amount}
                                                onChange={(e) => setAmount(e.target.value)}
                                                placeholder="5000.00"
                                                style={{
                                                    ...rawInputStyle,
                                                    fontWeight: '700',
                                                }}
                                                required
                                            />
                                        </Box>
                                    </Box>

                                    <Box minW={0}>
                                        <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1.5}>
                                            Transaction ID / TrxID{' '}
                                            <Box as="span" color="#EF4444">*</Box>
                                            {!selectedGateway?.is_automated && <Box as="span" color="#EF4444">*</Box>}
                                        </Text>
                                        <Box style={inputRowStyle}>
                                            <Box mr={2.5}>
                                                <HashIcon size={16} color="#64748B" />
                                            </Box>
                                            <input
                                                type="text"
                                                name="transaction_id"
                                                value={trxId}
                                                onChange={(e) => setTrxId(e.target.value)}
                                                placeholder="E.G. 9M8K7L6J5"
                                                placeholder={selectedGateway?.is_automated ? 'Auto-generated on checkout' : 'E.G. 9M8K7L6J5'}
                                                style={{
                                                    ...rawInputStyle,
                                                    textTransform: 'uppercase',
                                                    fontWeight: '600',
                                                }}
                                                required
                                                required={!selectedGateway?.is_automated}
                                            />
                                        </Box>
                                    </Box>
                                </Grid>

                                {/* Payment Receipt / SMS Screenshot */}
                                <Box>
                                    <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1.5}>
                                        Payment Receipt / SMS Screenshot (Optional)
                                    </Text>
                                    <Flex
                                        align="center"
                                        justify="space-between"
                                        gap={3}
                                        flexWrap="wrap"
                                        bg="#F8FAFC"
                                        borderWidth="1px"
                                        borderColor="#CBD5E1"
                                        borderRadius="xl"
                                        px={3.5}
                                        py={2.5}
                                    >
                                        <HStack gap={2.5} minW={0} flex={1}>
                                            <PaperclipIcon size={16} color="#64748B" />
                                            <input
                                                type="file"
                                                name="screenshot"
                                                accept="image/*"
                                                onChange={handleScreenshotChange}
                                                style={{
                                                    fontSize: '13px',
                                                    color: '#475569',
                                                    maxWidth: '100%',
                                                }}
                                            />
                                        </HStack>
                                        <HStack gap={2} flexShrink={0}>
                                            {uploadingImage && <Spinner size="xs" color="#1769FF" />}
                                            {screenshotPath && (
                                                <Badge colorPalette="green" variant="subtle" fontSize="2xs" px={2.5} py={1} borderRadius="md">
                                                    Receipt Uploaded
                                                </Badge>
                                            )}
                                        </HStack>
                                    </Flex>
                                </Box>

                                {/* Sender Phone / Notes */}
                                <Box>
                                    <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1.5}>
                                        Sender Phone / Notes
                                    </Text>
                                    <Box style={inputRowStyle}>
                                        <Box mr={2.5}>
                                            <PhoneIcon size={16} color="#64748B" />
                                        </Box>
                                        <input
                                            type="text"
                                            name="notes"
                                            value={notes}
                                            onChange={(e) => setNotes(e.target.value)}
                                            placeholder="e.g. Sent from bKash number 017xxxxxxxx"
                                            style={rawInputStyle}
                                        />
                                    </Box>
                                </Box>

                                {/* Submit Deposit Request */}
                                <Button
                                    type="submit"
                                    size="lg"
                                    h="50px"
                                    bg="linear-gradient(135deg, #2563EB 0%, #1769FF 100%)"
                                    color="white"
                                    _hover={{
                                        bg: 'linear-gradient(135deg, #1D4ED8 0%, #1358D8 100%)',
                                        transform: 'translateY(-1px)',
                                    }}
                                    _active={{ transform: 'translateY(0)' }}
                                    boxShadow="0 8px 20px rgba(23, 105, 255, 0.24)"
                                    loading={submitting}
                                    borderRadius="xl"
                                    fontWeight="800"
                                    fontSize="sm"
                                    mt={1}
                                >
                                    <SendIcon size={17} color="white" />
                                    <Box as="span" ml={2}>Submit Deposit Request</Box>
                                </Button>
                            </VStack>
                        </form>
                    </Box>

                    {/* Right Column: Deposit Verification Policy & Initiate New Deal Banner */}
                    <VStack gap={5} align="stretch" minW={0}>
                        {/* E. Deposit Verification Policy Card */}
                        <Box
                            position="relative"
                            overflow="hidden"
                            bg="linear-gradient(155deg, #FFFFFF 60%, #ECFDF5 100%)"
                            borderRadius="2xl"
                            borderWidth="1px"
                            borderColor="#E2E8F0"
                            boxShadow="0 4px 24px rgba(15, 23, 42, 0.04)"
                            p={{ base: 5, md: 6 }}
                        >
                            <Flex align="center" gap={3} pb={4} mb={4} borderBottomWidth="1px" borderColor="#F1F5F9">
                                <Flex
                                    w="40px"
                                    h="40px"
                                    borderRadius="xl"
                                    bg="#D1FAE5"
                                    color="#059669"
                                    align="center"
                                    justify="center"
                                    flexShrink={0}
                                >
                                    <SecurityIcon size={20} color="#059669" />
                                </Flex>
                                <Box>
                                    <Heading as="h2" fontSize="md" fontWeight="800" color="#0A1128" lineHeight="1.25">
                                        Deposit Verification Policy
                                    </Heading>
                                    <Text fontSize="xs" color="#64748B" mt={0.5}>
                                        How MigratePay protects funds.
                                    </Text>
                                </Box>
                            </Flex>

                            <VStack gap={3.5} align="stretch" position="relative" zIndex={1}>
                                <HStack gap={3} align="flex-start">
                                    <Box mt={0.5} flexShrink={0}>
                                        <CheckCircleIcon size={17} color="#059669" />
                                    </Box>
                                    <Text fontSize="xs" color="#334155" fontWeight="500" lineHeight="1.5">
                                        Manual deposits are audited and credited within 10–30 minutes.
                                    </Text>
                                </HStack>

                                <HStack gap={3} align="flex-start">
                                    <Box mt={0.5} flexShrink={0}>
                                        <CheckCircleIcon size={17} color="#059669" />
                                    </Box>
                                    <Text fontSize="xs" color="#334155" fontWeight="500" lineHeight="1.5">
                                        All credited funds receive atomic ledger row protection.
                                    </Text>
                                </HStack>

                                <HStack gap={3} align="flex-start">
                                    <Box mt={0.5} flexShrink={0}>
                                        <CheckCircleIcon size={17} color="#059669" />
                                    </Box>
                                    <Text fontSize="xs" color="#334155" fontWeight="500" lineHeight="1.5">
                                        Receipt screenshots are stored in private disks protected by policy authorization.
                                    </Text>
                                </HStack>
                            </VStack>
                        </Box>

                        {/* 5. Bottom Promotional Banner — Ready to Start a New Deal? */}
                        <Box
                            position="relative"
                            overflow="hidden"
                            borderRadius="2xl"
                            bg="linear-gradient(135deg, #0F3B82 0%, #1769FF 55%, #3B82F6 100%)"
                            color="white"
                            p={6}
                            boxShadow="0 12px 28px rgba(23, 105, 255, 0.25)"
                        >
                            <Box
                                position="absolute"
                                top="-25px"
                                right="-25px"
                                w="120px"
                                h="120px"
                                borderRadius="full"
                                bg="whiteAlpha.100"
                                pointerEvents="none"
                            />

                            <Flex align="center" justify="space-between" gap={4} position="relative" zIndex={1}>
                                <Box minW={0} flex={1}>
                                    <Heading as="h3" fontSize="lg" fontWeight="800" color="white" lineHeight="1.25">
                                        Ready to Start a New Deal?
                                    </Heading>
                                    <Text fontSize="xs" color="whiteAlpha.900" mt={2} lineHeight="1.5">
                                        Create a secure escrow deal and protect your next transaction with MigratePay.
                                    </Text>

                                    <Button
                                        type="button"
                                        mt={4}
                                        h="42px"
                                        px={5}
                                        bg="white"
                                        color="#0A1128"
                                        borderRadius="xl"
                                        fontWeight="800"
                                        fontSize="xs"
                                        boxShadow="0 4px 12px rgba(15, 23, 42, 0.16)"
                                        _hover={{ bg: '#F8FAFC', transform: 'translateY(-1px)' }}
                                        _focusVisible={{ outline: 'none', boxShadow: '0 0 0 3px rgba(255, 255, 255, 0.45)' }}
                                        transition="all 0.18s ease"
                                        onClick={handleInitiateDealClick}
                                    >
                                        <WalletIcon size={15} color="#1769FF" />
                                        <Box as="span" mx={2}>Initiate New Deal</Box>
                                        <ArrowRightIcon size={15} color="#0A1128" />
                                    </Button>
                                </Box>

                                <Box display={{ base: 'none', sm: 'block' }}>
                                    <BannerEscrowIllustration />
                                </Box>
                            </Flex>
                        </Box>
                    </VStack>
                </Grid>

                {/* Deposit History Card */}
                <Box
                    bg="white"
                    borderRadius="2xl"
                    borderWidth="1px"
                    borderColor="#E2E8F0"
                    boxShadow="0 4px 24px rgba(15, 23, 42, 0.04)"
                    p={{ base: 5, md: 6 }}
                >
                    <Box pb={4} mb={4} borderBottomWidth="1px" borderColor="#F1F5F9">
                        <Heading as="h2" fontSize="md" fontWeight="800" color="#0A1128">
                            Deposit History
                        </Heading>
                        <Text fontSize="xs" color="#64748B" mt={0.5}>
                            Your recent deposit submissions and verification statuses.
                        </Text>
                    </Box>

                    {loading ? (
                        <Flex justify="center" align="center" minH="160px">
                            <Spinner size="md" color="#1769FF" />
                        </Flex>
                    ) : deposits.length === 0 ? (
                        <EmptyState
                            icon={DepositIcon}
                            title="No deposit requests found"
                            description="You haven't submitted any deposit requests yet."
                            minH="180px"
                        />
                    ) : (
                        <Box overflowX="auto">
                            <table style={{ width: '100%', minWidth: '480px', borderCollapse: 'collapse', fontSize: '13px' }}>
                                <thead>
                                    <tr style={{ borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#64748B' }}>
                                        <th style={{ padding: '10px 12px' }}>Trx ID</th>
                                        <th style={{ padding: '10px 12px' }}>Method</th>
                                        <th style={{ padding: '10px 12px' }}>Amount</th>
                                        <th style={{ padding: '10px 12px' }}>Status</th>
                                        <th style={{ padding: '10px 12px' }}>Date</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {deposits.map((d) => {
                                        const st = d.status?.toLowerCase();
                                        const badgePalette = st === 'approved' ? 'green' : st === 'rejected' ? 'red' : 'yellow';

                                        return (
                                            <tr key={d.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                                                <td style={{ padding: '12px', fontWeight: '700', fontFamily: 'monospace' }}>
                                                    {d.transaction_id || `DEP-${d.id}`}
                                                </td>
                                                <td style={{ padding: '12px' }}>{d.gateway_title || d.gateway}</td>
                                                <td style={{ padding: '12px', fontWeight: '800', color: '#006A4E' }}>
                                                    {authService.formatCurrency(d.amount, currency)}
                                                </td>
                                                <td style={{ padding: '12px' }}>
                                                    <Badge colorPalette={badgePalette} variant="subtle" fontSize="2xs" px={2} py={0.5} borderRadius="md">
                                                        {d.status}
                                                    </Badge>
                                                </td>
                                                <td style={{ padding: '12px', color: '#64748B', fontSize: '12px' }}>
                                                    {new Date(d.created_at).toLocaleDateString()}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </Box>
                    )}
                </Box>
            </Box>
        );
    };

    export default DepositModule;
