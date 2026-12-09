import React, { useEffect, useState } from 'react';
import {
    Box,
    Flex,
    VStack,
    HStack,
    Text,
    Badge,
    Button,
    Spinner,
} from '@chakra-ui/react';
import {
    BellIcon,
    CheckCircleIcon,
    DealsIcon,
    ChatIcon,
    DepositIcon,
    WithdrawalIcon,
    SecurityIcon,
    SupportIcon,
} from '../common/Icons';
import { userProfileApi } from '../../services/dashboardApi';
import { useAuth } from '../../hooks/useAuth';
import { toaster } from '../feedback/toaster';

function getNotificationMeta(type = '', relatedType = '') {
    const t = `${type} ${relatedType}`.toLowerCase();
    if (t.includes('connect') || t.includes('message')) {
        return { Icon: ChatIcon, bg: '#EEF2FF', color: '#4F46E5', nav: 'Messages' };
    }
    if (t.includes('deposit')) {
        return { Icon: DepositIcon, bg: '#ECFDF5', color: '#059669', nav: 'Deposit' };
    }
    if (t.includes('withdraw')) {
        return { Icon: WithdrawalIcon, bg: '#EFF6FF', color: '#1D4ED8', nav: 'Withdraw' };
    }
    if (t.includes('verification') || t.includes('kyc')) {
        return { Icon: CheckCircleIcon, bg: '#F0FDFA', color: '#0D9488', nav: 'Profile' };
    }
    if (t.includes('security') || t.includes('mfa') || t.includes('password')) {
        return { Icon: SecurityIcon, bg: '#F5F3FF', color: '#6D28D9', nav: 'Security' };
    }
    if (t.includes('support') || t.includes('ticket')) {
        return { Icon: SupportIcon, bg: '#FFF7ED', color: '#EA580C', nav: 'Support' };
    }
    if (t.includes('dispute') || t.includes('report')) {
        return { Icon: DealsIcon, bg: '#FEF3F2', color: '#F04438', nav: 'Deals' };
    }
    return { Icon: DealsIcon, bg: '#EFF6FF', color: '#1769FF', nav: 'Deals' };
}

export const NotificationDropdown = ({ isOpen, onClose, onNavigate, onNavSelect }) => {
    const {
        notifications: authNotifications,
        unreadCount: authUnreadCount,
        setNotifications: setAuthNotifications,
        setUnreadCount: setAuthUnreadCount,
        syncNotifications,
    } = useAuth();

    const [loading, setLoading] = useState(false);
    const [showAll, setShowAll] = useState(false);

    useEffect(() => {
        if (!isOpen) {
            setShowAll(false);
            return;
        }
        let active = true;
        setLoading(authNotifications.length === 0);
        syncNotifications().finally(() => {
            if (active) setLoading(false);
        });
        return () => {
            active = false;
        };
    }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

    const navigateTarget = onNavSelect || onNavigate;

    const handleMarkRead = async (notification) => {
        if (!notification.is_read) {
            setAuthNotifications((prev) =>
                prev.map((n) => (n.id === notification.id ? { ...n, is_read: true } : n))
            );
            setAuthUnreadCount((c) => Math.max(0, Number(c || 0) - 1));
            try {
                await userProfileApi.markNotificationRead(notification.id);
            } catch (_) {
                // Silent resilience
            }
        }

        const meta = getNotificationMeta(notification.type, notification.related_type);
        if (navigateTarget) {
            navigateTarget(meta.nav);
        }
        onClose();
    };

    const handleMarkAllRead = async () => {
        setAuthNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
        setAuthUnreadCount(0);
        try {
            await userProfileApi.markAllNotificationsRead();
            toaster.create({
                title: 'Notifications Cleared',
                description: 'All notifications marked as read.',
                type: 'info',
            });
        } catch (e) {
            console.error(e);
        }
    };

    if (!isOpen) return null;

    const displayedList = showAll ? authNotifications : authNotifications.slice(0, 8);

    return (
        <Box
            position="absolute"
            top="calc(100% + 10px)"
            right={0}
            w={{ base: '305px', sm: '375px' }}
            bg="white"
            borderRadius="2xl"
            borderWidth="1px"
            borderColor="gray.200"
            boxShadow="0 20px 50px rgba(15, 23, 42, 0.16)"
            zIndex={150}
            overflow="hidden"
            onClick={(e) => e.stopPropagation()}
        >
            <Flex
                px={4}
                py={3.5}
                bg="linear-gradient(90deg, #F8FAFC 0%, #FFFFFF 100%)"
                borderBottomWidth="1px"
                borderColor="gray.100"
                justify="space-between"
                align="center"
            >
                <HStack gap={2}>
                    <Flex
                        w={7}
                        h={7}
                        borderRadius="lg"
                        bg="#EFF6FF"
                        align="center"
                        justify="center"
                    >
                        <BellIcon size={15} color="#1769FF" />
                    </Flex>
                    <Text fontSize="sm" fontWeight="800" color="gray.900">
                        Notifications
                    </Text>
                    {authUnreadCount > 0 && (
                        <Badge bg="#EF4444" color="white" borderRadius="full" px={2} py={0.5} fontSize="2xs" fontWeight="800">
                            {authUnreadCount} new
                        </Badge>
                    )}
                </HStack>
                {authUnreadCount > 0 && (
                    <Button
                        variant="ghost"
                        size="xs"
                        color="#1769FF"
                        fontWeight="700"
                        _hover={{ bg: '#EFF6FF' }}
                        onClick={handleMarkAllRead}
                    >
                        Mark all read
                    </Button>
                )}
            </Flex>

            <Box maxH={showAll ? '420px' : '320px'} overflowY="auto">
                {loading ? (
                    <Flex py={10} justify="center">
                        <Spinner size="sm" color="#1769FF" />
                    </Flex>
                ) : displayedList.length === 0 ? (
                    <Flex direction="column" align="center" justify="center" py={10} px={6} textAlign="center">
                        <Flex w={12} h={12} borderRadius="full" bg="gray.100" align="center" justify="center" mb={2.5}>
                            <CheckCircleIcon size={22} color="#10B981" />
                        </Flex>
                        <Text fontSize="sm" fontWeight="700" color="gray.800">
                            All caught up
                        </Text>
                        <Text fontSize="xs" color="gray.500" mt={0.5}>
                            You have no new account or transaction alerts.
                        </Text>
                    </Flex>
                ) : (
                    <VStack align="stretch" gap={0} divideY="1px" divideColor="gray.100">
                        {displayedList.map((n) => {
                            const meta = getNotificationMeta(n.type, n.related_type);
                            const IconComp = meta.Icon;
                            return (
                                <Flex
                                    key={n.id}
                                    px={4}
                                    py={3}
                                    gap={3}
                                    align="flex-start"
                                    cursor="pointer"
                                    bg={n.is_read ? 'white' : '#F8FAFF'}
                                    transition="background 0.15s ease"
                                    _hover={{ bg: '#F1F5F9' }}
                                    onClick={() => handleMarkRead(n)}
                                >
                                    <Flex
                                        w={8}
                                        h={8}
                                        borderRadius="lg"
                                        bg={meta.bg}
                                        align="center"
                                        justify="center"
                                        flexShrink={0}
                                        mt={0.5}
                                    >
                                        <IconComp size={15} color={meta.color} />
                                    </Flex>
                                    <Box flex={1} minW={0}>
                                        <Flex justify="space-between" align="center" gap={2}>
                                            <Text fontSize="xs" fontWeight={n.is_read ? '600' : '800'} color="gray.900" truncate>
                                                {n.title || 'Account Update'}
                                            </Text>
                                            {!n.is_read && (
                                                <Box w={2} h={2} borderRadius="full" bg="#1769FF" flexShrink={0} />
                                            )}
                                        </Flex>
                                        <Text fontSize="xs" color="gray.600" mt={0.5} lineHeight="1.35">
                                            {n.message}
                                        </Text>
                                        <Text fontSize="2xs" color="gray.400" mt={1}>
                                            {n.created_at ? new Date(n.created_at).toLocaleString() : 'Just now'}
                                        </Text>
                                    </Box>
                                </Flex>
                            );
                        })}
                    </VStack>
                )}
            </Box>

            <Flex
                px={4}
                py={2.5}
                bg="#F8FAFC"
                borderTopWidth="1px"
                borderColor="gray.100"
                justify="space-between"
                align="center"
            >
                {authNotifications.length > 8 ? (
                    <Button
                        variant="ghost"
                        size="xs"
                        color="#1769FF"
                        fontWeight="700"
                        onClick={() => setShowAll((prev) => !prev)}
                    >
                        {showAll ? 'Show Less' : `View All (${authNotifications.length})`}
                    </Button>
                ) : (
                    <Text fontSize="2xs" color="gray.500" fontWeight="600">
                        Live security & wallet alerts
                    </Text>
                )}
                <Button variant="ghost" size="xs" color="gray.600" fontWeight="600" onClick={onClose}>
                    Close
                </Button>
            </Flex>
        </Box>
    );
};

export default NotificationDropdown;
