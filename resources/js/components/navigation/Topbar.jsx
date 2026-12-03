import React, { useState, useEffect, useRef } from 'react';
import { Box, Flex, HStack, VStack, Text, Button, Badge, Input, Spinner } from '@chakra-ui/react';
import { useAuth } from '../../hooks/useAuth';
import { UserAvatar } from '../common/UserAvatar';
import authService from '../../services/auth';
import { dashboardApi } from '../../services/dashboardApi';
import {
    MenuIcon,
    BellIcon,
    WalletIcon,
    SearchIcon,
    ChevronDownIcon,
    UsersIcon,
    SettingsIcon,
    SecurityIcon,
    SupportIcon,
    LogoutIcon,
    DealsIcon,
    ActivityIcon,
    ShieldIcon,
} from '../common/Icons';
import { NotificationDropdown } from './NotificationDropdown';

const QUICK_ROUTES = [
    { id: 'Dashboard', label: 'Command Center', sub: 'Main overview & balance cards', category: 'Section' },
    { id: 'Deals', label: 'MigratePay Deals', sub: 'Manage active escrow deals', category: 'Section' },
    { id: 'CreateDeal', label: 'Initiate New Deal', sub: 'Start a verified escrow contract', category: 'Section' },
    { id: 'Deposit', label: 'Add Balance / Deposit', sub: 'bKash, Nagad, Rocket or Bank', category: 'Section' },
    { id: 'Withdraw', label: 'Withdraw Funds', sub: 'Payout to verified method', category: 'Section' },
    { id: 'Activity', label: 'Financial Ledger', sub: 'Transactions & official PDF statement', category: 'Section' },
    { id: 'Profile', label: 'My Profile & KYC', sub: 'Identity verification & reputation', category: 'Section' },
    { id: 'ProfileEdit', label: 'Account Settings', sub: 'Update profile & professional links', category: 'Section' },
    { id: 'Security', label: 'Privacy & Security', sub: 'Password, 2FA & verified phone/email', category: 'Section' },
    { id: 'Support', label: 'Help & Support', sub: 'Contact mediators & support desk', category: 'Section' },
];

const ADMIN_PAGE_TITLES = {
    Dashboard: 'Dashboard',
    Deals: 'Disputes & Deals',
    Users: 'User Directory',
    Deposits: 'Deposit Requests',
    Withdrawals: 'Withdrawal Approvals',
    Gateways: 'Payment Vault',
    Charges: 'Commission Tiers',
    Support: 'Support Queue',
    Reports: 'Dispute Reports',
    Analytics: 'System Analytics',
    Categories: 'Deal Categories',
    Coupons: 'Fee Coupons',
    Banners: 'Notice Banners',
    Blog: 'Blog Management',
    Media: 'Media Library',
    AiLiveChat: 'AI Support Assistant',
    ProjectSubmissions: 'Project Submissions',
    Announcements: 'Broadcast Alerts',
    SiteSettings: 'Platform Branding',
    StaffSettings: 'Staff Privileges',
    Menus: 'Navigation Menus',
    Backup: 'Database Backup',
    Reviews: 'Review Moderation',
    KnowledgeBase: 'Knowledge Base',
    Ledger: 'Master Ledger Audit',
    Security: 'Security Policies',
    Alerts: 'Operational Alerts',
    ConnectOversight: 'Connect Oversight',
};

function formatAdminRoleLabel(role = '') {
    const r = String(role || 'admin').toLowerCase().replace(/[_\s]+/g, '-');
    return matchRole(r);
}

function matchRole(r) {
    if (r === 'admin') return 'Super Administrator';
    if (r === 'co-admin') return 'Co-Administrator';
    if (r === 'editorial' || r === 'editorial-team') return 'Editorial Team';
    if (r === 'support' || r === 'support-team') return 'Support Team';
    return 'Administrator';
}

export const Topbar = ({
    portal = 'user',
    onMenuToggle,
    activeNav = 'Dashboard',
    onNavSelect,
}) => {
    const { user, currency, unreadCount, syncWallet, logout } = useAuth();
    const [showNotifications, setShowNotifications] = useState(false);
    const [showProfileMenu, setShowProfileMenu] = useState(false);

    // Search state
    const [searchQuery, setSearchQuery] = useState('');
    const [searchOpen, setSearchOpen] = useState(false);
    const [searching, setSearching] = useState(false);
    const [searchResults, setSearchResults] = useState({ deals: [], transactions: [] });

    // Wallet balance subtle flash on live change
    const [balanceUpdatedFlash, setBalanceUpdatedFlash] = useState(false);
    const prevBalanceRef = useRef(user?.wallet_balance);

    const searchContainerRef = useRef(null);
    const searchInputRef = useRef(null);
    const notifContainerRef = useRef(null);
    const profileContainerRef = useRef(null);

    useEffect(() => {
        if (prevBalanceRef.current !== undefined && prevBalanceRef.current !== user?.wallet_balance) {
            setBalanceUpdatedFlash(true);
            const t = setTimeout(() => setBalanceUpdatedFlash(false), 1600);
            prevBalanceRef.current = user?.wallet_balance;
            return () => clearTimeout(t);
        }
        prevBalanceRef.current = user?.wallet_balance;
    }, [user?.wallet_balance]);

    // Keyboard shortcut Ctrl+K / Cmd+K and Escape dismissal
    useEffect(() => {
        const handleKeyDown = (e) => {
            if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'k') {
                e.preventDefault();
                setSearchOpen(true);
                setShowNotifications(false);
                setShowProfileMenu(false);
                if (searchInputRef.current) {
                    searchInputRef.current.focus();
                }
            } else if (e.key === 'Escape') {
                setShowNotifications(false);
                setShowProfileMenu(false);
                setSearchOpen(false);
                if (searchInputRef.current) {
                    searchInputRef.current.blur();
                }
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    // Click-outside close for popovers
    useEffect(() => {
        const handleOutsideClick = (e) => {
            if (notifContainerRef.current && !notifContainerRef.current.contains(e.target)) {
                setShowNotifications(false);
            }
            if (profileContainerRef.current && !profileContainerRef.current.contains(e.target)) {
                setShowProfileMenu(false);
            }
            if (searchContainerRef.current && !searchContainerRef.current.contains(e.target)) {
                setSearchOpen(false);
            }
        };
        document.addEventListener('mousedown', handleOutsideClick);
        return () => document.removeEventListener('mousedown', handleOutsideClick);
    }, []);

    // Debounced live API search (deals + ledger transactions)
    useEffect(() => {
        if (portal !== 'user') return undefined;
        const trimmed = searchQuery.trim();
        if (trimmed.length < 2) {
            setSearchResults({ deals: [], transactions: [] });
            setSearching(false);
            return undefined;
        }
        let active = true;
        setSearching(true);
        const timer = setTimeout(() => {
            dashboardApi.search(trimmed)
                .then((res) => {
                    if (active && res?.success) {
                        setSearchResults({
                            deals: res.deals || [],
                            transactions: res.transactions || [],
                        });
                    }
                })
                .catch(() => {})
                .finally(() => {
                    if (active) setSearching(false);
                });
        }, 220);

        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [searchQuery, portal]);

    const photoSrc = user?.profile_photo
        ? (user.profile_photo.startsWith('http') || user.profile_photo.startsWith('/') ? user.profile_photo : `/${user.profile_photo}`)
        : undefined;
    const isVerified = user?.verification_status === 'VERIFIED';
    const isPendingKyc = user?.verification_status === 'PENDING';
    const displayName = user?.display_name || user?.name || user?.username || 'Authenticated';

    const matchedRoutes = searchQuery.trim().length > 0
        ? QUICK_ROUTES.filter((r) =>
            `${r.label} ${r.sub}`.toLowerCase().includes(searchQuery.trim().toLowerCase())
        ).slice(0, 4)
        : QUICK_ROUTES.slice(0, 4);

    const navigateAndClose = (navId) => {
        if (onNavSelect) onNavSelect(navId);
        setShowProfileMenu(false);
        setShowNotifications(false);
        setSearchOpen(false);
    };

    const isAdminSecured = isVerified && Boolean(user?.two_factor_confirmed_at);
    const adminRoleLabel = formatAdminRoleLabel(user?.role);

    const userProfileMenuItems = [
        { label: 'My Profile', icon: UsersIcon, nav: 'Profile' },
        { label: 'Account Settings', icon: SettingsIcon, nav: 'ProfileEdit' },
        { label: 'Privacy & Security', icon: SecurityIcon, nav: 'Security' },
        { label: 'Wallet & Payments', icon: WalletIcon, nav: 'Deposit' },
        { label: 'Notifications', icon: BellIcon, action: () => { setShowProfileMenu(false); setShowNotifications(true); }, badge: unreadCount > 0 ? unreadCount : null },
        { label: 'Help & Support', icon: SupportIcon, nav: 'Support' },
    ];

    const adminProfileMenuItems = [
        { label: 'My Profile', icon: UsersIcon, nav: 'StaffSettings' },
        { label: 'Account Settings', icon: SettingsIcon, nav: 'SiteSettings' },
        { label: 'Security & Login Activity', icon: SecurityIcon, nav: 'Security' },
        { label: 'Notification Preferences', icon: BellIcon, nav: 'Announcements' },
    ];

    const profileMenuItems = portal === 'admin' ? adminProfileMenuItems : userProfileMenuItems;

    return (
        <Flex
            as="header"
            h="68px"
            bg="white"
            borderBottomWidth="1px"
            borderColor="gray.200"
            px={{ base: 3.5, md: 6 }}
            align="center"
            justify="space-between"
            position="sticky"
            top={0}
            zIndex={40}
            gap={3}
        >
            {/* Left: Menu Trigger + Global Search / Admin Title */}
            <HStack gap={3} flex={1} minW={0}>
                <Button
                    variant="outline"
                    size="sm"
                    display={{ base: 'inline-flex', lg: 'none' }}
                    onClick={onMenuToggle}
                    p={2}
                    minW="38px"
                    h="38px"
                    borderRadius="xl"
                    borderColor="gray.200"
                    color="gray.700"
                    aria-label="Toggle navigation menu"
                >
                    <MenuIcon size={18} />
                </Button>

                {portal === 'user' ? (
                    <Box position="relative" ref={searchContainerRef} w={{ base: '100%', sm: '320px', lg: '400px' }} maxW="420px">
                        <Flex
                            align="center"
                            bg="#F8FAFC"
                            borderWidth="1px"
                            borderColor={searchOpen ? '#1769FF' : '#E2E8F0'}
                            borderRadius="xl"
                            px={3}
                            h="40px"
                            gap={2}
                            transition="all 0.15s ease"
                            boxShadow={searchOpen ? '0 0 0 3px rgba(23, 105, 255, 0.12)' : 'none'}
                        >
                            <SearchIcon size={16} color="#64748B" />
                            <Input
                                ref={searchInputRef}
                                value={searchQuery}
                                onFocus={() => setSearchOpen(true)}
                                onChange={(e) => {
                                    setSearchQuery(e.target.value);
                                    setSearchOpen(true);
                                }}
                                placeholder="Search deals, users, or transactions..."
                                size="sm"
                                variant="unstyled"
                                fontSize="xs"
                                fontWeight="500"
                                color="gray.800"
                                _placeholder={{ color: 'gray.400' }}
                                flex={1}
                                minW={0}
                            />
                            <Badge
                                display={{ base: 'none', sm: 'inline-flex' }}
                                bg="white"
                                borderWidth="1px"
                                borderColor="gray.200"
                                color="gray.500"
                                fontSize="2xs"
                                fontWeight="700"
                                px={1.5}
                                py={0.5}
                                borderRadius="md"
                                flexShrink={0}
                            >
                                Ctrl + K
                            </Badge>
                        </Flex>

                        {searchOpen && (
                            <Box
                                position="absolute"
                                top="calc(100% + 8px)"
                                left={0}
                                w={{ base: '295px', sm: '400px' }}
                                bg="white"
                                borderRadius="2xl"
                                borderWidth="1px"
                                borderColor="gray.200"
                                boxShadow="0 20px 50px rgba(15, 23, 42, 0.15)"
                                zIndex={160}
                                overflow="hidden"
                            >
                                <Box maxH="360px" overflowY="auto" p={2}>
                                    {searching && (
                                        <Flex align="center" gap={2} px={3} py={2}>
                                            <Spinner size="xs" color="#1769FF" />
                                            <Text fontSize="xs" color="gray.500">Searching your workspace...</Text>
                                        </Flex>
                                    )}

                                    {searchResults.deals.length > 0 && (
                                        <Box mb={2}>
                                            <Text fontSize="2xs" fontWeight="800" color="gray.400" textTransform="uppercase" px={2.5} py={1}>
                                                Matching Deals
                                            </Text>
                                            {searchResults.deals.map((d) => (
                                                <Flex
                                                    key={d.id}
                                                    align="center"
                                                    justify="space-between"
                                                    px={2.5}
                                                    py={2}
                                                    borderRadius="lg"
                                                    cursor="pointer"
                                                    _hover={{ bg: '#EFF6FF' }}
                                                    onClick={() => navigateAndClose('Deals')}
                                                >
                                                    <HStack gap={2.5} minW={0}>
                                                        <DealsIcon size={15} color="#1769FF" />
                                                        <Box minW={0}>
                                                            <Text fontSize="xs" fontWeight="700" color="gray.900" truncate>
                                                                {d.title}
                                                            </Text>
                                                            <Text fontSize="2xs" color="gray.500">
                                                                {d.deal_id || `#${d.id}`} • {d.status}
                                                            </Text>
                                                        </Box>
                                                    </HStack>
                                                    <Text fontSize="xs" fontWeight="800" color="gray.800" flexShrink={0}>
                                                        {authService.formatCurrency(d.amount, currency)}
                                                    </Text>
                                                </Flex>
                                            ))}
                                        </Box>
                                    )}

                                    {searchResults.transactions.length > 0 && (
                                        <Box mb={2}>
                                            <Text fontSize="2xs" fontWeight="800" color="gray.400" textTransform="uppercase" px={2.5} py={1}>
                                                Ledger Transactions
                                            </Text>
                                            {searchResults.transactions.map((tx, idx) => (
                                                <Flex
                                                    key={tx.id || idx}
                                                    align="center"
                                                    justify="space-between"
                                                    px={2.5}
                                                    py={2}
                                                    borderRadius="lg"
                                                    cursor="pointer"
                                                    _hover={{ bg: '#ECFDF5' }}
                                                    onClick={() => navigateAndClose('Activity')}
                                                >
                                                    <HStack gap={2.5} minW={0}>
                                                        <ActivityIcon size={15} color="#10B981" />
                                                        <Box minW={0}>
                                                            <Text fontSize="xs" fontWeight="700" color="gray.900" truncate>
                                                                {tx.description || tx.raw_type}
                                                            </Text>
                                                            <Text fontSize="2xs" color="gray.500">
                                                                {tx.reference || 'Ledger Entry'} • {tx.status}
                                                            </Text>
                                                        </Box>
                                                    </HStack>
                                                    <Text fontSize="xs" fontWeight="800" color={tx.direction === 'credit' ? '#059669' : 'gray.800'} flexShrink={0}>
                                                        {authService.formatCurrency(tx.amount || 0, currency)}
                                                    </Text>
                                                </Flex>
                                            ))}
                                        </Box>
                                    )}

                                    <Box>
                                        <Text fontSize="2xs" fontWeight="800" color="gray.400" textTransform="uppercase" px={2.5} py={1}>
                                            Quick Navigation
                                        </Text>
                                        {matchedRoutes.map((route) => (
                                            <Flex
                                                key={route.id}
                                                align="center"
                                                justify="space-between"
                                                px={2.5}
                                                py={2}
                                                borderRadius="lg"
                                                cursor="pointer"
                                                _hover={{ bg: '#F1F5F9' }}
                                                onClick={() => navigateAndClose(route.id)}
                                            >
                                                <Box minW={0}>
                                                    <Text fontSize="xs" fontWeight="700" color="gray.900" truncate>
                                                        {route.label}
                                                    </Text>
                                                    <Text fontSize="2xs" color="gray.500" truncate>
                                                        {route.sub}
                                                    </Text>
                                                </Box>
                                                <Badge fontSize="2xs" colorPalette="blue" variant="subtle">
                                                    Jump
                                                </Badge>
                                            </Flex>
                                        ))}
                                    </Box>
                                </Box>
                            </Box>
                        )}
                    </Box>
                ) : (
                    <HStack gap={2.5} minW={0}>
                        <Flex
                            as="button"
                            type="button"
                            align="center"
                            gap={1.5}
                            color="#667085"
                            fontSize="xs"
                            fontWeight="600"
                            cursor="pointer"
                            _hover={{ color: '#155EEF' }}
                            onClick={() => onNavSelect && onNavSelect('Dashboard')}
                        >
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                                <polyline points="9 22 9 12 15 12 15 22" />
                            </svg>
                        </Flex>
                        <Text fontSize="xs" color="#98A2B3">›</Text>
                        <Text fontSize={{ base: 'sm', md: 'md' }} fontWeight="800" color="#101828" truncate>
                            {ADMIN_PAGE_TITLES[activeNav] || activeNav}
                        </Text>
                    </HStack>
                )}
            </HStack>

            {/* Right: Notification Bell, Live Balance Pill, Interactive User Profile Dropdown */}
            <HStack gap={{ base: 2, md: 3 }} flexShrink={0}>
                {/* Notifications Button & Dropdown */}
                <Box position="relative" ref={notifContainerRef}>
                    <Button
                        variant="ghost"
                        size="sm"
                        p={2}
                        minW="40px"
                        h="40px"
                        borderRadius="xl"
                        position="relative"
                        bg={showNotifications ? '#EFF6FF' : 'transparent'}
                        _hover={{ bg: 'gray.100' }}
                        onClick={() => {
                            setShowNotifications((prev) => !prev);
                            setShowProfileMenu(false);
                            setSearchOpen(false);
                        }}
                        aria-label="Notifications"
                    >
                        <BellIcon size={19} color="#334155" />
                        {unreadCount > 0 && (
                            <Flex
                                position="absolute"
                                top="3px"
                                right="3px"
                                minW="18px"
                                h="18px"
                                px={1}
                                borderRadius="full"
                                bg="#EF4444"
                                color="white"
                                fontSize="10px"
                                fontWeight="800"
                                align="center"
                                justify="center"
                                borderWidth="2px"
                                borderColor="white"
                                data-testid="notification-unread-badge"
                            >
                                {unreadCount > 99 ? '99+' : unreadCount}
                            </Flex>
                        )}
                    </Button>
                    <NotificationDropdown
                        isOpen={showNotifications}
                        onClose={() => setShowNotifications(false)}
                        onNavSelect={onNavSelect}
                    />
                </Box>

                {/* Live Wallet Balance Pill */}
                {portal === 'user' ? (
                    <Flex
                        as="button"
                        align="center"
                        gap={2}
                        bg={balanceUpdatedFlash ? '#DCFCE7' : '#F0FDF4'}
                        borderWidth="1px"
                        borderColor={balanceUpdatedFlash ? '#10B981' : '#A7F3D0'}
                        px={{ base: 2.5, sm: 3.5 }}
                        h="40px"
                        borderRadius="xl"
                        cursor="pointer"
                        transition="all 0.25s ease"
                        boxShadow={balanceUpdatedFlash ? '0 0 0 3px rgba(16, 185, 129, 0.2)' : 'none'}
                        _hover={{ bg: '#DCFCE7', borderColor: '#34D399' }}
                        onClick={() => {
                            syncWallet({ silent: true });
                            if (onNavSelect) onNavSelect('Activity');
                        }}
                        title="Live synchronized wallet balance — click to open Financial Ledger"
                        data-testid="topbar-wallet-balance"
                    >
                        <WalletIcon size={16} color="#059669" />
                        <Text fontSize={{ base: 'xs', sm: 'sm' }} fontWeight="800" color="#065F46" whiteSpace="nowrap">
                            {authService.formatCurrency(user?.wallet_balance || 0, currency)}
                        </Text>
                        <ChevronDownIcon size={13} color="#059669" style={{ display: 'inline-block' }} />
                    </Flex>
                ) : (
                    <Flex
                        as="button"
                        type="button"
                        align="center"
                        gap={1.5}
                        bg={isAdminSecured ? '#ECFDF3' : '#F5F3FF'}
                        borderWidth="1px"
                        borderColor={isAdminSecured ? '#ABEFC6' : '#DDD6FE'}
                        color={isAdminSecured ? '#067647' : '#6941C6'}
                        fontSize="xs"
                        fontWeight="700"
                        px={3}
                        h="36px"
                        borderRadius="full"
                        cursor="pointer"
                        display={{ base: 'none', sm: 'inline-flex' }}
                        onClick={() => onNavSelect && onNavSelect('Security')}
                        title="Security Governance & Policies"
                    >
                        <ShieldIcon size={14} color={isAdminSecured ? '#12B76A' : '#7C3AED'} />
                        <Text>{isAdminSecured ? '2FA Secured' : 'Shield Active'}</Text>
                    </Flex>
                )}

                {/* Interactive User Profile Avatar & Dropdown Menu */}
                <Box position="relative" ref={profileContainerRef}>
                    <Flex
                        as="button"
                        align="center"
                        gap={2}
                        p={1}
                        pr={{ base: 1, md: 2 }}
                        borderRadius="full"
                        bg={showProfileMenu ? '#F1F5F9' : 'transparent'}
                        _hover={{ bg: '#F8FAFC' }}
                        cursor="pointer"
                        transition="background 0.15s ease"
                        onClick={() => {
                            setShowProfileMenu((prev) => !prev);
                            setShowNotifications(false);
                            setSearchOpen(false);
                        }}
                        aria-label="Open user profile menu"
                        data-testid="topbar-profile-trigger"
                    >
                        <UserAvatar
                            name={displayName}
                            src={photoSrc}
                            size="sm"
                            isVerified={isVerified}
                        />
                        {portal === 'admin' && (
                            <Box display={{ base: 'none', md: 'block' }} textAlign="left" minW={0} maxW="150px">
                                <Text fontSize="xs" fontWeight="800" color="#101828" lineHeight="1.15" truncate>
                                    {displayName}
                                </Text>
                                <Text fontSize="2xs" color="#667085" fontWeight="600" lineHeight="1.2" truncate>
                                    {adminRoleLabel}
                                </Text>
                            </Box>
                        )}
                        <ChevronDownIcon size={14} color="#64748B" />
                    </Flex>

                    {showProfileMenu && (
                        <Box
                            position="absolute"
                            top="calc(100% + 10px)"
                            right={0}
                            w="260px"
                            bg="white"
                            borderRadius="2xl"
                            borderWidth="1px"
                            borderColor="gray.200"
                            boxShadow="0 20px 50px rgba(15, 23, 42, 0.16)"
                            zIndex={155}
                            overflow="hidden"
                            data-testid="topbar-profile-menu"
                        >
                            {/* Header with Avatar + Name + Real KYC Pill */}
                            <Flex
                                px={4}
                                py={3.5}
                                gap={3}
                                align="center"
                                bg="linear-gradient(180deg, #F8FAFC 0%, #FFFFFF 100%)"
                                borderBottomWidth="1px"
                                borderColor="gray.100"
                            >
                                <UserAvatar
                                    name={displayName}
                                    src={photoSrc}
                                    size="md"
                                    isVerified={isVerified}
                                />
                                <Box minW={0} flex={1}>
                                    <Text fontSize="sm" fontWeight="800" color="gray.900" truncate>
                                        {displayName}
                                    </Text>
                                    {portal === 'admin' ? (
                                        <VStack align="flex-start" gap={1} mt={0.5}>
                                            <Text fontSize="2xs" fontWeight="600" color="#667085" truncate>
                                                {adminRoleLabel}
                                            </Text>
                                            <HStack
                                                gap={1}
                                                px={2}
                                                py={0.5}
                                                borderRadius="full"
                                                bg={isAdminSecured ? '#ECFDF3' : '#FFFAEB'}
                                                borderWidth="1px"
                                                borderColor={isAdminSecured ? '#ABEFC6' : '#FEDF89'}
                                            >
                                                <ShieldIcon size={11} color={isAdminSecured ? '#12B76A' : '#F79009'} />
                                                <Text fontSize="10px" fontWeight="700" color={isAdminSecured ? '#067647' : '#B54708'}>
                                                    {isAdminSecured ? 'Account Secured' : 'Enable 2FA Recommended'}
                                                </Text>
                                            </HStack>
                                        </VStack>
                                    ) : (
                                        <HStack gap={1} mt={0.5}>
                                            <ShieldIcon
                                                size={12}
                                                color={isVerified ? '#10B981' : isPendingKyc ? '#F59E0B' : '#EF4444'}
                                            />
                                            <Text
                                                fontSize="2xs"
                                                fontWeight="700"
                                                color={isVerified ? '#059669' : isPendingKyc ? '#D97706' : '#DC2626'}
                                                truncate
                                            >
                                                {isVerified ? 'Verified Counterparty' : isPendingKyc ? 'KYC Pending' : 'Verification Required'}
                                            </Text>
                                        </HStack>
                                    )}
                                </Box>
                            </Flex>

                            {/* Menu Actions */}
                            <VStack align="stretch" gap={0.5} p={2}>
                                {profileMenuItems.map((item) => {
                                    const IconComp = item.icon;
                                    return (
                                        <Flex
                                            key={item.label}
                                            as="button"
                                            align="center"
                                            justify="space-between"
                                            px={3}
                                            py={2.5}
                                            borderRadius="xl"
                                            fontSize="xs"
                                            fontWeight="600"
                                            color="gray.700"
                                            cursor="pointer"
                                            _hover={{ bg: '#F1F5F9', color: '#0A1128' }}
                                            onClick={() => {
                                                if (item.action) {
                                                    item.action();
                                                } else if (item.nav) {
                                                    navigateAndClose(item.nav);
                                                }
                                            }}
                                        >
                                            <HStack gap={2.5}>
                                                <IconComp size={15} color="#475569" />
                                                <Text>{item.label}</Text>
                                            </HStack>
                                            {item.badge ? (
                                                <Badge bg="#EF4444" color="white" fontSize="2xs" borderRadius="full" px={1.5}>
                                                    {item.badge}
                                                </Badge>
                                            ) : null}
                                        </Flex>
                                    );
                                })}

                                <Box h="1px" bg="gray.100" my={1} />

                                <Flex
                                    as="button"
                                    align="center"
                                    gap={2.5}
                                    px={3}
                                    py={2.5}
                                    borderRadius="xl"
                                    fontSize="xs"
                                    fontWeight="700"
                                    color="#DC2626"
                                    cursor="pointer"
                                    _hover={{ bg: '#FEF2F2' }}
                                    onClick={logout}
                                >
                                    <LogoutIcon size={15} color="#DC2626" />
                                    <Text>Logout</Text>
                                </Flex>
                            </VStack>
                        </Box>
                    )}
                </Box>
            </HStack>
        </Flex>
    );
};

export default Topbar;
