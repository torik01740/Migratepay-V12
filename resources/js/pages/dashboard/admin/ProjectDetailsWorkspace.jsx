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
    Portal,
} from '@chakra-ui/react';
import adminApi from '../../../services/adminApi';
import { toaster } from '../../../components/feedback/toaster';
import {
    StatusPill,
    UserAvatarBadge,
    formatMoney,
    formatDateTime,
    formatShortDate,
} from '../../../components/admin/AdminUiPrimitives';
import { CheckCircleIcon, CloseIcon, DownloadIcon, FileIcon, ShieldIcon } from '../../../components/common/Icons';

const TABS = [
    { id: 'overview', label: 'Overview' },
    { id: 'messages', label: 'Messages' },
    { id: 'deliverables', label: 'Deliverables' },
    { id: 'revisions', label: 'Revisions' },
    { id: 'timeline', label: 'Timeline' },
    { id: 'dispute', label: 'Dispute' },
    { id: 'activity', label: 'Activity' },
];

export const ProjectDetailsWorkspace = ({ projectId, onBack, onNavigate }) => {
    const [project, setProject] = useState(null);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState('overview');

    // Option C Controlled Intervention state
    const [interventionMode, setInterventionMode] = useState(false);
    const [interventionReason, setInterventionReason] = useState('Official Deal Oversight Notice');
    const [interventionMessage, setInterventionMessage] = useState('');
    const [sendingMsg, setSendingMsg] = useState(false);

    // Deliverable Preview modal
    const [previewItem, setPreviewItem] = useState(null);

    // Inline dispute resolution state
    const [resolvingReport, setResolvingReport] = useState(null);
    const [resolutionNote, setResolutionNote] = useState('');
    const [actionBusy, setActionBusy] = useState(false);

    const loadDetail = useCallback(async () => {
        if (!projectId) return;
        setLoading(true);
        try {
            const res = await adminApi.getProjectDetail(projectId);
            setProject(res.project);
        } catch (err) {
            toaster.error({
                title: 'Load Failed',
                description: err?.response?.data?.message || 'Unable to load project workspace.',
            });
        } finally {
            setLoading(false);
        }
    }, [projectId]);

    useEffect(() => {
        loadDetail();
    }, [loadDetail]);

    const handleSendIntervention = async (e) => {
        e.preventDefault();
        if (!interventionMessage.trim()) {
            toaster.error({ title: 'Message Required', description: 'Enter a clear message to post as an official Admin Intervention.' });
            return;
        }
        setSendingMsg(true);
        try {
            await adminApi.interveneProject(
                project.id,
                interventionMessage.trim(),
                interventionReason.trim() || 'Administrative Deal Oversight'
            );
            toaster.success({
                title: 'Intervention Posted',
                description: 'Official [Admin Intervention] message sent and logged in audit trail.',
            });
            setInterventionMessage('');
            setInterventionMode(false);
            loadDetail();
        } catch (err) {
            toaster.error({
                title: 'Intervention Failed',
                description: err?.response?.data?.message || 'Unable to post intervention message.',
            });
        } finally {
            setSendingMsg(false);
        }
    };

    const handleResolveReport = async (reportId) => {
        if (!resolutionNote.trim()) {
            toaster.error({ title: 'Resolution Required', description: 'Please provide an official resolution note.' });
            return;
        }
        setActionBusy(true);
        try {
            await adminApi.resolveReport(reportId, resolutionNote.trim());
            toaster.success({ title: 'Dispute Resolved', description: 'Report has been marked resolved.' });
            setResolvingReport(null);
            setResolutionNote('');
            loadDetail();
        } catch (err) {
            toaster.error({ title: 'Failed', description: err?.response?.data?.message || 'Unable to resolve dispute.' });
        } finally {
            setActionBusy(false);
        }
    };

    const handleReleaseFunds = async () => {
        if (!project) return;
        setActionBusy(true);
        try {
            await adminApi.approveDealFunds(project.id);
            toaster.success({ title: 'Escrow Released', description: `Funds for #${project.deal_id} have been settled.` });
            loadDetail();
        } catch (err) {
            toaster.error({ title: 'Release Blocked', description: err?.response?.data?.message || 'Unable to release funds at this stage.' });
        } finally {
            setActionBusy(false);
        }
    };

    if (loading) {
        return (
            <Flex py={20} justify="center" align="center" gap={3}>
                <Spinner color="#155EEF" size="lg" />
                <Text fontSize="sm" fontWeight="700" color="#475467">Loading Project Workspace...</Text>
            </Flex>
        );
    }

    if (!project) {
        return (
            <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={10} textAlign="center">
                <Text fontSize="lg" fontWeight="800" color="#101828">Project Not Found</Text>
                <Text fontSize="sm" color="#667085" mt={1}>The requested project could not be loaded.</Text>
                <Button mt={4} bg="#155EEF" color="white" borderRadius="xl" onClick={onBack}>
                    ← Back to Project Submissions
                </Button>
            </Box>
        );
    }

    const flags = project.flags || {};
    const messages = project.messages || [];
    const deliverables = project.deliverables || [];
    const revisions = project.revisions || [];
    const extensions = project.extensions || [];
    const reports = project.reports || [];
    const timeline = project.timeline || [];
    const ledgerEntries = project.ledger_entries || [];
    const activityLogs = project.activity_logs || [];
    const openReportsCount = reports.filter((r) => r.status === 'open').length;

    const renderMessagesFeed = (compact = false) => {
        const list = compact ? messages.slice(-3) : messages;
        if (list.length === 0) {
            return (
                <Box py={6} textAlign="center" bg="#F8FAFC" borderRadius="xl" borderWidth="1px" borderStyle="dashed" borderColor="#CBD5E1">
                    <Text fontSize="xs" fontWeight="700" color="#667085">No conversation messages recorded yet.</Text>
                </Box>
            );
        }
        return (
            <VStack align="stretch" gap={3}>
                {list.map((m) => (
                    <Flex
                        key={m.id}
                        gap={3}
                        p={3}
                        borderRadius="xl"
                        bg={m.is_admin ? '#EFF6FF' : '#F8FAFC'}
                        borderWidth="1px"
                        borderColor={m.is_admin ? '#BFDBFE' : '#E5EAF2'}
                    >
                        <UserAvatarBadge
                            name={m.is_admin ? 'Admin' : m.sender_name}
                            size="32px"
                            gradient={
                                m.is_admin
                                    ? 'linear-gradient(135deg, #1E3A8A 0%, #155EEF 100%)'
                                    : m.sender_tag === 'Buyer'
                                        ? 'linear-gradient(135deg, #4F46E5 0%, #7C3AED 100%)'
                                        : 'linear-gradient(135deg, #EA580C 0%, #DC2626 100%)'
                            }
                        />
                        <Box flex="1" minW={0}>
                            <Flex align="center" gap={2} flexWrap="wrap">
                                <Text fontSize="xs" fontWeight="800" color="#101828">{m.sender_name}</Text>
                                <Badge
                                    bg={m.is_admin ? '#155EEF' : m.sender_tag === 'Buyer' ? '#EEF2FF' : '#FFF7ED'}
                                    color={m.is_admin ? 'white' : m.sender_tag === 'Buyer' ? '#3730A3' : '#C2410C'}
                                    borderRadius="full"
                                    px={2}
                                    py={0.5}
                                    fontSize="10px"
                                    fontWeight="700"
                                >
                                    {m.is_admin ? 'Admin Intervention' : m.sender_tag}
                                </Badge>
                                <Text fontSize="11px" color="#667085">{formatDateTime(m.created_at)}</Text>
                            </Flex>
                            <Text fontSize="xs" color="#1E293B" mt={1} whiteSpace="pre-wrap">
                                {m.body}
                            </Text>
                            {m.reason && m.is_admin && (
                                <Text fontSize="10px" color="#1D4ED8" fontWeight="600" mt={1}>
                                    Audit Reason: {m.reason}
                                </Text>
                            )}
                            {Array.isArray(m.attachments) && m.attachments.length > 0 && (
                                <HStack mt={2} gap={2} flexWrap="wrap">
                                    {m.attachments.map((att) => (
                                        <a
                                            key={att.id}
                                            href={att.download_url}
                                            target="_blank"
                                            rel="noreferrer"
                                            style={{
                                                fontSize: '11px',
                                                fontWeight: 700,
                                                color: '#155EEF',
                                                background: '#FFFFFF',
                                                border: '1px solid #BFDBFE',
                                                borderRadius: '8px',
                                                padding: '3px 8px',
                                            }}
                                        >
                                            📎 {att.original_name}
                                        </a>
                                    ))}
                                </HStack>
                            )}
                        </Box>
                    </Flex>
                ))}
            </VStack>
        );
    };

    const renderDeliverablesList = (compact = false, gridMode = false) => {
        const list = compact ? deliverables.slice(0, 2) : deliverables;
        if (list.length === 0) {
            return (
                <Box py={6} textAlign="center" bg="#F8FAFC" borderRadius="xl" borderWidth="1px" borderStyle="dashed" borderColor="#CBD5E1">
                    <Text fontSize="xs" fontWeight="700" color="#667085">No deliverables uploaded yet.</Text>
                </Box>
            );
        }
        const Container = gridMode ? SimpleGrid : VStack;
        const containerProps = gridMode
            ? { columns: { base: 1, md: 2, lg: 3 }, gap: 4 }
            : { align: 'stretch', gap: 3 };
        return (
            <Container {...containerProps}>
                {list.map((del) => (
                    <Box key={del.index} p={3} borderRadius="xl" borderWidth="1px" borderColor="#E5EAF2" bg="#F8FAFC">
                        {del.is_image && del.preview_url && (
                            <Box
                                h="108px"
                                borderRadius="lg"
                                overflow="hidden"
                                mb={2.5}
                                bg="#0F172A"
                                cursor="pointer"
                                onClick={() => setPreviewItem(del)}
                            >
                                <img
                                    src={del.preview_url}
                                    alt={del.file_name}
                                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                />
                            </Box>
                        )}
                        <Flex align="center" justify="space-between" gap={2}>
                            <HStack gap={2.5} minW={0}>
                                <Flex w="34px" h="34px" borderRadius="lg" bg="#EFF6FF" color="#155EEF" align="center" justify="center" flexShrink={0}>
                                    <FileIcon size={16} />
                                </Flex>
                                <Box minW={0}>
                                    <Text fontSize="xs" fontWeight="800" color="#101828" truncate>{del.file_name}</Text>
                                    <Text fontSize="11px" color="#667085">{del.file_size} • {del.extension}</Text>
                                </Box>
                            </HStack>
                            <StatusPill status={del.status === 'Approved' ? 'approved' : del.status === 'Rejected' ? 'rejected' : 'pending'} label={del.status} />
                        </Flex>
                        <HStack mt={2.5} gap={2}>
                            {del.preview_url && (
                                <Button
                                    size="xs"
                                    flex="1"
                                    bg="white"
                                    borderWidth="1px"
                                    borderColor="#D0D5DD"
                                    borderRadius="lg"
                                    onClick={() => setPreviewItem(del)}
                                >
                                    Preview
                                </Button>
                            )}
                            {del.download_url && (
                                <Button
                                    as="a"
                                    href={del.download_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    size="xs"
                                    flex="1"
                                    bg="#155EEF"
                                    color="white"
                                    borderRadius="lg"
                                >
                                    <HStack gap={1}><DownloadIcon size={13} /><Text>Download</Text></HStack>
                                </Button>
                            )}
                        </HStack>
                    </Box>
                ))}
            </Container>
        );
    };

    return (
        <Box maxW="1440px" mx="auto" spaceY={5}>
            {/* Breadcrumb & Navigation */}
            <Flex align="center" justify="space-between" gap={3} flexWrap="wrap">
                <HStack gap={2}>
                    <Button
                        size="sm"
                        variant="outline"
                        bg="white"
                        borderRadius="xl"
                        borderColor="#D0D5DD"
                        fontWeight="700"
                        onClick={onBack}
                    >
                        ← Back
                    </Button>
                    <Text fontSize="sm" color="#667085" fontWeight="600" cursor="pointer" _hover={{ color: '#155EEF' }} onClick={onBack}>
                        Project Submissions
                    </Text>
                    <Text fontSize="sm" color="#98A2B3">›</Text>
                    <Text fontSize="sm" fontWeight="800" color="#101828">Project Details</Text>
                </HStack>

                <HStack gap={2}>
                    <Button size="sm" variant="outline" bg="white" borderRadius="xl" onClick={loadDetail}>
                        Refresh
                    </Button>
                    {['buyer_review', 'disputed'].includes(project.status) && (
                        <Button
                            size="sm"
                            bg="#12B76A"
                            color="white"
                            borderRadius="xl"
                            fontWeight="700"
                            onClick={handleReleaseFunds}
                            disabled={actionBusy}
                        >
                            Release Escrow Funds
                        </Button>
                    )}
                </HStack>
            </Flex>

            {/* Hero Project Header Banner */}
            <Box
                position="relative"
                overflow="hidden"
                borderRadius="2xl"
                bg="linear-gradient(125deg, #0F172A 0%, #1E3A8A 48%, #155EEF 100%)"
                p={{ base: 5, md: 6 }}
                color="white"
                boxShadow="0 10px 28px rgba(15, 23, 42, 0.22)"
            >
                <Box
                    position="absolute"
                    right="-50px"
                    top="-70px"
                    w="260px"
                    h="260px"
                    borderRadius="full"
                    bg="radial-gradient(circle, rgba(56,189,248,0.22) 0%, rgba(56,189,248,0) 70%)"
                    pointerEvents="none"
                />
                <Flex direction={{ base: 'column', md: 'row' }} align={{ base: 'flex-start', md: 'center' }} justify="space-between" gap={4} position="relative" zIndex={1}>
                    <HStack gap={4}>
                        <Flex
                            w="60px"
                            h="60px"
                            borderRadius="2xl"
                            bg="linear-gradient(135deg, #38BDF8 0%, #2563EB 100%)"
                            align="center"
                            justify="center"
                            flexShrink={0}
                            boxShadow="0 6px 16px rgba(56, 189, 248, 0.35)"
                        >
                            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
                                <rect x="2" y="7" width="20" height="14" rx="2" />
                                <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
                            </svg>
                        </Flex>
                        <Box>
                            <HStack gap={2.5} flexWrap="wrap">
                                <Text fontSize={{ base: 'xl', md: '2xl' }} fontWeight="900">
                                    Project #{project.deal_id}
                                </Text>
                                <StatusPill status={project.status} label={project.display_status} />
                            </HStack>
                            <Text fontSize="md" fontWeight="700" color="whiteAlpha.950" mt={0.5}>
                                {project.title}
                            </Text>
                            <Text fontSize="xs" color="whiteAlpha.800" mt={1}>
                                Created on {formatShortDate(project.created_at)} • Deal Amount: {formatMoney(project.amount)}
                            </Text>
                        </Box>
                    </HStack>

                    <HStack gap={2}>
                        <Button
                            bg="white"
                            color="#155EEF"
                            fontWeight="800"
                            size="sm"
                            px={4}
                            h="38px"
                            borderRadius="xl"
                            onClick={() => {
                                setActiveTab('messages');
                                if (project.can_intervene) setInterventionMode(true);
                            }}
                        >
                            Intervene / Actions
                        </Button>
                    </HStack>
                </Flex>
            </Box>

            {/* 7-Tab Navigation Strip */}
            <HStack
                bg="white"
                p={1.5}
                borderRadius="2xl"
                borderWidth="1px"
                borderColor="#E5EAF2"
                overflowX="auto"
                gap={1}
            >
                {TABS.map((t) => {
                    const isActive = activeTab === t.id;
                    const countBadge =
                        t.id === 'messages' && messages.length > 0
                            ? messages.length
                            : t.id === 'dispute' && openReportsCount > 0
                                ? openReportsCount
                                : t.id === 'deliverables' && deliverables.length > 0
                                    ? deliverables.length
                                    : null;
                    return (
                        <Button
                            key={t.id}
                            size="sm"
                            h="36px"
                            px={4}
                            borderRadius="xl"
                            bg={isActive ? '#155EEF' : 'transparent'}
                            color={isActive ? 'white' : '#475467'}
                            fontWeight="700"
                            fontSize="xs"
                            flexShrink={0}
                            _hover={{ bg: isActive ? '#155EEF' : '#F1F5F9' }}
                            onClick={() => setActiveTab(t.id)}
                        >
                            <HStack gap={1.5}>
                                <Text>{t.label}</Text>
                                {countBadge !== null && (
                                    <Badge
                                        bg={isActive ? 'whiteAlpha.300' : t.id === 'dispute' ? '#FEF3F2' : '#FEF2F2'}
                                        color={isActive ? 'white' : '#D92D20'}
                                        borderRadius="full"
                                        px={1.5}
                                        fontSize="10px"
                                        fontWeight="800"
                                    >
                                        {countBadge}
                                    </Badge>
                                )}
                            </HStack>
                        </Button>
                    );
                })}
            </HStack>

            {/* TAB 1: OVERVIEW */}
            {activeTab === 'overview' && (
                <VStack align="stretch" gap={5}>
                    {/* Buyer, Seller, Financial Summary & Project Status Cards */}
                    <SimpleGrid columns={{ base: 1, md: 2, xl: 4 }} gap={4}>
                        {/* Buyer Card */}
                        <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={4}>
                            <Text fontSize="11px" fontWeight="800" color="#667085" textTransform="uppercase" mb={2.5}>Buyer</Text>
                            <HStack gap={3}>
                                <UserAvatarBadge
                                    name={project.buyer?.name}
                                    photo={project.buyer?.profile_photo}
                                    size="40px"
                                    gradient="linear-gradient(135deg, #4F46E5 0%, #7C3AED 100%)"
                                />
                                <Box minW={0}>
                                    <Text fontSize="sm" fontWeight="800" color="#101828" truncate>{project.buyer?.name}</Text>
                                    <Text fontSize="11px" color="#667085" truncate>{project.buyer?.masked_email || '—'}</Text>
                                    <HStack mt={1} gap={1.5}>
                                        <Badge
                                            bg={project.buyer?.is_verified ? '#ECFDF3' : '#FFFAEB'}
                                            color={project.buyer?.is_verified ? '#027A48' : '#B54708'}
                                            borderRadius="full"
                                            px={2}
                                            fontSize="10px"
                                            fontWeight="700"
                                        >
                                            {project.buyer?.is_verified ? '✓ Verified' : 'Pending KYC'}
                                        </Badge>
                                        <Text fontSize="10px" color="#667085" fontWeight="600">
                                            {project.buyer?.completed_deals ?? 0} deals
                                        </Text>
                                    </HStack>
                                </Box>
                            </HStack>
                        </Box>

                        {/* Seller Card */}
                        <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={4}>
                            <Text fontSize="11px" fontWeight="800" color="#667085" textTransform="uppercase" mb={2.5}>Seller</Text>
                            <HStack gap={3}>
                                <UserAvatarBadge
                                    name={project.seller?.name}
                                    photo={project.seller?.profile_photo}
                                    size="40px"
                                    gradient="linear-gradient(135deg, #EA580C 0%, #DC2626 100%)"
                                />
                                <Box minW={0}>
                                    <Text fontSize="sm" fontWeight="800" color="#101828" truncate>{project.seller?.name}</Text>
                                    <Text fontSize="11px" color="#667085" truncate>{project.seller?.masked_email || '—'}</Text>
                                    <HStack mt={1} gap={1.5}>
                                        <Badge
                                            bg={project.seller?.is_verified ? '#ECFDF3' : '#FFFAEB'}
                                            color={project.seller?.is_verified ? '#027A48' : '#B54708'}
                                            borderRadius="full"
                                            px={2}
                                            fontSize="10px"
                                            fontWeight="700"
                                        >
                                            {project.seller?.is_verified ? '✓ Verified' : 'Pending KYC'}
                                        </Badge>
                                        <Text fontSize="10px" color="#667085" fontWeight="600">
                                            {project.seller?.completed_deals ?? 0} deals
                                        </Text>
                                    </HStack>
                                </Box>
                            </HStack>
                        </Box>

                        {/* Financial Summary Card */}
                        <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={4}>
                            <Text fontSize="11px" fontWeight="800" color="#667085" textTransform="uppercase" mb={2.5}>Financial Summary</Text>
                            <SimpleGrid columns={2} gap={2.5}>
                                <Box>
                                    <Text fontSize="sm" fontWeight="900" color="#101828">{formatMoney(project.amount)}</Text>
                                    <Text fontSize="10px" color="#667085" fontWeight="600">Deal Amount</Text>
                                </Box>
                                <Box>
                                    <Text fontSize="sm" fontWeight="900" color="#155EEF">{formatMoney(project.charge_total)}</Text>
                                    <Text fontSize="10px" color="#667085" fontWeight="600">Platform Fee</Text>
                                </Box>
                                <Box>
                                    <Text fontSize="xs" fontWeight="800" color="#344054">{formatMoney(project.buyer_pays)}</Text>
                                    <Text fontSize="10px" color="#667085" fontWeight="600">Buyer Pays</Text>
                                </Box>
                                <Box>
                                    <Text fontSize="xs" fontWeight="800" color="#027A48">{formatMoney(project.seller_gets)}</Text>
                                    <Text fontSize="10px" color="#667085" fontWeight="600">Seller Receives</Text>
                                </Box>
                            </SimpleGrid>
                        </Box>

                        {/* Project Status Card */}
                        <Box bg="linear-gradient(145deg, #ECFDF3 0%, #FFFFFF 82%)" borderRadius="2xl" borderWidth="1px" borderColor="#D1FADF" p={4}>
                            <Text fontSize="11px" fontWeight="800" color="#027A48" textTransform="uppercase" mb={2}>Project Status</Text>
                            <Flex direction="column" justify="space-between" gap={2}>
                                <HStack gap={2.5}>
                                    <Flex w="34px" h="34px" borderRadius="full" bg="#12B76A" color="white" align="center" justify="center">
                                        <CheckCircleIcon size={18} />
                                    </Flex>
                                    <StatusPill status={project.status} label={project.display_status} />
                                </HStack>
                                <Text fontSize="11px" color="#475467" fontWeight="600">
                                    Since {formatShortDate(project.created_at)}
                                    {project.deadline ? ` • Due ${formatShortDate(project.deadline)}` : ''}
                                </Text>
                            </Flex>
                        </Box>
                    </SimpleGrid>

                    {/* Project Details + Quick Stats */}
                    <Grid templateColumns={{ base: '1fr', lg: '1.5fr 1fr' }} gap={5}>
                        <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5}>
                            <Text fontSize="md" fontWeight="800" color="#101828" mb={4}>Project Details</Text>
                            <VStack align="stretch" gap={3} fontSize="sm">
                                <Flex justify="space-between" borderBottomWidth="1px" borderColor="#F1F5F9" pb={2.5} gap={4}>
                                    <Text color="#667085" fontWeight="600">Project Title:</Text>
                                    <Text fontWeight="700" color="#101828" textAlign="right">{project.title}</Text>
                                </Flex>
                                <Flex justify="space-between" borderBottomWidth="1px" borderColor="#F1F5F9" pb={2.5} gap={4}>
                                    <Text color="#667085" fontWeight="600">Category:</Text>
                                    <Badge bg="#EFF6FF" color="#155EEF" borderRadius="full" px={3} py={0.5} fontSize="xs" fontWeight="700">
                                        {project.category?.name || 'Uncategorized'}
                                    </Badge>
                                </Flex>
                                <Flex justify="space-between" borderBottomWidth="1px" borderColor="#F1F5F9" pb={2.5} gap={4}>
                                    <Text color="#667085" fontWeight="600">Description:</Text>
                                    <Text color="#344054" textAlign="right" maxW="440px">
                                        {project.description || 'Managed MigratePay milestone & escrow agreement.'}
                                    </Text>
                                </Flex>
                                <Flex justify="space-between" borderBottomWidth="1px" borderColor="#F1F5F9" pb={2.5}>
                                    <Text color="#667085" fontWeight="600">Created At:</Text>
                                    <Text fontWeight="600" color="#101828">{formatDateTime(project.created_at)}</Text>
                                </Flex>
                                <Flex justify="space-between">
                                    <Text color="#667085" fontWeight="600">Last Updated:</Text>
                                    <Text fontWeight="600" color="#101828">{formatDateTime(project.updated_at)}</Text>
                                </Flex>
                            </VStack>
                        </Box>

                        <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5}>
                            <Text fontSize="md" fontWeight="800" color="#101828" mb={4}>Quick Stats</Text>
                            <SimpleGrid columns={2} gap={3}>
                                <Box bg="#EFF6FF" borderRadius="xl" p={4} textAlign="center" borderWidth="1px" borderColor="#DBEAFE" cursor="pointer" onClick={() => setActiveTab('messages')}>
                                    <Text fontSize="2xl" fontWeight="900" color="#155EEF">{flags.messages_count ?? messages.length}</Text>
                                    <Text fontSize="xs" fontWeight="700" color="#344054">Messages</Text>
                                </Box>
                                <Box bg="#F5F3FF" borderRadius="xl" p={4} textAlign="center" borderWidth="1px" borderColor="#E9D5FF" cursor="pointer" onClick={() => setActiveTab('deliverables')}>
                                    <Text fontSize="2xl" fontWeight="900" color="#7C3AED">{flags.submissions_count ?? deliverables.length}</Text>
                                    <Text fontSize="xs" fontWeight="700" color="#344054">Deliverables</Text>
                                </Box>
                                <Box bg="#FFFAEB" borderRadius="xl" p={4} textAlign="center" borderWidth="1px" borderColor="#FEDF89" cursor="pointer" onClick={() => setActiveTab('revisions')}>
                                    <Text fontSize="2xl" fontWeight="900" color="#B54708">{revisions.length}</Text>
                                    <Text fontSize="xs" fontWeight="700" color="#344054">Revisions</Text>
                                </Box>
                                <Box bg="#F8FAFC" borderRadius="xl" p={4} textAlign="center" borderWidth="1px" borderColor="#E2E8F0" cursor="pointer" onClick={() => setActiveTab('revisions')}>
                                    <Text fontSize="2xl" fontWeight="900" color="#334155">{flags.extensions_count ?? extensions.length}</Text>
                                    <Text fontSize="xs" fontWeight="700" color="#344054">Extensions</Text>
                                </Box>
                            </SimpleGrid>
                        </Box>
                    </Grid>

                    {/* Bottom Grid: Conversation Preview + Files & Deliverables + Timeline + Related Actions */}
                    <Grid templateColumns={{ base: '1fr', lg: '1.5fr 1fr' }} gap={5}>
                        <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5}>
                            <Flex justify="space-between" align="center" mb={4}>
                                <Text fontSize="md" fontWeight="800" color="#101828">Conversation</Text>
                                <Button size="xs" variant="ghost" color="#155EEF" fontWeight="700" onClick={() => setActiveTab('messages')}>
                                    View All Messages →
                                </Button>
                            </Flex>
                            {renderMessagesFeed(true)}
                            {project.can_intervene && (
                                <Flex mt={4} pt={3} borderTopWidth="1px" borderColor="#F1F5F9" justify="space-between" align="center" gap={3}>
                                    <Text fontSize="xs" color="#667085">
                                        Option C Mode: Read-only audit by default. Enable intervention to post an official admin message.
                                    </Text>
                                    <Button
                                        size="xs"
                                        bg="#155EEF"
                                        color="white"
                                        borderRadius="lg"
                                        px={3}
                                        onClick={() => {
                                            setActiveTab('messages');
                                            setInterventionMode(true);
                                        }}
                                    >
                                        Post Admin Notice
                                    </Button>
                                </Flex>
                            )}
                        </Box>

                        <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5}>
                            <Flex justify="space-between" align="center" mb={4}>
                                <Text fontSize="md" fontWeight="800" color="#101828">Files & Deliverables</Text>
                                <Button size="xs" variant="ghost" color="#155EEF" fontWeight="700" onClick={() => setActiveTab('deliverables')}>
                                    View All →
                                </Button>
                            </Flex>
                            {renderDeliverablesList(true)}
                        </Box>
                    </Grid>

                    <Grid templateColumns={{ base: '1fr', lg: '1.5fr 1fr' }} gap={5}>
                        <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5}>
                            <Flex justify="space-between" align="center" mb={4}>
                                <Text fontSize="md" fontWeight="800" color="#101828">Timeline</Text>
                                <Button size="xs" variant="ghost" color="#155EEF" fontWeight="700" onClick={() => setActiveTab('timeline')}>
                                    View Full Timeline →
                                </Button>
                            </Flex>
                            <VStack align="stretch" gap={3}>
                                {timeline.slice(0, 4).map((item, i) => (
                                    <HStack key={i} gap={3} align="flex-start">
                                        <Box
                                            mt={1}
                                            w="10px"
                                            h="10px"
                                            borderRadius="full"
                                            bg={item.type === 'success' ? '#12B76A' : item.type === 'danger' ? '#F04438' : item.type === 'warning' ? '#F79009' : '#155EEF'}
                                            flexShrink={0}
                                        />
                                        <Box>
                                            <Text fontSize="xs" fontWeight="800" color="#101828">{item.event}</Text>
                                            <Text fontSize="11px" color="#667085">{formatDateTime(item.at)} • {item.detail}</Text>
                                        </Box>
                                    </HStack>
                                ))}
                            </VStack>
                        </Box>

                        <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5}>
                            <Text fontSize="md" fontWeight="800" color="#101828" mb={3}>Related Actions</Text>
                            <VStack align="stretch" gap={2.5}>
                                <Button size="sm" variant="outline" borderRadius="xl" justifyContent="flex-start" onClick={() => { setActiveTab('messages'); setInterventionMode(true); }}>
                                    ✈ Contact Parties (Admin Intervention)
                                </Button>
                                <Button size="sm" variant="outline" borderRadius="xl" justifyContent="flex-start" onClick={() => setActiveTab('dispute')}>
                                    ⚑ Review Disputes & Reports ({reports.length})
                                </Button>
                                <Button size="sm" variant="outline" borderRadius="xl" justifyContent="flex-start" onClick={() => setActiveTab('revisions')}>
                                    ⏱ Review Revisions & Extensions
                                </Button>
                                <Button size="sm" variant="outline" borderRadius="xl" justifyContent="flex-start" onClick={() => onNavigate?.('Ledger')}>
                                    📊 Open Master Financial Ledger
                                </Button>
                            </VStack>
                        </Box>
                    </Grid>
                </VStack>
            )}

            {/* TAB 2: MESSAGES (OPTION C) */}
            {activeTab === 'messages' && (
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5} spaceY={4}>
                    <Flex
                        p={3.5}
                        borderRadius="xl"
                        bg={interventionMode ? '#EFF6FF' : '#F8FAFC'}
                        borderWidth="1px"
                        borderColor={interventionMode ? '#93C5FD' : '#E2E8F0'}
                        align="center"
                        justify="space-between"
                        flexWrap="wrap"
                        gap={3}
                    >
                        <HStack gap={2.5}>
                            <ShieldIcon size={18} color={interventionMode ? '#155EEF' : '#475467'} />
                            <Box>
                                <Text fontSize="xs" fontWeight="800" color="#101828">
                                    {interventionMode ? 'Admin Intervention Mode Active' : 'Read-Only Oversight Mode'}
                                </Text>
                                <Text fontSize="11px" color="#667085">
                                    {interventionMode
                                        ? 'Messages sent here are permanently tagged [Admin Intervention] and audit-logged without impersonating either party.'
                                        : 'Viewing buyer-seller conversation safely. Enable Intervention Mode only when mediation is required.'}
                                </Text>
                            </Box>
                        </HStack>
                        {project.can_intervene && (
                            <Button
                                size="sm"
                                bg={interventionMode ? '#334155' : '#155EEF'}
                                color="white"
                                borderRadius="xl"
                                onClick={() => setInterventionMode(!interventionMode)}
                            >
                                {interventionMode ? 'Switch to Read-Only' : 'Enable Admin Intervention'}
                            </Button>
                        )}
                    </Flex>

                    {renderMessagesFeed(false)}

                    {interventionMode && project.can_intervene && (
                        <Box as="form" onSubmit={handleSendIntervention} pt={4} borderTopWidth="1px" borderColor="#E5EAF2" spaceY={3}>
                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#344054" mb={1}>Administrative Audit Reason</Text>
                                <Input
                                    size="sm"
                                    borderRadius="xl"
                                    value={interventionReason}
                                    onChange={(e) => setInterventionReason(e.target.value)}
                                    placeholder="e.g., Dispute mediation / clarification request"
                                />
                            </Box>
                            <HStack align="flex-end" gap={2.5}>
                                <Textarea
                                    rows={2}
                                    borderRadius="xl"
                                    placeholder="Write an official [Admin Intervention] notice visible to both Buyer and Seller..."
                                    value={interventionMessage}
                                    onChange={(e) => setInterventionMessage(e.target.value)}
                                />
                                <Button
                                    type="submit"
                                    bg="#155EEF"
                                    color="white"
                                    borderRadius="xl"
                                    px={6}
                                    h="42px"
                                    fontWeight="800"
                                    disabled={sendingMsg}
                                >
                                    {sendingMsg ? 'Sending...' : 'Send Notice'}
                                </Button>
                            </HStack>
                        </Box>
                    )}
                </Box>
            )}

            {/* TAB 3: DELIVERABLES */}
            {activeTab === 'deliverables' && (
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5}>
                    <Text fontSize="md" fontWeight="800" color="#101828" mb={4}>Submitted Deliverables ({deliverables.length})</Text>
                    {renderDeliverablesList(false, true)}
                </Box>
            )}

            {/* TAB 4: REVISIONS & EXTENSIONS */}
            {activeTab === 'revisions' && (
                <SimpleGrid columns={{ base: 1, lg: 2 }} gap={5}>
                    <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5}>
                        <Text fontSize="md" fontWeight="800" color="#101828" mb={3}>Revision Requests ({revisions.length})</Text>
                        {revisions.length === 0 ? (
                            <Text fontSize="xs" color="#667085">No deliverables have been sent back for revision.</Text>
                        ) : (
                            <VStack align="stretch" gap={2.5}>
                                {revisions.map((r) => (
                                    <Box key={r.index} p={3} borderRadius="xl" bg="#FEF3F2" borderWidth="1px" borderColor="#FECDCA">
                                        <Flex justify="space-between">
                                            <Text fontSize="xs" fontWeight="800" color="#B42318">{r.file_name}</Text>
                                            <Text fontSize="11px" color="#667085">{formatDateTime(r.at)}</Text>
                                        </Flex>
                                        <Text fontSize="11px" color="#475467" mt={1}>Submitted by {r.by || 'Seller'}</Text>
                                    </Box>
                                ))}
                            </VStack>
                        )}
                    </Box>

                    <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5}>
                        <Text fontSize="md" fontWeight="800" color="#101828" mb={3}>Deadline Extensions ({extensions.length})</Text>
                        {extensions.length === 0 ? (
                            <Text fontSize="xs" color="#667085">No deadline extension requests recorded.</Text>
                        ) : (
                            <VStack align="stretch" gap={2.5}>
                                {extensions.map((ext) => (
                                    <Flex key={ext.index} p={3} borderRadius="xl" bg="#FFFAEB" borderWidth="1px" borderColor="#FEDF89" justify="space-between" align="center">
                                        <Box>
                                            <Text fontSize="xs" fontWeight="800" color="#101828">+{ext.days} Day(s) Requested</Text>
                                            <Text fontSize="11px" color="#667085">By {ext.by || 'Party'} • {formatDateTime(ext.at)}</Text>
                                        </Box>
                                        <StatusPill status={ext.status === 'Approved' ? 'approved' : 'pending'} label={ext.status} />
                                    </Flex>
                                ))}
                            </VStack>
                        )}
                    </Box>
                </SimpleGrid>
            )}

            {/* TAB 5: TIMELINE */}
            {activeTab === 'timeline' && (
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={6}>
                    <Text fontSize="md" fontWeight="800" color="#101828" mb={4}>Complete Project Timeline</Text>
                    <VStack align="stretch" gap={4}>
                        {timeline.map((item, idx) => (
                            <Flex key={idx} gap={3.5} align="flex-start">
                                <Box
                                    mt={1}
                                    w="12px"
                                    h="12px"
                                    borderRadius="full"
                                    bg={item.type === 'success' ? '#12B76A' : item.type === 'danger' ? '#F04438' : item.type === 'warning' ? '#F79009' : '#155EEF'}
                                    flexShrink={0}
                                />
                                <Box pb={3} borderBottomWidth={idx < timeline.length - 1 ? '1px' : '0px'} borderColor="#F1F5F9" flex="1">
                                    <Flex justify="space-between" flexWrap="wrap" gap={2}>
                                        <Text fontSize="sm" fontWeight="800" color="#101828">{item.event}</Text>
                                        <Text fontSize="xs" color="#667085">{formatDateTime(item.at)}</Text>
                                    </Flex>
                                    <Text fontSize="xs" color="#475467" mt={0.5}>{item.detail}</Text>
                                </Box>
                            </Flex>
                        ))}
                    </VStack>
                </Box>
            )}

            {/* TAB 6: DISPUTE */}
            {activeTab === 'dispute' && (
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5} spaceY={4}>
                    <Flex justify="space-between" align="center" flexWrap="wrap" gap={2}>
                        <Box>
                            <Text fontSize="md" fontWeight="800" color="#101828">Reports & Dispute Resolution ({reports.length})</Text>
                            <Text fontSize="xs" color="#667085">Inspect filed reports and execute administrative dispute resolution.</Text>
                        </Box>
                        {project.status === 'disputed' && (
                            <Button size="sm" bg="#12B76A" color="white" borderRadius="xl" onClick={handleReleaseFunds} disabled={actionBusy}>
                                Release Escrow Funds to Seller
                            </Button>
                        )}
                    </Flex>

                    {reports.length === 0 ? (
                        <Box py={8} textAlign="center" bg="#F8FAFC" borderRadius="xl" borderWidth="1px" borderStyle="dashed" borderColor="#CBD5E1">
                            <Text fontSize="sm" fontWeight="700" color="#667085">No disputes or issue reports filed for this project.</Text>
                        </Box>
                    ) : (
                        <VStack align="stretch" gap={3}>
                            {reports.map((rep) => (
                                <Box key={rep.id} p={4} borderRadius="xl" borderWidth="1px" borderColor={rep.status === 'open' ? '#FECDCA' : '#E5EAF2'} bg={rep.status === 'open' ? '#FEF3F2' : '#F8FAFC'}>
                                    <Flex justify="space-between" align="flex-start" gap={3} flexWrap="wrap">
                                        <Box>
                                            <HStack gap={2}>
                                                <Text fontSize="sm" fontWeight="800" color="#101828">Report #{rep.id}: {rep.reason}</Text>
                                                <StatusPill status={rep.status === 'resolved' ? 'approved' : 'disputed'} label={rep.status} />
                                            </HStack>
                                            <Text fontSize="xs" color="#667085" mt={0.5}>
                                                Filed by {rep.reporter_name} on {formatDateTime(rep.created_at)}
                                            </Text>
                                        </Box>
                                        {rep.status === 'open' && (
                                            <Button size="xs" bg="#155EEF" color="white" borderRadius="lg" onClick={() => setResolvingReport(rep.id)}>
                                                Resolve Report
                                            </Button>
                                        )}
                                    </Flex>
                                    <Text fontSize="xs" color="#344054" mt={2}>{rep.description}</Text>
                                    {rep.resolution_note && (
                                        <Box mt={2.5} p={2.5} borderRadius="lg" bg="white" borderWidth="1px" borderColor="#D1FADF">
                                            <Text fontSize="11px" fontWeight="800" color="#027A48">Resolution Note ({rep.resolver_name || 'Admin'}):</Text>
                                            <Text fontSize="xs" color="#344054">{rep.resolution_note}</Text>
                                        </Box>
                                    )}
                                    {resolvingReport === rep.id && (
                                        <Box mt={3} pt={3} borderTopWidth="1px" borderColor="#FECDCA" spaceY={2}>
                                            <Textarea
                                                rows={2}
                                                bg="white"
                                                borderRadius="xl"
                                                placeholder="Enter official administrative resolution decision..."
                                                value={resolutionNote}
                                                onChange={(e) => setResolutionNote(e.target.value)}
                                            />
                                            <HStack justify="flex-end" gap={2}>
                                                <Button size="xs" variant="outline" bg="white" onClick={() => setResolvingReport(null)}>Cancel</Button>
                                                <Button size="xs" bg="#155EEF" color="white" onClick={() => handleResolveReport(rep.id)} disabled={actionBusy}>
                                                    Confirm Resolution
                                                </Button>
                                            </HStack>
                                        </Box>
                                    )}
                                </Box>
                            ))}
                        </VStack>
                    )}
                </Box>
            )}

            {/* TAB 7: ACTIVITY & LEDGER */}
            {activeTab === 'activity' && (
                <SimpleGrid columns={{ base: 1, lg: 2 }} gap={5}>
                    <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5}>
                        <Text fontSize="md" fontWeight="800" color="#101828" mb={3}>Deal Ledger Transactions</Text>
                        {ledgerEntries.length === 0 ? (
                            <Text fontSize="xs" color="#667085">No ledger entries recorded for this deal yet.</Text>
                        ) : (
                            <VStack align="stretch" gap={2.5}>
                                {ledgerEntries.map((le) => (
                                    <Flex key={le.id} p={3} borderRadius="xl" bg="#F8FAFC" borderWidth="1px" borderColor="#E5EAF2" justify="space-between" align="center">
                                        <Box>
                                            <Text fontSize="xs" fontWeight="800" color="#101828">{le.type.replace(/_/g, ' ').toUpperCase()}</Text>
                                            <Text fontSize="11px" color="#667085">{le.description}</Text>
                                            <Text fontSize="10px" color="#98A2B3">{formatDateTime(le.created_at)}</Text>
                                        </Box>
                                        <Text fontSize="sm" fontWeight="900" color="#155EEF">{formatMoney(le.amount)}</Text>
                                    </Flex>
                                ))}
                            </VStack>
                        )}
                    </Box>

                    <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5}>
                        <Text fontSize="md" fontWeight="800" color="#101828" mb={3}>Admin Audit Trail</Text>
                        {activityLogs.length === 0 ? (
                            <Text fontSize="xs" color="#667085">No audit entries logged yet.</Text>
                        ) : (
                            <VStack align="stretch" gap={2.5}>
                                {activityLogs.map((al) => (
                                    <Box key={al.id} p={3} borderRadius="xl" bg="#F8FAFC" borderWidth="1px" borderColor="#E5EAF2">
                                        <Flex justify="space-between" gap={2}>
                                            <Text fontSize="xs" fontWeight="800" color="#101828">{al.actor}</Text>
                                            <Text fontSize="10px" color="#667085">{formatDateTime(al.created_at)}</Text>
                                        </Flex>
                                        <Text fontSize="11px" color="#475467" mt={0.5}>{al.description}</Text>
                                    </Box>
                                ))}
                            </VStack>
                        )}
                    </Box>
                </SimpleGrid>
            )}

            {/* Deliverable Preview Modal */}
            {previewItem && (
                <Portal>
                    <Flex
                        position="fixed"
                        inset={0}
                        zIndex={1600}
                        bg="rgba(15, 23, 42, 0.72)"
                        align="center"
                        justify="center"
                        p={4}
                        onClick={() => setPreviewItem(null)}
                    >
                        <Box
                            bg="white"
                            borderRadius="2xl"
                            maxW="760px"
                            w="full"
                            overflow="hidden"
                            boxShadow="0 25px 50px rgba(0,0,0,0.35)"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <Flex px={5} py={3.5} justify="space-between" align="center" borderBottomWidth="1px" borderColor="#E5EAF2">
                                <Text fontSize="sm" fontWeight="800" color="#101828">{previewItem.file_name}</Text>
                                <HStack gap={2}>
                                    {previewItem.download_url && (
                                        <Button as="a" href={previewItem.download_url} target="_blank" size="xs" bg="#155EEF" color="white" borderRadius="lg">
                                            Download
                                        </Button>
                                    )}
                                    <Button size="xs" variant="ghost" onClick={() => setPreviewItem(null)}><CloseIcon size={16} /></Button>
                                </HStack>
                            </Flex>
                            <Box p={5} bg="#0F172A" textAlign="center" maxH="75vh" overflow="auto">
                                {previewItem.is_image ? (
                                    <img src={previewItem.preview_url} alt={previewItem.file_name} style={{ maxHeight: '65vh', margin: '0 auto', borderRadius: '10px' }} />
                                ) : (
                                    <VStack py={10} color="white" gap={3}>
                                        <FileIcon size={40} />
                                        <Text fontSize="sm">Preview not available inline for {previewItem.extension}. Use Download to inspect safely.</Text>
                                    </VStack>
                                )}
                            </Box>
                        </Box>
                    </Flex>
                </Portal>
            )}
        </Box>
    );
};

export default ProjectDetailsWorkspace;
