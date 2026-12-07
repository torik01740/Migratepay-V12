import React, { useState, useEffect, useRef, useCallback } from 'react';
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
    Badge,
    Spinner,
    Portal,
} from '@chakra-ui/react';
import adminApi from '../../../services/adminApi';
import { toaster } from '../../../components/feedback/toaster';
import { MigratePayDatePicker } from '../../../components/common/MigratePayCalendar';
import { getTodayString } from '../../../utils/calendarDate';
import {
    MegaphoneIcon,
    UsersIcon,
    SendIcon,
    ClockIcon,
    EyeIcon,
    MonitorIcon,
    SmartphoneIcon,
    ImageIcon,
    CheckCircleIcon,
    AlertCircleIcon,
    ArrowLeftIcon,
    SearchIcon,
    CloseIcon,
    CopyIcon,
    PlusIcon,
} from '../../../components/common/Icons';

const AUDIENCE_SEGMENTS = [
    { value: 'all', label: 'All Registered Users' },
    { value: 'buyers', label: 'All Buyers' },
    { value: 'sellers', label: 'All Sellers' },
    { value: 'buyers_and_sellers', label: 'Buyers and Sellers' },
    { value: 'staff', label: 'Staff' },
    { value: 'admins', label: 'Administrators' },
    { value: 'verified', label: 'Verified Users' },
    { value: 'unverified', label: 'Unverified Users' },
    { value: 'new_users', label: 'New Users (Last 30 Days)' },
    { value: 'specific', label: 'Specific / Selected Users' },
];

const CATEGORY_OPTIONS = [
    { value: 'announcement', label: 'Platform Announcement', color: '#175CD3', bg: '#EFF6FF' },
    { value: 'promotional', label: 'Promotional Announcement', color: '#C2410C', bg: '#FFF7ED' },
    { value: 'maintenance', label: 'Maintenance', color: '#026AA2', bg: '#F0F9FF' },
    { value: 'security', label: 'Security', color: '#027A48', bg: '#ECFDF3' },
    { value: 'financial', label: 'Financial Update', color: '#3730A3', bg: '#EEF2FF' },
    { value: 'account', label: 'Account Notice', color: '#334155', bg: '#F8FAFC' },
    { value: 'policy', label: 'Policy Update', color: '#6B21A8', bg: '#FAF5FF' },
    { value: 'warning', label: 'Important Warning', color: '#B42318', bg: '#FEF3F2' },
    { value: 'welcome', label: 'Welcome', color: '#0F766E', bg: '#F0FDFA' },
];

const PRIORITY_OPTIONS = [
    { value: 'normal', label: 'Normal', dot: '#10B981' },
    { value: 'high', label: 'High Priority', dot: '#F59E0B' },
    { value: 'urgent', label: 'Urgent Alert', dot: '#EF4444' },
];

const BROADCAST_TEMPLATES = [
    {
        id: 'promo',
        name: 'Promo Offer',
        accent: 'linear-gradient(135deg, #2563EB 0%, #4F46E5 100%)',
        category: 'promotional',
        priority: 'high',
        title: 'Special Offer for Our Valued Users',
        html: '<p>Enjoy <strong>discounted escrow fees</strong> on all verified MigratePay deals this week. Apply your coupon code at checkout to claim instant savings.</p>',
        cta_label: 'Claim Offer',
        cta_url: '/dashboard/deals/new',
    },
    {
        id: 'maintenance',
        name: 'Maintenance',
        accent: 'linear-gradient(135deg, #0284C7 0%, #0EA5E9 100%)',
        category: 'maintenance',
        priority: 'high',
        title: 'Scheduled Payment Gateway Maintenance',
        html: '<p>We are performing a brief infrastructure upgrade to improve wallet settlement speeds. Core escrow funds remain <strong>100% secure</strong> during this window.</p>',
        cta_label: 'View Status',
        cta_url: '/dashboard',
    },
    {
        id: 'security',
        name: 'Security Notice',
        accent: 'linear-gradient(135deg, #059669 0%, #10B981 100%)',
        category: 'security',
        priority: 'urgent',
        title: 'Enable Two-Factor Authentication for Added Protection',
        html: '<p>Protect your MigratePay wallet and withdrawal methods by activating <strong>2FA verification</strong> under Privacy &amp; Security settings.</p>',
        cta_label: 'Review Security',
        cta_url: '/dashboard/security',
    },
    {
        id: 'welcome',
        name: 'Welcome Guide',
        accent: 'linear-gradient(135deg, #7C3AED 0%, #9333EA 100%)',
        category: 'welcome',
        priority: 'normal',
        title: 'Welcome to MigratePay Escrow Command Center',
        html: '<p>Complete your KYC verification and initiate your first milestone-protected escrow agreement in minutes.</p>',
        cta_label: 'Start a Deal',
        cta_url: '/dashboard/deals/new',
    },
];

/**
 * Client-side XSS sanitizer mirroring server-side BroadcastService::sanitizeHtml.
 */
function sanitizeBroadcastHtml(html) {
    if (!html || typeof window === 'undefined') return '';
    const parser = new window.DOMParser();
    const doc = parser.parseFromString(String(html), 'text/html');
    const allowedTags = new Set(['P', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'UL', 'OL', 'LI', 'A', 'SPAN', 'BLOCKQUOTE']);

    const cleanNode = (node) => {
        const children = Array.from(node.childNodes);
        for (const child of children) {
            if (child.nodeType === 1) {
                if (child.tagName === 'SCRIPT' || child.tagName === 'STYLE' || child.tagName === 'IFRAME' || child.tagName === 'OBJECT') {
                    child.remove();
                    continue;
                }
                if (!allowedTags.has(child.tagName)) {
                    cleanNode(child);
                    const frag = doc.createDocumentFragment();
                    while (child.firstChild) frag.appendChild(child.firstChild);
                    child.replaceWith(frag);
                    continue;
                }
                for (const attr of Array.from(child.attributes)) {
                    const name = attr.name.toLowerCase();
                    if (name.startsWith('on') || (name !== 'href' && name !== 'target' && name !== 'rel')) {
                        child.removeAttribute(attr.name);
                    }
                    if (name === 'href') {
                        const val = attr.value.trim();
                        if (/^(javascript|data|vbscript):/i.test(val)) {
                            child.setAttribute('href', '#');
                        }
                    }
                }
                cleanNode(child);
            }
        }
    };
    cleanNode(doc.body);
    return doc.body.innerHTML;
}

export const BroadcastComposerPage = ({ campaignId = null, onBack, onSaved }) => {
    const editorRef = useRef(null);
    const fileInputRef = useRef(null);

    const [loading, setLoading] = useState(Boolean(campaignId));
    const [saving, setSaving] = useState(false);
    const [testSending, setTestSending] = useState(false);
    const [uploadingMedia, setUploadingMedia] = useState(false);

    const [readOnlyMode, setReadOnlyMode] = useState(false);
    const [loadedStatus, setLoadedStatus] = useState('draft');

    // Form state
    const [title, setTitle] = useState('');
    const [messageHtml, setMessageHtml] = useState('<p></p>');
    const [category, setCategory] = useState('promotional');
    const [priority, setPriority] = useState('normal');
    const [audienceType, setAudienceType] = useState('all');
    const [selectedUsers, setSelectedUsers] = useState([]);
    const [excludedUsers, setExcludedUsers] = useState([]);
    const [attachmentUrl, setAttachmentUrl] = useState('');
    const [ctaLabel, setCtaLabel] = useState('');
    const [ctaUrl, setCtaUrl] = useState('');
    const [scheduledAt, setScheduledAt] = useState('');

    // Audience lookup & estimation
    const [userSearchText, setUserSearchText] = useState('');
    const [userSearchResults, setUserSearchResults] = useState([]);
    const [searchingUsers, setSearchingUsers] = useState(false);
    const [audienceEstimate, setAudienceEstimate] = useState({ count: 0, sample: [] });
    const [loadingEstimate, setLoadingEstimate] = useState(false);

    // Preview & Modals
    const [previewDevice, setPreviewDevice] = useState('desktop');
    const [showPreviewModal, setShowPreviewModal] = useState(false);
    const [showScheduleModal, setShowScheduleModal] = useState(false);
    const [showConfirmModal, setShowConfirmModal] = useState(false);
    const [showMediaPicker, setShowMediaPicker] = useState(false);
    const [mediaItems, setMediaItems] = useState([]);

    const setEditorHtml = useCallback((html) => {
        const clean = sanitizeBroadcastHtml(html || '<p></p>');
        setMessageHtml(clean);
        if (editorRef.current && editorRef.current.innerHTML !== clean) {
            editorRef.current.innerHTML = clean;
        }
    }, []);

    // Load campaign if editing existing Draft or Scheduled broadcast
    useEffect(() => {
        if (!campaignId) {
            setReadOnlyMode(false);
            setLoadedStatus('draft');
            return;
        }
        let active = true;
        setLoading(true);
        adminApi.getBroadcast(campaignId)
            .then((res) => {
                if (!active || !res.broadcast) return;
                const b = res.broadcast;
                setTitle(b.title || '');
                setEditorHtml(b.message || '<p></p>');
                setCategory(b.category || 'announcement');
                setPriority(b.priority || 'normal');
                setAudienceType(b.audience_type || 'all');
                setAttachmentUrl(b.attachment_url || '');
                setCtaLabel(b.cta_label || '');
                setCtaUrl(b.cta_url || '');
                if (b.scheduled_at) {
                    setScheduledAt(String(b.scheduled_at).slice(0, 16).replace(' ', 'T'));
                }
                const filters = b.audience_filters || {};
                if (Array.isArray(filters.user_ids)) {
                    setSelectedUsers(filters.user_ids.map((id) => ({ id, name: `User #${id}` })));
                }
                if (Array.isArray(filters.exclude_user_ids)) {
                    setExcludedUsers(filters.exclude_user_ids.map((id) => ({ id, name: `User #${id}` })));
                }
                setLoadedStatus(b.status || 'draft');
                setReadOnlyMode(!['draft', 'scheduled'].includes(b.status));
            })
            .catch((err) => {
                toaster.error({ title: 'Load Error', description: err?.response?.data?.message || 'Unable to load broadcast.' });
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => { active = false; };
    }, [campaignId, setEditorHtml]);

    // Sync initial innerHTML after load
    useEffect(() => {
        if (!loading && editorRef.current && !editorRef.current.innerHTML && messageHtml) {
            editorRef.current.innerHTML = sanitizeBroadcastHtml(messageHtml);
        }
    }, [loading, messageHtml]);

    // Real server-side audience estimation
    const refreshAudienceEstimate = useCallback(async () => {
        setLoadingEstimate(true);
        try {
            const res = await adminApi.previewBroadcastAudience({
                audience_type: audienceType,
                user_ids: selectedUsers.map((u) => u.id).join(','),
                exclude_user_ids: excludedUsers.map((u) => u.id).join(','),
            });
            setAudienceEstimate({
                count: res.count ?? 0,
                sample: res.sample || [],
            });
        } catch {
            // silent fallback
        } finally {
            setLoadingEstimate(false);
        }
    }, [audienceType, selectedUsers, excludedUsers]);

    useEffect(() => {
        const t = setTimeout(() => refreshAudienceEstimate(), 220);
        return () => clearTimeout(t);
    }, [refreshAudienceEstimate]);

    // Search active users when Specific or Exclusions needed
    useEffect(() => {
        const q = userSearchText.trim();
        if (!q && audienceType !== 'specific') {
            setUserSearchResults([]);
            return;
        }
        let cancelled = false;
        setSearchingUsers(true);
        const t = setTimeout(async () => {
            try {
                const res = await adminApi.searchBroadcastUsers(q);
                if (!cancelled) setUserSearchResults(res.users || []);
            } catch {
                if (!cancelled) setUserSearchResults([]);
            } finally {
                if (!cancelled) setSearchingUsers(false);
            }
        }, 250);
        return () => {
            cancelled = true;
            clearTimeout(t);
        };
    }, [userSearchText, audienceType]);

    const applyExecCommand = (cmd, value = null) => {
        if (readOnlyMode || !editorRef.current) return;
        editorRef.current.focus();
        document.execCommand(cmd, false, value);
        setMessageHtml(sanitizeBroadcastHtml(editorRef.current.innerHTML));
    };

    const handleInsertLink = () => {
        const url = window.prompt('Enter safe destination URL (e.g. /dashboard or https://...):', 'https://');
        if (!url || /^(javascript|data|vbscript):/i.test(url.trim())) return;
        applyExecCommand('createLink', url.trim());
    };

    const handleApplyTemplate = (tpl) => {
        if (readOnlyMode) return;
        setTitle(tpl.title);
        setCategory(tpl.category);
        setPriority(tpl.priority);
        setCtaLabel(tpl.cta_label);
        setCtaUrl(tpl.cta_url);
        setEditorHtml(tpl.html);
        toaster.success({ title: 'Template Applied', description: `"${tpl.name}" loaded into editor.` });
    };

    const handleMediaUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setUploadingMedia(true);
        try {
            const fd = new FormData();
            fd.append('file', file);
            fd.append('folder', 'broadcasts');
            const res = await adminApi.uploadMedia(fd);
            const url = res.media?.url || res.url;
            if (url) {
                setAttachmentUrl(url);
                toaster.success({ title: 'Image Attached', description: 'Image uploaded to Media Vault and attached.' });
            }
        } catch (err) {
            toaster.error({ title: 'Upload Failed', description: err?.response?.data?.message || 'Could not upload image.' });
        } finally {
            setUploadingMedia(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const openMediaVaultModal = async () => {
        setShowMediaPicker(true);
        try {
            const res = await adminApi.getMedia({ type: 'image', per_page: 18 });
            setMediaItems(res.media?.data || res.media || []);
        } catch {
            setMediaItems([]);
        }
    };

    const buildPayload = (actionType) => ({
        title: title.trim(),
        message: sanitizeBroadcastHtml(editorRef.current?.innerHTML || messageHtml),
        category,
        priority,
        audience_type: audienceType,
        audience_filters: {
            user_ids: selectedUsers.map((u) => u.id),
            exclude_user_ids: excludedUsers.map((u) => u.id),
        },
        attachment_url: attachmentUrl.trim() || null,
        cta_label: ctaLabel.trim() || null,
        cta_url: ctaUrl.trim() || null,
        action: actionType,
        scheduled_at: actionType === 'schedule' ? scheduledAt : null,
    });

    const validateForm = (actionType) => {
        const plainText = (editorRef.current?.textContent || '').trim();
        if (!title.trim()) {
            toaster.error({ title: 'Title Required', description: 'Please enter a broadcast notification title.' });
            return false;
        }
        if (plainText.length < 2) {
            toaster.error({ title: 'Message Required', description: 'Please enter a notification message.' });
            return false;
        }
        if (audienceType === 'specific' && selectedUsers.length === 0) {
            toaster.error({ title: 'Recipients Required', description: 'Select at least one recipient user.' });
            return false;
        }
        if (actionType === 'send' && audienceEstimate.count === 0) {
            toaster.error({ title: 'Zero Recipients', description: 'No active users match this audience selection.' });
            return false;
        }
        if (actionType === 'schedule' && !scheduledAt) {
            setShowScheduleModal(true);
            return false;
        }
        return true;
    };

    const submitBroadcast = async (actionType) => {
        if (!validateForm(actionType)) return;
        setSaving(true);
        try {
            const payload = buildPayload(actionType);
            if (campaignId && !readOnlyMode) {
                await adminApi.updateBroadcast(campaignId, payload);
            } else {
                await adminApi.createBroadcast(payload);
            }
            const labelMap = {
                draft: 'Broadcast saved as Draft.',
                schedule: 'Broadcast scheduled cleanly.',
                send: 'Broadcast queued & dispatched!',
            };
            toaster.success({ title: 'Success', description: labelMap[actionType] });
            setShowConfirmModal(false);
            setShowScheduleModal(false);
            onSaved?.();
        } catch (err) {
            toaster.error({
                title: 'Save Failed',
                description: err?.response?.data?.message || 'Unable to process broadcast.',
            });
        } finally {
            setSaving(false);
        }
    };

    const handleSendTestToSelf = async () => {
        if (!title.trim()) {
            toaster.error({ title: 'Title Required', description: 'Add a title before sending a test.' });
            return;
        }
        setTestSending(true);
        try {
            const res = await adminApi.sendTestBroadcast({
                title: title.trim(),
                message: sanitizeBroadcastHtml(editorRef.current?.innerHTML || messageHtml) || '<p>Test notification preview</p>',
                category,
            });
            toaster.success({
                title: 'Test Sent',
                description: res.message || 'Test notification delivered strictly to your admin account.',
            });
        } catch (err) {
            toaster.error({ title: 'Test Failed', description: err?.response?.data?.message || 'Unable to send test.' });
        } finally {
            setTestSending(false);
        }
    };

    const handleDuplicateFromReadOnly = async () => {
        if (!campaignId) return;
        try {
            await adminApi.duplicateBroadcast(campaignId);
            toaster.success({ title: 'Duplicated as Draft', description: 'Opening Broadcast Dashboard with editable copy.' });
            onBack?.();
        } catch (err) {
            toaster.error({ title: 'Error', description: err?.response?.data?.message || 'Failed to duplicate.' });
        }
    };

    const activeCategory = CATEGORY_OPTIONS.find((c) => c.value === category) || CATEGORY_OPTIONS[0];
    const activePriority = PRIORITY_OPTIONS.find((p) => p.value === priority) || PRIORITY_OPTIONS[0];
    const activeAudienceLabel = AUDIENCE_SEGMENTS.find((a) => a.value === audienceType)?.label || audienceType;
    const sanitizedPreviewHtml = sanitizeBroadcastHtml(messageHtml);

    if (loading) {
        return (
            <Flex py={20} justify="center" align="center" gap={3}>
                <Spinner size="md" color="#2563EB" />
                <Text fontSize="14px" fontWeight="600" color="#64748B">Loading broadcast composer...</Text>
            </Flex>
        );
    }

    const stepperStep = !title.trim() ? 1 : !(editorRef.current?.textContent || '').trim() ? 2 : 3;

    return (
        <VStack align="stretch" gap={4}>
            {/* Top Header & Stepper */}
            <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" px={5} py={4} boxShadow="0 2px 10px rgba(15,23,42,0.03)">
                <Flex justify="space-between" align={{ base: 'flex-start', md: 'center' }} direction={{ base: 'column', md: 'row' }} gap={3}>
                    <VStack align="flex-start" gap={1}>
                        <HStack gap={2} fontSize="12.5px" color="#64748B" fontWeight="600">
                            <Button
                                size="xs"
                                variant="ghost"
                                px={1.5}
                                color="#2563EB"
                                fontWeight="700"
                                onClick={onBack}
                            >
                                <HStack gap={1}>
                                    <ArrowLeftIcon size={13} color="#2563EB" />
                                    <span>Broadcast Alerts</span>
                                </HStack>
                            </Button>
                            <Text>/</Text>
                            <Text color="#0F172A" fontWeight="800">
                                {campaignId ? (readOnlyMode ? 'View Broadcast' : 'Edit Broadcast') : 'Create Broadcast'}
                            </Text>
                        </HStack>

                        <HStack gap={3} flexWrap="wrap">
                            {[
                                { n: 1, label: 'Audience' },
                                { n: 2, label: 'Content' },
                                { n: 3, label: 'Settings' },
                                { n: 4, label: 'Review' },
                            ].map((st) => {
                                const done = stepperStep >= st.n;
                                return (
                                    <HStack key={st.n} gap={1.5}>
                                        <Flex
                                            w="22px"
                                            h="22px"
                                            borderRadius="full"
                                            bg={done ? '#2563EB' : '#E2E8F0'}
                                            color={done ? 'white' : '#64748B'}
                                            fontSize="11px"
                                            fontWeight="800"
                                            align="center"
                                            justify="center"
                                        >
                                            {st.n}
                                        </Flex>
                                        <Text fontSize="12px" fontWeight={done ? '800' : '600'} color={done ? '#0F172A' : '#94A3B8'}>
                                            {st.label}
                                        </Text>
                                    </HStack>
                                );
                            })}
                        </HStack>
                    </VStack>

                    {readOnlyMode && (
                        <HStack bg="#FFFBEB" borderWidth="1px" borderColor="#FDE68A" borderRadius="xl" px={3.5} py={2} gap={3}>
                            <Text fontSize="12px" fontWeight="700" color="#92400E">
                                Status: {loadedStatus.toUpperCase()} — Sent campaigns are immutable.
                            </Text>
                            <Button size="xs" bg="#155EEF" color="white" borderRadius="lg" onClick={handleDuplicateFromReadOnly}>
                                <HStack gap={1}><CopyIcon size={12} color="white" /><span>Duplicate as Draft</span></HStack>
                            </Button>
                        </HStack>
                    )}
                </Flex>
            </Box>

            {/* 3-Panel Composition Workspace */}
            <Grid templateColumns={{ base: '1fr', xl: '275px 1fr 340px' }} gap={4} alignItems="start">
                {/* LEFT PANEL: Audience Targeting */}
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" p={4} boxShadow="0 2px 10px rgba(15,23,42,0.03)">
                    <Text fontSize="14px" fontWeight="800" color="#0F172A">Audience Targeting</Text>
                    <Text fontSize="12px" color="#64748B" mb={3}>Choose who will receive this broadcast</Text>

                    <VStack align="stretch" gap={1.5}>
                        {AUDIENCE_SEGMENTS.map((seg) => {
                            const selected = audienceType === seg.value;
                            return (
                                <Flex
                                    key={seg.value}
                                    align="center"
                                    gap={2.5}
                                    px={2.5}
                                    py={2}
                                    borderRadius="xl"
                                    borderWidth="1px"
                                    borderColor={selected ? '#2563EB' : 'transparent'}
                                    bg={selected ? '#EFF6FF' : 'transparent'}
                                    cursor={readOnlyMode ? 'default' : 'pointer'}
                                    _hover={readOnlyMode ? {} : { bg: selected ? '#EFF6FF' : '#F8FAFC' }}
                                    onClick={() => !readOnlyMode && setAudienceType(seg.value)}
                                >
                                    <Flex
                                        w="16px"
                                        h="16px"
                                        borderRadius="full"
                                        borderWidth="2px"
                                        borderColor={selected ? '#2563EB' : '#CBD5E1'}
                                        align="center"
                                        justify="center"
                                        flexShrink={0}
                                    >
                                        {selected && <Box w="8px" h="8px" borderRadius="full" bg="#2563EB" />}
                                    </Flex>
                                    <Text fontSize="12.5px" fontWeight={selected ? '800' : '600'} color={selected ? '#1D4ED8' : '#334155'}>
                                        {seg.label}
                                    </Text>
                                </Flex>
                            );
                        })}
                    </VStack>

                    {/* Specific / Exclusion User Search */}
                    <Box mt={3} pt={3} borderTopWidth="1px" borderColor="#F1F5F9">
                        <Text fontSize="11.5px" fontWeight="800" color="#475467" mb={1.5}>
                            {audienceType === 'specific' ? 'Select Recipients *' : 'Optional: Exclude Specific Users'}
                        </Text>
                        <Box position="relative">
                            <Box position="absolute" left={2.5} top="50%" transform="translateY(-50%)" pointerEvents="none">
                                <SearchIcon size={13} color="#94A3B8" />
                            </Box>
                            <Input
                                size="sm"
                                h="32px"
                                pl={7}
                                fontSize="12px"
                                borderRadius="lg"
                                disabled={readOnlyMode}
                                placeholder="Search user name, email or ID..."
                                value={userSearchText}
                                onChange={(e) => setUserSearchText(e.target.value)}
                            />
                        </Box>

                        {searchingUsers && <Text fontSize="11px" color="#64748B" mt={1}>Searching users...</Text>}

                        {userSearchResults.length > 0 && !readOnlyMode && (
                            <VStack align="stretch" gap={1} mt={1.5} maxH="140px" overflowY="auto" borderWidth="1px" borderColor="#E2E8F0" borderRadius="lg" p={1.5}>
                                {userSearchResults.map((u) => (
                                    <Flex
                                        key={u.id}
                                        justify="space-between"
                                        align="center"
                                        px={2}
                                        py={1}
                                        borderRadius="md"
                                        cursor="pointer"
                                        _hover={{ bg: '#EFF6FF' }}
                                        onClick={() => {
                                            if (audienceType === 'specific') {
                                                if (!selectedUsers.some((s) => s.id === u.id)) {
                                                    setSelectedUsers((prev) => [...prev, u]);
                                                }
                                            } else if (!excludedUsers.some((s) => s.id === u.id)) {
                                                setExcludedUsers((prev) => [...prev, u]);
                                            }
                                            setUserSearchText('');
                                            setUserSearchResults([]);
                                        }}
                                    >
                                        <Box minW={0}>
                                            <Text fontSize="11.5px" fontWeight="700" color="#0F172A" truncate>{u.name}</Text>
                                            <Text fontSize="10px" color="#64748B" truncate>{u.email}</Text>
                                        </Box>
                                        <Badge fontSize="9px" colorScheme="blue">{audienceType === 'specific' ? '+ Add' : 'Exclude'}</Badge>
                                    </Flex>
                                ))}
                            </VStack>
                        )}

                        {audienceType === 'specific' && selectedUsers.length > 0 && (
                            <HStack flexWrap="wrap" gap={1.5} mt={2}>
                                {selectedUsers.map((u) => (
                                    <Badge key={u.id} bg="#EFF6FF" color="#1D4ED8" borderRadius="full" px={2} py={0.5} fontSize="10.5px">
                                        {u.name}
                                        {!readOnlyMode && (
                                            <Box as="span" ml={1} cursor="pointer" onClick={() => setSelectedUsers((p) => p.filter((x) => x.id !== u.id))}>×</Box>
                                        )}
                                    </Badge>
                                ))}
                            </HStack>
                        )}

                        {audienceType !== 'specific' && excludedUsers.length > 0 && (
                            <HStack flexWrap="wrap" gap={1.5} mt={2}>
                                {excludedUsers.map((u) => (
                                    <Badge key={u.id} bg="#FEF2F2" color="#B91C1C" borderRadius="full" px={2} py={0.5} fontSize="10.5px">
                                        Excl: {u.name}
                                        {!readOnlyMode && (
                                            <Box as="span" ml={1} cursor="pointer" onClick={() => setExcludedUsers((p) => p.filter((x) => x.id !== u.id))}>×</Box>
                                        )}
                                    </Badge>
                                ))}
                            </HStack>
                        )}
                    </Box>

                    {/* Estimated Recipients Box */}
                    <Box mt={4} bg="#F8FAFC" borderRadius="xl" borderWidth="1px" borderColor="#E2E8F0" p={3}>
                        <Flex align="center" justify="space-between">
                            <Text fontSize="11.5px" fontWeight="700" color="#475467">Estimated Recipients</Text>
                            {loadingEstimate && <Spinner size="xs" color="#2563EB" />}
                        </Flex>
                        <HStack gap={2} mt={1}>
                            <UsersIcon size={18} color="#2563EB" />
                            <Text fontSize="22px" fontWeight="900" color="#0F172A">
                                ~{Number(audienceEstimate.count || 0).toLocaleString()}
                            </Text>
                        </HStack>
                        {audienceEstimate.sample?.length > 0 && (
                            <Text fontSize="10.5px" color="#64748B" mt={1} truncate>
                                Includes: {audienceEstimate.sample.slice(0, 3).map((u) => u.name).join(', ')}
                            </Text>
                        )}
                    </Box>
                </Box>

                {/* CENTER PANEL: Notification Content + Settings */}
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" p={5} boxShadow="0 2px 10px rgba(15,23,42,0.03)">
                    <Grid templateColumns={{ base: '1fr', lg: '1fr 220px' }} gap={5}>
                        {/* Editor Column */}
                        <VStack align="stretch" gap={4}>
                            <Text fontSize="14.5px" fontWeight="800" color="#0F172A">Notification Content</Text>

                            <Box>
                                <Flex justify="space-between" mb={1.5}>
                                    <Text fontSize="12px" fontWeight="700" color="#334155">Title *</Text>
                                    <Text fontSize="11px" fontWeight="700" color={title.length > 90 ? '#DC2626' : '#64748B'}>
                                        {title.length}/100
                                    </Text>
                                </Flex>
                                <Input
                                    h="38px"
                                    borderRadius="xl"
                                    borderColor="#CBD5E1"
                                    fontSize="13px"
                                    maxLength={100}
                                    disabled={readOnlyMode}
                                    placeholder="e.g. Special Offer for Our Valued Users"
                                    value={title}
                                    onChange={(e) => setTitle(e.target.value)}
                                />
                            </Box>

                            <Box>
                                <Text fontSize="12px" fontWeight="700" color="#334155" mb={1.5}>Message *</Text>
                                <Box borderWidth="1px" borderColor="#CBD5E1" borderRadius="xl" overflow="hidden">
                                    {/* Rich-Text Toolbar */}
                                    <Flex bg="#F8FAFC" borderBottomWidth="1px" borderColor="#E2E8F0" px={2.5} py={1.5} gap={1} flexWrap="wrap">
                                        {[
                                            { label: 'B', cmd: 'bold', title: 'Bold', style: { fontWeight: '900' } },
                                            { label: 'I', cmd: 'italic', title: 'Italic', style: { fontStyle: 'italic', fontWeight: '700' } },
                                            { label: 'U', cmd: 'underline', title: 'Underline', style: { textDecoration: 'underline', fontWeight: '700' } },
                                            { label: '• List', cmd: 'insertUnorderedList', title: 'Bullet List' },
                                            { label: '1. List', cmd: 'insertOrderedList', title: 'Numbered List' },
                                        ].map((btn) => (
                                            <Button
                                                key={btn.cmd}
                                                size="xs"
                                                variant="ghost"
                                                h="26px"
                                                px={2}
                                                fontSize="11.5px"
                                                disabled={readOnlyMode}
                                                title={btn.title}
                                                style={btn.style}
                                                onClick={() => applyExecCommand(btn.cmd)}
                                            >
                                                {btn.label}
                                            </Button>
                                        ))}
                                        <Button size="xs" variant="ghost" h="26px" px={2} fontSize="11.5px" disabled={readOnlyMode} onClick={handleInsertLink}>
                                            Link
                                        </Button>
                                        <Button size="xs" variant="ghost" h="26px" px={2} fontSize="11.5px" disabled={readOnlyMode} onClick={() => applyExecCommand('removeFormat')}>
                                            Clear
                                        </Button>
                                    </Flex>

                                    <Box
                                        ref={editorRef}
                                        contentEditable={!readOnlyMode}
                                        suppressContentEditableWarning
                                        minH="138px"
                                        maxH="260px"
                                        overflowY="auto"
                                        p={3}
                                        fontSize="13px"
                                        color="#0F172A"
                                        lineHeight="1.6"
                                        outline="none"
                                        onInput={(e) => setMessageHtml(sanitizeBroadcastHtml(e.currentTarget.innerHTML))}
                                    />
                                </Box>
                            </Box>

                            {/* Attachment Dropzone + CTA fields */}
                            <Box
                                borderWidth="1.5px"
                                borderStyle="dashed"
                                borderColor="#CBD5E1"
                                borderRadius="xl"
                                bg="#F8FAFC"
                                p={3.5}
                            >
                                <Flex justify="space-between" align="center" flexWrap="wrap" gap={2}>
                                    <HStack gap={2.5}>
                                        <ImageIcon size={18} color="#2563EB" />
                                        <Box>
                                            <Text fontSize="12px" fontWeight="700" color="#0F172A">Banner Attachment (Optional)</Text>
                                            <Text fontSize="11px" color="#64748B">Recommended size: 1200 x 400px</Text>
                                        </Box>
                                    </HStack>
                                    {!readOnlyMode && (
                                        <HStack gap={1.5}>
                                            <input
                                                ref={fileInputRef}
                                                type="file"
                                                accept="image/*"
                                                style={{ display: 'none' }}
                                                onChange={handleMediaUpload}
                                            />
                                            <Button
                                                size="xs"
                                                variant="outline"
                                                borderRadius="lg"
                                                disabled={uploadingMedia}
                                                onClick={() => fileInputRef.current?.click()}
                                            >
                                                {uploadingMedia ? 'Uploading...' : 'Upload Image'}
                                            </Button>
                                            <Button size="xs" bg="#EFF6FF" color="#1D4ED8" borderRadius="lg" onClick={openMediaVaultModal}>
                                                Media Vault
                                            </Button>
                                        </HStack>
                                    )}
                                </Flex>
                                {attachmentUrl && (
                                    <Flex mt={2.5} align="center" justify="space-between" bg="white" px={2.5} py={1.5} borderRadius="lg" borderWidth="1px" borderColor="#E2E8F0">
                                        <Text fontSize="11.5px" color="#334155" truncate maxW="300px">{attachmentUrl}</Text>
                                        {!readOnlyMode && (
                                            <Button size="xs" variant="ghost" color="#DC2626" onClick={() => setAttachmentUrl('')}>Remove</Button>
                                        )}
                                    </Flex>
                                )}
                            </Box>

                            <SimpleGrid columns={{ base: 1, sm: 2 }} gap={3}>
                                <Box>
                                    <Text fontSize="11.5px" fontWeight="700" color="#475467" mb={1}>CTA Button Label (Optional)</Text>
                                    <Input
                                        size="sm"
                                        h="34px"
                                        borderRadius="lg"
                                        disabled={readOnlyMode}
                                        placeholder="Claim Now"
                                        value={ctaLabel}
                                        onChange={(e) => setCtaLabel(e.target.value)}
                                    />
                                </Box>
                                <Box>
                                    <Text fontSize="11.5px" fontWeight="700" color="#475467" mb={1}>CTA Destination URL</Text>
                                    <Input
                                        size="sm"
                                        h="34px"
                                        borderRadius="lg"
                                        disabled={readOnlyMode}
                                        placeholder="/dashboard/deals/new"
                                        value={ctaUrl}
                                        onChange={(e) => setCtaUrl(e.target.value)}
                                    />
                                </Box>
                            </SimpleGrid>
                        </VStack>

                        {/* Settings + Template Side Column */}
                        <VStack align="stretch" gap={4}>
                            <Box>
                                <Text fontSize="12px" fontWeight="800" color="#334155" mb={1.5}>Category</Text>
                                <Box
                                    as="select"
                                    w="full"
                                    h="38px"
                                    px={3}
                                    borderRadius="xl"
                                    borderWidth="1px"
                                    borderColor="#CBD5E1"
                                    fontSize="12.5px"
                                    fontWeight="600"
                                    bg="white"
                                    disabled={readOnlyMode}
                                    value={category}
                                    onChange={(e) => setCategory(e.target.value)}
                                >
                                    {CATEGORY_OPTIONS.map((c) => (
                                        <option key={c.value} value={c.value}>{c.label}</option>
                                    ))}
                                </Box>
                            </Box>

                            <Box>
                                <Text fontSize="12px" fontWeight="800" color="#334155" mb={1.5}>Priority</Text>
                                <Box
                                    as="select"
                                    w="full"
                                    h="38px"
                                    px={3}
                                    borderRadius="xl"
                                    borderWidth="1px"
                                    borderColor="#CBD5E1"
                                    fontSize="12.5px"
                                    fontWeight="600"
                                    bg="white"
                                    disabled={readOnlyMode}
                                    value={priority}
                                    onChange={(e) => setPriority(e.target.value)}
                                >
                                    {PRIORITY_OPTIONS.map((p) => (
                                        <option key={p.value} value={p.value}>{p.label}</option>
                                    ))}
                                </Box>
                            </Box>

                            <Box>
                                <Text fontSize="12px" fontWeight="800" color="#334155" mb={1.5}>Schedule (Optional)</Text>
                                <MigratePayDatePicker
                                    h="36px"
                                    size="sm"
                                    borderRadius="xl"
                                    borderColor="#CBD5E1"
                                    enableTime
                                    align="right"
                                    minDate={getTodayString()}
                                    placeholder="Schedule dispatch date & time"
                                    disabled={readOnlyMode}
                                    value={scheduledAt}
                                    onChange={(val) => setScheduledAt(val)}
                                />
                            </Box>

                            <Box>
                                <Text fontSize="12px" fontWeight="800" color="#334155" mb={2}>Quick Templates</Text>
                                <SimpleGrid columns={2} gap={2}>
                                    {BROADCAST_TEMPLATES.map((tpl) => (
                                        <Box
                                            key={tpl.id}
                                            borderRadius="xl"
                                            overflow="hidden"
                                            borderWidth="1px"
                                            borderColor="#E2E8F0"
                                            cursor={readOnlyMode ? 'default' : 'pointer'}
                                            transition="all 0.15s"
                                            _hover={readOnlyMode ? {} : { transform: 'translateY(-1px)', borderColor: '#2563EB' }}
                                            onClick={() => handleApplyTemplate(tpl)}
                                        >
                                            <Box h="34px" background={tpl.accent} display="flex" alignItems="center" justifyContent="center">
                                                <MegaphoneIcon size={15} color="white" />
                                            </Box>
                                            <Text fontSize="10.5px" fontWeight="700" color="#1E293B" textAlign="center" py={1} px={1} truncate>
                                                {tpl.name}
                                            </Text>
                                        </Box>
                                    ))}
                                </SimpleGrid>
                            </Box>
                        </VStack>
                    </Grid>
                </Box>

                {/* RIGHT PANEL: Live Desktop / Mobile Preview */}
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#EAECF0" p={4} boxShadow="0 2px 10px rgba(15,23,42,0.03)">
                    <Flex justify="space-between" align="center" mb={3}>
                        <Text fontSize="14px" fontWeight="800" color="#0F172A">Live Preview</Text>
                        <HStack gap={1} bg="#F1F5F9" p={1} borderRadius="xl">
                            <Button
                                size="xs"
                                h="26px"
                                px={2.5}
                                borderRadius="lg"
                                bg={previewDevice === 'desktop' ? 'white' : 'transparent'}
                                color={previewDevice === 'desktop' ? '#155EEF' : '#64748B'}
                                boxShadow={previewDevice === 'desktop' ? 'xs' : 'none'}
                                fontWeight="700"
                                onClick={() => setPreviewDevice('desktop')}
                            >
                                <HStack gap={1}><MonitorIcon size={12} /><span>Desktop</span></HStack>
                            </Button>
                            <Button
                                size="xs"
                                h="26px"
                                px={2.5}
                                borderRadius="lg"
                                bg={previewDevice === 'mobile' ? 'white' : 'transparent'}
                                color={previewDevice === 'mobile' ? '#155EEF' : '#64748B'}
                                boxShadow={previewDevice === 'mobile' ? 'xs' : 'none'}
                                fontWeight="700"
                                onClick={() => setPreviewDevice('mobile')}
                            >
                                <HStack gap={1}><SmartphoneIcon size={12} /><span>Mobile</span></HStack>
                            </Button>
                        </HStack>
                    </Flex>

                    <Flex justify="center">
                        <Box
                            w={previewDevice === 'mobile' ? '260px' : 'full'}
                            transition="width 0.2s ease"
                            borderRadius="2xl"
                            overflow="hidden"
                            borderWidth="1px"
                            borderColor="#E2E8F0"
                            boxShadow="0 10px 25px rgba(37, 99, 235, 0.14)"
                        >
                            {/* Visual Broadcast Banner Card */}
                            <Box
                                background="linear-gradient(135deg, #1E3A8A 0%, #2563EB 55%, #4F46E5 100%)"
                                color="white"
                                p={4}
                            >
                                <HStack justify="space-between" mb={2}>
                                    <Badge bg="rgba(15, 23, 42, 0.36)" color="white" fontSize="10px" px={2.5} py={0.5} borderRadius="full">
                                        {activeCategory.label}
                                    </Badge>
                                    <HStack gap={1}>
                                        <Box w="7px" h="7px" borderRadius="full" bg={activePriority.dot} />
                                        <Text fontSize="10px" fontWeight="700" color="whiteAlpha.900">{activePriority.label}</Text>
                                    </HStack>
                                </HStack>

                                {attachmentUrl && (
                                    <Box mb={2.5} borderRadius="xl" overflow="hidden" bg="whiteAlpha.200">
                                        <img src={attachmentUrl} alt="Broadcast attachment" style={{ width: '100%', maxHeight: '110px', objectFit: 'cover' }} />
                                    </Box>
                                )}

                                <Text fontSize={previewDevice === 'mobile' ? '14px' : '16px'} fontWeight="900" lineHeight="1.25">
                                    {title || 'Special Offer for Our Valued Users'}
                                </Text>

                                <Box
                                    mt={2}
                                    fontSize="12px"
                                    color="whiteAlpha.900"
                                    lineHeight="1.5"
                                    dangerouslySetInnerHTML={{
                                        __html: sanitizedPreviewHtml.replace(/<[^>]*>/g, '').trim().length > 0
                                            ? sanitizedPreviewHtml
                                            : '<p>Your formatted announcement message will preview live here.</p>',
                                    }}
                                />

                                {(ctaLabel || ctaUrl) && (
                                    <Button
                                        mt={3}
                                        size="xs"
                                        h="30px"
                                        px={3.5}
                                        borderRadius="full"
                                        bg="#FACC15"
                                        color="#0F172A"
                                        fontWeight="800"
                                    >
                                        {ctaLabel || 'Open Link'} →
                                    </Button>
                                )}
                            </Box>

                            <Box bg="#F8FAFC" px={3.5} py={2.5}>
                                <Flex justify="space-between" fontSize="11px" color="#64748B" fontWeight="600">
                                    <Text>Audience: {activeAudienceLabel}</Text>
                                    <Text fontWeight="800" color="#1D4ED8">~{audienceEstimate.count} users</Text>
                                </Flex>
                            </Box>
                        </Box>
                    </Flex>
                </Box>
            </Grid>

            {/* Bottom Sticky Action Footer */}
            <Flex
                bg="white"
                borderRadius="2xl"
                borderWidth="1px"
                borderColor="#EAECF0"
                px={5}
                py={3.5}
                justify="space-between"
                align="center"
                flexWrap="wrap"
                gap={3}
                boxShadow="0 2px 12px rgba(15, 23, 42, 0.04)"
            >
                <HStack gap={2.5} flexWrap="wrap">
                    {!readOnlyMode && (
                        <Button
                            size="sm"
                            variant="outline"
                            borderRadius="xl"
                            borderColor="#CBD5E1"
                            fontWeight="700"
                            disabled={saving}
                            onClick={() => submitBroadcast('draft')}
                        >
                            Save Draft
                        </Button>
                    )}
                    <Button
                        size="sm"
                        variant="outline"
                        borderRadius="xl"
                        borderColor="#CBD5E1"
                        fontWeight="700"
                        disabled={testSending}
                        onClick={handleSendTestToSelf}
                    >
                        <HStack gap={1.5}>
                            <SendIcon size={13} color="#2563EB" />
                            <span>{testSending ? 'Sending Test...' : 'Send Test to My Admin'}</span>
                        </HStack>
                    </Button>
                    <Button
                        size="sm"
                        variant="ghost"
                        borderRadius="xl"
                        fontWeight="700"
                        color="#475467"
                        onClick={() => setShowPreviewModal(true)}
                    >
                        <HStack gap={1.5}>
                            <EyeIcon size={14} />
                            <span>Preview</span>
                        </HStack>
                    </Button>
                </HStack>

                {!readOnlyMode && (
                    <HStack gap={2.5} flexWrap="wrap">
                        <Button
                            size="sm"
                            variant="outline"
                            borderRadius="xl"
                            borderColor="#CBD5E1"
                            fontWeight="700"
                            disabled={saving}
                            onClick={() => {
                                if (!scheduledAt) setShowScheduleModal(true);
                                else submitBroadcast('schedule');
                            }}
                        >
                            <HStack gap={1.5}>
                                <ClockIcon size={14} color="#D97706" />
                                <span>Schedule for Later</span>
                            </HStack>
                        </Button>
                        <Button
                            size="sm"
                            px={5}
                            borderRadius="xl"
                            bg="#155EEF"
                            color="white"
                            fontWeight="800"
                            disabled={saving}
                            _hover={{ bg: '#1D4ED8' }}
                            onClick={() => {
                                if (validateForm('send')) setShowConfirmModal(true);
                            }}
                        >
                            <HStack gap={1.5}>
                                <SendIcon size={14} color="white" />
                                <span>Send Broadcast</span>
                            </HStack>
                        </Button>
                    </HStack>
                )}
            </Flex>

            {/* Full Preview Modal */}
            {showPreviewModal && (
                <Portal>
                    <Flex position="fixed" inset={0} bg="blackAlpha.600" zIndex={1400} align="center" justify="center" p={4}>
                        <Box bg="white" borderRadius="2xl" maxW="540px" w="full" p={5} boxShadow="2xl">
                            <Flex justify="space-between" align="center" mb={4}>
                                <Text fontSize="16px" fontWeight="900" color="#0F172A">Notification Preview</Text>
                                <Button size="xs" variant="ghost" onClick={() => setShowPreviewModal(false)}><CloseIcon size={16} /></Button>
                            </Flex>
                            <Box borderRadius="2xl" overflow="hidden" background="linear-gradient(135deg, #1E3A8A 0%, #2563EB 60%, #4F46E5 100%)" color="white" p={5}>
                                <Badge bg="whiteAlpha.250" color="white" mb={2}>{activeCategory.label}</Badge>
                                <Text fontSize="18px" fontWeight="900">{title || 'Untitled Broadcast'}</Text>
                                <Box mt={2.5} fontSize="13px" dangerouslySetInnerHTML={{ __html: sanitizedPreviewHtml }} />
                                {ctaLabel && (
                                    <Button mt={4} size="sm" borderRadius="full" bg="#FACC15" color="#0F172A" fontWeight="800">
                                        {ctaLabel} →
                                    </Button>
                                )}
                            </Box>
                            <Flex justify="flex-end" mt={4}>
                                <Button size="sm" borderRadius="xl" onClick={() => setShowPreviewModal(false)}>Close Preview</Button>
                            </Flex>
                        </Box>
                    </Flex>
                </Portal>
            )}

            {/* Schedule Modal */}
            {showScheduleModal && (
                <Portal>
                    <Flex position="fixed" inset={0} bg="blackAlpha.600" zIndex={1400} align="center" justify="center" p={4}>
                        <Box bg="white" borderRadius="2xl" maxW="420px" w="full" p={5} boxShadow="2xl">
                            <Text fontSize="16px" fontWeight="900" color="#0F172A" mb={1}>Schedule Broadcast</Text>
                            <Text fontSize="12.5px" color="#64748B" mb={4}>Pick future date and time to dispatch automatically.</Text>
                            <MigratePayDatePicker
                                size="md"
                                borderRadius="xl"
                                enableTime
                                minDate={getTodayString()}
                                placeholder="Select dispatch date & time"
                                value={scheduledAt}
                                onChange={(val) => setScheduledAt(val)}
                            />
                            <HStack justify="flex-end" gap={2} mt={5}>
                                <Button size="sm" variant="outline" borderRadius="xl" onClick={() => setShowScheduleModal(false)}>Cancel</Button>
                                <Button
                                    size="sm"
                                    bg="#155EEF"
                                    color="white"
                                    borderRadius="xl"
                                    disabled={saving || !scheduledAt}
                                    onClick={() => submitBroadcast('schedule')}
                                >
                                    {saving ? 'Scheduling...' : 'Confirm Schedule'}
                                </Button>
                            </HStack>
                        </Box>
                    </Flex>
                </Portal>
            )}

            {/* High-Impact Send Confirmation Safeguard Modal */}
            {showConfirmModal && (
                <Portal>
                    <Flex position="fixed" inset={0} bg="blackAlpha.600" zIndex={1400} align="center" justify="center" p={4}>
                        <Box bg="white" borderRadius="2xl" maxW="460px" w="full" p={6} boxShadow="2xl">
                            <HStack gap={3} mb={3}>
                                <Flex w="42px" h="42px" borderRadius="xl" bg="#EFF6FF" align="center" justify="center">
                                    <AlertCircleIcon size={22} color="#2563EB" />
                                </Flex>
                                <Box>
                                    <Text fontSize="16px" fontWeight="900" color="#0F172A">Confirm Broadcast Dispatch</Text>
                                    <Text fontSize="12px" color="#64748B">This will deliver notifications to active users.</Text>
                                </Box>
                            </HStack>

                            <VStack align="stretch" gap={2} bg="#F8FAFC" borderRadius="xl" p={3.5} borderWidth="1px" borderColor="#E2E8F0" fontSize="12.5px">
                                <Flex justify="space-between"><Text color="#64748B">Title:</Text><Text fontWeight="800" color="#0F172A" maxW="240px" truncate>{title}</Text></Flex>
                                <Flex justify="space-between"><Text color="#64748B">Category:</Text><Text fontWeight="700">{activeCategory.label}</Text></Flex>
                                <Flex justify="space-between"><Text color="#64748B">Priority:</Text><Text fontWeight="700">{activePriority.label}</Text></Flex>
                                <Flex justify="space-between"><Text color="#64748B">Audience:</Text><Text fontWeight="700">{activeAudienceLabel}</Text></Flex>
                                <Flex justify="space-between"><Text color="#64748B">Estimated Recipients:</Text><Text fontWeight="900" color="#1D4ED8">{audienceEstimate.count} Users</Text></Flex>
                            </VStack>

                            <HStack justify="flex-end" gap={2.5} mt={5}>
                                <Button size="sm" variant="outline" borderRadius="xl" onClick={() => setShowConfirmModal(false)}>Review Again</Button>
                                <Button
                                    size="sm"
                                    bg="#155EEF"
                                    color="white"
                                    borderRadius="xl"
                                    fontWeight="800"
                                    disabled={saving}
                                    onClick={() => submitBroadcast('send')}
                                >
                                    {saving ? 'Dispatching...' : `Confirm & Send to ${audienceEstimate.count}`}
                                </Button>
                            </HStack>
                        </Box>
                    </Flex>
                </Portal>
            )}

            {/* Media Vault Picker Modal */}
            {showMediaPicker && (
                <Portal>
                    <Flex position="fixed" inset={0} bg="blackAlpha.600" zIndex={1400} align="center" justify="center" p={4}>
                        <Box bg="white" borderRadius="2xl" maxW="640px" w="full" p={5} boxShadow="2xl">
                            <Flex justify="space-between" align="center" mb={4}>
                                <Text fontSize="16px" fontWeight="900" color="#0F172A">Choose Image from Media Vault</Text>
                                <Button size="xs" variant="ghost" onClick={() => setShowMediaPicker(false)}><CloseIcon size={16} /></Button>
                            </Flex>
                            {mediaItems.length === 0 ? (
                                <Text fontSize="13px" color="#64748B" py={8} textAlign="center">No images found in Media Vault. Upload one using the Upload Image button.</Text>
                            ) : (
                                <SimpleGrid columns={{ base: 2, sm: 3 }} gap={3} maxH="340px" overflowY="auto">
                                    {mediaItems.map((m) => (
                                        <Box
                                            key={m.id}
                                            borderRadius="xl"
                                            overflow="hidden"
                                            borderWidth="1px"
                                            borderColor="#E2E8F0"
                                            cursor="pointer"
                                            _hover={{ borderColor: '#2563EB', boxShadow: 'md' }}
                                            onClick={() => {
                                                setAttachmentUrl(m.url);
                                                setShowMediaPicker(false);
                                            }}
                                        >
                                            <img src={m.url} alt={m.title || 'Media'} style={{ width: '100%', height: '90px', objectFit: 'cover' }} />
                                            <Text fontSize="10.5px" p={1.5} truncate fontWeight="600">{m.title || m.original_name}</Text>
                                        </Box>
                                    ))}
                                </SimpleGrid>
                            )}
                        </Box>
                    </Flex>
                </Portal>
            )}
        </VStack>
    );
};
