import React, { useState, useEffect, useCallback } from 'react';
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
    Input,
    Spinner,
} from '@chakra-ui/react';
import { useAuth } from '../../../hooks/useAuth';
import { financeApi } from '../../../services/dashboardApi';
import { toaster } from '../../../components/feedback/toaster';
import { ConfirmationDialog } from '../../../components/common/ConfirmationDialog';
import {
    BankIcon,
    SmartphoneIcon,
    PlusIcon,
    EditPencilIcon,
    TrashIcon,
    CheckIcon,
    ShieldCheckIcon,
} from './profile/profileHelpers';

const MOBILE_WALLET_PROVIDERS = [
    { id: 'bKash', label: 'bKash', accent: '#E2136E', bg: '#FDF2F8' },
    { id: 'Nagad', label: 'Nagad', accent: '#EA580C', bg: '#FFF7ED' },
    { id: 'Rocket', label: 'Rocket', accent: '#7E22CE', bg: '#FAF5FF' },
];

export const WithdrawalMethodsModule = ({ onNavigate }) => {
    const { user } = useAuth();
    const [methods, setMethods] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    // Modal state
    const [modalOpen, setModalOpen] = useState(false);
    const [editingMethod, setEditingMethod] = useState(null);
    const [deleteTarget, setDeleteTarget] = useState(null);

    const [form, setForm] = useState({
        type: 'bank',
        bank_name: '',
        branch: '',
        routing_number: '',
        account_name: '',
        account_number: '',
        mobile_provider: 'bKash',
        mobile_number: '',
        is_default: false,
    });

    const loadMethods = useCallback(async () => {
        setLoading(true);
        try {
            const res = await financeApi.getWithdrawalMethods();
            if (res?.success) {
                setMethods(res.methods || []);
            }
        } catch (err) {
            toaster.create({ title: 'Load Error', description: err?.message || 'Unable to load withdrawal methods.', type: 'error' });
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadMethods();
    }, [loadMethods]);

    const openAddModal = () => {
        setEditingMethod(null);
        setForm({
            type: 'bank',
            bank_name: '',
            branch: '',
            routing_number: '',
            account_name: user?.name || '',
            account_number: '',
            mobile_provider: 'bKash',
            mobile_number: '',
            is_default: methods.length === 0,
        });
        setModalOpen(true);
    };

    const openEditModal = (m) => {
        setEditingMethod(m);
        setForm({
            type: m.type || 'bank',
            bank_name: m.bank_name || '',
            branch: m.branch || '',
            routing_number: '',
            account_name: m.account_name || user?.name || '',
            account_number: '',
            mobile_provider: m.mobile_provider || 'bKash',
            mobile_number: '',
            is_default: Boolean(m.is_default),
        });
        setModalOpen(true);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            const payload = form.type === 'bank'
                ? {
                    type: 'bank',
                    bank_name: form.bank_name.trim(),
                    branch: form.branch.trim(),
                    routing_number: form.routing_number.trim(),
                    account_name: form.account_name.trim(),
                    account_number: form.account_number.trim(),
                    is_default: Boolean(form.is_default),
                }
                : {
                    type: 'mobile',
                    mobile_provider: form.mobile_provider,
                    mobile_number: form.mobile_number.trim(),
                    account_name: form.account_name.trim() || user?.name || '',
                    is_default: Boolean(form.is_default),
                };

            if (editingMethod?.id) {
                payload.method_id = editingMethod.id;
            }

            const res = await financeApi.saveWithdrawalMethod(payload);
            if (res?.success) {
                toaster.create({
                    title: editingMethod ? 'Destination Updated' : 'Destination Added',
                    description: res.message || 'Settlement node saved.',
                    type: 'success',
                });
                setModalOpen(false);
                loadMethods();
            }
        } catch (err) {
            toaster.create({ title: 'Validation Error', description: err?.message || 'Unable to save withdrawal destination.', type: 'error' });
        } finally {
            setSaving(false);
        }
    };

    const handleSetDefault = async (id) => {
        try {
            const res = await financeApi.setDefaultWithdrawalMethod(id);
            if (res?.success) {
                toaster.create({ title: 'Default Updated', description: 'Primary withdrawal destination updated.', type: 'success' });
                loadMethods();
            }
        } catch (err) {
            toaster.create({ title: 'Error', description: err?.message || 'Failed to update default destination.', type: 'error' });
        }
    };

    const handleConfirmDelete = async () => {
        if (!deleteTarget) return;
        try {
            const res = await financeApi.deleteWithdrawalMethod(deleteTarget.id);
            if (res?.success) {
                toaster.create({ title: 'Destination Removed', description: 'Withdrawal method deleted cleanly.', type: 'info' });
                setDeleteTarget(null);
                loadMethods();
            }
        } catch (err) {
            setDeleteTarget(null);
            toaster.create({ title: 'Cannot Delete', description: err?.message || 'Unable to delete this withdrawal method.', type: 'error' });
        }
    };

    return (
        <VStack align="stretch" gap={6} maxW="100%" overflowX="hidden">
            {/* Header Banner */}
            <Box
                bg="linear-gradient(135deg, #0A1128 0%, #112A61 60%, #1769FF 100%)"
                color="white"
                borderRadius="2xl"
                p={{ base: 5, md: 7 }}
                boxShadow="0 10px 28px rgba(10, 17, 40, 0.16)"
            >
                <Flex justify="space-between" align={{ base: 'flex-start', md: 'center' }} direction={{ base: 'column', md: 'row' }} gap={4}>
                    <Box>
                        <HStack gap={2.5} mb={1}>
                            <BankIcon size={22} color="#34D399" />
                            <Heading fontSize={{ base: 'xl', md: '2xl' }} fontWeight="800">
                                Withdrawal Methods
                            </Heading>
                        </HStack>
                        <Text fontSize="sm" color="whiteAlpha.850">
                            Manage your linked withdrawal destinations.
                        </Text>
                    </Box>

                    <HStack gap={2.5} flexWrap="wrap">
                        {onNavigate && (
                            <Button
                                size="sm"
                                variant="outline"
                                borderColor="whiteAlpha.400"
                                color="white"
                                _hover={{ bg: 'whiteAlpha.200' }}
                                borderRadius="xl"
                                onClick={() => onNavigate('Withdraw')}
                            >
                                Go to Withdraw Funds →
                            </Button>
                        )}
                        <Button
                            size="sm"
                            bg="#10B981"
                            color="white"
                            _hover={{ bg: '#059669' }}
                            borderRadius="xl"
                            px={4}
                            fontWeight="700"
                            onClick={openAddModal}
                        >
                            <PlusIcon size={15} color="white" />
                            <Text as="span" ml={1.5}>Add Settlement Destination</Text>
                        </Button>
                    </HStack>
                </Flex>
            </Box>

            {/* Security Notice */}
            <Flex
                align="center"
                justify="space-between"
                gap={3}
                bg="#F8FAFC"
                borderWidth="1px"
                borderColor="gray.200"
                borderRadius="2xl"
                px={5}
                py={3.5}
                flexWrap="wrap"
            >
                <HStack gap={2.5}>
                    <ShieldCheckIcon size={18} color="#1769FF" />
                    <Text fontSize="xs" color="gray.700" fontWeight="600">
                        Account numbers and routing numbers are encrypted and masked after saving. Bank settlements carry 0% platform fee; mobile wallets apply standard settlement fees.
                    </Text>
                </HStack>
                <Badge bg="#EFF6FF" color="#1D4ED8" px={2.5} py={1} borderRadius="full" fontSize="2xs" fontWeight="700">
                    {methods.length} Linked {methods.length === 1 ? 'Destination' : 'Destinations'}
                </Badge>
            </Flex>

            {loading ? (
                <Flex justify="center" align="center" minH="240px">
                    <Spinner size="lg" color="#1769FF" />
                </Flex>
            ) : methods.length === 0 ? (
                <Box
                    bg="white"
                    borderRadius="2xl"
                    borderWidth="1px"
                    borderColor="gray.200"
                    p={{ base: 8, md: 12 }}
                    textAlign="center"
                >
                    <Flex
                        w="56px"
                        h="56px"
                        borderRadius="2xl"
                        bg="#EFF6FF"
                        color="#1769FF"
                        align="center"
                        justify="center"
                        mx="auto"
                        mb={4}
                    >
                        <BankIcon size={26} color="#1769FF" />
                    </Flex>
                    <Heading fontSize="lg" fontWeight="800" color="#0A1128" mb={1.5}>
                        No Withdrawal Destinations Linked
                    </Heading>
                    <Text fontSize="sm" color="gray.500" maxW="420px" mx="auto" mb={5}>
                        Add a verified Bank Account or Bangladeshi Mobile Wallet (bKash, Nagad, Rocket) to receive escrow payouts seamlessly.
                    </Text>
                    <Button
                        size="sm"
                        bg="#1769FF"
                        color="white"
                        _hover={{ bg: '#0E56D8' }}
                        borderRadius="xl"
                        px={5}
                        fontWeight="700"
                        onClick={openAddModal}
                    >
                        <PlusIcon size={15} color="white" />
                        <Text as="span" ml={1.5}>Link First Destination</Text>
                    </Button>
                </Box>
            ) : (
                <Grid templateColumns={{ base: '1fr', md: 'repeat(2, 1fr)' }} gap={5}>
                    {methods.map((m) => {
                        const isBank = m.type === 'bank';
                        const walletMeta = MOBILE_WALLET_PROVIDERS.find((p) => p.id === m.mobile_provider);
                        const accent = isBank ? '#1769FF' : (walletMeta?.accent || '#10B981');
                        const iconBg = isBank ? '#EFF6FF' : (walletMeta?.bg || '#ECFDF5');

                        return (
                            <Box
                                key={m.id}
                                bg="white"
                                borderRadius="2xl"
                                borderWidth={m.is_default ? '2px' : '1px'}
                                borderColor={m.is_default ? '#1769FF' : 'gray.200'}
                                p={5}
                                boxShadow={m.is_default ? '0 8px 24px rgba(23, 105, 255, 0.12)' : '0 4px 12px rgba(10, 17, 40, 0.04)'}
                            >
                                <Flex justify="space-between" align="flex-start" gap={3} mb={4}>
                                    <HStack gap={3}>
                                        <Flex w="44px" h="44px" borderRadius="xl" bg={iconBg} align="center" justify="center" flexShrink={0}>
                                            {isBank ? <BankIcon size={20} color={accent} /> : <SmartphoneIcon size={20} color={accent} />}
                                        </Flex>
                                        <Box>
                                            <HStack gap={2} flexWrap="wrap">
                                                <Text fontSize="sm" fontWeight="800" color="#0A1128">
                                                    {m.provider_label || (isBank ? m.bank_name : `${m.mobile_provider} Wallet`)}
                                                </Text>
                                                {m.is_default && (
                                                    <Badge bg="#ECFDF5" color="#047857" borderRadius="full" px={2} py={0.5} fontSize="2xs" fontWeight="800">
                                                        Default
                                                    </Badge>
                                                )}
                                            </HStack>
                                            <Text fontSize="xs" color="gray.500">
                                                {isBank ? 'Bank Transfer Settlement' : `${m.mobile_provider} Mobile Wallet`}
                                            </Text>
                                        </Box>
                                    </HStack>

                                    <Badge variant="outline" fontSize="2xs" color="gray.600">
                                        {isBank ? '0% Fee' : '1.5% Fee'}
                                    </Badge>
                                </Flex>

                                <VStack align="stretch" gap={2} bg="#F8FAFC" p={3.5} borderRadius="xl" borderWidth="1px" borderColor="gray.100" mb={4}>
                                    <Flex justify="space-between" fontSize="xs">
                                        <Text color="gray.500" fontWeight="600">Account Holder</Text>
                                        <Text color="#0A1128" fontWeight="700">{m.account_name || user?.name}</Text>
                                    </Flex>
                                    <Flex justify="space-between" fontSize="xs">
                                        <Text color="gray.500" fontWeight="600">{isBank ? 'Account Number' : 'Wallet Number'}</Text>
                                        <Text color="#0A1128" fontFamily="mono" fontWeight="800">{m.masked_account || '****'}</Text>
                                    </Flex>
                                    {isBank && (
                                        <>
                                            <Flex justify="space-between" fontSize="xs">
                                                <Text color="gray.500" fontWeight="600">Branch</Text>
                                                <Text color="#0A1128" fontWeight="600">{m.branch || 'N/A'}</Text>
                                            </Flex>
                                            <Flex justify="space-between" fontSize="xs">
                                                <Text color="gray.500" fontWeight="600">Routing Number</Text>
                                                <Text color="#0A1128" fontFamily="mono" fontWeight="600">{m.masked_routing || '****'}</Text>
                                            </Flex>
                                        </>
                                    )}
                                </VStack>

                                <Flex justify="space-between" align="center" gap={2} flexWrap="wrap">
                                    {!m.is_default ? (
                                        <Button
                                            size="xs"
                                            variant="outline"
                                            color="#1769FF"
                                            borderColor="#BFDBFE"
                                            borderRadius="xl"
                                            onClick={() => handleSetDefault(m.id)}
                                        >
                                            <CheckIcon size={13} color="#1769FF" />
                                            <Text as="span" ml={1}>Set Default</Text>
                                        </Button>
                                    ) : (
                                        <Text fontSize="2xs" fontWeight="700" color="#047857">
                                            Active Primary Payout Node
                                        </Text>
                                    )}

                                    <HStack gap={1.5}>
                                        <Button size="xs" variant="outline" borderRadius="xl" onClick={() => openEditModal(m)}>
                                            <EditPencilIcon size={13} />
                                            <Text as="span" ml={1}>Edit</Text>
                                        </Button>
                                        <Button
                                            size="xs"
                                            variant="outline"
                                            colorPalette="red"
                                            borderRadius="xl"
                                            onClick={() => setDeleteTarget(m)}
                                        >
                                            <TrashIcon size={13} />
                                            <Text as="span" ml={1}>Delete</Text>
                                        </Button>
                                    </HStack>
                                </Flex>
                            </Box>
                        );
                    })}
                </Grid>
            )}

            {/* Adaptive Add / Edit Destination Modal */}
            {modalOpen && (
                <Box
                    position="fixed"
                    inset={0}
                    bg="blackAlpha.650"
                    zIndex={1200}
                    display="flex"
                    alignItems="center"
                    justifyContent="center"
                    p={4}
                >
                    <Box bg="white" borderRadius="2xl" maxW="520px" w="100%" p={6} boxShadow="2xl" maxH="90vh" overflowY="auto">
                        <Flex justify="space-between" align="center" mb={4}>
                            <Box>
                                <Heading size="md" color="#0A1128">
                                    {editingMethod ? 'Update Withdrawal Destination' : 'Add Withdrawal Destination'}
                                </Heading>
                                <Text fontSize="xs" color="gray.500">
                                    Supported settlement nodes: Bank Account, bKash, Nagad, or Rocket.
                                </Text>
                            </Box>
                            <Button size="xs" variant="ghost" onClick={() => setModalOpen(false)}>Close</Button>
                        </Flex>

                        <form onSubmit={handleSubmit}>
                            <VStack align="stretch" gap={4}>
                                {/* Destination Type Switch */}
                                <Grid templateColumns="1fr 1fr" gap={2.5}>
                                    {[
                                        { id: 'bank', label: 'Bank Account', sub: '0% Settlement Fee' },
                                        { id: 'mobile', label: 'Mobile Wallet', sub: 'bKash / Nagad / Rocket' },
                                    ].map((opt) => {
                                        const active = form.type === opt.id;
                                        return (
                                            <Box
                                                key={opt.id}
                                                as="button"
                                                type="button"
                                                p={3}
                                                borderRadius="xl"
                                                borderWidth="2px"
                                                borderColor={active ? '#1769FF' : 'gray.200'}
                                                bg={active ? '#EFF6FF' : 'white'}
                                                textAlign="left"
                                                onClick={() => setForm({ ...form, type: opt.id })}
                                            >
                                                <Text fontSize="xs" fontWeight="800" color="#0A1128">{opt.label}</Text>
                                                <Text fontSize="2xs" color="gray.500">{opt.sub}</Text>
                                            </Box>
                                        );
                                    })}
                                </Grid>

                                {form.type === 'bank' ? (
                                    <>
                                        <Grid templateColumns={{ base: '1fr', sm: '1fr 1fr' }} gap={3}>
                                            <Box>
                                                <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>Bank Name *</Text>
                                                <Input
                                                    size="sm"
                                                    borderRadius="xl"
                                                    placeholder="e.g. Dutch-Bangla Bank"
                                                    value={form.bank_name}
                                                    onChange={(e) => setForm({ ...form, bank_name: e.target.value })}
                                                    required
                                                />
                                            </Box>
                                            <Box>
                                                <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>Branch Name *</Text>
                                                <Input
                                                    size="sm"
                                                    borderRadius="xl"
                                                    placeholder="e.g. Gulshan"
                                                    value={form.branch}
                                                    onChange={(e) => setForm({ ...form, branch: e.target.value })}
                                                    required
                                                />
                                            </Box>
                                        </Grid>

                                        <Grid templateColumns={{ base: '1fr', sm: '1fr 1fr' }} gap={3}>
                                            <Box>
                                                <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>Account Holder Name *</Text>
                                                <Input
                                                    size="sm"
                                                    borderRadius="xl"
                                                    value={form.account_name}
                                                    onChange={(e) => setForm({ ...form, account_name: e.target.value })}
                                                    required
                                                />
                                            </Box>
                                            <Box>
                                                <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>
                                                    Routing Number *{editingMethod?.masked_routing ? ` (${editingMethod.masked_routing})` : ''}
                                                </Text>
                                                <Input
                                                    size="sm"
                                                    borderRadius="xl"
                                                    placeholder="Enter routing number"
                                                    value={form.routing_number}
                                                    onChange={(e) => setForm({ ...form, routing_number: e.target.value })}
                                                    required
                                                />
                                            </Box>
                                        </Grid>

                                        <Box>
                                            <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>
                                                Account Number *{editingMethod?.masked_account ? ` (Confirm full number ending ${editingMethod.last_four})` : ''}
                                            </Text>
                                            <Input
                                                size="sm"
                                                borderRadius="xl"
                                                placeholder="Enter bank account number"
                                                value={form.account_number}
                                                onChange={(e) => setForm({ ...form, account_number: e.target.value })}
                                                required
                                            />
                                        </Box>
                                    </>
                                ) : (
                                    <>
                                        <Box>
                                            <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1.5}>Mobile Wallet Provider *</Text>
                                            <Grid templateColumns="repeat(3, 1fr)" gap={2.5}>
                                                {MOBILE_WALLET_PROVIDERS.map((prov) => {
                                                    const selected = form.mobile_provider === prov.id;
                                                    return (
                                                        <Button
                                                            key={prov.id}
                                                            type="button"
                                                            size="sm"
                                                            borderRadius="xl"
                                                            borderWidth="2px"
                                                            borderColor={selected ? prov.accent : 'gray.200'}
                                                            bg={selected ? prov.bg : 'white'}
                                                            color="#0A1128"
                                                            fontWeight="800"
                                                            onClick={() => setForm({ ...form, mobile_provider: prov.id })}
                                                        >
                                                            {prov.label}
                                                        </Button>
                                                    );
                                                })}
                                            </Grid>
                                        </Box>

                                        <Box>
                                            <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>Account Holder Name *</Text>
                                            <Input
                                                size="sm"
                                                borderRadius="xl"
                                                value={form.account_name}
                                                onChange={(e) => setForm({ ...form, account_name: e.target.value })}
                                                required
                                            />
                                        </Box>

                                        <Box>
                                            <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>
                                                Mobile Wallet Number *{editingMethod?.masked_account ? ` (Confirm full number ending ${editingMethod.last_four})` : ''}
                                            </Text>
                                            <Input
                                                size="sm"
                                                borderRadius="xl"
                                                placeholder="e.g. 017XXXXXXXX"
                                                value={form.mobile_number}
                                                onChange={(e) => setForm({ ...form, mobile_number: e.target.value })}
                                                required
                                            />
                                        </Box>
                                    </>
                                )}

                                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
                                    <input
                                        type="checkbox"
                                        checked={form.is_default}
                                        onChange={(e) => setForm({ ...form, is_default: e.target.checked })}
                                    />
                                    Set as default withdrawal destination
                                </label>

                                <Flex justify="flex-end" gap={2} pt={2}>
                                    <Button size="sm" variant="outline" borderRadius="xl" onClick={() => setModalOpen(false)}>
                                        Cancel
                                    </Button>
                                    <Button type="submit" size="sm" bg="#1769FF" color="white" borderRadius="xl" loading={saving} fontWeight="700">
                                        {editingMethod ? 'Update Destination' : 'Save Destination'}
                                    </Button>
                                </Flex>
                            </VStack>
                        </form>
                    </Box>
                </Box>
            )}

            <ConfirmationDialog
                open={Boolean(deleteTarget)}
                onOpenChange={(e) => {
                    if (!e?.open) setDeleteTarget(null);
                }}
                onConfirm={handleConfirmDelete}
                onCancel={() => setDeleteTarget(null)}
                title="Delete Withdrawal Method"
                description={`Remove ${deleteTarget?.provider_label || 'this settlement destination'} (${deleteTarget?.masked_account || ''})? Active pending withdrawals on this method will prevent deletion.`}
                confirmLabel="Delete Destination"
                cancelLabel="Cancel"
                confirmColorPalette="red"
            />
        </VStack>
    );
};

export default WithdrawalMethodsModule;
