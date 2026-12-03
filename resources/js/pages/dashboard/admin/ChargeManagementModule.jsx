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
    Badge,
    Spinner,
} from '@chakra-ui/react';
import { useAuth } from '../../../hooks/useAuth';
import adminApi from '../../../services/adminApi';
import authService from '../../../services/auth';
import { toaster } from '../../../components/feedback/toaster';
import {
    WalletIcon,
    CheckCircleIcon,
    AnalyticsIcon,
    SettingsIcon,
    PlusIcon,
    ClockIcon,
    ShieldIcon,
} from '../../../components/common/Icons';

const HeroPercentSvg = () => (
    <svg width="116" height="84" viewBox="0 0 116 84" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="62" cy="42" r="34" fill="url(#ctCoinMain)" stroke="#93C5FD" strokeOpacity="0.45" strokeWidth="2" />
        <defs>
            <linearGradient id="ctCoinMain" x1="28" y1="8" x2="96" y2="76" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#60A5FA" />
                <stop offset="100%" stopColor="#1D4ED8" />
            </linearGradient>
        </defs>
        <text x="62" y="53" textAnchor="middle" fill="#FFFFFF" fontSize="30" fontWeight="900">%</text>
        <ellipse cx="22" cy="64" rx="14" ry="5" fill="#93C5FD" fillOpacity="0.7" />
        <rect x="8" y="54" width="28" height="10" fill="#60A5FA" fillOpacity="0.85" />
        <ellipse cx="22" cy="54" rx="14" ry="5" fill="#BFDBFE" />
        <ellipse cx="96" cy="68" rx="12" ry="4.5" fill="#93C5FD" fillOpacity="0.7" />
        <rect x="84" y="60" width="24" height="8" fill="#3B82F6" fillOpacity="0.9" />
        <ellipse cx="96" cy="60" rx="12" ry="4.5" fill="#BFDBFE" />
    </svg>
);

export const ChargeManagementModule = () => {
    const { currency } = useAuth();
    const [tiers, setTiers] = useState([]);
    const [savedTiersSnapshot, setSavedTiersSnapshot] = useState([]);
    const [settings, setSettings] = useState({ apply_on_platform_fee: true, allow_tier_override: false });
    const [savedSettingsSnapshot, setSavedSettingsSnapshot] = useState({ apply_on_platform_fee: true, allow_tier_override: false });
    const [summary, setSummary] = useState({ base_commission: 0, max_commission: 0, total_tiers: 0, active_tiers: 0, avg_commission: 0 });
    const [recentChanges, setRecentChanges] = useState([]);
    const [canManage, setCanManage] = useState(true);
    const [loading, setLoading] = useState(true);

    const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'active' | 'inactive'
    const [editMode, setEditMode] = useState(false);
    const [confirmModalOpen, setConfirmModalOpen] = useState(false);
    const [saving, setSaving] = useState(false);

    // Authoritative Commission Simulator state (backed by backend DealService::calculateCharge)
    const [simAmount, setSimAmount] = useState('25000');
    const [simPayer, setSimPayer] = useState('buyer_100');
    const [simResult, setSimResult] = useState(null);
    const [simulating, setSimulating] = useState(false);

    const loadCommissions = useCallback(async () => {
        setLoading(true);
        try {
            const res = await adminApi.getCommissions();
            if (res?.success) {
                setTiers(res.tiers || []);
                setSavedTiersSnapshot(res.tiers || []);
                setSettings(res.settings || { apply_on_platform_fee: true, allow_tier_override: false });
                setSavedSettingsSnapshot(res.settings || { apply_on_platform_fee: true, allow_tier_override: false });
                setSummary(res.summary || {});
                setRecentChanges(res.recent_changes || []);
                setCanManage(Boolean(res.can_manage));
            }
        } catch (err) {
            toaster.create({
                title: 'Load Failed',
                description: err.response?.data?.message || 'Unable to load authoritative commission configuration.',
                type: 'error',
            });
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadCommissions();
    }, [loadCommissions]);

    // Live Commission Simulator calling authoritative backend endpoint
    useEffect(() => {
        const amt = parseFloat(simAmount);
        if (!amt || amt <= 0) {
            setSimResult(null);
            return undefined;
        }
        let active = true;
        setSimulating(true);
        const timer = setTimeout(() => {
            adminApi.simulateCommission({ amount: amt, charge_payer: simPayer })
                .then((res) => {
                    if (active && res?.success) {
                        setSimResult({ tierName: res.tier_name, ...res.simulation });
                    }
                })
                .catch(() => {})
                .finally(() => {
                    if (active) setSimulating(false);
                });
        }, 200);
        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [simAmount, simPayer, savedTiersSnapshot]);

    const handleTierChange = (idx, field, val) => {
        setTiers((prev) => prev.map((t, i) => {
            if (i !== idx) return t;
            if (field === 'min_amount') return { ...t, min_amount: val === '' ? 0 : parseFloat(val) };
            if (field === 'max_amount') return { ...t, max_amount: val === '' ? null : parseFloat(val) };
            if (field === 'rate') return { ...t, rate: val === '' ? 0 : parseFloat(val) };
            return { ...t, [field]: val };
        }));
    };

    const handleAddTier = () => {
        const last = tiers[tiers.length - 1];
        const nextMin = last && last.max_amount ? Number(last.max_amount) + 1 : 0;
        const nextId = Date.now();
        setTiers((prev) => [
            ...prev,
            {
                id: nextId,
                name: `Tier ${prev.length + 1}`,
                min_amount: nextMin,
                max_amount: null,
                rate: 2.5,
                status: 'active',
            },
        ]);
        setEditMode(true);
    };

    const handleRemoveTier = (idx) => {
        if (tiers.length <= 1) {
            toaster.create({ title: 'Minimum Required', description: 'At least one commission tier must exist.', type: 'warning' });
            return;
        }
        setTiers((prev) => prev.filter((_, i) => i !== idx));
    };

    const handleMoveTier = (idx, dir) => {
        const target = idx + dir;
        if (target < 0 || target >= tiers.length) return;
        setTiers((prev) => {
            const copy = [...prev];
            [copy[idx], copy[target]] = [copy[target], copy[idx]];
            return copy;
        });
    };

    const validateClientConfiguration = () => {
        const activeList = tiers.filter((t) => t.status === 'active');
        if (activeList.length === 0) {
            return 'At least one commission tier must remain active.';
        }
        for (const t of tiers) {
            if (!String(t.name || '').trim()) return 'Every tier must have a valid name.';
            if (Number(t.rate) < 0 || Number(t.rate) > 50) return `Commission rate for "${t.name}" must be between 0% and 50%.`;
            if (Number(t.min_amount) < 0) return `Minimum amount for "${t.name}" cannot be negative.`;
            if (t.max_amount !== null && t.max_amount !== '' && Number(t.max_amount) < Number(t.min_amount)) {
                return `Maximum range for "${t.name}" cannot be below minimum range.`;
            }
        }
        const sorted = [...activeList].sort((a, b) => Number(a.min_amount) - Number(b.min_amount));
        let openEndedSeen = false;
        for (let i = 0; i < sorted.length; i++) {
            const curr = sorted[i];
            if (openEndedSeen) return `Active tier "${curr.name}" conflicts with an earlier open-ended range.`;
            if (curr.max_amount === null || curr.max_amount === '') openEndedSeen = true;
            if (i > 0) {
                const prev = sorted[i - 1];
                if (prev.max_amount !== null && Number(curr.min_amount) <= Number(prev.max_amount)) {
                    return `Range of "${curr.name}" overlaps with "${prev.name}".`;
                }
            }
        }
        return null;
    };

    const openSaveReview = () => {
        const err = validateClientConfiguration();
        if (err) {
            toaster.create({ title: 'Invalid Pricing Configuration', description: err, type: 'error' });
            return;
        }
        setConfirmModalOpen(true);
    };

    const commitSaveChanges = async () => {
        setSaving(true);
        try {
            const res = await adminApi.saveCommissions({ tiers, settings });
            if (res?.success) {
                setTiers(res.tiers || tiers);
                setSavedTiersSnapshot(res.tiers || tiers);
                setSettings(res.settings || settings);
                setSavedSettingsSnapshot(res.settings || settings);
                setRecentChanges(res.recent_changes || []);
                setEditMode(false);
                setConfirmModalOpen(false);
                loadCommissions();
                toaster.create({
                    title: 'Commission Structure Updated',
                    description: 'Changes validated, persisted atomically, and recorded in the audit log.',
                    type: 'success',
                });
            }
        } catch (err) {
            toaster.create({
                title: 'Save Failed',
                description: err.response?.data?.message || 'Unable to save commission configuration.',
                type: 'error',
            });
        } finally {
            setSaving(false);
        }
    };

    // Computed summary dynamically from current state
    const activeTiers = tiers.filter((t) => t.status === 'active');
    const activeRates = activeTiers.map((t) => Number(t.rate || 0));
    const liveSummary = {
        base: activeRates.length ? activeRates[0] : (summary.base_commission || 0),
        max: activeRates.length ? Math.max(...activeRates) : (summary.max_commission || 0),
        totalActive: activeTiers.length,
        avg: activeRates.length ? (activeRates.reduce((a, b) => a + b, 0) / activeRates.length) : (summary.avg_commission || 0),
    };

    const hasUnsavedChanges = JSON.stringify(tiers) !== JSON.stringify(savedTiersSnapshot)
        || JSON.stringify(settings) !== JSON.stringify(savedSettingsSnapshot);

    const visibleTiers = tiers.filter((t) => statusFilter === 'all' || t.status === statusFilter);

    const summaryCards = [
        {
            label: 'Base Commission',
            val: `${liveSummary.base.toFixed(1)}%`,
            sub: activeTiers[0] ? `For ${activeTiers[0].name}` : 'Lowest threshold',
            bg: '#ECFDF3',
            border: '#A6F4C5',
            color: '#067647',
            icon: CheckCircleIcon,
        },
        {
            label: 'Max Commission',
            val: `${liveSummary.max.toFixed(1)}%`,
            sub: 'Highest active tier rate',
            bg: '#EFF6FF',
            border: '#B2DDFF',
            color: '#155EEF',
            icon: AnalyticsIcon,
        },
        {
            label: 'Total Tiers',
            val: String(tiers.length),
            sub: `${liveSummary.totalActive} active pricing tier${liveSummary.totalActive === 1 ? '' : 's'}`,
            bg: '#F5F3FF',
            border: '#DDD6FE',
            color: '#6941C6',
            icon: WalletIcon,
        },
        {
            label: 'Avg. Commission',
            val: `${liveSummary.avg.toFixed(2)}%`,
            sub: 'Across active platform tiers',
            bg: '#FFF7ED',
            border: '#FED7AA',
            color: '#B54708',
            icon: SettingsIcon,
        },
    ];

    if (loading && tiers.length === 0) {
        return <Flex py={16} justify="center"><Spinner size="lg" color="#155EEF" /></Flex>;
    }

    return (
        <VStack align="stretch" gap={5} pb={10}>
            {/* Hero Banner (Zero occurrence of restricted word) */}
            <Flex
                borderRadius="2xl"
                bg="linear-gradient(120deg, #071B3A 0%, #155EEF 58%, #2563EB 100%)"
                color="white"
                px={{ base: 5, md: 7 }}
                py={{ base: 5, md: 6 }}
                justify="space-between"
                align={{ base: 'flex-start', md: 'center' }}
                direction={{ base: 'column', md: 'row' }}
                gap={4}
                boxShadow="0 12px 30px rgba(21, 94, 239, 0.22)"
            >
                <Box>
                    <Badge bg="rgba(255,255,255,0.18)" color="white" borderRadius="full" px={3} py={0.5} fontSize="2xs" fontWeight="700" mb={2}>
                        Platform Pricing
                    </Badge>
                    <Text as="h1" fontSize={{ base: 'xl', md: '2xl' }} fontWeight="900" letterSpacing="-0.02em">
                        Commission Tiers
                    </Text>
                    <Text fontSize="sm" color="whiteAlpha.900" mt={0.5}>
                        Configure commission rates and deal charges to manage your platform pricing.
                    </Text>

                    {canManage && (
                        <HStack gap={2.5} mt={4} flexWrap="wrap">
                            <Button
                                size="sm"
                                h="38px"
                                px={4}
                                borderRadius="xl"
                                bg="white"
                                color="#155EEF"
                                fontWeight="800"
                                _hover={{ bg: '#EFF6FF' }}
                                onClick={openSaveReview}
                                data-testid="commission-save-btn"
                            >
                                Save Changes {hasUnsavedChanges ? '•' : ''}
                            </Button>
                            {hasUnsavedChanges && (
                                <Button
                                    size="sm"
                                    h="38px"
                                    px={3.5}
                                    borderRadius="xl"
                                    variant="outline"
                                    borderColor="whiteAlpha.500"
                                    color="white"
                                    _hover={{ bg: 'whiteAlpha.200' }}
                                    onClick={() => {
                                        setTiers(savedTiersSnapshot);
                                        setSettings(savedSettingsSnapshot);
                                        setEditMode(false);
                                    }}
                                >
                                    Discard Edits
                                </Button>
                            )}
                        </HStack>
                    )}
                </Box>

                <Box display={{ base: 'none', sm: 'block' }} flexShrink={0}>
                    <HeroPercentSvg />
                </Box>
            </Flex>

            {/* Current Commission Structure Summary */}
            <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={{ base: 4, md: 6 }}>
                <Flex justify="space-between" align="center" mb={4} flexWrap="wrap" gap={2}>
                    <HStack gap={2.5}>
                        <Text fontSize="md" fontWeight="800" color="#101828">
                            Current Commission Structure
                        </Text>
                        <Badge bg="#ECFDF3" color="#067647" borderRadius="full" px={2.5} py={0.5} fontSize="2xs" fontWeight="800">
                            ● Active
                        </Badge>
                    </HStack>

                    {canManage && (
                        <HStack gap={2}>
                            <Button
                                size="xs"
                                variant="outline"
                                borderRadius="xl"
                                borderColor="#D0D5DD"
                                fontWeight="700"
                                onClick={() => setEditMode((p) => !p)}
                            >
                                {editMode ? 'Done Editing' : 'Edit Structure'}
                            </Button>
                            <Button
                                size="xs"
                                bg="#155EEF"
                                color="white"
                                borderRadius="xl"
                                fontWeight="700"
                                onClick={handleAddTier}
                            >
                                <PlusIcon size={12} style={{ marginRight: '4px' }} />
                                Add Tier
                            </Button>
                        </HStack>
                    )}
                </Flex>

                <SimpleGrid columns={{ base: 1, sm: 2, lg: 4 }} gap={4}>
                    {summaryCards.map((c) => (
                        <Box key={c.label} p={4} borderRadius="2xl" bg={c.bg} borderWidth="1px" borderColor={c.border} textAlign="center">
                            <Text fontSize="xs" fontWeight="700" color="#344054">
                                {c.label}
                            </Text>
                            <Text fontSize="2xl" fontWeight="900" color={c.color} mt={1}>
                                {c.val}
                            </Text>
                            <Text fontSize="2xs" color="#475467" mt={1}>
                                {c.sub}
                            </Text>
                        </Box>
                    ))}
                </SimpleGrid>
            </Box>

            {/* Tiers Overview Table + Live Commission Simulator */}
            <Grid templateColumns={{ base: '1fr', xl: '1.55fr 1fr' }} gap={5} alignItems="start">
                {/* Tiers Overview */}
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={{ base: 4, md: 6 }}>
                    <Flex justify="space-between" align="center" mb={4} flexWrap="wrap" gap={2}>
                        <Text fontSize="md" fontWeight="800" color="#101828">
                            Tiers Overview
                        </Text>
                        <HStack gap={1.5}>
                            {['all', 'active', 'inactive'].map((st) => (
                                <Button
                                    key={st}
                                    size="xs"
                                    borderRadius="full"
                                    px={3}
                                    bg={statusFilter === st ? '#155EEF' : '#F8FAFC'}
                                    color={statusFilter === st ? 'white' : '#475467'}
                                    borderWidth="1px"
                                    borderColor={statusFilter === st ? '#155EEF' : '#E5EAF2'}
                                    fontWeight="700"
                                    onClick={() => setStatusFilter(st)}
                                >
                                    {st.charAt(0).toUpperCase() + st.slice(1)}
                                </Button>
                            ))}
                        </HStack>
                    </Flex>

                    <Box overflowX="auto">
                        <Box as="table" w="100%" fontSize="xs">
                            <Box as="thead" bg="#F8FAFC">
                                <Box as="tr">
                                    <Box as="th" p={3} textAlign="left" color="#475467" fontWeight="800">Tier</Box>
                                    <Box as="th" p={3} textAlign="left" color="#475467" fontWeight="800">Transaction Range</Box>
                                    <Box as="th" p={3} textAlign="left" color="#475467" fontWeight="800">Commission Rate</Box>
                                    <Box as="th" p={3} textAlign="left" color="#475467" fontWeight="800">Status</Box>
                                    {canManage && <Box as="th" p={3} textAlign="right" color="#475467" fontWeight="800">Actions</Box>}
                                </Box>
                            </Box>
                            <Box as="tbody">
                                {visibleTiers.map((tier) => {
                                    const idx = tiers.indexOf(tier);
                                    const isActive = tier.status === 'active';
                                    const rangeLabel = tier.max_amount !== null && tier.max_amount !== ''
                                        ? `${currency}${Number(tier.min_amount).toLocaleString()} – ${currency}${Number(tier.max_amount).toLocaleString()}`
                                        : `${currency}${Number(tier.min_amount).toLocaleString()}+`;

                                    return (
                                        <Box as="tr" key={tier.id || idx} borderTopWidth="1px" borderColor="#F2F4F7">
                                            <Box as="td" p={3} fontWeight="800" color="#101828">
                                                {editMode ? (
                                                    <Input
                                                        size="xs"
                                                        w="95px"
                                                        borderRadius="lg"
                                                        value={tier.name}
                                                        onChange={(e) => handleTierChange(idx, 'name', e.target.value)}
                                                    />
                                                ) : tier.name}
                                            </Box>

                                            <Box as="td" p={3} fontWeight="600" color="#344054">
                                                {editMode ? (
                                                    <HStack gap={1}>
                                                        <Input
                                                            size="xs"
                                                            type="number"
                                                            w="80px"
                                                            borderRadius="lg"
                                                            value={tier.min_amount}
                                                            onChange={(e) => handleTierChange(idx, 'min_amount', e.target.value)}
                                                        />
                                                        <Text>–</Text>
                                                        <Input
                                                            size="xs"
                                                            type="number"
                                                            w="85px"
                                                            borderRadius="lg"
                                                            placeholder="Open (+)"
                                                            value={tier.max_amount ?? ''}
                                                            onChange={(e) => handleTierChange(idx, 'max_amount', e.target.value)}
                                                        />
                                                    </HStack>
                                                ) : rangeLabel}
                                            </Box>

                                            <Box as="td" p={3} fontWeight="800" color="#155EEF">
                                                {editMode ? (
                                                    <HStack gap={1}>
                                                        <Input
                                                            size="xs"
                                                            type="number"
                                                            step="0.1"
                                                            w="68px"
                                                            borderRadius="lg"
                                                            value={tier.rate}
                                                            onChange={(e) => handleTierChange(idx, 'rate', e.target.value)}
                                                        />
                                                        <Text>%</Text>
                                                    </HStack>
                                                ) : `${Number(tier.rate).toFixed(1)}%`}
                                            </Box>

                                            <Box as="td" p={3}>
                                                <Badge
                                                    as={canManage ? 'button' : 'span'}
                                                    type="button"
                                                    bg={isActive ? '#ECFDF3' : '#F2F4F7'}
                                                    color={isActive ? '#067647' : '#667085'}
                                                    borderRadius="full"
                                                    px={2.5}
                                                    py={0.5}
                                                    fontSize="2xs"
                                                    fontWeight="800"
                                                    cursor={canManage ? 'pointer' : 'default'}
                                                    onClick={() => canManage && handleTierChange(idx, 'status', isActive ? 'inactive' : 'active')}
                                                >
                                                    ● {isActive ? 'Active' : 'Inactive'}
                                                </Badge>
                                            </Box>

                                            {canManage && (
                                                <Box as="td" p={3} textAlign="right">
                                                    <HStack gap={1} justify="flex-end">
                                                        <Button size="xs" variant="ghost" onClick={() => handleMoveTier(idx, -1)} disabled={idx === 0} title="Move Up">↑</Button>
                                                        <Button size="xs" variant="ghost" onClick={() => handleMoveTier(idx, 1)} disabled={idx === tiers.length - 1} title="Move Down">↓</Button>
                                                        <Button size="xs" variant="outline" borderRadius="lg" onClick={() => setEditMode(true)}>
                                                            Edit
                                                        </Button>
                                                        {tiers.length > 1 && (
                                                            <Button size="xs" variant="ghost" color="#F04438" onClick={() => handleRemoveTier(idx)}>
                                                                Remove
                                                            </Button>
                                                        )}
                                                    </HStack>
                                                </Box>
                                            )}
                                        </Box>
                                    );
                                })}
                            </Box>
                        </Box>
                    </Box>
                </Box>

                {/* Live Authoritative Commission Simulator */}
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={{ base: 4, md: 6 }}>
                    <Text fontSize="md" fontWeight="800" color="#101828">
                        Live Commission Simulator
                    </Text>
                    <Text fontSize="xs" color="#667085" mb={4}>
                        Authoritative server-side deal fee preview matching live transaction creation rules.
                    </Text>

                    <VStack align="stretch" gap={3}>
                        <Box>
                            <Text fontSize="xs" fontWeight="700" color="#344054" mb={1}>
                                Test Deal Amount ({currency})
                            </Text>
                            <Input
                                size="sm"
                                type="number"
                                borderRadius="xl"
                                value={simAmount}
                                onChange={(e) => setSimAmount(e.target.value)}
                                data-testid="commission-sim-amount"
                            />
                        </Box>

                        <Box>
                            <Text fontSize="xs" fontWeight="700" color="#344054" mb={1}>
                                Fee Payer Allocation
                            </Text>
                            <Box
                                as="select"
                                w="100%"
                                h="36px"
                                px={3}
                                borderRadius="xl"
                                borderWidth="1px"
                                borderColor="#D0D5DD"
                                bg="white"
                                fontSize="xs"
                                fontWeight="600"
                                value={simPayer}
                                onChange={(e) => setSimPayer(e.target.value)}
                            >
                                <option value="buyer_100">Buyer Pays 100% Fee</option>
                                <option value="shared_50">Split 50 / 50</option>
                                <option value="seller_100">Seller Pays 100% Fee</option>
                            </Box>
                        </Box>

                        {simulating && !simResult ? (
                            <Flex py={6} justify="center"><Spinner size="sm" color="#155EEF" /></Flex>
                        ) : simResult ? (
                            <VStack align="stretch" gap={2} p={4} borderRadius="xl" bg="#F8FAFC" borderWidth="1px" borderColor="#E5EAF2">
                                <Flex justify="space-between" fontSize="xs">
                                    <Text color="#667085">Applicable Tier</Text>
                                    <Badge bg="#EFF6FF" color="#155EEF" borderRadius="full" px={2.5} fontWeight="800">
                                        {simResult.tierName}
                                    </Badge>
                                </Flex>
                                <Flex justify="space-between" fontSize="xs">
                                    <Text color="#667085">Commission Rate</Text>
                                    <Text fontWeight="800" color="#101828">{Number(simResult.charge_percentage).toFixed(2)}%</Text>
                                </Flex>
                                <Flex justify="space-between" fontSize="xs">
                                    <Text color="#667085">Calculated Commission</Text>
                                    <Text fontWeight="800" color="#7C3AED">{authService.formatCurrency(simResult.total_charge, currency)}</Text>
                                </Flex>
                                <Box h="1px" bg="#E5EAF2" my={1} />
                                <Flex justify="space-between" fontSize="sm">
                                    <Text fontWeight="700" color="#101828">Buyer Pays Total</Text>
                                    <Text fontWeight="900" color="#155EEF">{authService.formatCurrency(simResult.buyer_settlement, currency)}</Text>
                                </Flex>
                                <Flex justify="space-between" fontSize="sm">
                                    <Text fontWeight="700" color="#101828">Seller Receives Net</Text>
                                    <Text fontWeight="900" color="#12B76A">{authService.formatCurrency(simResult.seller_settlement, currency)}</Text>
                                </Flex>
                            </VStack>
                        ) : null}
                    </VStack>
                </Box>
            </Grid>

            {/* Bottom Row: Quick Settings + Recent Changes Audit */}
            <Grid templateColumns={{ base: '1fr', lg: '1fr 1fr' }} gap={5}>
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={{ base: 4, md: 6 }}>
                    <HStack gap={2} mb={1}>
                        <SettingsIcon size={17} color="#155EEF" />
                        <Text fontSize="md" fontWeight="800" color="#101828">Quick Settings</Text>
                    </HStack>
                    <Text fontSize="xs" color="#667085" mb={4}>
                        Manage global commission settings
                    </Text>

                    <VStack align="stretch" gap={3}>
                        <Flex p={3.5} borderRadius="xl" bg="#F8FAFC" borderWidth="1px" borderColor="#E5EAF2" justify="space-between" align="center" gap={3}>
                            <Box>
                                <Text fontSize="xs" fontWeight="800" color="#101828">
                                    Apply Commission on Platform Fee
                                </Text>
                                <Text fontSize="2xs" color="#667085">
                                    Include platform fee in authoritative commission calculation
                                </Text>
                            </Box>
                            <input
                                type="checkbox"
                                disabled={!canManage}
                                checked={settings.apply_on_platform_fee}
                                onChange={(e) => setSettings((p) => ({ ...p, apply_on_platform_fee: e.target.checked }))}
                            />
                        </Flex>

                        <Flex p={3.5} borderRadius="xl" bg="#F8FAFC" borderWidth="1px" borderColor="#E5EAF2" justify="space-between" align="center" gap={3}>
                            <Box>
                                <Text fontSize="xs" fontWeight="800" color="#101828">
                                    Allow Tier Override
                                </Text>
                                <Text fontSize="2xs" color="#667085">
                                    Permit authorized administrators to override tier rates on special deals
                                </Text>
                            </Box>
                            <input
                                type="checkbox"
                                disabled={!canManage}
                                checked={settings.allow_tier_override}
                                onChange={(e) => setSettings((p) => ({ ...p, allow_tier_override: e.target.checked }))}
                            />
                        </Flex>

                        <HStack p={3.5} borderRadius="xl" bg="#ECFDF3" borderWidth="1px" borderColor="#A6F4C5" gap={2.5}>
                            <ShieldIcon size={18} color="#12B76A" />
                            <Text fontSize="xs" fontWeight="700" color="#067647">
                                Your commission structure is active for new transactions. Historical deals retain their original recorded fees.
                            </Text>
                        </HStack>
                    </VStack>
                </Box>

                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={{ base: 4, md: 6 }}>
                    <Flex justify="space-between" align="center" mb={4}>
                        <Text fontSize="md" fontWeight="800" color="#101828">Recent Changes</Text>
                        <Text fontSize="2xs" color="#667085" fontWeight="700">Audit Trail</Text>
                    </Flex>

                    {recentChanges.length === 0 ? (
                        <Flex direction="column" align="center" justify="center" py={10} bg="#F8FAFC" borderRadius="xl">
                            <ClockIcon size={22} color="#98A2B3" />
                            <Text fontSize="xs" fontWeight="700" color="#475467" mt={2}>
                                No commission edits recorded yet
                            </Text>
                            <Text fontSize="2xs" color="#667085">
                                Parameter updates and administrator timestamps appear here after saving.
                            </Text>
                        </Flex>
                    ) : (
                        <VStack align="stretch" gap={3}>
                            {recentChanges.slice(0, 5).map((entry, i) => (
                                <Flex key={i} align="flex-start" gap={2.5} pb={2.5} borderBottomWidth={i < recentChanges.length - 1 ? '1px' : '0px'} borderColor="#F2F4F7">
                                    <Box w={2} h={2} borderRadius="full" bg="#155EEF" mt={1.5} flexShrink={0} />
                                    <Box flex={1} minW={0}>
                                        <Text fontSize="xs" fontWeight="800" color="#101828">
                                            {entry.parameter}: {entry.previous} → {entry.new}
                                        </Text>
                                        <Text fontSize="2xs" color="#667085">
                                            {entry.admin} • {entry.timestamp ? new Date(entry.timestamp).toLocaleString() : 'Recorded'}
                                        </Text>
                                    </Box>
                                </Flex>
                            ))}
                        </VStack>
                    )}
                </Box>
            </Grid>

            {/* Save Changes Confirmation Modal */}
            {confirmModalOpen && (
                <Flex position="fixed" inset={0} bg="rgba(16, 24, 40, 0.55)" zIndex={1200} align="center" justify="center" p={4} onClick={() => setConfirmModalOpen(false)}>
                    <Box bg="white" borderRadius="2xl" maxW="480px" w="100%" p={6} boxShadow="0 24px 60px rgba(16,24,40,0.22)" onClick={(e) => e.stopPropagation()}>
                        <Text fontSize="lg" fontWeight="900" color="#101828">Confirm Pricing Update</Text>
                        <Text fontSize="xs" color="#667085" mt={1} mb={4}>
                            Review the updated tier structure before applying changes. Past deals and settled ledger records will remain untouched.
                        </Text>

                        <VStack align="stretch" gap={2} bg="#F8FAFC" p={3.5} borderRadius="xl" borderWidth="1px" borderColor="#E5EAF2" mb={5} maxH="220px" overflowY="auto">
                            {tiers.map((t, i) => (
                                <Flex key={i} justify="space-between" fontSize="xs">
                                    <Text fontWeight="700" color="#101828">{t.name} ({t.status})</Text>
                                    <Text fontWeight="800" color="#155EEF">{Number(t.rate).toFixed(1)}%</Text>
                                </Flex>
                            ))}
                        </VStack>

                        <HStack justify="flex-end" gap={2}>
                            <Button size="sm" variant="outline" borderRadius="xl" onClick={() => setConfirmModalOpen(false)}>Cancel</Button>
                            <Button size="sm" bg="#155EEF" color="white" borderRadius="xl" loading={saving} onClick={commitSaveChanges}>
                                Confirm & Save Pricing
                            </Button>
                        </HStack>
                    </Box>
                </Flex>
            )}
        </VStack>
    );
};

export default ChargeManagementModule;
