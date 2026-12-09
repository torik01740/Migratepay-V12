import React, { useState, useEffect, useRef, useCallback } from 'react';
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
    Input,
} from '@chakra-ui/react';
import { useAuth } from '../../../hooks/useAuth';
import { supportDeskApi, knowledgeBaseApi } from '../../../services/dashboardApi';
import { PageHeader } from '../../../components/common/PageHeader';
import { DashboardCard } from '../../../components/common/DashboardCard';
import { EmptyState } from '../../../components/common/EmptyState';
import { toaster } from '../../../components/feedback/toaster';
import { StatusPill, formatDateTime } from '../../../components/admin/AdminUiPrimitives';
import {
    SupportIcon,
    PlusIcon,
    BookOpenIcon,
    SearchIcon,
    PaperclipIcon,
    DownloadIcon,
    EyeIcon,
    SendIcon,
    ThumbsUpIcon,
    ThumbsDownIcon,
    CloseIcon,
    FileIcon,
    ShieldIcon,
} from '../../../components/common/Icons';

const SUPPORT_CATEGORIES = [
    'Payments',
    'Wallet',
    'Deals',
    'Account',
    'Verification',
    'Security',
    'Withdrawals',
    'Deposits',
    'General',
];

const stripHtml = (html) => String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

export const SupportModule = () => {
    const { user } = useAuth();
    const [activeTab, setActiveTab] = useState('tickets'); // tickets | kb

    // Tickets state
    const [tickets, setTickets] = useState([]);
    const [selectedTicket, setSelectedTicket] = useState(null);
    const [loading, setLoading] = useState(true);
    const [showNewModal, setShowNewModal] = useState(false);

    // New Ticket Form
    const [subj, setSubj] = useState('');
    const [category, setCategory] = useState('Payments');
    const [priority, setPriority] = useState('Normal');
    const [msg, setMsg] = useState('');
    const [newFiles, setNewFiles] = useState([]);
    const [submitting, setSubmitting] = useState(false);

    // Reply Form
    const [replyText, setReplyText] = useState('');
    const [replyFiles, setReplyFiles] = useState([]);
    const [sendingReply, setSendingReply] = useState(false);
    const [previewAttachment, setPreviewAttachment] = useState(null);
    const messagesEndRef = useRef(null);
    const replyFileInputRef = useRef(null);

    // Knowledge Base State
    const [kbArticles, setKbArticles] = useState([]);
    const [kbCategories, setKbCategories] = useState([]);
    const [kbSearch, setKbSearch] = useState('');
    const [kbCatId, setKbCatId] = useState('all');
    const [kbLoading, setKbLoading] = useState(false);
    const [openArticle, setOpenArticle] = useState(null);
    const [votedMap, setVotedMap] = useState({});

    const fetchTickets = useCallback(async () => {
        try {
            const data = await supportDeskApi.getTickets();
            if (data?.success && Array.isArray(data.tickets)) {
                setTickets(data.tickets);
                setSelectedTicket((prev) => {
                    const pId = prev?.db_id || prev?.id;
                    if (pId) {
                        const fresh = data.tickets.find((t) => (t.db_id || t.id) === pId);
                        return fresh || data.tickets[0] || null;
                    }
                    return data.tickets[0] || null;
                });
            }
        } catch (e) {
            console.error('Error fetching tickets:', e);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchTickets();
        const interval = setInterval(fetchTickets, 7000);
        return () => clearInterval(interval);
    }, [fetchTickets]);

    const fetchKbArticles = useCallback(async () => {
        setKbLoading(true);
        try {
            const data = await knowledgeBaseApi.list({
                search: kbSearch.trim() || undefined,
                category_id: kbCatId !== 'all' ? kbCatId : undefined,
            });
            if (data?.success) {
                setKbArticles(Array.isArray(data.articles) ? data.articles : []);
                setKbCategories(Array.isArray(data.categories) ? data.categories : []);
            }
        } catch (e) {
            console.error('Failed loading help center:', e);
        } finally {
            setKbLoading(false);
        }
    }, [kbSearch, kbCatId]);

    useEffect(() => {
        if (activeTab === 'kb') {
            const t = setTimeout(fetchKbArticles, 150);
            return () => clearTimeout(t);
        }
        return undefined;
    }, [activeTab, fetchKbArticles]);

    const handleSelectTicket = async (t) => {
        const tId = t.db_id || t.id;
        setSelectedTicket(t);
        if (Number(t.unread_user_count || 0) > 0) {
            try {
                await supportDeskApi.markTicketRead(tId);
                setTickets((prev) => prev.map((row) => ((row.db_id || row.id) === tId ? { ...row, unread_user_count: 0 } : row)));
            } catch (_) {
                // ignore
            }
        }
    };

    const handleCreateTicket = async (e) => {
        e.preventDefault();
        if (!subj.trim() || !msg.trim()) return;

        setSubmitting(true);
        try {
            const formData = new FormData();
            formData.append('subject', subj.trim());
            formData.append('category', category);
            formData.append('priority', priority);
            formData.append('message', msg.trim());
            newFiles.forEach((f) => formData.append('attachments[]', f));

            const data = await supportDeskApi.createTicket(formData);
            if (data?.success) {
                toaster.create({ title: 'Support Ticket Created', description: 'Our support team has received your request.', type: 'success' });
                setSubj('');
                setMsg('');
                setNewFiles([]);
                setShowNewModal(false);
                setActiveTab('tickets');
                await fetchTickets();
                if (data.ticket) setSelectedTicket(data.ticket);
            } else {
                toaster.create({ title: 'Error', description: data?.message || 'Failed to create ticket.', type: 'error' });
            }
        } catch (err) {
            toaster.create({ title: 'Error', description: err?.response?.data?.message || err.message, type: 'error' });
        } finally {
            setSubmitting(false);
        }
    };

    const handleSendReply = async (e) => {
        e.preventDefault();
        if (!selectedTicket || (!replyText.trim() && replyFiles.length === 0)) return;

        setSendingReply(true);
        try {
            const formData = new FormData();
            formData.append('message', replyText.trim() || 'Attached supporting file');
            replyFiles.forEach((f) => formData.append('attachments[]', f));

            const data = await supportDeskApi.replyTicket(selectedTicket.db_id || selectedTicket.id, formData);
            if (data?.success) {
                setReplyText('');
                setReplyFiles([]);
                await fetchTickets();
                setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
            }
        } catch (err) {
            toaster.create({ title: 'Reply Error', description: err?.response?.data?.message || err.message, type: 'error' });
        } finally {
            setSendingReply(false);
        }
    };

    const handleOpenArticle = async (article) => {
        setOpenArticle(article);
        try {
            const res = await knowledgeBaseApi.getArticle(article.slug || article.id);
            if (res?.success && res.article) {
                setOpenArticle(res.article);
            }
        } catch (_) {
            // fallback already shown
        }
    };

    const handleVoteHelpful = async (articleId, isHelpful) => {
        if (votedMap[articleId] !== undefined) return;
        try {
            const res = await knowledgeBaseApi.voteFeedback(articleId, isHelpful);
            if (res?.success) {
                setVotedMap((prev) => ({ ...prev, [articleId]: isHelpful }));
                setOpenArticle((prev) => (prev && prev.id === articleId
                    ? { ...prev, helpful_count: res.helpful_count, not_helpful_count: res.not_helpful_count }
                    : prev));
                toaster.create({ title: 'Thank you for your feedback', type: 'success' });
            }
        } catch (_) {
            // ignore
        }
    };

    return (
        <Box>
            <PageHeader
                title="Customer Support & Help Center"
                subtitle="Browse Help Center guides or open an encrypted support ticket with MigratePay specialists."
                actions={
                    <HStack gap={2}>
                        <Button
                            size="sm"
                            variant={activeTab === 'kb' ? 'solid' : 'outline'}
                            bg={activeTab === 'kb' ? '#155EEF' : 'white'}
                            color={activeTab === 'kb' ? 'white' : '#344054'}
                            borderColor="#D0D5DD"
                            borderRadius="lg"
                            leftIcon={<BookOpenIcon size={15} />}
                            onClick={() => setActiveTab('kb')}
                        >
                            Help &amp; Guides
                        </Button>
                        <Button
                            size="sm"
                            bg="#071B3A"
                            color="white"
                            _hover={{ bg: '#0E2954' }}
                            borderRadius="lg"
                            leftIcon={<PlusIcon size={15} />}
                            onClick={() => setShowNewModal(true)}
                        >
                            Open Support Ticket
                        </Button>
                    </HStack>
                }
            />

            {/* Mode Switch Pills */}
            <HStack gap={2} mb={5}>
                <Button
                    size="sm"
                    borderRadius="xl"
                    bg={activeTab === 'tickets' ? '#071B3A' : 'white'}
                    color={activeTab === 'tickets' ? 'white' : '#344054'}
                    borderWidth="1px"
                    borderColor={activeTab === 'tickets' ? '#071B3A' : '#E2E8F0'}
                    leftIcon={<SupportIcon size={14} />}
                    onClick={() => setActiveTab('tickets')}
                >
                    My Support Tickets ({tickets.length})
                </Button>
                <Button
                    size="sm"
                    borderRadius="xl"
                    bg={activeTab === 'kb' ? '#155EEF' : 'white'}
                    color={activeTab === 'kb' ? 'white' : '#344054'}
                    borderWidth="1px"
                    borderColor={activeTab === 'kb' ? '#155EEF' : '#E2E8F0'}
                    leftIcon={<BookOpenIcon size={14} />}
                    onClick={() => setActiveTab('kb')}
                >
                    Knowledge Base &amp; FAQs
                </Button>
            </HStack>

            {/* Tab 1: My Support Tickets */}
            {activeTab === 'tickets' && (
                <>
                    {loading ? (
                        <Flex justify="center" align="center" minH="300px"><Spinner size="lg" color="#155EEF" /></Flex>
                    ) : tickets.length === 0 ? (
                        <EmptyState
                            icon={SupportIcon}
                            title="No support tickets opened"
                            description="Need help with an escrow transaction, deposit, or account verification? Search the Help Center or open a support ticket."
                            actionLabel="Open Support Ticket"
                            onAction={() => setShowNewModal(true)}
                            minH="260px"
                        />
                    ) : (
                        <Grid templateColumns={{ base: '1fr', lg: '1fr 2fr' }} gap={6} minH="540px">
                            <DashboardCard title={`Support Tickets (${tickets.length})`} p={3}>
                                <VStack gap={2} align="stretch" maxH="520px" overflowY="auto">
                                    {tickets.map((t) => {
                                        const tId = t.db_id || t.id;
                                        const isSelected = (selectedTicket?.db_id || selectedTicket?.id) === tId;
                                        return (
                                            <Box
                                                key={tId}
                                                p={3.5}
                                                borderRadius="xl"
                                                borderWidth="1px"
                                                borderColor={isSelected ? '#155EEF' : '#E5EAF2'}
                                                bg={isSelected ? '#EFF6FF' : 'white'}
                                                cursor="pointer"
                                                onClick={() => handleSelectTicket(t)}
                                            >
                                                <Flex justify="space-between" align="center" mb={1.5}>
                                                    <HStack gap={1.5}>
                                                        <Text fontSize="xs" fontWeight="900" color="#155EEF">
                                                            #{t.ticket_num || t.id}
                                                        </Text>
                                                        {Number(t.unread_user_count || 0) > 0 && (
                                                            <Badge bg="#F04438" color="white" borderRadius="full" fontSize="9.5px" px={1.5}>
                                                                {t.unread_user_count} new
                                                            </Badge>
                                                        )}
                                                    </HStack>
                                                    <StatusPill status={t.status} label={t.status} />
                                                </Flex>
                                                <Text fontSize="xs" fontWeight="800" color="#101828" noOfLines={1} mb={1}>
                                                    {t.subject}
                                                </Text>
                                                <Flex justify="space-between" align="center" fontSize="11px" color="#667085">
                                                    <Text fontWeight="600">{t.category || 'General'}</Text>
                                                    <Text>{t.updatedAt ? new Date(t.updatedAt).toLocaleDateString() : '—'}</Text>
                                                </Flex>
                                            </Box>
                                        );
                                    })}
                                </VStack>
                            </DashboardCard>

                            {selectedTicket && (
                                <DashboardCard
                                    title={selectedTicket.subject}
                                    subtitle={`#${selectedTicket.ticket_num || selectedTicket.id} • Category: ${selectedTicket.category || 'General'} • Priority: ${selectedTicket.priority || 'Normal'}`}
                                    headerRight={<StatusPill status={selectedTicket.status} label={selectedTicket.status} />}
                                >
                                    <VStack gap={4} align="stretch">
                                        <Box
                                            minH="330px"
                                            maxH="420px"
                                            overflowY="auto"
                                            p={4}
                                            bg="#F8FAFC"
                                            borderRadius="xl"
                                            borderWidth="1px"
                                            borderColor="#E5EAF2"
                                        >
                                            <VStack gap={3} align="stretch">
                                                {(selectedTicket.messages || []).map((m, idx) => {
                                                    const isStaff = ['Admin', 'Agent'].includes(m.sender_type);
                                                    const atts = Array.isArray(m.attachments) ? m.attachments : [];
                                                    return (
                                                        <Flex key={m.id || idx} direction="column" align={isStaff ? 'flex-start' : 'flex-end'}>
                                                            <HStack gap={2} mb={1}>
                                                                {isStaff && <ShieldIcon size={12} color="#155EEF" />}
                                                                <Text fontSize="11px" fontWeight="800" color="#344054">
                                                                    {isStaff ? (m.sender || 'MigratePay Support') : 'You'}
                                                                </Text>
                                                                <Text fontSize="10px" color="#98A2B3">
                                                                    {formatDateTime(m.created_at || m.at)}
                                                                </Text>
                                                            </HStack>
                                                            <Box
                                                                maxW="84%"
                                                                bg={isStaff ? '#071B3A' : '#FFFFFF'}
                                                                color={isStaff ? 'white' : '#101828'}
                                                                borderWidth={isStaff ? '0px' : '1px'}
                                                                borderColor="#E2E8F0"
                                                                p={3}
                                                                borderRadius="xl"
                                                                boxShadow="xs"
                                                            >
                                                                <Text fontSize="xs" whiteSpace="pre-wrap" lineHeight="1.55">{m.message || m.msg}</Text>
                                                                {atts.map((att, aIdx) => {
                                                                    const url = att.url || `/api/private/stream/support_attachment/${m.id}?index=${aIdx}`;
                                                                    const dlUrl = att.download_url || `${url}${url.includes('?') ? '&' : '?'}download=1`;
                                                                    const attName = att.original_name || att.name || 'Attachment';
                                                                    const isImg = String(att.mime_type || att.mime || '').startsWith('image/');
                                                                    return (
                                                                        <Flex
                                                                            key={aIdx}
                                                                            mt={2}
                                                                            p={2}
                                                                            bg={isStaff ? 'whiteAlpha.200' : '#F8FAFC'}
                                                                            borderRadius="lg"
                                                                            align="center"
                                                                            justify="space-between"
                                                                            gap={2}
                                                                        >
                                                                            <HStack gap={1.5} minW={0}>
                                                                                <PaperclipIcon size={12} />
                                                                                <Text fontSize="11px" fontWeight="700" isTruncated>{attName}</Text>
                                                                            </HStack>
                                                                            <HStack gap={1}>
                                                                                {isImg && (
                                                                                    <Button size="xs" variant="ghost" color="currentColor" h="22px" px={1.5} onClick={() => setPreviewAttachment({ url, name: attName })}>
                                                                                        <EyeIcon size={12} />
                                                                                    </Button>
                                                                                )}
                                                                                <Button as="a" href={dlUrl} size="xs" variant="ghost" color="currentColor" h="22px" px={1.5}>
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
                                                <div ref={messagesEndRef} />
                                            </VStack>
                                        </Box>

                                        <form onSubmit={handleSendReply}>
                                            <VStack gap={2} align="stretch">
                                                {replyFiles.length > 0 && (
                                                    <Flex gap={1.5} flexWrap="wrap">
                                                        {replyFiles.map((f, i) => (
                                                            <HStack key={i} bg="#F8FAFC" borderWidth="1px" borderColor="#D0D5DD" borderRadius="md" px={2} py={0.5} fontSize="11px">
                                                                <FileIcon size={11} />
                                                                <Text maxW="140px" isTruncated>{f.name}</Text>
                                                                <Box as="button" type="button" onClick={() => setReplyFiles((p) => p.filter((_, idx) => idx !== i))}>
                                                                    <CloseIcon size={11} />
                                                                </Box>
                                                            </HStack>
                                                        ))}
                                                    </Flex>
                                                )}
                                                <textarea
                                                    rows={2}
                                                    value={replyText}
                                                    onChange={(e) => setReplyText(e.target.value)}
                                                    placeholder={selectedTicket.status === 'Closed' ? 'Send a reply to reopen this ticket...' : 'Write your reply to MigratePay Support...'}
                                                    style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #D0D5DD', fontSize: '13px', outline: 'none' }}
                                                />
                                                <HStack justify="space-between">
                                                    <Box>
                                                        <input
                                                            ref={replyFileInputRef}
                                                            type="file"
                                                            multiple
                                                            accept=".jpg,.jpeg,.png,.webp,.pdf,.txt,.doc,.docx"
                                                            style={{ display: 'none' }}
                                                            onChange={(e) => {
                                                                const fs = Array.from(e.target.files || []);
                                                                if (fs.length) setReplyFiles((p) => [...p, ...fs].slice(0, 5));
                                                                e.target.value = '';
                                                            }}
                                                        />
                                                        <Button
                                                            type="button"
                                                            size="xs"
                                                            variant="outline"
                                                            borderColor="#D0D5DD"
                                                            leftIcon={<PaperclipIcon size={13} />}
                                                            onClick={() => replyFileInputRef.current?.click()}
                                                        >
                                                            Attach Files ({replyFiles.length}/5)
                                                        </Button>
                                                    </Box>
                                                    <Button size="sm" bg="#155EEF" color="white" type="submit" isLoading={sendingReply} px={5} leftIcon={<SendIcon size={13} />}>
                                                        {selectedTicket.status === 'Closed' ? 'Reply & Reopen' : 'Send Reply'}
                                                    </Button>
                                                </HStack>
                                            </VStack>
                                        </form>
                                    </VStack>
                                </DashboardCard>
                            )}
                        </Grid>
                    )}
                </>
            )}

            {/* Tab 2: Live Help & Knowledge Base */}
            {activeTab === 'kb' && (
                <VStack align="stretch" gap={5}>
                    <Box
                        borderRadius="2xl"
                        bg="linear-gradient(125deg, #1E40AF 0%, #2563EB 54%, #38BDF8 100%)"
                        p={6}
                        color="white"
                        boxShadow="0 10px 26px rgba(21, 94, 239, 0.2)"
                    >
                        <Flex direction={{ base: 'column', md: 'row' }} justify="space-between" align={{ md: 'center' }} gap={4}>
                            <HStack gap={3.5}>
                                <Flex w="46px" h="46px" borderRadius="xl" bg="whiteAlpha.200" align="center" justify="center">
                                    <BookOpenIcon size={24} color="white" />
                                </Flex>
                                <Box>
                                    <Text fontSize="xl" fontWeight="900">MigratePay Help Center</Text>
                                    <Text fontSize="xs" color="whiteAlpha.900">
                                        Instant answers on Escrow Deals, Deposits, Withdrawals, KYC, and Account Security.
                                    </Text>
                                </Box>
                            </HStack>
                            <Flex bg="white" borderRadius="xl" px={3} h="40px" align="center" minW={{ md: '300px' }}>
                                <SearchIcon size={15} color="#667085" />
                                <Input
                                    border="none"
                                    _focus={{ boxShadow: 'none' }}
                                    color="#101828"
                                    fontSize="xs"
                                    placeholder="Search guides and FAQs..."
                                    value={kbSearch}
                                    onChange={(e) => setKbSearch(e.target.value)}
                                />
                            </Flex>
                        </Flex>
                    </Box>

                    <Flex gap={2} flexWrap="wrap">
                        <Button
                            size="xs"
                            borderRadius="full"
                            px={3.5}
                            h="32px"
                            bg={kbCatId === 'all' ? '#071B3A' : 'white'}
                            color={kbCatId === 'all' ? 'white' : '#344054'}
                            borderWidth="1px"
                            borderColor="#E2E8F0"
                            onClick={() => setKbCatId('all')}
                        >
                            All Articles
                        </Button>
                        {kbCategories.map((c) => (
                            <Button
                                key={c.id}
                                size="xs"
                                borderRadius="full"
                                px={3.5}
                                h="32px"
                                bg={String(kbCatId) === String(c.id) ? '#071B3A' : 'white'}
                                color={String(kbCatId) === String(c.id) ? 'white' : '#344054'}
                                borderWidth="1px"
                                borderColor="#E2E8F0"
                                onClick={() => setKbCatId(String(c.id))}
                            >
                                {c.name} ({c.articles_count || 0})
                            </Button>
                        ))}
                    </Flex>

                    {kbLoading ? (
                        <Flex justify="center" py={12}><Spinner color="#155EEF" /></Flex>
                    ) : kbArticles.length === 0 ? (
                        <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={10} textAlign="center">
                            <Text fontSize="sm" fontWeight="800" color="#101828" mb={1}>No matching articles found</Text>
                            <Text fontSize="xs" color="#667085" mb={4}>Need personalized assistance? Open a ticket with our support specialists.</Text>
                            <Button size="sm" bg="#155EEF" color="white" onClick={() => setShowNewModal(true)}>Open Support Ticket</Button>
                        </Box>
                    ) : (
                        <Grid templateColumns={{ base: '1fr', md: 'repeat(2, 1fr)', xl: 'repeat(3, 1fr)' }} gap={4}>
                            {kbArticles.map((art) => (
                                <Box
                                    key={art.id}
                                    bg="white"
                                    borderRadius="2xl"
                                    borderWidth="1px"
                                    borderColor="#E5EAF2"
                                    p={5}
                                    display="flex"
                                    flexDirection="column"
                                    justifyContent="space-between"
                                    cursor="pointer"
                                    _hover={{ borderColor: '#155EEF', boxShadow: '0 8px 20px rgba(21, 94, 239, 0.08)' }}
                                    onClick={() => handleOpenArticle(art)}
                                >
                                    <Box>
                                        <HStack justify="space-between" mb={2.5}>
                                            <Badge bg="#EFF6FF" color="#155EEF" borderRadius="full" fontSize="10px" px={2.5}>
                                                {art.kb_category?.name || art.category}
                                            </Badge>
                                            {art.is_featured && (
                                                <Badge bg="#FFFAEB" color="#B54708" borderRadius="full" fontSize="10px" px={2}>Featured</Badge>
                                            )}
                                        </HStack>
                                        <Text fontSize="sm" fontWeight="900" color="#101828" mb={1.5}>{art.question}</Text>
                                        <Text fontSize="xs" color="#667085" noOfLines={3} lineHeight="1.55">
                                            {art.excerpt || art.summary || stripHtml(art.answer)}
                                        </Text>
                                    </Box>
                                    <Flex justify="space-between" align="center" mt={4} pt={3} borderTopWidth="1px" borderColor="#F2F4F7">
                                        <Text fontSize="11px" color="#667085" fontWeight="600">{art.read_time_minutes || 2} min read</Text>
                                        <Text fontSize="xs" fontWeight="800" color="#155EEF">Read Guide →</Text>
                                    </Flex>
                                </Box>
                            ))}
                        </Grid>
                    )}
                </VStack>
            )}

            {/* Knowledge Base Article Reader Modal */}
            {openArticle && (
                <Box position="fixed" inset={0} bg="rgba(15, 23, 42, 0.58)" backdropFilter="blur(3px)" zIndex={1400} display="flex" alignItems="center" justifyContent="center" p={4}>
                    <Box bg="white" borderRadius="2xl" maxW="700px" w="100%" maxH="88vh" overflowY="auto" p={6} boxShadow="2xl">
                        <Flex justify="space-between" align="flex-start" mb={4}>
                            <Box>
                                <Badge bg="#EFF6FF" color="#155EEF" borderRadius="full" px={2.5} mb={1.5}>
                                    {openArticle.kb_category?.name || openArticle.category}
                                </Badge>
                                <Heading size="md" color="#101828">{openArticle.question}</Heading>
                                <Text fontSize="xs" color="#667085" mt={1}>
                                    {openArticle.read_time_minutes || 2} min read • {openArticle.views_count || 0} views
                                </Text>
                            </Box>
                            <Button size="xs" variant="ghost" onClick={() => setOpenArticle(null)}><CloseIcon size={15} /></Button>
                        </Flex>

                        <Box
                            p={4}
                            bg="#F8FAFC"
                            borderRadius="xl"
                            borderWidth="1px"
                            borderColor="#E5EAF2"
                            fontSize="sm"
                            color="#344054"
                            lineHeight="1.7"
                            dangerouslySetInnerHTML={{ __html: openArticle.answer || '' }}
                        />

                        <Flex justify="space-between" align="center" mt={5} pt={4} borderTopWidth="1px" borderColor="#F1F5F9" flexWrap="wrap" gap={3}>
                            <HStack gap={2}>
                                <Text fontSize="xs" fontWeight="700" color="#475467">Was this helpful?</Text>
                                <Button
                                    size="xs"
                                    variant={votedMap[openArticle.id] === true ? 'solid' : 'outline'}
                                    bg={votedMap[openArticle.id] === true ? '#12B76A' : 'white'}
                                    color={votedMap[openArticle.id] === true ? 'white' : '#027A48'}
                                    borderColor="#ABEFC6"
                                    leftIcon={<ThumbsUpIcon size={12} />}
                                    onClick={() => handleVoteHelpful(openArticle.id, true)}
                                >
                                    Yes ({openArticle.helpful_count || 0})
                                </Button>
                                <Button
                                    size="xs"
                                    variant={votedMap[openArticle.id] === false ? 'solid' : 'outline'}
                                    bg={votedMap[openArticle.id] === false ? '#F04438' : 'white'}
                                    color={votedMap[openArticle.id] === false ? 'white' : '#B42318'}
                                    borderColor="#FECDCA"
                                    leftIcon={<ThumbsDownIcon size={12} />}
                                    onClick={() => handleVoteHelpful(openArticle.id, false)}
                                >
                                    No ({openArticle.not_helpful_count || 0})
                                </Button>
                            </HStack>

                            <Button
                                size="xs"
                                bg="#071B3A"
                                color="white"
                                onClick={() => {
                                    setOpenArticle(null);
                                    setSubj(`Help with: ${openArticle.question}`);
                                    setShowNewModal(true);
                                }}
                            >
                                Still need help? Create Ticket
                            </Button>
                        </Flex>
                    </Box>
                </Box>
            )}

            {/* New Ticket Modal */}
            {showNewModal && (
                <Box position="fixed" inset={0} bg="rgba(15, 23, 42, 0.58)" backdropFilter="blur(3px)" zIndex={1400} display="flex" alignItems="center" justifyContent="center" p={4}>
                    <Box bg="white" borderRadius="2xl" maxW="540px" w="100%" p={6} boxShadow="2xl">
                        <Flex justify="space-between" align="center" mb={4}>
                            <Heading size="md" color="#101828">Open New Support Ticket</Heading>
                            <Button size="xs" variant="ghost" onClick={() => setShowNewModal(false)}><CloseIcon size={14} /></Button>
                        </Flex>

                        <form onSubmit={handleCreateTicket}>
                            <VStack gap={3.5} align="stretch">
                                <Box>
                                    <Text fontSize="xs" fontWeight="700" mb={1}>Subject *</Text>
                                    <Input
                                        size="sm"
                                        borderRadius="xl"
                                        value={subj}
                                        onChange={(e) => setSubj(e.target.value)}
                                        placeholder="e.g. Payment confirmation or escrow deal question"
                                        required
                                    />
                                </Box>

                                <Grid templateColumns="1fr 1fr" gap={3}>
                                    <Box>
                                        <Text fontSize="xs" fontWeight="700" mb={1}>Category</Text>
                                        <select
                                            value={category}
                                            onChange={(e) => setCategory(e.target.value)}
                                            style={{ width: '100%', padding: '8px 10px', border: '1px solid #D0D5DD', borderRadius: '10px', fontSize: '12.5px' }}
                                        >
                                            {SUPPORT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                                        </select>
                                    </Box>
                                    <Box>
                                        <Text fontSize="xs" fontWeight="700" mb={1}>Priority</Text>
                                        <select
                                            value={priority}
                                            onChange={(e) => setPriority(e.target.value)}
                                            style={{ width: '100%', padding: '8px 10px', border: '1px solid #D0D5DD', borderRadius: '10px', fontSize: '12.5px' }}
                                        >
                                            <option value="Low">Low</option>
                                            <option value="Normal">Normal</option>
                                            <option value="High">High</option>
                                            <option value="Urgent">Urgent</option>
                                        </select>
                                    </Box>
                                </Grid>

                                <Box>
                                    <Text fontSize="xs" fontWeight="700" mb={1}>Message Description *</Text>
                                    <textarea
                                        rows={4}
                                        value={msg}
                                        onChange={(e) => setMsg(e.target.value)}
                                        placeholder="Detail the issue with Deal IDs, transaction references, or screenshots..."
                                        style={{ width: '100%', padding: '9px 12px', border: '1px solid #D0D5DD', borderRadius: '10px', fontSize: '13px', fontFamily: 'inherit' }}
                                        required
                                    />
                                </Box>

                                <Box>
                                    <Text fontSize="xs" fontWeight="700" mb={1}>Attachments (Screenshots / Receipts)</Text>
                                    <input
                                        type="file"
                                        multiple
                                        accept=".jpg,.jpeg,.png,.webp,.pdf,.txt,.doc,.docx"
                                        onChange={(e) => setNewFiles(Array.from(e.target.files || []).slice(0, 5))}
                                        style={{ fontSize: '12px' }}
                                    />
                                </Box>

                                <HStack justify="flex-end" gap={2} mt={2}>
                                    <Button size="sm" variant="outline" onClick={() => setShowNewModal(false)}>Cancel</Button>
                                    <Button size="sm" bg="#155EEF" color="white" type="submit" isLoading={submitting}>Submit Ticket</Button>
                                </HStack>
                            </VStack>
                        </form>
                    </Box>
                </Box>
            )}

            {/* Image Preview Lightbox */}
            {previewAttachment && (
                <Box position="fixed" inset={0} bg="rgba(15, 23, 42, 0.8)" zIndex={1500} display="flex" alignItems="center" justifyContent="center" p={4} onClick={() => setPreviewAttachment(null)}>
                    <Box bg="white" borderRadius="2xl" p={4} maxW="760px" w="100%" onClick={(e) => e.stopPropagation()}>
                        <Flex justify="space-between" align="center" mb={3}>
                            <Text fontSize="sm" fontWeight="800">{previewAttachment.name}</Text>
                            <Button size="xs" variant="ghost" onClick={() => setPreviewAttachment(null)}><CloseIcon size={15} /></Button>
                        </Flex>
                        <Flex justify="center" bg="#F8FAFC" borderRadius="xl" p={2}>
                            <img src={previewAttachment.url} alt={previewAttachment.name} style={{ maxHeight: '72vh', borderRadius: '8px' }} />
                        </Flex>
                    </Box>
                </Box>
            )}
        </Box>
    );
};

export default SupportModule;
