import React from 'react';
import {
    Box,
    Flex,
    VStack,
    HStack,
    Text,
    Heading,
    Button,
    Badge,
} from '@chakra-ui/react';
import { UserAvatar } from '../common/UserAvatar';
import { CloseIcon, ExternalLinkIcon, LockIcon } from '../common/Icons';

export const RecipientProfileModal = ({ recipient, isOpen, onClose }) => {
    if (!isOpen || !recipient) return null;

    return (
        <Box
            position="fixed"
            inset={0}
            bg="blackAlpha.600"
            backdropFilter="blur(3px)"
            zIndex={1200}
            display="flex"
            alignItems="center"
            justifyContent="center"
            p={4}
            onClick={onClose}
        >
            <Box
                bg="white"
                borderRadius="2xl"
                maxW="440px"
                w="100%"
                shadow="2xl"
                borderWidth="1px"
                borderColor="#E2E8F0"
                overflow="hidden"
                onClick={(e) => e.stopPropagation()}
            >
                <Flex
                    px={6}
                    py={4}
                    align="center"
                    justify="space-between"
                    bg="#0A1128"
                    color="white"
                >
                    <Text fontSize="sm" fontWeight="800">
                        Participant Profile
                    </Text>
                    <Button
                        size="xs"
                        variant="ghost"
                        color="white"
                        _hover={{ bg: 'whiteAlpha.200' }}
                        onClick={onClose}
                        p={1}
                        minW="auto"
                    >
                        <CloseIcon size={16} />
                    </Button>
                </Flex>

                <Box p={6}>
                    <Flex gap={4} align="center" mb={4}>
                        <UserAvatar
                            name={recipient.name || recipient.username}
                            src={recipient.profile_photo}
                            size="lg"
                            isVerified={recipient.is_verified}
                            isOnline={recipient.is_online}
                        />
                        <Box flex={1} minW={0}>
                            <HStack gap={2} wrap="wrap">
                                <Heading size="md" color="#0A1128" fontWeight="800">
                                    {recipient.name}
                                </Heading>
                                {recipient.is_verified && (
                                    <Badge colorPalette="green" variant="subtle" fontSize="2xs" borderRadius="full" px={2}>
                                        Verified
                                    </Badge>
                                )}
                            </HStack>
                            {recipient.username && (
                                <Text fontSize="xs" color="#64748B">
                                    @{recipient.username}
                                </Text>
                            )}
                            {recipient.headline && (
                                <Text fontSize="xs" color="#334155" fontWeight="600" mt={1}>
                                    {recipient.headline}
                                </Text>
                            )}
                        </Box>
                    </Flex>

                    <VStack gap={3} align="stretch" p={3.5} bg="#F8FAFC" borderRadius="xl" borderWidth="1px" borderColor="#E2E8F0">
                        <Flex justify="space-between" align="center">
                            <Text fontSize="2xs" fontWeight="700" color="#64748B" textTransform="uppercase">
                                Email Visibility
                            </Text>
                            {recipient.show_email_publicly && recipient.email ? (
                                <Text fontSize="xs" fontWeight="700" color="#0A1128">
                                    {recipient.email}
                                </Text>
                            ) : (
                                <HStack gap={1} color="#64748B">
                                    <LockIcon size={12} />
                                    <Text fontSize="2xs">Private</Text>
                                </HStack>
                            )}
                        </Flex>

                        {recipient.location && (
                            <Flex justify="space-between" align="center">
                                <Text fontSize="2xs" fontWeight="700" color="#64748B" textTransform="uppercase">
                                    Location
                                </Text>
                                <Text fontSize="xs" fontWeight="600" color="#0A1128">
                                    {recipient.location}
                                </Text>
                            </Flex>
                        )}

                        <Flex justify="space-between" align="center">
                            <Text fontSize="2xs" fontWeight="700" color="#64748B" textTransform="uppercase">
                                Escrow Reputation
                            </Text>
                            <Text fontSize="xs" fontWeight="800" color="#006A4E">
                                {recipient.completed_deals_count || 0} completed deals
                            </Text>
                        </Flex>
                    </VStack>

                    {recipient.bio && (
                        <Box mt={4}>
                            <Text fontSize="2xs" fontWeight="700" color="#64748B" textTransform="uppercase" mb={1}>
                                About
                            </Text>
                            <Text fontSize="xs" color="#334155" lineHeight="1.6">
                                {recipient.bio}
                            </Text>
                        </Box>
                    )}

                    <Flex justify="space-between" align="center" mt={6} pt={4} borderTopWidth="1px" borderColor="#F1F5F9">
                        {recipient.public_profile_url ? (
                            <a
                                href={recipient.public_profile_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    fontSize: '13px',
                                    fontWeight: 700,
                                    color: '#1769FF',
                                    textDecoration: 'none',
                                }}
                            >
                                Open Full Public Profile
                                <ExternalLinkIcon size={14} />
                            </a>
                        ) : <span />}

                        <Button size="sm" variant="outline" borderRadius="lg" onClick={onClose}>
                            Close
                        </Button>
                    </Flex>
                </Box>
            </Box>
        </Box>
    );
};

export default RecipientProfileModal;
