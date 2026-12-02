import React, { useState, useEffect, useCallback } from 'react';
import {
    Box,
    Flex,
    VStack,
    HStack,
    Text,
    Button,
    Badge,
    Spinner,
} from '@chakra-ui/react';
import adminApi from '../../../services/adminApi';
import { PageHeader } from '../../../components/common/PageHeader';
import { DashboardCard } from '../../../components/common/DashboardCard';
import { EmptyState } from '../../../components/common/EmptyState';
import { AdminConnectModal } from '../../../components/connect/AdminConnectModal';
import { toaster } from '../../../components/feedback/toaster';
import {
    ChatIcon,
    SearchIcon,
    SecurityIcon,
    BriefcaseIcon,
    LockIcon,
} from '../../../components/common/Icons';

export const ConnectOversightModule = () => {
    const [activeTab, setActiveTab] = useState('conversations'); // 'conversations' | 'audit'
    const [conversations, setConversations] = useState([]);
    const [auditLogs, setAuditLogs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [typeFilter, setTypeFilter] = useState('all');
    const [statusFilter, setStatusFilter] = useState('all');
    const [inspectConvId, setInspectConvId] = useState(null);

    const fetchConversations = useCallback(async () => {
        setLoading(true);
        try {
            const params = {};
            if (typeFilter !== 'all') params.type = typeFilter;
            if (statusFilter !== 'all') params.status = statusFilter;
            if (search.trim()) params.search = search.trim();
            const res = await adminApi.getConnectConversations(params);
            if (res.success) {
                setConversations(res.conversations || []);
            }
        } catch (err) {
            toaster.create({
                title: 'Oversight Restricted',
                description: err?.response?.data?.message || 'Unable to load Connect conversations.',
                type: 'error',
            });
        } finally {
            setLoading(false);
        }
    }, [typeFilter, statusFilter, search]);

    const fetchAuditLogs = useCallback(async () => {
        setLoading(true);
        try {
            const res = await adminApi.getConnectAuditLogs();
            if (res.success) {
                setAuditLogs(res.logs || []);
            }
        } catch (err) {
            toaster.create({
                title: 'Audit Log Access Restricted',
                description: err?.response?.data?.message || 'Unable to load communication audit logs.',
                type: 'error',
            });
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (activeTab === 'conversations') {
            fetchConversations();
        } else {
            fetchAuditLogs();
        }
    }, [activeTab, fetchConversations, fetchAuditLogs]);

    return (
        <Box>
            <PageHeader
                title="Connect Communication Oversight"
                subtitle="Audit-logged investigation of user-to-user and escrow deal communications."
                actions={
                    <HStack gap={2}>
                        <Button
                            size="sm"
                            variant={activeTab === 'conversations' ? 'solid' : 'outline'}
                            bg={activeTab === 'conversations' ? '#0A1128' : 'white'}
                            color={activeTab === 'conversations' ? 'white' : '#334155'}
                            borderRadius="lg"
                            onClick={() => setActiveTab('conversations')}
                        >
                            <ChatIcon size={15} style={{ marginRight: '6px' }} />
                            Conversations
                        </Button>
                        <Button
                            size="sm"
                            variant={activeTab === 'audit' ? 'solid' : 'outline'}
                            bg={activeTab === 'audit' ? '#1769FF' : 'white'}
                            color={activeTab === 'audit' ? 'white' : '#334155'}
                            borderRadius="lg"
                            onClick={() => setActiveTab('audit')}
                        >
                            <SecurityIcon size={15} style={{ marginRight: '6px' }} />
                            Audit Trail
                        </Button>
                    </HStack>
                }
            />

            {activeTab === 'conversations' ? (
                <>
                    <DashboardCard mb={5}>
                        <Flex gap={3} wrap="wrap" align="center" justify="space-between">
                            <Box position="relative" flex={1} minW="240px">
                                <Box position="absolute" left="12px" top="50%" transform="translateY(-50%)" color="#94A3B8">
                                    <SearchIcon size={14} />
                                </Box>
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Search by participant name, email, Deal ID, or message..."
                                    style={{
                                        width: '100%',
                                        padding: '8px 12px 8px 34px',
                                        borderRadius: '10px',
                                        border: '1px solid #CBD5E1',
                                        fontSize: '13px',
                                    }}
                                />
                            </Box>

                            <HStack gap={2} wrap="wrap">
                                {['all', 'general', 'deal'].map((t) => (
                                    <Button
                                        key={t}
                                        size="xs"
                                        variant={typeFilter === t ? 'solid' : 'outline'}
                                        bg={typeFilter === t ? '#002147' : 'white'}
                                        color={typeFilter === t ? 'white' : '#475569'}
                                        onClick={() => setTypeFilter(t)}
                                    >
                                        {t === 'all' ? 'All Types' : t === 'general' ? 'Direct' : 'Deal Chats'}
                                    </Button>
                                ))}
                                {['all', 'active', 'locked'].map((s) => (
                                    <Button
                                        key={s}
                                        size="xs"
                                        variant={statusFilter === s ? 'solid' : 'outline'}
                                        bg={statusFilter === s ? '#1769FF' : 'white'}
                                        color={statusFilter === s ? 'white' : '#475569'}
                                        onClick={() => setStatusFilter(s)}
                                    >
                                        {s === 'all' ? 'Any Status' : s.toUpperCase()}
                                    </Button>
                                ))}
                            </HStack>
                        </Flex>
                    </DashboardCard>

                    <DashboardCard title={`Monitored Conversations (${conversations.length})`}>
                        {loading ? (
                            <Flex justify="center" py={12}><Spinner size="lg" color="#1769FF" /></Flex>
                        ) : conversations.length === 0 ? (
                            <EmptyState
                                icon={ChatIcon}
                                title="No conversations match"
                                description="Adjust your filters or wait for user communication activity."
                            />
                        ) : (
                            <Box overflowX="auto">
                                <Box as="table" w="100%" textAlign="left" style={{ borderCollapse: 'collapse' }}>
                                    <Box as="thead" bg="gray.50" borderBottomWidth="1px" borderColor="gray.200">
                                        <Box as="tr">
                                            <Box as="th" p={3} fontSize="2xs" fontWeight="700" color="gray.500" textTransform="uppercase">Type / Context</Box>
                                            <Box as="th" p={3} fontSize="2xs" fontWeight="700" color="gray.500" textTransform="uppercase">Participants</Box>
                                            <Box as="th" p={3} fontSize="2xs" fontWeight="700" color="gray.500" textTransform="uppercase">Latest Message</Box>
                                            <Box as="th" p={3} fontSize="2xs" fontWeight="700" color="gray.500" textTransform="uppercase">Status</Box>
                                            <Box as="th" p={3} fontSize="2xs" fontWeight="700" color="gray.500" textTransform="uppercase" textAlign="right">Inspect</Box>
                                        </Box>
                                    </Box>
                                    <Box as="tbody">
                                        {conversations.map((c) => (
                                            <Box as="tr" key={c.id} borderBottomWidth="1px" borderColor="gray.100" _hover={{ bg: 'gray.50' }}>
                                                <Box as="td" p={3}>
                                                    {c.type === 'deal' && c.deal ? (
                                                        <VStack align="flex-start" gap={0.5}>
                                                            <Badge colorPalette="blue" variant="subtle" fontSize="2xs">
                                                                <BriefcaseIcon size={10} style={{ marginRight: '4px' }} />
                                                                Deal #{c.deal.deal_id}
                                                            </Badge>
                                                            <Text fontSize="2xs" color="gray.600" truncate maxW="180px">
                                                                {c.deal.title}
                                                            </Text>
                                                        </VStack>
                                                    ) : (
                                                        <Badge colorPalette="gray" variant="subtle" fontSize="2xs">
                                                            Direct Chat #{c.id}
                                                        </Badge>
                                                    )}
                                                </Box>
                                                <Box as="td" p={3}>
                                                    <VStack align="flex-start" gap={0.5}>
                                                        {c.participants?.map((p) => (
                                                            <Text key={p.id} fontSize="xs" color="#0A1128">
                                                                <strong>{p.name}</strong> <span style={{ color: '#64748B' }}>({p.email})</span>
                                                            </Text>
                                                        ))}
                                                    </VStack>
                                                </Box>
                                                <Box as="td" p={3} maxW="280px">
                                                    <Text fontSize="xs" color="#334155" truncate>
                                                        {c.last_message?.body || (c.last_message?.attachments?.length ? '[Attachment]' : 'No messages')}
                                                    </Text>
                                                    <Text fontSize="3xs" color="#94A3B8">
                                                        {c.last_message_at ? new Date(c.last_message_at).toLocaleString() : '—'}
                                                    </Text>
                                                </Box>
                                                <Box as="td" p={3}>
                                                    <Badge colorPalette={c.status === 'locked' ? 'red' : 'green'} fontSize="2xs">
                                                        {c.status === 'locked' && <LockIcon size={10} style={{ marginRight: '4px' }} />}
                                                        {c.status.toUpperCase()}
                                                    </Badge>
                                                </Box>
                                                <Box as="td" p={3} textAlign="right">
                                                    <Button
                                                        size="xs"
                                                        bg="#002147"
                                                        color="white"
                                                        borderRadius="md"
                                                        onClick={() => setInspectConvId(c.id)}
                                                    >
                                                        Inspect Thread
                                                    </Button>
                                                </Box>
                                            </Box>
                                        ))}
                                    </Box>
                                </Box>
                            </Box>
                        )}
                    </DashboardCard>
                </>
            ) : (
                <DashboardCard title={`Communication Audit Log (${auditLogs.length})`} subtitle="Immutable record of every administrative communication view and intervention.">
                    {loading ? (
                        <Flex justify="center" py={12}><Spinner size="lg" color="#1769FF" /></Flex>
                    ) : auditLogs.length === 0 ? (
                        <EmptyState icon={SecurityIcon} title="No audit events yet" description="Administrative inspections and interventions will appear here." />
                    ) : (
                        <Box overflowX="auto">
                            <Box as="table" w="100%" textAlign="left" style={{ borderCollapse: 'collapse' }}>
                                <Box as="thead" bg="gray.50" borderBottomWidth="1px" borderColor="gray.200">
                                    <Box as="tr">
                                        <Box as="th" p={3} fontSize="2xs" fontWeight="700" color="gray.500" textTransform="uppercase">Timestamp</Box>
                                        <Box as="th" p={3} fontSize="2xs" fontWeight="700" color="gray.500" textTransform="uppercase">Administrator</Box>
                                        <Box as="th" p={3} fontSize="2xs" fontWeight="700" color="gray.500" textTransform="uppercase">Action</Box>
                                        <Box as="th" p={3} fontSize="2xs" fontWeight="700" color="gray.500" textTransform="uppercase">Target / Reason</Box>
                                        <Box as="th" p={3} fontSize="2xs" fontWeight="700" color="gray.500" textTransform="uppercase">IP</Box>
                                    </Box>
                                </Box>
                                <Box as="tbody">
                                    {auditLogs.map((log) => (
                                        <Box as="tr" key={log.id} borderBottomWidth="1px" borderColor="gray.100">
                                            <Box as="td" p={3} fontSize="2xs" color="gray.600">
                                                {new Date(log.created_at).toLocaleString()}
                                            </Box>
                                            <Box as="td" p={3}>
                                                <Text fontSize="xs" fontWeight="700" color="#0A1128">{log.admin?.name}</Text>
                                                <Text fontSize="2xs" color="gray.500">{log.admin?.email} ({log.admin?.role})</Text>
                                            </Box>
                                            <Box as="td" p={3}>
                                                <Badge
                                                    colorPalette={log.action.includes('denied') ? 'red' : log.action.includes('locked') || log.action.includes('notice') ? 'orange' : 'blue'}
                                                    variant="subtle"
                                                    fontSize="2xs"
                                                >
                                                    {log.action}
                                                </Badge>
                                            </Box>
                                            <Box as="td" p={3}>
                                                {log.conversation_id && (
                                                    <Text fontSize="2xs" fontWeight="600" color="#0A1128">
                                                        Conversation #{log.conversation_id}
                                                    </Text>
                                                )}
                                                {log.target_user && (
                                                    <Text fontSize="2xs" color="gray.600">
                                                        User: {log.target_user.email}
                                                    </Text>
                                                )}
                                                {log.reason && (
                                                    <Text fontSize="2xs" color="gray.700" mt={0.5}>
                                                        Reason: {log.reason}
                                                    </Text>
                                                )}
                                            </Box>
                                            <Box as="td" p={3} fontSize="2xs" fontFamily="mono" color="gray.500">
                                                {log.ip_address}
                                            </Box>
                                        </Box>
                                    ))}
                                </Box>
                            </Box>
                        </Box>
                    )}
                </DashboardCard>
            )}

            <AdminConnectModal
                isOpen={Boolean(inspectConvId)}
                initialConversationId={inspectConvId}
                onClose={() => setInspectConvId(null)}
                onUpdated={() => {
                    if (activeTab === 'conversations') fetchConversations();
                    else fetchAuditLogs();
                }}
            />
        </Box>
    );
};

export default ConnectOversightModule;
