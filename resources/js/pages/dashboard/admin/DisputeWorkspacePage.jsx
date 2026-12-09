import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
    Box,
    Flex,
    Grid,
    HStack,
    VStack,
    Text,
    Button,
    Badge,
    Input,
    Textarea,
    Spinner,
} from '@chakra-ui/react';
import adminApi from '../../../services/adminApi';
import { toaster } from '../../../components/feedback/toaster';
import {
    StatusPill,
    UserAvatarBadge,
    formatMoney,
    formatDateTime,
    formatRelativeTime,
} from '../../../components/admin/AdminUiPrimitives';
import {
    ArrowLeftIcon,
    AlertTriangleIcon,
    CheckCircleIcon,
    ClockIcon,
    ChatIcon,
    LockIcon,
    ActivityIcon,
    PaperclipIcon,
    SendIcon,
    DownloadIcon,
    EyeIcon,
    ShieldIcon,
    UserCheckIcon,
    ExternalLinkIcon,
    CloseIcon,
    RefreshIcon,
    FileIcon,
} from '../../../components/common/Icons';

const DISPUTE_STATUSES = [
    { value: 'open', label: 'Open' },
    { value: 'under_review', label: 'Under Review' },
    { value: 'awaiting_buyer', label: 'Awaiting Buyer' },
    { value: 'awaiting_seller', label: 'Awaiting Seller' },
    { value: 'escalated', label: 'Escalated' },
    { value: 'resolved', label: 'Resolved' },
    { value: 'closed', label: 'Closed' },
];

const PRIORITY_OPTIONS = [
    { value: 'low', label: 'Low Priority' },
    { value: 'normal', label: 'Normal Priority' },
    { value: 'high', label: 'High Priority' },
    { value: 'urgent', label: 'Urgent' },
];

const getSenderMeta = (role) => {
    const r = String(role || '').toLowerCase();
    if (r === 'admin' || r === 'staff') {
        return {
            label: 'MigratePay Admin',
            bubbleBg: 'linear-gradient(135deg, #1E3A8A 0%, #155EEF 100%)',
            textColor: '#FFFFFF',
            badgeBg: '#EFF6FF',
            badgeColor: '#155EEF',
            isAdmin: true,
        };
    }
    if (r === 'seller') {
        return {
            label: 'Seller',
            bubbleBg: '#F8FAFC',
            textColor: '#101828',
            badgeBg: '#FFF7ED',
            badgeColor: '#C2410C',
            isAdmin: false,
        };
    }
    if (r === 'system') {
        return {
            label: 'System Notice',
            bubbleBg: '#F8FAFC',
            textColor: '#475467',
            badgeBg: '#F1F5F9',
            badgeColor: '#475467',
            isAdmin: false,
        };
    }
    return {
        label: 'Buyer',
        bubbleBg: '#EFF6FF',
        textColor: '#101828',
        badgeBg: '#ECFDF3',
        badgeColor: '#027A48',
        isAdmin: false,
    };
};

export const DisputeWorkspacePage = ({
    targetId,
    lookupBy = 'report',
    onBack,
    onOpenUser,
    onOpenProject,
    onUpdated,
}) => {
    const [loading, setLoading] = useState(true);
    const [workspace, setWorkspace] = useState(null);
    const [activeTab, setActiveTab] = useState('public'); // public | internal | audit | evidence
    const [replyText, setReplyText] = useState('');
    const [attachments, setAttachments] = useState([]);
    const [sending, setSending] = useState(false);
    const [updatingMeta, setUpdatingMeta] = useState(false);
    const [evidenceModalOpen, setEvidenceModalOpen] = useState(false);
    const [evidenceTarget, setEvidenceTarget] = useState('both');
    const [evidencePrompt, setEvidencePrompt] = useState('');
    const [resolveModalOpen, setResolveModalOpen] = useState(false);
    const [resolveDecision, setResolveDecision] = useState('release_to_seller');
    const [resolveNote, setResolveNote] = useState('');
    const [resolving, setResolving] = useState(false);
    const [previewFile, setPreviewFile] = useState(null);
    const fileInputRef = useRef(null);
    const threadEndRef = useRef(null);

    const fetchWorkspace = useCallback(async (silent = false) => {
        if (!targetId) return;
        if (!silent) setLoading(true);
        try {
            const res = await adminApi.getDisputeWorkspace(targetId, lookupBy);
            if (res?.success) {
                setWorkspace(res);
            }
        } catch (err) {
            if (!silent) {
                toaster.create({
                    title: 'Failed to Load Dispute Workspace',
                    description: err?.response?.data?.message || 'Unable to load dispute details.',
                    type: 'error',
                });
            }
        } finally {
            if (!silent) setLoading(false);
        }
    }, [targetId, lookupBy]);

    useEffect(() => {
        fetchWorkspace(false);
    }, [fetchWorkspace]);

    useEffect(() => {
        if (!targetId) return undefined;
        const timer = setInterval(() => fetchWorkspace(true), 10000);
        return () => clearInterval(timer);
    }, [targetId, fetchWorkspace]);

    const dispute = workspace?.dispute;
    const deal = workspace?.deal;
    const buyer = workspace?.buyer;
    const seller = workspace?.seller;
    const staffList = workspace?.staff || [];
    const publicMessages = workspace?.messages || [];
    const internalNotes = workspace?.internal_notes || [];
    const evidenceList = workspace?.evidence || [];
    const activityLogs = workspace?.activity_logs || [];

    const handleStatusChange = async (newStatus) => {
        if (!dispute?.id || newStatus === dispute.status) return;
        setUpdatingMeta(true);
        try {
            const res = await adminApi.updateDisputeStatus(dispute.id, newStatus, `Status updated to ${newStatus}`);
            if (res?.success) {
                toaster.create({ title: 'Dispute Status Updated', type: 'success' });
                await fetchWorkspace(true);
                onUpdated?.();
            }
        } catch (err) {
            toaster.create({
                title: 'Status Update Failed',
                description: err?.response?.data?.message || 'Unable to update dispute status.',
                type: 'error',
            });
        } finally {
            setUpdatingMeta(false);
        }
    };

    const handlePriorityChange = async (newPriority) => {
        if (!dispute?.id || newPriority === dispute.priority) return;
        setUpdatingMeta(true);
        try {
            const res = await adminApi.updateDisputePriority(dispute.id, newPriority);
            if (res?.success) {
                toaster.create({ title: 'Priority Updated', type: 'success' });
                await fetchWorkspace(true);
                onUpdated?.();
            }
        } catch (err) {
            toaster.create({
                title: 'Priority Update Failed',
                description: err?.response?.data?.message || 'Unable to update priority.',
                type: 'error',
            });
        } finally {
            setUpdatingMeta(false);
        }
    };

    const handleAssignStaff = async (staffId) => {
        if (!dispute?.id) return;
        setUpdatingMeta(true);
        try {
            const res = await adminApi.assignDisputeStaff(dispute.id, staffId ? Number(staffId) : null);
            if (res?.success) {
                toaster.create({ title: 'Staff Assignment Saved', type: 'success' });
                await fetchWorkspace(true);
                onUpdated?.();
            }
        } catch (err) {
            toaster.create({
                title: 'Assignment Failed',
                description: err?.response?.data?.message || 'Unable to assign dispute.',
                type: 'error',
            });
        } finally {
            setUpdatingMeta(false);
        }
    };

    const handlePostMessage = async (asInternal) => {
        if (!dispute?.id) return;
        if (!replyText.trim() && attachments.length === 0) return;

        setSending(true);
        try {
            const fd = new FormData();
            fd.append('message', replyText.trim() || 'Shared evidence files');
            fd.append('is_internal_note', asInternal ? '1' : '0');
            attachments.forEach((f) => fd.append('attachments[]', f));

            const res = await adminApi.postDisputeMessage(dispute.id, fd);
            if (res?.success) {
                setReplyText('');
                setAttachments([]);
                toaster.create({
                    title: asInternal ? 'Private Internal Note Added' : 'Reply Sent to Parties',
                    type: 'success',
                });
                await fetchWorkspace(true);
                onUpdated?.();
                setTimeout(() => threadEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 120);
            }
        } catch (err) {
            toaster.create({
                title: 'Message Failed',
                description: err?.response?.data?.message || 'Could not post message.',
                type: 'error',
            });
        } finally {
            setSending(false);
        }
    };

    const handleRequestEvidence = async () => {
        if (!dispute?.id || !evidencePrompt.trim()) {
            toaster.create({ title: 'Enter evidence instructions', type: 'warning' });
            return;
        }
        setUpdatingMeta(true);
        try {
            const res = await adminApi.requestDisputeEvidence(dispute.id, evidenceTarget, evidencePrompt.trim());
            if (res?.success) {
                setEvidenceModalOpen(false);
                setEvidencePrompt('');
                toaster.create({ title: 'Evidence Request Sent', type: 'success' });
                await fetchWorkspace(true);
                onUpdated?.();
            }
        } catch (err) {
            toaster.create({
                title: 'Request Failed',
                description: err?.response?.data?.message || 'Unable to send evidence request.',
                type: 'error',
            });
        } finally {
            setUpdatingMeta(false);
        }
    };

    const handleResolveEscrow = async () => {
        if (!dispute?.id) return;
        setResolving(true);
        try {
            const res = await adminApi.resolveDisputeFinancial(dispute.id, resolveDecision, resolveNote.trim());
            if (res?.success) {
                setResolveModalOpen(false);
                setResolveNote('');
                toaster.create({
                    title: 'Dispute Resolved',
                    description: res.message || 'Final resolution recorded.',
                    type: 'success',
                });
                await fetchWorkspace(true);
                onUpdated?.();
            }
        } catch (err) {
            toaster.create({
                title: 'Resolution Failed',
                description: err?.response?.data?.message || 'Unable to complete financial resolution.',
                type: 'error',
            });
        } finally {
            setResolving(false);
        }
    };

    if (loading) {
        return (
            <Flex justify="center" align="center" minH="420px" direction="column" gap={3}>
                <Spinner size="lg" color="#155EEF" />
                <Text fontSize="sm" color="#667085" fontWeight="600">Loading dispute workspace...</Text>
            </Flex>
        );
    }

    if (!dispute && deal) {
        return (
            <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={6} boxShadow="sm">
                <Button size="sm" variant="outline" leftIcon={<ArrowLeftIcon size={14} />} onClick={onBack} mb={4}>
                    Back to Disputes &amp; Deals
                </Button>
                <Flex direction={{ base: 'column', md: 'row' }} justify="space-between" align={{ md: 'center' }} gap={4}>
                    <Box>
                        <HStack gap={2} mb={1}>
                            <Text fontSize="lg" fontWeight="900" color="#101828">#{deal.deal_id || deal.deal_code}</Text>
                            <StatusPill status={deal.status} />
                        </HStack>
                        <Text fontSize="sm" color="#475467" fontWeight="600">
                            {deal.title} — Amount: {formatMoney(deal.amount)}
                        </Text>
                        <Text fontSize="xs" color="#667085" mt={1}>
                            This deal does not currently have a filed dispute report.
                        </Text>
                    </Box>
                    {onOpenProject && (
                        <Button
                            size="sm"
                            bg="#155EEF"
                            color="white"
                            _hover={{ bg: '#1D4ED8' }}
                            onClick={() => onOpenProject(deal.id)}
                        >
                            Inspect Project Submission
                        </Button>
                    )}
                </Flex>
            </Box>
        );
    }

    if (!dispute || !deal) {
        return (
            <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={8} textAlign="center">
                <Text fontSize="md" fontWeight="800" color="#101828">Dispute case not found</Text>
                <Button mt={4} size="sm" variant="outline" onClick={onBack}>Back to Disputes &amp; Deals</Button>
            </Box>
        );
    }

    const canFinanciallyResolve = ['ongoing', 'disputed', 'buyer_review'].includes(String(deal.status || '').toLowerCase());
    const displayedMessages = activeTab === 'internal' ? internalNotes : publicMessages;

    return (
        <VStack align="stretch" gap={5}>
            {/* Case Header Card */}
            <Box
                bg="white"
                borderRadius="2xl"
                borderWidth="1px"
                borderColor="#E5EAF2"
                p={{ base: 4, md: 5 }}
                boxShadow="0 2px 10px rgba(15, 23, 42, 0.04)"
            >
                <Flex direction={{ base: 'column', lg: 'row' }} justify="space-between" align={{ lg: 'center' }} gap={4}>
                    <VStack align="flex-start" gap={1.5}>
                        <HStack gap={2} flexWrap="wrap">
                            <Button
                                size="xs"
                                variant="outline"
                                borderColor="#D0D5DD"
                                color="#344054"
                                borderRadius="lg"
                                leftIcon={<ArrowLeftIcon size={13} />}
                                onClick={onBack}
                            >
                                Disputes &amp; Deals
                            </Button>
                            <Badge bg="#EFF6FF" color="#155EEF" borderRadius="full" px={2.5} py={0.5} fontSize="xs" fontWeight="800">
                                {dispute.dispute_code}
                            </Badge>
                            <Badge bg="#F2F4F7" color="#344054" borderRadius="full" px={2.5} py={0.5} fontSize="xs" fontWeight="800">
                                #{deal.deal_id || deal.deal_code}
                            </Badge>
                            <StatusPill status={dispute.status} />
                            <StatusPill status={dispute.priority} label={`${String(dispute.priority || 'normal').toUpperCase()}`} />
                        </HStack>
                        <Text fontSize={{ base: 'lg', md: 'xl' }} fontWeight="900" color="#101828" lineHeight="1.25">
                            {deal.title} — {dispute.reason}
                        </Text>
                        <HStack gap={4} fontSize="xs" color="#667085" fontWeight="600" flexWrap="wrap">
                            <Text>Opened {formatDateTime(dispute.created_at)}</Text>
                            <Text>Category: {dispute.category || 'General'}</Text>
                            <Text>Filed by: {dispute.reporter?.name || 'Participant'} ({dispute.reporter?.role || 'user'})</Text>
                        </HStack>
                    </VStack>

                    <Flex gap={2} flexWrap="wrap" align="center">
                        <Box>
                            <select
                                value={dispute.status || 'open'}
                                disabled={updatingMeta}
                                onChange={(e) => handleStatusChange(e.target.value)}
                                aria-label="Change dispute status"
                                style={{
                                    height: '36px',
                                    borderRadius: '10px',
                                    border: '1px solid #D0D5DD',
                                    padding: '0 10px',
                                    fontSize: '12px',
                                    fontWeight: 700,
                                    color: '#101828',
                                    background: '#FFFFFF',
                                }}
                            >
                                {DISPUTE_STATUSES.map((s) => (
                                    <option key={s.value} value={s.value}>{s.label}</option>
                                ))}
                            </select>
                        </Box>

                        <Button
                            size="sm"
                            h="36px"
                            variant="outline"
                            borderColor="#D0D5DD"
                            borderRadius="10px"
                            fontSize="xs"
                            fontWeight="700"
                            leftIcon={<PaperclipIcon size={14} />}
                            onClick={() => setEvidenceModalOpen(true)}
                        >
                            Request Evidence
                        </Button>

                        <Button
                            size="sm"
                            h="36px"
                            bg="#155EEF"
                            color="white"
                            borderRadius="10px"
                            fontSize="xs"
                            fontWeight="700"
                            _hover={{ bg: '#1D4ED8' }}
                            leftIcon={<ShieldIcon size={14} />}
                            onClick={() => setResolveModalOpen(true)}
                        >
                            {canFinanciallyResolve ? 'Resolve & Settle' : 'Close / Update Decision'}
                        </Button>
                    </Flex>
                </Flex>
            </Box>

            {/* Main Workspace Split */}
            <Grid templateColumns={{ base: '1fr', xl: 'minmax(0, 1fr) 360px' }} gap={5} alignItems="start">
                {/* Left / Center Conversation & Evidence Panel */}
                <Box
                    bg="white"
                    borderRadius="2xl"
                    borderWidth="1px"
                    borderColor="#E5EAF2"
                    boxShadow="0 2px 10px rgba(15, 23, 42, 0.04)"
                    overflow="hidden"
                >
                    {/* Workspace Tabs */}
                    <Flex
                        px={5}
                        py={3}
                        borderBottomWidth="1px"
                        borderColor="#E5EAF2"
                        bg="#F8FAFC"
                        justify="space-between"
                        align="center"
                        gap={2}
                        flexWrap="wrap"
                    >
                        <HStack gap={1.5} flexWrap="wrap">
                            {[
                                { id: 'public', label: `Public Conversation (${publicMessages.length})`, icon: <ChatIcon size={14} /> },
                                { id: 'internal', label: `Admin Internal Notes (${internalNotes.length})`, icon: <LockIcon size={14} /> },
                                { id: 'evidence', label: `Evidence Vault (${evidenceList.length})`, icon: <PaperclipIcon size={14} /> },
                                { id: 'audit', label: `Audit Trail (${activityLogs.length})`, icon: <ActivityIcon size={14} /> },
                            ].map((tab) => {
                                const active = activeTab === tab.id;
                                return (
                                    <Button
                                        key={tab.id}
                                        size="xs"
                                        h="32px"
                                        px={3}
                                        borderRadius="lg"
                                        bg={active ? '#155EEF' : 'white'}
                                        color={active ? 'white' : '#475467'}
                                        borderWidth="1px"
                                        borderColor={active ? '#155EEF' : '#E2E8F0'}
                                        fontWeight="700"
                                        leftIcon={tab.icon}
                                        _hover={{ bg: active ? '#1D4ED8' : '#F1F5F9' }}
                                        onClick={() => setActiveTab(tab.id)}
                                    >
                                        {tab.label}
                                    </Button>
                                );
                            })}
                        </HStack>

                        <Button
                            size="xs"
                            variant="ghost"
                            color="#64748B"
                            leftIcon={<RefreshIcon size={13} />}
                            onClick={() => fetchWorkspace(false)}
                        >
                            Refresh
                        </Button>
                    </Flex>

                    {/* Tab Body */}
                    {(activeTab === 'public' || activeTab === 'internal') && (
                        <Box>
                            {activeTab === 'internal' && (
                                <Flex
                                    px={5}
                                    py={2.5}
                                    bg="#FFFAEB"
                                    borderBottomWidth="1px"
                                    borderColor="#FEDF89"
                                    align="center"
                                    gap={2}
                                >
                                    <LockIcon size={14} color="#B54708" />
                                    <Text fontSize="xs" fontWeight="700" color="#B54708">
                                        Staff-Only Internal Notes — strictly hidden from both Buyer and Seller accounts.
                                    </Text>
                                </Flex>
                            )}

                            <Box maxH="480px" overflowY="auto" p={5} bg="#FFFFFF">
                                {displayedMessages.length === 0 ? (
                                    <Flex py={12} direction="column" align="center" gap={2} color="#667085">
                                        {activeTab === 'internal' ? <LockIcon size={28} /> : <ChatIcon size={28} />}
                                        <Text fontSize="sm" fontWeight="700" color="#101828">
                                            {activeTab === 'internal' ? 'No internal admin notes yet' : 'No conversation messages yet'}
                                        </Text>
                                        <Text fontSize="xs">
                                            {activeTab === 'internal'
                                                ? 'Document private verification findings or escalation notes below.'
                                                : 'Send a public message to update Buyer and Seller.'}
                                        </Text>
                                    </Flex>
                                ) : (
                                    <VStack align="stretch" gap={4}>
                                        {displayedMessages.map((msg) => {
                                            const meta = getSenderMeta(msg.sender_role);
                                            const msgAtts = Array.isArray(msg.attachments) ? msg.attachments : [];
                                            return (
                                                <Flex
                                                    key={msg.id}
                                                    direction="column"
                                                    align={meta.isAdmin ? 'flex-end' : 'flex-start'}
                                                >
                                                    <HStack gap={2} mb={1}>
                                                        <Text fontSize="xs" fontWeight="800" color="#344054">
                                                            {msg.sender_name || msg.sender?.name || meta.label}
                                                        </Text>
                                                        <Badge
                                                            bg={meta.badgeBg}
                                                            color={meta.badgeColor}
                                                            borderRadius="full"
                                                            px={2}
                                                            py={0.5}
                                                            fontSize="10px"
                                                            fontWeight="800"
                                                        >
                                                            {meta.label}
                                                        </Badge>
                                                        <Text fontSize="11px" color="#98A2B3">
                                                            {formatDateTime(msg.created_at)}
                                                        </Text>
                                                    </HStack>

                                                    <Box
                                                        maxW={{ base: '92%', md: '78%' }}
                                                        bg={activeTab === 'internal' ? '#FFFBEB' : meta.bubbleBg}
                                                        color={activeTab === 'internal' ? '#78350F' : meta.textColor}
                                                        borderWidth={activeTab === 'internal' || !meta.isAdmin ? '1px' : '0px'}
                                                        borderColor={activeTab === 'internal' ? '#FDE68A' : '#E2E8F0'}
                                                        px={4}
                                                        py={3}
                                                        borderRadius="xl"
                                                        boxShadow="0 1px 3px rgba(15,23,42,0.05)"
                                                    >
                                                        <Text fontSize="sm" whiteSpace="pre-wrap" lineHeight="1.55">
                                                            {msg.message}
                                                        </Text>

                                                        {msgAtts.length > 0 && (
                                                            <VStack align="stretch" gap={1.5} mt={3}>
                                                                {msgAtts.map((att, idx) => {
                                                                    const attUrl = att.url || `/api/private/stream/dispute_attachment/${msg.id}?index=${idx}`;
                                                                    const attDlUrl = att.download_url || `${attUrl}${attUrl.includes('?') ? '&' : '?'}download=1`;
                                                                    const attName = att.original_name || att.name || `Attachment ${idx + 1}`;
                                                                    const attSize = att.size_bytes ?? att.size;
                                                                    const isImage = String(att.mime_type || att.mime || '').startsWith('image/');
                                                                    return (
                                                                        <Flex
                                                                            key={idx}
                                                                            align="center"
                                                                            justify="space-between"
                                                                            gap={2}
                                                                            bg={meta.isAdmin && activeTab !== 'internal' ? 'whiteAlpha.200' : 'white'}
                                                                            borderWidth="1px"
                                                                            borderColor={meta.isAdmin && activeTab !== 'internal' ? 'whiteAlpha.300' : '#E2E8F0'}
                                                                            borderRadius="lg"
                                                                            px={2.5}
                                                                            py={1.5}
                                                                        >
                                                                            <HStack gap={2} minW={0}>
                                                                                <PaperclipIcon size={13} />
                                                                                <Text fontSize="xs" fontWeight="700" isTruncated>
                                                                                    {attName}
                                                                                </Text>
                                                                                {attSize ? (
                                                                                    <Text fontSize="10px" opacity={0.8}>
                                                                                        ({Math.max(1, Math.round(attSize / 1024))} KB)
                                                                                    </Text>
                                                                                ) : null}
                                                                            </HStack>
                                                                            <HStack gap={1} flexShrink={0}>
                                                                                {isImage && (
                                                                                    <Button
                                                                                        size="xs"
                                                                                        variant="ghost"
                                                                                        color="currentColor"
                                                                                        h="24px"
                                                                                        px={2}
                                                                                        onClick={() => setPreviewFile({ url: attUrl, name: attName })}
                                                                                    >
                                                                                        <EyeIcon size={13} />
                                                                                    </Button>
                                                                                )}
                                                                                <Button
                                                                                    as="a"
                                                                                    href={attDlUrl}
                                                                                    size="xs"
                                                                                    variant="ghost"
                                                                                    color="currentColor"
                                                                                    h="24px"
                                                                                    px={2}
                                                                                >
                                                                                    <DownloadIcon size={13} />
                                                                                </Button>
                                                                            </HStack>
                                                                        </Flex>
                                                                    );
                                                                })}
                                                            </VStack>
                                                        )}
                                                    </Box>
                                                </Flex>
                                            );
                                        })}
                                        <div ref={threadEndRef} />
                                    </VStack>
                                )}
                            </Box>

                            {/* Composer */}
                            <Box p={4} borderTopWidth="1px" borderColor="#E5EAF2" bg="#F8FAFC">
                                {attachments.length > 0 && (
                                    <Flex gap={2} mb={2.5} flexWrap="wrap">
                                        {attachments.map((file, idx) => (
                                            <HStack
                                                key={idx}
                                                bg="white"
                                                borderWidth="1px"
                                                borderColor="#CBD5E1"
                                                borderRadius="lg"
                                                px={2.5}
                                                py={1}
                                                fontSize="xs"
                                            >
                                                <FileIcon size={12} color="#155EEF" />
                                                <Text fontWeight="700" color="#101828" maxW="160px" isTruncated>{file.name}</Text>
                                                <Box
                                                    as="button"
                                                    type="button"
                                                    color="#64748B"
                                                    _hover={{ color: '#F04438' }}
                                                    onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                                                >
                                                    <CloseIcon size={12} />
                                                </Box>
                                            </HStack>
                                        ))}
                                    </Flex>
                                )}
                                <Textarea
                                    rows={3}
                                    value={replyText}
                                    onChange={(e) => setReplyText(e.target.value)}
                                    placeholder={
                                        activeTab === 'internal'
                                            ? 'Write a private admin note (hidden from Buyer and Seller)...'
                                            : 'Write an official MigratePay Admin message to Buyer and Seller...'
                                    }
                                    bg="white"
                                    borderColor="#D0D5DD"
                                    borderRadius="xl"
                                    fontSize="sm"
                                    mb={3}
                                />
                                <Flex justify="space-between" align="center" flexWrap="wrap" gap={2}>
                                    <HStack gap={2}>
                                        <input
                                            ref={fileInputRef}
                                            type="file"
                                            multiple
                                            accept=".jpg,.jpeg,.png,.webp,.pdf,.txt,.doc,.docx"
                                            style={{ display: 'none' }}
                                            onChange={(e) => {
                                                const files = Array.from(e.target.files || []);
                                                if (files.length) setAttachments((prev) => [...prev, ...files].slice(0, 5));
                                                e.target.value = '';
                                            }}
                                        />
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            borderColor="#D0D5DD"
                                            bg="white"
                                            borderRadius="lg"
                                            fontSize="xs"
                                            fontWeight="700"
                                            leftIcon={<PaperclipIcon size={14} />}
                                            onClick={() => fileInputRef.current?.click()}
                                        >
                                            Attach Evidence ({attachments.length}/5)
                                        </Button>
                                    </HStack>

                                    <HStack gap={2}>
                                        {activeTab === 'internal' ? (
                                            <Button
                                                size="sm"
                                                bg="#B54708"
                                                color="white"
                                                borderRadius="lg"
                                                fontWeight="700"
                                                fontSize="xs"
                                                _hover={{ bg: '#93370D' }}
                                                isLoading={sending}
                                                leftIcon={<LockIcon size={13} />}
                                                onClick={() => handlePostMessage(true)}
                                            >
                                                Save Private Note
                                            </Button>
                                        ) : (
                                            <Button
                                                size="sm"
                                                bg="#155EEF"
                                                color="white"
                                                borderRadius="lg"
                                                fontWeight="700"
                                                fontSize="xs"
                                                _hover={{ bg: '#1D4ED8' }}
                                                isLoading={sending}
                                                leftIcon={<SendIcon size={13} />}
                                                onClick={() => handlePostMessage(false)}
                                            >
                                                Send Public Reply
                                            </Button>
                                        )}
                                    </HStack>
                                </Flex>
                            </Box>
                        </Box>
                    )}

                    {activeTab === 'evidence' && (
                        <Box p={5}>
                            {evidenceList.length === 0 ? (
                                <Flex py={12} direction="column" align="center" gap={2} color="#667085">
                                    <PaperclipIcon size={28} />
                                    <Text fontSize="sm" fontWeight="700" color="#101828">No evidence files uploaded yet</Text>
                                    <Text fontSize="xs">Use Request Evidence or attach documents in the conversation composer.</Text>
                                </Flex>
                            ) : (
                                <Grid templateColumns={{ base: '1fr', md: 'repeat(2, 1fr)' }} gap={3.5}>
                                    {evidenceList.map((item, idx) => {
                                        const isImage = String(item.mime_type || item.mime || '').startsWith('image/');
                                        const itemName = item.original_name || item.name || `Evidence ${idx + 1}`;
                                        const itemUrl = item.url || item.download_url;
                                        const itemDlUrl = item.download_url || `${itemUrl}&download=1`;
                                        return (
                                            <Flex
                                                key={`${item.url || idx}-${idx}`}
                                                p={3.5}
                                                borderWidth="1px"
                                                borderColor="#E5EAF2"
                                                borderRadius="xl"
                                                align="center"
                                                justify="space-between"
                                                gap={3}
                                                bg="#F8FAFC"
                                            >
                                                <HStack gap={3} minW={0}>
                                                    <Flex
                                                        w="40px"
                                                        h="40px"
                                                        borderRadius="lg"
                                                        bg="#EFF6FF"
                                                        color="#155EEF"
                                                        align="center"
                                                        justify="center"
                                                        flexShrink={0}
                                                    >
                                                        <FileIcon size={18} />
                                                    </Flex>
                                                    <Box minW={0}>
                                                        <Text fontSize="xs" fontWeight="800" color="#101828" isTruncated>
                                                            {itemName}
                                                        </Text>
                                                        <Text fontSize="11px" color="#667085">
                                                            {item.sender_name || item.sender?.name || item.sender_role} • {formatRelativeTime(item.uploaded_at || item.created_at)}
                                                        </Text>
                                                    </Box>
                                                </HStack>
                                                <HStack gap={1} flexShrink={0}>
                                                    {isImage && (
                                                        <Button
                                                            size="xs"
                                                            variant="outline"
                                                            bg="white"
                                                            onClick={() => setPreviewFile({ url: itemUrl, name: itemName })}
                                                        >
                                                            <EyeIcon size={13} />
                                                        </Button>
                                                    )}
                                                    <Button
                                                        as="a"
                                                        href={itemDlUrl}
                                                        size="xs"
                                                        bg="#155EEF"
                                                        color="white"
                                                        _hover={{ bg: '#1D4ED8' }}
                                                    >
                                                        <DownloadIcon size={13} />
                                                    </Button>
                                                </HStack>
                                            </Flex>
                                        );
                                    })}
                                </Grid>
                            )}
                        </Box>
                    )}

                    {activeTab === 'audit' && (
                        <Box p={5} maxH="520px" overflowY="auto">
                            {activityLogs.length === 0 ? (
                                <Text fontSize="sm" color="#667085" textAlign="center" py={8}>No audit history entries recorded.</Text>
                            ) : (
                                <VStack align="stretch" gap={3}>
                                    {activityLogs.map((log) => (
                                        <Flex
                                            key={log.id}
                                            p={3.5}
                                            borderRadius="xl"
                                            borderWidth="1px"
                                            borderColor="#E5EAF2"
                                            bg="#F8FAFC"
                                            justify="space-between"
                                            gap={3}
                                            align="flex-start"
                                        >
                                            <Box>
                                                <HStack gap={2} mb={0.5}>
                                                    <Badge bg="#EFF6FF" color="#155EEF" borderRadius="full" fontSize="10px" px={2}>
                                                        {String(log.action || '').replace(/_/g, ' ')}
                                                    </Badge>
                                                    <Text fontSize="xs" fontWeight="700" color="#101828">
                                                        {log.actor_name || log.actor?.name || 'System'}
                                                    </Text>
                                                </HStack>
                                                <Text fontSize="xs" color="#475467">{log.details || log.description}</Text>
                                            </Box>
                                            <Text fontSize="11px" color="#98A2B3" flexShrink={0}>
                                                {formatDateTime(log.created_at)}
                                            </Text>
                                        </Flex>
                                    ))}
                                </VStack>
                            )}
                        </Box>
                    )}
                </Box>

                {/* Right Case Details Sidebar */}
                <VStack align="stretch" gap={4}>
                    {/* Assignment & Priority Control */}
                    <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5} boxShadow="0 2px 10px rgba(15, 23, 42, 0.04)">
                        <Text fontSize="sm" fontWeight="900" color="#101828" mb={3.5}>
                            Case Assignment &amp; Triage
                        </Text>

                        <VStack align="stretch" gap={3}>
                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#475467" mb={1}>Assigned Staff</Text>
                                <select
                                    value={dispute.assigned_to || ''}
                                    disabled={updatingMeta}
                                    onChange={(e) => handleAssignStaff(e.target.value)}
                                    style={{
                                        width: '100%',
                                        height: '38px',
                                        borderRadius: '10px',
                                        border: '1px solid #D0D5DD',
                                        padding: '0 10px',
                                        fontSize: '13px',
                                        fontWeight: 600,
                                        color: '#101828',
                                        background: 'white',
                                    }}
                                >
                                    <option value="">Unassigned</option>
                                    {staffList.map((st) => (
                                        <option key={st.id} value={st.id}>{st.name} ({st.role})</option>
                                    ))}
                                </select>
                            </Box>

                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#475467" mb={1}>Priority Level</Text>
                                <select
                                    value={dispute.priority || 'normal'}
                                    disabled={updatingMeta}
                                    onChange={(e) => handlePriorityChange(e.target.value)}
                                    style={{
                                        width: '100%',
                                        height: '38px',
                                        borderRadius: '10px',
                                        border: '1px solid #D0D5DD',
                                        padding: '0 10px',
                                        fontSize: '13px',
                                        fontWeight: 600,
                                        color: '#101828',
                                        background: 'white',
                                    }}
                                >
                                    {PRIORITY_OPTIONS.map((p) => (
                                        <option key={p.value} value={p.value}>{p.label}</option>
                                    ))}
                                </select>
                            </Box>
                        </VStack>
                    </Box>

                    {/* Escrow Financial Breakdown */}
                    <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5} boxShadow="0 2px 10px rgba(15, 23, 42, 0.04)">
                        <Flex justify="space-between" align="center" mb={3}>
                            <Text fontSize="sm" fontWeight="900" color="#101828">Deal Financial Summary</Text>
                            <StatusPill status={deal.status} />
                        </Flex>
                        <VStack align="stretch" gap={2} fontSize="xs">
                            <Flex justify="space-between">
                                <Text color="#667085">Contract Amount</Text>
                                <Text fontWeight="800" color="#101828">{formatMoney(deal.amount)}</Text>
                            </Flex>
                            <Flex justify="space-between">
                                <Text color="#667085">Platform Fee</Text>
                                <Text fontWeight="700" color="#475467">{formatMoney(deal.charge_total)}</Text>
                            </Flex>
                            <Flex justify="space-between">
                                <Text color="#667085">Buyer Paid (Escrow)</Text>
                                <Text fontWeight="700" color="#155EEF">{formatMoney(deal.buyer_pays)}</Text>
                            </Flex>
                            <Flex justify="space-between" pt={1.5} borderTopWidth="1px" borderColor="#F1F5F9">
                                <Text color="#667085" fontWeight="700">Seller Net Payout</Text>
                                <Text fontWeight="900" color="#027A48">{formatMoney(deal.seller_gets)}</Text>
                            </Flex>
                        </VStack>
                        {onOpenProject && (
                            <Button
                                mt={3.5}
                                w="100%"
                                size="xs"
                                variant="outline"
                                borderColor="#D0D5DD"
                                borderRadius="lg"
                                rightIcon={<ExternalLinkIcon size={12} />}
                                onClick={() => onOpenProject(deal.id)}
                            >
                                Inspect Project &amp; Deliverables
                            </Button>
                        )}
                    </Box>

                    {/* Parties Involved */}
                    <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5} boxShadow="0 2px 10px rgba(15, 23, 42, 0.04)">
                        <Text fontSize="sm" fontWeight="900" color="#101828" mb={3.5}>
                            Deal Participants
                        </Text>

                        <VStack align="stretch" gap={3}>
                            {[
                                { role: 'Buyer', user: buyer, color: '#027A48', bg: '#ECFDF3' },
                                { role: 'Seller', user: seller, color: '#C2410C', bg: '#FFF7ED' },
                            ].map(({ role, user, color, bg }) => (
                                <Flex
                                    key={role}
                                    p={3}
                                    borderRadius="xl"
                                    borderWidth="1px"
                                    borderColor="#E5EAF2"
                                    bg="#F8FAFC"
                                    align="center"
                                    justify="space-between"
                                    gap={2}
                                >
                                    <HStack gap={2.5} minW={0}>
                                        <UserAvatarBadge name={user?.name} photo={user?.avatar} size="36px" />
                                        <Box minW={0}>
                                            <HStack gap={1.5}>
                                                <Text fontSize="xs" fontWeight="800" color="#101828" isTruncated>
                                                    {user?.name || `Unregistered ${role}`}
                                                </Text>
                                                <Badge bg={bg} color={color} borderRadius="full" fontSize="10px" px={1.5}>
                                                    {role}
                                                </Badge>
                                            </HStack>
                                            <Text fontSize="11px" color="#667085" isTruncated>
                                                @{user?.username || 'user'} • {user?.email || '—'}
                                            </Text>
                                        </Box>
                                    </HStack>
                                    {user?.id && onOpenUser && (
                                        <Button
                                            size="xs"
                                            variant="ghost"
                                            color="#155EEF"
                                            onClick={() => onOpenUser(user.id)}
                                            aria-label={`Open ${role} Profile`}
                                        >
                                            <ExternalLinkIcon size={13} />
                                        </Button>
                                    )}
                                </Flex>
                            ))}
                        </VStack>
                    </Box>

                    {/* Reported Description */}
                    <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5} boxShadow="0 2px 10px rgba(15, 23, 42, 0.04)">
                        <Text fontSize="sm" fontWeight="900" color="#101828" mb={2}>Original Dispute Claim</Text>
                        <Text fontSize="xs" color="#475467" lineHeight="1.6" whiteSpace="pre-wrap">
                            {dispute.description || 'No additional claim narrative provided.'}
                        </Text>
                        {dispute.resolution_note && (
                            <Box mt={3} p={3} borderRadius="xl" bg="#ECFDF3" borderWidth="1px" borderColor="#ABEFC6">
                                <Text fontSize="11px" fontWeight="800" color="#027A48">Resolution Summary</Text>
                                <Text fontSize="xs" color="#065F46" mt={0.5}>{dispute.resolution_note}</Text>
                            </Box>
                        )}
                    </Box>
                </VStack>
            </Grid>

            {/* Request Additional Evidence Modal */}
            {evidenceModalOpen && (
                <Box position="fixed" inset={0} bg="rgba(15, 23, 42, 0.52)" backdropFilter="blur(3px)" zIndex={1400} display="flex" alignItems="center" justifyContent="center" p={4}>
                    <Box bg="white" borderRadius="2xl" maxW="480px" w="100%" p={6} boxShadow="2xl">
                        <Flex justify="space-between" align="center" mb={4}>
                            <Text fontSize="md" fontWeight="900" color="#101828">Request Additional Evidence</Text>
                            <Button size="xs" variant="ghost" onClick={() => setEvidenceModalOpen(false)}><CloseIcon size={14} /></Button>
                        </Flex>
                        <VStack align="stretch" gap={3.5}>
                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#475467" mb={1}>Request From</Text>
                                <select
                                    value={evidenceTarget}
                                    onChange={(e) => setEvidenceTarget(e.target.value)}
                                    style={{
                                        width: '100%',
                                        height: '38px',
                                        borderRadius: '10px',
                                        border: '1px solid #D0D5DD',
                                        padding: '0 10px',
                                        fontSize: '13px',
                                        fontWeight: 600,
                                    }}
                                >
                                    <option value="both">Both Buyer &amp; Seller</option>
                                    <option value="buyer">Buyer Only (sets Awaiting Buyer)</option>
                                    <option value="seller">Seller Only (sets Awaiting Seller)</option>
                                </select>
                            </Box>
                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#475467" mb={1}>Instructions &amp; Required Proof</Text>
                                <Textarea
                                    rows={4}
                                    value={evidencePrompt}
                                    onChange={(e) => setEvidencePrompt(e.target.value)}
                                    placeholder="Specify the screenshots, transaction proof, or deliverables needed..."
                                    borderRadius="xl"
                                    fontSize="sm"
                                />
                            </Box>
                            <Flex justify="flex-end" gap={2} pt={2}>
                                <Button size="sm" variant="outline" onClick={() => setEvidenceModalOpen(false)}>Cancel</Button>
                                <Button
                                    size="sm"
                                    bg="#155EEF"
                                    color="white"
                                    _hover={{ bg: '#1D4ED8' }}
                                    isLoading={updatingMeta}
                                    onClick={handleRequestEvidence}
                                >
                                    Send Evidence Request
                                </Button>
                            </Flex>
                        </VStack>
                    </Box>
                </Box>
            )}

            {/* Financial Escrow Resolution Modal */}
            {resolveModalOpen && (
                <Box position="fixed" inset={0} bg="rgba(15, 23, 42, 0.55)" backdropFilter="blur(3px)" zIndex={1400} display="flex" alignItems="center" justifyContent="center" p={4}>
                    <Box bg="white" borderRadius="2xl" maxW="520px" w="100%" p={6} boxShadow="2xl">
                        <Flex justify="space-between" align="center" mb={4}>
                            <HStack gap={2}>
                                <ShieldIcon size={18} color="#155EEF" />
                                <Text fontSize="md" fontWeight="900" color="#101828">Arbitrate &amp; Resolve Dispute</Text>
                            </HStack>
                            <Button size="xs" variant="ghost" onClick={() => setResolveModalOpen(false)}><CloseIcon size={14} /></Button>
                        </Flex>
                        <VStack align="stretch" gap={4}>
                            <Box p={3.5} borderRadius="xl" bg="#F8FAFC" borderWidth="1px" borderColor="#E2E8F0">
                                <Text fontSize="xs" fontWeight="700" color="#475467">Escrow Amount Under Review</Text>
                                <Text fontSize="lg" fontWeight="900" color="#101828" mt={0.5}>
                                    {formatMoney(deal.amount)} <Text as="span" fontSize="xs" color="#667085">(Buyer paid {formatMoney(deal.buyer_pays)})</Text>
                                </Text>
                            </Box>

                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#475467" mb={1.5}>Resolution Decision</Text>
                                <VStack align="stretch" gap={2}>
                                    {[
                                        {
                                            id: 'release_to_seller',
                                            title: 'Release Escrow to Seller',
                                            desc: `Credits Seller net payout (${formatMoney(deal.seller_gets)}) and marks deal completed.`,
                                            disabled: !canFinanciallyResolve,
                                        },
                                        {
                                            id: 'refund_to_buyer',
                                            title: 'Refund Escrow to Buyer',
                                            desc: `Refunds locked funds (${formatMoney(deal.buyer_pays)}) back to Buyer wallet and cancels deal.`,
                                            disabled: !canFinanciallyResolve,
                                        },
                                        {
                                            id: 'dismiss_only',
                                            title: 'Mark Resolved / Close Without Ledger Transfer',
                                            desc: 'Closes the administrative dispute ticket without moving escrow funds.',
                                            disabled: false,
                                        },
                                    ].map((opt) => (
                                        <Box
                                            key={opt.id}
                                            p={3}
                                            borderRadius="xl"
                                            borderWidth="1px"
                                            borderColor={resolveDecision === opt.id ? '#155EEF' : '#E2E8F0'}
                                            bg={resolveDecision === opt.id ? '#EFF6FF' : 'white'}
                                            opacity={opt.disabled ? 0.5 : 1}
                                            cursor={opt.disabled ? 'not-allowed' : 'pointer'}
                                            onClick={() => !opt.disabled && setResolveDecision(opt.id)}
                                        >
                                            <Text fontSize="xs" fontWeight="800" color="#101828">{opt.title}</Text>
                                            <Text fontSize="11px" color="#667085" mt={0.5}>{opt.desc}</Text>
                                        </Box>
                                    ))}
                                </VStack>
                            </Box>

                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#475467" mb={1}>Official Resolution Summary</Text>
                                <Textarea
                                    rows={3}
                                    value={resolveNote}
                                    onChange={(e) => setResolveNote(e.target.value)}
                                    placeholder="Document the evidence review outcome and reasoning for both parties..."
                                    borderRadius="xl"
                                    fontSize="sm"
                                />
                            </Box>

                            <Flex justify="flex-end" gap={2}>
                                <Button size="sm" variant="outline" onClick={() => setResolveModalOpen(false)}>Cancel</Button>
                                <Button
                                    size="sm"
                                    bg={resolveDecision === 'refund_to_buyer' ? '#F04438' : '#155EEF'}
                                    color="white"
                                    _hover={{ opacity: 0.92 }}
                                    isLoading={resolving}
                                    onClick={handleResolveEscrow}
                                >
                                    Confirm Decision
                                </Button>
                            </Flex>
                        </VStack>
                    </Box>
                </Box>
            )}

            {/* Image Preview Lightbox */}
            {previewFile && (
                <Box
                    position="fixed"
                    inset={0}
                    bg="rgba(15, 23, 42, 0.8)"
                    zIndex={1500}
                    display="flex"
                    alignItems="center"
                    justifyContent="center"
                    p={4}
                    onClick={() => setPreviewFile(null)}
                >
                    <Box bg="white" borderRadius="2xl" p={4} maxW="760px" w="100%" onClick={(e) => e.stopPropagation()}>
                        <Flex justify="space-between" align="center" mb={3}>
                            <Text fontSize="sm" fontWeight="800" color="#101828">{previewFile.name}</Text>
                            <Button size="xs" variant="ghost" onClick={() => setPreviewFile(null)}><CloseIcon size={15} /></Button>
                        </Flex>
                        <Flex justify="center" bg="#F8FAFC" borderRadius="xl" p={2}>
                            <img src={previewFile.url} alt={previewFile.name} style={{ maxHeight: '72vh', borderRadius: '8px' }} />
                        </Flex>
                    </Box>
                </Box>
            )}
        </VStack>
    );
};
