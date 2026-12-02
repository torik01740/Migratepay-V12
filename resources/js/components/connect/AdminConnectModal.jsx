import React, { useState, useEffect, useCallback } from 'react';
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
    Textarea,
} from '@chakra-ui/react';
import adminApi from '../../services/adminApi';
import { toaster } from '../feedback/toaster';
import {
    CloseIcon,
    SearchIcon,
    LockIcon,
    UnlockIcon,
    BriefcaseIcon,
    FileIcon,
    DownloadIcon,
    SecurityIcon,
    AlertCircleIcon,
    SendIcon,
} from '../common/Icons';

const formatBytes = (bytes) => {
    if (!bytes || bytes < 1024) return `${bytes || 0} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

export const AdminConnectModal = ({
    isOpen,
    onClose,
    targetUser = null,
    initialConversationId = null,
    onUpdated,
}) => {
    const [conversations, setConversations] = useState([]);
    const [loadingList, setLoadingList] = useState(false);
    const [typeFilter, setTypeFilter] = useState('all');
    const [search, setSearch] = useState('');

    const [selectedConv, setSelectedConv] = useState(null);
    const [messages, setMessages] = useState([]);
    const [canIntervene, setCanIntervene] = useState(false);
    const [loadingDetail, setLoadingDetail] = useState(false);

    // Intervention controls
    const [interventionMode, setInterventionMode] = useState(null); // 'lock' | 'unlock' | 'notice' | null
    const [reason, setReason] = useState('');
    const [noticeBody, setNoticeBody] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const loadUserConversations = useCallback(async () => {
        if (!targetUser?.id) return;
        setLoadingList(true);
        try {
            const params = {};
            if (typeFilter !== 'all') params.type = typeFilter;
            if (search.trim()) params.search = search.trim();
            const res = await adminApi.getUserConnectConversations(targetUser.id, params);
            if (res.success) {
                setConversations(res.conversations || []);
            }
        } catch (err) {
            toaster.create({
                title: 'Access Restricted',
                description: err?.response?.data?.message || 'Unable to load user communications.',
                type: 'error',
            });
        } finally {
            setLoadingList(false);
        }
    }, [targetUser?.id, typeFilter, search]);

    const inspectConversation = useCallback(async (convId) => {
        if (!convId) return;
        setLoadingDetail(true);
        setInterventionMode(null);
        setReason('');
        setNoticeBody('');
        try {
            const res = await adminApi.getConnectConversationDetail(convId);
            if (res.success) {
                setSelectedConv(res.conversation);
                setMessages(res.messages || []);
                setCanIntervene(Boolean(res.can_intervene));
            }
        } catch (err) {
            toaster.create({
                title: 'Access Restricted',
                description: err?.response?.data?.message || 'Unable to inspect conversation.',
                type: 'error',
            });
        } finally {
            setLoadingDetail(false);
        }
    }, []);

    useEffect(() => {
        if (!isOpen) {
            setSelectedConv(null);
            setMessages([]);
            setConversations([]);
            setInterventionMode(null);
            return;
        }
        if (targetUser?.id) {
            loadUserConversations();
        }
        if (initialConversationId) {
            inspectConversation(initialConversationId);
        }
    }, [isOpen, targetUser?.id, initialConversationId, loadUserConversations, inspectConversation]);

    if (!isOpen) return null;

    const handleInterventionSubmit = async (e) => {
        e.preventDefault();
        if (!selectedConv) return;

        setSubmitting(true);
        try {
            if (interventionMode === 'lock') {
                const res = await adminApi.lockConnectConversation(selectedConv.id, reason);
                if (res.success) {
                    toaster.create({ title: 'Conversation Locked', description: 'Lock recorded in audit log.', type: 'warning' });
                    setSelectedConv(res.conversation);
                }
            } else if (interventionMode === 'unlock') {
                const res = await adminApi.unlockConnectConversation(selectedConv.id, reason);
                if (res.success) {
                    toaster.create({ title: 'Conversation Unlocked', description: 'Unlock recorded in audit log.', type: 'success' });
                    setSelectedConv(res.conversation);
                }
            } else if (interventionMode === 'notice') {
                const res = await adminApi.postConnectAdminNotice(selectedConv.id, noticeBody, reason);
                if (res.success) {
                    toaster.create({ title: 'Official Notice Posted', description: 'Attributable admin notice delivered.', type: 'success' });
                    await inspectConversation(selectedConv.id);
                }
            }

            setInterventionMode(null);
            setReason('');
            setNoticeBody('');
            if (targetUser?.id) loadUserConversations();
            onUpdated?.();
        } catch (err) {
            toaster.create({
                title: 'Intervention Failed',
                description: err?.response?.data?.message || 'Action rejected by server.',
                type: 'error',
            });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Box
            position="fixed"
            inset={0}
            bg="blackAlpha.700"
            zIndex={1200}
            display="flex"
            alignItems="center"
            justifyContent="center"
            p={{ base: 2, md: 6 }}
            onClick={onClose}
        >
            <Flex
                direction="column"
                bg="white"
                borderRadius="2xl"
                maxW="1100px"
                w="100%"
                h={{ base: '90vh', md: '82vh' }}
                shadow="2xl"
                overflow="hidden"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <Flex px={6} py={4} bg="#0A1128" color="white" align="center" justify="space-between">
                    <HStack gap={3}>
                        <SecurityIcon size={20} color="#60A5FA" />
                        <Box>
                            <Heading size="sm" fontWeight="800">
                                {targetUser
                                    ? `Connect Oversight — ${targetUser.name} (${targetUser.email})`
                                    : `Conversation Audit #${selectedConv?.id || initialConversationId}`}
                            </Heading>
                            <Text fontSize="2xs" color="whiteAlpha.700">
                                All communication access and administrative actions are permanently audit-logged.
                            </Text>
                        </Box>
                    </HStack>
                    <Button size="sm" variant="ghost" color="white" _hover={{ bg: 'whiteAlpha.200' }} onClick={onClose}>
                        <CloseIcon size={18} />
                    </Button>
                </Flex>

                <Flex flex={1} minH={0} overflow="hidden" direction={{ base: 'column', md: 'row' }}>
                    {/* Left: User's Conversations (when opened from User Profile) */}
                    {targetUser && (
                        <Flex
                            direction="column"
                            w={{ base: '100%', md: '340px' }}
                            borderRightWidth={{ base: '0px', md: '1px' }}
                            borderBottomWidth={{ base: '1px', md: '0px' }}
                            borderColor="#E2E8F0"
                            maxH={{ base: '240px', md: 'none' }}
                            bg="#F8FAFC"
                        >
                            <Box p={3} borderBottomWidth="1px" borderColor="#E2E8F0" bg="white">
                                <Box position="relative" mb={2}>
                                    <Box position="absolute" left="10px" top="50%" transform="translateY(-50%)" color="#94A3B8">
                                        <SearchIcon size={13} />
                                    </Box>
                                    <input
                                        type="text"
                                        value={search}
                                        onChange={(e) => setSearch(e.target.value)}
                                        placeholder="Filter participant or deal..."
                                        style={{
                                            width: '100%',
                                            padding: '7px 10px 7px 30px',
                                            borderRadius: '8px',
                                            border: '1px solid #CBD5E1',
                                            fontSize: '12px',
                                        }}
                                    />
                                </Box>
                                <HStack gap={1}>
                                    {['all', 'general', 'deal'].map((t) => (
                                        <Button
                                            key={t}
                                            flex={1}
                                            size="2xs"
                                            variant={typeFilter === t ? 'solid' : 'outline'}
                                            bg={typeFilter === t ? '#002147' : 'white'}
                                            color={typeFilter === t ? 'white' : '#475569'}
                                            onClick={() => setTypeFilter(t)}
                                        >
                                            {t === 'all' ? 'All' : t === 'general' ? 'Direct' : 'Deals'}
                                        </Button>
                                    ))}
                                </HStack>
                            </Box>

                            <Box flex={1} overflowY="auto" p={2}>
                                {loadingList ? (
                                    <Flex justify="center" py={8}><Spinner size="sm" color="#1769FF" /></Flex>
                                ) : conversations.length === 0 ? (
                                    <Text fontSize="xs" color="#64748B" textAlign="center" py={8}>
                                        No permitted conversations found for this user.
                                    </Text>
                                ) : (
                                    <VStack gap={1.5} align="stretch">
                                        {conversations.map((c) => {
                                            const isSel = selectedConv?.id === c.id;
                                            return (
                                                <Box
                                                    key={c.id}
                                                    p={2.5}
                                                    borderRadius="xl"
                                                    bg={isSel ? '#EEF6FF' : 'white'}
                                                    borderWidth="1px"
                                                    borderColor={isSel ? '#1769FF' : '#E2E8F0'}
                                                    cursor="pointer"
                                                    onClick={() => inspectConversation(c.id)}
                                                >
                                                    <Flex justify="space-between" align="center" mb={1}>
                                                        <Badge
                                                            colorPalette={c.type === 'deal' ? 'blue' : 'gray'}
                                                            variant="subtle"
                                                            fontSize="3xs"
                                                        >
                                                            {c.type === 'deal' ? `Deal #${c.deal?.deal_id || c.deal?.id}` : 'Direct'}
                                                        </Badge>
                                                        {c.status === 'locked' && (
                                                            <Badge colorPalette="red" fontSize="3xs">Locked</Badge>
                                                        )}
                                                    </Flex>
                                                    <Text fontSize="xs" fontWeight="700" color="#0A1128" truncate>
                                                        {c.participants?.map((p) => p.name).join(' ↔ ')}
                                                    </Text>
                                                    <Text fontSize="2xs" color="#64748B" truncate mt={0.5}>
                                                        {c.last_message?.body || 'No messages yet'}
                                                    </Text>
                                                </Box>
                                            );
                                        })}
                                    </VStack>
                                )}
                            </Box>
                        </Flex>
                    )}

                    {/* Right: Selected Conversation History & Interventions */}
                    <Flex direction="column" flex={1} minW={0} bg="white">
                        {!selectedConv ? (
                            <Flex flex={1} justify="center" align="center" p={8} textAlign="center">
                                <Text fontSize="sm" color="#64748B">
                                    Select a conversation to inspect participants, message history, and attachments.
                                </Text>
                            </Flex>
                        ) : loadingDetail ? (
                            <Flex flex={1} justify="center" align="center"><Spinner size="lg" color="#1769FF" /></Flex>
                        ) : (
                            <>
                                {/* Conversation Metadata & Intervention Bar */}
                                <Box p={4} borderBottomWidth="1px" borderColor="#E2E8F0" bg="#F8FAFC">
                                    <Flex justify="space-between" align="flex-start" wrap="wrap" gap={3}>
                                        <Box>
                                            <HStack gap={2} mb={1}>
                                                <Badge colorPalette={selectedConv.type === 'deal' ? 'blue' : 'purple'}>
                                                    {selectedConv.type === 'deal' ? 'Deal Conversation' : 'General Direct Conversation'}
                                                </Badge>
                                                <Badge colorPalette={selectedConv.status === 'locked' ? 'red' : 'green'}>
                                                    {selectedConv.status.toUpperCase()}
                                                </Badge>
                                                {selectedConv.deal && (
                                                    <Badge variant="outline" fontFamily="mono">
                                                        #{selectedConv.deal.deal_id} • {selectedConv.deal.title}
                                                    </Badge>
                                                )}
                                            </HStack>
                                            <Text fontSize="xs" color="#334155">
                                                <strong>Participants:</strong>{' '}
                                                {selectedConv.participants
                                                    ?.map((p) => `${p.name} (${p.email})`)
                                                    .join(' • ')}
                                            </Text>
                                            {selectedConv.locked_reason && (
                                                <Text fontSize="2xs" color="#B91C1C" mt={1}>
                                                    <strong>Lock Reason:</strong> {selectedConv.locked_reason}
                                                </Text>
                                            )}
                                        </Box>

                                        {canIntervene && (
                                            <HStack gap={2}>
                                                <Button
                                                    size="xs"
                                                    bg="#002147"
                                                    color="white"
                                                    onClick={() => setInterventionMode('notice')}
                                                >
                                                    <SendIcon size={12} style={{ marginRight: '5px' }} />
                                                    Post Official Notice
                                                </Button>
                                                {selectedConv.status === 'locked' ? (
                                                    <Button
                                                        size="xs"
                                                        colorPalette="green"
                                                        variant="outline"
                                                        onClick={() => setInterventionMode('unlock')}
                                                    >
                                                        <UnlockIcon size={12} style={{ marginRight: '5px' }} />
                                                        Unlock
                                                    </Button>
                                                ) : (
                                                    <Button
                                                        size="xs"
                                                        colorPalette="red"
                                                        variant="outline"
                                                        onClick={() => setInterventionMode('lock')}
                                                    >
                                                        <LockIcon size={12} style={{ marginRight: '5px' }} />
                                                        Lock
                                                    </Button>
                                                )}
                                            </HStack>
                                        )}
                                    </Flex>

                                    {/* Intervention Action Form */}
                                    {interventionMode && (
                                        <Box mt={3} p={3} bg="white" borderRadius="xl" borderWidth="1px" borderColor="#CBD5E1">
                                            <form onSubmit={handleInterventionSubmit}>
                                                <VStack gap={2.5} align="stretch">
                                                    <Text fontSize="xs" fontWeight="800" color="#0A1128">
                                                        {interventionMode === 'lock'
                                                            ? 'Lock Conversation (Blocks New Messages)'
                                                            : interventionMode === 'unlock'
                                                            ? 'Unlock Conversation'
                                                            : 'Post Official Attributable Administrator Notice'}
                                                    </Text>

                                                    {interventionMode === 'notice' && (
                                                        <Textarea
                                                            size="sm"
                                                            rows={2}
                                                            required
                                                            value={noticeBody}
                                                            onChange={(e) => setNoticeBody(e.target.value)}
                                                            placeholder="Official notice message visible to participants..."
                                                        />
                                                    )}

                                                    <input
                                                        type="text"
                                                        required
                                                        minLength={5}
                                                        value={reason}
                                                        onChange={(e) => setReason(e.target.value)}
                                                        placeholder="Mandatory audit reason (minimum 5 characters)..."
                                                        style={{
                                                            width: '100%',
                                                            padding: '8px 12px',
                                                            borderRadius: '8px',
                                                            border: '1px solid #CBD5E1',
                                                            fontSize: '12px',
                                                        }}
                                                    />

                                                    <HStack justify="flex-end" gap={2}>
                                                        <Button size="xs" variant="ghost" onClick={() => setInterventionMode(null)}>
                                                            Cancel
                                                        </Button>
                                                        <Button
                                                            type="submit"
                                                            size="xs"
                                                            bg={interventionMode === 'lock' ? '#DC2626' : '#002147'}
                                                            color="white"
                                                            loading={submitting}
                                                        >
                                                            Confirm & Log Intervention
                                                        </Button>
                                                    </HStack>
                                                </VStack>
                                            </form>
                                        </Box>
                                    )}
                                </Box>

                                {/* Message History */}
                                <Box flex={1} overflowY="auto" p={4} bg="#F8FAFC">
                                    {messages.length === 0 ? (
                                        <Flex justify="center" align="center" h="100%">
                                            <Text fontSize="xs" color="#64748B">No messages recorded in this conversation.</Text>
                                        </Flex>
                                    ) : (
                                        <VStack gap={3} align="stretch">
                                            {messages.map((m) => (
                                                <Box
                                                    key={m.id}
                                                    p={3}
                                                    bg={m.type === 'admin_notice' ? '#FFFBEB' : 'white'}
                                                    borderWidth="1px"
                                                    borderColor={m.type === 'admin_notice' ? '#F59E0B' : '#E2E8F0'}
                                                    borderRadius="xl"
                                                >
                                                    <Flex justify="space-between" align="center" mb={1}>
                                                        <HStack gap={2}>
                                                            <Text fontSize="xs" fontWeight="800" color="#0A1128">
                                                                {m.sender?.name || 'User'}
                                                            </Text>
                                                            <Text fontSize="2xs" color="#64748B">
                                                                ({m.sender?.email})
                                                            </Text>
                                                            {m.type === 'admin_notice' && (
                                                                <Badge colorPalette="orange" fontSize="3xs">OFFICIAL NOTICE</Badge>
                                                            )}
                                                        </HStack>
                                                        <Text fontSize="3xs" color="#94A3B8">
                                                            {new Date(m.created_at).toLocaleString()}
                                                        </Text>
                                                    </Flex>

                                                    {m.body && (
                                                        <Text fontSize="xs" color="#1E293B" whiteSpace="pre-wrap" wordBreak="break-word">
                                                            {m.body}
                                                        </Text>
                                                    )}

                                                    {Array.isArray(m.attachments) && m.attachments.length > 0 && (
                                                        <HStack gap={2} wrap="wrap" mt={2}>
                                                            {m.attachments.map((att) => (
                                                                <HStack
                                                                    key={att.id}
                                                                    px={2.5}
                                                                    py={1.5}
                                                                    bg="#F1F5F9"
                                                                    borderRadius="lg"
                                                                    borderWidth="1px"
                                                                    borderColor="#CBD5E1"
                                                                    gap={2}
                                                                >
                                                                    <FileIcon size={13} color="#1769FF" />
                                                                    <Text fontSize="2xs" fontWeight="600">
                                                                        {att.original_name} ({formatBytes(att.file_size)})
                                                                    </Text>
                                                                    <a
                                                                        href={att.download_url}
                                                                        download={att.original_name}
                                                                        style={{ color: '#1769FF', display: 'inline-flex' }}
                                                                        title="Inspect / Download attachment (logged)"
                                                                    >
                                                                        <DownloadIcon size={13} />
                                                                    </a>
                                                                </HStack>
                                                            ))}
                                                        </HStack>
                                                    )}
                                                </Box>
                                            ))}
                                        </VStack>
                                    )}
                                </Box>
                            </>
                        )}
                    </Flex>
                </Flex>
            </Flex>
        </Box>
    );
};

export default AdminConnectModal;
