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
    Textarea,
    Badge,
    Spinner,
    Table,
    Portal,
} from '@chakra-ui/react';
import { useAuth } from '../../../hooks/useAuth';
import adminApi from '../../../services/adminApi';
import { toaster } from '../../../components/feedback/toaster';
import { formatMoney, formatDateTime, formatShortDate, exportRowsToCsv } from '../../../components/admin/AdminUiPrimitives';
import {
    ArrowLeftIcon,
    CheckCircleIcon,
    AlertCircleIcon,
    ShieldIcon,
    WalletIcon,
    EditIcon,
    BanIcon,
    LockIcon,
    ChatIcon,
    FileTextIcon,
    DownloadIcon,
    EyeIcon,
    MoreVerticalIcon,
    ClockIcon,
    StarIcon,
    CloseIcon,
    UsersIcon,
    RefreshIcon,
} from '../../../components/common/Icons';

const CompletionRing = ({ percentage = 0 }) => {
    const pct = Math.max(0, Math.min(100, Number(percentage) || 0));
    const r = 27;
    const c = 2 * Math.PI * r;
    const offset = c - (pct / 100) * c;
    const strokeColor = pct >= 85 ? '#10B981' : pct >= 50 ? '#2563EB' : '#F59E0B';

    return (
        <Flex position="relative" w="68px" h="68px" align="center" justify="center" flexShrink={0}>
            <svg width="68" height="68" viewBox="0 0 68 68">
                <circle cx="34" cy="34" r={r} fill="none" stroke="#E2E8F0" strokeWidth="5.5" />
                <circle
                    cx="34"
                    cy="34"
                    r={r}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth="5.5"
                    strokeLinecap="round"
                    strokeDasharray={c}
                    strokeDashoffset={offset}
                    transform="rotate(-90 34 34)"
                />
            </svg>
            <VStack position="absolute" gap={0} lineHeight="1">
                <Text fontSize="13px" fontWeight="900" color="#0F172A">{pct}%</Text>
                <Text fontSize="8px" fontWeight="700" color="#64748B">Profile</Text>
            </VStack>
        </Flex>
    );
};

const AccountStatusBadge = ({ status }) => {
    const low = String(status || 'Active').toLowerCase();
    if (low === 'suspended') return <Badge bg="#FFFAEB" color="#B54708" borderWidth="1px" borderColor="#FEDF89" borderRadius="full" px={2.5} py={0.5} fontSize="11px" fontWeight="700">● Suspended</Badge>;
    if (low === 'banned') return <Badge bg="#FEF3F2" color="#B42318" borderWidth="1px" borderColor="#FECDCA" borderRadius="full" px={2.5} py={0.5} fontSize="11px" fontWeight="700">● Banned</Badge>;
    if (low === 'inactive') return <Badge bg="#F2F4F7" color="#475467" borderWidth="1px" borderColor="#E4E7EC" borderRadius="full" px={2.5} py={0.5} fontSize="11px" fontWeight="700">● Inactive</Badge>;
    return <Badge bg="#ECFDF3" color="#027A48" borderWidth="1px" borderColor="#ABEFC6" borderRadius="full" px={2.5} py={0.5} fontSize="11px" fontWeight="700">● Active</Badge>;
};

const KycBadge = ({ status }) => {
    const s = String(status || 'NOT_VERIFIED').toUpperCase();
    if (s === 'VERIFIED') return <Badge bg="#EFF6FF" color="#1D4ED8" borderWidth="1px" borderColor="#BFDBFE" borderRadius="full" px={2.5} py={0.5} fontSize="11px" fontWeight="700">✓ KYC Verified</Badge>;
    if (s === 'PENDING') return <Badge bg="#FFFAEB" color="#B54708" borderWidth="1px" borderColor="#FEDF89" borderRadius="full" px={2.5} py={0.5} fontSize="11px" fontWeight="700">⏳ Pending KYC</Badge>;
    if (s === 'REJECTED') return <Badge bg="#FEF3F2" color="#B42318" borderWidth="1px" borderColor="#FECDCA" borderRadius="full" px={2.5} py={0.5} fontSize="11px" fontWeight="700">✕ Rejected</Badge>;
    return <Badge bg="#F2F4F7" color="#475467" borderWidth="1px" borderColor="#E4E7EC" borderRadius="full" px={2.5} py={0.5} fontSize="11px" fontWeight="700">Unverified</Badge>;
};

export const UserProfileWorkspace = ({ userId, initialTab = 'overview', onBack, onUserMutated }) => {
    const { user: currentAdmin } = useAuth();
    const isRootAdmin = String(currentAdmin?.role || '').toLowerCase() === 'admin';
    const isReadOnlySupport = ['support', 'support-team', 'editorial', 'editorial-team'].includes(
        String(currentAdmin?.role || '').toLowerCase().replace(/\s+/g, '-')
    );

    const [activeTab, setActiveTab] = useState(initialTab || 'overview');
    const [profileData, setProfileData] = useState(null);
    const [loading, setLoading] = useState(true);

    // Edit Personal Form state
    const [editForm, setEditForm] = useState({});
    const [savingProfile, setSavingProfile] = useState(false);

    // Status action modal state (Suspend / Ban / Reactivate)
    const [statusModal, setStatusModal] = useState(null); // { nextStatus, title }
    const [statusReason, setStatusReason] = useState('');
    const [savingStatus, setSavingStatus] = useState(false);

    // KYC Decision modal state
    const [kycModal, setKycModal] = useState(null); // 'VERIFIED' | 'REJECTED'
    const [kycRejectionReason, setKycRejectionReason] = useState('');
    const [kycDecisionMessage, setKycDecisionMessage] = useState('');
    const [savingKyc, setSavingKyc] = useState(false);
    const [docPreviewOpen, setDocPreviewOpen] = useState(false);

    // Wallet Adjustment modal state (Root Admin only)
    const [walletModalOpen, setWalletModalOpen] = useState(false);
    const [walletAdj, setWalletAdj] = useState({ direction: 'credit', amount: '', reason: '' });
    const [savingWalletAdj, setSavingWalletAdj] = useState(false);

    // Private Admin Note
    const [noteText, setNoteText] = useState('');
    const [savingNote, setSavingNote] = useState(false);

    useEffect(() => {
        if (initialTab) setActiveTab(initialTab);
    }, [initialTab]);

    const loadUserWorkspace = useCallback(async () => {
        if (!userId) return;
        setLoading(true);
        try {
            const res = await adminApi.getUserDetail(userId);
            setProfileData(res);
            if (res?.user) {
                setEditForm({
                    name: res.user.name || '',
                    display_name: res.user.display_name || '',
                    username: res.user.username || '',
                    email: res.user.email || '',
                    phone: res.user.phone || '',
                    date_of_birth: res.user.date_of_birth ? String(res.user.date_of_birth).slice(0, 10) : '',
                    country: res.user.country || '',
                    city: res.user.city || '',
                    address: res.user.address || '',
                    headline: res.user.headline || '',
                    bio: res.user.bio || '',
                    gender: res.user.gender || '',
                });
            }
        } catch (err) {
            toaster.error({ title: 'Load Error', description: err?.response?.data?.message || 'Unable to fetch user profile workspace.' });
        } finally {
            setLoading(false);
        }
    }, [userId]);

    useEffect(() => {
        loadUserWorkspace();
    }, [loadUserWorkspace]);

    const handleSaveProfile = async () => {
        setSavingProfile(true);
        try {
            const res = await adminApi.updateUserProfile(userId, editForm);
            toaster.success({ title: 'Profile Saved', description: res.message || 'User information updated.' });
            await loadUserWorkspace();
            onUserMutated?.();
        } catch (err) {
            toaster.error({ title: 'Save Failed', description: err?.response?.data?.message || 'Unable to update user profile.' });
        } finally {
            setSavingProfile(false);
        }
    };

    const handleConfirmStatusChange = async () => {
        if (!statusModal) return;
        if (['Suspended', 'Banned'].includes(statusModal.nextStatus) && !statusReason.trim()) {
            toaster.error({ title: 'Reason Required', description: `Enter a reason before setting account to ${statusModal.nextStatus}.` });
            return;
        }
        setSavingStatus(true);
        try {
            const res = await adminApi.updateUserStatus(userId, statusModal.nextStatus, statusReason.trim());
            toaster.success({ title: 'Account Updated', description: res.message });
            setStatusModal(null);
            setStatusReason('');
            await loadUserWorkspace();
            onUserMutated?.();
        } catch (err) {
            toaster.error({ title: 'Update Failed', description: err?.response?.data?.message || 'Unable to change account status.' });
        } finally {
            setSavingStatus(false);
        }
    };

    const handleConfirmKycDecision = async () => {
        if (!kycModal) return;
        if (kycModal === 'REJECTED' && !kycRejectionReason.trim()) {
            toaster.error({ title: 'Rejection Reason Required', description: 'Please provide an explicit reason for rejecting KYC verification.' });
            return;
        }
        setSavingKyc(true);
        try {
            const res = await adminApi.updateUserVerification(
                userId,
                kycModal,
                kycModal === 'REJECTED' ? kycRejectionReason.trim() : '',
                kycDecisionMessage.trim()
            );
            toaster.success({ title: 'KYC Decision Recorded', description: res.message });
            setKycModal(null);
            setKycRejectionReason('');
            setKycDecisionMessage('');
            await loadUserWorkspace();
            onUserMutated?.();
        } catch (err) {
            toaster.error({ title: 'KYC Error', description: err?.response?.data?.message || 'Unable to process verification decision.' });
        } finally {
            setSavingKyc(false);
        }
    };

    const handleWalletAdjustSubmit = async () => {
        if (!walletAdj.amount || Number(walletAdj.amount) <= 0 || !walletAdj.reason.trim()) {
            toaster.error({ title: 'Invalid Adjustment', description: 'Positive amount and audit reason are required.' });
            return;
        }
        setSavingWalletAdj(true);
        try {
            const res = await adminApi.walletAdjustment(userId, walletAdj);
            toaster.success({ title: 'Ledger Adjustment Posted', description: res.message });
            setWalletModalOpen(false);
            setWalletAdj({ direction: 'credit', amount: '', reason: '' });
            await loadUserWorkspace();
            onUserMutated?.();
        } catch (err) {
            toaster.error({ title: 'Adjustment Rejected', description: err?.response?.data?.message || 'Unable to adjust wallet.' });
        } finally {
            setSavingWalletAdj(false);
        }
    };

    const handleAddNote = async () => {
        if (!noteText.trim()) return;
        setSavingNote(true);
        try {
            await adminApi.addUserNote(userId, noteText.trim());
            setNoteText('');
            toaster.success({ title: 'Internal Note Added', description: 'Note logged privately to Admin Tower.' });
            await loadUserWorkspace();
        } catch (err) {
            toaster.error({ title: 'Note Failed', description: err?.response?.data?.message || 'Unable to save internal note.' });
        } finally {
            setSavingNote(false);
        }
    };

    const handleExportUserJsonCsv = () => {
        if (!profileData?.user) return;
        const txs = profileData.financial?.recent_transactions || [];
        exportRowsToCsv(
            `migratepay-user-${profileData.user.user_id_string || userId}-statement.csv`,
            ['TXN Code', 'Date', 'Type', 'Direction', 'Amount', 'Balance After', 'Description'],
            txs.map((t) => [t.txn_code, t.created_at, t.type, t.direction, t.amount, t.balance_after, t.description])
        );
        toaster.success({ title: 'User Data Exported', description: `${txs.length} transaction rows exported cleanly.` });
    };

    if (loading || !profileData) {
        return (
            <Flex py={20} justify="center" align="center" gap={3}>
                <Spinner size="md" color="#2563EB" />
                <Text fontSize="14px" fontWeight="600" color="#64748B">Loading User Profile Workspace...</Text>
            </Flex>
        );
    }

    const u = profileData.user;
    const fin = profileData.financial || {};
    const deals = profileData.deals || { stats: {}, items: [] };
    const comms = profileData.communications || { permitted: false, conversations: [], support_tickets: [] };
    const revRep = profileData.reviews_reports || { reviews_received: [], reviews_given: [], reports_submitted: [], reports_against: [] };
    const kyc = profileData.kyc || {};
    const sec = profileData.activity_security || {};
    const adminNotes = profileData.admin_notes || [];
    const uidDisplay = u.user_id_string || `USR-${u.id}`;
    const isSuspendedOrBanned = ['suspended', 'banned', 'inactive'].includes(String(u.status || '').toLowerCase());

    const TABS = [
        { id: 'overview', label: 'Overview' },
        { id: 'personal', label: 'Personal Information' },
        { id: 'financial', label: 'Financial Activity' },
        { id: 'deals', label: 'Deals & Projects' },
        { id: 'communications', label: 'Communications' },
        { id: 'reviews', label: 'Reviews & Reports' },
        { id: 'kyc', label: 'KYC & Verification', badge: kyc.status === 'PENDING' ? 'Pending' : null },
        { id: 'security', label: 'Activity & Security' },
    ];

    return (
        <VStack align="stretch" gap={5}>
            {/* Breadcrumb Header */}
            <HStack justify="space-between" flexWrap="wrap" gap={2}>
                <HStack gap={2} fontSize="13px">
                    <Button size="xs" variant="ghost" color="#2563EB" fontWeight="800" onClick={onBack}>
                        <HStack gap={1}><ArrowLeftIcon size={14} color="#2563EB" /><span>User Directory</span></HStack>
                    </Button>
                    <Text color="#94A3B8">/</Text>
                    <Text fontWeight="800" color="#0F172A">User Profile</Text>
                </HStack>
                <Button size="xs" variant="outline" borderRadius="lg" onClick={loadUserWorkspace}>
                    <HStack gap={1}><RefreshIcon size={12} /><span>Sync Profile</span></HStack>
                </Button>
            </HStack>

            {/* Identity Header Card */}
            <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" p={5} boxShadow="0 2px 12px rgba(15,23,42,0.04)">
                <Flex direction={{ base: 'column', lg: 'row' }} align={{ base: 'flex-start', lg: 'center' }} justify="space-between" gap={4}>
                    <HStack gap={4} align="center" flexWrap="wrap">
                        <Box position="relative" w="76px" h="76px" flexShrink={0}>
                            <Flex w="76px" h="76px" borderRadius="full" bg="linear-gradient(135deg, #1E3A8A 0%, #3B82F6 100%)" color="white" align="center" justify="center" fontSize="24px" fontWeight="900" overflow="hidden" borderWidth="3px" borderColor="#EFF6FF">
                                {u.profile_photo ? (
                                    <img src={u.profile_photo} alt={u.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                ) : (
                                    String(u.name || 'U').split(' ').map((x) => x[0]).slice(0, 2).join('').toUpperCase()
                                )}
                            </Flex>
                            {kyc.status === 'VERIFIED' && (
                                <Flex position="absolute" bottom="0" right="0" w="24px" h="24px" borderRadius="full" bg="#10B981" color="white" borderWidth="2px" borderColor="white" align="center" justify="center">
                                    <CheckCircleIcon size={13} color="white" />
                                </Flex>
                            )}
                        </Box>

                        <Box>
                            <HStack gap={2.5} flexWrap="wrap">
                                <Text fontSize="20px" fontWeight="900" color="#0F172A">{u.name}</Text>
                                <AccountStatusBadge status={u.status} />
                                <KycBadge status={kyc.status} />
                            </HStack>
                            <HStack gap={2} mt={1} flexWrap="wrap" fontSize="12.5px">
                                <Text color="#64748B" fontWeight="600">@{u.username || 'user'}</Text>
                                <Badge bg="#F5F3FF" color="#6D28D9" borderRadius="full" px={2.5} py={0.5} fontSize="11px" fontWeight="800">
                                    User ID: {uidDisplay}
                                </Badge>
                            </HStack>
                            <HStack gap={4} mt={2} flexWrap="wrap" fontSize="12px" color="#475467">
                                <Text fontWeight="600">{u.email}</Text>
                                <Text fontWeight="600">{u.phone || 'No phone on file'}</Text>
                                <Text color="#64748B">Joined: {formatShortDate(u.created_at)}</Text>
                                <Text color="#64748B">Last Active: {sec.last_login_at ? formatDateTime(sec.last_login_at) : '—'}</Text>
                            </HStack>
                        </Box>
                    </HStack>

                    <HStack gap={3} flexWrap="wrap" align="center">
                        <CompletionRing percentage={u.completion?.percentage ?? 0} />

                        {!isReadOnlySupport && (
                            <HStack gap={2} flexWrap="wrap">
                                <Button size="sm" bg="#155EEF" color="white" borderRadius="xl" fontWeight="700" onClick={() => setActiveTab('personal')}>
                                    <HStack gap={1.5}><EditIcon size={13} color="white" /><span>Edit Profile</span></HStack>
                                </Button>

                                {isSuspendedOrBanned ? (
                                    <Button
                                        size="sm"
                                        bg="#ECFDF3"
                                        color="#027A48"
                                        borderWidth="1px"
                                        borderColor="#ABEFC6"
                                        borderRadius="xl"
                                        fontWeight="700"
                                        onClick={() => setStatusModal({ nextStatus: 'Active', title: 'Reactivate Account' })}
                                    >
                                        Reactivate
                                    </Button>
                                ) : (
                                    <Button
                                        size="sm"
                                        bg="#FFFBEB"
                                        color="#B45309"
                                        borderWidth="1px"
                                        borderColor="#FDE68A"
                                        borderRadius="xl"
                                        fontWeight="700"
                                        onClick={() => setStatusModal({ nextStatus: 'Suspended', title: 'Suspend Account' })}
                                    >
                                        Suspend
                                    </Button>
                                )}

                                {String(u.status || '').toLowerCase() !== 'banned' && (
                                    <Button
                                        size="sm"
                                        bg="#FEF2F2"
                                        color="#B91C1C"
                                        borderWidth="1px"
                                        borderColor="#FECACA"
                                        borderRadius="xl"
                                        fontWeight="700"
                                        onClick={() => setStatusModal({ nextStatus: 'Banned', title: 'Ban Account' })}
                                    >
                                        <HStack gap={1}><BanIcon size={13} color="#B91C1C" /><span>Ban</span></HStack>
                                    </Button>
                                )}

                                {isRootAdmin && (
                                    <Button size="sm" variant="outline" borderRadius="xl" borderColor="#CBD5E1" fontWeight="700" onClick={() => setWalletModalOpen(true)}>
                                        Adjust Wallet
                                    </Button>
                                )}
                            </HStack>
                        )}
                    </HStack>
                </Flex>
            </Box>

            {/* 8 Profile Navigation Tabs */}
            <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" p={1.5} boxShadow="0 1px 6px rgba(15,23,42,0.03)">
                <HStack gap={1} overflowX="auto" flexWrap={{ base: 'nowrap', xl: 'wrap' }}>
                    {TABS.map((t) => {
                        const active = activeTab === t.id;
                        return (
                            <Button
                                key={t.id}
                                size="xs"
                                h="34px"
                                px={3.5}
                                borderRadius="xl"
                                bg={active ? '#155EEF' : 'transparent'}
                                color={active ? 'white' : '#475467'}
                                fontWeight="700"
                                flexShrink={0}
                                _hover={{ bg: active ? '#1D4ED8' : '#F1F5F9' }}
                                onClick={() => setActiveTab(t.id)}
                            >
                                <HStack gap={1.5}>
                                    <span>{t.label}</span>
                                    {t.badge && (
                                        <Badge bg={active ? 'whiteAlpha.300' : '#FEF3C7'} color={active ? 'white' : '#B45309'} borderRadius="full" fontSize="9.5px" px={1.5}>
                                            {t.badge}
                                        </Badge>
                                    )}
                                </HStack>
                            </Button>
                        );
                    })}
                </HStack>
            </Box>

            {/* TAB 1: OVERVIEW (Faithful 3x2 card layout + Internal Admin Notes) */}
            {activeTab === 'overview' && (
                <VStack align="stretch" gap={4}>
                    <SimpleGrid columns={{ base: 1, lg: 3 }} gap={4}>
                        {/* Financial Overview Card */}
                        <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" p={5} boxShadow="0 2px 10px rgba(15,23,42,0.03)">
                            <HStack gap={2} mb={2}><WalletIcon size={18} color="#2563EB" /><Text fontSize="14.5px" fontWeight="800">Financial Overview</Text></HStack>
                            <Text fontSize="11px" color="#64748B" textAlign="center">Authoritative Wallet Balance</Text>
                            <Text fontSize="26px" fontWeight="900" color="#0F172A" textAlign="center" my={1.5}>
                                {formatMoney(fin.available_balance)}
                            </Text>
                            <SimpleGrid columns={3} gap={2} textAlign="center" pt={3} borderTopWidth="1px" borderColor="#F1F5F9">
                                <Box><Text fontSize="10.5px" color="#64748B">Available</Text><Text fontSize="12.5px" fontWeight="800">{formatMoney(fin.available_balance)}</Text></Box>
                                <Box><Text fontSize="10.5px" color="#64748B">Escrow</Text><Text fontSize="12.5px" fontWeight="800" color="#7C3AED">{formatMoney(fin.escrow_balance)}</Text></Box>
                                <Box><Text fontSize="10.5px" color="#64748B">Pending Wdr</Text><Text fontSize="12.5px" fontWeight="800" color="#D97706">{formatMoney(fin.reserved_balance)}</Text></Box>
                            </SimpleGrid>
                            <SimpleGrid columns={3} gap={2} textAlign="center" mt={3} pt={2.5} borderTopWidth="1px" borderColor="#F1F5F9" fontSize="11px">
                                <Box><Text color="#64748B">Deposits</Text><Text fontWeight="700">{formatMoney(fin.total_deposits)}</Text></Box>
                                <Box><Text color="#64748B">Withdrawals</Text><Text fontWeight="700">{formatMoney(fin.total_withdrawals)}</Text></Box>
                                <Box><Text color="#64748B">Refunds</Text><Text fontWeight="700">{formatMoney(fin.total_refunds)}</Text></Box>
                            </SimpleGrid>
                        </Box>

                        {/* Personal Information Summary Card */}
                        <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" p={5} boxShadow="0 2px 10px rgba(15,23,42,0.03)">
                            <HStack gap={2} mb={3}><UsersIcon size={18} color="#2563EB" /><Text fontSize="14.5px" fontWeight="800">Personal Information</Text></HStack>
                            <VStack align="stretch" gap={2} fontSize="12.5px">
                                <Flex justify="space-between"><Text color="#64748B">Full Name</Text><Text fontWeight="700">{u.name}</Text></Flex>
                                <Flex justify="space-between"><Text color="#64748B">Email</Text><Text fontWeight="700" truncate maxW="170px">{u.email}</Text></Flex>
                                <Flex justify="space-between"><Text color="#64748B">Phone</Text><Text fontWeight="700">{u.phone || '—'}</Text></Flex>
                                <Flex justify="space-between"><Text color="#64748B">Date of Birth</Text><Text fontWeight="700">{u.date_of_birth ? formatShortDate(u.date_of_birth) : '—'}</Text></Flex>
                                <Flex justify="space-between"><Text color="#64748B">Location</Text><Text fontWeight="700">{[u.city, u.country].filter(Boolean).join(', ') || u.address || '—'}</Text></Flex>
                            </VStack>
                            <Flex justify="flex-end" mt={3}>
                                <Button size="xs" variant="ghost" color="#2563EB" fontWeight="700" onClick={() => setActiveTab('personal')}>View Details →</Button>
                            </Flex>
                        </Box>

                        {/* Recent Activity Card */}
                        <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" p={5} boxShadow="0 2px 10px rgba(15,23,42,0.03)">
                            <Flex justify="space-between" align="center" mb={3}>
                                <HStack gap={2}><ClockIcon size={17} color="#2563EB" /><Text fontSize="14.5px" fontWeight="800">Recent Activity</Text></HStack>
                                <Button size="xs" variant="ghost" color="#2563EB" fontWeight="700" onClick={() => setActiveTab('security')}>View All →</Button>
                            </Flex>
                            <VStack align="stretch" gap={2}>
                                {(sec.audit_events || []).slice(0, 4).length === 0 ? (
                                    <Text fontSize="12px" color="#94A3B8">No audit activity recorded yet.</Text>
                                ) : sec.audit_events.slice(0, 4).map((ev, i) => (
                                    <Box key={i} fontSize="11.5px" pb={1.5} borderBottomWidth="1px" borderColor="#F8FAFC">
                                        <Text fontWeight="700" color="#0F172A" noOfLines={1}>{ev.description || ev.action}</Text>
                                        <Text fontSize="10px" color="#64748B">{formatDateTime(ev.timestamp)}</Text>
                                    </Box>
                                ))}
                            </VStack>
                        </Box>

                        {/* Deal Performance Card */}
                        <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" p={5} boxShadow="0 2px 10px rgba(15,23,42,0.03)">
                            <HStack gap={2} mb={3}><ShieldIcon size={18} color="#2563EB" /><Text fontSize="14.5px" fontWeight="800">Deal Performance</Text></HStack>
                            <SimpleGrid columns={4} gap={2} textAlign="center" my={2}>
                                <Box><Text fontSize="10.5px" color="#64748B">Total</Text><Text fontSize="18px" fontWeight="900">{deals.stats.total || 0}</Text></Box>
                                <Box><Text fontSize="10.5px" color="#64748B">Ongoing</Text><Text fontSize="18px" fontWeight="900" color="#2563EB">{deals.stats.ongoing || 0}</Text></Box>
                                <Box><Text fontSize="10.5px" color="#64748B">Done</Text><Text fontSize="18px" fontWeight="900" color="#059669">{deals.stats.completed || 0}</Text></Box>
                                <Box><Text fontSize="10.5px" color="#64748B">Disputed</Text><Text fontSize="18px" fontWeight="900" color="#DC2626">{deals.stats.disputed || 0}</Text></Box>
                            </SimpleGrid>
                            <Flex justify="space-between" align="center" pt={3} mt={2} borderTopWidth="1px" borderColor="#F1F5F9">
                                <Text fontSize="11.5px" color="#64748B">Total Deal Volume: <strong>{formatMoney(deals.stats.total_value)}</strong></Text>
                                <Button size="xs" variant="ghost" color="#2563EB" fontWeight="700" onClick={() => setActiveTab('deals')}>View All Deals →</Button>
                            </Flex>
                        </Box>

                        {/* Profile Verification Summary Card */}
                        <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" p={5} boxShadow="0 2px 10px rgba(15,23,42,0.03)">
                            <Flex justify="space-between" align="center" mb={3}>
                                <HStack gap={2}><CheckCircleIcon size={18} color="#10B981" /><Text fontSize="14.5px" fontWeight="800">Profile Verification</Text></HStack>
                                <Button size="xs" variant="ghost" color="#2563EB" fontWeight="700" onClick={() => setActiveTab('kyc')}>Manage KYC →</Button>
                            </Flex>
                            <Flex justify="space-between" align="center">
                                <VStack align="flex-start" gap={2} fontSize="12.5px">
                                    <HStack gap={2}><CheckCircleIcon size={14} color={u.email_verified ? '#10B981' : '#CBD5E1'} /><Text fontWeight="600">Email {u.email_verified ? 'Verified' : 'Unverified'}</Text></HStack>
                                    <HStack gap={2}><CheckCircleIcon size={14} color={u.phone_verified ? '#10B981' : '#CBD5E1'} /><Text fontWeight="600">Phone {u.phone_verified ? 'Verified' : 'Unverified'}</Text></HStack>
                                    <HStack gap={2}><CheckCircleIcon size={14} color={kyc.status === 'VERIFIED' ? '#10B981' : kyc.status === 'PENDING' ? '#F59E0B' : '#CBD5E1'} /><Text fontWeight="600">KYC Status: {kyc.status}</Text></HStack>
                                </VStack>
                                <Flex w="60px" h="60px" borderRadius="full" bg={kyc.status === 'VERIFIED' ? '#ECFDF3' : '#F8FAFC'} align="center" justify="center">
                                    <CheckCircleIcon size={28} color={kyc.status === 'VERIFIED' ? '#10B981' : '#94A3B8'} />
                                </Flex>
                            </Flex>
                        </Box>

                        {/* Quick Actions Card */}
                        <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" p={5} boxShadow="0 2px 10px rgba(15,23,42,0.03)">
                            <Text fontSize="14.5px" fontWeight="800" mb={3}>Quick Actions</Text>
                            <SimpleGrid columns={2} gap={2.5}>
                                <Button size="xs" h="36px" variant="outline" borderRadius="xl" fontWeight="700" onClick={() => setActiveTab('financial')}>View Transactions</Button>
                                <Button size="xs" h="36px" variant="outline" borderRadius="xl" fontWeight="700" onClick={() => setActiveTab('deals')}>View Deal History</Button>
                                <Button size="xs" h="36px" variant="outline" borderRadius="xl" fontWeight="700" onClick={() => setActiveTab('communications')}>View Messages</Button>
                                <Button size="xs" h="36px" variant="outline" borderRadius="xl" fontWeight="700" onClick={handleExportUserJsonCsv}>Export User Data</Button>
                            </SimpleGrid>
                        </Box>
                    </SimpleGrid>

                    {/* Private Internal Admin Notes (Invisible to Users) */}
                    <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" p={5} boxShadow="0 2px 10px rgba(15,23,42,0.03)">
                        <Flex justify="space-between" align="center" mb={3}>
                            <HStack gap={2}>
                                <LockIcon size={16} color="#7C3AED" />
                                <Text fontSize="14.5px" fontWeight="800" color="#0F172A">Private Internal Admin Notes</Text>
                            </HStack>
                            <Badge bg="#F5F3FF" color="#6D28D9" borderRadius="full" px={2.5} fontSize="10.5px">Admin-Only · Hidden From User</Badge>
                        </Flex>

                        {!isReadOnlySupport && (
                            <HStack gap={2.5} mb={4}>
                                <Input
                                    size="sm"
                                    h="36px"
                                    borderRadius="xl"
                                    placeholder="Record internal investigation findings or compliance notes..."
                                    value={noteText}
                                    onChange={(e) => setNoteText(e.target.value)}
                                />
                                <Button size="sm" h="36px" px={5} bg="#155EEF" color="white" borderRadius="xl" disabled={savingNote || !noteText.trim()} onClick={handleAddNote}>
                                    {savingNote ? 'Saving...' : 'Add Note'}
                                </Button>
                            </HStack>
                        )}

                        {adminNotes.length === 0 ? (
                            <Text fontSize="12px" color="#94A3B8">No internal investigation notes recorded for this account.</Text>
                        ) : (
                            <VStack align="stretch" gap={2}>
                                {adminNotes.map((n) => (
                                    <Box key={n.id} bg="#F8FAFC" borderRadius="xl" p={3} borderWidth="1px" borderColor="#E2E8F0">
                                        <Text fontSize="12.5px" color="#0F172A" fontWeight="600">{n.note}</Text>
                                        <Text fontSize="10.5px" color="#64748B" mt={1}>
                                            Recorded by {n.admin?.name || 'Admin'} ({n.admin?.role || 'staff'}) · {formatDateTime(n.created_at)}
                                        </Text>
                                    </Box>
                                ))}
                            </VStack>
                        )}
                    </Box>
                </VStack>
            )}

            {/* TAB 2: PERSONAL INFORMATION */}
            {activeTab === 'personal' && (
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" p={6}>
                    <Flex justify="space-between" align="center" mb={4} flexWrap="wrap" gap={2}>
                        <Box>
                            <Text fontSize="16px" fontWeight="900">Personal &amp; Account Information</Text>
                            <Text fontSize="12px" color="#64748B">
                                Modifying verified legal name or date of birth on a Verified user resets KYC status cleanly for re-verification.
                            </Text>
                        </Box>
                    </Flex>
                    <SimpleGrid columns={{ base: 1, sm: 2, md: 3 }} gap={4}>
                        {[
                            { label: 'Full Legal Name *', key: 'name' },
                            { label: 'Display Name', key: 'display_name' },
                            { label: 'Username', key: 'username' },
                            { label: 'Email Address *', key: 'email' },
                            { label: 'Phone Number', key: 'phone' },
                            { label: 'Date of Birth', key: 'date_of_birth', type: 'date' },
                            { label: 'Country', key: 'country' },
                            { label: 'City', key: 'city' },
                            { label: 'Gender', key: 'gender' },
                        ].map((f) => (
                            <Box key={f.key}>
                                <Text fontSize="11.5px" fontWeight="700" color="#334155" mb={1}>{f.label}</Text>
                                <Input
                                    type={f.type || 'text'}
                                    size="sm"
                                    h="36px"
                                    borderRadius="xl"
                                    disabled={isReadOnlySupport}
                                    value={editForm[f.key] || ''}
                                    onChange={(e) => setEditForm((p) => ({ ...p, [f.key]: e.target.value }))}
                                />
                            </Box>
                        ))}
                    </SimpleGrid>
                    <SimpleGrid columns={{ base: 1, sm: 2 }} gap={4} mt={4}>
                        <Box>
                            <Text fontSize="11.5px" fontWeight="700" mb={1}>Street Address</Text>
                            <Input size="sm" h="36px" borderRadius="xl" disabled={isReadOnlySupport} value={editForm.address || ''} onChange={(e) => setEditForm((p) => ({ ...p, address: e.target.value }))} />
                        </Box>
                        <Box>
                            <Text fontSize="11.5px" fontWeight="700" mb={1}>Professional Headline</Text>
                            <Input size="sm" h="36px" borderRadius="xl" disabled={isReadOnlySupport} value={editForm.headline || ''} onChange={(e) => setEditForm((p) => ({ ...p, headline: e.target.value }))} />
                        </Box>
                    </SimpleGrid>
                    <Box mt={4}>
                        <Text fontSize="11.5px" fontWeight="700" mb={1}>Bio</Text>
                        <Textarea rows={3} borderRadius="xl" disabled={isReadOnlySupport} value={editForm.bio || ''} onChange={(e) => setEditForm((p) => ({ ...p, bio: e.target.value }))} />
                    </Box>
                    {!isReadOnlySupport && (
                        <Flex justify="flex-end" mt={5}>
                            <Button size="sm" bg="#155EEF" color="white" borderRadius="xl" px={6} disabled={savingProfile} onClick={handleSaveProfile}>
                                {savingProfile ? 'Saving Changes...' : 'Save User Information'}
                            </Button>
                        </Flex>
                    )}
                </Box>
            )}

            {/* TAB 3: FINANCIAL ACTIVITY */}
            {activeTab === 'financial' && (
                <VStack align="stretch" gap={4}>
                    <SimpleGrid columns={{ base: 2, sm: 3, xl: 6 }} gap={3}>
                        {[
                            { l: 'Available', v: fin.available_balance, c: '#1D4ED8' },
                            { l: 'Reserved (Wdr)', v: fin.reserved_balance, c: '#D97706' },
                            { l: 'Escrow Locked', v: fin.escrow_balance, c: '#7C3AED' },
                            { l: 'Total Deposits', v: fin.total_deposits, c: '#059669' },
                            { l: 'Total Withdrawals', v: fin.total_withdrawals, c: '#0F172A' },
                            { l: 'Refunds', v: fin.total_refunds, c: '#0D9488' },
                        ].map((m) => (
                            <Box key={m.l} bg="white" borderRadius="xl" borderWidth="1px" borderColor="#EAECF0" p={3.5}>
                                <Text fontSize="11px" color="#64748B" fontWeight="700">{m.l}</Text>
                                <Text fontSize="16px" fontWeight="900" color={m.c}>{formatMoney(m.v)}</Text>
                            </Box>
                        ))}
                    </SimpleGrid>

                    <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" overflow="hidden">
                        <Flex p={4} justify="space-between" align="center" borderBottomWidth="1px" borderColor="#F1F5F9">
                            <Text fontSize="15px" fontWeight="800">Authoritative User Ledger Entries ({fin.recent_transactions?.length || 0})</Text>
                            {isRootAdmin && (
                                <Button size="xs" bg="#155EEF" color="white" borderRadius="lg" onClick={() => setWalletModalOpen(true)}>
                                    Execute Ledger Adjustment
                                </Button>
                            )}
                        </Flex>
                        <Box overflowX="auto" maxH="400px" overflowY="auto">
                            <Table.Root size="sm">
                                <Table.Header bg="#F8FAFC">
                                    <Table.Row>
                                        <Table.ColumnHeader py={2.5} px={3} fontSize="11px">TXN</Table.ColumnHeader>
                                        <Table.ColumnHeader py={2.5} px={3} fontSize="11px">Date</Table.ColumnHeader>
                                        <Table.ColumnHeader py={2.5} px={3} fontSize="11px">Type</Table.ColumnHeader>
                                        <Table.ColumnHeader py={2.5} px={3} fontSize="11px">Description</Table.ColumnHeader>
                                        <Table.ColumnHeader py={2.5} px={3} fontSize="11px" textAlign="right">Amount</Table.ColumnHeader>
                                        <Table.ColumnHeader py={2.5} px={3} fontSize="11px" textAlign="right">Balance After</Table.ColumnHeader>
                                    </Table.Row>
                                </Table.Header>
                                <Table.Body>
                                    {(fin.recent_transactions || []).length === 0 ? (
                                        <Table.Row><Table.Cell colSpan={6} py={8} textAlign="center" fontSize="12px" color="#94A3B8">No financial transactions yet.</Table.Cell></Table.Row>
                                    ) : fin.recent_transactions.map((tx) => (
                                        <Table.Row key={tx.id}>
                                            <Table.Cell py={2.5} px={3} fontWeight="800" fontSize="12px" color="#1D4ED8">{tx.txn_code}</Table.Cell>
                                            <Table.Cell py={2.5} px={3} fontSize="11.5px">{formatDateTime(tx.created_at)}</Table.Cell>
                                            <Table.Cell py={2.5} px={3}><Badge borderRadius="full" px={2} fontSize="10px">{tx.type}</Badge></Table.Cell>
                                            <Table.Cell py={2.5} px={3} fontSize="12px" maxW="280px" truncate>{tx.description}</Table.Cell>
                                            <Table.Cell py={2.5} px={3} textAlign="right" fontWeight="800" color={tx.direction === 'credit' ? '#059669' : '#DC2626'}>
                                                {tx.direction === 'credit' ? '+' : '-'}{formatMoney(tx.amount)}
                                            </Table.Cell>
                                            <Table.Cell py={2.5} px={3} textAlign="right" fontWeight="700">{formatMoney(tx.balance_after)}</Table.Cell>
                                        </Table.Row>
                                    ))}
                                </Table.Body>
                            </Table.Root>
                        </Box>
                    </Box>
                </VStack>
            )}

            {/* TAB 4: DEALS & PROJECTS */}
            {activeTab === 'deals' && (
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" overflow="hidden">
                    <Flex p={4} justify="space-between" align="center" borderBottomWidth="1px" borderColor="#F1F5F9">
                        <Text fontSize="15px" fontWeight="800">Escrow Deals &amp; Projects ({deals.stats.total || 0})</Text>
                        <Text fontSize="12px" color="#64748B">Total Value: <strong>{formatMoney(deals.stats.total_value)}</strong></Text>
                    </Flex>
                    <Box overflowX="auto">
                        <Table.Root size="sm">
                            <Table.Header bg="#F8FAFC">
                                <Table.Row>
                                    <Table.ColumnHeader py={2.5} px={3} fontSize="11px">Deal ID</Table.ColumnHeader>
                                    <Table.ColumnHeader py={2.5} px={3} fontSize="11px">Title</Table.ColumnHeader>
                                    <Table.ColumnHeader py={2.5} px={3} fontSize="11px">User Role</Table.ColumnHeader>
                                    <Table.ColumnHeader py={2.5} px={3} fontSize="11px" textAlign="right">Amount</Table.ColumnHeader>
                                    <Table.ColumnHeader py={2.5} px={3} fontSize="11px" textAlign="right">Platform Fee</Table.ColumnHeader>
                                    <Table.ColumnHeader py={2.5} px={3} fontSize="11px">Status</Table.ColumnHeader>
                                    <Table.ColumnHeader py={2.5} px={3} fontSize="11px">Created</Table.ColumnHeader>
                                </Table.Row>
                            </Table.Header>
                            <Table.Body>
                                {deals.items.length === 0 ? (
                                    <Table.Row><Table.Cell colSpan={7} py={8} textAlign="center" fontSize="12px" color="#94A3B8">User has not participated in any escrow deals.</Table.Cell></Table.Row>
                                ) : deals.items.map((d) => {
                                    const asBuyer = (d.initiator_id === u.id && d.initiator_role === 'buyer') || (d.counterparty_id === u.id && d.initiator_role === 'seller');
                                    return (
                                        <Table.Row key={d.id}>
                                            <Table.Cell py={2.5} px={3} fontWeight="800" color="#1D4ED8" fontSize="12px">{d.deal_id}</Table.Cell>
                                            <Table.Cell py={2.5} px={3} fontSize="12px" fontWeight="700">{d.title}</Table.Cell>
                                            <Table.Cell py={2.5} px={3}><Badge bg={asBuyer ? '#EFF6FF' : '#ECFDF3'} color={asBuyer ? '#1D4ED8' : '#027A48'} borderRadius="full" px={2}>{asBuyer ? 'Buyer' : 'Seller'}</Badge></Table.Cell>
                                            <Table.Cell py={2.5} px={3} textAlign="right" fontWeight="800">{formatMoney(d.amount)}</Table.Cell>
                                            <Table.Cell py={2.5} px={3} textAlign="right" fontSize="12px">{formatMoney(d.charge_total)}</Table.Cell>
                                            <Table.Cell py={2.5} px={3}><Badge borderRadius="full" px={2}>{d.status}</Badge></Table.Cell>
                                            <Table.Cell py={2.5} px={3} fontSize="11.5px" color="#64748B">{formatShortDate(d.created_at)}</Table.Cell>
                                        </Table.Row>
                                    );
                                })}
                            </Table.Body>
                        </Table.Root>
                    </Box>
                </Box>
            )}

            {/* TAB 5: COMMUNICATIONS */}
            {activeTab === 'communications' && (
                <SimpleGrid columns={{ base: 1, lg: 2 }} gap={4}>
                    <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" p={5}>
                        <Text fontSize="15px" fontWeight="800" mb={3}>Connect Conversations ({comms.conversations?.length || 0})</Text>
                        {!comms.permitted ? (
                            <Text fontSize="12.5px" color="#64748B">Your staff role is not permitted to inspect user communications.</Text>
                        ) : comms.conversations.length === 0 ? (
                            <Text fontSize="12.5px" color="#94A3B8">No Connect conversations recorded.</Text>
                        ) : (
                            <VStack align="stretch" gap={2.5}>
                                {comms.conversations.map((c) => (
                                    <Box key={c.id} p={3} bg="#F8FAFC" borderRadius="xl" borderWidth="1px" borderColor="#E2E8F0">
                                        <Flex justify="space-between" fontSize="12.5px" fontWeight="700">
                                            <Text>Conversation #{c.id}</Text>
                                            <Badge borderRadius="full">{c.messages_count || 0} msgs</Badge>
                                        </Flex>
                                        <Text fontSize="11px" color="#64748B" mt={1}>
                                            Participants: {(c.participants || []).map((p) => p.user?.name || `User #${p.user_id}`).join(', ')}
                                        </Text>
                                        <Text fontSize="10.5px" color="#94A3B8" mt={0.5}>Last updated: {formatDateTime(c.updated_at)}</Text>
                                    </Box>
                                ))}
                            </VStack>
                        )}
                    </Box>

                    <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" p={5}>
                        <Text fontSize="15px" fontWeight="800" mb={3}>Support Tickets ({comms.support_tickets?.length || 0})</Text>
                        {comms.support_tickets.length === 0 ? (
                            <Text fontSize="12.5px" color="#94A3B8">No support tickets submitted by this user.</Text>
                        ) : (
                            <VStack align="stretch" gap={2.5}>
                                {comms.support_tickets.map((t) => (
                                    <Box key={t.id} p={3} bg="#F8FAFC" borderRadius="xl" borderWidth="1px" borderColor="#E2E8F0">
                                        <Flex justify="space-between" align="center">
                                            <Text fontSize="12.5px" fontWeight="700">{t.subject}</Text>
                                            <Badge borderRadius="full">{t.status}</Badge>
                                        </Flex>
                                        <Text fontSize="10.5px" color="#64748B" mt={1}>{formatDateTime(t.created_at)}</Text>
                                    </Box>
                                ))}
                            </VStack>
                        )}
                    </Box>
                </SimpleGrid>
            )}

            {/* TAB 6: REVIEWS & REPORTS */}
            {activeTab === 'reviews' && (
                <SimpleGrid columns={{ base: 1, lg: 2 }} gap={4}>
                    <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" p={5}>
                        <Text fontSize="15px" fontWeight="800" mb={3}>Reviews Received ({revRep.reviews_received?.length || 0})</Text>
                        {(revRep.reviews_received || []).length === 0 ? (
                            <Text fontSize="12.5px" color="#94A3B8">No counterparty reviews received yet.</Text>
                        ) : revRep.reviews_received.map((r) => {
                            const avg = (((r.communication || 0) + (r.behavior || 0) + (r.delivery || 0) + (r.reliability || 0)) / 4).toFixed(1);
                            return (
                                <Box key={r.id} p={3} bg="#F8FAFC" borderRadius="xl" mb={2.5}>
                                    <Flex justify="space-between" fontSize="12.5px">
                                        <Text fontWeight="800">From {r.reviewer?.name || 'Counterparty'} ({r.deal?.deal_id})</Text>
                                        <Badge bg="#FEF3C7" color="#92400E" borderRadius="full">★ {avg}</Badge>
                                    </Flex>
                                    <Text fontSize="12px" color="#334155" mt={1}>{r.comment || 'No comment text'}</Text>
                                </Box>
                            );
                        })}
                    </Box>

                    <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" p={5}>
                        <Text fontSize="15px" fontWeight="800" mb={3}>Dispute Reports ({(revRep.reports_against?.length || 0) + (revRep.reports_submitted?.length || 0)})</Text>
                        {[...(revRep.reports_against || []), ...(revRep.reports_submitted || [])].length === 0 ? (
                            <Text fontSize="12.5px" color="#94A3B8">Clean record — no dispute reports involving this user.</Text>
                        ) : [...(revRep.reports_against || []), ...(revRep.reports_submitted || [])].map((rep) => (
                            <Box key={rep.id} p={3} bg="#FEF2F2" borderRadius="xl" borderWidth="1px" borderColor="#FECACA" mb={2.5}>
                                <Flex justify="space-between" fontSize="12.5px">
                                    <Text fontWeight="800">{rep.reason} ({rep.deal?.deal_id})</Text>
                                    <Badge colorScheme="red">{rep.status}</Badge>
                                </Flex>
                                <Text fontSize="12px" color="#475467" mt={1}>{rep.description}</Text>
                            </Box>
                        ))}
                    </Box>
                </SimpleGrid>
            )}

            {/* TAB 7: AUTHORITATIVE KYC & VERIFICATION */}
            {activeTab === 'kyc' && (
                <VStack align="stretch" gap={4}>
                    <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" p={6}>
                        <Flex justify="space-between" align={{ base: 'flex-start', md: 'center' }} direction={{ base: 'column', md: 'row' }} gap={4} pb={4} borderBottomWidth="1px" borderColor="#F1F5F9">
                            <Box>
                                <HStack gap={2.5} mb={1}>
                                    <Text fontSize="17px" fontWeight="900">Authoritative KYC Verification Workspace</Text>
                                    <KycBadge status={kyc.status} />
                                </HStack>
                                <Text fontSize="12.5px" color="#64748B">
                                    Submitted: {kyc.submitted_at ? formatDateTime(kyc.submitted_at) : 'Not submitted yet'} · Reviewed By: {kyc.verified_by?.name || '—'}
                                </Text>
                            </Box>

                            {kyc.can_review && (
                                <HStack gap={2.5}>
                                    {kyc.status !== 'VERIFIED' && (
                                        <Button
                                            size="sm"
                                            bg="#10B981"
                                            color="white"
                                            borderRadius="xl"
                                            fontWeight="800"
                                            _hover={{ bg: '#059669' }}
                                            onClick={() => setKycModal('VERIFIED')}
                                        >
                                            <HStack gap={1.5}><CheckCircleIcon size={14} color="white" /><span>Approve Verification</span></HStack>
                                        </Button>
                                    )}
                                    {kyc.status !== 'REJECTED' && (
                                        <Button
                                            size="sm"
                                            bg="#DC2626"
                                            color="white"
                                            borderRadius="xl"
                                            fontWeight="800"
                                            _hover={{ bg: '#B91C1C' }}
                                            onClick={() => setKycModal('REJECTED')}
                                        >
                                            <HStack gap={1.5}><AlertCircleIcon size={14} color="white" /><span>Reject Verification</span></HStack>
                                        </Button>
                                    )}
                                </HStack>
                            )}
                        </Flex>

                        <SimpleGrid columns={{ base: 1, lg: 2 }} gap={5} mt={5}>
                            <VStack align="stretch" gap={2.5} bg="#F8FAFC" p={4} borderRadius="xl" fontSize="12.5px">
                                <Text fontSize="13.5px" fontWeight="800" mb={1}>Submitted Identity Information</Text>
                                <Flex justify="space-between"><Text color="#64748B">Full Legal Name</Text><Text fontWeight="700">{u.name}</Text></Flex>
                                <Flex justify="space-between"><Text color="#64748B">Date of Birth</Text><Text fontWeight="700">{u.date_of_birth ? formatShortDate(u.date_of_birth) : '—'}</Text></Flex>
                                <Flex justify="space-between"><Text color="#64748B">Document Type</Text><Text fontWeight="700">{kyc.id_type || '—'}</Text></Flex>
                                <Flex justify="space-between"><Text color="#64748B">ID / NID Number</Text><Text fontWeight="800">{kyc.nid_number || (kyc.has_document ? 'Restricted' : '—')}</Text></Flex>
                                {kyc.verification_note && (
                                    <Box pt={2} borderTopWidth="1px" borderColor="#E2E8F0">
                                        <Text fontSize="11px" color="#64748B">Submission / Decision Note</Text>
                                        <Text fontWeight="600">{kyc.verification_note}</Text>
                                    </Box>
                                )}
                                {kyc.rejection_reason && (
                                    <Box p={2.5} bg="#FEF2F2" borderRadius="lg" borderWidth="1px" borderColor="#FECACA">
                                        <Text fontSize="11px" fontWeight="800" color="#991B1B">Current Rejection Reason</Text>
                                        <Text fontSize="12px" color="#B91C1C">{kyc.rejection_reason}</Text>
                                    </Box>
                                )}
                            </VStack>

                            {/* Private Document Access Card */}
                            <Box bg="#F8FAFC" p={4} borderRadius="xl" borderWidth="1px" borderColor="#E2E8F0">
                                <Flex justify="space-between" align="center" mb={3}>
                                    <Text fontSize="13.5px" fontWeight="800">Private Identity Document</Text>
                                    <Badge bg="#EEF2FF" color="#3730A3" borderRadius="full" px={2} fontSize="10px">Private Vault Stream</Badge>
                                </Flex>
                                {!kyc.can_review ? (
                                    <Text fontSize="12px" color="#64748B">Only Root Admins and Co-Admins are authorized to view private KYC identity files.</Text>
                                ) : !kyc.has_document ? (
                                    <Text fontSize="12px" color="#94A3B8">No KYC document uploaded by user yet.</Text>
                                ) : (
                                    <VStack align="stretch" gap={3}>
                                        <Box bg="white" borderRadius="xl" p={2.5} borderWidth="1px" borderColor="#CBD5E1" textAlign="center">
                                            {String(u.kyc_document_path || '').toLowerCase().endsWith('.pdf') ? (
                                                <Text fontSize="12.5px" fontWeight="700" py={4}>PDF Document Stored Securely</Text>
                                            ) : (
                                                <img
                                                    src={kyc.document_stream_url}
                                                    alt="KYC Document"
                                                    style={{ maxHeight: '190px', margin: '0 auto', borderRadius: '8px', objectFit: 'contain' }}
                                                />
                                            )}
                                        </Box>
                                        <HStack gap={2}>
                                            <Button size="xs" variant="outline" bg="white" onClick={() => setDocPreviewOpen(true)}>
                                                <HStack gap={1}><EyeIcon size={12} /><span>Full Preview</span></HStack>
                                            </Button>
                                            <a href={kyc.document_stream_url} target="_blank" rel="noopener noreferrer">
                                                <Button size="xs" bg="#155EEF" color="white">
                                                    <HStack gap={1}><DownloadIcon size={12} color="white" /><span>Open Secure File</span></HStack>
                                                </Button>
                                            </a>
                                        </HStack>
                                    </VStack>
                                )}
                            </Box>
                        </SimpleGrid>

                        {/* KYC Review History */}
                        <Box mt={5}>
                            <Text fontSize="13.5px" fontWeight="800" mb={2.5}>Immutable Verification History</Text>
                            {(kyc.history || []).length === 0 ? (
                                <Text fontSize="12px" color="#94A3B8">No verification events recorded.</Text>
                            ) : (
                                <VStack align="stretch" gap={2}>
                                    {[...kyc.history].reverse().map((h, idx) => (
                                        <Box key={idx} p={3} bg="#F8FAFC" borderRadius="xl" borderWidth="1px" borderColor="#E2E8F0" fontSize="12px">
                                            <Flex justify="space-between" fontWeight="800">
                                                <Text textTransform="uppercase">{h.action} ({h.from_status || '—'} → {h.status})</Text>
                                                <Text color="#64748B" fontWeight="600">{formatDateTime(h.timestamp)}</Text>
                                            </Flex>
                                            <Text fontSize="11.5px" color="#475467" mt={0.5}>Actor: {h.actor_name}</Text>
                                            {h.reason && <Text fontSize="11.5px" color="#DC2626" mt={0.5}>Reason: {h.reason}</Text>}
                                            {h.decision_message && <Text fontSize="11.5px" color="#1D4ED8" mt={0.5}>Message: {h.decision_message}</Text>}
                                            {h.note && <Text fontSize="11.5px" color="#334155" mt={0.5}>User Note: {h.note}</Text>}
                                        </Box>
                                    ))}
                                </VStack>
                            )}
                        </Box>
                    </Box>
                </VStack>
            )}

            {/* TAB 8: ACTIVITY & SECURITY */}
            {activeTab === 'security' && (
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" p={6}>
                    <SimpleGrid columns={{ base: 1, sm: 3 }} gap={4} mb={5}>
                        <Box bg="#F8FAFC" p={4} borderRadius="xl"><Text fontSize="11px" color="#64748B">Last Authenticated Login</Text><Text fontWeight="800" fontSize="13px">{sec.last_login_at ? formatDateTime(sec.last_login_at) : 'Not recorded'}</Text><Text fontSize="11px" color="#64748B">IP: {sec.last_login_ip || '—'}</Text></Box>
                        <Box bg="#F8FAFC" p={4} borderRadius="xl"><Text fontSize="11px" color="#64748B">Two-Factor Auth (2FA)</Text><Text fontWeight="800" fontSize="13px" color={sec.two_factor_enabled ? '#059669' : '#64748B'}>{sec.two_factor_enabled ? 'Enabled & Confirmed' : 'Not Enabled'}</Text></Box>
                        <Box bg="#F8FAFC" p={4} borderRadius="xl"><Text fontSize="11px" color="#64748B">Restriction Record</Text><Text fontWeight="800" fontSize="12.5px" color="#B91C1C">{sec.ban_reason || sec.suspension_reason || 'None — Active Good Standing'}</Text></Box>
                    </SimpleGrid>

                    <Text fontSize="14px" fontWeight="800" mb={3}>Auditable Security &amp; Admin Event Log</Text>
                    {(sec.audit_events || []).length === 0 ? (
                        <Text fontSize="12.5px" color="#94A3B8">No audit log events recorded for this account yet.</Text>
                    ) : (
                        <VStack align="stretch" gap={2}>
                            {sec.audit_events.map((ev, idx) => (
                                <Flex key={idx} justify="space-between" align="flex-start" p={3} bg="#F8FAFC" borderRadius="xl" borderWidth="1px" borderColor="#E2E8F0" fontSize="12px" gap={3}>
                                    <Box>
                                        <Badge bg="#EFF6FF" color="#1D4ED8" mb={1}>{ev.action}</Badge>
                                        <Text fontWeight="700" color="#0F172A">{ev.description}</Text>
                                        <Text fontSize="11px" color="#64748B">Actor: {ev.staff_email} · IP: {ev.ip_address}</Text>
                                    </Box>
                                    <Text fontSize="11px" color="#64748B" whiteSpace="nowrap">{formatDateTime(ev.timestamp)}</Text>
                                </Flex>
                            ))}
                        </VStack>
                    )}
                </Box>
            )}

            {/* STATUS MODAL (Suspend / Ban / Reactivate) */}
            {statusModal && (
                <Portal>
                    <Flex position="fixed" inset={0} bg="blackAlpha.600" zIndex={1400} align="center" justify="center" p={4}>
                        <Box bg="white" borderRadius="2xl" maxW="460px" w="full" p={6} boxShadow="2xl">
                            <Text fontSize="16px" fontWeight="900" mb={1}>{statusModal.title} — {u.name}</Text>
                            <Text fontSize="12.5px" color="#64748B" mb={4}>
                                {statusModal.nextStatus === 'Active'
                                    ? 'This restores account access while preserving past restriction audit history.'
                                    : 'Active user sessions are terminated immediately and funds/deals remain intact.'}
                            </Text>
                            <Textarea
                                rows={3}
                                borderRadius="xl"
                                placeholder={statusModal.nextStatus === 'Active' ? 'Optional reactivation note...' : `Enter mandatory reason for ${statusModal.nextStatus}...`}
                                value={statusReason}
                                onChange={(e) => setStatusReason(e.target.value)}
                            />
                            <HStack justify="flex-end" gap={2} mt={5}>
                                <Button size="sm" variant="outline" borderRadius="xl" onClick={() => setStatusModal(null)}>Cancel</Button>
                                <Button size="sm" bg={statusModal.nextStatus === 'Active' ? '#10B981' : '#DC2626'} color="white" borderRadius="xl" disabled={savingStatus} onClick={handleConfirmStatusChange}>
                                    {savingStatus ? 'Applying...' : `Confirm ${statusModal.nextStatus}`}
                                </Button>
                            </HStack>
                        </Box>
                    </Flex>
                </Portal>
            )}

            {/* KYC APPROVE / REJECT MODAL */}
            {kycModal && (
                <Portal>
                    <Flex position="fixed" inset={0} bg="blackAlpha.600" zIndex={1400} align="center" justify="center" p={4}>
                        <Box bg="white" borderRadius="2xl" maxW="480px" w="full" p={6} boxShadow="2xl">
                            <Text fontSize="16px" fontWeight="900" mb={1}>
                                {kycModal === 'VERIFIED' ? `Approve KYC Verification — ${u.name}` : `Reject KYC Verification — ${u.name}`}
                            </Text>
                            <Text fontSize="12.5px" color="#64748B" mb={4}>
                                Runs transactionally with row-level locking to prevent concurrent duplicate reviews and notifies the user immediately.
                            </Text>
                            {kycModal === 'REJECTED' && (
                                <Box mb={3}>
                                    <Text fontSize="12px" fontWeight="700" color="#991B1B" mb={1}>Mandatory Rejection Reason *</Text>
                                    <Textarea rows={2} borderRadius="xl" placeholder="e.g. Uploaded NID scan is blurry / date of birth mismatch." value={kycRejectionReason} onChange={(e) => setKycRejectionReason(e.target.value)} />
                                </Box>
                            )}
                            <Box>
                                <Text fontSize="12px" fontWeight="700" mb={1}>Administrator Message to User (Optional)</Text>
                                <Textarea rows={2} borderRadius="xl" placeholder="Displayed to user in notification & KYC panel..." value={kycDecisionMessage} onChange={(e) => setKycDecisionMessage(e.target.value)} />
                            </Box>
                            <HStack justify="flex-end" gap={2} mt={5}>
                                <Button size="sm" variant="outline" borderRadius="xl" onClick={() => setKycModal(null)}>Cancel</Button>
                                <Button size="sm" bg={kycModal === 'VERIFIED' ? '#10B981' : '#DC2626'} color="white" borderRadius="xl" disabled={savingKyc} onClick={handleConfirmKycDecision}>
                                    {savingKyc ? 'Processing...' : kycModal === 'VERIFIED' ? 'Confirm Approval' : 'Confirm Rejection'}
                                </Button>
                            </HStack>
                        </Box>
                    </Flex>
                </Portal>
            )}

            {/* WALLET ADJUSTMENT MODAL (ROOT ADMIN ONLY) */}
            {walletModalOpen && (
                <Portal>
                    <Flex position="fixed" inset={0} bg="blackAlpha.600" zIndex={1400} align="center" justify="center" p={4}>
                        <Box bg="white" borderRadius="2xl" maxW="460px" w="full" p={6} boxShadow="2xl">
                            <Text fontSize="16px" fontWeight="900" mb={1}>Authorized Wallet Adjustment — {u.name}</Text>
                            <Text fontSize="12px" color="#64748B" mb={4}>
                                Posts an immutable double-entry ledger transaction and notifies the user.
                            </Text>
                            <VStack align="stretch" gap={3}>
                                <HStack gap={2}>
                                    <Button size="sm" flex={1} bg={walletAdj.direction === 'credit' ? '#10B981' : '#F1F5F9'} color={walletAdj.direction === 'credit' ? 'white' : '#334155'} onClick={() => setWalletAdj((p) => ({ ...p, direction: 'credit' }))}>Credit (+)</Button>
                                    <Button size="sm" flex={1} bg={walletAdj.direction === 'debit' ? '#DC2626' : '#F1F5F9'} color={walletAdj.direction === 'debit' ? 'white' : '#334155'} onClick={() => setWalletAdj((p) => ({ ...p, direction: 'debit' }))}>Debit (-)</Button>
                                </HStack>
                                <Input type="number" step="0.01" placeholder="Amount (BDT) *" value={walletAdj.amount} onChange={(e) => setWalletAdj((p) => ({ ...p, amount: e.target.value }))} borderRadius="xl" />
                                <Textarea rows={2} placeholder="Mandatory audit justification *" value={walletAdj.reason} onChange={(e) => setWalletAdj((p) => ({ ...p, reason: e.target.value }))} borderRadius="xl" />
                            </VStack>
                            <HStack justify="flex-end" gap={2} mt={5}>
                                <Button size="sm" variant="outline" borderRadius="xl" onClick={() => setWalletModalOpen(false)}>Cancel</Button>
                                <Button size="sm" bg="#155EEF" color="white" borderRadius="xl" disabled={savingWalletAdj} onClick={handleWalletAdjustSubmit}>
                                    {savingWalletAdj ? 'Posting...' : 'Post Ledger Adjustment'}
                                </Button>
                            </HStack>
                        </Box>
                    </Flex>
                </Portal>
            )}

            {/* FULL KYC DOCUMENT PREVIEW MODAL */}
            {docPreviewOpen && kyc.document_stream_url && (
                <Portal>
                    <Flex position="fixed" inset={0} bg="blackAlpha.700" zIndex={1400} align="center" justify="center" p={4}>
                        <Box bg="white" borderRadius="2xl" maxW="720px" w="full" p={5}>
                            <Flex justify="space-between" align="center" mb={3}>
                                <Text fontWeight="900">KYC Identity Document — {u.name}</Text>
                                <Button size="xs" variant="ghost" onClick={() => setDocPreviewOpen(false)}><CloseIcon size={16} /></Button>
                            </Flex>
                            <img src={kyc.document_stream_url} alt="KYC Full Document" style={{ maxWidth: '100%', maxHeight: '72vh', margin: '0 auto', borderRadius: '10px' }} />
                        </Box>
                    </Flex>
                </Portal>
            )}
        </VStack>
    );
};
