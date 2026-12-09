import React, { useState, useEffect } from 'react';
import { Box, Flex, VStack, HStack, Text, Badge, Button } from '@chakra-ui/react';
import { useAuth } from '../../hooks/useAuth';
import connectApi from '../../services/connectApi';
import { getEcho } from '../../services/echo';
import { UserAvatar } from '../common/UserAvatar';
import {
    DashboardIcon,
    DealsIcon,
    WalletIcon,
    DepositIcon,
    WithdrawalIcon,
    SupportIcon,
    SecurityIcon,
    UsersIcon,
    GatewaysIcon,
    AnalyticsIcon,
    LogoutIcon,
    ExternalLinkIcon,
    CloseIcon,
    PlusIcon,
    ChatIcon,
    ActivityIcon,
    SettingsIcon,
    BellIcon,
    MenuIcon,
    ChevronDownIcon,
    ShieldIcon,
    ChevronRightIcon,
    MegaphoneIcon,
    TagIcon,
} from '../common/Icons';

export const Sidebar = ({
    portal = 'user',
    activeNav = 'Dashboard',
    onNavSelect,
    isOpen = true,
    onClose,
    isMobile = false,
}) => {
    const { user, logout } = useAuth();
    const [connectUnread, setConnectUnread] = useState(0);
    const isProfileNav = ['Profile', 'ProfilePublic', 'ProfileEdit', 'WithdrawalMethods'].includes(activeNav);
    const isCouponsNav = ['Coupons', 'CouponEditor', 'CouponAnalytics'].includes(activeNav);
    const isBroadcastsNav = ['Announcements', 'BroadcastComposer', 'BroadcastAnalytics'].includes(activeNav);

    const [openSubmenus, setOpenSubmenus] = useState({
        Profile: isProfileNav,
        CouponsGroup: isCouponsNav,
        BroadcastsGroup: isBroadcastsNav,
    });

    useEffect(() => {
        setOpenSubmenus((prev) => ({
            ...prev,
            ...(isProfileNav ? { Profile: true } : {}),
            ...(isCouponsNav ? { CouponsGroup: true } : {}),
            ...(isBroadcastsNav ? { BroadcastsGroup: true } : {}),
        }));
    }, [isProfileNav, isCouponsNav, isBroadcastsNav]);

    const toggleSubmenu = (key) => {
        setOpenSubmenus((prev) => ({ ...prev, [key]: !prev[key] }));
    };

    useEffect(() => {
        if (portal !== 'user' || !user?.id) return;
        let active = true;

        const refreshUnread = () => {
            connectApi.getConversations().then((res) => {
                if (active && res?.success) {
                    setConnectUnread(Number(res.total_unread || 0));
                }
            }).catch(() => {});
        };

        refreshUnread();
        const timer = setInterval(refreshUnread, 15000);

        const echo = getEcho();
        const channel = echo ? echo.private(`connect.user.${user.id}`) : null;
        if (channel) {
            channel.listen('.connect.message.sent', refreshUnread);
            channel.listen('.connect.messages.read', refreshUnread);
        }

        return () => {
            active = false;
            clearInterval(timer);
            if (channel) {
                channel.stopListening('.connect.message.sent', refreshUnread);
                channel.stopListening('.connect.messages.read', refreshUnread);
            }
        };
    }, [portal, user?.id]);

    const userNavItems = [
        { id: 'Dashboard', label: 'Command Center', icon: DashboardIcon },
        { id: 'Deals', label: 'MigratePay Deals', icon: DealsIcon, badge: 'Active' },
        { id: 'CreateDeal', label: 'Initiate New', icon: PlusIcon },
        { id: 'Deposit', label: 'Add Balance', icon: DepositIcon },
        { id: 'Withdraw', label: 'Withdraw Funds', icon: WithdrawalIcon },
        { id: 'Activity', label: 'Financial Ledger', icon: ActivityIcon },
        { id: 'Messages', label: 'Connect', icon: ChatIcon, badge: connectUnread > 0 ? String(connectUnread) : undefined },
        {
            id: 'Profile',
            label: 'Profile Settings',
            icon: UsersIcon,
            children: [
                { id: 'Profile', label: 'Overview' },
                { id: 'ProfileEdit', label: 'Edit Profile' },
                { id: 'WithdrawalMethods', label: 'Withdrawal Methods' },
            ],
        },
        { id: 'Support', label: 'Support Tickets', icon: SupportIcon },
        { id: 'Security', label: 'Privacy & Security', icon: SecurityIcon },
    ];

    const adminNavSections = [
        {
            title: 'Core Operations',
            items: [
                { id: 'Dashboard', label: 'Control Tower', icon: DashboardIcon },
                { id: 'ProjectSubmissions', label: 'Project Submissions', icon: DealsIcon },
                { id: 'ConnectOversight', label: 'Connect Oversight', icon: ChatIcon },
            ],
        },
        {
            title: 'Content Engine',
            items: [
                { id: 'Blog', label: 'Blog Engine', icon: ChatIcon },
                { id: 'Categories', label: 'Deal Categories', icon: PlusIcon },
                { id: 'Media', label: 'Media Vault', icon: ExternalLinkIcon },
                { id: 'Reviews', label: 'Review Moderation', icon: UsersIcon },
            ],
        },
        {
            title: 'Promotion & Marketing',
            items: [
                { id: 'Banners', label: 'Notice Banners', icon: MegaphoneIcon },
                {
                    id: 'CouponsGroup',
                    label: 'Fee Coupons',
                    icon: TagIcon,
                    children: [
                        { id: 'Coupons', label: 'Coupon Management' },
                        { id: 'CouponEditor', label: 'Coupon Editor' },
                        { id: 'CouponAnalytics', label: 'Coupon Analytics' },
                    ],
                },
                {
                    id: 'BroadcastsGroup',
                    label: 'Broadcast Alerts',
                    icon: BellIcon,
                    children: [
                        { id: 'Announcements', label: 'Broadcast Dashboard' },
                        { id: 'BroadcastComposer', label: 'Broadcast Composer' },
                        { id: 'BroadcastAnalytics', label: 'Broadcast Analytics' },
                    ],
                },
            ],
        },
        {
            title: 'Financial Control',
            items: [
                { id: 'Deposits', label: 'Deposit Requests', icon: DepositIcon, badge: 'Review' },
                { id: 'Withdrawals', label: 'Withdrawal Approvals', icon: WithdrawalIcon },
                { id: 'Gateways', label: 'Payment Vault', icon: GatewaysIcon },
                { id: 'Charges', label: 'Commission Tiers', icon: WalletIcon },
                { id: 'Ledger', label: 'Master Ledger Audit', icon: ActivityIcon },
                { id: 'Analytics', label: 'System Analytics', icon: AnalyticsIcon },
            ],
        },
        {
            title: 'Users & Support',
            items: [
                { id: 'Users', label: 'User Directory', icon: UsersIcon },
                { id: 'Deals', label: 'Disputes & Deals', icon: DealsIcon },
                { id: 'Support', label: 'Support Queue', icon: SupportIcon },
                { id: 'KnowledgeBase', label: 'Knowledge Base', icon: SupportIcon },
                { id: 'AiLiveChat', label: 'AI Support Assistant', icon: ChatIcon },
            ],
        },
        {
            title: 'Settings',
            items: [
                { id: 'StaffSettings', label: 'Staff Privileges', icon: UsersIcon },
                { id: 'SiteSettings', label: 'Platform Branding', icon: SettingsIcon },
                { id: 'Menus', label: 'Navigation Menus', icon: MenuIcon },
                { id: 'Security', label: 'Security Policies', icon: SecurityIcon },
                { id: 'Backup', label: 'Database Backup', icon: SecurityIcon },
            ],
        },
    ];

    const allowedModules = portal === 'admin' && Array.isArray(user?.effective_access?.allowed_modules)
        ? user.effective_access.allowed_modules
        : null;

    const filterAdminSection = (section) => {
        if (!allowedModules) return section;
        const filteredItems = section.items
            .map((item) => {
                if (Array.isArray(item.children) && item.children.length > 0) {
                    const kids = item.children.filter((c) => allowedModules.includes(c.id));
                    return kids.length > 0 ? { ...item, children: kids } : null;
                }
                return allowedModules.includes(item.id) ? item : null;
            })
            .filter(Boolean);
        return filteredItems.length > 0 ? { ...section, items: filteredItems } : null;
    };

    const navSections = portal === 'admin'
        ? adminNavSections.map(filterAdminSection).filter(Boolean)
        : [{ title: 'Escrow Operations', items: userNavItems }];

    const verificationStatus = String(user?.verification_status || 'NOT_VERIFIED').toUpperCase();
    const isVerified = verificationStatus === 'VERIFIED';
    const isPendingKyc = verificationStatus === 'PENDING';
    const hasTwoFactor = Boolean(user?.has_two_factor || user?.two_factor_confirmed_at);

    const sidebarContent = (
        <Flex
            direction="column"
            h="100%"
            bg={portal === 'user' ? 'linear-gradient(180deg, #071330 0%, #09173B 58%, #061028 100%)' : '#0A1128'}
            color="white"
            w={isMobile ? '100%' : '264px'}
            p={4}
            justify="space-between"
            borderRightWidth="1px"
            borderColor="whiteAlpha.100"
        >
            <Box display="flex" flexDirection="column" flex={1} overflow="hidden">
                {/* Brand Header */}
                <Flex align="center" justify="space-between" mb={portal === 'user' ? 3 : 4} px={1} pt={1} flexShrink={0}>
                    <HStack gap={2.5}>
                        <Flex
                            w={10}
                            h={10}
                            borderRadius="xl"
                            align="center"
                            justify="center"
                            bg="linear-gradient(135deg, #1769FF 0%, #10B981 100%)"
                            shadow="0 6px 16px rgba(23, 105, 255, 0.35)"
                            overflow="hidden"
                            flexShrink={0}
                        >
                            <img
                                src="/assets/images/Migratepay logo.png"
                                alt="MigratePay"
                                style={{ width: '100%', height: '100%', objectFit: 'contain', padding: '5px', background: 'rgba(255,255,255,0.95)' }}
                                onError={(e) => {
                                    e.currentTarget.style.display = 'none';
                                }}
                            />
                        </Flex>
                        <Box>
                            <Text fontSize="md" fontWeight="800" letterSpacing="-0.02em" lineHeight="1.15" color="white">
                                MigratePay
                            </Text>
                            {portal === 'admin' ? (
                                <Badge bg="#DC2626" color="white" fontSize="2xs" px={1.5} py={0} borderRadius="sm" mt={1}>
                                    ADMIN TOWER
                                </Badge>
                            ) : (
                                <Text fontSize="2xs" color="whiteAlpha.700" fontWeight="500" mt={0.5}>
                                    Secure. Trade. Grow.
                                </Text>
                            )}
                        </Box>
                    </HStack>
                    {isMobile && onClose && (
                        <Button
                            variant="ghost"
                            size="sm"
                            color="white"
                            onClick={onClose}
                            p={1}
                            minW="auto"
                            _hover={{ bg: 'whiteAlpha.200' }}
                        >
                            <CloseIcon size={20} />
                        </Button>
                    )}
                </Flex>

                {/* Verification Status Pill (User Portal) */}
                {portal === 'user' && (
                    <Flex
                        as="button"
                        align="center"
                        justify="space-between"
                        px={3}
                        py={2}
                        mb={3.5}
                        borderRadius="xl"
                        bg="rgba(255, 255, 255, 0.06)"
                        borderWidth="1px"
                        borderColor={isVerified ? 'rgba(16, 185, 129, 0.35)' : isPendingKyc ? 'rgba(245, 158, 11, 0.35)' : 'rgba(248, 113, 113, 0.35)'}
                        cursor="pointer"
                        transition="all 0.15s ease"
                        _hover={{ bg: 'rgba(255, 255, 255, 0.11)' }}
                        onClick={() => {
                            if (onNavSelect) onNavSelect('Profile');
                            if (isMobile && onClose) onClose();
                        }}
                        flexShrink={0}
                    >
                        <HStack gap={2} minW={0}>
                            <Flex
                                w={5}
                                h={5}
                                borderRadius="full"
                                bg={isVerified ? '#10B981' : isPendingKyc ? '#F59E0B' : '#EF4444'}
                                align="center"
                                justify="center"
                                flexShrink={0}
                            >
                                <ShieldIcon size={11} color="#FFFFFF" />
                            </Flex>
                            <Text fontSize="xs" fontWeight="700" color="white" truncate>
                                {isVerified ? 'Verified Counterparty' : isPendingKyc ? 'KYC Pending Review' : 'Unverified Account'}
                            </Text>
                        </HStack>
                        <ChevronDownIcon size={13} color="#94A3B8" style={{ transform: 'rotate(-90deg)', flexShrink: 0 }} />
                    </Flex>
                )}

                {/* Navigation Menu */}
                <VStack
                    gap={1}
                    align="stretch"
                    flex={1}
                    overflowY="auto"
                    pr={1}
                    css={{
                        '&::-webkit-scrollbar': { width: '4px' },
                        '&::-webkit-scrollbar-thumb': { background: 'rgba(255,255,255,0.2)', borderRadius: '4px' },
                    }}
                >
                    {navSections.map((section, sectionIdx) => (
                        <VStack key={section.title} gap={1} align="stretch">
                            <Text
                                fontSize="2xs"
                                fontWeight="700"
                                color="whiteAlpha.500"
                                textTransform="uppercase"
                                px={3}
                                pt={sectionIdx === 0 ? 1 : 3.5}
                                pb={1}
                                letterSpacing="0.08em"
                            >
                                {section.title}
                            </Text>

                            {section.items.map((item) => {
                        const Icon = item.icon;
                        const hasChildren = Array.isArray(item.children) && item.children.length > 0;
                        const isChildActive = hasChildren && (item.children.some((c) => c.id === activeNav) || (item.id === 'Profile' && isProfileNav));
                        const isActive = hasChildren ? isChildActive : activeNav === item.id;

                        if (hasChildren) {
                            const isSubOpen = Boolean(openSubmenus[item.id]);
                            return (
                                <Box key={item.id} w="100%">
                                    <Flex
                                        as="button"
                                        align="center"
                                        justify="space-between"
                                        px={3}
                                        py={2.5}
                                        borderRadius="lg"
                                        cursor="pointer"
                                        transition="all 0.15s ease-in-out"
                                        bg={isActive && !isSubOpen ? '#1769FF' : isActive ? 'whiteAlpha.150' : 'transparent'}
                                        color={isActive ? 'white' : 'whiteAlpha.800'}
                                        fontWeight={isActive ? '700' : '500'}
                                        fontSize="sm"
                                        textAlign="left"
                                        w="100%"
                                        border="none"
                                        _hover={{
                                            bg: isActive ? 'whiteAlpha.200' : 'whiteAlpha.100',
                                            color: 'white',
                                        }}
                                        onClick={() => toggleSubmenu(item.id)}
                                    >
                                        <HStack gap={3}>
                                            <Icon size={18} color={isActive ? '#FFFFFF' : '#94A3B8'} />
                                            <Text as="span">{item.label}</Text>
                                        </HStack>
                                        <Box
                                            transform={isSubOpen ? 'rotate(180deg)' : 'rotate(0deg)'}
                                            transition="transform 0.15s ease"
                                            display="flex"
                                            alignItems="center"
                                        >
                                            <ChevronDownIcon size={14} color={isActive ? '#FFFFFF' : '#94A3B8'} />
                                        </Box>
                                    </Flex>

                                    {isSubOpen && (
                                        <VStack align="stretch" gap={1} pl={7} pr={1} pt={1} pb={1}>
                                            {item.children.map((sub) => {
                                                const subActive = activeNav === sub.id || (sub.id === 'Profile' && activeNav === 'ProfilePublic');
                                                return (
                                                    <Flex
                                                        key={sub.id}
                                                        as="button"
                                                        align="center"
                                                        px={3}
                                                        py={2}
                                                        borderRadius="lg"
                                                        cursor="pointer"
                                                        transition="all 0.15s ease-in-out"
                                                        bg={subActive ? '#1769FF' : 'transparent'}
                                                        color={subActive ? 'white' : 'whiteAlpha.700'}
                                                        fontWeight={subActive ? '700' : '500'}
                                                        fontSize="xs"
                                                        textAlign="left"
                                                        w="100%"
                                                        border="none"
                                                        _hover={{
                                                            bg: subActive ? '#1769FF' : 'whiteAlpha.100',
                                                            color: 'white',
                                                        }}
                                                        onClick={() => {
                                                            if (onNavSelect) onNavSelect(sub.id);
                                                            if (isMobile && onClose) onClose();
                                                        }}
                                                    >
                                                        <Box
                                                            w="5px"
                                                            h="5px"
                                                            borderRadius="full"
                                                            bg={subActive ? 'white' : 'whiteAlpha.400'}
                                                            mr={2.5}
                                                            flexShrink={0}
                                                        />
                                                        <Text as="span">{sub.label}</Text>
                                                    </Flex>
                                                );
                                            })}
                                        </VStack>
                                    )}
                                </Box>
                            );
                        }

                        return (
                            <Flex
                                key={item.id}
                                as="button"
                                align="center"
                                justify="space-between"
                                px={3}
                                py={2.5}
                                borderRadius="xl"
                                cursor="pointer"
                                transition="all 0.16s ease-in-out"
                                bg={isActive ? 'linear-gradient(90deg, #1769FF 0%, #2563EB 100%)' : 'transparent'}
                                color={isActive ? 'white' : 'whiteAlpha.800'}
                                fontWeight={isActive ? '700' : '500'}
                                fontSize="sm"
                                textAlign="left"
                                w="100%"
                                border="none"
                                boxShadow={isActive ? '0 8px 18px rgba(23, 105, 255, 0.35)' : 'none'}
                                _hover={{
                                    bg: isActive ? 'linear-gradient(90deg, #1769FF 0%, #2563EB 100%)' : 'whiteAlpha.100',
                                    color: 'white',
                                }}
                                onClick={() => {
                                    if (onNavSelect) onNavSelect(item.id);
                                    if (isMobile && onClose) onClose();
                                }}
                            >
                                <HStack gap={3}>
                                    <Icon size={18} color={isActive ? '#FFFFFF' : '#94A3B8'} />
                                    <Text as="span">{item.label}</Text>
                                </HStack>
                                {item.badge && (
                                    <Badge
                                        bg={item.badge === 'Active' ? (isActive ? 'white' : '#10B981') : (isActive ? 'white' : 'whiteAlpha.200')}
                                        color={isActive ? '#1769FF' : 'white'}
                                        fontSize="2xs"
                                        fontWeight="700"
                                        px={2}
                                        py={0.5}
                                        borderRadius="full"
                                    >
                                        {item.badge}
                                    </Badge>
                                )}
                            </Flex>
                        );
                            })}
                        </VStack>
                    ))}
                </VStack>
            </Box>

            {/* Bottom Section: Account Compliance Card & Quick Actions */}
            <Box pt={3} borderTopWidth="1px" borderColor="whiteAlpha.100" flexShrink={0}>
                {portal === 'user' ? (
                    <Box
                        as="button"
                        w="100%"
                        textAlign="left"
                        p={3}
                        mb={3}
                        borderRadius="xl"
                        bg="linear-gradient(135deg, rgba(16, 185, 129, 0.22) 0%, rgba(4, 120, 87, 0.35) 100%)"
                        borderWidth="1px"
                        borderColor="rgba(16, 185, 129, 0.35)"
                        cursor="pointer"
                        transition="all 0.16s ease"
                        _hover={{ bg: 'linear-gradient(135deg, rgba(16, 185, 129, 0.3) 0%, rgba(4, 120, 87, 0.45) 100%)' }}
                        onClick={() => {
                            if (onNavSelect) onNavSelect('Security');
                            if (isMobile && onClose) onClose();
                        }}
                    >
                        <HStack gap={2.5} align="flex-start">
                            <Flex
                                w={8}
                                h={8}
                                borderRadius="lg"
                                bg="#10B981"
                                align="center"
                                justify="center"
                                flexShrink={0}
                                boxShadow="0 4px 12px rgba(16, 185, 129, 0.35)"
                            >
                                <ShieldIcon size={16} color="#FFFFFF" />
                            </Flex>
                            <Box minW={0}>
                                <Text fontSize="xs" fontWeight="800" color="white" lineHeight="1.2">
                                    {isVerified ? 'Your Account is Secure' : 'Verify Your Account'}
                                </Text>
                                <Text fontSize="2xs" color="whiteAlpha.800" mt={0.5} lineHeight="1.3">
                                    {hasTwoFactor ? 'Protected with KYC & 2FA' : 'Protected with bank-grade security'}
                                </Text>
                            </Box>
                        </HStack>
                    </Box>
                ) : (
                    <Flex
                        align="center"
                        gap={3}
                        p={2}
                        borderRadius="lg"
                        bg="whiteAlpha.50"
                        mb={3}
                    >
                        <UserAvatar
                            name={user?.display_name || user?.name || user?.username || 'Admin'}
                            src={user?.profile_photo ? (user.profile_photo.startsWith('http') || user.profile_photo.startsWith('/') ? user.profile_photo : `/${user.profile_photo}`) : undefined}
                            size="sm"
                            isVerified={isVerified}
                        />
                        <Box flex={1} overflow="hidden">
                            <Text fontSize="xs" fontWeight="700" color="white" truncate>
                                {user?.name || user?.username || 'Administrator'}
                            </Text>
                            <Text fontSize="2xs" color="whiteAlpha.600" truncate>
                                {user?.email || 'admin@migratepay.com'}
                            </Text>
                        </Box>
                    </Flex>
                )}

                <HStack gap={1} justify="space-between">
                    <Button
                        as="a"
                        href="/"
                        size="xs"
                        variant="ghost"
                        color="whiteAlpha.700"
                        _hover={{ bg: 'whiteAlpha.150', color: 'white' }}
                        px={2}
                        borderRadius="md"
                    >
                        <ExternalLinkIcon size={13} style={{ marginRight: '5px' }} />
                        Main Site
                    </Button>
                    {portal === 'user' && (
                        <Button
                            size="xs"
                            variant="ghost"
                            color="whiteAlpha.700"
                            _hover={{ bg: 'whiteAlpha.150', color: 'white' }}
                            px={2}
                            borderRadius="md"
                            onClick={() => {
                                if (onNavSelect) onNavSelect('Support');
                                if (isMobile && onClose) onClose();
                            }}
                        >
                            Help
                        </Button>
                    )}
                    <Button
                        size="xs"
                        variant="ghost"
                        color="red.300"
                        _hover={{ bg: 'red.900', color: 'red.100' }}
                        onClick={logout}
                        px={2}
                        borderRadius="md"
                    >
                        <LogoutIcon size={13} style={{ marginRight: '4px' }} />
                        Logout
                    </Button>
                </HStack>
            </Box>
        </Flex>
    );

    if (isMobile) {
        if (!isOpen) return null;
        return (
            <Box
                position="fixed"
                top={0}
                left={0}
                w="100vw"
                h="100vh"
                zIndex={1000}
                bg="blackAlpha.700"
                onClick={onClose}
            >
                <Box
                    w="280px"
                    h="100%"
                    data-testid="mobile-sidebar-drawer"
                    onClick={(e) => e.stopPropagation()}
                >
                    {sidebarContent}
                </Box>
            </Box>
        );
    }

    return (
        <Box as="nav" h="100vh" position="sticky" top={0} zIndex={50} flexShrink={0}>
            {sidebarContent}
        </Box>
    );
};

export default Sidebar;

