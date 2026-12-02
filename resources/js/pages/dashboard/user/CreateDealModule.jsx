import React, { useState, useEffect, useRef } from 'react';
import {
    Box,
    Flex,
    VStack,
    HStack,
    Heading,
    Text,
    Button,
    Grid,
} from '@chakra-ui/react';
import { useAuth } from '../../../hooks/useAuth';
import { dealsApi } from '../../../services/dashboardApi';
import authService from '../../../services/auth';
import { toaster } from '../../../components/feedback/toaster';
import {
    DealsIcon,
    WalletIcon,
    CheckCircleIcon,
    AlertCircleIcon,
    SecurityIcon,
    ChevronDownIcon,
    AnalyticsIcon,
} from '../../../components/common/Icons';

// Local icon helpers so shared components remain untouched
const HandshakeIcon = ({ size = 20, color = 'currentColor' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
        <path d="m11 17 2 2a1 1 0 1 0 3-3" />
        <path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4" />
        <path d="m21 3 1 11h-2" />
        <path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3" />
        <path d="M3 4h8" />
    </svg>
);

const BriefcaseIcon = ({ size = 16, color = '#64748B' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
        <rect x="2" y="7" width="20" height="14" rx="2" ry="2" />
        <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
    </svg>
);

const CategoryGridIcon = ({ size = 16, color = '#64748B' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </svg>
);

const MailIcon = ({ size = 16, color = '#64748B' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
        <rect x="2" y="4" width="20" height="16" rx="2" />
        <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
    </svg>
);

const CalendarIcon = ({ size = 16, color = '#64748B' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
        <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
        <line x1="16" y1="2" x2="16" y2="6" />
        <line x1="8" y1="2" x2="8" y2="6" />
        <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
);

const TicketIcon = ({ size = 16, color = '#64748B' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
        <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
        <path d="M13 5v2" />
        <path d="M13 17v2" />
        <path d="M13 11v2" />
    </svg>
);

const InfoCircleIcon = ({ size = 14, color = '#64748B' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
        <circle cx="12" cy="12" r="10" />
        <line x1="12" y1="16" x2="12" y2="12" />
        <line x1="12" y1="8" x2="12.01" y2="8" />
    </svg>
);

const ShoppingBagIcon = ({ size = 17, color = 'currentColor' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
        <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
        <path d="M3 6h18" />
        <path d="M16 10a4 4 0 0 1-8 0" />
    </svg>
);

const TagIcon = ({ size = 17, color = 'currentColor' }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
        <path d="M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2Z" />
        <path d="M7 7h.01" />
    </svg>
);

const ROLE_OPTIONS = [
    {
        value: 'buyer',
        label: 'I am Buying',
        description: 'I will deposit and fund the escrow.',
    },
    {
        value: 'seller',
        label: 'I am Selling',
        description: 'I will provide goods or services.',
    },
];

const CHARGE_PAYER_OPTIONS = [
    {
        value: 'shared_50',
        label: 'Split 50/50',
        description: 'Buyer and Seller share the protection fee equally.',
    },
    {
        value: 'buyer_100',
        label: 'Buyer Pays 100%',
        description: 'Buyer covers the entire protection fee.',
    },
    {
        value: 'seller_100',
        label: 'Seller Pays 100%',
        description: 'Seller covers the entire protection fee.',
    },
];

/**
 * Accessible custom dropdown preserving exact option values while displaying rich fintech UI.
 */
const FintechSelectDropdown = ({
    id,
    ariaLabel,
    value,
    options,
    onChange,
    renderLeadingIcon,
}) => {
    const [open, setOpen] = useState(false);
    const containerRef = useRef(null);
    const selected = options.find((opt) => opt.value === value) || options[0];

    useEffect(() => {
        const handleOutsideClick = (event) => {
            if (containerRef.current && !containerRef.current.contains(event.target)) {
                setOpen(false);
            }
        };
        const handleKeyDown = (event) => {
            if (event.key === 'Escape') {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', handleOutsideClick);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleOutsideClick);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, []);

    return (
        <Box ref={containerRef} position="relative" w="100%">
            <Button
                id={id}
                type="button"
                aria-label={ariaLabel}
                aria-haspopup="listbox"
                aria-expanded={open}
                onClick={() => setOpen((prev) => !prev)}
                w="100%"
                h="auto"
                minH="52px"
                px={3.5}
                py={2.5}
                bg="white"
                borderWidth="1px"
                borderColor={open ? '#1769FF' : '#CBD5E1'}
                boxShadow={open ? '0 0 0 3px rgba(23, 105, 255, 0.14)' : '0 1px 2px rgba(15, 23, 42, 0.04)'}
                borderRadius="xl"
                display="flex"
                alignItems="center"
                justifyContent="space-between"
                textAlign="left"
                fontWeight="normal"
                _hover={{ borderColor: open ? '#1769FF' : '#94A3B8', bg: '#F8FAFC' }}
                transition="all 0.18s ease"
            >
                <HStack gap={3} minW={0} flex={1}>
                    {renderLeadingIcon && (
                        <Flex
                            w="34px"
                            h="34px"
                            borderRadius="lg"
                            bg="#EFF6FF"
                            color="#1769FF"
                            align="center"
                            justify="center"
                            flexShrink={0}
                        >
                            {renderLeadingIcon(selected.value)}
                        </Flex>
                    )}
                    <Box minW={0} flex={1}>
                        <Text fontSize="sm" fontWeight="700" color="#0A1128" lineHeight="1.25">
                            {selected.label}
                        </Text>
                        {selected.description && (
                            <Text fontSize="xs" color="#64748B" lineHeight="1.3" mt={0.5} truncate>
                                {selected.description}
                            </Text>
                        )}
                    </Box>
                </HStack>
                <Box
                    color="#64748B"
                    ml={2}
                    transform={open ? 'rotate(180deg)' : 'rotate(0deg)'}
                    transition="transform 0.2s ease"
                    flexShrink={0}
                >
                    <ChevronDownIcon size={18} />
                </Box>
            </Button>

            {open && (
                <Box
                    role="listbox"
                    aria-label={ariaLabel}
                    position="absolute"
                    top="calc(100% + 6px)"
                    left={0}
                    right={0}
                    zIndex={30}
                    bg="white"
                    borderWidth="1px"
                    borderColor="#E2E8F0"
                    borderRadius="xl"
                    boxShadow="0 12px 30px rgba(15, 23, 42, 0.12)"
                    p={1.5}
                >
                    <VStack gap={1} align="stretch">
                        {options.map((option) => {
                            const isSelected = option.value === value;
                            return (
                                <Button
                                    key={option.value}
                                    type="button"
                                    role="option"
                                    aria-selected={isSelected}
                                    onClick={() => {
                                        onChange(option.value);
                                        setOpen(false);
                                    }}
                                    w="100%"
                                    h="auto"
                                    px={3}
                                    py={2.5}
                                    borderRadius="lg"
                                    bg={isSelected ? '#EFF6FF' : 'transparent'}
                                    borderWidth="1px"
                                    borderColor={isSelected ? '#BFDBFE' : 'transparent'}
                                    display="flex"
                                    alignItems="center"
                                    justifyContent="space-between"
                                    textAlign="left"
                                    fontWeight="normal"
                                    _hover={{ bg: isSelected ? '#EFF6FF' : '#F8FAFC' }}
                                >
                                    <HStack gap={3} minW={0} flex={1}>
                                        {renderLeadingIcon && (
                                            <Flex
                                                w="30px"
                                                h="30px"
                                                borderRadius="md"
                                                bg={isSelected ? '#1769FF' : '#F1F5F9'}
                                                color={isSelected ? 'white' : '#475569'}
                                                align="center"
                                                justify="center"
                                                flexShrink={0}
                                            >
                                                {renderLeadingIcon(option.value)}
                                            </Flex>
                                        )}
                                        <Box minW={0} flex={1}>
                                            <Text fontSize="sm" fontWeight="700" color={isSelected ? '#1D4ED8' : '#0A1128'}>
                                                {option.label}
                                            </Text>
                                            {option.description && (
                                                <Text fontSize="xs" color="#64748B" whiteSpace="normal" lineHeight="1.35">
                                                    {option.description}
                                                </Text>
                                            )}
                                        </Box>
                                    </HStack>
                                    {isSelected && (
                                        <Box ml={2} flexShrink={0}>
                                            <CheckCircleIcon size={16} color="#1769FF" />
                                        </Box>
                                    )}
                                </Button>
                            );
                        })}
                    </VStack>
                </Box>
            )}
        </Box>
    );
};

export const CreateDealModule = ({ onNavigate }) => {
    const { user, currency, refreshUser } = useAuth();
    const [categories, setCategories] = useState([]);
    const [submitting, setSubmitting] = useState(false);
    const [calculating, setCalculating] = useState(false);
    const [specsOpen, setSpecsOpen] = useState(false);

    const [form, setForm] = useState({
        title: '',
        role: 'buyer', // 'buyer' or 'seller'
        category_id: '',
        custom_category: '',
        amount: '',
        counterparty_email: '',
        charge_payer: 'shared_50', // 'shared_50' | 'buyer_100' | 'seller_100'
        deadline: '',
        coupon_code: '',
        description: '',
    });

    const [chargePreview, setChargePreview] = useState(null);

    // Fetch active categories
    useEffect(() => {
        const fetchCategories = async () => {
            try {
                const data = await dealsApi.getCategories();
                if (data.success && Array.isArray(data.categories)) {
                    setCategories(data.categories.filter((c) => c.is_active));
                }
            } catch (e) {
                console.error('Error fetching categories:', e);
            }
        };
        fetchCategories();
        refreshUser();
    }, []);

    // Live Fee Calculation
    const calculateFee = async (codeToUse = null) => {
        const amt = parseFloat(form.amount) || 0;
        if (amt <= 0) {
            setChargePreview(null);
            return;
        }

        setCalculating(true);
        try {
            const params = {
                amount: amt,
                charge_payer: form.charge_payer,
            };
            if (form.category_id) params.category_id = form.category_id;
            const cCode = codeToUse !== null ? codeToUse : form.coupon_code;
            if (cCode) {
                const cleanCode = cCode.trim();
                params.coupon_code = cleanCode;
                params.coupon = cleanCode;
            }

            const res = await dealsApi.calculateCharge(params);
            if (res.success && res.data) {
                setChargePreview(res.data);
            }
        } catch (e) {
            console.error('Error calculating charge:', e);
        } finally {
            setCalculating(false);
        }
    };

    useEffect(() => {
        const timer = setTimeout(() => {
            if (parseFloat(form.amount) > 0) {
                calculateFee();
            } else {
                setChargePreview(null);
            }
        }, 400);
        return () => clearTimeout(timer);
    }, [form.amount, form.charge_payer, form.category_id]);

    const walletBalance = parseFloat(user?.wallet_balance || 0);
    const dealAmount = parseFloat(form.amount) || 0;
    const buyerTotalEscrow = chargePreview
        ? parseFloat(chargePreview.buyer_pays ?? chargePreview.buyer_settlement ?? dealAmount)
        : dealAmount;
    const sellerNetPayout = chargePreview
        ? parseFloat(chargePreview.seller_gets ?? chargePreview.seller_settlement ?? dealAmount)
        : dealAmount;
    const couponDiscount = parseFloat(chargePreview?.discount ?? chargePreview?.coupon_discount ?? 0);
    const buyerPays = buyerTotalEscrow;
    const isBuyer = form.role === 'buyer';
    const hasInsufficientBalance = isBuyer && walletBalance < buyerPays;

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (submitting) return;

        if (!form.title.trim()) {
            toaster.create({ title: 'Validation Error', description: 'Please enter a deal title.', type: 'error' });
            return;
        }
        if (!dealAmount || dealAmount <= 0) {
            toaster.create({ title: 'Validation Error', description: 'Please specify a valid deal amount.', type: 'error' });
            return;
        }
        if (!form.counterparty_email.trim()) {
            toaster.create({ title: 'Validation Error', description: 'Counterparty email is required.', type: 'error' });
            return;
        }
        if (form.counterparty_email.toLowerCase() === (user?.email || '').toLowerCase()) {
            toaster.create({ title: 'Validation Error', description: 'You cannot initiate a deal with your own email.', type: 'error' });
            return;
        }
        if (hasInsufficientBalance) {
            toaster.create({
                title: 'Insufficient Balance',
                description: `You need ${authService.formatCurrency(buyerPays, currency)} to lock escrow. Current balance: ${authService.formatCurrency(walletBalance, currency)}.`,
                type: 'error',
            });
            return;
        }

        setSubmitting(true);
        try {
            const normalizedEmail = form.counterparty_email.trim().toLowerCase();
            const payload = {
                title: form.title,
                role: form.role,
                initiator_role: form.role,
                amount: dealAmount,
                email: normalizedEmail,
                counterparty_email: normalizedEmail,
                category_id: form.category_id || null,
                custom_category: form.custom_category || null,
                chargePayer: form.charge_payer,
                charge_payer: form.charge_payer,
                deadline: form.deadline || null,
                coupon_code: form.coupon_code || null,
                description: form.description || null,
            };

            const data = await dealsApi.create(payload);

            if (data.success) {
                toaster.create({
                    title: 'Escrow Deal Initiated!',
                    description: `Deal #${data.deal?.deal_id || ''} created. Funds secured in mediator escrow.`,
                    type: 'success',
                });
                refreshUser();
                onNavigate?.('Projects');
            } else {
                toaster.create({
                    title: 'Creation Failed',
                    description: data.message || 'Could not initiate escrow deal.',
                    type: 'error',
                });
            }
        } catch (err) {
            if (err?.response?.status === 403 && err?.response?.data?.verification_required) {
                await refreshUser();
            }
            toaster.create({
                title: 'Deal Error',
                description: err?.response?.data?.message || err.message || 'An unexpected error occurred.',
                type: 'error',
            });
        } finally {
            setSubmitting(false);
        }
    };

    const handleAddBalanceRedirect = () => {
        window.location.href = 'http://migratepay-v12.test/dashboard/deposit';
    };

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

    const isVerified = user?.verification_status === 'VERIFIED';
    const verificationStatus = user?.verification_status || 'NOT_VERIFIED';

    if (user && !isVerified) {
        return (
            <Box maxW="100%" overflowX="hidden">
                <Box
                    position="relative"
                    overflow="hidden"
                    borderRadius="2xl"
                    borderWidth="1px"
                    borderColor="#FDE68A"
                    bg="linear-gradient(135deg, #0A1128 0%, #10255A 60%, #1769FF 100%)"
                    color="white"
                    p={{ base: 6, md: 10 }}
                    boxShadow="0 14px 36px rgba(10, 17, 40, 0.18)"
                >
                    <VStack align="flex-start" gap={5} maxW="640px">
                        <Flex
                            w="56px"
                            h="56px"
                            borderRadius="2xl"
                            bg={verificationStatus === 'REJECTED' ? 'rgba(239, 68, 68, 0.22)' : 'rgba(245, 158, 11, 0.22)'}
                            borderWidth="1px"
                            borderColor={verificationStatus === 'REJECTED' ? '#FCA5A5' : '#FCD34D'}
                            align="center"
                            justify="center"
                        >
                            <AlertCircleIcon size={28} color={verificationStatus === 'REJECTED' ? '#FCA5A5' : '#FCD34D'} />
                        </Flex>

                        <Box>
                            <Text fontSize="xs" fontWeight="800" color="#93C5FD" textTransform="uppercase" letterSpacing="0.08em" mb={1}>
                                Verification Gate • {verificationStatus === 'PENDING' ? 'Pending Review' : verificationStatus === 'REJECTED' ? 'Rejected' : 'Unverified Account'}
                            </Text>
                            <Heading fontSize={{ base: 'xl', md: '2xl' }} fontWeight="800" mb={2}>
                                Profile Verification Required
                            </Heading>
                            <Text fontSize="sm" color="whiteAlpha.850" lineHeight="1.7">
                                {verificationStatus === 'PENDING'
                                    ? 'Your profile verification request is currently under review by MigratePay administrators. You will be able to initiate new escrow deals immediately after approval.'
                                    : verificationStatus === 'REJECTED'
                                        ? 'Your previous verification submission was rejected. Please review the reason below and resubmit your profile verification to unlock escrow deal creation.'
                                        : 'To protect all buyers and sellers on MigratePay, your identity profile must be verified before initiating a new escrow deal.'}
                            </Text>
                        </Box>

                        {verificationStatus === 'REJECTED' && user?.rejection_reason && (
                            <Box w="100%" bg="rgba(239, 68, 68, 0.16)" borderWidth="1px" borderColor="rgba(252, 165, 165, 0.45)" borderRadius="xl" p={4}>
                                <Text fontSize="xs" fontWeight="800" color="#FECACA" mb={1}>
                                    Administrator Rejection Reason:
                                </Text>
                                <Text fontSize="xs" color="whiteAlpha.900">
                                    {user.rejection_reason}
                                </Text>
                            </Box>
                        )}

                        <HStack gap={3} flexWrap="wrap" pt={1}>
                            <Button
                                size="sm"
                                bg="white"
                                color="#0A1128"
                                _hover={{ bg: '#EFF6FF' }}
                                borderRadius="xl"
                                px={5}
                                fontWeight="800"
                                onClick={() => onNavigate?.('ProfileEdit')}
                            >
                                Complete Profile
                            </Button>
                            <Button
                                size="sm"
                                bg="#10B981"
                                color="white"
                                _hover={{ bg: '#059669' }}
                                borderRadius="xl"
                                px={5}
                                fontWeight="800"
                                onClick={() => onNavigate?.('Profile')}
                            >
                                Go to Profile Verification
                            </Button>
                        </HStack>
                    </VStack>
                </Box>
            </Box>
        );
    }

    return (
        <Box maxW="100%" overflowX="hidden">
            {/* Page Introduction / Hero Section */}
            <Box
                position="relative"
                overflow="hidden"
                borderRadius="2xl"
                borderWidth="1px"
                borderColor="#DBEAFE"
                bg="linear-gradient(135deg, #EFF6FF 0%, #E0EDFF 52%, #F0F7FF 100%)"
                px={{ base: 5, md: 7 }}
                py={{ base: 5, md: 6 }}
                mb={6}
                boxShadow="0 6px 24px rgba(23, 105, 255, 0.08)"
            >
                {/* Subtle Decorative Global Transaction Network Illustration */}
                <Box
                    position="absolute"
                    right={{ base: '-40px', md: '16px' }}
                    top="50%"
                    transform="translateY(-50%)"
                    opacity={{ base: 0.22, md: 0.48 }}
                    pointerEvents="none"
                    aria-hidden="true"
                >
                    <svg width="290" height="120" viewBox="0 0 290 120" fill="none">
                        <circle cx="220" cy="60" r="46" stroke="#93C5FD" strokeWidth="1" strokeDasharray="3 4" />
                        <circle cx="220" cy="60" r="28" stroke="#BFDBFE" strokeWidth="1" />
                        <path d="M40 72 C100 18, 175 18, 235 64" stroke="#3B82F6" strokeWidth="1.5" strokeDasharray="4 4" />
                        <path d="M82 95 C135 55, 195 55, 252 40" stroke="#60A5FA" strokeWidth="1.2" strokeDasharray="3 3" />
                        <circle cx="40" cy="72" r="5" fill="#DBEAFE" stroke="#3B82F6" strokeWidth="2" />
                        <circle cx="140" cy="31" r="4" fill="#3B82F6" />
                        <circle cx="235" cy="64" r="6" fill="#DBEAFE" stroke="#2563EB" strokeWidth="2" />
                        <circle cx="252" cy="40" r="4" fill="#93C5FD" />
                        <circle cx="82" cy="95" r="3.5" fill="#60A5FA" />
                    </svg>
                </Box>

                <Flex align="center" gap={{ base: 4, md: 5 }} position="relative" zIndex={1}>
                    <Flex
                        w={{ base: '48px', md: '56px' }}
                        h={{ base: '48px', md: '56px' }}
                        borderRadius="16px"
                        bg="linear-gradient(135deg, #2563EB 0%, #1769FF 100%)"
                        color="white"
                        align="center"
                        justify="center"
                        flexShrink={0}
                        boxShadow="0 10px 22px rgba(23, 105, 255, 0.30)"
                    >
                        <SecurityIcon size={26} color="white" />
                    </Flex>
                    <Box>
                        <Heading
                            as="h1"
                            fontSize={{ base: 'xl', md: '2xl' }}
                            fontWeight="800"
                            color="#0A1128"
                            letterSpacing="-0.02em"
                            lineHeight="1.2"
                        >
                            Initiate Escrow Deal
                        </Heading>
                        <Text fontSize={{ base: 'xs', md: 'sm' }} color="#475569" mt={1.5} maxW="620px">
                            Create a secure, mediated transaction protected by MigratePay escrow.
                        </Text>
                    </Box>
                </Flex>
            </Box>

            {/* Main Two-Column Workspace */}
            <Grid
                templateColumns={{ base: '1fr', lg: '1.65fr 1fr' }}
                gap={{ base: 5, lg: 6 }}
                alignItems="start"
            >
                {/* Left Column: Agreement Parameters */}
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
                            <HandshakeIcon size={20} color="#1769FF" />
                        </Flex>
                        <Box>
                            <Heading as="h2" fontSize="lg" fontWeight="800" color="#0A1128" lineHeight="1.25">
                                Agreement Parameters
                            </Heading>
                            <Text fontSize="xs" color="#64748B" mt={0.5}>
                                Define the terms for you and your counterparty.
                            </Text>
                        </Box>
                    </Flex>

                    <form onSubmit={handleSubmit}>
                        <VStack gap={5} align="stretch">
                            {/* 7.1 Deal Role Selection — Dropdown */}
                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={2}>
                                    Your Role in this Deal{' '}
                                    <Box as="span" color="#EF4444">*</Box>
                                </Text>
                                <FintechSelectDropdown
                                    id="deal-role-select"
                                    ariaLabel="Your Role in this Deal"
                                    value={form.role}
                                    options={ROLE_OPTIONS}
                                    onChange={(roleVal) => setForm({ ...form, role: roleVal })}
                                    renderLeadingIcon={(val) =>
                                        val === 'buyer' ? <ShoppingBagIcon size={17} /> : <TagIcon size={17} />
                                    }
                                />
                            </Box>

                            {/* 7.2 Deal / Project Title */}
                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1.5}>
                                    Deal / Project Title{' '}
                                    <Box as="span" color="#EF4444">*</Box>
                                </Text>
                                <Box style={inputRowStyle}>
                                    <Box mr={2.5}>
                                        <BriefcaseIcon size={16} color="#64748B" />
                                    </Box>
                                    <input
                                        type="text"
                                        name="title"
                                        value={form.title}
                                        onChange={(e) => setForm({ ...form, title: e.target.value })}
                                        placeholder="e.g. Full-Stack Web Development, iPhone 15 Pro Purchase"
                                        style={rawInputStyle}
                                        required
                                    />
                                </Box>
                            </Box>

                            {/* 7.3 Category & Deal Value */}
                            <Grid templateColumns={{ base: '1fr', sm: '1fr 1fr' }} gap={4}>
                                <Box minW={0}>
                                    <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1.5}>
                                        Category
                                    </Text>
                                    <Box style={inputRowStyle}>
                                        <Box mr={2.5}>
                                            <CategoryGridIcon size={16} color="#64748B" />
                                        </Box>
                                        <select
                                            name="category_id"
                                            value={form.category_id}
                                            onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                                            style={{
                                                ...rawInputStyle,
                                                cursor: 'pointer',
                                            }}
                                        >
                                            <option value="">Select Category (Optional)</option>
                                            {categories.map((c) => (
                                                <option key={c.id} value={c.id}>
                                                    {c.name}
                                                </option>
                                            ))}
                                        </select>
                                    </Box>
                                </Box>

                                <Box minW={0}>
                                    <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1.5}>
                                        Deal Value (BDT ৳){' '}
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
                                            min="1"
                                            step="0.01"
                                            value={form.amount}
                                            onChange={(e) => setForm({ ...form, amount: e.target.value })}
                                            placeholder="0.00"
                                            style={{
                                                ...rawInputStyle,
                                                fontWeight: '700',
                                            }}
                                            required
                                        />
                                    </Box>
                                </Box>
                            </Grid>

                            {/* 7.4 Counterparty Registered Email */}
                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1.5}>
                                    Counterparty Registered Email{' '}
                                    <Box as="span" color="#EF4444">*</Box>
                                </Text>
                                <Box style={inputRowStyle}>
                                    <Box mr={2.5}>
                                        <MailIcon size={16} color="#64748B" />
                                    </Box>
                                    <input
                                        type="email"
                                        name="counterparty_email"
                                        value={form.counterparty_email}
                                        onChange={(e) => setForm({ ...form, counterparty_email: e.target.value })}
                                        placeholder="partner@example.com"
                                        style={rawInputStyle}
                                        required
                                    />
                                </Box>
                                <HStack gap={1.5} mt={1.5} color="#64748B">
                                    <InfoCircleIcon size={13} color="#64748B" />
                                    <Text fontSize="xs" color="#64748B">
                                        They will receive an invitation to inspect and accept the escrow terms.
                                    </Text>
                                </HStack>
                            </Box>

                            {/* 7.5 Protection Fee Payer — Dropdown */}
                            <Box>
                                <HStack gap={1.5} mb={2}>
                                    <SecurityIcon size={15} color="#1769FF" />
                                    <Text fontSize="xs" fontWeight="700" color="#0A1128">
                                        Who Pays the Protection Fee?
                                    </Text>
                                </HStack>
                                <FintechSelectDropdown
                                    id="charge-payer-select"
                                    ariaLabel="Who Pays the Protection Fee?"
                                    value={form.charge_payer}
                                    options={CHARGE_PAYER_OPTIONS}
                                    onChange={(payerVal) => setForm({ ...form, charge_payer: payerVal })}
                                    renderLeadingIcon={() => <SecurityIcon size={16} />}
                                />
                            </Box>

                            {/* 7.6 Deadline and Promo Coupon */}
                            <Grid templateColumns={{ base: '1fr', sm: '1fr 1fr' }} gap={4}>
                                <Box minW={0}>
                                    <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1.5}>
                                        Deadline (Optional)
                                    </Text>
                                    <Box style={inputRowStyle}>
                                        <Box mr={2.5}>
                                            <CalendarIcon size={16} color="#64748B" />
                                        </Box>
                                        <input
                                            type="date"
                                            name="deadline"
                                            value={form.deadline}
                                            onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                                            style={{
                                                ...rawInputStyle,
                                                cursor: 'pointer',
                                            }}
                                        />
                                    </Box>
                                </Box>

                                <Box minW={0}>
                                    <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1.5}>
                                        Promo Coupon Code
                                    </Text>
                                    <HStack gap={2} align="stretch">
                                        <Box style={{ ...inputRowStyle, flex: 1, minWidth: 0 }}>
                                            <Box mr={2}>
                                                <TicketIcon size={16} color="#64748B" />
                                            </Box>
                                            <input
                                                type="text"
                                                name="coupon_code"
                                                value={form.coupon_code}
                                                onChange={(e) =>
                                                    setForm({ ...form, coupon_code: e.target.value.toUpperCase() })
                                                }
                                                placeholder="PROMO2026"
                                                style={{
                                                    ...rawInputStyle,
                                                    textTransform: 'uppercase',
                                                    fontWeight: '600',
                                                }}
                                            />
                                        </Box>
                                        <Button
                                            type="button"
                                            h="46px"
                                            px={5}
                                            bg="#EFF6FF"
                                            color="#1D4ED8"
                                            borderWidth="1px"
                                            borderColor="#BFDBFE"
                                            _hover={{ bg: '#DBEAFE' }}
                                            onClick={() => calculateFee(form.coupon_code)}
                                            loading={calculating}
                                            borderRadius="xl"
                                            fontWeight="700"
                                            fontSize="sm"
                                            flexShrink={0}
                                        >
                                            Apply
                                        </Button>
                                    </HStack>
                                    {chargePreview?.coupon_error && form.coupon_code.trim() && (
                                        <Text fontSize="xs" color="#D97706" fontWeight="600" mt={1.5}>
                                            {chargePreview.coupon_error}
                                        </Text>
                                    )}
                                    {chargePreview?.coupon_applied && (
                                        <Text fontSize="xs" color="#006A4E" fontWeight="600" mt={1.5}>
                                            Coupon applied successfully.
                                        </Text>
                                    )}
                                </Box>
                            </Grid>

                            {/* 7.7 Deliverable Specifications / Terms — Collapsible Accordion */}
                            <Box
                                borderWidth="1px"
                                borderColor="#E2E8F0"
                                borderRadius="xl"
                                bg="#F8FAFC"
                                overflow="hidden"
                            >
                                <Button
                                    type="button"
                                    aria-expanded={specsOpen}
                                    onClick={() => setSpecsOpen((prev) => !prev)}
                                    w="100%"
                                    h="auto"
                                    px={4}
                                    py={3.5}
                                    bg="transparent"
                                    _hover={{ bg: '#F1F5F9' }}
                                    display="flex"
                                    alignItems="center"
                                    justifyContent="space-between"
                                    textAlign="left"
                                    borderRadius="none"
                                >
                                    <Box minW={0} flex={1} pr={3}>
                                        <Text fontSize="sm" fontWeight="700" color="#0A1128">
                                            Deliverable Specifications / Terms
                                        </Text>
                                        {!specsOpen && (
                                            <Text fontSize="xs" color="#64748B" mt={0.5} truncate>
                                                {form.description.trim()
                                                    ? form.description
                                                    : 'Outline the scope of work, deliverable milestones, inspection conditions...'}
                                            </Text>
                                        )}
                                    </Box>
                                    <Box
                                        color="#475569"
                                        transform={specsOpen ? 'rotate(180deg)' : 'rotate(0deg)'}
                                        transition="transform 0.25s ease"
                                        flexShrink={0}
                                    >
                                        <ChevronDownIcon size={18} />
                                    </Box>
                                </Button>

                                <Box
                                    style={{
                                        display: 'grid',
                                        gridTemplateRows: specsOpen ? '1fr' : '0fr',
                                        transition: 'grid-template-rows 0.25s ease',
                                    }}
                                >
                                    <Box overflow="hidden">
                                        <Box px={4} pb={4} pt={1}>
                                            <textarea
                                                name="description"
                                                rows={4}
                                                value={form.description}
                                                onChange={(e) => setForm({ ...form, description: e.target.value })}
                                                placeholder="Outline the scope of work, deliverable milestones, inspection conditions..."
                                                style={{
                                                    width: '100%',
                                                    padding: '12px 14px',
                                                    borderRadius: '10px',
                                                    border: '1px solid #CBD5E1',
                                                    backgroundColor: '#FFFFFF',
                                                    fontSize: '13px',
                                                    color: '#0A1128',
                                                    outline: 'none',
                                                    fontFamily: 'inherit',
                                                    resize: 'vertical',
                                                }}
                                            />
                                        </Box>
                                    </Box>
                                </Box>
                            </Box>

                            {/* 11. Submit Action Inside Agreement Parameters Form */}
                            <Button
                                type="submit"
                                size="lg"
                                h="50px"
                                bg="linear-gradient(135deg, #1769FF 0%, #1358D8 100%)"
                                color="white"
                                _hover={{
                                    bg: 'linear-gradient(135deg, #1358D8 0%, #0F47B8 100%)',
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
                                <DealsIcon size={18} style={{ marginRight: '8px' }} />
                                Lock Escrow Agreement
                            </Button>
                        </VStack>
                    </form>
                </Box>

                {/* Right Column: Financial Breakdown, Wallet Safeguard, Add Balance */}
                <VStack gap={5} align="stretch" minW={0}>
                    {/* 8. Escrow Financial Breakdown */}
                    <Box
                        bg="white"
                        borderRadius="2xl"
                        borderWidth="1px"
                        borderColor="#E2E8F0"
                        boxShadow="0 4px 24px rgba(15, 23, 42, 0.04)"
                        p={{ base: 5, md: 6 }}
                    >
                        <Flex align="center" gap={3} pb={4} mb={4} borderBottomWidth="1px" borderColor="#F1F5F9">
                            <Flex
                                w="38px"
                                h="38px"
                                borderRadius="xl"
                                bg="#EFF6FF"
                                color="#1769FF"
                                align="center"
                                justify="center"
                                flexShrink={0}
                            >
                                <AnalyticsIcon size={18} color="#1769FF" />
                            </Flex>
                            <Box>
                                <Heading as="h2" fontSize="md" fontWeight="800" color="#0A1128" lineHeight="1.25">
                                    Escrow Financial Breakdown
                                </Heading>
                                <Text fontSize="xs" color="#64748B" mt={0.5}>
                                    Authoritative server-side calculation.
                                </Text>
                            </Box>
                        </Flex>

                        <VStack gap={3} align="stretch">
                            <Flex justify="space-between" align="center" fontSize="sm">
                                <Text color="#475569">Base Deal Value:</Text>
                                <Text fontWeight="700" color="#0A1128">
                                    {authService.formatCurrency(dealAmount, currency)}
                                </Text>
                            </Flex>

                            <Flex justify="space-between" align="center" fontSize="sm">
                                <Text color="#475569">MigratePay Escrow Fee:</Text>
                                <Text fontWeight="700" color="#1769FF">
                                    {authService.formatCurrency(chargePreview?.total_charge || 0, currency)}
                                </Text>
                            </Flex>

                            {couponDiscount > 0 && (
                                <Flex justify="space-between" align="center" fontSize="sm" color="#006A4E">
                                    <Text>Coupon Discount:</Text>
                                    <Text fontWeight="700">
                                        - {authService.formatCurrency(couponDiscount, currency)}
                                    </Text>
                                </Flex>
                            )}

                            <Box h="1px" bg="#E2E8F0" my={1} />

                            <Flex
                                justify="space-between"
                                align="center"
                                wrap="wrap"
                                gap={3}
                                bg="#EFF6FF"
                                borderWidth="1px"
                                borderColor="#DBEAFE"
                                p={3.5}
                                borderRadius="xl"
                            >
                                <HStack gap={2.5} minW={0}>
                                    <Flex
                                        w="30px"
                                        h="30px"
                                        borderRadius="lg"
                                        bg="white"
                                        color="#1769FF"
                                        align="center"
                                        justify="center"
                                        flexShrink={0}
                                    >
                                        <SecurityIcon size={16} color="#1769FF" />
                                    </Flex>
                                    <Box minW={0}>
                                        <Text fontSize="xs" fontWeight="800" color="#0A1128">
                                            Buyer Total Escrow
                                        </Text>
                                        <Text fontSize="2xs" color="#64748B">
                                            Amount deducted from Buyer
                                        </Text>
                                    </Box>
                                </HStack>
                                <Text fontSize="md" fontWeight="800" color="#1769FF" flexShrink={0}>
                                    {authService.formatCurrency(buyerTotalEscrow, currency)}
                                </Text>
                            </Flex>

                            <Flex
                                justify="space-between"
                                align="center"
                                wrap="wrap"
                                gap={3}
                                bg="#ECFDF5"
                                borderWidth="1px"
                                borderColor="#D1FAE5"
                                p={3.5}
                                borderRadius="xl"
                            >
                                <HStack gap={2.5} minW={0}>
                                    <Flex
                                        w="30px"
                                        h="30px"
                                        borderRadius="lg"
                                        bg="white"
                                        color="#006A4E"
                                        align="center"
                                        justify="center"
                                        flexShrink={0}
                                    >
                                        <CheckCircleIcon size={16} color="#10B981" />
                                    </Flex>
                                    <Box minW={0}>
                                        <Text fontSize="xs" fontWeight="800" color="#006A4E">
                                            Seller Net Payout
                                        </Text>
                                        <Text fontSize="2xs" color="#047857">
                                            Amount credited upon completion
                                        </Text>
                                    </Box>
                                </HStack>
                                <Text fontSize="md" fontWeight="800" color="#006A4E" flexShrink={0}>
                                    {authService.formatCurrency(sellerNetPayout, currency)}
                                </Text>
                            </Flex>
                        </VStack>
                    </Box>

                    {/* 9. Wallet Escrow Safeguard */}
                    <Box
                        bg="white"
                        borderRadius="2xl"
                        borderWidth="1px"
                        borderColor="#E2E8F0"
                        boxShadow="0 4px 24px rgba(15, 23, 42, 0.04)"
                        p={{ base: 5, md: 6 }}
                    >
                        <Flex align="center" gap={3} pb={4} mb={4} borderBottomWidth="1px" borderColor="#F1F5F9">
                            <Flex
                                w="38px"
                                h="38px"
                                borderRadius="xl"
                                bg="#1769FF"
                                color="white"
                                align="center"
                                justify="center"
                                flexShrink={0}
                            >
                                <SecurityIcon size={18} color="white" />
                            </Flex>
                            <Box>
                                <Heading as="h2" fontSize="md" fontWeight="800" color="#0A1128" lineHeight="1.25">
                                    Wallet Escrow Safeguard
                                </Heading>
                                <Text fontSize="xs" color="#64748B" mt={0.5}>
                                    Real-time balance verification.
                                </Text>
                            </Box>
                        </Flex>

                        <VStack gap={3} align="stretch">
                            <Flex justify="space-between" align="center">
                                <Text fontSize="xs" fontWeight="600" color="#475569">
                                    Available Wallet Balance:
                                </Text>
                                <Text fontSize="sm" fontWeight="800" color="#0A1128">
                                    {authService.formatCurrency(walletBalance, currency)}
                                </Text>
                            </Flex>

                            {isBuyer ? (
                                hasInsufficientBalance ? (
                                    <Box
                                        p={3.5}
                                        bg="#FEF2F2"
                                        borderWidth="1px"
                                        borderColor="#FECACA"
                                        borderRadius="xl"
                                    >
                                        <HStack gap={2} mb={1.5}>
                                            <AlertCircleIcon size={18} color="#DC2626" />
                                            <Text fontSize="xs" fontWeight="800" color="#DC2626">
                                                Insufficient Escrow Balance
                                            </Text>
                                        </HStack>
                                        <Text fontSize="xs" color="#991B1B" lineHeight="1.45">
                                            Additional funds are required. You need{' '}
                                            {authService.formatCurrency(buyerPays - walletBalance, currency)} more in
                                            your wallet to lock escrow upon creation.
                                        </Text>
                                    </Box>
                                ) : (
                                    <Box
                                        p={3.5}
                                        bg="#ECFDF5"
                                        borderWidth="1px"
                                        borderColor="#A7F3D0"
                                        borderRadius="xl"
                                    >
                                        <HStack gap={2}>
                                            <CheckCircleIcon size={18} color="#10B981" />
                                            <Text fontSize="xs" fontWeight="800" color="#006A4E">
                                                Wallet Balance Verified
                                            </Text>
                                        </HStack>
                                        <Text fontSize="xs" color="#047857" mt={1.5} lineHeight="1.45">
                                            Your wallet has sufficient funds to immediately lock escrow upon creation.
                                        </Text>
                                    </Box>
                                )
                            ) : (
                                <Box
                                    p={3.5}
                                    bg="#EFF6FF"
                                    borderWidth="1px"
                                    borderColor="#BFDBFE"
                                    borderRadius="xl"
                                >
                                    <HStack gap={2}>
                                        <InfoCircleIcon size={16} color="#1769FF" />
                                        <Text fontSize="xs" fontWeight="800" color="#1D4ED8">
                                            Seller Mode Active
                                        </Text>
                                    </HStack>
                                    <Text fontSize="xs" color="#1E40AF" mt={1.5} lineHeight="1.45">
                                        As the seller, your counterparty will fund the escrow wallet when accepting this
                                        agreement.
                                    </Text>
                                </Box>
                            )}
                        </VStack>
                    </Box>

                    {/* 10. Need More Funds? / Add Balance Card (Replaces Promotional Banner) */}
                    <Box
                        bg="linear-gradient(135deg, #EFF6FF 0%, #FFFFFF 100%)"
                        borderRadius="2xl"
                        borderWidth="1px"
                        borderColor="#DBEAFE"
                        boxShadow="0 4px 20px rgba(23, 105, 255, 0.08)"
                        p={{ base: 5, md: 6 }}
                    >
                        <HStack gap={3} mb={3} align="flex-start">
                            <Flex
                                w="40px"
                                h="40px"
                                borderRadius="xl"
                                bg="#DBEAFE"
                                color="#1769FF"
                                align="center"
                                justify="center"
                                flexShrink={0}
                            >
                                <WalletIcon size={20} color="#1769FF" />
                            </Flex>
                            <Box>
                                <Heading as="h3" fontSize="md" fontWeight="800" color="#0A1128">
                                    Need More Funds?
                                </Heading>
                                <Text fontSize="xs" color="#475569" mt={1} lineHeight="1.45">
                                    Add money to your wallet securely to fund your escrow transactions.
                                </Text>
                            </Box>
                        </HStack>

                        <Button
                            type="button"
                            w="100%"
                            h="44px"
                            bg="#1769FF"
                            color="white"
                            borderRadius="xl"
                            fontWeight="700"
                            fontSize="sm"
                            _hover={{ bg: '#1358D8', transform: 'translateY(-1px)' }}
                            _focusVisible={{ outline: 'none', boxShadow: '0 0 0 3px rgba(23, 105, 255, 0.35)' }}
                            boxShadow="0 6px 16px rgba(23, 105, 255, 0.22)"
                            transition="all 0.18s ease"
                            onClick={handleAddBalanceRedirect}
                        >
                            <WalletIcon size={16} color="white" style={{ marginRight: '8px' }} />
                            Add Balance
                        </Button>
                    </Box>
                </VStack>
            </Grid>
        </Box>
    );
};

export default CreateDealModule;
