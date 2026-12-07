import React, { useState, useEffect, useCallback, useRef } from 'react';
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
    Table,
    Portal,
} from '@chakra-ui/react';
import adminApi from '../../../services/adminApi';
import { toaster } from '../../../components/feedback/toaster';
import { AdminKpiCard, formatMoney, formatDateTime } from '../../../components/admin/AdminUiPrimitives';
import {
    CreditCardIcon,
    CheckCircleIcon,
    PauseIcon,
    TrendingUpIcon,
    AnalyticsIcon,
    PlusIcon,
    SlidersIcon,
    QrCodeIcon,
    LockIcon,
    RefreshIcon,
    MoreVerticalIcon,
    CopyIcon,
    TrashIcon,
    SearchIcon,
    CloseIcon,
    UploadIcon,
    AlertCircleIcon,
    ServerIcon,
    EyeIcon,
} from '../../../components/common/Icons';

const VaultHeroSvg = () => (
    <svg width="96" height="72" viewBox="0 0 96 72" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="62" cy="14" r="9" fill="#FACC15" />
        <circle cx="76" cy="24" r="7" fill="#FDE047" />
        <rect x="14" y="20" width="58" height="42" rx="12" fill="#1E3A8A" stroke="#93C5FD" strokeWidth="1.5" />
        <path d="M18 20L64 12C68 11 72 14 72 18V22H18V20Z" fill="#2563EB" />
        <path d="M62 34C62 28 74 28 74 34V47C74 54 68 58 68 58C68 58 62 54 62 47V34Z" fill="#10B981" stroke="#A7F3D0" strokeWidth="1.5" />
        <polyline points="65 44 67.5 46.5 71 41.5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);

const GatewayVisualBadge = ({ gateway }) => {
    const slug = String(gateway.slug || '').toLowerCase();
    const logo = gateway.logo_url;
    if (logo) {
        return (
            <Flex w="68px" h="54px" borderRadius="xl" bg="white" borderWidth="1px" borderColor="#E2E8F0" align="center" justify="center" p={1.5} flexShrink={0} overflow="hidden">
                <img src={logo} alt={gateway.name} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
            </Flex>
        );
    }
    if (slug.includes('sslcommerz') || gateway.type === 'automated_api') {
        return (
            <Flex w="94px" h="54px" borderRadius="xl" bg="#0F2D6B" color="white" px={2.5} align="center" justify="center" flexShrink={0}>
                <Text fontSize="11px" fontWeight="900" letterSpacing="0.04em" textAlign="center">
                    {slug.includes('ssl') ? 'SSLCOMMERZ' : 'API PAY'}
                </Text>
            </Flex>
        );
    }
    if (gateway.type === 'qr_payment' || slug.includes('qr')) {
        return (
            <Flex w="68px" h="54px" borderRadius="xl" bg="#FFF1F2" borderWidth="1px" borderColor="#FECDD3" align="center" justify="center" flexShrink={0}>
                <QrCodeIcon size={28} color="#E11D48" />
            </Flex>
        );
    }
    if (gateway.type === 'bank_transfer' || slug.includes('bank')) {
        return (
            <Flex w="68px" h="54px" borderRadius="xl" bg="#EFF6FF" borderWidth="1px" borderColor="#BFDBFE" align="center" justify="center" flexShrink={0}>
                <ServerIcon size={26} color="#1D4ED8" />
            </Flex>
        );
    }
    return (
        <Flex w="68px" h="54px" borderRadius="xl" bg="#EEF2FF" borderWidth="1px" borderColor="#C7D2FE" align="center" justify="center" flexShrink={0}>
            <CreditCardIcon size={26} color="#4338CA" />
        </Flex>
    );
};

const GatewayStatusBadge = ({ status, isActive }) => {
    const eff = status || (isActive ? 'active' : 'inactive');
    if (eff === 'maintenance') {
        return <Badge bg="#FFFBEB" color="#B45309" borderWidth="1px" borderColor="#FDE68A" borderRadius="full" px={2.5} py={0.5} fontSize="10.5px" fontWeight="700">Maintenance</Badge>;
    }
    if (eff === 'active' && isActive) {
        return <Badge bg="#ECFDF3" color="#027A48" borderWidth="1px" borderColor="#ABEFC6" borderRadius="full" px={2.5} py={0.5} fontSize="10.5px" fontWeight="700">● Active</Badge>;
    }
    return <Badge bg="#F2F4F7" color="#475467" borderWidth="1px" borderColor="#E4E7EC" borderRadius="full" px={2.5} py={0.5} fontSize="10.5px" fontWeight="700">● Inactive</Badge>;
};

const EMPTY_EDITOR = {
    id: null,
    name: '',
    slug: '',
    type: 'manual_mobile',
    description: '',
    logo_url: '',
    qr_image_url: '',
    currency: 'BDT',
    status: 'active',
    maintenance_message: '',
    display_order: 10,
    min_deposit: '50',
    max_deposit: '250000',
    fee_percentage: '0.00',
    fee_fixed: '0.00',
    account_number: '',
    bank_name: '',
    account_name: '',
    branch_name: '',
    routing_number: '',
    instructions: '',
    confirmation_message: '',
    supported_user_groups: ['all'],
    sandbox_mode: true,
    store_id: '',
    store_password: '',
    api_key: '',
    secret_key: '',
    config: {
        qr_mode: 'manual',
        success_url: '',
        fail_url: '',
        cancel_url: '',
        ipn_url: '',
    },
};

export const PaymentGatewaysModule = () => {
    const logoInputRef = useRef(null);
    const qrInputRef = useRef(null);

    const [gateways, setGateways] = useState([]);
    const [summary, setSummary] = useState({ total_gateways: 0, active_gateways: 0, inactive_gateways: 0, maintenance_gateways: 0, success_rate: 0, total_transactions: 0 });
    const [typesMap, setTypesMap] = useState({});
    const [loading, setLoading] = useState(true);
    const [busyId, setBusyId] = useState(null);
    const [menuOpenId, setMenuOpenId] = useState(null);

    // Unified Editor modal state
    const [editorOpen, setEditorOpen] = useState(false);
    const [editor, setEditor] = useState(EMPTY_EDITOR);
    const [editingRaw, setEditingRaw] = useState(null);
    const [saving, setSaving] = useState(false);
    const [uploadingKind, setUploadingKind] = useState(null);

    // Inspection modals (QR zoom, Account details, Transaction Logs / Analytics)
    const [qrZoomGateway, setQrZoomGateway] = useState(null);
    const [logsOpen, setLogsOpen] = useState(false);
    const [logsGatewayId, setLogsGatewayId] = useState('all');
    const [logsData, setLogsData] = useState({ transactions: [], comparison: [] });
    const [loadingLogs, setLoadingLogs] = useState(false);
    const [logsSearch, setLogsSearch] = useState('');
    const [logsStatus, setLogsStatus] = useState('all');

    const loadVault = useCallback(async () => {
        setLoading(true);
        try {
            const res = await adminApi.getGatewaySettings();
            setGateways(res.gateways || []);
            if (res.summary) setSummary(res.summary);
            if (res.types) setTypesMap(res.types);
        } catch (err) {
            toaster.error({ title: 'Vault Load Error', description: err?.response?.data?.message || 'Unable to fetch payment gateways.' });
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadVault();
    }, [loadVault]);

    const openEditor = (gw = null) => {
        setMenuOpenId(null);
        if (!gw) {
            setEditingRaw(null);
            setEditor({ ...EMPTY_EDITOR, display_order: gateways.length + 1 });
        } else {
            setEditingRaw(gw);
            const cfg = gw.config || {};
            setEditor({
                id: gw.id,
                name: gw.name || '',
                slug: gw.slug || '',
                type: gw.type || 'manual_mobile',
                description: gw.description || '',
                logo_url: gw.logo_url || '',
                qr_image_url: gw.qr_image_url || '',
                currency: gw.currency || 'BDT',
                status: gw.status || (gw.is_active ? 'active' : 'inactive'),
                maintenance_message: gw.maintenance_message || '',
                display_order: gw.display_order ?? 10,
                min_deposit: String(gw.min_deposit ?? '10.00'),
                max_deposit: String(gw.max_deposit ?? '500000.00'),
                fee_percentage: String(gw.fee_percentage ?? '0.00'),
                fee_fixed: String(gw.fee_fixed ?? '0.00'),
                account_number: gw.account_number || '',
                bank_name: gw.bank_name || '',
                account_name: gw.account_name || '',
                branch_name: gw.branch_name || '',
                routing_number: gw.routing_number || '',
                instructions: gw.instructions || '',
                confirmation_message: gw.confirmation_message || '',
                supported_user_groups: Array.isArray(gw.supported_user_groups) && gw.supported_user_groups.length ? gw.supported_user_groups : ['all'],
                sandbox_mode: Boolean(gw.sandbox_mode),
                store_id: gw.store_id || '',
                store_password: gw.store_password_masked || '',
                api_key: gw.api_key_masked || '',
                secret_key: gw.secret_key_masked || '',
                config: {
                    qr_mode: cfg.qr_mode || 'manual',
                    success_url: cfg.success_url || '',
                    fail_url: cfg.fail_url || '',
                    cancel_url: cfg.cancel_url || '',
                    ipn_url: cfg.ipn_url || '',
                },
            });
        }
        setEditorOpen(true);
    };

    const handleAssetUpload = async (e, kind) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setUploadingKind(kind);
        try {
            const fd = new FormData();
            fd.append('file', file);
            fd.append('kind', kind);
            const res = await adminApi.uploadGatewayAsset(fd);
            if (res.url) {
                setEditor((prev) => ({
                    ...prev,
                    [kind === 'qr' ? 'qr_image_url' : 'logo_url']: res.url,
                }));
                toaster.success({ title: kind === 'qr' ? 'QR Image Uploaded' : 'Logo Uploaded', description: 'Ready to save gateway.' });
            }
        } catch (err) {
            toaster.error({ title: 'Upload Failed', description: err?.response?.data?.message || 'Unable to upload asset.' });
        } finally {
            setUploadingKind(null);
            if (e.target) e.target.value = '';
        }
    };

    const handleSaveEditor = async () => {
        if (!editor.name.trim()) {
            toaster.error({ title: 'Name Required', description: 'Gateway display name cannot be empty.' });
            return;
        }
        setSaving(true);
        try {
            const payload = {
                name: editor.name.trim(),
                slug: editor.slug.trim() || undefined,
                type: editor.type,
                description: editor.description.trim() || null,
                logo_url: editor.logo_url.trim() || null,
                qr_image_url: editor.qr_image_url.trim() || null,
                currency: editor.currency || 'BDT',
                status: editor.status,
                is_active: editor.status === 'active',
                maintenance_message: editor.maintenance_message.trim() || null,
                display_order: Number(editor.display_order) || 1,
                min_deposit: Number(editor.min_deposit) || 10,
                max_deposit: Number(editor.max_deposit) || 500000,
                fee_percentage: Number(editor.fee_percentage) || 0,
                fee_fixed: Number(editor.fee_fixed) || 0,
                account_number: editor.account_number.trim() || null,
                bank_name: editor.bank_name.trim() || null,
                account_name: editor.account_name.trim() || null,
                branch_name: editor.branch_name.trim() || null,
                routing_number: editor.routing_number.trim() || null,
                instructions: editor.instructions.trim() || null,
                confirmation_message: editor.confirmation_message.trim() || null,
                supported_user_groups: editor.supported_user_groups,
                sandbox_mode: Boolean(editor.sandbox_mode),
                store_id: editor.store_id.trim() || null,
                store_password: editor.store_password.trim() || null,
                api_key: editor.api_key.trim() || null,
                secret_key: editor.secret_key.trim() || null,
                config: editor.config,
            };

            if (editor.id) {
                await adminApi.updateGatewaySettings(editor.id, payload);
                toaster.success({ title: 'Gateway Saved', description: `"${editor.name}" synchronized cleanly.` });
            } else {
                await adminApi.createPaymentGateway(payload);
                toaster.success({ title: 'Gateway Created', description: `"${editor.name}" added to Payment Vault.` });
            }
            setEditorOpen(false);
            loadVault();
        } catch (err) {
            toaster.error({ title: 'Save Failed', description: err?.response?.data?.message || 'Unable to save gateway configuration.' });
        } finally {
            setSaving(false);
        }
    };

    const handleToggleStatus = async (gw, targetStatus) => {
        setMenuOpenId(null);
        setBusyId(gw.id);
        try {
            const msg = targetStatus === 'maintenance' ? `${gw.name} is temporarily under maintenance.` : '';
            await adminApi.togglePaymentGatewayStatus(gw.id, targetStatus, msg);
            toaster.success({ title: 'Status Updated', description: `${gw.name} is now ${targetStatus}.` });
            loadVault();
        } catch (err) {
            toaster.error({ title: 'Update Failed', description: err?.response?.data?.message || 'Permission or validation error.' });
        } finally {
            setBusyId(null);
        }
    };

    const handleOrderChange = async (gw, newOrder) => {
        const order = Math.max(1, Number(newOrder) || 1);
        setGateways((prev) => prev.map((g) => (g.id === gw.id ? { ...g, display_order: order } : g)));
        try {
            await adminApi.updateGatewaySettings(gw.id, { display_order: order });
            loadVault();
        } catch (err) {
            toaster.error({ title: 'Reorder Failed', description: err?.response?.data?.message || 'Could not update display order.' });
        }
    };

    const handleTestConnection = async (gw) => {
        setBusyId(gw.id);
        try {
            const res = await adminApi.testPaymentGatewayConnection(gw.id);
            const t = res.test;
            if (t?.ok) {
                toaster.success({ title: 'Connection OK', description: t.message });
            } else {
                toaster.error({ title: 'Connection Check', description: t?.message || 'Gateway configuration needs attention.' });
            }
            loadVault();
        } catch (err) {
            toaster.error({ title: 'Test Error', description: err?.response?.data?.message || 'Unable to execute connection test.' });
        } finally {
            setBusyId(null);
        }
    };

    const handleDuplicate = async (gw) => {
        setMenuOpenId(null);
        setBusyId(gw.id);
        try {
            await adminApi.duplicatePaymentGateway(gw.id);
            toaster.success({ title: 'Gateway Duplicated', description: `"${gw.name} (Copy)" created as inactive.` });
            loadVault();
        } catch (err) {
            toaster.error({ title: 'Duplicate Failed', description: err?.response?.data?.message || 'Failed to duplicate.' });
        } finally {
            setBusyId(null);
        }
    };

    const handleDeleteArchive = async (gw) => {
        setMenuOpenId(null);
        if (!window.confirm(`Archive or delete "${gw.name}"? Gateways with historical deposits are safely archived without deleting past records.`)) return;
        setBusyId(gw.id);
        try {
            const res = await adminApi.deletePaymentGateway(gw.id);
            toaster.success({ title: res.archived ? 'Safely Archived' : 'Deleted', description: res.message });
            loadVault();
        } catch (err) {
            toaster.error({ title: 'Action Failed', description: err?.response?.data?.message || 'Unable to remove gateway.' });
        } finally {
            setBusyId(null);
        }
    };

    const openAnalyticsDrawer = useCallback(async (gatewayId = 'all') => {
        setMenuOpenId(null);
        setLogsGatewayId(String(gatewayId));
        setLogsOpen(true);
        setLoadingLogs(true);
        try {
            const res = await adminApi.getGatewayTransactions({
                gateway_id: gatewayId,
                search: logsSearch || undefined,
                status: logsStatus !== 'all' ? logsStatus : undefined,
            });
            setLogsData({
                transactions: res.transactions || [],
                comparison: res.comparison || [],
            });
        } catch (err) {
            toaster.error({ title: 'Analytics Error', description: err?.response?.data?.message || 'Unable to load gateway analytics.' });
        } finally {
            setLoadingLogs(false);
        }
    }, [logsSearch, logsStatus]);

    useEffect(() => {
        if (logsOpen) {
            const t = setTimeout(() => openAnalyticsDrawer(logsGatewayId), 200);
            return () => clearTimeout(t);
        }
    }, [logsOpen, logsGatewayId, logsSearch, logsStatus, openAnalyticsDrawer]);

    const manualOrStandardGateways = gateways.filter((g) => g.type !== 'automated_api');
    const apiGateways = gateways.filter((g) => g.type === 'automated_api');

    const renderGatewayCard = (gw, isWideApiCard = false) => {
        const enabled = gw.status === 'active' && Boolean(gw.is_active);
        const isApi = gw.type === 'automated_api';
        const isQr = gw.type === 'qr_payment' || Boolean(gw.qr_image_url);
        const isBusy = busyId === gw.id;

        return (
            <Box
                key={gw.id}
                bg="white"
                borderRadius="2xl"
                borderWidth="1px"
                borderColor="#E2E8F0"
                p={5}
                boxShadow="0 2px 12px rgba(15, 23, 42, 0.04)"
                position="relative"
            >
                <Flex direction={{ base: 'column', md: isWideApiCard ? 'row' : 'row' }} justify="space-between" gap={4}>
                    {/* Left Visual + Identity */}
                    <HStack align="flex-start" gap={4} flex={1} minW={0}>
                        <GatewayVisualBadge gateway={gw} />
                        <Box flex={1} minW={0}>
                            <HStack gap={2} flexWrap="wrap">
                                <Text fontSize="15px" fontWeight="800" color="#0F172A">{gw.name}</Text>
                                <GatewayStatusBadge status={gw.status} isActive={gw.is_active} />
                            </HStack>
                            <Text fontSize="12px" color="#64748B" mt={0.5} noOfLines={2}>
                                {gw.description || gw.type_label || 'Payment gateway'}
                            </Text>

                            {/* Info / QR / API Pill Box */}
                            <Box
                                mt={3}
                                bg="#F8FAFC"
                                borderRadius="xl"
                                borderWidth="1px"
                                borderColor="#E2E8F0"
                                px={3}
                                py={2}
                                cursor={isQr || gw.account_number || gw.bank_name ? 'pointer' : 'default'}
                                _hover={{ borderColor: '#CBD5E1' }}
                                onClick={() => {
                                    if (gw.qr_image_url || isQr) setQrZoomGateway(gw);
                                    else openEditor(gw);
                                }}
                            >
                                <HStack justify="space-between" gap={2}>
                                    <HStack gap={2.5} minW={0}>
                                        {gw.qr_image_url ? (
                                            <img src={gw.qr_image_url} alt="QR" style={{ width: '34px', height: '34px', borderRadius: '6px', objectFit: 'cover', border: '1px solid #E2E8F0' }} />
                                        ) : isApi ? (
                                            <LockIcon size={16} color="#1E40AF" />
                                        ) : isQr ? (
                                            <QrCodeIcon size={18} color="#2563EB" />
                                        ) : (
                                            <AlertCircleIcon size={16} color="#2563EB" />
                                        )}
                                        <Box minW={0}>
                                            <Text fontSize="12px" fontWeight="700" color="#0F172A" truncate>
                                                {isApi
                                                    ? (gw.is_configured ? 'API Configured' : 'API Credentials Required')
                                                    : gw.qr_image_url
                                                        ? 'Payment QR Code'
                                                        : gw.bank_name
                                                            ? `Account Details — ${gw.bank_name}`
                                                            : gw.account_number
                                                                ? `Merchant: ${gw.account_number}`
                                                                : 'Configure Instructions & Account'}
                                            </Text>
                                            <Text fontSize="10.5px" color="#64748B" truncate>
                                                {isApi
                                                    ? `Store ID: ${gw.store_id || 'Not set'} · Environment: ${gw.sandbox_mode ? 'Sandbox' : 'Live'}`
                                                    : gw.qr_image_url
                                                        ? 'Click to view full size QR'
                                                        : `Min ৳${Number(gw.min_deposit || 0)} – Max ৳${Number(gw.max_deposit || 0)} · Fee: ${gw.fee_percentage}% + ৳${gw.fee_fixed}`}
                                            </Text>
                                        </Box>
                                    </HStack>
                                    {gw.stats?.total_transactions > 0 && (
                                        <Badge bg="#EFF6FF" color="#1D4ED8" fontSize="10px" borderRadius="full" px={2}>
                                            {gw.stats.total_transactions} tx
                                        </Badge>
                                    )}
                                </HStack>
                            </Box>
                        </Box>
                    </HStack>

                    {/* Right Switch + Display Order + Actions */}
                    <Flex direction="column" justify="space-between" align={{ base: 'flex-start', md: 'flex-end' }} gap={3} flexShrink={0}>
                        <HStack gap={3}>
                            <VStack align={{ base: 'flex-start', md: 'flex-end' }} gap={0.5}>
                                <HStack
                                    as="button"
                                    type="button"
                                    gap={2}
                                    disabled={isBusy}
                                    onClick={() => handleToggleStatus(gw, enabled ? 'inactive' : 'active')}
                                >
                                    <Box
                                        w="38px"
                                        h="22px"
                                        borderRadius="full"
                                        bg={enabled ? '#2563EB' : '#CBD5E1'}
                                        p="2px"
                                        transition="all 0.15s"
                                    >
                                        <Box
                                            w="18px"
                                            h="18px"
                                            borderRadius="full"
                                            bg="white"
                                            transform={enabled ? 'translateX(16px)' : 'translateX(0)'}
                                            transition="transform 0.15s"
                                        />
                                    </Box>
                                    <Text fontSize="12.5px" fontWeight="800" color="#0F172A">
                                        {gw.status === 'maintenance' ? 'Maintenance' : enabled ? 'Enabled' : 'Disabled'}
                                    </Text>
                                </HStack>
                                <Text fontSize="10.5px" color="#64748B">
                                    {gw.status === 'maintenance' ? 'Hidden/Maintenance notice' : enabled ? 'Available for users' : 'Not available for users'}
                                </Text>
                            </VStack>
                        </HStack>

                        {!isWideApiCard && (
                            <Box w="120px">
                                <Text fontSize="11px" fontWeight="700" color="#475467" mb={1}>Display Order</Text>
                                <Input
                                    type="number"
                                    size="xs"
                                    h="30px"
                                    min={1}
                                    max={999}
                                    borderRadius="lg"
                                    borderColor="#CBD5E1"
                                    textAlign="center"
                                    fontWeight="700"
                                    value={gw.display_order ?? 1}
                                    onChange={(e) => handleOrderChange(gw, e.target.value)}
                                />
                            </Box>
                        )}

                        <HStack gap={1.5} position="relative">
                            <Button
                                size="xs"
                                h="32px"
                                px={3}
                                borderRadius="xl"
                                bg={isApi ? '#155EEF' : 'white'}
                                color={isApi ? 'white' : '#334155'}
                                variant={isApi ? 'solid' : 'outline'}
                                borderColor="#CBD5E1"
                                fontWeight="700"
                                onClick={() => openEditor(gw)}
                            >
                                <HStack gap={1.5}>
                                    <SlidersIcon size={13} color={isApi ? 'white' : '#475467'} />
                                    <span>Configure</span>
                                </HStack>
                            </Button>

                            {isApi && (
                                <Button
                                    size="xs"
                                    h="32px"
                                    px={3}
                                    borderRadius="xl"
                                    variant="outline"
                                    borderColor="#CBD5E1"
                                    color="#334155"
                                    fontWeight="700"
                                    disabled={isBusy}
                                    onClick={() => handleTestConnection(gw)}
                                >
                                    {isBusy ? 'Testing...' : 'Test Connection'}
                                </Button>
                            )}

                            <Button
                                size="xs"
                                h="32px"
                                px={3}
                                borderRadius="xl"
                                variant="outline"
                                borderColor="#CBD5E1"
                                color="#334155"
                                fontWeight="700"
                                onClick={() => openAnalyticsDrawer(gw.id)}
                            >
                                <HStack gap={1.5}>
                                    <AnalyticsIcon size={13} color="#475467" />
                                    <span>Analytics</span>
                                </HStack>
                            </Button>

                            <Button
                                size="xs"
                                h="32px"
                                w="32px"
                                p={0}
                                borderRadius="xl"
                                variant="outline"
                                borderColor="#CBD5E1"
                                onClick={() => setMenuOpenId((prev) => (prev === gw.id ? null : gw.id))}
                            >
                                <MoreVerticalIcon size={14} color="#475467" />
                            </Button>

                            {menuOpenId === gw.id && (
                                <VStack
                                    position="absolute"
                                    right={0}
                                    top="36px"
                                    w="180px"
                                    bg="white"
                                    borderRadius="xl"
                                    borderWidth="1px"
                                    borderColor="#E2E8F0"
                                    boxShadow="0 10px 25px rgba(15,23,42,0.14)"
                                    p={1.5}
                                    align="stretch"
                                    gap={0.5}
                                    zIndex={20}
                                >
                                    <Button size="xs" variant="ghost" justifyContent="flex-start" onClick={() => handleTestConnection(gw)}>
                                        Test Config / Connection
                                    </Button>
                                    <Button size="xs" variant="ghost" justifyContent="flex-start" onClick={() => handleToggleStatus(gw, 'maintenance')}>
                                        Maintenance Mode
                                    </Button>
                                    <Button size="xs" variant="ghost" justifyContent="flex-start" onClick={() => handleDuplicate(gw)}>
                                        Duplicate Gateway
                                    </Button>
                                    <Button size="xs" variant="ghost" justifyContent="flex-start" color="#DC2626" onClick={() => handleDeleteArchive(gw)}>
                                        Archive / Delete
                                    </Button>
                                </VStack>
                            )}
                        </HStack>
                    </Flex>
                </Flex>
            </Box>
        );
    };

    return (
        <VStack align="stretch" gap={5}>
            {/* Hero Banner */}
            <Flex
                direction={{ base: 'column', md: 'row' }}
                align={{ base: 'flex-start', md: 'center' }}
                justify="space-between"
                gap={4}
                px={{ base: 5, md: 7 }}
                py={{ base: 5, md: 5 }}
                borderRadius="2xl"
                background="linear-gradient(115deg, #2563EB 0%, #3B82F6 50%, #4F46E5 100%)"
                color="white"
                boxShadow="0 12px 30px rgba(37, 99, 235, 0.22)"
            >
                <HStack gap={5}>
                    <Box display={{ base: 'none', sm: 'block' }}><VaultHeroSvg /></Box>
                    <Box>
                        <Text fontSize={{ base: '20px', md: '24px' }} fontWeight="900">Payment Gateway Vault</Text>
                        <Text fontSize="13.5px" color="whiteAlpha.900" mt={0.5}>
                            Manage, customize, and synchronize payment gateways with user Add Balance
                        </Text>
                    </Box>
                </HStack>

                <HStack gap={2.5} flexWrap="wrap">
                    <Button
                        size="sm"
                        h="38px"
                        px={4}
                        borderRadius="xl"
                        bg="white"
                        color="#1D4ED8"
                        fontWeight="800"
                        onClick={() => openAnalyticsDrawer('all')}
                    >
                        <HStack gap={1.5}>
                            <AnalyticsIcon size={15} color="#1D4ED8" />
                            <span>View Transaction Logs</span>
                        </HStack>
                    </Button>
                    <Button
                        size="sm"
                        h="38px"
                        px={4}
                        borderRadius="xl"
                        bg="#0F172A"
                        color="white"
                        fontWeight="800"
                        _hover={{ bg: '#1E293B' }}
                        onClick={() => openEditor(null)}
                    >
                        <HStack gap={1.5}>
                            <PlusIcon size={15} color="white" />
                            <span>Create New Gateway</span>
                        </HStack>
                    </Button>
                </HStack>
            </Flex>

            {/* 4 KPI Summary Cards */}
            <SimpleGrid columns={{ base: 2, lg: 4 }} gap={4}>
                <AdminKpiCard
                    label="Total Gateways"
                    value={summary.total_gateways}
                    subLabel={`${summary.total_transactions} total deposits`}
                    icon={<CreditCardIcon size={20} color="white" />}
                    iconBg="#2563EB"
                    gradient="linear-gradient(145deg, #EFF6FF 0%, #FFFFFF 82%)"
                    borderColor="#DBEAFE"
                    waveColor="#2563EB"
                />
                <AdminKpiCard
                    label="Active Gateways"
                    value={summary.active_gateways}
                    subLabel="Live on Add Balance"
                    icon={<CheckCircleIcon size={20} color="white" />}
                    iconBg="#10B981"
                    gradient="linear-gradient(145deg, #ECFDF3 0%, #FFFFFF 82%)"
                    borderColor="#D1FAE5"
                    waveColor="#10B981"
                />
                <AdminKpiCard
                    label="Inactive / Maint."
                    value={(summary.inactive_gateways || 0) + (summary.maintenance_gateways || 0)}
                    subLabel={`${summary.maintenance_gateways || 0} in maintenance`}
                    icon={<PauseIcon size={20} color="white" />}
                    iconBg="#F59E0B"
                    gradient="linear-gradient(145deg, #FFFBEB 0%, #FFFFFF 82%)"
                    borderColor="#FDE68A"
                    waveColor="#F59E0B"
                />
                <AdminKpiCard
                    label="Approval Success Rate"
                    value={`${summary.success_rate}%`}
                    subLabel="From real deposits"
                    icon={<TrendingUpIcon size={20} color="white" />}
                    iconBg="#7C3AED"
                    gradient="linear-gradient(145deg, #F5F3FF 0%, #FFFFFF 82%)"
                    borderColor="#EDE9FE"
                    waveColor="#7C3AED"
                />
            </SimpleGrid>

            {/* Gateways List */}
            {loading ? (
                <Flex py={16} justify="center" align="center" gap={3}>
                    <Spinner size="md" color="#2563EB" />
                    <Text fontSize="14px" fontWeight="600" color="#64748B">Loading Payment Gateway Vault...</Text>
                </Flex>
            ) : (
                <VStack align="stretch" gap={4}>
                    <SimpleGrid columns={{ base: 1, xl: 2 }} gap={4}>
                        {manualOrStandardGateways.map((gw) => renderGatewayCard(gw, false))}
                    </SimpleGrid>

                    {apiGateways.map((gw) => renderGatewayCard(gw, true))}
                </VStack>
            )}

            {/* UNIFIED GATEWAY EDITOR MODAL */}
            {editorOpen && (
                <Portal>
                    <Flex position="fixed" inset={0} bg="blackAlpha.600" zIndex={1400} align="center" justify="center" p={4}>
                        <Box bg="white" borderRadius="2xl" maxW="860px" w="full" maxH="92vh" overflowY="auto" p={6} boxShadow="2xl">
                            <Flex justify="space-between" align="center" mb={4} pb={3} borderBottomWidth="1px" borderColor="#E2E8F0">
                                <Box>
                                    <Text fontSize="17px" fontWeight="900" color="#0F172A">
                                        {editor.id ? `Configure Gateway — ${editor.name}` : 'Create Custom Payment Gateway'}
                                    </Text>
                                    <Text fontSize="12px" color="#64748B">
                                        Changes immediately update user-facing Add Balance options, limits, fees, QR codes, and instructions.
                                    </Text>
                                </Box>
                                <Button size="xs" variant="ghost" onClick={() => setEditorOpen(false)}><CloseIcon size={16} /></Button>
                            </Flex>

                            <VStack align="stretch" gap={4}>
                                <SimpleGrid columns={{ base: 1, sm: 3 }} gap={3.5}>
                                    <Box>
                                        <Text fontSize="12px" fontWeight="700" mb={1}>Gateway Name *</Text>
                                        <Input size="sm" h="36px" borderRadius="lg" value={editor.name} onChange={(e) => setEditor((p) => ({ ...p, name: e.target.value }))} placeholder="e.g. Rocket Personal" />
                                    </Box>
                                    <Box>
                                        <Text fontSize="12px" fontWeight="700" mb={1}>Category / Type</Text>
                                        <Box
                                            as="select"
                                            w="full"
                                            h="36px"
                                            px={2.5}
                                            borderWidth="1px"
                                            borderColor="#CBD5E1"
                                            borderRadius="lg"
                                            fontSize="12.5px"
                                            bg="white"
                                            value={editor.type}
                                            onChange={(e) => setEditor((p) => ({ ...p, type: e.target.value }))}
                                        >
                                            {Object.entries(typesMap).length > 0
                                                ? Object.entries(typesMap).map(([k, v]) => <option key={k} value={k}>{v}</option>)
                                                : (
                                                    <>
                                                        <option value="manual_mobile">Manual Mobile Banking</option>
                                                        <option value="bank_transfer">Bank Transfer</option>
                                                        <option value="qr_payment">QR Payment</option>
                                                        <option value="automated_api">Automated API Payment</option>
                                                        <option value="other">Other</option>
                                                    </>
                                                )}
                                        </Box>
                                    </Box>
                                    <Box>
                                        <Text fontSize="12px" fontWeight="700" mb={1}>Status</Text>
                                        <Box
                                            as="select"
                                            w="full"
                                            h="36px"
                                            px={2.5}
                                            borderWidth="1px"
                                            borderColor="#CBD5E1"
                                            borderRadius="lg"
                                            fontSize="12.5px"
                                            bg="white"
                                            value={editor.status}
                                            onChange={(e) => setEditor((p) => ({ ...p, status: e.target.value }))}
                                        >
                                            <option value="active">Active (Available)</option>
                                            <option value="inactive">Inactive (Disabled)</option>
                                            <option value="maintenance">Maintenance Mode</option>
                                        </Box>
                                    </Box>
                                </SimpleGrid>

                                {editor.status === 'maintenance' && (
                                    <Box bg="#FFFBEB" borderWidth="1px" borderColor="#FDE68A" borderRadius="xl" p={3}>
                                        <Text fontSize="11.5px" fontWeight="700" color="#92400E" mb={1}>Maintenance Notice Message</Text>
                                        <Input
                                            size="sm"
                                            bg="white"
                                            borderRadius="lg"
                                            value={editor.maintenance_message}
                                            onChange={(e) => setEditor((p) => ({ ...p, maintenance_message: e.target.value }))}
                                            placeholder="Temporarily unavailable due to settlement bank maintenance."
                                        />
                                    </Box>
                                )}

                                <SimpleGrid columns={{ base: 1, sm: 2 }} gap={3.5}>
                                    <Box>
                                        <Text fontSize="12px" fontWeight="700" mb={1}>Description (User-Facing)</Text>
                                        <Input size="sm" h="36px" borderRadius="lg" value={editor.description} onChange={(e) => setEditor((p) => ({ ...p, description: e.target.value }))} placeholder="Short user-facing description" />
                                    </Box>
                                    <SimpleGrid columns={3} gap={2}>
                                        <Box>
                                            <Text fontSize="11.5px" fontWeight="700" mb={1}>Order</Text>
                                            <Input type="number" size="sm" h="36px" borderRadius="lg" value={editor.display_order} onChange={(e) => setEditor((p) => ({ ...p, display_order: e.target.value }))} />
                                        </Box>
                                        <Box>
                                            <Text fontSize="11.5px" fontWeight="700" mb={1}>Currency</Text>
                                            <Input size="sm" h="36px" borderRadius="lg" value={editor.currency} onChange={(e) => setEditor((p) => ({ ...p, currency: e.target.value }))} />
                                        </Box>
                                        <Box>
                                            <Text fontSize="11.5px" fontWeight="700" mb={1}>Slug</Text>
                                            <Input size="sm" h="36px" borderRadius="lg" value={editor.slug} onChange={(e) => setEditor((p) => ({ ...p, slug: e.target.value }))} placeholder="auto" />
                                        </Box>
                                    </SimpleGrid>
                                </SimpleGrid>

                                {/* Limits & Fees */}
                                <SimpleGrid columns={{ base: 2, sm: 4 }} gap={3}>
                                    <Box>
                                        <Text fontSize="11.5px" fontWeight="700" mb={1}>Min Deposit</Text>
                                        <Input type="number" step="0.01" size="sm" h="34px" borderRadius="lg" value={editor.min_deposit} onChange={(e) => setEditor((p) => ({ ...p, min_deposit: e.target.value }))} />
                                    </Box>
                                    <Box>
                                        <Text fontSize="11.5px" fontWeight="700" mb={1}>Max Deposit</Text>
                                        <Input type="number" step="0.01" size="sm" h="34px" borderRadius="lg" value={editor.max_deposit} onChange={(e) => setEditor((p) => ({ ...p, max_deposit: e.target.value }))} />
                                    </Box>
                                    <Box>
                                        <Text fontSize="11.5px" fontWeight="700" mb={1}>Fee (%)</Text>
                                        <Input type="number" step="0.01" size="sm" h="34px" borderRadius="lg" value={editor.fee_percentage} onChange={(e) => setEditor((p) => ({ ...p, fee_percentage: e.target.value }))} />
                                    </Box>
                                    <Box>
                                        <Text fontSize="11.5px" fontWeight="700" mb={1}>Fixed Fee</Text>
                                        <Input type="number" step="0.01" size="sm" h="34px" borderRadius="lg" value={editor.fee_fixed} onChange={(e) => setEditor((p) => ({ ...p, fee_fixed: e.target.value }))} />
                                    </Box>
                                </SimpleGrid>

                                {/* Logo & QR Uploads */}
                                <SimpleGrid columns={{ base: 1, sm: 2 }} gap={3.5}>
                                    <Box bg="#F8FAFC" p={3} borderRadius="xl" borderWidth="1px" borderColor="#E2E8F0">
                                        <Flex justify="space-between" align="center" mb={2}>
                                            <Text fontSize="12px" fontWeight="700">Gateway Logo</Text>
                                            <input ref={logoInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => handleAssetUpload(e, 'logo')} />
                                            <Button size="xs" variant="outline" onClick={() => logoInputRef.current?.click()} disabled={uploadingKind === 'logo'}>
                                                <HStack gap={1}><UploadIcon size={12} /><span>{uploadingKind === 'logo' ? 'Uploading...' : 'Upload Logo'}</span></HStack>
                                            </Button>
                                        </Flex>
                                        <Input size="xs" h="30px" bg="white" borderRadius="lg" value={editor.logo_url} onChange={(e) => setEditor((p) => ({ ...p, logo_url: e.target.value }))} placeholder="/assets/images/logo.png or https://..." />
                                    </Box>

                                    <Box bg="#F8FAFC" p={3} borderRadius="xl" borderWidth="1px" borderColor="#E2E8F0">
                                        <Flex justify="space-between" align="center" mb={2}>
                                            <Text fontSize="12px" fontWeight="700">Payment QR Image</Text>
                                            <input ref={qrInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => handleAssetUpload(e, 'qr')} />
                                            <Button size="xs" variant="outline" onClick={() => qrInputRef.current?.click()} disabled={uploadingKind === 'qr'}>
                                                <HStack gap={1}><QrCodeIcon size={12} /><span>{uploadingKind === 'qr' ? 'Uploading...' : 'Upload QR'}</span></HStack>
                                            </Button>
                                        </Flex>
                                        <Input size="xs" h="30px" bg="white" borderRadius="lg" value={editor.qr_image_url} onChange={(e) => setEditor((p) => ({ ...p, qr_image_url: e.target.value }))} placeholder="/storage/gateways/qr.png" />
                                    </Box>
                                </SimpleGrid>

                                {/* Manual Account & Bank Details */}
                                <Box bg="#F8FAFC" p={3.5} borderRadius="xl" borderWidth="1px" borderColor="#E2E8F0">
                                    <Text fontSize="12.5px" fontWeight="800" color="#0F172A" mb={2.5}>Account / Merchant / Bank Details</Text>
                                    <SimpleGrid columns={{ base: 1, sm: 3 }} gap={2.5}>
                                        <Box>
                                            <Text fontSize="11px" fontWeight="700" mb={1}>Account / Merchant No.</Text>
                                            <Input size="sm" h="32px" bg="white" borderRadius="lg" value={editor.account_number} onChange={(e) => setEditor((p) => ({ ...p, account_number: e.target.value }))} placeholder="01700-000000" />
                                        </Box>
                                        <Box>
                                            <Text fontSize="11px" fontWeight="700" mb={1}>Account Title / Holder</Text>
                                            <Input size="sm" h="32px" bg="white" borderRadius="lg" value={editor.account_name} onChange={(e) => setEditor((p) => ({ ...p, account_name: e.target.value }))} />
                                        </Box>
                                        <Box>
                                            <Text fontSize="11px" fontWeight="700" mb={1}>Bank Name</Text>
                                            <Input size="sm" h="32px" bg="white" borderRadius="lg" value={editor.bank_name} onChange={(e) => setEditor((p) => ({ ...p, bank_name: e.target.value }))} />
                                        </Box>
                                        <Box>
                                            <Text fontSize="11px" fontWeight="700" mb={1}>Branch Name</Text>
                                            <Input size="sm" h="32px" bg="white" borderRadius="lg" value={editor.branch_name} onChange={(e) => setEditor((p) => ({ ...p, branch_name: e.target.value }))} />
                                        </Box>
                                        <Box>
                                            <Text fontSize="11px" fontWeight="700" mb={1}>Routing Number</Text>
                                            <Input size="sm" h="32px" bg="white" borderRadius="lg" value={editor.routing_number} onChange={(e) => setEditor((p) => ({ ...p, routing_number: e.target.value }))} />
                                        </Box>
                                        <Box>
                                            <Text fontSize="11px" fontWeight="700" mb={1}>User Eligibility</Text>
                                            <Box
                                                as="select"
                                                w="full"
                                                h="32px"
                                                px={2}
                                                bg="white"
                                                borderWidth="1px"
                                                borderColor="#CBD5E1"
                                                borderRadius="lg"
                                                fontSize="12px"
                                                value={editor.supported_user_groups?.[0] || 'all'}
                                                onChange={(e) => setEditor((p) => ({ ...p, supported_user_groups: [e.target.value] }))}
                                            >
                                                <option value="all">All Registered Users</option>
                                                <option value="verified">KYC Verified Only</option>
                                            </Box>
                                        </Box>
                                    </SimpleGrid>
                                </Box>

                                {/* Bangla QR Mode Selector */}
                                {editor.type === 'qr_payment' && (
                                    <Box bg="#FFF1F2" p={3.5} borderRadius="xl" borderWidth="1px" borderColor="#FECDD3">
                                        <Text fontSize="12.5px" fontWeight="800" color="#9F1239" mb={2}>Bangla QR Mode</Text>
                                        <HStack gap={3}>
                                            <Button
                                                size="xs"
                                                borderRadius="lg"
                                                bg={editor.config?.qr_mode !== 'integrated' ? '#E11D48' : 'white'}
                                                color={editor.config?.qr_mode !== 'integrated' ? 'white' : '#334155'}
                                                onClick={() => setEditor((p) => ({ ...p, config: { ...p.config, qr_mode: 'manual' } }))}
                                            >
                                                Manual QR + Proof Upload
                                            </Button>
                                            <Button
                                                size="xs"
                                                borderRadius="lg"
                                                bg={editor.config?.qr_mode === 'integrated' ? '#E11D48' : 'white'}
                                                color={editor.config?.qr_mode === 'integrated' ? 'white' : '#334155'}
                                                onClick={() => setEditor((p) => ({ ...p, config: { ...p.config, qr_mode: 'integrated' } }))}
                                            >
                                                Integrated Acquiring API
                                            </Button>
                                        </HStack>
                                    </Box>
                                )}

                                {/* Encrypted API / SSLCommerz Credentials */}
                                {(editor.type === 'automated_api' || editor.config?.qr_mode === 'integrated') && (
                                    <Box bg="#EFF6FF" p={4} borderRadius="xl" borderWidth="1px" borderColor="#BFDBFE">
                                        <Flex justify="space-between" align="center" mb={2.5} flexWrap="wrap" gap={2}>
                                            <HStack gap={2}>
                                                <LockIcon size={15} color="#1E40AF" />
                                                <Text fontSize="13px" fontWeight="800" color="#1E3A8A">
                                                    Encrypted API Credentials &amp; Endpoints
                                                </Text>
                                            </HStack>
                                            <HStack gap={2}>
                                                <Badge bg={editor.sandbox_mode ? '#FEF3C7' : '#DCFCE7'} color={editor.sandbox_mode ? '#92400E' : '#166534'} borderRadius="full" px={2.5}>
                                                    {editor.sandbox_mode ? 'Sandbox Mode' : 'Live Production'}
                                                </Badge>
                                                <Button size="xs" bg="white" borderWidth="1px" borderColor="#93C5FD" onClick={() => setEditor((p) => ({ ...p, sandbox_mode: !p.sandbox_mode }))}>
                                                    Switch Mode
                                                </Button>
                                            </HStack>
                                        </Flex>

                                        <SimpleGrid columns={{ base: 1, sm: 2 }} gap={3}>
                                            <Box>
                                                <Text fontSize="11px" fontWeight="700" mb={1}>Store ID / Merchant ID</Text>
                                                <Input size="sm" h="34px" bg="white" borderRadius="lg" value={editor.store_id} onChange={(e) => setEditor((p) => ({ ...p, store_id: e.target.value }))} />
                                            </Box>
                                            <Box>
                                                <Text fontSize="11px" fontWeight="700" mb={1}>Store Password (Encrypted)</Text>
                                                <Input type="password" size="sm" h="34px" bg="white" borderRadius="lg" value={editor.store_password} onChange={(e) => setEditor((p) => ({ ...p, store_password: e.target.value }))} placeholder="Leave masked to preserve existing secret" />
                                            </Box>
                                            <Box>
                                                <Text fontSize="11px" fontWeight="700" mb={1}>API Key (Encrypted)</Text>
                                                <Input type="password" size="sm" h="34px" bg="white" borderRadius="lg" value={editor.api_key} onChange={(e) => setEditor((p) => ({ ...p, api_key: e.target.value }))} />
                                            </Box>
                                            <Box>
                                                <Text fontSize="11px" fontWeight="700" mb={1}>Secret Key (Encrypted)</Text>
                                                <Input type="password" size="sm" h="34px" bg="white" borderRadius="lg" value={editor.secret_key} onChange={(e) => setEditor((p) => ({ ...p, secret_key: e.target.value }))} />
                                            </Box>
                                            <Box>
                                                <Text fontSize="11px" fontWeight="700" mb={1}>Success Callback URL</Text>
                                                <Input size="xs" h="30px" bg="white" borderRadius="lg" value={editor.config?.success_url || ''} onChange={(e) => setEditor((p) => ({ ...p, config: { ...p.config, success_url: e.target.value } }))} placeholder="/api/payments/callback/sslcommerz" />
                                            </Box>
                                            <Box>
                                                <Text fontSize="11px" fontWeight="700" mb={1}>IPN Webhook URL</Text>
                                                <Input size="xs" h="30px" bg="white" borderRadius="lg" value={editor.config?.ipn_url || ''} onChange={(e) => setEditor((p) => ({ ...p, config: { ...p.config, ipn_url: e.target.value } }))} placeholder="/api/payments/webhook/sslcommerz" />
                                            </Box>
                                        </SimpleGrid>

                                        {editingRaw?.integration_logs?.length > 0 && (
                                            <Box mt={3} pt={2.5} borderTopWidth="1px" borderColor="#BFDBFE">
                                                <Text fontSize="11px" fontWeight="800" color="#1E3A8A" mb={1}>Recent Integration Logs</Text>
                                                <VStack align="stretch" gap={1} maxH="90px" overflowY="auto">
                                                    {editingRaw.integration_logs.slice(0, 5).map((lg, idx) => (
                                                        <Text key={idx} fontSize="10.5px" color="#334155">
                                                            [{lg.outcome?.toUpperCase()}] {lg.action}: {lg.detail}
                                                        </Text>
                                                    ))}
                                                </VStack>
                                            </Box>
                                        )}
                                    </Box>
                                )}

                                <Box>
                                    <Text fontSize="12px" fontWeight="700" mb={1}>Payment Instructions (User-Facing)</Text>
                                    <Textarea rows={2} borderRadius="xl" fontSize="12.5px" value={editor.instructions} onChange={(e) => setEditor((p) => ({ ...p, instructions: e.target.value }))} placeholder="Instructions displayed on user Add Balance..." />
                                </Box>
                                <Box>
                                    <Text fontSize="12px" fontWeight="700" mb={1}>Custom Confirmation Message</Text>
                                    <Input size="sm" h="34px" borderRadius="lg" value={editor.confirmation_message} onChange={(e) => setEditor((p) => ({ ...p, confirmation_message: e.target.value }))} placeholder="Shown after submitting deposit request." />
                                </Box>

                                <Flex justify="flex-end" gap={2.5} pt={3} borderTopWidth="1px" borderColor="#E2E8F0">
                                    <Button size="sm" variant="outline" borderRadius="xl" onClick={() => setEditorOpen(false)}>Cancel</Button>
                                    <Button size="sm" bg="#155EEF" color="white" borderRadius="xl" fontWeight="800" disabled={saving} onClick={handleSaveEditor}>
                                        {saving ? 'Saving...' : editor.id ? 'Save Gateway Changes' : 'Create Gateway'}
                                    </Button>
                                </Flex>
                            </VStack>
                        </Box>
                    </Flex>
                </Portal>
            )}

            {/* QR ZOOM & DETAILS MODAL */}
            {qrZoomGateway && (
                <Portal>
                    <Flex position="fixed" inset={0} bg="blackAlpha.600" zIndex={1400} align="center" justify="center" p={4}>
                        <Box bg="white" borderRadius="2xl" maxW="420px" w="full" p={5} textAlign="center" boxShadow="2xl">
                            <Flex justify="space-between" align="center" mb={3}>
                                <Text fontSize="15px" fontWeight="800">{qrZoomGateway.name} — Payment QR</Text>
                                <Button size="xs" variant="ghost" onClick={() => setQrZoomGateway(null)}><CloseIcon size={15} /></Button>
                            </Flex>
                            {qrZoomGateway.qr_image_url ? (
                                <img src={qrZoomGateway.qr_image_url} alt="Payment QR" style={{ maxWidth: '240px', margin: '0 auto', borderRadius: '12px', border: '1px solid #E2E8F0' }} />
                            ) : (
                                <Flex py={8} direction="column" align="center" gap={2} bg="#F8FAFC" borderRadius="xl">
                                    <QrCodeIcon size={48} color="#94A3B8" />
                                    <Text fontSize="12px" color="#64748B">No QR image uploaded yet. Upload one via Configure.</Text>
                                </Flex>
                            )}
                            {qrZoomGateway.account_number && (
                                <Text fontSize="13px" fontWeight="800" color="#1D4ED8" mt={3}>Account: {qrZoomGateway.account_number}</Text>
                            )}
                            <Button mt={4} size="sm" w="full" bg="#155EEF" color="white" borderRadius="xl" onClick={() => { const g = qrZoomGateway; setQrZoomGateway(null); openEditor(g); }}>
                                Edit Gateway QR / Instructions
                            </Button>
                        </Box>
                    </Flex>
                </Portal>
            )}

            {/* TRANSACTION LOGS & ANALYTICS MODAL */}
            {logsOpen && (
                <Portal>
                    <Flex position="fixed" inset={0} bg="blackAlpha.600" zIndex={1400} align="center" justify="center" p={4}>
                        <Box bg="white" borderRadius="2xl" maxW="960px" w="full" maxH="90vh" overflowY="auto" p={6} boxShadow="2xl">
                            <Flex justify="space-between" align="center" mb={4}>
                                <Box>
                                    <Text fontSize="17px" fontWeight="900" color="#0F172A">Gateway Transaction Logs &amp; Comparison</Text>
                                    <Text fontSize="12px" color="#64748B">Real deposit transactions, volumes, fees, and success rates across gateways.</Text>
                                </Box>
                                <Button size="xs" variant="ghost" onClick={() => setLogsOpen(false)}><CloseIcon size={16} /></Button>
                            </Flex>

                            {/* Gateway Comparison Table */}
                            <Box mb={5} borderWidth="1px" borderColor="#E2E8F0" borderRadius="xl" overflowX="auto">
                                <Table.Root size="sm">
                                    <Table.Header bg="#F8FAFC">
                                        <Table.Row>
                                            <Table.ColumnHeader py={2} px={3} fontSize="11px">Gateway</Table.ColumnHeader>
                                            <Table.ColumnHeader py={2} px={3} fontSize="11px" textAlign="right">Total</Table.ColumnHeader>
                                            <Table.ColumnHeader py={2} px={3} fontSize="11px" textAlign="right">Approved</Table.ColumnHeader>
                                            <Table.ColumnHeader py={2} px={3} fontSize="11px" textAlign="right">Pending</Table.ColumnHeader>
                                            <Table.ColumnHeader py={2} px={3} fontSize="11px" textAlign="right">Rejected</Table.ColumnHeader>
                                            <Table.ColumnHeader py={2} px={3} fontSize="11px" textAlign="right">Volume</Table.ColumnHeader>
                                            <Table.ColumnHeader py={2} px={3} fontSize="11px" textAlign="right">Fees</Table.ColumnHeader>
                                            <Table.ColumnHeader py={2} px={3} fontSize="11px" textAlign="right">Success</Table.ColumnHeader>
                                        </Table.Row>
                                    </Table.Header>
                                    <Table.Body>
                                        {(logsData.comparison || []).map((c) => (
                                            <Table.Row key={c.id} _hover={{ bg: '#F8FAFC' }}>
                                                <Table.Cell py={2} px={3} fontWeight="700" fontSize="12px">{c.name}</Table.Cell>
                                                <Table.Cell py={2} px={3} textAlign="right" fontSize="12px">{c.stats.total_transactions}</Table.Cell>
                                                <Table.Cell py={2} px={3} textAlign="right" fontSize="12px" color="#059669">{c.stats.approved_count}</Table.Cell>
                                                <Table.Cell py={2} px={3} textAlign="right" fontSize="12px" color="#D97706">{c.stats.pending_count}</Table.Cell>
                                                <Table.Cell py={2} px={3} textAlign="right" fontSize="12px" color="#DC2626">{c.stats.rejected_count}</Table.Cell>
                                                <Table.Cell py={2} px={3} textAlign="right" fontSize="12px" fontWeight="700">{formatMoney(c.stats.total_volume)}</Table.Cell>
                                                <Table.Cell py={2} px={3} textAlign="right" fontSize="12px">{formatMoney(c.stats.total_fees)}</Table.Cell>
                                                <Table.Cell py={2} px={3} textAlign="right" fontSize="12px" fontWeight="800">{c.stats.success_rate}%</Table.Cell>
                                            </Table.Row>
                                        ))}
                                    </Table.Body>
                                </Table.Root>
                            </Box>

                            <Flex gap={2.5} mb={3} flexWrap="wrap">
                                <Box as="select" h="34px" px={2.5} borderWidth="1px" borderColor="#CBD5E1" borderRadius="lg" fontSize="12px" value={logsGatewayId} onChange={(e) => setLogsGatewayId(e.target.value)}>
                                    <option value="all">All Gateways</option>
                                    {gateways.map((g) => <option key={g.id} value={String(g.id)}>{g.name}</option>)}
                                </Box>
                                <Box as="select" h="34px" px={2.5} borderWidth="1px" borderColor="#CBD5E1" borderRadius="lg" fontSize="12px" value={logsStatus} onChange={(e) => setLogsStatus(e.target.value)}>
                                    <option value="all">All Statuses</option>
                                    <option value="approved">Approved</option>
                                    <option value="pending">Pending</option>
                                    <option value="rejected">Rejected</option>
                                </Box>
                                <Input size="sm" h="34px" maxW="240px" borderRadius="lg" placeholder="Search Ref / User..." value={logsSearch} onChange={(e) => setLogsSearch(e.target.value)} />
                            </Flex>

                            {loadingLogs ? (
                                <Flex py={10} justify="center"><Spinner size="sm" color="#2563EB" /></Flex>
                            ) : (
                                <Box borderWidth="1px" borderColor="#E2E8F0" borderRadius="xl" overflowX="auto" maxH="280px" overflowY="auto">
                                    <Table.Root size="sm">
                                        <Table.Header bg="#F8FAFC">
                                            <Table.Row>
                                                <Table.ColumnHeader py={2} px={3} fontSize="11px">Deposit</Table.ColumnHeader>
                                                <Table.ColumnHeader py={2} px={3} fontSize="11px">User</Table.ColumnHeader>
                                                <Table.ColumnHeader py={2} px={3} fontSize="11px">Gateway</Table.ColumnHeader>
                                                <Table.ColumnHeader py={2} px={3} fontSize="11px" textAlign="right">Amount</Table.ColumnHeader>
                                                <Table.ColumnHeader py={2} px={3} fontSize="11px">Status</Table.ColumnHeader>
                                                <Table.ColumnHeader py={2} px={3} fontSize="11px">Date</Table.ColumnHeader>
                                            </Table.Row>
                                        </Table.Header>
                                        <Table.Body>
                                            {logsData.transactions.length === 0 ? (
                                                <Table.Row><Table.Cell colSpan={6} py={6} textAlign="center" fontSize="12px" color="#94A3B8">No deposit transactions found.</Table.Cell></Table.Row>
                                            ) : logsData.transactions.map((tx) => (
                                                <Table.Row key={tx.id}>
                                                    <Table.Cell py={2} px={3} fontSize="12px" fontWeight="700">#DEP-{String(tx.id).padStart(4, '0')}</Table.Cell>
                                                    <Table.Cell py={2} px={3} fontSize="12px">{tx.user?.name || `User #${tx.user_id}`}</Table.Cell>
                                                    <Table.Cell py={2} px={3} fontSize="12px">{tx.gateway_record?.name || tx.gateway}</Table.Cell>
                                                    <Table.Cell py={2} px={3} textAlign="right" fontSize="12px" fontWeight="700">{formatMoney(tx.amount)}</Table.Cell>
                                                    <Table.Cell py={2} px={3}><Badge borderRadius="full" px={2} fontSize="10.5px">{tx.status}</Badge></Table.Cell>
                                                    <Table.Cell py={2} px={3} fontSize="11.5px" color="#64748B">{formatDateTime(tx.created_at)}</Table.Cell>
                                                </Table.Row>
                                            ))}
                                        </Table.Body>
                                    </Table.Root>
                                </Box>
                            )}
                        </Box>
                    </Flex>
                </Portal>
            )}
        </VStack>
    );
};
