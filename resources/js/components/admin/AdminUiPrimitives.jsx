import React from 'react';
import { Box, Flex, Text, Badge } from '@chakra-ui/react';
import authService from '../../services/auth';

export const MiniWaveSvg = ({ color = '#155EEF' }) => (
    <svg
        viewBox="0 0 180 42"
        fill="none"
        style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            width: '100%',
            height: '36px',
            pointerEvents: 'none',
        }}
    >
        <path
            d="M0 32 C 28 20, 48 36, 78 22 C 108 8, 134 28, 180 12 L 180 42 L 0 42 Z"
            fill={color}
            fillOpacity="0.14"
        />
        <path
            d="M0 32 C 28 20, 48 36, 78 22 C 108 8, 134 28, 180 12"
            stroke={color}
            strokeOpacity="0.35"
            strokeWidth="2"
            fill="none"
        />
    </svg>
);

export const AdminKpiCard = ({
    label,
    value,
    subLabel = null,
    icon,
    iconBg = '#155EEF',
    iconColor = '#FFFFFF',
    gradient = 'linear-gradient(145deg, #EFF6FF 0%, #FFFFFF 82%)',
    borderColor = '#DBEAFE',
    waveColor = '#3B82F6',
    stacked = false,
    onClick = null,
}) => (
    <Box
        position="relative"
        overflow="hidden"
        borderRadius="2xl"
        bg={gradient}
        borderWidth="1px"
        borderColor={borderColor}
        p={stacked ? 4 : 4}
        pb={stacked ? 5 : 5}
        minH="104px"
        boxShadow="0 2px 10px rgba(15, 23, 42, 0.04)"
        cursor={onClick ? 'pointer' : 'default'}
        transition="all 0.18s ease"
        _hover={onClick ? { transform: 'translateY(-2px)', boxShadow: '0 8px 20px rgba(21, 94, 239, 0.1)' } : {}}
        onClick={onClick}
    >
        {stacked ? (
            <Flex direction="column" align="center" textAlign="center" gap={1.5} position="relative" zIndex={1}>
                <Flex
                    w="38px"
                    h="38px"
                    borderRadius="xl"
                    bg={iconBg}
                    color={iconColor}
                    align="center"
                    justify="center"
                    boxShadow="0 4px 10px rgba(15, 23, 42, 0.1)"
                >
                    {icon}
                </Flex>
                <Text fontSize="11px" fontWeight="700" color="#475467" lineHeight="1.2">
                    {label}
                </Text>
                <Text fontSize={{ base: 'lg', xl: 'xl' }} fontWeight="900" color="#101828" lineHeight="1.1">
                    {value}
                </Text>
                {subLabel && (
                    <Text fontSize="10px" fontWeight="600" color="#667085">
                        {subLabel}
                    </Text>
                )}
            </Flex>
        ) : (
            <Flex align="center" gap={3.5} position="relative" zIndex={1}>
                <Flex
                    w="44px"
                    h="44px"
                    borderRadius="xl"
                    bg={iconBg}
                    color={iconColor}
                    align="center"
                    justify="center"
                    flexShrink={0}
                    boxShadow="0 4px 10px rgba(15, 23, 42, 0.1)"
                >
                    {icon}
                </Flex>
                <Box minW={0}>
                    <Text fontSize="xs" fontWeight="700" color="#475467" letterSpacing="0.01em">
                        {label}
                    </Text>
                    <Text fontSize={{ base: 'md', xl: 'lg' }} fontWeight="900" color="#101828" lineHeight="1.2" mt={0.5}>
                        {value}
                    </Text>
                    {subLabel && (
                        <Text fontSize="11px" fontWeight="600" color="#667085" mt={0.5}>
                            {subLabel}
                        </Text>
                    )}
                </Box>
            </Flex>
        )}
        <MiniWaveSvg color={waveColor} />
    </Box>
);

export const AdminHeroBanner = ({
    illustration,
    title,
    subtitle,
    actions = null,
}) => (
    <Box
        position="relative"
        overflow="hidden"
        borderRadius="2xl"
        bg="linear-gradient(125deg, #1E3A8A 0%, #155EEF 54%, #0284C7 100%)"
        px={{ base: 5, md: 7 }}
        py={{ base: 5, md: 6 }}
        color="white"
        boxShadow="0 10px 28px rgba(21, 94, 239, 0.22)"
    >
        {/* Subtle decorative light waves matching approved Admin Tower references */}
        <Box
            position="absolute"
            right="-60px"
            top="-90px"
            w="320px"
            h="320px"
            borderRadius="full"
            bg="radial-gradient(circle, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0) 70%)"
            pointerEvents="none"
        />
        <Box
            position="absolute"
            left="24%"
            bottom="-110px"
            w="280px"
            h="280px"
            borderRadius="full"
            bg="radial-gradient(circle, rgba(56,189,248,0.22) 0%, rgba(56,189,248,0) 70%)"
            pointerEvents="none"
        />
        <Flex
            direction={{ base: 'column', md: 'row' }}
            align={{ base: 'flex-start', md: 'center' }}
            justify="space-between"
            gap={4}
            position="relative"
            zIndex={1}
        >
            <Flex align="center" gap={{ base: 4, md: 5 }}>
                {illustration && (
                    <Box flexShrink={0} display={{ base: 'none', sm: 'block' }}>
                        {illustration}
                    </Box>
                )}
                <Box>
                    <Text fontSize={{ base: 'xl', md: '2xl' }} fontWeight="900" letterSpacing="-0.02em" lineHeight="1.2">
                        {title}
                    </Text>
                    <Text fontSize={{ base: 'xs', md: 'sm' }} color="whiteAlpha.900" mt={1.5} maxW="580px" fontWeight="500">
                        {subtitle}
                    </Text>
                </Box>
            </Flex>
            {actions && <Box flexShrink={0}>{actions}</Box>}
        </Flex>
    </Box>
);

export const UserAvatarBadge = ({ name, photo, size = '34px', gradient = 'linear-gradient(135deg, #155EEF 0%, #6366F1 100%)' }) => {
    const initials = (name || 'U')
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((n) => n[0]?.toUpperCase())
        .join('') || 'U';

    if (photo) {
        return (
            <Box
                w={size}
                h={size}
                borderRadius="full"
                overflow="hidden"
                flexShrink={0}
                border="2px solid #E2E8F0"
            >
                <img
                    src={photo.startsWith('/') || photo.startsWith('http') ? photo : `/${photo}`}
                    alt={name || 'User'}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
            </Box>
        );
    }

    return (
        <Flex
            w={size}
            h={size}
            borderRadius="full"
            bg={gradient}
            color="white"
            fontSize="xs"
            fontWeight="800"
            align="center"
            justify="center"
            flexShrink={0}
        >
            {initials}
        </Flex>
    );
};

export const formatMoney = (val, currency = 'BDT') => {
    const n = Number(val || 0);
    return authService.formatCurrency(n, currency);
};

export const formatDateTime = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    });
};

export const formatShortDate = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
};

export const formatRelativeTime = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    const diffMs = Date.now() - d.getTime();
    if (Number.isNaN(diffMs) || diffMs < 0) return 'just now';
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins} min${mins > 1 ? 's' : ''} ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs} hour${hrs > 1 ? 's' : ''} ago`;
    const days = Math.floor(hrs / 24);
    return `${days} day${days > 1 ? 's' : ''} ago`;
};

export const getStatusPillStyle = (status) => {
    const s = String(status || '').toLowerCase();
    switch (s) {
        case 'approved':
        case 'completed':
        case 'released':
        case 'active':
        case 'resolved':
        case 'published':
            return { bg: '#ECFDF3', color: '#027A48', borderColor: '#ABEFC6', dot: '#12B76A' };
        case 'processing':
        case 'funds_secured':
        case 'ongoing':
        case 'in_progress':
        case 'in progress':
            return { bg: '#EFF8FF', color: '#175CD3', borderColor: '#B2DDFF', dot: '#155EEF' };
        case 'pending':
        case 'pending_review':
        case 'awaiting_acceptance':
        case 'buyer_review':
        case 'under_review':
        case 'awaiting_buyer':
        case 'awaiting_seller':
        case 'waiting_for_user':
        case 'waiting for user':
        case 'waiting_for_support':
        case 'waiting for support':
            return { bg: '#FFFAEB', color: '#B54708', borderColor: '#FEDF89', dot: '#F79009' };
        case 'rejected':
        case 'failed':
        case 'disputed':
        case 'declined':
        case 'cancelled':
        case 'open':
        case 'escalated':
        case 'high':
        case 'urgent':
            return { bg: '#FEF3F2', color: '#B42318', borderColor: '#FECDCA', dot: '#F04438' };
        case 'normal':
        case 'medium':
            return { bg: '#EFF8FF', color: '#175CD3', borderColor: '#B2DDFF', dot: '#155EEF' };
        case 'closed':
        case 'inactive':
        case 'draft':
        case 'low':
        case 'none':
        default:
            return { bg: '#F2F4F7', color: '#344054', borderColor: '#E4E7EC', dot: '#667085' };
    }
};

export const StatusPill = ({ status, label }) => {
    const st = getStatusPillStyle(status);
    return (
        <Badge
            display="inline-flex"
            alignItems="center"
            gap={1.5}
            bg={st.bg}
            color={st.color}
            borderWidth="1px"
            borderColor={st.borderColor}
            borderRadius="full"
            px={2.5}
            py={0.5}
            fontSize="11px"
            fontWeight="700"
            textTransform="none"
            whiteSpace="nowrap"
        >
            <Box w="6px" h="6px" borderRadius="full" bg={st.dot} />
            {label || String(status || 'Unknown').replace(/_/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase())}
        </Badge>
    );
};

export const exportRowsToCsv = (filename, headers, rows) => {
    const escape = (cell) => {
        const str = cell === null || cell === undefined ? '' : String(cell);
        return `"${str.replace(/"/g, '""')}"`;
    };
    const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
};
