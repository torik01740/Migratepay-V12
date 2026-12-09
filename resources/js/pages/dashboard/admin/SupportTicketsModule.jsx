import React, { useState, useEffect, useCallback, useRef } from 'react';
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
import { MigratePayDateRangePicker } from '../../../components/common/MigratePayCalendar';
import {
    AdminKpiCard,
    StatusPill,
    UserAvatarBadge,
    formatDateTime,
    formatRelativeTime,
    exportRowsToCsv,
} from '../../../components/admin/AdminUiPrimitives';
import {
    InboxIcon,
    ChatIcon,
    ClockIcon,
    CheckCircleIcon,
    StarIcon,
    DownloadIcon,
    PlusIcon,
    SearchIcon,
    RefreshIcon,
    PaperclipIcon,
    SendIcon,
    LockIcon,
    EyeIcon,
    CloseIcon,
    FileIcon,
    ExternalLinkIcon,
} from '../../../components/common/Icons';

const STATUS_OPTIONS = [
    'Open',
    'In Progress',
    'Waiting for User',
    'Waiting for Support',
    'Resolved',
    'Closed',
];

const PRIORITY_OPTIONS = ['Urgent', 'High', 'Normal', 'Low'];

export const SupportTicketsModule = ({ onNavigate = null }) => {
    const [summary, setSummary] = useState({
        total: 0,
        open: 0,
        in_progress: 0,
        resolved: 0,
        avg_response_formatted: '—',
    });
    const [tickets, setTickets] = useState([]);
    const [agents, setAgents] = useState([]);
    const [categories, setCategories] = useState([]);
    const [pagination, setPagination] = useState({ total: 0, per_page: 10, current_page: 1, last_page: 1 });
    const [loading, setLoading] = useState(true);

    // Filters
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [priorityFilter, setPriorityFilter] = useState('all');
    const [categoryFilter, setCategoryFilter] = useState('all');
    const [agentFilter, setAgentFilter] = useState('all');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [datePreset, setDatePreset] = useState('custom');
    const [page, setPage] = useState(1);

    // Active Selected Ticket + Conversation Composer
    const [selectedTicketId, setSelectedTicketId] = useState(null);
    const [replyText, setReplyText] = useState('');
    const [isInternalNote, setIsInternalNote] = useState(false);
    const [attachments, setAttachments] = useState([]);
    const [sending, setSending] = useState(false);
    const [updatingTicket, setUpdatingTicket] = useState(false);
    const [previewAttachment, setPreviewAttachment] = useState(null);

    // New Ticket Modal
    const [newModalOpen, setNewModalOpen] = useState(false);
    const [userOptions, setUserOptions] = useState([]);
    const [creatingTicket, setCreatingTicket] = useState(false);
    const [newTicketForm, setNewTicketForm] = useState({
        target_user_id: '',
        subject: '',
        category: 'Payments',
        priority: 'Normal',
        assigned_to: '',
        message: '',
    });

    const fileInputRef = useRef(null);
    const composerRef = useRef(null);
    const conversationEndRef = useRef(null);

    const fetchQueue = useCallback(async (silent = false) => {
        if (!silent) setLoading(true);
        try {
            const res = await adminApi.getSupportQueue({
                search: search.trim() || undefined,
                status: statusFilter,
                priority: priorityFilter,
                category: categoryFilter,
                assigned_to: agentFilter,
                date_from: dateFrom || undefined,
                date_to: dateTo || undefined,
                page,
                per_page: 10,
            });
            if (res?.success) {
                const list = Array.isArray(res.tickets) ? res.tickets : [];
                setSummary(res.summary || {});
                setTickets(list);
                setAgents(Array.isArray(res.agents) ? res.agents : []);
                setCategories(Array.isArray(res.categories) ? res.categories : []);
                setPagination(res.pagination || { total: list.length, per_page: 10, current_page: 1, last_page: 1 });
                setSelectedTicketId((prev) => {
                    if (prev && list.some((t) => (t.db_id || t.id) === prev)) return prev;
                    return list[0]?.db_id || list[0]?.id || null;
                });
            }
        } catch (err) {
            if (!silent) {
                toaster.create({
                    title: 'Failed to Load Support Queue',
                    description: err?.response?.data?.message || 'Unable to retrieve support queue.',
                    type: 'error',
                });
            }
        } finally {
            if (!silent) setLoading(false);
        }
    }, [search, statusFilter, priorityFilter, categoryFilter, agentFilter, dateFrom, dateTo, page]);

    useEffect(() => {
        fetchQueue(false);
    }, [fetchQueue]);

    useEffect(() => {
        const timer = setInterval(() => fetchQueue(true), 8000);
        return () => clearInterval(timer);
    }, [fetchQueue]);

    const selectedTicket = tickets.find((t) => (t.db_id || t.id) === selectedTicketId) || null;

    const handleSelectTicket = async (ticket) => {
        const tId = ticket.db_id || ticket.id;
        setSelectedTicketId(tId);
        if (Number(ticket.unread_admin_count || 0) > 0) {
            try {
                await adminApi.markTicketRead(tId);
                setTickets((prev) => prev.map((t) => ((t.db_id || t.id) === tId ? { ...t, unread_admin_count: 0 } : t)));
            } catch (e) {
                // Non-fatal
            }
        }
    };

    const handleSendReply = async () => {
        if (!selectedTicket) return;
        const tId = selectedTicket.db_id || selectedTicket.id;
        if (!replyText.trim() && attachments.length === 0) return;
        setSending(true);
        try {
            const fd = new FormData();
            fd.append('message', replyText.trim() || 'Attached file');
            fd.append('is_internal_note', isInternalNote ? '1' : '0');
            attachments.forEach((f) => fd.append('attachments[]', f));

            const res = await adminApi.replyTicket(tId, fd);
            if (res?.success) {
                setReplyText('');
                setAttachments([]);
                setIsInternalNote(false);
                toaster.create({
                    title: isInternalNote ? 'Internal Staff Note Added' : 'Reply Sent to User',
                    type: 'success',
                });
                await fetchQueue(true);
                setTimeout(() => conversationEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
            }
        } catch (err) {
            toaster.create({
                title: 'Reply Failed',
                description: err?.response?.data?.message || 'Unable to post ticket response.',
                type: 'error',
            });
        } finally {
            setSending(false);
        }
    };

    const handleStatusChange = async (newStatus) => {
        if (!selectedTicket || newStatus === selectedTicket.status) return;
        const tId = selectedTicket.db_id || selectedTicket.id;
        setUpdatingTicket(true);
        try {
            const res = await adminApi.updateTicketStatus(tId, newStatus);
            if (res?.success) {
                toaster.create({ title: `Status Updated: ${newStatus}`, type: 'success' });
                await fetchQueue(true);
            }
        } catch (err) {
            toaster.create({ title: 'Status Change Failed', type: 'error' });
        } finally {
            setUpdatingTicket(false);
        }
    };

    const handlePriorityChange = async (newPriority) => {
        if (!selectedTicket || newPriority === selectedTicket.priority) return;
        const tId = selectedTicket.db_id || selectedTicket.id;
        setUpdatingTicket(true);
        try {
            const res = await adminApi.updateTicketPriority(tId, newPriority);
            if (res?.success) {
                toaster.create({ title: 'Ticket Priority Updated', type: 'success' });
                await fetchQueue(true);
            }
        } catch (err) {
            toaster.create({ title: 'Priority Update Failed', type: 'error' });
        } finally {
            setUpdatingTicket(false);
        }
    };

    const handleAssignAgent = async (agentId) => {
        if (!selectedTicket) return;
        const tId = selectedTicket.db_id || selectedTicket.id;
        setUpdatingTicket(true);
        try {
            const res = await adminApi.assignTicket(tId, agentId ? Number(agentId) : null);
            if (res?.success) {
                toaster.create({ title: 'Agent Assigned', type: 'success' });
                await fetchQueue(true);
            }
        } catch (err) {
            toaster.create({ title: 'Assignment Failed', type: 'error' });
        } finally {
            setUpdatingTicket(false);
        }
    };

    const openNewTicketModal = async () => {
        setNewModalOpen(true);
        try {
            const res = await adminApi.getUsers({ per_page: 50 });
            const uList = res?.users || res?.data || [];
            setUserOptions(Array.isArray(uList) ? uList : []);
        } catch (err) {
            setUserOptions([]);
        }
    };

    const handleCreateAdminTicket = async (e) => {
        e.preventDefault();
        if (!newTicketForm.target_user_id || !newTicketForm.subject.trim() || !newTicketForm.message.trim()) {
            toaster.create({ title: 'Select user, subject and opening message', type: 'warning' });
            return;
        }
        setCreatingTicket(true);
        try {
            const fd = new FormData();
            fd.append('target_user_id', newTicketForm.target_user_id);
            fd.append('subject', newTicketForm.subject.trim());
            fd.append('category', newTicketForm.category);
            fd.append('priority', newTicketForm.priority);
            if (newTicketForm.assigned_to) fd.append('assigned_to', newTicketForm.assigned_to);
            fd.append('message', newTicketForm.message.trim());

            const res = await adminApi.createAdminTicket(fd);
            if (res?.success) {
                toaster.create({ title: 'Support Ticket Created', type: 'success' });
                setNewModalOpen(false);
                setNewTicketForm({ target_user_id: '', subject: '', category: 'Payments', priority: 'Normal', assigned_to: '', message: '' });
                await fetchQueue(false);
                if (res.ticket?.db_id || res.ticket?.id) setSelectedTicketId(res.ticket.db_id || res.ticket.id);
            }
        } catch (err) {
            toaster.create({
                title: 'Ticket Creation Failed',
                description: err?.response?.data?.message || 'Unable to create ticket.',
                type: 'error',
            });
        } finally {
            setCreatingTicket(false);
        }
    };

    const handleExportQueue = () => {
        exportRowsToCsv(
            `migratepay-support-queue-${new Date().toISOString().slice(0, 10)}.csv`,
            ['Ticket ID', 'Subject', 'User', 'Email', 'Category', 'Priority', 'Status', 'Assigned To', 'Last Reply'],
            tickets.map((t) => [
                t.ticket_num,
                t.subject,
                t.user_name || '',
                t.userEmail || '',
                t.category,
                t.priority,
                t.status,
                t.assigned_agent_name || 'Unassigned',
                t.lastReplyAt || t.updatedAt,
            ])
        );
        toaster.create({ title: 'Queue Exported', type: 'success' });
    };

    const handleResetFilters = () => {
        setSearch('');
        setStatusFilter('all');
        setPriorityFilter('all');
        setCategoryFilter('all');
        setAgentFilter('all');
        setDateFrom('');
        setDateTo('');
        setDatePreset('custom');
        setPage(1);
    };

    const total = Number(pagination.total || 0);
    const startItem = total === 0 ? 0 : (pagination.current_page - 1) * pagination.per_page + 1;
    const endItem = Math.min(total, pagination.current_page * pagination.per_page);

    return (
        <VStack align="stretch" gap={5}>
            {/* Top Summary KPI Row + Export & New Ticket CTA matching approved Support Queue */}
            <Flex direction={{ base: 'column', xl: 'row' }} gap={4} align={{ xl: 'stretch' }}>
                <Grid templateColumns={{ base: 'repeat(2, 1fr)', md: 'repeat(5, 1fr)' }} gap={3.5} flex={1}>
                    <AdminKpiCard
                        label="Total Tickets"
                        value={Number(summary.total || 0).toLocaleString()}
                        icon={<InboxIcon size={19} />}
                        iconBg="#155EEF"
                        gradient="linear-gradient(145deg, #EFF6FF 0%, #FFFFFF 82%)"
                        borderColor="#DBEAFE"
                        waveColor="#3B82F6"
                        onClick={() => { setStatusFilter('all'); setPage(1); }}
                    />
                    <AdminKpiCard
                        label="Open Tickets"
                        value={Number(summary.open || 0).toLocaleString()}
                        icon={<ChatIcon size={18} />}
                        iconBg="#0EA5E9"
                        gradient="linear-gradient(145deg, #F0F9FF 0%, #FFFFFF 82%)"
                        borderColor="#BAE6FD"
                        waveColor="#0EA5E9"
                        onClick={() => { setStatusFilter('Open'); setPage(1); }}
                    />
                    <AdminKpiCard
                        label="In Progress"
                        value={Number(summary.in_progress || 0).toLocaleString()}
                        icon={<ClockIcon size={18} />}
                        iconBg="#F79009"
                        gradient="linear-gradient(145deg, #FFFAEB 0%, #FFFFFF 82%)"
                        borderColor="#FEDF89"
                        waveColor="#F79009"
                        onClick={() => { setStatusFilter('In Progress'); setPage(1); }}
                    />
                    <AdminKpiCard
                        label="Resolved"
                        value={Number(summary.resolved || 0).toLocaleString()}
                        icon={<CheckCircleIcon size={18} />}
                        iconBg="#12B76A"
                        gradient="linear-gradient(145deg, #ECFDF3 0%, #FFFFFF 82%)"
                        borderColor="#ABEFC6"
                        waveColor="#12B76A"
                        onClick={() => { setStatusFilter('Resolved'); setPage(1); }}
                    />
                    <AdminKpiCard
                        label="Avg Response"
                        value={summary.avg_response_formatted || '—'}
                        icon={<StarIcon size={18} />}
                        iconBg="#F59E0B"
                        gradient="linear-gradient(145deg, #FFFBEB 0%, #FFFFFF 82%)"
                        borderColor="#FDE68A"
                        waveColor="#F59E0B"
                    />
                </Grid>

                <HStack gap={2.5} align="center" justify={{ base: 'flex-end', xl: 'flex-end' }} flexShrink={0}>
                    <Button
                        size="sm"
                        h="42px"
                        px={4}
                        bg="white"
                        color="#344054"
                        borderWidth="1px"
                        borderColor="#D0D5DD"
                        borderRadius="xl"
                        fontWeight="800"
                        fontSize="xs"
                        _hover={{ bg: '#F8FAFC' }}
                        leftIcon={<DownloadIcon size={14} />}
                        onClick={handleExportQueue}
                    >
                        Export
                    </Button>
                    <Button
                        size="sm"
                        h="42px"
                        px={5}
                        bg="#155EEF"
                        color="white"
                        borderRadius="xl"
                        fontWeight="800"
                        fontSize="xs"
                        boxShadow="0 4px 12px rgba(21, 94, 239, 0.24)"
                        _hover={{ bg: '#1D4ED8' }}
                        leftIcon={<PlusIcon size={14} />}
                        onClick={openNewTicketModal}
                    >
                        New Ticket
                    </Button>
                </HStack>
            </Flex>

            {/* Filter Strip Card */}
            <Box
                bg="white"
                borderRadius="2xl"
                borderWidth="1px"
                borderColor="#E5EAF2"
                p={3.5}
                boxShadow="0 2px 8px rgba(15, 23, 42, 0.03)"
            >
                <Flex gap={2.5} flexWrap="wrap" align="center">
                    <Flex align="center" borderWidth="1px" borderColor="#D0D5DD" borderRadius="xl" px={3} h="38px" flex="1 1 200px" minW="180px">
                        <SearchIcon size={14} color="#667085" />
                        <Input
                            border="none"
                            _focus={{ boxShadow: 'none' }}
                            fontSize="xs"
                            placeholder="Search tickets..."
                            value={search}
                            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                        />
                    </Flex>

                    <select
                        value={statusFilter}
                        onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
                        style={{
                            height: '38px',
                            borderRadius: '12px',
                            border: '1px solid #D0D5DD',
                            padding: '0 10px',
                            fontSize: '12px',
                            fontWeight: 700,
                            background: 'white',
                        }}
                    >
                        <option value="all">All Status</option>
                        {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>

                    <select
                        value={priorityFilter}
                        onChange={(e) => { setPriorityFilter(e.target.value); setPage(1); }}
                        style={{
                            height: '38px',
                            borderRadius: '12px',
                            border: '1px solid #D0D5DD',
                            padding: '0 10px',
                            fontSize: '12px',
                            fontWeight: 700,
                            background: 'white',
                        }}
                    >
                        <option value="all">All Priority</option>
                        {PRIORITY_OPTIONS.map((p) => (
                            <option key={p} value={p}>{p.charAt(0).toUpperCase() + p.slice(1)}</option>
                        ))}
                    </select>

                    <select
                        value={categoryFilter}
                        onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}
                        style={{
                            height: '38px',
                            borderRadius: '12px',
                            border: '1px solid #D0D5DD',
                            padding: '0 10px',
                            fontSize: '12px',
                            fontWeight: 700,
                            background: 'white',
                        }}
                    >
                        <option value="all">All Categories</option>
                        {['Payments', 'Account', 'Deals', 'Wallet', 'Withdrawals', 'Deposits', 'Verification', 'General', ...categories]
                            .filter((v, i, arr) => v && arr.indexOf(v) === i)
                            .map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>

                    <select
                        value={agentFilter}
                        onChange={(e) => { setAgentFilter(e.target.value); setPage(1); }}
                        style={{
                            height: '38px',
                            borderRadius: '12px',
                            border: '1px solid #D0D5DD',
                            padding: '0 10px',
                            fontSize: '12px',
                            fontWeight: 700,
                            background: 'white',
                        }}
                    >
                        <option value="all">All Agents</option>
                        <option value="unassigned">Unassigned</option>
                        {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                    </select>

                    <MigratePayDateRangePicker
                        dateFrom={dateFrom}
                        dateTo={dateTo}
                        preset={datePreset}
                        onApply={({ dateFrom: f, dateTo: t, preset: p }) => {
                            setDateFrom(f);
                            setDateTo(t);
                            setDatePreset(p || 'custom');
                            setPage(1);
                        }}
                        onClear={() => {
                            setDateFrom('');
                            setDateTo('');
                            setDatePreset('custom');
                            setPage(1);
                        }}
                        size="sm"
                        h="38px"
                        minW="175px"
                        placeholder="Last 30 Days"
                    />

                    <Button
                        size="sm"
                        h="38px"
                        variant="ghost"
                        color="#475467"
                        fontSize="xs"
                        fontWeight="700"
                        leftIcon={<RefreshIcon size={13} />}
                        onClick={handleResetFilters}
                    >
                        Reset
                    </Button>
                </Flex>
            </Box>

            {/* Three-Pane Support Queue Workspace */}
            <Grid templateColumns={{ base: '1fr', lg: '1fr', xl: 'minmax(0, 1.5fr) 300px 225px' }} gap={3.5} alignItems="stretch">
                {/* Pane 1: Ticket Queue Table */}
                <Box
                    bg="white"
                    borderRadius="2xl"
                    borderWidth="1px"
                    borderColor="#E5EAF2"
                    boxShadow="0 2px 10px rgba(15, 23, 42, 0.04)"
                    overflow="hidden"
                    display="flex"
                    flexDirection="column"
                    justifyContent="space-between"
                >
                    {loading ? (
                        <Flex justify="center" align="center" py={16}><Spinner color="#155EEF" /></Flex>
                    ) : tickets.length === 0 ? (
                        <Flex direction="column" align="center" justify="center" py={16} px={6} textAlign="center" gap={2}>
                            <InboxIcon size={28} color="#98A2B3" />
                            <Text fontSize="sm" fontWeight="800" color="#101828">No support tickets match these filters</Text>
                            <Button size="xs" variant="outline" onClick={handleResetFilters}>Reset Filters</Button>
                        </Flex>
                    ) : (
                        <Box overflowX="auto">
                            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '580px' }}>
                                <thead>
                                    <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E5EAF2' }}>
                                        {['Ticket ID', 'Subject', 'User', 'Priority', 'Status', 'Agent', 'Actions'].map((h) => (
                                            <th
                                                key={h}
                                                style={{
                                                    padding: '10px 8px',
                                                    textAlign: 'left',
                                                    fontSize: '11px',
                                                    fontWeight: 800,
                                                    color: '#475467',
                                                    whiteSpace: 'nowrap',
                                                }}
                                            >
                                                {h}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {tickets.map((t) => {
                                        const tId = t.db_id || t.id;
                                        const isSelected = (selectedTicket?.db_id || selectedTicket?.id) === tId;
                                        const codeLabel = String(t.ticket_num || t.id || '');
                                        return (
                                            <tr
                                                key={tId}
                                                onClick={() => handleSelectTicket(t)}
                                                style={{
                                                    cursor: 'pointer',
                                                    background: isSelected ? '#EFF6FF' : 'transparent',
                                                    borderBottom: '1px solid #F1F5F9',
                                                }}
                                            >
                                                <td style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>
                                                    <HStack gap={1}>
                                                        <Text fontSize="11px" fontWeight="900" color="#155EEF">
                                                            {codeLabel.startsWith('#') ? codeLabel : `#${codeLabel}`}
                                                        </Text>
                                                        {Number(t.unread_admin_count || 0) > 0 && (
                                                            <Badge bg="#F04438" color="white" borderRadius="full" fontSize="9.5px" px={1.5}>
                                                                {t.unread_admin_count}
                                                            </Badge>
                                                        )}
                                                    </HStack>
                                                </td>
                                                <td style={{ padding: '10px 8px', maxWidth: '140px' }}>
                                                    <Text fontSize="11.5px" fontWeight="700" color="#101828" noOfLines={1}>
                                                        {t.subject}
                                                    </Text>
                                                    <Text fontSize="10px" color="#667085" noOfLines={1}>
                                                        {t.category || 'General'} • {formatRelativeTime(t.lastReplyAt || t.updatedAt)}
                                                    </Text>
                                                </td>
                                                <td style={{ padding: '10px 8px', whiteSpace: 'nowrap', maxWidth: '95px' }}>
                                                    <Text fontSize="11.5px" fontWeight="600" color="#344054" noOfLines={1}>
                                                        {t.user_name || 'User'}
                                                    </Text>
                                                </td>
                                                <td style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>
                                                    <StatusPill
                                                        status={t.priority || 'Normal'}
                                                        label={String(t.priority || 'Normal').replace(/\b\w/g, (m) => m.toUpperCase())}
                                                    />
                                                </td>
                                                <td style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>
                                                    <StatusPill status={t.status} label={t.status} />
                                                </td>
                                                <td style={{ padding: '10px 8px', whiteSpace: 'nowrap', maxWidth: '85px' }}>
                                                    <Text fontSize="11px" color={t.assigned_agent_name ? '#101828' : '#98A2B3'} fontWeight="600" noOfLines={1}>
                                                        {t.assigned_agent_name || 'Unassigned'}
                                                    </Text>
                                                </td>
                                                <td style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>
                                                    <Button
                                                        size="xs"
                                                        h="26px"
                                                        px={2.5}
                                                        variant="outline"
                                                        borderColor={isSelected ? '#155EEF' : '#D0D5DD'}
                                                        bg="white"
                                                        color={isSelected ? '#155EEF' : '#344054'}
                                                        fontWeight="700"
                                                        onClick={(e) => { e.stopPropagation(); handleSelectTicket(t); }}
                                                    >
                                                        View
                                                    </Button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </Box>
                    )}

                    {/* Queue Footer Pagination */}
                    <Flex px={4} py={3} borderTopWidth="1px" borderColor="#F1F5F9" justify="space-between" align="center" bg="#FCFCFD">
                        <Text fontSize="11.5px" color="#475467" fontWeight="600">
                            Showing {startItem} to {endItem} of {total} tickets
                        </Text>
                        <HStack gap={1.5}>
                            <Button size="xs" variant="outline" isDisabled={pagination.current_page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>&lt;</Button>
                            <Button size="xs" bg="#155EEF" color="white">{pagination.current_page}</Button>
                            <Text fontSize="11px" color="#667085">/ {pagination.last_page}</Text>
                            <Button size="xs" variant="outline" isDisabled={pagination.current_page >= pagination.last_page} onClick={() => setPage((p) => Math.min(pagination.last_page, p + 1))}>&gt;</Button>
                        </HStack>
                    </Flex>
                </Box>

                {/* Pane 2: Ticket Conversation */}
                <Box
                    bg="white"
                    borderRadius="2xl"
                    borderWidth="1px"
                    borderColor="#E5EAF2"
                    boxShadow="0 2px 10px rgba(15, 23, 42, 0.04)"
                    display="flex"
                    flexDirection="column"
                    minH="490px"
                    overflow="hidden"
                >
                    <Flex px={4} py={3} borderBottomWidth="1px" borderColor="#E5EAF2" justify="space-between" align="center" bg="#F8FAFC">
                        <Box>
                            <Text fontSize="sm" fontWeight="900" color="#101828">Ticket Conversation</Text>
                            {selectedTicket && (
                                <Text fontSize="11px" color="#667085" noOfLines={1}>
                                    #{selectedTicket.ticket_num || selectedTicket.id} • {selectedTicket.subject}
                                </Text>
                            )}
                        </Box>
                        {selectedTicket && (
                            <Button
                                size="xs"
                                borderRadius="lg"
                                variant={isInternalNote ? 'solid' : 'outline'}
                                bg={isInternalNote ? '#B54708' : 'white'}
                                color={isInternalNote ? 'white' : '#475467'}
                                borderColor="#D0D5DD"
                                leftIcon={<LockIcon size={11} />}
                                onClick={() => setIsInternalNote((v) => !v)}
                            >
                                {isInternalNote ? 'Internal Note Mode' : 'Public Reply'}
                            </Button>
                        )}
                    </Flex>

                    {!selectedTicket ? (
                        <Flex flex={1} align="center" justify="center" p={6} color="#667085" textAlign="center">
                            <Text fontSize="xs">Select a ticket from the queue to inspect conversation history and reply.</Text>
                        </Flex>
                    ) : (
                        <>
                            <Box flex={1} maxH="370px" overflowY="auto" p={4}>
                                <VStack align="stretch" gap={3.5}>
                                    {(selectedTicket.messages || []).map((msg) => {
                                        const isAdmin = ['Admin', 'Agent'].includes(msg.sender_type);
                                        const isNote = Boolean(msg.is_internal_note);
                                        const msgAtts = Array.isArray(msg.attachments) ? msg.attachments : [];
                                        return (
                                            <Flex key={msg.id} direction="column" align={isAdmin ? 'flex-end' : 'flex-start'}>
                                                <HStack gap={2} mb={1}>
                                                    {!isAdmin && (
                                                        <UserAvatarBadge name={selectedTicket.user_name} photo={selectedTicket.user_avatar} size="22px" />
                                                    )}
                                                    <Text fontSize="11px" fontWeight="800" color="#344054">
                                                        {isNote ? `${msg.sender || 'Staff'} (Internal Note)` : isAdmin ? (msg.sender || 'MigratePay Admin') : (selectedTicket.user_name || 'Customer')}
                                                    </Text>
                                                    <Text fontSize="10px" color="#98A2B3">
                                                        {formatDateTime(msg.created_at || msg.at)}
                                                    </Text>
                                                </HStack>

                                                <Box
                                                    maxW="88%"
                                                    px={3.5}
                                                    py={2.5}
                                                    borderRadius="xl"
                                                    bg={isNote ? '#FFFBEB' : isAdmin ? '#EFF6FF' : '#F8FAFC'}
                                                    borderWidth="1px"
                                                    borderColor={isNote ? '#FDE68A' : isAdmin ? '#BFDBFE' : '#E2E8F0'}
                                                >
                                                    <Text fontSize="xs" color="#101828" whiteSpace="pre-wrap" lineHeight="1.55">
                                                        {msg.message || msg.msg}
                                                    </Text>

                                                    {msgAtts.map((att, idx) => {
                                                        const url = att.url || `/api/private/stream/support_attachment/${msg.id}?index=${idx}`;
                                                        const dlUrl = att.download_url || `${url}${url.includes('?') ? '&' : '?'}download=1`;
                                                        const attName = att.original_name || att.name || 'Attachment';
                                                        const isImg = String(att.mime_type || att.mime || '').startsWith('image/');
                                                        return (
                                                            <Flex
                                                                key={idx}
                                                                mt={2}
                                                                p={2}
                                                                bg="white"
                                                                borderRadius="lg"
                                                                borderWidth="1px"
                                                                borderColor="#E2E8F0"
                                                                align="center"
                                                                justify="space-between"
                                                                gap={2}
                                                            >
                                                                <HStack gap={1.5} minW={0}>
                                                                    <PaperclipIcon size={12} color="#155EEF" />
                                                                    <Text fontSize="11px" fontWeight="700" color="#101828" isTruncated>
                                                                        {attName}
                                                                    </Text>
                                                                </HStack>
                                                                <HStack gap={1}>
                                                                    {isImg && (
                                                                        <Button size="xs" variant="ghost" h="22px" px={1.5} onClick={() => setPreviewAttachment({ url, name: attName })}>
                                                                            <EyeIcon size={12} />
                                                                        </Button>
                                                                    )}
                                                                    <Button as="a" href={dlUrl} size="xs" variant="ghost" h="22px" px={1.5}>
                                                                        <DownloadIcon size={12} />
                                                                    </Button>
                                                                </HStack>
                                                            </Flex>
                                                        );
                                                    })}
                                                </Box>
                                            </Flex>
                                        );
                                    })}
                                    <div ref={conversationEndRef} />
                                </VStack>
                            </Box>

                            <Box p={3.5} borderTopWidth="1px" borderColor="#E5EAF2" bg={isInternalNote ? '#FFFBEB' : '#F8FAFC'}>
                                {attachments.length > 0 && (
                                    <Flex gap={1.5} mb={2} flexWrap="wrap">
                                        {attachments.map((f, i) => (
                                            <HStack key={i} bg="white" borderWidth="1px" borderColor="#CBD5E1" borderRadius="md" px={2} py={0.5} fontSize="11px">
                                                <FileIcon size={11} />
                                                <Text maxW="110px" isTruncated>{f.name}</Text>
                                                <Box as="button" type="button" onClick={() => setAttachments((p) => p.filter((_, idx) => idx !== i))}>
                                                    <CloseIcon size={11} />
                                                </Box>
                                            </HStack>
                                        ))}
                                    </Flex>
                                )}
                                <Textarea
                                    ref={composerRef}
                                    rows={2}
                                    value={replyText}
                                    onChange={(e) => setReplyText(e.target.value)}
                                    placeholder={isInternalNote ? 'Write internal staff note (hidden from user)...' : 'Type your reply...'}
                                    bg="white"
                                    borderColor={isInternalNote ? '#FCD34D' : '#D0D5DD'}
                                    borderRadius="xl"
                                    fontSize="xs"
                                    mb={2.5}
                                />
                                <Flex justify="space-between" align="center">
                                    <HStack gap={1.5}>
                                        <input
                                            ref={fileInputRef}
                                            type="file"
                                            multiple
                                            accept=".jpg,.jpeg,.png,.webp,.pdf,.txt,.doc,.docx"
                                            style={{ display: 'none' }}
                                            onChange={(e) => {
                                                const files = Array.from(e.target.files || []);
                                                if (files.length) setAttachments((p) => [...p, ...files].slice(0, 5));
                                                e.target.value = '';
                                            }}
                                        />
                                        <Button
                                            size="xs"
                                            variant="outline"
                                            bg="white"
                                            borderColor="#D0D5DD"
                                            onClick={() => fileInputRef.current?.click()}
                                            aria-label="Attach files"
                                        >
                                            <PaperclipIcon size={13} />
                                        </Button>
                                    </HStack>

                                    <Button
                                        size="xs"
                                        h="32px"
                                        px={4}
                                        bg={isInternalNote ? '#B54708' : '#155EEF'}
                                        color="white"
                                        borderRadius="lg"
                                        fontWeight="800"
                                        isLoading={sending}
                                        leftIcon={<SendIcon size={12} />}
                                        onClick={handleSendReply}
                                    >
                                        {isInternalNote ? 'Save Note' : 'Send'}
                                    </Button>
                                </Flex>
                            </Box>
                        </>
                    )}
                </Box>

                {/* Pane 3: Ticket Details */}
                <Box
                    bg="white"
                    borderRadius="2xl"
                    borderWidth="1px"
                    borderColor="#E5EAF2"
                    p={4}
                    boxShadow="0 2px 10px rgba(15, 23, 42, 0.04)"
                >
                    <Text fontSize="sm" fontWeight="900" color="#101828" mb={3}>Ticket Details</Text>
                    {!selectedTicket ? (
                        <Text fontSize="xs" color="#667085">No ticket selected.</Text>
                    ) : (
                        <VStack align="stretch" gap={3.5} fontSize="xs">
                            <Box pb={2.5} borderBottomWidth="1px" borderColor="#F1F5F9">
                                <Text fontSize="sm" fontWeight="900" color="#101828">#{selectedTicket.ticket_num || selectedTicket.id}</Text>
                                {(selectedTicket.user_name || selectedTicket.userEmail) && (
                                    <Flex justify="space-between" align="center" mt={1.5}>
                                        <Box minW={0}>
                                            <Text fontWeight="700" color="#344054" noOfLines={1}>{selectedTicket.user_name}</Text>
                                            <Text fontSize="11px" color="#667085" noOfLines={1}>{selectedTicket.userEmail}</Text>
                                        </Box>
                                        {onNavigate && selectedTicket.user_id && (
                                            <Button
                                                size="xs"
                                                variant="ghost"
                                                color="#155EEF"
                                                onClick={() => onNavigate('Users', selectedTicket.user_id)}
                                                aria-label="Open User Profile"
                                            >
                                                <ExternalLinkIcon size={12} />
                                            </Button>
                                        )}
                                    </Flex>
                                )}
                            </Box>

                            <Flex justify="space-between" align="center">
                                <Text color="#667085" fontWeight="600">Priority</Text>
                                <select
                                    value={selectedTicket.priority || 'normal'}
                                    disabled={updatingTicket}
                                    onChange={(e) => handlePriorityChange(e.target.value)}
                                    style={{
                                        height: '28px',
                                        borderRadius: '8px',
                                        border: '1px solid #D0D5DD',
                                        padding: '0 8px',
                                        fontSize: '11.5px',
                                        fontWeight: 700,
                                    }}
                                >
                                    {PRIORITY_OPTIONS.map((p) => (
                                        <option key={p} value={p}>{p.charAt(0).toUpperCase() + p.slice(1)}</option>
                                    ))}
                                </select>
                            </Flex>

                            <Flex justify="space-between" align="center">
                                <Text color="#667085" fontWeight="600">Category</Text>
                                <Text fontWeight="800" color="#101828">{selectedTicket.category || 'General'}</Text>
                            </Flex>

                            <Box>
                                <Text color="#667085" fontWeight="600" mb={1}>Assigned To</Text>
                                <select
                                    value={selectedTicket.assigned_to || ''}
                                    disabled={updatingTicket}
                                    onChange={(e) => handleAssignAgent(e.target.value)}
                                    style={{
                                        width: '100%',
                                        height: '32px',
                                        borderRadius: '8px',
                                        border: '1px solid #D0D5DD',
                                        padding: '0 8px',
                                        fontSize: '12px',
                                        fontWeight: 700,
                                    }}
                                >
                                    <option value="">Unassigned</option>
                                    {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                                </select>
                            </Box>

                            <Flex justify="space-between" align="center">
                                <Text color="#667085" fontWeight="600">Created</Text>
                                <Text fontWeight="700" color="#344054" fontSize="11px">{formatDateTime(selectedTicket.createdAt)}</Text>
                            </Flex>

                            <Flex justify="space-between" align="center">
                                <Text color="#667085" fontWeight="600">Last Update</Text>
                                <Text fontWeight="700" color="#344054" fontSize="11px">{formatRelativeTime(selectedTicket.updatedAt)}</Text>
                            </Flex>

                            <Box pt={2} borderTopWidth="1px" borderColor="#F1F5F9">
                                <Text fontSize="xs" fontWeight="900" color="#101828" mb={2}>Actions</Text>
                                <VStack align="stretch" gap={2}>
                                    <select
                                        value={selectedTicket.status}
                                        disabled={updatingTicket}
                                        onChange={(e) => handleStatusChange(e.target.value)}
                                        aria-label="Change ticket status"
                                        style={{
                                            width: '100%',
                                            height: '34px',
                                            borderRadius: '10px',
                                            border: '1px solid #D0D5DD',
                                            padding: '0 10px',
                                            fontSize: '12px',
                                            fontWeight: 700,
                                            background: 'white',
                                        }}
                                    >
                                        {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                                    </select>

                                    <Button
                                        size="xs"
                                        h="34px"
                                        variant="outline"
                                        borderColor="#D0D5DD"
                                        borderRadius="10px"
                                        fontWeight="800"
                                        leftIcon={<LockIcon size={12} />}
                                        onClick={() => {
                                            setIsInternalNote(true);
                                            composerRef.current?.focus();
                                        }}
                                    >
                                        Add Note
                                    </Button>
                                </VStack>
                            </Box>
                        </VStack>
                    )}
                </Box>
            </Grid>

            {/* Create New Support Ticket Modal */}
            {newModalOpen && (
                <Box position="fixed" inset={0} bg="rgba(15, 23, 42, 0.55)" backdropFilter="blur(3px)" zIndex={1400} display="flex" alignItems="center" justifyContent="center" p={4}>
                    <Box bg="white" borderRadius="2xl" maxW="520px" w="100%" p={6} boxShadow="2xl">
                        <Flex justify="space-between" align="center" mb={4}>
                            <Text fontSize="md" fontWeight="900" color="#101828">Create New Support Ticket</Text>
                            <Button size="xs" variant="ghost" onClick={() => setNewModalOpen(false)}><CloseIcon size={14} /></Button>
                        </Flex>
                        <form onSubmit={handleCreateAdminTicket}>
                            <VStack align="stretch" gap={3}>
                                <Box>
                                    <Text fontSize="xs" fontWeight="700" mb={1}>Select User *</Text>
                                    <select
                                        value={newTicketForm.target_user_id}
                                        onChange={(e) => setNewTicketForm((p) => ({ ...p, target_user_id: e.target.value }))}
                                        style={{ width: '100%', height: '36px', borderRadius: '10px', border: '1px solid #D0D5DD', padding: '0 10px', fontSize: '12.5px' }}
                                    >
                                        <option value="">Select user account...</option>
                                        {userOptions.map((u) => (
                                            <option key={u.id} value={u.id}>{u.name} ({u.email})</option>
                                        ))}
                                    </select>
                                </Box>

                                <Box>
                                    <Text fontSize="xs" fontWeight="700" mb={1}>Subject *</Text>
                                    <Input
                                        size="sm"
                                        borderRadius="xl"
                                        value={newTicketForm.subject}
                                        onChange={(e) => setNewTicketForm((p) => ({ ...p, subject: e.target.value }))}
                                        placeholder="Ticket subject..."
                                    />
                                </Box>

                                <Grid templateColumns="1fr 1fr" gap={3}>
                                    <Box>
                                        <Text fontSize="xs" fontWeight="700" mb={1}>Category</Text>
                                        <select
                                            value={newTicketForm.category}
                                            onChange={(e) => setNewTicketForm((p) => ({ ...p, category: e.target.value }))}
                                            style={{ width: '100%', height: '36px', borderRadius: '10px', border: '1px solid #D0D5DD', padding: '0 10px', fontSize: '12.5px' }}
                                        >
                                            {['Payments', 'Account', 'Deals', 'Wallet', 'Withdrawals', 'Deposits', 'Verification', 'General'].map((c) => (
                                                <option key={c} value={c}>{c}</option>
                                            ))}
                                        </select>
                                    </Box>
                                    <Box>
                                        <Text fontSize="xs" fontWeight="700" mb={1}>Priority</Text>
                                        <select
                                            value={newTicketForm.priority}
                                            onChange={(e) => setNewTicketForm((p) => ({ ...p, priority: e.target.value }))}
                                            style={{ width: '100%', height: '36px', borderRadius: '10px', border: '1px solid #D0D5DD', padding: '0 10px', fontSize: '12.5px' }}
                                        >
                                            {PRIORITY_OPTIONS.map((p) => <option key={p} value={p}>{p.charAt(0).toUpperCase() + p.slice(1)}</option>)}
                                        </select>
                                    </Box>
                                </Grid>

                                <Box>
                                    <Text fontSize="xs" fontWeight="700" mb={1}>Initial Message *</Text>
                                    <Textarea
                                        rows={4}
                                        borderRadius="xl"
                                        fontSize="xs"
                                        value={newTicketForm.message}
                                        onChange={(e) => setNewTicketForm((p) => ({ ...p, message: e.target.value }))}
                                        placeholder="Write initial instructions or support message for this user..."
                                    />
                                </Box>

                                <Flex justify="flex-end" gap={2} pt={2}>
                                    <Button size="sm" variant="outline" onClick={() => setNewModalOpen(false)}>Cancel</Button>
                                    <Button type="submit" size="sm" bg="#155EEF" color="white" isLoading={creatingTicket}>
                                        Create Ticket
                                    </Button>
                                </Flex>
                            </VStack>
                        </form>
                    </Box>
                </Box>
            )}

            {/* Attachment Image Preview Lightbox */}
            {previewAttachment && (
                <Box
                    position="fixed"
                    inset={0}
                    bg="rgba(15, 23, 42, 0.8)"
                    zIndex={1500}
                    display="flex"
                    alignItems="center"
                    justifyContent="center"
                    p={4}
                    onClick={() => setPreviewAttachment(null)}
                >
                    <Box bg="white" borderRadius="2xl" p={4} maxW="760px" w="100%" onClick={(e) => e.stopPropagation()}>
                        <Flex justify="space-between" align="center" mb={3}>
                            <Text fontSize="sm" fontWeight="800" color="#101828">{previewAttachment.name}</Text>
                            <Button size="xs" variant="ghost" onClick={() => setPreviewAttachment(null)}><CloseIcon size={15} /></Button>
                        </Flex>
                        <Flex justify="center" bg="#F8FAFC" borderRadius="xl" p={2}>
                            <img src={previewAttachment.url} alt={previewAttachment.name} style={{ maxHeight: '72vh', borderRadius: '8px' }} />
                        </Flex>
                    </Box>
                </Box>
            )}
        </VStack>
    );
};
