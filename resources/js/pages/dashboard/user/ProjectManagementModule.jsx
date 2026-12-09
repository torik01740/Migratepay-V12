import React, { useState, useEffect, useRef } from 'react';
import {
    Box,
    Flex,
    VStack,
    HStack,
    Heading,
    Text,
    Button,
    Badge,
    Grid,
    Spinner,
} from '@chakra-ui/react';
import { useAuth } from '../../../hooks/useAuth';
import { dealsApi } from '../../../services/dashboardApi';
import authService from '../../../services/auth';
import { PageHeader } from '../../../components/common/PageHeader';
import { DashboardCard } from '../../../components/common/DashboardCard';
import { EmptyState } from '../../../components/common/EmptyState';
import { ReviewModal } from '../../../components/modals/ReviewModal';
import { ConfirmationDialog } from '../../../components/common/ConfirmationDialog';
import { toaster } from '../../../components/feedback/toaster';
import { StatusPill, formatDateTime } from '../../../components/admin/AdminUiPrimitives';
import {
    DealsIcon,
    CheckCircleIcon,
    AlertCircleIcon,
    ArrowUpRightIcon,
    PlusIcon,
    ShieldIcon,
    SupportIcon,
    ChatIcon,
    PaperclipIcon,
    DownloadIcon,
    EyeIcon,
    CloseIcon,
    SendIcon,
    AlertTriangleIcon,
} from '../../../components/common/Icons';

export const ProjectManagementModule = ({ onNavigate }) => {
    const { user, currency, refreshUser } = useAuth();
    const [deals, setDeals] = useState([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState('all');
    const [search, setSearch] = useState('');
    const [selectedDeal, setSelectedDeal] = useState(null);

    // Messaging state
    const [messageText, setMessageText] = useState('');
    const [sendingMsg, setSendingMsg] = useState(false);
    const chatEndRef = useRef(null);

    // Deliverable upload state
    const [deliverableFile, setDeliverableFile] = useState(null);
    const [deliverableNotes, setDeliverableNotes] = useState('');
    const [uploadingWork, setUploadingWork] = useState(false);

    // Modal states
    const [reviewModalOpen, setReviewModalOpen] = useState(false);
    const [confirmReleaseOpen, setConfirmReleaseOpen] = useState(false);
    const [releasing, setReleasing] = useState(false);
    const [disputeOpen, setDisputeOpen] = useState(false);
    const [disputeReason, setDisputeReason] = useState('Non-Delivery');
    const [disputeCategory, setDisputeCategory] = useState('Deliverable Dispute');
    const [disputePriority, setDisputePriority] = useState('normal');
    const [disputeDesc, setDisputeDesc] = useState('');
    const [disputeFiles, setDisputeFiles] = useState([]);
    const [submittingDispute, setSubmittingDispute] = useState(false);

    // Live Dispute Thread State
    const [dealDisputes, setDealDisputes] = useState([]);
    const [disputeReplyText, setDisputeReplyText] = useState('');
    const [disputeReplyFiles, setDisputeReplyFiles] = useState([]);
    const [sendingDisputeReply, setSendingDisputeReply] = useState(false);
    const [disputePreviewFile, setDisputePreviewFile] = useState(null);
    const disputeReplyInputRef = useRef(null);

    const fetchDeals = async () => {
        try {
            const data = await dealsApi.getAll();
            if (data.success && Array.isArray(data.deals)) {
                setDeals(data.deals);
                const urlDealId = typeof window !== 'undefined'
                    ? Number(new URLSearchParams(window.location.search).get('deal'))
                    : 0;
                if (selectedDeal) {
                    const fresh = data.deals.find((d) => d.id === selectedDeal.id);
                    if (fresh) setSelectedDeal(fresh);
                } else if (urlDealId) {
                    const target = data.deals.find((d) => d.id === urlDealId);
                    if (target) setSelectedDeal(target);
                    else if (data.deals.length > 0) setSelectedDeal(data.deals[0]);
                } else if (data.deals.length > 0) {
                    setSelectedDeal(data.deals[0]);
                }
            }
        } catch (e) {
            console.error('Error fetching deals:', e);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchDeals();
        const interval = setInterval(fetchDeals, 8000);
        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [selectedDeal?.workspace?.messages]);

    const fetchDealDisputes = async (dealId) => {
        if (!dealId) {
            setDealDisputes([]);
            return;
        }
        try {
            const res = await dealsApi.getDisputes(dealId);
            if (res?.success && Array.isArray(res.reports)) {
                setDealDisputes(res.reports);
            }
        } catch (_) {
            setDealDisputes([]);
        }
    };

    useEffect(() => {
        if (selectedDeal?.id) {
            fetchDealDisputes(selectedDeal.id);
        } else {
            setDealDisputes([]);
        }
    }, [selectedDeal?.id, selectedDeal?.status]);

    const currentUserId = user?.id;
    const currentUserEmail = (user?.email || '').toLowerCase();

    // Determine status badge color
    const getStatusStyle = (status) => {
        switch (status) {
            case 'completed':
            case 'released':
                return { palette: 'green', label: 'Completed' };
            case 'funds_secured':
            case 'in_progress':
                return { palette: 'blue', label: 'Funds Secured' };
            case 'awaiting_acceptance':
                return { palette: 'orange', label: 'Awaiting Acceptance' };
            case 'buyer_review':
            case 'delivered':
                return { palette: 'purple', label: 'Work In Review' };
            case 'disputed':
                return { palette: 'red', label: 'In Dispute' };
            default:
                return { palette: 'gray', label: status || 'Pending' };
        }
    };

    // Filter deals
    const filteredDeals = deals.filter((d) => {
        if (!d) return false;
        const matchesSearch =
            (d.title || '').toLowerCase().includes(search.toLowerCase()) ||
            (d.deal_id || '').toLowerCase().includes(search.toLowerCase()) ||
            (d.counterparty_email || '').toLowerCase().includes(search.toLowerCase());

        if (!matchesSearch) return false;
        if (filter === 'all') return true;
        if (filter === 'active') return ['funds_secured', 'in_progress', 'buyer_review', 'delivered'].includes(d.status);
        if (filter === 'awaiting') return d.status === 'awaiting_acceptance';
        if (filter === 'completed') return ['completed', 'released'].includes(d.status);
        if (filter === 'disputed') return d.status === 'disputed';
        return true;
    });

    const isInitiator = selectedDeal?.initiator_id === currentUserId;
    const isBuyer = selectedDeal
        ? (selectedDeal.initiator_role === 'buyer'
            ? isInitiator
            : !isInitiator)
        : false;

    // Actions
    const handleAccept = async () => {
        if (!selectedDeal) return;
        try {
            const data = await dealsApi.accept(selectedDeal.id);
            if (data.success) {
                toaster.create({ title: 'Deal Accepted!', description: 'Escrow terms confirmed.', type: 'success' });
                refreshUser();
                fetchDeals();
            } else {
                toaster.create({ title: 'Error', description: data.message || 'Could not accept deal.', type: 'error' });
            }
        } catch (e) {
            toaster.create({ title: 'Error', description: e.message, type: 'error' });
        }
    };

    const handleDecline = async () => {
        if (!selectedDeal || !window.confirm('Are you sure you want to decline this escrow agreement?')) return;
        try {
            const data = await dealsApi.decline(selectedDeal.id);
            if (data.success) {
                toaster.create({ title: 'Deal Declined', description: 'Escrow refunded to buyer.', type: 'info' });
                refreshUser();
                fetchDeals();
            }
        } catch (e) {
            toaster.create({ title: 'Error', description: e.message, type: 'error' });
        }
    };

    const handleRelease = async () => {
        if (!selectedDeal) return;
        setReleasing(true);
        try {
            const data = await dealsApi.release(selectedDeal.id);
            if (data.success) {
                toaster.create({
                    title: 'Escrow Released!',
                    description: 'Funds successfully credited to seller wallet.',
                    type: 'success',
                });
                setConfirmReleaseOpen(false);
                refreshUser();
                fetchDeals();
                setReviewModalOpen(true);
            } else {
                toaster.create({ title: 'Release Failed', description: data.message || 'Could not release escrow.', type: 'error' });
            }
        } catch (e) {
            toaster.create({ title: 'Error', description: e.message, type: 'error' });
        } finally {
            setReleasing(false);
        }
    };

    const handleSubmitWork = async (e) => {
        e.preventDefault();
        if (!selectedDeal) return;

        setUploadingWork(true);
        try {
            const formData = new FormData();
            formData.append('notes', deliverableNotes);
            if (deliverableFile) formData.append('deliverable', deliverableFile);

            const data = await dealsApi.submitWork(selectedDeal.id, formData);
            if (data.success) {
                toaster.create({ title: 'Deliverables Submitted!', description: 'Buyer notified for inspection.', type: 'success' });
                setDeliverableNotes('');
                setDeliverableFile(null);
                fetchDeals();
            }
        } catch (e) {
            toaster.create({ title: 'Upload Failed', description: e.message, type: 'error' });
        } finally {
            setUploadingWork(false);
        }
    };

    const handleReviewSubmission = async (decision) => {
        if (!selectedDeal) return;
        try {
            const data = await dealsApi.reviewSubmission(selectedDeal.id, decision);
            if (data.success) {
                toaster.create({
                    title: decision === 'approved' ? 'Submission Approved!' : 'Revision Requested',
                    description: decision === 'approved' ? 'You may now release escrow funds.' : 'Seller notified.',
                    type: decision === 'approved' ? 'success' : 'warning',
                });
                fetchDeals();
            }
        } catch (e) {
            toaster.create({ title: 'Error', description: e.message, type: 'error' });
        }
    };

    const handleSendMessage = async (e) => {
        e.preventDefault();
        if (!selectedDeal || !messageText.trim()) return;

        setSendingMsg(true);
        try {
            const data = await dealsApi.sendMessage(selectedDeal.id, messageText.trim());
            if (data.success) {
                setMessageText('');
                fetchDeals();
            }
        } catch (e) {
            toaster.create({ title: 'Message Error', description: e.message, type: 'error' });
        } finally {
            setSendingMsg(false);
        }
    };

    const handleReportDispute = async (e) => {
        e.preventDefault();
        if (!selectedDeal) return;

        setSubmittingDispute(true);
        try {
            const fd = new FormData();
            fd.append('reason', disputeReason);
            fd.append('category', disputeCategory);
            fd.append('priority', disputePriority);
            fd.append('description', disputeDesc.trim());
            disputeFiles.forEach((f) => fd.append('attachments[]', f));

            const data = await dealsApi.reportDispute(selectedDeal.id, fd);
            if (data.success) {
                toaster.create({
                    title: 'Dispute Filed',
                    description: 'MigratePay arbitration team has been notified and your evidence was recorded.',
                    type: 'warning',
                });
                setDisputeOpen(false);
                setDisputeDesc('');
                setDisputeFiles([]);
                await fetchDeals();
                await fetchDealDisputes(selectedDeal.id);
            }
        } catch (err) {
            toaster.create({ title: 'Error', description: err?.response?.data?.message || err.message, type: 'error' });
        } finally {
            setSubmittingDispute(false);
        }
    };

    const handleReplyDispute = async (e, reportId) => {
        e.preventDefault();
        if (!selectedDeal || !reportId || (!disputeReplyText.trim() && disputeReplyFiles.length === 0)) return;
        setSendingDisputeReply(true);
        try {
            const fd = new FormData();
            fd.append('message', disputeReplyText.trim() || 'Uploaded evidence attachment');
            disputeReplyFiles.forEach((f) => fd.append('attachments[]', f));
            const res = await dealsApi.replyDispute(selectedDeal.id, reportId, fd);
            if (res?.success) {
                setDisputeReplyText('');
                setDisputeReplyFiles([]);
                toaster.create({ title: 'Evidence & Message Sent', type: 'success' });
                await fetchDealDisputes(selectedDeal.id);
            }
        } catch (err) {
            toaster.create({ title: 'Reply Failed', description: err?.response?.data?.message || err.message, type: 'error' });
        } finally {
            setSendingDisputeReply(false);
        }
    };

    return (
        <Box>
            <PageHeader
                title="MigratePay Deals Workspace"
                subtitle="Track milestones, inspect deliverables, release payments, and resolve disputes."
                actions={
                    <Button
                        size="sm"
                        bg="#1769FF"
                        color="white"
                        _hover={{ bg: '#1358D8' }}
                        borderRadius="lg"
                        onClick={() => onNavigate?.('CreateDeal')}
                    >
                        <PlusIcon size={16} style={{ marginRight: '6px' }} />
                        New MigratePay Deal
                    </Button>
                }
            />

            {/* Filter Tabs */}
            <Flex gap={2} mb={6} wrap="wrap">
                {[
                    { id: 'all', label: 'All Deals' },
                    { id: 'active', label: 'Active / In Progress' },
                    { id: 'awaiting', label: 'Awaiting Acceptance' },
                    { id: 'completed', label: 'Completed' },
                    { id: 'disputed', label: 'Disputed' },
                ].map((t) => (
                    <Button
                        key={t.id}
                        size="xs"
                        variant={filter === t.id ? 'solid' : 'outline'}
                        bg={filter === t.id ? '#002147' : 'white'}
                        color={filter === t.id ? 'white' : 'gray.700'}
                        borderColor={filter === t.id ? '#002147' : 'gray.200'}
                        borderRadius="lg"
                        px={3}
                        onClick={() => setFilter(t.id)}
                    >
                        {t.label}
                    </Button>
                ))}
            </Flex>

            {loading ? (
                <Flex justify="center" align="center" minH="300px">
                    <Spinner size="lg" color="#1769FF" />
                </Flex>
            ) : deals.length === 0 ? (
                <EmptyState
                    icon={DealsIcon}
                    title="No MigratePay agreements found"
                    description="You have not participated in any MigratePay deals yet. Initiate a new agreement to safely transact."
                    actionLabel="Initiate MigratePay Deal"
                    onAction={() => onNavigate?.('CreateDeal')}
                    minH="320px"
                />
            ) : (
                <Grid templateColumns={{ base: '1fr', lg: '1fr 2fr' }} gap={6} minH="600px">
                    {/* Left: Deals List */}
                    <DashboardCard title={`Deals (${filteredDeals.length})`} p={{ base: 3, md: 4 }}>
                        <Box mb={3}>
                            <input
                                type="text"
                                placeholder="Search by title, ID, or email..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                style={{
                                    width: '100%',
                                    padding: '8px 12px',
                                    borderRadius: '8px',
                                    border: '1px solid #E2E8F0',
                                    fontSize: '12px',
                                    outline: 'none',
                                }}
                            />
                        </Box>

                        <VStack gap={2} align="stretch" maxH="540px" overflowY="auto">
                            {filteredDeals.map((d) => {
                                const st = getStatusStyle(d.status);
                                const isSelected = selectedDeal?.id === d.id;

                                return (
                                    <Box
                                        key={d.id}
                                        p={3}
                                        borderRadius="xl"
                                        borderWidth="1px"
                                        borderColor={isSelected ? '#1769FF' : 'gray.200'}
                                        bg={isSelected ? '#EEF6FF' : 'white'}
                                        cursor="pointer"
                                        transition="all 0.15s"
                                        _hover={{ borderColor: '#1769FF', shadow: 'xs' }}
                                        onClick={() => setSelectedDeal(d)}
                                    >
                                        <Flex justify="space-between" align="flex-start" mb={1}>
                                            <Text fontSize="xs" fontWeight="700" color="#0A1128" truncate maxW="160px">
                                                {d.title}
                                            </Text>
                                            <Badge colorPalette={st.palette} variant="subtle" fontSize="3xs" px={1.5} borderRadius="sm">
                                                {st.label}
                                            </Badge>
                                        </Flex>
                                        <Flex justify="space-between" align="center" fontSize="2xs" color="gray.500">
                                            <Text fontFamily="mono" fontWeight="600">
                                                #{d.deal_id || d.id}
                                            </Text>
                                            <Text fontWeight="800" color="#006A4E">
                                                {authService.formatCurrency(d.amount, currency)}
                                            </Text>
                                        </Flex>
                                    </Box>
                                );
                            })}
                        </VStack>
                    </DashboardCard>

                    {/* Right: Deal Workspace Details */}
                    {selectedDeal ? (
                        <VStack gap={6} align="stretch">
                            {/* Deal Overview Card */}
                            <DashboardCard
                                title={selectedDeal.title}
                                subtitle={`Deal ID: #${selectedDeal.deal_id || selectedDeal.id} • Created on ${new Date(selectedDeal.created_at).toLocaleDateString()}`}
                                headerRight={
                                    <HStack gap={2}>
                                        <Button
                                            size="xs"
                                            variant="outline"
                                            borderColor="#BFDBFE"
                                            color="#1769FF"
                                            borderRadius="md"
                                            onClick={() => {
                                                if (typeof window !== 'undefined') {
                                                    window.history.pushState({ navId: 'Messages' }, '', `/dashboard/connect?deal=${selectedDeal.id}`);
                                                }
                                                onNavigate?.('Messages');
                                            }}
                                        >
                                            <ChatIcon size={13} style={{ marginRight: '5px' }} />
                                            Open in Connect
                                        </Button>
                                        <Badge
                                            colorPalette={getStatusStyle(selectedDeal.status).palette}
                                            variant="subtle"
                                            fontSize="xs"
                                            px={2.5}
                                            py={1}
                                            borderRadius="md"
                                        >
                                            {getStatusStyle(selectedDeal.status).label}
                                        </Badge>
                                    </HStack>
                                }
                            >
                                <Grid templateColumns={{ base: 'repeat(2, 1fr)', sm: 'repeat(4, 1fr)' }} gap={4} p={3} bg="gray.50" borderRadius="xl" mb={4}>
                                    <Box>
                                        <Text fontSize="3xs" fontWeight="700" color="gray.500" textTransform="uppercase">Your Role</Text>
                                        <Text fontSize="xs" fontWeight="800" color="#0A1128">{isBuyer ? 'Buyer (Depositor)' : 'Seller (Provider)'}</Text>
                                    </Box>
                                    <Box>
                                        <Text fontSize="3xs" fontWeight="700" color="gray.500" textTransform="uppercase">Deal Value</Text>
                                        <Text fontSize="xs" fontWeight="800" color="#0A1128">{authService.formatCurrency(selectedDeal.amount, currency)}</Text>
                                    </Box>
                                    <Box>
                                        <Text fontSize="3xs" fontWeight="700" color="gray.500" textTransform="uppercase">Escrow Fee</Text>
                                        <Text fontSize="xs" fontWeight="800" color="#1769FF">{authService.formatCurrency(selectedDeal.charge_total || 0, currency)}</Text>
                                    </Box>
                                    <Box>
                                        <Text fontSize="3xs" fontWeight="700" color="gray.500" textTransform="uppercase">Counterparty</Text>
                                        <Text fontSize="xs" fontWeight="700" color="#0A1128" truncate>{selectedDeal.counterparty_email}</Text>
                                    </Box>
                                </Grid>

                                {selectedDeal.description && (
                                    <Box mb={4} p={3} bg="white" borderWidth="1px" borderColor="gray.100" borderRadius="lg">
                                        <Text fontSize="2xs" fontWeight="700" color="gray.500" textTransform="uppercase" mb={1}>
                                            Agreed Deliverable Terms
                                        </Text>
                                        <Text fontSize="xs" color="gray.700">
                                            {selectedDeal.description}
                                        </Text>
                                    </Box>
                                )}

                                {/* Dynamic Action Controls */}
                                <Box p={4} bg="blue.50" borderRadius="xl" borderWidth="1px" borderColor="blue.100">
                                    <Text fontSize="xs" fontWeight="800" color="#002147" mb={2}>
                                        Escrow Milestone Actions
                                    </Text>

                                    {/* 1. Awaiting Acceptance Actions */}
                                    {selectedDeal.status === 'awaiting_acceptance' && (
                                        <Box>
                                            {selectedDeal.counterparty_email?.toLowerCase() === currentUserEmail ? (
                                                <HStack gap={3}>
                                                    <Button size="sm" bg="#006A4E" color="white" _hover={{ bg: '#00503A' }} onClick={handleAccept}>
                                                        Accept & Confirm Deal
                                                    </Button>
                                                    <Button size="sm" variant="outline" colorPalette="red" onClick={handleDecline}>
                                                        Decline Invitation
                                                    </Button>
                                                </HStack>
                                            ) : (
                                                <Text fontSize="xs" color="gray.600">
                                                    Waiting for counterparty (<strong>{selectedDeal.counterparty_email}</strong>) to accept the terms.
                                                </Text>
                                            )}
                                        </Box>
                                    )}

                                    {/* 2. Funds Secured / Work In Progress Actions */}
                                    {['funds_secured', 'in_progress'].includes(selectedDeal.status) && (
                                        <Box>
                                            {!isBuyer ? (
                                                <form onSubmit={handleSubmitWork}>
                                                    <VStack gap={2} align="stretch">
                                                        <Text fontSize="2xs" color="gray.600">
                                                            Submit completed deliverables or file proof for buyer inspection:
                                                        </Text>
                                                        <textarea
                                                            rows={2}
                                                            placeholder="Deliverable description or download credentials..."
                                                            value={deliverableNotes}
                                                            onChange={(e) => setDeliverableNotes(e.target.value)}
                                                            style={{
                                                                width: '100%',
                                                                padding: '8px 12px',
                                                                borderRadius: '8px',
                                                                border: '1px solid #CBD5E1',
                                                                fontSize: '12px',
                                                                background: 'white',
                                                            }}
                                                        />
                                                        <input
                                                            type="file"
                                                            onChange={(e) => setDeliverableFile(e.target.files[0])}
                                                            style={{ fontSize: '12px' }}
                                                        />
                                                        <Button size="sm" bg="#1769FF" color="white" type="submit" loading={uploadingWork} alignSelf="flex-start">
                                                            Submit Work for Review
                                                        </Button>
                                                    </VStack>
                                                </form>
                                            ) : (
                                                <Text fontSize="xs" color="gray.600">
                                                    Seller is executing the work. Once they submit the deliverables, you will inspect them here.
                                                </Text>
                                            )}
                                            <Flex justify="flex-end" mt={2}>
                                                <Button size="xs" variant="ghost" color="red.600" onClick={() => setDisputeOpen(true)}>
                                                    File Dispute / Report Issue
                                                </Button>
                                            </Flex>
                                        </Box>
                                    )}

                                    {/* 3. Deliverables In Review Actions */}
                                    {['buyer_review', 'delivered'].includes(selectedDeal.status) && (
                                        <Box>
                                            {isBuyer ? (
                                                <VStack gap={3} align="stretch">
                                                    <Text fontSize="xs" color="gray.700">
                                                        Seller has submitted work for your review. Please inspect and decide:
                                                    </Text>
                                                    <HStack gap={3}>
                                                        <Button size="sm" bg="#006A4E" color="white" onClick={() => setConfirmReleaseOpen(true)}>
                                                            Approve & Release Payment
                                                        </Button>
                                                        <Button size="sm" variant="outline" onClick={() => handleReviewSubmission('revision')}>
                                                            Request Revision
                                                        </Button>
                                                        <Button size="sm" variant="ghost" color="red.600" onClick={() => setDisputeOpen(true)}>
                                                            File Dispute
                                                        </Button>
                                                    </HStack>
                                                </VStack>
                                            ) : (
                                                <Text fontSize="xs" color="gray.600">
                                                    Your deliverables are under review by the buyer.
                                                </Text>
                                            )}
                                        </Box>
                                    )}

                                    {/* 4. Completed / Released */}
                                    {['completed', 'released'].includes(selectedDeal.status) && (
                                        <HStack justify="space-between" align="center">
                                            <HStack gap={2} color="#006A4E">
                                                <CheckCircleIcon size={18} color="#006A4E" />
                                                <Text fontSize="xs" fontWeight="700">
                                                    Deal completed and funds released from escrow.
                                                </Text>
                                            </HStack>
                                            <Button size="xs" variant="outline" onClick={() => setReviewModalOpen(true)}>
                                                Rate Experience
                                            </Button>
                                        </HStack>
                                    )}
                                </Box>
                            </DashboardCard>

                            {/* Active Dispute Arbitration & Evidence Thread */}
                            {dealDisputes.length > 0 && (() => {
                                const activeDispute = dealDisputes[0];
                                const msgs = Array.isArray(activeDispute.formatted_messages)
                                    ? activeDispute.formatted_messages
                                    : (Array.isArray(activeDispute.messages) ? activeDispute.messages : []);
                                return (
                                    <DashboardCard
                                        title={`Dispute Resolution Case #DSP-${String(activeDispute.id).padStart(4, '0')}`}
                                        subtitle={`${activeDispute.reason} • ${activeDispute.category || 'Dispute Arbitration'}`}
                                        headerRight={<StatusPill status={activeDispute.status} />}
                                    >
                                        <VStack align="stretch" gap={3}>
                                            <Box
                                                p={3}
                                                borderRadius="xl"
                                                bg="#FEF3F2"
                                                borderWidth="1px"
                                                borderColor="#FECDCA"
                                                fontSize="xs"
                                                color="#912018"
                                            >
                                                <HStack gap={1.5} mb={1}>
                                                    <AlertTriangleIcon size={14} color="#F04438" />
                                                    <Text fontWeight="800">Reported Claim ({formatDateTime(activeDispute.created_at)})</Text>
                                                </HStack>
                                                <Text>{activeDispute.description || 'Dispute opened for escrow review.'}</Text>
                                            </Box>

                                            {activeDispute.resolution_note && (
                                                <Box p={3} borderRadius="xl" bg="#ECFDF3" borderWidth="1px" borderColor="#ABEFC6" fontSize="xs" color="#027A48">
                                                    <Text fontWeight="800">Official Arbitration Outcome</Text>
                                                    <Text mt={0.5}>{activeDispute.resolution_note}</Text>
                                                </Box>
                                            )}

                                            <Box maxH="280px" overflowY="auto" p={3} bg="#F8FAFC" borderRadius="xl" borderWidth="1px" borderColor="#E2E8F0">
                                                <VStack align="stretch" gap={2.5}>
                                                    {msgs.length === 0 ? (
                                                        <Text fontSize="xs" color="gray.500" textAlign="center" py={4}>
                                                            Awaiting arbitrator review. Upload screenshots or reply below.
                                                        </Text>
                                                    ) : (
                                                        msgs.map((m) => {
                                                            const isMine = m.sender_id === currentUserId;
                                                            const isAdmin = ['admin', 'staff'].includes(String(m.sender_role || '').toLowerCase());
                                                            const atts = Array.isArray(m.attachments) ? m.attachments : [];
                                                            return (
                                                                <Flex key={m.id} direction="column" align={isMine ? 'flex-end' : 'flex-start'}>
                                                                    <HStack gap={1.5} mb={0.5}>
                                                                        <Text fontSize="10.5px" fontWeight="800" color="#344054">
                                                                            {isAdmin ? 'MigratePay Admin' : isMine ? 'You' : (m.sender_name || m.sender?.name || m.sender_role)}
                                                                        </Text>
                                                                        <Text fontSize="10px" color="#98A2B3">{formatDateTime(m.created_at)}</Text>
                                                                    </HStack>
                                                                    <Box
                                                                        maxW="85%"
                                                                        px={3}
                                                                        py={2}
                                                                        borderRadius="xl"
                                                                        bg={isAdmin ? '#071B3A' : isMine ? '#EFF6FF' : 'white'}
                                                                        color={isAdmin ? 'white' : '#101828'}
                                                                        borderWidth={isAdmin ? '0px' : '1px'}
                                                                        borderColor="#E2E8F0"
                                                                        fontSize="xs"
                                                                    >
                                                                        <Text whiteSpace="pre-wrap">{m.message}</Text>
                                                                        {atts.map((att, idx) => {
                                                                            const url = att.url || `/api/private/stream/dispute_attachment/${m.id}?index=${idx}`;
                                                                            const dlUrl = att.download_url || `${url}${url.includes('?') ? '&' : '?'}download=1`;
                                                                            const attName = att.original_name || att.name || 'Evidence';
                                                                            const isImg = String(att.mime_type || att.mime || '').startsWith('image/');
                                                                            return (
                                                                                <Flex key={idx} mt={2} p={1.5} bg={isAdmin ? 'whiteAlpha.200' : '#F8FAFC'} borderRadius="lg" justify="space-between" align="center" gap={2}>
                                                                                    <HStack gap={1.5} minW={0}>
                                                                                        <PaperclipIcon size={11} />
                                                                                        <Text fontSize="11px" fontWeight="700" isTruncated>{attName}</Text>
                                                                                    </HStack>
                                                                                    <HStack gap={1}>
                                                                                        {isImg && (
                                                                                            <Button size="xs" variant="ghost" h="20px" px={1} color="currentColor" onClick={() => setDisputePreviewFile({ url, name: attName })}>
                                                                                                <EyeIcon size={12} />
                                                                                            </Button>
                                                                                        )}
                                                                                        <Button as="a" href={dlUrl} size="xs" variant="ghost" h="20px" px={1} color="currentColor">
                                                                                            <DownloadIcon size={12} />
                                                                                        </Button>
                                                                                    </HStack>
                                                                                </Flex>
                                                                            );
                                                                        })}
                                                                    </Box>
                                                                </Flex>
                                                            );
                                                        })
                                                    )}
                                                </VStack>
                                            </Box>

                                            {!['resolved', 'closed'].includes(String(activeDispute.status || '').toLowerCase()) && (
                                                <form onSubmit={(e) => handleReplyDispute(e, activeDispute.id)}>
                                                    <VStack align="stretch" gap={2}>
                                                        {disputeReplyFiles.length > 0 && (
                                                            <Flex gap={1.5} flexWrap="wrap">
                                                                {disputeReplyFiles.map((f, i) => (
                                                                    <HStack key={i} bg="#F8FAFC" borderWidth="1px" borderColor="#CBD5E1" borderRadius="md" px={2} py={0.5} fontSize="11px">
                                                                        <Text maxW="140px" isTruncated>{f.name}</Text>
                                                                        <Box as="button" type="button" onClick={() => setDisputeReplyFiles((p) => p.filter((_, idx) => idx !== i))}>
                                                                            <CloseIcon size={11} />
                                                                        </Box>
                                                                    </HStack>
                                                                ))}
                                                            </Flex>
                                                        )}
                                                        <HStack gap={2}>
                                                            <input
                                                                ref={disputeReplyInputRef}
                                                                type="file"
                                                                multiple
                                                                accept=".jpg,.jpeg,.png,.webp,.pdf,.txt,.doc,.docx"
                                                                style={{ display: 'none' }}
                                                                onChange={(e) => {
                                                                    const fs = Array.from(e.target.files || []);
                                                                    if (fs.length) setDisputeReplyFiles((p) => [...p, ...fs].slice(0, 5));
                                                                    e.target.value = '';
                                                                }}
                                                            />
                                                            <Button
                                                                type="button"
                                                                size="sm"
                                                                variant="outline"
                                                                onClick={() => disputeReplyInputRef.current?.click()}
                                                                aria-label="Attach dispute evidence"
                                                            >
                                                                <PaperclipIcon size={14} />
                                                            </Button>
                                                            <input
                                                                type="text"
                                                                value={disputeReplyText}
                                                                onChange={(e) => setDisputeReplyText(e.target.value)}
                                                                placeholder="Respond to dispute arbitrator or add evidence..."
                                                                style={{ flex: 1, padding: '8px 12px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '12.5px' }}
                                                            />
                                                            <Button size="sm" bg="#155EEF" color="white" type="submit" isLoading={sendingDisputeReply} leftIcon={<SendIcon size={13} />}>
                                                                Send
                                                            </Button>
                                                        </HStack>
                                                    </VStack>
                                                </form>
                                            )}
                                        </VStack>
                                    </DashboardCard>
                                );
                            })()}

                            {/* In-Deal Discussion & Messaging */}
                            <DashboardCard title="Deal Negotiation & Communication" subtitle="All messages are recorded for escrow audit protection.">
                                <Box
                                    maxH="280px"
                                    minH="160px"
                                    overflowY="auto"
                                    p={3}
                                    bg="gray.50"
                                    borderRadius="xl"
                                    borderWidth="1px"
                                    borderColor="gray.200"
                                    mb={3}
                                >
                                    {(!selectedDeal.workspace?.messages || selectedDeal.workspace.messages.length === 0) ? (
                                        <Flex justify="center" align="center" h="140px">
                                            <Text fontSize="xs" color="gray.400" fontStyle="italic">
                                                No discussion records yet. Send a message to coordinate.
                                            </Text>
                                        </Flex>
                                    ) : (
                                        <VStack gap={2} align="stretch">
                                            {selectedDeal.workspace.messages.map((m, idx) => {
                                                const isMe = m.sender_id === currentUserId;
                                                return (
                                                    <Box
                                                        key={idx}
                                                        alignSelf={isMe ? 'flex-end' : 'flex-start'}
                                                        maxW="75%"
                                                        bg={isMe ? '#002147' : 'white'}
                                                        color={isMe ? 'white' : '#0A1128'}
                                                        p={2.5}
                                                        borderRadius="xl"
                                                        shadow="xs"
                                                        borderWidth={isMe ? '0px' : '1px'}
                                                        borderColor="gray.200"
                                                    >
                                                        <Text fontSize="xs">{m.text}</Text>
                                                        <Text fontSize="3xs" opacity={0.7} mt={0.5} textAlign="right">
                                                            {m.created_at ? new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                                                        </Text>
                                                    </Box>
                                                );
                                            })}
                                            <div ref={chatEndRef} />
                                        </VStack>
                                    )}
                                </Box>

                                <form onSubmit={handleSendMessage}>
                                    <HStack gap={2}>
                                        <input
                                            type="text"
                                            value={messageText}
                                            onChange={(e) => setMessageText(e.target.value)}
                                            placeholder="Write message to counterparty..."
                                            style={{
                                                flex: 1,
                                                padding: '9px 14px',
                                                borderRadius: '8px',
                                                border: '1px solid #E2E8F0',
                                                fontSize: '13px',
                                                outline: 'none',
                                            }}
                                        />
                                        <Button size="sm" bg="#002147" color="white" type="submit" loading={sendingMsg}>
                                            Send
                                        </Button>
                                    </HStack>
                                </form>
                            </DashboardCard>
                        </VStack>
                    ) : null}
                </Grid>
            )}

            {/* Confirmation Dialog for Release */}
            <ConfirmationDialog
                open={confirmReleaseOpen}
                onOpenChange={(e) => setConfirmReleaseOpen(e.open)}
                title="Release Escrow Funds"
                description={`Are you sure you want to release ${authService.formatCurrency(selectedDeal?.amount, currency)} to the seller? This action is irreversible.`}
                confirmLabel="Release Payment"
                onConfirm={handleRelease}
                isLoading={releasing}
            />

            {/* Review Modal */}
            <ReviewModal
                deal={selectedDeal}
                open={reviewModalOpen}
                onOpenChange={(e) => setReviewModalOpen(e.open)}
                onSuccess={() => fetchDeals()}
            />

            {/* File Dispute Modal */}
            {disputeOpen && (
                <Box position="fixed" inset={0} bg="rgba(15, 23, 42, 0.58)" backdropFilter="blur(3px)" zIndex={1400} display="flex" alignItems="center" justifyContent="center" p={4}>
                    <Box bg="white" borderRadius="2xl" maxW="520px" w="100%" p={6} boxShadow="2xl">
                        <Flex justify="space-between" align="center" mb={4}>
                            <HStack gap={2}>
                                <AlertTriangleIcon size={18} color="#F04438" />
                                <Heading size="md" color="#101828">File Escrow Dispute</Heading>
                            </HStack>
                            <Button size="xs" variant="ghost" onClick={() => setDisputeOpen(false)}><CloseIcon size={14} /></Button>
                        </Flex>

                        <form onSubmit={handleReportDispute}>
                            <VStack gap={3.5} align="stretch">
                                <Box>
                                    <Text fontSize="xs" fontWeight="700" mb={1}>Dispute Reason *</Text>
                                    <select
                                        value={disputeReason}
                                        onChange={(e) => setDisputeReason(e.target.value)}
                                        style={{ width: '100%', padding: '8px 10px', border: '1px solid #D0D5DD', borderRadius: '10px', fontSize: '12.5px' }}
                                    >
                                        <option value="Non-Delivery">Non-Delivery of Agreed Work</option>
                                        <option value="Quality Mismatch">Quality / Specification Mismatch</option>
                                        <option value="Payment Hold Issue">Payment / Milestone Disagreement</option>
                                        <option value="Unresponsive Counterparty">Counterparty Unresponsive</option>
                                        <option value="Other">Other Escrow Issue</option>
                                    </select>
                                </Box>

                                <Grid templateColumns="1fr 1fr" gap={3}>
                                    <Box>
                                        <Text fontSize="xs" fontWeight="700" mb={1}>Category</Text>
                                        <select
                                            value={disputeCategory}
                                            onChange={(e) => setDisputeCategory(e.target.value)}
                                            style={{ width: '100%', padding: '8px 10px', border: '1px solid #D0D5DD', borderRadius: '10px', fontSize: '12.5px' }}
                                        >
                                            <option value="Deliverable Dispute">Deliverable Dispute</option>
                                            <option value="Escrow Settlement">Escrow Settlement</option>
                                            <option value="Fraud / Misrepresentation">Fraud / Misrepresentation</option>
                                            <option value="Terms Violation">Terms Violation</option>
                                        </select>
                                    </Box>
                                    <Box>
                                        <Text fontSize="xs" fontWeight="700" mb={1}>Urgency</Text>
                                        <select
                                            value={disputePriority}
                                            onChange={(e) => setDisputePriority(e.target.value)}
                                            style={{ width: '100%', padding: '8px 10px', border: '1px solid #D0D5DD', borderRadius: '10px', fontSize: '12.5px' }}
                                        >
                                            <option value="normal">Normal</option>
                                            <option value="high">High</option>
                                            <option value="urgent">Urgent</option>
                                        </select>
                                    </Box>
                                </Grid>

                                <Box>
                                    <Text fontSize="xs" fontWeight="700" mb={1}>Detailed Explanation *</Text>
                                    <textarea
                                        rows={4}
                                        value={disputeDesc}
                                        onChange={(e) => setDisputeDesc(e.target.value)}
                                        placeholder="Describe the issue clearly for MigratePay Arbitration staff..."
                                        style={{ width: '100%', padding: '9px 12px', border: '1px solid #D0D5DD', borderRadius: '10px', fontSize: '13px', fontFamily: 'inherit' }}
                                        required
                                    />
                                </Box>

                                <Box>
                                    <Text fontSize="xs" fontWeight="700" mb={1}>Supporting Evidence (Images / PDFs)</Text>
                                    <input
                                        type="file"
                                        multiple
                                        accept=".jpg,.jpeg,.png,.webp,.pdf,.txt,.doc,.docx"
                                        onChange={(e) => setDisputeFiles(Array.from(e.target.files || []).slice(0, 5))}
                                        style={{ fontSize: '12px' }}
                                    />
                                </Box>

                                <HStack justify="flex-end" gap={2} mt={2}>
                                    <Button size="sm" variant="outline" onClick={() => setDisputeOpen(false)}>Cancel</Button>
                                    <Button size="sm" bg="#F04438" color="white" type="submit" isLoading={submittingDispute}>
                                        Submit Dispute
                                    </Button>
                                </HStack>
                            </VStack>
                        </form>
                    </Box>
                </Box>
            )}

            {/* Dispute Image Preview Lightbox */}
            {disputePreviewFile && (
                <Box position="fixed" inset={0} bg="rgba(15, 23, 42, 0.8)" zIndex={1500} display="flex" alignItems="center" justifyContent="center" p={4} onClick={() => setDisputePreviewFile(null)}>
                    <Box bg="white" borderRadius="2xl" p={4} maxW="760px" w="100%" onClick={(e) => e.stopPropagation()}>
                        <Flex justify="space-between" align="center" mb={3}>
                            <Text fontSize="sm" fontWeight="800">{disputePreviewFile.name}</Text>
                            <Button size="xs" variant="ghost" onClick={() => setDisputePreviewFile(null)}><CloseIcon size={15} /></Button>
                        </Flex>
                        <Flex justify="center" bg="#F8FAFC" borderRadius="xl" p={2}>
                            <img src={disputePreviewFile.url} alt={disputePreviewFile.name} style={{ maxHeight: '72vh', borderRadius: '8px' }} />
                        </Flex>
                    </Box>
                </Box>
            )}
        </Box>
    );
};

export default ProjectManagementModule;

