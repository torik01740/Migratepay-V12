import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
    Box,
    Flex,
    VStack,
    HStack,
    Heading,
    Text,
    Button,
    Badge,
    Spinner,
} from '@chakra-ui/react';
import { useAuth } from '../../../hooks/useAuth';
import connectApi from '../../../services/connectApi';
import { getEcho, subscribeConnectionState } from '../../../services/echo';
import { PageHeader } from '../../../components/common/PageHeader';
import { UserAvatar } from '../../../components/common/UserAvatar';
import { NewConversationModal } from '../../../components/connect/NewConversationModal';
import { RecipientProfileModal } from '../../../components/connect/RecipientProfileModal';
import { MessageBubble } from '../../../components/connect/MessageBubble';
import { toaster } from '../../../components/feedback/toaster';
import {
    ChatIcon,
    SearchIcon,
    SendIcon,
    PaperclipIcon,
    SmileIcon,
    ArrowLeftIcon,
    ExternalLinkIcon,
    UserPlusIcon,
    BriefcaseIcon,
    CloseIcon,
    FileIcon,
    LockIcon,
    AlertCircleIcon,
    CheckCircleIcon,
} from '../../../components/common/Icons';

const QUICK_EMOJIS = [
    '👍', '👋', '🤝', '✅', '🎉', '🙏',
    '💼', '📄', '🔒', '💡', '⏱️', '✨',
    '😊', '🙌', '👌', '🚀', '💬', '📌',
];

const ALLOWED_EXTENSIONS = [
    'jpg', 'jpeg', 'png', 'webp', 'gif',
    'pdf', 'doc', 'docx', 'xls', 'xlsx', 'txt', 'csv', 'zip',
];

const formatListTime = (iso) => {
    if (!iso) return '';
    try {
        const d = new Date(iso);
        const now = new Date();
        const sameDay = d.toDateString() === now.toDateString();
        if (sameDay) {
            return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        }
        const diffDays = Math.floor((now - d) / (1000 * 60 * 60 * 24));
        if (diffDays < 7) {
            return d.toLocaleDateString([], { weekday: 'short' });
        }
        return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
    } catch {
        return '';
    }
};

const formatDateSeparator = (iso) => {
    if (!iso) return '';
    try {
        const d = new Date(iso);
        const now = new Date();
        if (d.toDateString() === now.toDateString()) return 'Today';
        const yesterday = new Date(now);
        yesterday.setDate(now.getDate() - 1);
        if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
        return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
    } catch {
        return '';
    }
};

const formatLastSeen = (iso) => {
    if (!iso) return 'Offline';
    try {
        const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
        if (diffSec < 60) return 'Last seen just now';
        if (diffSec < 3600) return `Last seen ${Math.floor(diffSec / 60)}m ago`;
        if (diffSec < 86400) return `Last seen ${Math.floor(diffSec / 3600)}h ago`;
        return `Last seen ${new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' })}`;
    } catch {
        return 'Offline';
    }
};

const mergeMessages = (existing, incoming) => {
    const map = new Map();
    const pending = [];

    for (const m of existing) {
        if (m.id) {
            map.set(m.id, m);
        } else {
            pending.push(m);
        }
    }

    for (const m of incoming) {
        if (m.id) {
            map.set(m.id, m);
            if (m.client_temp_id) {
                const idx = pending.findIndex((p) => p.client_temp_id === m.client_temp_id);
                if (idx !== -1) pending.splice(idx, 1);
            }
        }
    }

    const persisted = Array.from(map.values()).sort((a, b) => a.id - b.id);
    return [...persisted, ...pending];
};

export const MessagesModule = ({ onNavigate }) => {
    const { user } = useAuth();
    const currentUserId = user?.id;

    // Conversations list state
    const [conversations, setConversations] = useState([]);
    const [loadingList, setLoadingList] = useState(true);
    const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'general' | 'deal'
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedConvId, setSelectedConvId] = useState(null);

    // Active conversation messages state
    const [activeConversation, setActiveConversation] = useState(null);
    const [messages, setMessages] = useState([]);
    const [loadingMessages, setLoadingMessages] = useState(false);
    const [loadingOlder, setLoadingOlder] = useState(false);
    const [hasMore, setHasMore] = useState(false);

    // Composer state
    const [draftText, setDraftText] = useState('');
    const [pendingFiles, setPendingFiles] = useState([]);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [sending, setSending] = useState(false);
    const [composerError, setComposerError] = useState('');
    const [showEmojiPicker, setShowEmojiPicker] = useState(false);

    // Real-time presence, typing & connection state
    const [wsState, setWsState] = useState('connecting');
    const [onlineUserIds, setOnlineUserIds] = useState(() => new Set());
    const [typingUsers, setTypingUsers] = useState({});

    // Modals
    const [newModalOpen, setNewModalOpen] = useState(false);
    const [profileModalOpen, setProfileModalOpen] = useState(false);
    const [lightboxImage, setLightboxImage] = useState(null);

    // Refs
    const messagesEndRef = useRef(null);
    const messagesContainerRef = useRef(null);
    const fileInputRef = useRef(null);
    const selectedConvIdRef = useRef(null);
    const messagesRef = useRef([]);
    const typingTimeoutRef = useRef(null);
    const lastTypingSentRef = useRef(0);
    const presenceChannelRef = useRef(null);

    selectedConvIdRef.current = selectedConvId;
    messagesRef.current = messages;

    const scrollToBottom = useCallback((smooth = true) => {
        requestAnimationFrame(() => {
            messagesEndRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
        });
    }, []);

    // Fetch conversation list
    const fetchConversations = useCallback(async (silent = false) => {
        if (!silent) setLoadingList(true);
        try {
            const res = await connectApi.getConversations();
            if (res.success && Array.isArray(res.conversations)) {
                setConversations(res.conversations);
                if (selectedConvIdRef.current) {
                    const updated = res.conversations.find((c) => c.id === selectedConvIdRef.current);
                    if (updated) setActiveConversation((prev) => (prev ? { ...prev, ...updated } : updated));
                }
            }
        } catch (err) {
            if (!silent) {
                console.error('Failed to load conversations:', err);
            }
        } finally {
            if (!silent) setLoadingList(false);
        }
    }, []);

    // Open and load a conversation thread
    const openConversation = useCallback(async (convId, { silent = false } = {}) => {
        if (!convId) return;
        setSelectedConvId(convId);
        setTypingUsers({});
        setComposerError('');
        if (!silent) {
            setLoadingMessages(true);
        }

        try {
            const res = await connectApi.getConversation(convId);
            if (res.success) {
                setActiveConversation(res.conversation);
                setMessages(res.messages || []);
                setHasMore(Boolean(res.has_more));
                scrollToBottom(false);

                const lastMsg = (res.messages || []).slice(-1)[0];
                if (lastMsg?.id) {
                    await connectApi.markRead(convId, lastMsg.id).catch(() => {});
                    setConversations((prev) =>
                        prev.map((c) => (c.id === convId ? { ...c, unread_count: 0 } : c))
                    );
                }
            }
        } catch (err) {
            toaster.create({
                title: 'Could Not Open Conversation',
                description: err?.response?.data?.message || 'Unable to load conversation messages.',
                type: 'error',
            });
        } finally {
            if (!silent) setLoadingMessages(false);
        }
    }, [scrollToBottom]);

    // Initial load + URL query param deep link (?conversation=ID or ?deal=DEAL_ID)
    useEffect(() => {
        let mounted = true;
        const init = async () => {
            await fetchConversations(false);
            if (!mounted || typeof window === 'undefined') return;

            const params = new URLSearchParams(window.location.search);
            const dealParam = params.get('deal');
            const convParam = params.get('conversation');

            if (dealParam) {
                try {
                    const res = await connectApi.startConversation({ deal_id: Number(dealParam) });
                    if (res.success && res.conversation) {
                        await fetchConversations(true);
                        openConversation(res.conversation.id);
                    }
                } catch (e) {
                    console.error(e);
                }
            } else if (convParam) {
                openConversation(Number(convParam));
            }
        };

        init();
        return () => {
            mounted = false;
        };
    }, [fetchConversations, openConversation]);

    // Incremental delta sync for active conversation (used on reconnect and fallback polling)
    const syncActiveMessages = useCallback(async () => {
        const convId = selectedConvIdRef.current;
        if (!convId) return;

        const persisted = messagesRef.current.filter((m) => m.id);
        const lastId = persisted.length > 0 ? persisted[persisted.length - 1].id : 0;

        try {
            const res = await connectApi.getConversation(convId, lastId > 0 ? { after_id: lastId } : {});
            if (res.success) {
                if (res.conversation) {
                    setActiveConversation((prev) => (prev ? { ...prev, ...res.conversation } : res.conversation));
                }
                if (Array.isArray(res.messages) && res.messages.length > 0) {
                    setMessages((prev) => mergeMessages(prev, res.messages));
                    const newest = res.messages[res.messages.length - 1];
                    if (newest?.id && newest.sender_id !== currentUserId) {
                        connectApi.markRead(convId, newest.id).catch(() => {});
                    }
                    scrollToBottom(true);
                }
            }
        } catch {
            // Silent sync recovery
        }
    }, [currentUserId, scrollToBottom]);

    // Echo real-time subscriptions: global user channel + presence online channel
    useEffect(() => {
        if (!currentUserId) return;

        const unsubState = subscribeConnectionState((state) => {
            setWsState((prev) => {
                if (prev !== 'connected' && state === 'connected') {
                    fetchConversations(true);
                    syncActiveMessages();
                }
                return state;
            });
        });

        const echo = getEcho();
        if (!echo) return () => unsubState();

        const userChannel = echo.private(`connect.user.${currentUserId}`);
        userChannel.listen('.connect.message.sent', (event) => {
            const incomingMsg = event.message;
            const convId = event.conversation_id;

            setConversations((prev) => {
                const exists = prev.some((c) => c.id === convId);
                if (!exists) {
                    fetchConversations(true);
                    return prev;
                }
                const updated = prev.map((c) => {
                    if (c.id !== convId) return c;
                    const isCurrentlyOpen = selectedConvIdRef.current === convId && document.visibilityState === 'visible';
                    const isMine = incomingMsg?.sender_id === currentUserId;
                    return {
                        ...c,
                        last_message: incomingMsg,
                        last_message_at: incomingMsg?.created_at || new Date().toISOString(),
                        unread_count: (isMine || isCurrentlyOpen) ? 0 : (c.unread_count || 0) + 1,
                    };
                });
                return [...updated].sort((a, b) => {
                    const ta = new Date(a.last_message_at || a.created_at || 0).getTime();
                    const tb = new Date(b.last_message_at || b.created_at || 0).getTime();
                    return tb - ta;
                });
            });

            if (selectedConvIdRef.current === convId && incomingMsg) {
                setMessages((prev) => mergeMessages(prev, [incomingMsg]));
                scrollToBottom(true);

                if (incomingMsg.sender_id !== currentUserId) {
                    connectApi.markDelivered(convId, [incomingMsg.id]).catch(() => {});
                    if (document.visibilityState === 'visible') {
                        connectApi.markRead(convId, incomingMsg.id).catch(() => {});
                    }
                }
            }
        });

        userChannel.listen('.connect.messages.read', (event) => {
            if (event.reader_id === currentUserId) {
                setConversations((prev) =>
                    prev.map((c) => (c.id === event.conversation_id ? { ...c, unread_count: 0 } : c))
                );
            } else if (selectedConvIdRef.current === event.conversation_id) {
                setActiveConversation((prev) =>
                    prev
                        ? {
                              ...prev,
                              other_last_read_message_id: Math.max(
                                  prev.other_last_read_message_id || 0,
                                  event.last_read_message_id || 0
                              ),
                              other_last_read_at: event.read_at,
                          }
                        : prev
                );
                setMessages((prev) =>
                    prev.map((m) =>
                        m.sender_id === currentUserId && m.id && m.id <= event.last_read_message_id && !m.read_at
                            ? { ...m, read_at: event.read_at, delivered_at: m.delivered_at || event.read_at }
                            : m
                    )
                );
            }
        });

        userChannel.listen('.connect.message.delivered', (event) => {
            if (selectedConvIdRef.current === event.conversation_id && Array.isArray(event.message_ids)) {
                const idSet = new Set(event.message_ids);
                setMessages((prev) =>
                    prev.map((m) =>
                        idSet.has(m.id) && !m.delivered_at ? { ...m, delivered_at: event.delivered_at } : m
                    )
                );
            }
        });

        userChannel.listen('.connect.conversation.updated', (event) => {
            if (event.conversation) {
                setConversations((prev) => {
                    const exists = prev.some((c) => c.id === event.conversation_id);
                    if (!exists) {
                        fetchConversations(true);
                        return prev;
                    }
                    return prev.map((c) => (c.id === event.conversation_id ? { ...c, ...event.conversation } : c));
                });
                if (selectedConvIdRef.current === event.conversation_id) {
                    setActiveConversation((prev) => (prev ? { ...prev, ...event.conversation } : prev));
                }
            }
        });

        const onlineChannel = echo.join('connect.online');
        onlineChannel
            .here((users) => {
                setOnlineUserIds(new Set(users.map((u) => u.id)));
            })
            .joining((member) => {
                setOnlineUserIds((prev) => new Set([...prev, member.id]));
            })
            .leaving((member) => {
                setOnlineUserIds((prev) => {
                    const next = new Set(prev);
                    next.delete(member.id);
                    return next;
                });
            });

        return () => {
            unsubState();
            echo.leave(`connect.user.${currentUserId}`);
            echo.leave('connect.online');
        };
    }, [currentUserId, fetchConversations, syncActiveMessages, scrollToBottom]);

    // Per-conversation presence channel (for typing whispers + server typing events)
    useEffect(() => {
        if (!selectedConvId || !currentUserId) return;

        const echo = getEcho();
        if (!echo) return;

        const channelName = `connect.conversation.${selectedConvId}`;
        const convChannel = echo.join(channelName);
        presenceChannelRef.current = convChannel;

        const handleTyping = (payload) => {
            if (!payload || payload.user_id === currentUserId) return;
            setTypingUsers((prev) => {
                if (payload.is_typing) {
                    return { ...prev, [payload.user_id]: payload.user_name || 'Participant' };
                }
                const next = { ...prev };
                delete next[payload.user_id];
                return next;
            });
        };

        convChannel.listen('.connect.typing', handleTyping);
        convChannel.listenForWhisper('typing', (payload) => {
            handleTyping({
                user_id: payload.userId,
                user_name: payload.userName,
                is_typing: payload.isTyping,
            });
        });

        return () => {
            presenceChannelRef.current = null;
            echo.leave(channelName);
        };
    }, [selectedConvId, currentUserId]);

    // Presence heartbeat + resilient adaptive fallback when WebSocket is not connected
    useEffect(() => {
        if (!currentUserId) return;

        connectApi.pingPresence().catch(() => {});
        const heartbeat = setInterval(() => {
            connectApi.pingPresence().catch(() => {});
        }, 45000);

        const fallbackIntervalMs = wsState === 'connected' ? 30000 : 3500;
        const syncTimer = setInterval(() => {
            fetchConversations(true);
            if (wsState !== 'connected' && selectedConvIdRef.current) {
                syncActiveMessages();
            }
        }, fallbackIntervalMs);

        const handleVisibility = () => {
            if (document.visibilityState === 'visible') {
                fetchConversations(true);
                syncActiveMessages();
                if (selectedConvIdRef.current && messagesRef.current.length > 0) {
                    const last = messagesRef.current.filter((m) => m.id).slice(-1)[0];
                    if (last && last.sender_id !== currentUserId) {
                        connectApi.markRead(selectedConvIdRef.current, last.id).catch(() => {});
                    }
                }
            }
        };
        document.addEventListener('visibilitychange', handleVisibility);

        return () => {
            clearInterval(heartbeat);
            clearInterval(syncTimer);
            document.removeEventListener('visibilitychange', handleVisibility);
        };
    }, [currentUserId, wsState, fetchConversations, syncActiveMessages]);

    // Auto-clear stale typing indicators after 4s
    useEffect(() => {
        if (Object.keys(typingUsers).length === 0) return;
        const timer = setTimeout(() => setTypingUsers({}), 4000);
        return () => clearTimeout(timer);
    }, [typingUsers]);

    // Load older paginated messages
    const handleLoadOlder = async () => {
        if (!selectedConvId || loadingOlder || !hasMore) return;
        const firstPersisted = messages.find((m) => m.id);
        if (!firstPersisted) return;

        const container = messagesContainerRef.current;
        const prevScrollHeight = container?.scrollHeight || 0;

        setLoadingOlder(true);
        try {
            const res = await connectApi.getConversation(selectedConvId, { before_id: firstPersisted.id });
            if (res.success) {
                setMessages((prev) => mergeMessages(res.messages || [], prev));
                setHasMore(Boolean(res.has_more));
                requestAnimationFrame(() => {
                    if (container) {
                        container.scrollTop = container.scrollHeight - prevScrollHeight;
                    }
                });
            }
        } catch (err) {
            console.error(err);
        } finally {
            setLoadingOlder(false);
        }
    };

    const emitTypingSignal = (isTyping) => {
        if (!selectedConvId) return;
        if (presenceChannelRef.current) {
            try {
                presenceChannelRef.current.whisper('typing', {
                    userId: currentUserId,
                    userName: user?.name || 'User',
                    isTyping,
                });
            } catch {
                // Ignore whisper errors if not joined
            }
        }

        const now = Date.now();
        if (isTyping && now - lastTypingSentRef.current < 2500) {
            return;
        }
        lastTypingSentRef.current = now;
        if (wsState === 'connected') {
            connectApi.sendTyping(selectedConvId, isTyping).catch(() => {});
        }
    };

    const handleDraftChange = (e) => {
        setDraftText(e.target.value);
        if (composerError) setComposerError('');

        emitTypingSignal(true);
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = setTimeout(() => {
            emitTypingSignal(false);
        }, 2500);
    };

    const handleFileSelect = (e) => {
        const chosen = Array.from(e.target.files || []);
        e.target.value = '';
        if (chosen.length === 0) return;

        const combined = [...pendingFiles, ...chosen];
        if (combined.length > 5) {
            setComposerError('You can attach up to 5 files per message.');
            return;
        }

        for (const file of chosen) {
            const ext = (file.name.split('.').pop() || '').toLowerCase();
            if (!ALLOWED_EXTENSIONS.includes(ext)) {
                setComposerError(`File type ".${ext}" is not allowed.`);
                return;
            }
            if (file.size > 10 * 1024 * 1024) {
                setComposerError(`"${file.name}" exceeds the 10 MB limit.`);
                return;
            }
        }

        setComposerError('');
        setPendingFiles(combined);
    };

    const sendPayload = async ({ text, files, clientTempId, isRetry = false }) => {
        if (!selectedConvId) return;
        const convId = selectedConvId;

        const optimisticMsg = {
            id: null,
            conversation_id: convId,
            sender_id: currentUserId,
            client_temp_id: clientTempId,
            type: files.length > 0 ? 'attachment' : 'text',
            body: text || null,
            attachments: files.map((f) => ({
                original_name: f.name,
                file_size: f.size,
                is_image: f.type.startsWith('image/'),
                preview_url: null,
            })),
            created_at: new Date().toISOString(),
            _localStatus: 'sending',
            _retryFiles: files,
        };

        if (isRetry) {
            setMessages((prev) =>
                prev.map((m) => (m.client_temp_id === clientTempId ? optimisticMsg : m))
            );
        } else {
            setMessages((prev) => [...prev, optimisticMsg]);
            scrollToBottom(true);
        }

        setSending(true);
        setUploadProgress(0);
        setComposerError('');

        try {
            const formData = new FormData();
            if (text) formData.append('body', text);
            formData.append('client_temp_id', clientTempId);
            files.forEach((f) => formData.append('attachments[]', f));

            const res = await connectApi.sendMessage(convId, formData, (evt) => {
                if (evt.total && files.length > 0) {
                    setUploadProgress(Math.round((evt.loaded * 100) / evt.total));
                }
            });

            if (res.success && res.message) {
                setMessages((prev) => mergeMessages(prev, [res.message]));
                if (res.conversation) {
                    setConversations((prev) => {
                        const updated = prev.map((c) => (c.id === convId ? res.conversation : c));
                        return [...updated].sort((a, b) => {
                            const ta = new Date(a.last_message_at || a.created_at || 0).getTime();
                            const tb = new Date(b.last_message_at || b.created_at || 0).getTime();
                            return tb - ta;
                        });
                    });
                    setActiveConversation(res.conversation);
                }
                emitTypingSignal(false);
            }
        } catch (err) {
            const errMsg = err?.response?.data?.message || 'Failed to send message.';
            setComposerError(errMsg);
            setMessages((prev) =>
                prev.map((m) =>
                    m.client_temp_id === clientTempId ? { ...m, _localStatus: 'failed' } : m
                )
            );
        } finally {
            setSending(false);
            setUploadProgress(0);
        }
    };

    const handleSendSubmit = async (e) => {
        e?.preventDefault();
        if (!selectedConvId || sending) return;
        if (activeConversation?.status === 'locked') return;

        const text = draftText.trim();
        const files = [...pendingFiles];

        if (!text && files.length === 0) return;

        const clientTempId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        setDraftText('');
        setPendingFiles([]);
        setShowEmojiPicker(false);

        await sendPayload({ text, files, clientTempId });
    };

    const handleRetryMessage = (failedMsg) => {
        sendPayload({
            text: failedMsg.body || '',
            files: failedMsg._retryFiles || [],
            clientTempId: failedMsg.client_temp_id,
            isRetry: true,
        });
    };

    const filteredConversations = useMemo(() => {
        return conversations.filter((c) => {
            if (typeFilter !== 'all' && c.type !== typeFilter) return false;
            if (!searchQuery.trim()) return true;

            const q = searchQuery.trim().toLowerCase();
            const other = c.other_participant;
            const haystacks = [
                other?.name,
                other?.username,
                other?.user_id_string,
                other?.show_email_publicly ? other?.email : null,
                c.deal?.title,
                c.deal?.deal_id,
                c.last_message?.body,
            ].filter(Boolean);

            return haystacks.some((h) => String(h).toLowerCase().includes(q));
        });
    }, [conversations, typeFilter, searchQuery]);

    const totalUnread = useMemo(
        () => conversations.reduce((sum, c) => sum + (c.unread_count || 0), 0),
        [conversations]
    );

    const isRecipientOnline = (participant) => {
        if (!participant || !participant.show_online_status) return false;
        return onlineUserIds.has(participant.id) || Boolean(participant.is_online);
    };

    const handleNewConversationReady = async (conv) => {
        await fetchConversations(true);
        openConversation(conv.id);
    };

    const handleNavigateToDeal = (deal) => {
        if (!deal) return;
        if (typeof window !== 'undefined') {
            window.history.pushState({ navId: 'Deals' }, '', `/dashboard/deals?deal=${deal.id}`);
        }
        onNavigate?.('Deals');
    };

    const activeOther = activeConversation?.other_participant;
    const activeOtherOnline = isRecipientOnline(activeOther);
    const activeTypingNames = Object.values(typingUsers);

    return (
        <Box>
            {/* Section 2: Page heading must be "Connect" with NO subtitle */}
            <PageHeader title="Connect" mb={{ base: 4, md: 5 }} />

            <Flex
                bg="white"
                borderRadius="2xl"
                borderWidth="1px"
                borderColor="#E2E8F0"
                boxShadow="0 4px 20px rgba(10, 17, 40, 0.04)"
                overflow="hidden"
                h={{ base: 'calc(100vh - 150px)', md: 'calc(100vh - 165px)' }}
                minH="540px"
                maxH="820px"
            >
                {/* LEFT PANEL: Your Conversations */}
                <Flex
                    direction="column"
                    w={{ base: '100%', md: '340px', lg: '370px' }}
                    flexShrink={0}
                    borderRightWidth={{ base: '0px', md: '1px' }}
                    borderColor="#E2E8F0"
                    bg="#FFFFFF"
                    display={{ base: selectedConvId ? 'none' : 'flex', md: 'flex' }}
                >
                    <Box p={4} borderBottomWidth="1px" borderColor="#F1F5F9">
                        <Flex align="center" justify="space-between" mb={3}>
                            <HStack gap={2}>
                                <Heading size="sm" color="#0A1128" fontWeight="800" letterSpacing="-0.01em">
                                    Your Conversations
                                </Heading>
                                {totalUnread > 0 && (
                                    <Badge
                                        bg="#1769FF"
                                        color="white"
                                        borderRadius="full"
                                        fontSize="2xs"
                                        px={2}
                                        py={0.5}
                                        fontWeight="700"
                                    >
                                        {totalUnread}
                                    </Badge>
                                )}
                            </HStack>

                            <Button
                                size="xs"
                                bg="#002147"
                                color="white"
                                _hover={{ bg: '#1769FF' }}
                                borderRadius="lg"
                                px={3}
                                h="32px"
                                fontWeight="700"
                                onClick={() => setNewModalOpen(true)}
                            >
                                <UserPlusIcon size={14} style={{ marginRight: '5px' }} />
                                New Conversation
                            </Button>
                        </Flex>

                        {/* Search Conversations */}
                        <Box position="relative" mb={3}>
                            <Box
                                position="absolute"
                                left="12px"
                                top="50%"
                                transform="translateY(-50%)"
                                color="#94A3B8"
                                pointerEvents="none"
                            >
                                <SearchIcon size={14} />
                            </Box>
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Search conversations or Deal ID..."
                                style={{
                                    width: '100%',
                                    padding: '8px 12px 8px 34px',
                                    borderRadius: '10px',
                                    border: '1px solid #E2E8F0',
                                    backgroundColor: '#F8FAFC',
                                    fontSize: '12.5px',
                                    color: '#0A1128',
                                    outline: 'none',
                                }}
                            />
                        </Box>

                        {/* Filter Pills */}
                        <HStack gap={1.5} bg="#F1F5F9" p={1} borderRadius="lg">
                            {[
                                { id: 'all', label: 'All' },
                                { id: 'general', label: 'Direct' },
                                { id: 'deal', label: 'Deals' },
                            ].map((tab) => {
                                const active = typeFilter === tab.id;
                                return (
                                    <Button
                                        key={tab.id}
                                        flex={1}
                                        size="xs"
                                        h="28px"
                                        borderRadius="md"
                                        bg={active ? 'white' : 'transparent'}
                                        color={active ? '#0A1128' : '#64748B'}
                                        fontWeight={active ? '700' : '600'}
                                        shadow={active ? 'xs' : 'none'}
                                        _hover={{ color: '#0A1128' }}
                                        onClick={() => setTypeFilter(tab.id)}
                                    >
                                        {tab.label}
                                    </Button>
                                );
                            })}
                        </HStack>
                    </Box>

                    {/* Conversation List */}
                    <Box
                        flex={1}
                        overflowY="auto"
                        p={2}
                        css={{
                            '&::-webkit-scrollbar': { width: '5px' },
                            '&::-webkit-scrollbar-thumb': { background: '#CBD5E1', borderRadius: '4px' },
                        }}
                    >
                        {loadingList ? (
                            <Flex justify="center" align="center" py={16}>
                                <Spinner size="md" color="#1769FF" />
                            </Flex>
                        ) : filteredConversations.length === 0 ? (
                            <VStack py={12} px={4} textAlign="center" gap={3}>
                                <Flex
                                    w={12}
                                    h={12}
                                    borderRadius="2xl"
                                    bg="#F1F5F9"
                                    color="#64748B"
                                    align="center"
                                    justify="center"
                                >
                                    <ChatIcon size={22} />
                                </Flex>
                                <Text fontSize="xs" fontWeight="700" color="#0A1128">
                                    {searchQuery ? 'No matching conversations' : 'No conversations yet'}
                                </Text>
                                <Text fontSize="2xs" color="#64748B" maxW="230px">
                                    {searchQuery
                                        ? 'Try a different name, deal title, or Deal ID.'
                                        : 'Start a direct conversation using any registered user’s email address.'}
                                </Text>
                                {!searchQuery && (
                                    <Button
                                        size="xs"
                                        bg="#1769FF"
                                        color="white"
                                        borderRadius="lg"
                                        px={4}
                                        onClick={() => setNewModalOpen(true)}
                                    >
                                        Start New Conversation
                                    </Button>
                                )}
                            </VStack>
                        ) : (
                            <VStack gap={1} align="stretch">
                                {filteredConversations.map((c) => {
                                    const isSelected = selectedConvId === c.id;
                                    const other = c.other_participant;
                                    const online = isRecipientOnline(other);
                                    const unread = c.unread_count || 0;
                                    const isDeal = c.type === 'deal';

                                    let previewText = 'Conversation started';
                                    if (c.last_message) {
                                        const prefix = c.last_message.sender_id === currentUserId ? 'You: ' : '';
                                        if (c.last_message.body) {
                                            previewText = `${prefix}${c.last_message.body}`;
                                        } else if (c.last_message.attachments?.length > 0) {
                                            previewText = `${prefix}Sent an attachment`;
                                        }
                                    }

                                    return (
                                        <Flex
                                            key={c.id}
                                            as="button"
                                            type="button"
                                            w="100%"
                                            textAlign="left"
                                            gap={3}
                                            p={3}
                                            borderRadius="xl"
                                            align="center"
                                            position="relative"
                                            bg={isSelected ? '#EEF6FF' : 'transparent'}
                                            borderWidth="1px"
                                            borderColor={isSelected ? '#BFDBFE' : 'transparent'}
                                            _hover={{ bg: isSelected ? '#EEF6FF' : '#F8FAFC' }}
                                            transition="all 0.15s ease"
                                            cursor="pointer"
                                            onClick={() => openConversation(c.id)}
                                        >
                                            <UserAvatar
                                                name={other?.name || 'Member'}
                                                src={other?.profile_photo}
                                                size="md"
                                                isVerified={other?.is_verified}
                                                isOnline={online}
                                            />

                                            <Box flex={1} minW={0}>
                                                <Flex justify="space-between" align="center" gap={2}>
                                                    <HStack gap={1.5} minW={0} flex={1}>
                                                        <Text
                                                            fontSize="13px"
                                                            fontWeight={unread > 0 || isSelected ? '800' : '700'}
                                                            color="#0A1128"
                                                            truncate
                                                        >
                                                            {other?.name || 'Counterparty'}
                                                        </Text>
                                                        {c.status === 'locked' && (
                                                            <LockIcon size={11} color="#DC2626" />
                                                        )}
                                                    </HStack>
                                                    <Text
                                                        fontSize="2xs"
                                                        color={unread > 0 ? '#1769FF' : '#94A3B8'}
                                                        fontWeight={unread > 0 ? '700' : '500'}
                                                        flexShrink={0}
                                                    >
                                                        {formatListTime(c.last_message_at || c.created_at)}
                                                    </Text>
                                                </Flex>

                                                {isDeal && c.deal && (
                                                    <HStack gap={1} mt={0.5} mb={0.5}>
                                                        <Badge
                                                            bg="#EFF6FF"
                                                            color="#1D4ED8"
                                                            borderWidth="1px"
                                                            borderColor="#DBEAFE"
                                                            fontSize="3xs"
                                                            px={1.5}
                                                            py={0}
                                                            borderRadius="sm"
                                                            display="inline-flex"
                                                            alignItems="center"
                                                            gap={1}
                                                        >
                                                            <BriefcaseIcon size={10} />
                                                            #{c.deal.deal_id} • {c.deal.title}
                                                        </Badge>
                                                    </HStack>
                                                )}

                                                <Flex justify="space-between" align="center" gap={2} mt={0.5}>
                                                    <Text
                                                        fontSize="xs"
                                                        color={unread > 0 ? '#0A1128' : '#64748B'}
                                                        fontWeight={unread > 0 ? '600' : '400'}
                                                        truncate
                                                    >
                                                        {previewText}
                                                    </Text>
                                                    {unread > 0 && (
                                                        <Badge
                                                            bg="#1769FF"
                                                            color="white"
                                                            borderRadius="full"
                                                            fontSize="3xs"
                                                            minW="18px"
                                                            h="18px"
                                                            display="inline-flex"
                                                            alignItems="center"
                                                            justifyContent="center"
                                                            px={1.5}
                                                            fontWeight="800"
                                                        >
                                                            {unread > 99 ? '99+' : unread}
                                                        </Badge>
                                                    )}
                                                </Flex>
                                            </Box>
                                        </Flex>
                                    );
                                })}
                            </VStack>
                        )}
                    </Box>
                </Flex>

                {/* RIGHT PANEL: Active Conversation or Intentional Empty State */}
                <Flex
                    direction="column"
                    flex={1}
                    minW={0}
                    bg="#F8FAFC"
                    display={{ base: selectedConvId ? 'flex' : 'none', md: 'flex' }}
                >
                    {!selectedConvId || !activeConversation ? (
                        <Flex
                            flex={1}
                            direction="column"
                            align="center"
                            justify="center"
                            p={8}
                            textAlign="center"
                            bg="#F8FAFC"
                        >
                            <Flex
                                w={16}
                                h={16}
                                borderRadius="2xl"
                                bg="#002147"
                                color="white"
                                align="center"
                                justify="center"
                                mb={5}
                                boxShadow="0 10px 25px rgba(0, 33, 71, 0.16)"
                            >
                                <ChatIcon size={28} />
                            </Flex>
                            <Heading size="md" color="#0A1128" fontWeight="800" mb={2}>
                                MigratePay Connect
                            </Heading>
                            <Text fontSize="sm" color="#64748B" maxW="380px" lineHeight="1.6" mb={6}>
                                Communicate securely with verified counterparties or coordinate active escrow deals in real time.
                            </Text>
                            <Button
                                bg="#1769FF"
                                color="white"
                                _hover={{ bg: '#1358D8' }}
                                borderRadius="xl"
                                px={6}
                                h="42px"
                                fontWeight="700"
                                fontSize="sm"
                                onClick={() => setNewModalOpen(true)}
                            >
                                <UserPlusIcon size={16} style={{ marginRight: '8px' }} />
                                Start New Conversation
                            </Button>
                        </Flex>
                    ) : (
                        <>
                            {/* Active Conversation Header */}
                            <Box bg="white" borderBottomWidth="1px" borderColor="#E2E8F0" px={{ base: 3, md: 5 }} py={3}>
                                <Flex align="center" justify="space-between" gap={3}>
                                    <HStack gap={3} minW={0} flex={1}>
                                        <Button
                                            display={{ base: 'inline-flex', md: 'none' }}
                                            size="sm"
                                            variant="ghost"
                                            p={1}
                                            minW="auto"
                                            onClick={() => {
                                                setSelectedConvId(null);
                                                setActiveConversation(null);
                                            }}
                                            aria-label="Back to conversations"
                                        >
                                            <ArrowLeftIcon size={18} />
                                        </Button>

                                        <Box
                                            cursor={activeOther?.id ? 'pointer' : 'default'}
                                            onClick={() => activeOther?.id && setProfileModalOpen(true)}
                                        >
                                            <UserAvatar
                                                name={activeOther?.name || 'Member'}
                                                src={activeOther?.profile_photo}
                                                size="md"
                                                isVerified={activeOther?.is_verified}
                                                isOnline={activeOtherOnline}
                                            />
                                        </Box>

                                        <Box minW={0} flex={1}>
                                            <HStack gap={2} wrap="wrap">
                                                <Text
                                                    fontSize="sm"
                                                    fontWeight="800"
                                                    color="#0A1128"
                                                    truncate
                                                    cursor={activeOther?.id ? 'pointer' : 'default'}
                                                    _hover={activeOther?.id ? { color: '#1769FF' } : {}}
                                                    onClick={() => activeOther?.id && setProfileModalOpen(true)}
                                                >
                                                    {activeOther?.name || 'Counterparty'}
                                                </Text>
                                                {activeOther?.is_verified && (
                                                    <Badge
                                                        colorPalette="green"
                                                        variant="subtle"
                                                        fontSize="3xs"
                                                        px={2}
                                                        borderRadius="full"
                                                    >
                                                        Verified
                                                    </Badge>
                                                )}
                                            </HStack>

                                            <HStack gap={2} mt={0.5}>
                                                {activeOther?.show_online_status ? (
                                                    <HStack gap={1.5}>
                                                        <Box
                                                            w={2}
                                                            h={2}
                                                            borderRadius="full"
                                                            bg={activeOtherOnline ? '#10B981' : '#CBD5E1'}
                                                        />
                                                        <Text fontSize="2xs" color={activeOtherOnline ? '#059669' : '#64748B'} fontWeight="600">
                                                            {activeOtherOnline ? 'Online' : formatLastSeen(activeOther?.last_seen_at)}
                                                        </Text>
                                                    </HStack>
                                                ) : (
                                                    <Text fontSize="2xs" color="#64748B">
                                                        Direct Participant
                                                    </Text>
                                                )}

                                                {activeOther?.username && (
                                                    <Text fontSize="2xs" color="#94A3B8" display={{ base: 'none', sm: 'inline' }}>
                                                        • @{activeOther.username}
                                                    </Text>
                                                )}
                                            </HStack>
                                        </Box>
                                    </HStack>

                                    <HStack gap={2} flexShrink={0}>
                                        {activeOther?.public_profile_url && (
                                            <Button
                                                size="xs"
                                                variant="outline"
                                                borderColor="#E2E8F0"
                                                color="#334155"
                                                borderRadius="lg"
                                                onClick={() => setProfileModalOpen(true)}
                                            >
                                                Profile
                                                <ExternalLinkIcon size={12} style={{ marginLeft: '5px' }} />
                                            </Button>
                                        )}
                                    </HStack>
                                </Flex>

                                {/* Deal Context Bar */}
                                {activeConversation.type === 'deal' && activeConversation.deal && (
                                    <Flex
                                        mt={2.5}
                                        px={3}
                                        py={2}
                                        borderRadius="xl"
                                        bg="#EEF6FF"
                                        borderWidth="1px"
                                        borderColor="#DBEAFE"
                                        align="center"
                                        justify="space-between"
                                        gap={2}
                                        wrap="wrap"
                                    >
                                        <HStack gap={2} minW={0}>
                                            <BriefcaseIcon size={14} color="#1D4ED8" />
                                            <Text fontSize="xs" fontWeight="800" color="#1E3A8A" fontFamily="mono">
                                                #{activeConversation.deal.deal_id}
                                            </Text>
                                            <Text fontSize="xs" fontWeight="600" color="#1E40AF" truncate maxW={{ base: '180px', sm: '320px' }}>
                                                {activeConversation.deal.title}
                                            </Text>
                                            <Badge colorPalette="blue" variant="subtle" fontSize="3xs" borderRadius="sm">
                                                {activeConversation.deal.status?.replace(/_/g, ' ')}
                                            </Badge>
                                        </HStack>

                                        <Button
                                            size="2xs"
                                            bg="#1769FF"
                                            color="white"
                                            _hover={{ bg: '#1358D8' }}
                                            borderRadius="md"
                                            px={2.5}
                                            onClick={() => handleNavigateToDeal(activeConversation.deal)}
                                        >
                                            View Deal
                                            <ExternalLinkIcon size={11} style={{ marginLeft: '4px' }} />
                                        </Button>
                                    </Flex>
                                )}
                            </Box>

                            {/* Locked Banner */}
                            {activeConversation.status === 'locked' && (
                                <Flex
                                    px={4}
                                    py={2.5}
                                    bg="#FEF2F2"
                                    borderBottomWidth="1px"
                                    borderColor="#FECACA"
                                    align="center"
                                    gap={2}
                                    color="#991B1B"
                                >
                                    <LockIcon size={15} />
                                    <Text fontSize="xs" fontWeight="600">
                                        Conversation locked by administration
                                        {activeConversation.locked_reason ? `: ${activeConversation.locked_reason}` : '.'}
                                    </Text>
                                </Flex>
                            )}

                            {/* Messages Scroll Container */}
                            <Box
                                ref={messagesContainerRef}
                                flex={1}
                                overflowY="auto"
                                px={{ base: 3, md: 5 }}
                                py={4}
                                css={{
                                    '&::-webkit-scrollbar': { width: '6px' },
                                    '&::-webkit-scrollbar-thumb': { background: '#CBD5E1', borderRadius: '4px' },
                                }}
                            >
                                {loadingMessages ? (
                                    <Flex justify="center" align="center" h="100%">
                                        <Spinner size="lg" color="#1769FF" />
                                    </Flex>
                                ) : messages.length === 0 ? (
                                    <Flex direction="column" justify="center" align="center" h="100%" textAlign="center" p={6}>
                                        <Flex
                                            w={12}
                                            h={12}
                                            borderRadius="full"
                                            bg="#EEF6FF"
                                            color="#1769FF"
                                            align="center"
                                            justify="center"
                                            mb={3}
                                        >
                                            <CheckCircleIcon size={22} />
                                        </Flex>
                                        <Text fontSize="sm" fontWeight="700" color="#0A1128">
                                            Start your conversation with {activeOther?.name || 'your counterparty'}
                                        </Text>
                                        <Text fontSize="xs" color="#64748B" mt={1} maxW="320px">
                                            Messages are private to conversation participants and delivered in real time.
                                        </Text>
                                    </Flex>
                                ) : (
                                    <VStack gap={2.5} align="stretch">
                                        {hasMore && (
                                            <Flex justify="center" mb={2}>
                                                <Button
                                                    size="xs"
                                                    variant="outline"
                                                    bg="white"
                                                    borderColor="#CBD5E1"
                                                    borderRadius="full"
                                                    px={4}
                                                    loading={loadingOlder}
                                                    onClick={handleLoadOlder}
                                                >
                                                    Load earlier messages
                                                </Button>
                                            </Flex>
                                        )}

                                        {messages.map((m, idx) => {
                                            const prev = idx > 0 ? messages[idx - 1] : null;
                                            const currentDay = m.created_at ? new Date(m.created_at).toDateString() : '';
                                            const prevDay = prev?.created_at ? new Date(prev.created_at).toDateString() : '';
                                            const showDate = currentDay && currentDay !== prevDay;

                                            return (
                                                <React.Fragment key={m.id || m.client_temp_id || idx}>
                                                    {showDate && (
                                                        <Flex justify="center" my={2}>
                                                            <Badge
                                                                bg="#E2E8F0"
                                                                color="#475569"
                                                                fontSize="3xs"
                                                                fontWeight="700"
                                                                px={3}
                                                                py={1}
                                                                borderRadius="full"
                                                            >
                                                                {formatDateSeparator(m.created_at)}
                                                            </Badge>
                                                        </Flex>
                                                    )}
                                                    <MessageBubble
                                                        message={m}
                                                        currentUserId={currentUserId}
                                                        otherLastReadMessageId={activeConversation.other_last_read_message_id}
                                                        onRetry={handleRetryMessage}
                                                        onImagePreview={(att) => setLightboxImage(att)}
                                                    />
                                                </React.Fragment>
                                            );
                                        })}

                                        {activeTypingNames.length > 0 && (
                                            <Flex justify="flex-start" mt={1}>
                                                <HStack
                                                    gap={2}
                                                    bg="white"
                                                    borderWidth="1px"
                                                    borderColor="#E2E8F0"
                                                    px={3.5}
                                                    py={2}
                                                    borderRadius="full"
                                                    shadow="xs"
                                                >
                                                    <Text fontSize="2xs" color="#64748B" fontWeight="600">
                                                        {activeTypingNames[0]} is typing...
                                                    </Text>
                                                </HStack>
                                            </Flex>
                                        )}

                                        <div ref={messagesEndRef} />
                                    </VStack>
                                )}
                            </Box>

                            {/* Message Composer */}
                            <Box
                                bg="white"
                                borderTopWidth="1px"
                                borderColor="#E2E8F0"
                                px={{ base: 3, md: 5 }}
                                py={3}
                                position="relative"
                            >
                                {composerError && (
                                    <Flex
                                        mb={2.5}
                                        px={3}
                                        py={2}
                                        borderRadius="lg"
                                        bg="#FEF2F2"
                                        borderWidth="1px"
                                        borderColor="#FECACA"
                                        align="center"
                                        justify="space-between"
                                        gap={2}
                                    >
                                        <HStack gap={2} color="#B91C1C">
                                            <AlertCircleIcon size={14} />
                                            <Text fontSize="xs" fontWeight="600">{composerError}</Text>
                                        </HStack>
                                        <Button size="2xs" variant="ghost" onClick={() => setComposerError('')}>
                                            <CloseIcon size={12} />
                                        </Button>
                                    </Flex>
                                )}

                                {pendingFiles.length > 0 && (
                                    <Flex gap={2} wrap="wrap" mb={2.5}>
                                        {pendingFiles.map((file, idx) => (
                                            <HStack
                                                key={`${file.name}-${idx}`}
                                                px={2.5}
                                                py={1.5}
                                                bg="#F1F5F9"
                                                borderRadius="lg"
                                                borderWidth="1px"
                                                borderColor="#CBD5E1"
                                                gap={2}
                                            >
                                                <FileIcon size={13} color="#1769FF" />
                                                <Text fontSize="2xs" fontWeight="600" color="#0A1128" maxW="140px" truncate>
                                                    {file.name}
                                                </Text>
                                                <Button
                                                    size="2xs"
                                                    variant="ghost"
                                                    p={0}
                                                    minW="auto"
                                                    onClick={() =>
                                                        setPendingFiles((prev) => prev.filter((_, i) => i !== idx))
                                                    }
                                                >
                                                    <CloseIcon size={12} />
                                                </Button>
                                            </HStack>
                                        ))}
                                    </Flex>
                                )}

                                {sending && uploadProgress > 0 && uploadProgress < 100 && (
                                    <Box w="100%" h="4px" bg="#E2E8F0" borderRadius="full" overflow="hidden" mb={2}>
                                        <Box h="100%" w={`${uploadProgress}%`} bg="#1769FF" transition="width 0.15s" />
                                    </Box>
                                )}

                                {showEmojiPicker && (
                                    <Box
                                        position="absolute"
                                        bottom="74px"
                                        left={{ base: '12px', md: '20px' }}
                                        bg="white"
                                        borderWidth="1px"
                                        borderColor="#E2E8F0"
                                        borderRadius="xl"
                                        shadow="xl"
                                        p={2.5}
                                        zIndex={50}
                                        w="236px"
                                    >
                                        <Flex wrap="wrap" gap={1}>
                                            {QUICK_EMOJIS.map((em) => (
                                                <Button
                                                    key={em}
                                                    type="button"
                                                    size="xs"
                                                    variant="ghost"
                                                    fontSize="16px"
                                                    p={1}
                                                    minW="32px"
                                                    h="32px"
                                                    _hover={{ bg: '#EEF6FF' }}
                                                    onClick={() => {
                                                        setDraftText((prev) => prev + em);
                                                        setShowEmojiPicker(false);
                                                    }}
                                                >
                                                    {em}
                                                </Button>
                                            ))}
                                        </Flex>
                                    </Box>
                                )}

                                <form onSubmit={handleSendSubmit}>
                                    <Flex
                                        align="flex-end"
                                        gap={2}
                                        bg="#F8FAFC"
                                        borderWidth="1px"
                                        borderColor="#CBD5E1"
                                        borderRadius="xl"
                                        px={2.5}
                                        py={2}
                                        opacity={activeConversation.status === 'locked' ? 0.55 : 1}
                                    >
                                        <input
                                            ref={fileInputRef}
                                            type="file"
                                            multiple
                                            accept={ALLOWED_EXTENSIONS.map((e) => `.${e}`).join(',')}
                                            style={{ display: 'none' }}
                                            onChange={handleFileSelect}
                                        />

                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            color="#64748B"
                                            _hover={{ bg: '#E2E8F0', color: '#0A1128' }}
                                            borderRadius="lg"
                                            p={1.5}
                                            minW="auto"
                                            disabled={activeConversation.status === 'locked'}
                                            onClick={() => fileInputRef.current?.click()}
                                            aria-label="Attach file"
                                            title="Attach files (Images, PDF, Office docs, ZIP up to 10MB)"
                                        >
                                            <PaperclipIcon size={18} />
                                        </Button>

                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            color={showEmojiPicker ? '#1769FF' : '#64748B'}
                                            _hover={{ bg: '#E2E8F0', color: '#0A1128' }}
                                            borderRadius="lg"
                                            p={1.5}
                                            minW="auto"
                                            disabled={activeConversation.status === 'locked'}
                                            onClick={() => setShowEmojiPicker((v) => !v)}
                                            aria-label="Insert emoji"
                                        >
                                            <SmileIcon size={18} />
                                        </Button>

                                        <textarea
                                            rows={1}
                                            value={draftText}
                                            disabled={activeConversation.status === 'locked'}
                                            onChange={handleDraftChange}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter' && !e.shiftKey) {
                                                    e.preventDefault();
                                                    handleSendSubmit();
                                                }
                                            }}
                                            placeholder={
                                                activeConversation.status === 'locked'
                                                    ? 'This conversation is locked'
                                                    : 'Write a message...'
                                            }
                                            style={{
                                                flex: 1,
                                                border: 'none',
                                                background: 'transparent',
                                                resize: 'none',
                                                outline: 'none',
                                                fontSize: '13.5px',
                                                lineHeight: '1.45',
                                                color: '#0A1128',
                                                padding: '6px 4px',
                                                maxHeight: '120px',
                                                fontFamily: 'inherit',
                                            }}
                                        />

                                        <Button
                                            type="submit"
                                            size="sm"
                                            bg="#002147"
                                            color="white"
                                            _hover={{ bg: '#1769FF' }}
                                            borderRadius="lg"
                                            px={3.5}
                                            h="36px"
                                            loading={sending}
                                            disabled={
                                                activeConversation.status === 'locked' ||
                                                (!draftText.trim() && pendingFiles.length === 0)
                                            }
                                            aria-label="Send message"
                                        >
                                            <SendIcon size={15} />
                                        </Button>
                                    </Flex>
                                </form>
                            </Box>
                        </>
                    )}
                </Flex>
            </Flex>

            <NewConversationModal
                isOpen={newModalOpen}
                onClose={() => setNewModalOpen(false)}
                onConversationReady={handleNewConversationReady}
            />

            <RecipientProfileModal
                recipient={activeOther}
                isOpen={profileModalOpen}
                onClose={() => setProfileModalOpen(false)}
            />

            {lightboxImage && (
                <Box
                    position="fixed"
                    inset={0}
                    bg="blackAlpha.800"
                    zIndex={1300}
                    display="flex"
                    flexDirection="column"
                    alignItems="center"
                    justifyContent="center"
                    p={4}
                    onClick={() => setLightboxImage(null)}
                >
                    <HStack mb={3} gap={3} onClick={(e) => e.stopPropagation()}>
                        <Text color="white" fontSize="sm" fontWeight="700">
                            {lightboxImage.original_name}
                        </Text>
                        <a
                            href={lightboxImage.download_url}
                            download={lightboxImage.original_name}
                            style={{
                                color: '#93C5FD',
                                fontSize: '13px',
                                fontWeight: 700,
                                textDecoration: 'underline',
                            }}
                        >
                            Download
                        </a>
                        <Button size="xs" variant="ghost" color="white" onClick={() => setLightboxImage(null)}>
                            <CloseIcon size={18} />
                        </Button>
                    </HStack>
                    <img
                        src={lightboxImage.preview_url}
                        alt={lightboxImage.original_name}
                        style={{
                            maxWidth: '90vw',
                            maxHeight: '80vh',
                            borderRadius: '12px',
                            objectFit: 'contain',
                        }}
                        onClick={(e) => e.stopPropagation()}
                    />
                </Box>
            )}
        </Box>
    );
};

export const ConnectModule = MessagesModule;
export default MessagesModule;
