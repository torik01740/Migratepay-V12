import React, { useState } from 'react';
import {
    Box,
    Flex,
    VStack,
    HStack,
    Text,
    Heading,
    Button,
    Badge,
    Spinner,
} from '@chakra-ui/react';
import connectApi from '../../services/connectApi';
import { UserAvatar } from '../common/UserAvatar';
import {
    CloseIcon,
    SearchIcon,
    CheckCircleIcon,
    ExternalLinkIcon,
    AlertCircleIcon,
    UserPlusIcon,
    LockIcon,
} from '../common/Icons';

export const NewConversationModal = ({ isOpen, onClose, onConversationReady }) => {
    const [email, setEmail] = useState('');
    const [searching, setSearching] = useState(false);
    const [starting, setStarting] = useState(false);
    const [error, setError] = useState('');
    const [discovery, setDiscovery] = useState(null);

    if (!isOpen) return null;

    const resetModal = () => {
        setEmail('');
        setError('');
        setDiscovery(null);
        setSearching(false);
        setStarting(false);
        onClose();
    };

    const handleDiscover = async (e) => {
        e.preventDefault();
        const trimmed = email.trim();
        if (!trimmed) {
            setError('Please enter a registered user email address.');
            return;
        }

        setSearching(true);
        setError('');
        setDiscovery(null);

        try {
            const res = await connectApi.discoverByEmail(trimmed);
            if (res.success && res.recipient) {
                setDiscovery(res);
            } else {
                setError(res.message || 'No eligible active user account was found.');
            }
        } catch (err) {
            const msg =
                err?.response?.data?.message ||
                err?.response?.data?.errors?.email?.[0] ||
                'Unable to locate an eligible user for that email address.';
            setError(msg);
        } finally {
            setSearching(false);
        }
    };

    const handleStart = async () => {
        if (!discovery?.recipient?.id) return;

        setStarting(true);
        setError('');
        try {
            const res = await connectApi.startConversation({
                recipient_id: discovery.recipient.id,
            });
            if (res.success && res.conversation) {
                onConversationReady(res.conversation);
                resetModal();
            } else {
                setError(res.message || 'Could not open conversation.');
            }
        } catch (err) {
            setError(err?.response?.data?.message || 'Failed to start conversation.');
        } finally {
            setStarting(false);
        }
    };

    const recipient = discovery?.recipient;
    const hasExisting = Boolean(discovery?.existing_conversation_id);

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
            onClick={resetModal}
        >
            <Box
                bg="white"
                borderRadius="2xl"
                maxW="480px"
                w="100%"
                shadow="2xl"
                borderWidth="1px"
                borderColor="#E2E8F0"
                overflow="hidden"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <Flex
                    px={6}
                    py={4}
                    align="center"
                    justify="space-between"
                    borderBottomWidth="1px"
                    borderColor="#F1F5F9"
                    bg="#F8FAFC"
                >
                    <HStack gap={2.5}>
                        <Flex
                            w={8}
                            h={8}
                            borderRadius="lg"
                            bg="#002147"
                            color="white"
                            align="center"
                            justify="center"
                        >
                            <UserPlusIcon size={16} />
                        </Flex>
                        <Box>
                            <Heading size="sm" color="#0A1128" fontWeight="800">
                                New Conversation
                            </Heading>
                            <Text fontSize="2xs" color="#64748B">
                                Find a registered MigratePay member by email address
                            </Text>
                        </Box>
                    </HStack>
                    <Button
                        size="xs"
                        variant="ghost"
                        onClick={resetModal}
                        p={1}
                        minW="auto"
                        aria-label="Close modal"
                    >
                        <CloseIcon size={16} />
                    </Button>
                </Flex>

                <Box p={6}>
                    {/* Email Discovery Form */}
                    <form onSubmit={handleDiscover}>
                        <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1.5}>
                            Recipient Email Address
                        </Text>
                        <HStack gap={2}>
                            <Box position="relative" flex={1}>
                                <Box
                                    position="absolute"
                                    left="12px"
                                    top="50%"
                                    transform="translateY(-50%)"
                                    color="#94A3B8"
                                    pointerEvents="none"
                                >
                                    <SearchIcon size={15} />
                                </Box>
                                <input
                                    type="email"
                                    value={email}
                                    onChange={(e) => {
                                        setEmail(e.target.value);
                                        if (error) setError('');
                                    }}
                                    placeholder="name@example.com"
                                    autoFocus
                                    style={{
                                        width: '100%',
                                        padding: '10px 12px 10px 36px',
                                        borderRadius: '10px',
                                        border: '1px solid #CBD5E1',
                                        fontSize: '13px',
                                        outline: 'none',
                                        color: '#0A1128',
                                    }}
                                />
                            </Box>
                            <Button
                                type="submit"
                                bg="#1769FF"
                                color="white"
                                _hover={{ bg: '#1358D8' }}
                                borderRadius="lg"
                                px={4}
                                h="40px"
                                fontSize="xs"
                                fontWeight="700"
                                loading={searching}
                            >
                                Find
                            </Button>
                        </HStack>
                    </form>

                    {error && (
                        <Flex
                            mt={3}
                            p={3}
                            borderRadius="xl"
                            bg="#FEF2F2"
                            borderWidth="1px"
                            borderColor="#FECACA"
                            align="center"
                            gap={2}
                            color="#B91C1C"
                        >
                            <AlertCircleIcon size={16} />
                            <Text fontSize="xs" fontWeight="600">
                                {error}
                            </Text>
                        </Flex>
                    )}

                    {searching && (
                        <Flex justify="center" align="center" py={8} gap={2.5}>
                            <Spinner size="sm" color="#1769FF" />
                            <Text fontSize="xs" color="#64748B" fontWeight="500">
                                Searching directory...
                            </Text>
                        </Flex>
                    )}

                    {/* Recipient Confirmation Preview */}
                    {recipient && !searching && (
                        <Box
                            mt={5}
                            p={4}
                            borderRadius="xl"
                            borderWidth="1px"
                            borderColor="#E2E8F0"
                            bg="#F8FAFC"
                        >
                            <Text
                                fontSize="2xs"
                                fontWeight="800"
                                color="#64748B"
                                textTransform="uppercase"
                                letterSpacing="0.06em"
                                mb={3}
                            >
                                Confirm Recipient Profile
                            </Text>

                            <Flex gap={3.5} align="flex-start">
                                <UserAvatar
                                    name={recipient.name || recipient.username}
                                    src={recipient.profile_photo}
                                    size="lg"
                                    isVerified={recipient.is_verified}
                                    isOnline={recipient.is_online}
                                />
                                <Box flex={1} minW={0}>
                                    <HStack gap={2} wrap="wrap">
                                        <Text fontSize="sm" fontWeight="800" color="#0A1128">
                                            {recipient.name}
                                        </Text>
                                        {recipient.is_verified && (
                                            <Badge
                                                colorPalette="green"
                                                variant="subtle"
                                                fontSize="2xs"
                                                px={2}
                                                borderRadius="full"
                                            >
                                                Verified
                                            </Badge>
                                        )}
                                    </HStack>

                                    {recipient.username && (
                                        <Text fontSize="xs" color="#64748B" fontWeight="500">
                                            @{recipient.username}
                                        </Text>
                                    )}

                                    {recipient.headline && (
                                        <Text fontSize="xs" color="#334155" fontWeight="600" mt={1}>
                                            {recipient.headline}
                                        </Text>
                                    )}

                                    {/* Respect email privacy settings strictly */}
                                    <HStack gap={1.5} mt={1.5} color="#475569">
                                        {recipient.show_email_publicly && recipient.email ? (
                                            <Text fontSize="xs" fontWeight="600" color="#002147">
                                                {recipient.email}
                                            </Text>
                                        ) : (
                                            <HStack gap={1} color="#64748B">
                                                <LockIcon size={12} />
                                                <Text fontSize="2xs">
                                                    Email hidden per user privacy settings
                                                </Text>
                                            </HStack>
                                        )}
                                    </HStack>

                                    <HStack gap={3} mt={2} wrap="wrap" fontSize="2xs" color="#64748B">
                                        {recipient.location && <Text>{recipient.location}</Text>}
                                        <Text fontWeight="600" color="#006A4E">
                                            {recipient.completed_deals_count || 0} completed deals
                                        </Text>
                                    </HStack>

                                    {recipient.bio && (
                                        <Text
                                            fontSize="xs"
                                            color="#475569"
                                            mt={2}
                                            lineClamp={2}
                                        >
                                            {recipient.bio}
                                        </Text>
                                    )}

                                    {recipient.public_profile_url && (
                                        <Box mt={2.5}>
                                            <a
                                                href={recipient.public_profile_url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                style={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '5px',
                                                    fontSize: '12px',
                                                    fontWeight: 700,
                                                    color: '#1769FF',
                                                    textDecoration: 'none',
                                                }}
                                            >
                                                View Public Profile
                                                <ExternalLinkIcon size={12} />
                                            </a>
                                        </Box>
                                    )}
                                </Box>
                            </Flex>

                            <Flex justify="flex-end" gap={2.5} mt={4} pt={3} borderTopWidth="1px" borderColor="#E2E8F0">
                                <Button
                                    size="sm"
                                    variant="outline"
                                    borderColor="#CBD5E1"
                                    borderRadius="lg"
                                    onClick={() => {
                                        setDiscovery(null);
                                        setEmail('');
                                    }}
                                >
                                    Search Another
                                </Button>
                                <Button
                                    size="sm"
                                    bg="#002147"
                                    color="white"
                                    _hover={{ bg: '#0A1128' }}
                                    borderRadius="lg"
                                    px={5}
                                    loading={starting}
                                    onClick={handleStart}
                                >
                                    <CheckCircleIcon size={14} style={{ marginRight: '6px' }} />
                                    {hasExisting ? 'Open Existing Conversation' : 'Start Conversation'}
                                </Button>
                            </Flex>
                        </Box>
                    )}
                </Box>
            </Box>
        </Box>
    );
};

export default NewConversationModal;
