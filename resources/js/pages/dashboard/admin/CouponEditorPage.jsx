import React, { useState, useEffect } from 'react';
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
import { MigratePayDatePicker } from '../../../components/common/MigratePayCalendar';
import { formatShortDate } from '../../../components/admin/AdminUiPrimitives';
import {
    ArrowLeftIcon,
    EyeIcon,
    SendIcon,
    TagIcon,
    CheckCircleIcon,
    CopyIcon,
    CloseIcon,
} from '../../../components/common/Icons';

const CouponPercentBadgeSvg = () => (
    <svg width="110" height="84" viewBox="0 0 110 84" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
            <linearGradient id="cpBlue" x1="12" y1="8" x2="96" y2="74" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#60A5FA" />
                <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
        </defs>
        <rect x="14" y="14" width="82" height="54" rx="14" transform="rotate(-5 55 41)" fill="url(#cpBlue)" />
        <text x="54" y="51" textAnchor="middle" fill="#FFFFFF" fontSize="30" fontWeight="900">%</text>
        <circle cx="94" cy="20" r="6" fill="#FACC15" />
    </svg>
);

export const CouponEditorPage = ({ couponId = null, onBack, onSaved }) => {
    const isEdit = Boolean(couponId);
    const [loading, setLoading] = useState(isEdit);
    const [saving, setSaving] = useState(false);
    const [categories, setCategories] = useState([]);
    const [confirmPublishOpen, setConfirmPublishOpen] = useState(false);
    const [previewOpen, setPreviewOpen] = useState(false);

    const [form, setForm] = useState({
        name: 'Summer Special Offer',
        code: '',
        description: '',
        coupon_category: 'promotional',
        discount_type: 'percentage',
        discount_value: '25',
        max_discount_amount: '100',
        min_deal_amount: '50',
        applies_to_fee_side: 'all',
        total_usage_limit: '1000',
        usage_per_user: '1',
        new_users_only: false,
        require_verified: false,
        eligible_categories: [],
        eligible_user_groups: 'all',
        start_date: '',
        expiry_date: '',
        is_active: true,
    });

    useEffect(() => {
        adminApi.getCategories().then((res) => setCategories(res.categories || [])).catch(() => {});
        if (!couponId) return;

        setLoading(true);
        adminApi.getCoupon(couponId)
            .then((res) => {
                const c = res.coupon;
                if (!c) return;
                setForm({
                    name: c.name || c.code || '',
                    code: c.code || '',
                    description: c.description || '',
                    coupon_category: c.coupon_category || 'promotional',
                    discount_type: c.discount_type || 'percentage',
                    discount_value: String(c.discount_value ?? ''),
                    max_discount_amount: c.max_discount_amount ? String(c.max_discount_amount) : '',
                    min_deal_amount: c.min_deal_amount ? String(c.min_deal_amount) : '',
                    applies_to_fee_side: c.applies_to_fee_side || 'all',
                    total_usage_limit: c.total_usage_limit ? String(c.total_usage_limit) : '',
                    usage_per_user: c.usage_per_user ? String(c.usage_per_user) : '',
                    new_users_only: Boolean(c.new_users_only),
                    require_verified: Boolean(c.require_verified),
                    eligible_categories: Array.isArray(c.eligible_categories) ? c.eligible_categories : [],
                    eligible_user_groups: c.eligible_user_groups || 'all',
                    start_date: c.start_date ? String(c.start_date).slice(0, 16) : '',
                    expiry_date: c.expiry_date ? String(c.expiry_date).slice(0, 16) : '',
                    is_active: Boolean(c.is_active),
                });
            })
            .catch(() => toaster.error({ title: 'Load Failed', description: 'Unable to load coupon record.' }))
            .finally(() => setLoading(false));
    }, [couponId]);

    const generateCode = () => {
        const prefix = (form.name || 'MIGRATE')
            .replace(/[^A-Za-z0-9]/g, '')
            .slice(0, 6)
            .toUpperCase() || 'SAVE';
        const suffix = Math.random().toString(36).substring(2, 6).toUpperCase();
        setForm((p) => ({ ...p, code: `${prefix}${suffix}` }));
    };

    const toggleCategory = (catId) => {
        setForm((p) => {
            const exists = p.eligible_categories.includes(catId);
            return {
                ...p,
                eligible_categories: exists ? p.eligible_categories.filter((id) => id !== catId) : [...p.eligible_categories, catId],
            };
        });
    };

    // Real preview calculation on sample ৳10,000 deal with 5% fee (৳500)
    const sampleFee = 500;
    const rawVal = Number(form.discount_value || 0);
    let estDiscount = form.discount_type === 'fee_waiver'
        ? sampleFee
        : form.discount_type === 'percentage'
            ? (sampleFee * Math.min(100, rawVal)) / 100
            : rawVal;
    if (form.max_discount_amount && Number(form.max_discount_amount) > 0) {
        estDiscount = Math.min(estDiscount, Number(form.max_discount_amount));
    }
    estDiscount = Math.min(sampleFee, Math.max(0, estDiscount));

    const handleSubmit = async (activateFlag) => {
        if (!form.code.trim()) {
            toaster.error({ title: 'Coupon Code Required', description: 'Enter a unique coupon code or click Generate.' });
            return;
        }
        if (form.start_date && form.expiry_date && new Date(form.expiry_date) < new Date(form.start_date)) {
            toaster.error({ title: 'Invalid Schedule', description: 'End date must be on or after start date.' });
            return;
        }
        if (form.discount_type !== 'fee_waiver' && (!(Number(form.discount_value) > 0))) {
            toaster.error({ title: 'Invalid Discount', description: 'Enter a discount value greater than zero.' });
            return;
        }

        setSaving(true);
        try {
            const payload = {
                name: form.name.trim() || form.code.trim(),
                code: form.code.trim().toUpperCase(),
                description: form.description.trim() || null,
                coupon_category: form.coupon_category,
                discount_type: form.discount_type,
                discount_value: form.discount_type === 'fee_waiver' ? 100 : Number(form.discount_value),
                max_discount_amount: form.max_discount_amount ? Number(form.max_discount_amount) : null,
                min_deal_amount: form.min_deal_amount ? Number(form.min_deal_amount) : null,
                applies_to_fee_side: form.applies_to_fee_side,
                total_usage_limit: form.total_usage_limit ? Number(form.total_usage_limit) : null,
                usage_per_user: form.usage_per_user ? Number(form.usage_per_user) : null,
                new_users_only: Boolean(form.new_users_only),
                require_verified: Boolean(form.require_verified),
                eligible_categories: form.eligible_categories.length > 0 ? form.eligible_categories : null,
                eligible_user_groups: form.eligible_user_groups,
                start_date: form.start_date || null,
                expiry_date: form.expiry_date || null,
                is_active: activateFlag,
            };

            if (isEdit) {
                await adminApi.updateCoupon(couponId, payload);
                toaster.success({ title: 'Coupon Updated', description: `Coupon "${payload.code}" saved.` });
            } else {
                await adminApi.createCoupon(payload);
                toaster.success({ title: activateFlag ? 'Coupon Published' : 'Draft Saved', description: `Coupon "${payload.code}" saved cleanly.` });
            }
            setConfirmPublishOpen(false);
            onSaved?.();
        } catch (err) {
            toaster.error({
                title: 'Save Failed',
                description: err?.response?.data?.message || 'Unable to save coupon configuration.',
            });
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <Flex py={20} justify="center" align="center" gap={3}>
                <Spinner color="#155EEF" size="lg" />
                <Text fontSize="sm" fontWeight="700" color="#475467">Loading Coupon Editor...</Text>
            </Flex>
        );
    }

    const promoBadgeTitle = form.discount_type === 'fee_waiver'
        ? '100% FEE WAIVED'
        : form.discount_type === 'fixed'
            ? `৳${form.discount_value || 0} OFF`
            : `${form.discount_value || 0}% OFF`;

    return (
        <Box maxW="1440px" mx="auto" spaceY={5}>
            {/* Header Card */}
            <Flex bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" px={5} py={4} justify="space-between" align="center" gap={3} flexWrap="wrap">
                <HStack gap={3}>
                    <Button size="xs" variant="outline" borderRadius="xl" onClick={onBack}>
                        <HStack gap={1}><ArrowLeftIcon size={13} /><Text>Fee Coupons</Text></HStack>
                    </Button>
                    <Flex w="42px" h="42px" borderRadius="xl" bg="linear-gradient(135deg, #6366F1, #4338CA)" color="white" align="center" justify="center">
                        <TagIcon size={20} />
                    </Flex>
                    <Box>
                        <Text fontSize="lg" fontWeight="900" color="#101828">{isEdit ? 'Edit Coupon' : 'Create Coupon'}</Text>
                        <Text fontSize="xs" color="#667085">Configure discount caps, fee-side rules, eligibility & schedules.</Text>
                    </Box>
                </HStack>

                <HStack gap={2} flexWrap="wrap">
                    <Button size="sm" variant="outline" borderRadius="xl" disabled={saving} onClick={() => handleSubmit(false)}>
                        Save Draft
                    </Button>
                    <Button size="sm" variant="outline" borderRadius="xl" onClick={() => setPreviewOpen(true)}>
                        <HStack gap={1.5}><EyeIcon size={14} /><Text>Preview</Text></HStack>
                    </Button>
                    <Button size="sm" bg="#155EEF" color="white" borderRadius="xl" px={5} fontWeight="800" disabled={saving} onClick={() => setConfirmPublishOpen(true)}>
                        <HStack gap={1.5}><SendIcon size={14} /><Text>Publish Coupon</Text></HStack>
                    </Button>
                </HStack>
            </Flex>

            {/* Main Structured Grid */}
            <Grid templateColumns={{ base: '1fr', xl: '1.8fr 320px' }} gap={5} alignItems="start">
                <VStack align="stretch" gap={5}>
                    {/* Row 1: Basic Information + Discount Configuration */}
                    <SimpleGrid columns={{ base: 1, lg: 2 }} gap={5}>
                        {/* A. Basic Information */}
                        <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5} spaceY={3.5}>
                            <Flex justify="space-between" align="flex-start">
                                <Box>
                                    <Text fontSize="md" fontWeight="800" color="#101828">Basic Information</Text>
                                    <Text fontSize="xs" color="#667085">Provide core details for this fee coupon.</Text>
                                </Box>
                                <Box display={{ base: 'none', sm: 'block' }}><CouponPercentBadgeSvg /></Box>
                            </Flex>

                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#344054" mb={1}>Coupon Name *</Text>
                                <Input size="sm" borderRadius="xl" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} placeholder="e.g., Summer Special Offer" />
                            </Box>

                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#344054" mb={1}>Coupon Code *</Text>
                                <HStack gap={2}>
                                    <Input
                                        size="sm"
                                        borderRadius="xl"
                                        fontFamily="mono"
                                        fontWeight="800"
                                        textTransform="uppercase"
                                        value={form.code}
                                        onChange={(e) => setForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                                        placeholder="SUMMER25"
                                    />
                                    <Button size="sm" variant="outline" borderRadius="xl" onClick={generateCode}>
                                        Generate
                                    </Button>
                                </HStack>
                            </Box>

                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#344054" mb={1}>Internal Description</Text>
                                <Textarea rows={2} size="sm" borderRadius="xl" value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} placeholder="Describe campaign terms and intended audience..." />
                            </Box>

                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#344054" mb={1.5}>Coupon Type</Text>
                                <SimpleGrid columns={3} gap={2}>
                                    {[
                                        { id: 'percentage', label: 'Percentage' },
                                        { id: 'fixed', label: 'Fixed Amount' },
                                        { id: 'fee_waiver', label: 'Fee Waiver' },
                                    ].map((t) => (
                                        <Button
                                            key={t.id}
                                            size="xs"
                                            h="34px"
                                            borderRadius="xl"
                                            bg={form.discount_type === t.id ? '#EFF6FF' : 'white'}
                                            color={form.discount_type === t.id ? '#155EEF' : '#475467'}
                                            borderWidth="1px"
                                            borderColor={form.discount_type === t.id ? '#155EEF' : '#D0D5DD'}
                                            fontWeight="700"
                                            onClick={() => setForm((p) => ({ ...p, discount_type: t.id }))}
                                        >
                                            {t.label}
                                        </Button>
                                    ))}
                                </SimpleGrid>
                            </Box>
                        </Box>

                        {/* B & C. Discount Configuration & Fee Application Rules */}
                        <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5} spaceY={3.5}>
                            <Box>
                                <Text fontSize="md" fontWeight="800" color="#101828">Discount Configuration & Fee Rules</Text>
                                <Text fontSize="xs" color="#667085">Applies strictly to platform fees — never discounts deal principal.</Text>
                            </Box>

                            {form.discount_type !== 'fee_waiver' && (
                                <Box>
                                    <Text fontSize="xs" fontWeight="700" color="#344054" mb={1}>
                                        {form.discount_type === 'percentage' ? 'Discount Percentage (%) *' : 'Fixed Discount Amount (৳) *'}
                                    </Text>
                                    <Input
                                        size="sm"
                                        type="number"
                                        min="0.01"
                                        step="0.01"
                                        max={form.discount_type === 'percentage' ? '100' : undefined}
                                        borderRadius="xl"
                                        value={form.discount_value}
                                        onChange={(e) => setForm((p) => ({ ...p, discount_value: e.target.value }))}
                                    />
                                </Box>
                            )}

                            <SimpleGrid columns={2} gap={3}>
                                <Box>
                                    <Text fontSize="xs" fontWeight="700" color="#344054" mb={1}>Max Discount Cap (৳)</Text>
                                    <Input size="sm" type="number" min="0" borderRadius="xl" value={form.max_discount_amount} onChange={(e) => setForm((p) => ({ ...p, max_discount_amount: e.target.value }))} placeholder="No cap" />
                                </Box>
                                <Box>
                                    <Text fontSize="xs" fontWeight="700" color="#344054" mb={1}>Min Deal Amount (৳)</Text>
                                    <Input size="sm" type="number" min="0" borderRadius="xl" value={form.min_deal_amount} onChange={(e) => setForm((p) => ({ ...p, min_deal_amount: e.target.value }))} placeholder="0" />
                                </Box>
                            </SimpleGrid>

                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#344054" mb={1}>Applicable Platform Fee Side</Text>
                                <select
                                    value={form.applies_to_fee_side}
                                    onChange={(e) => setForm((p) => ({ ...p, applies_to_fee_side: e.target.value }))}
                                    style={{ width: '100%', height: '36px', borderRadius: '12px', border: '1px solid #D0D5DD', fontSize: '12px', fontWeight: 700, padding: '0 10px' }}
                                >
                                    <option value="all">Both / Total Platform Fee (Proportional Split)</option>
                                    <option value="buyer">Buyer-Side Platform Fee Only</option>
                                    <option value="seller">Seller-Side Platform Fee Only</option>
                                </select>
                            </Box>

                            <Box p={3.5} borderRadius="xl" bg="#F8FAFC" borderWidth="1px" borderColor="#E5EAF2">
                                <Text fontSize="11px" fontWeight="800" color="#155EEF" textTransform="uppercase">Sample Fee Simulation (৳10,000 Deal @ 5% Fee)</Text>
                                <Flex justify="space-between" mt={1.5} fontSize="xs">
                                    <Text color="#475467">Original Fee: <strong>৳{sampleFee.toFixed(2)}</strong></Text>
                                    <Text color="#027A48">Discount: <strong>-৳{estDiscount.toFixed(2)}</strong></Text>
                                    <Text color="#101828">Net Fee: <strong>৳{(sampleFee - estDiscount).toFixed(2)}</strong></Text>
                                </Flex>
                            </Box>
                        </Box>
                    </SimpleGrid>

                    {/* Row 2: Usage Restrictions + Scheduling */}
                    <SimpleGrid columns={{ base: 1, lg: 2 }} gap={5}>
                        <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5} spaceY={3.5}>
                            <Text fontSize="md" fontWeight="800" color="#101828">Usage Restrictions</Text>
                            <SimpleGrid columns={2} gap={3}>
                                <Box>
                                    <Text fontSize="xs" fontWeight="700" color="#344054" mb={1}>Total Usage Limit</Text>
                                    <Input size="sm" type="number" min="1" borderRadius="xl" value={form.total_usage_limit} onChange={(e) => setForm((p) => ({ ...p, total_usage_limit: e.target.value }))} placeholder="Unlimited" />
                                </Box>
                                <Box>
                                    <Text fontSize="xs" fontWeight="700" color="#344054" mb={1}>Per User Limit</Text>
                                    <Input size="sm" type="number" min="1" borderRadius="xl" value={form.usage_per_user} onChange={(e) => setForm((p) => ({ ...p, usage_per_user: e.target.value }))} placeholder="Unlimited" />
                                </Box>
                            </SimpleGrid>

                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#344054" mb={1.5}>Eligible Deal Categories (Empty = All Categories)</Text>
                                <Flex gap={1.5} flexWrap="wrap">
                                    {categories.map((cat) => {
                                        const selected = form.eligible_categories.includes(cat.id);
                                        return (
                                            <Button
                                                key={cat.id}
                                                size="xs"
                                                borderRadius="full"
                                                bg={selected ? '#155EEF' : '#F8FAFC'}
                                                color={selected ? 'white' : '#475467'}
                                                borderWidth="1px"
                                                borderColor={selected ? '#155EEF' : '#E2E8F0'}
                                                onClick={() => toggleCategory(cat.id)}
                                            >
                                                {cat.name}
                                            </Button>
                                        );
                                    })}
                                </Flex>
                            </Box>

                            <Flex justify="space-between" align="center" pt={1}>
                                <Text fontSize="xs" fontWeight="600" color="#344054">New Users Only (First Deal)</Text>
                                <input type="checkbox" checked={form.new_users_only} onChange={(e) => setForm((p) => ({ ...p, new_users_only: e.target.checked }))} />
                            </Flex>
                            <Flex justify="space-between" align="center">
                                <Text fontSize="xs" fontWeight="600" color="#344054">Require Account Verification (KYC)</Text>
                                <input type="checkbox" checked={form.require_verified} onChange={(e) => setForm((p) => ({ ...p, require_verified: e.target.checked }))} />
                            </Flex>
                        </Box>

                        <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5} spaceY={3.5}>
                            <Text fontSize="md" fontWeight="800" color="#101828">Scheduling & Activation</Text>
                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#344054" mb={1}>Start Date & Time</Text>
                                <MigratePayDatePicker
                                    size="sm"
                                    borderRadius="xl"
                                    enableTime
                                    placeholder="Select start date & time"
                                    value={form.start_date}
                                    onChange={(val) => setForm((p) => ({ ...p, start_date: val }))}
                                />
                            </Box>
                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#344054" mb={1}>End Date & Time</Text>
                                <MigratePayDatePicker
                                    size="sm"
                                    borderRadius="xl"
                                    enableTime
                                    placeholder="Select end date & time"
                                    minDate={form.start_date ? form.start_date.slice(0, 10) : ''}
                                    value={form.expiry_date}
                                    onChange={(val) => setForm((p) => ({ ...p, expiry_date: val }))}
                                />
                            </Box>
                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#344054" mb={1}>Initial Status</Text>
                                <select value={form.is_active ? 'active' : 'paused'} onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.value === 'active' }))} style={{ width: '100%', height: '36px', borderRadius: '12px', border: '1px solid #D0D5DD', fontSize: '12px', fontWeight: 700, padding: '0 10px' }}>
                                    <option value="active">Active (Or Scheduled if Start Date is future)</option>
                                    <option value="paused">Paused / Draft</option>
                                </select>
                            </Box>
                        </Box>
                    </SimpleGrid>
                </VStack>

                {/* Right Column: Live Coupon Preview & Quick Summary */}
                <VStack align="stretch" gap={4}>
                    <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={4}>
                        <Text fontSize="sm" fontWeight="800" color="#101828">Coupon Preview</Text>
                        <Text fontSize="xs" color="#667085" mb={3}>How this promotion appears to deal initiators.</Text>
                        <Box
                            borderRadius="2xl"
                            p={5}
                            textAlign="center"
                            color="white"
                            bg="linear-gradient(155deg, #0F172A 0%, #1E3A8A 62%, #2563EB 100%)"
                            boxShadow="0 14px 32px rgba(15, 23, 42, 0.25)"
                        >
                            <Text fontSize="2xl" fontWeight="900" color="#FACC15">{promoBadgeTitle}</Text>
                            <Text fontSize="sm" fontWeight="700" mt={1}>{form.name || 'Promotional Offer'}</Text>
                            <Box my={3} p={2.5} borderRadius="xl" bg="rgba(255,255,255,0.1)" borderWidth="1px" borderStyle="dashed" borderColor="whiteAlpha.500">
                                <Text fontSize="10px" color="whiteAlpha.800">PROMO CODE</Text>
                                <Text fontSize="md" fontWeight="900" fontFamily="mono" color="#FACC15" letterSpacing="0.08em">
                                    {form.code || 'ENTER-CODE'}
                                </Text>
                            </Box>
                            <Button
                                size="xs"
                                bg="#FACC15"
                                color="#0F172A"
                                fontWeight="800"
                                borderRadius="full"
                                px={4}
                                onClick={() => {
                                    if (form.code) {
                                        navigator.clipboard?.writeText(form.code);
                                        toaster.info({ title: 'Copied Code', description: form.code });
                                    }
                                }}
                            >
                                <HStack gap={1.5}><CopyIcon size={12} /><Text>Copy Code</Text></HStack>
                            </Button>
                            <Text fontSize="10px" color="whiteAlpha.700" mt={3}>
                                {form.require_verified ? 'Verified KYC Only • ' : ''}
                                {form.new_users_only ? 'First Deal Only' : 'All Eligible Deals'}
                            </Text>
                        </Box>
                    </Box>

                    <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={4} spaceY={2}>
                        <Text fontSize="sm" fontWeight="800" color="#101828" mb={1}>Quick Summary</Text>
                        {[
                            ['Discount', promoBadgeTitle],
                            ['Max Cap', form.max_discount_amount ? `৳${form.max_discount_amount}` : 'Unlimited'],
                            ['Min Deal Amount', form.min_deal_amount ? `৳${form.min_deal_amount}` : 'None'],
                            ['Fee Side', form.applies_to_fee_side === 'buyer' ? 'Buyer Only' : form.applies_to_fee_side === 'seller' ? 'Seller Only' : 'All Fees'],
                            ['Usage Limit', form.total_usage_limit || 'Unlimited'],
                            ['Per User Limit', form.usage_per_user || 'Unlimited'],
                            ['Valid Until', form.expiry_date ? formatShortDate(form.expiry_date) : 'No Expiry'],
                        ].map(([k, v]) => (
                            <Flex key={k} justify="space-between" fontSize="xs" borderBottomWidth="1px" borderColor="#F8FAFC" pb={1.5}>
                                <Text color="#667085">{k}</Text>
                                <Text fontWeight="800" color="#101828">{v}</Text>
                            </Flex>
                        ))}
                    </Box>
                </VStack>
            </Grid>

            {/* Publish Confirmation Safeguard */}
            {confirmPublishOpen && (
                <Portal>
                    <Flex position="fixed" inset={0} zIndex={1600} bg="rgba(15,23,42,0.55)" align="center" justify="center" p={4} onClick={() => setConfirmPublishOpen(false)}>
                        <Box bg="white" borderRadius="2xl" maxW="440px" w="full" p={6} onClick={(e) => e.stopPropagation()}>
                            <HStack gap={2.5} mb={2}>
                                <CheckCircleIcon size={20} color="#12B76A" />
                                <Text fontSize="md" fontWeight="800" color="#101828">Confirm Financial Coupon Activation</Text>
                            </HStack>
                            <Text fontSize="xs" color="#475467">
                                Publishing <strong>{form.code.toUpperCase()}</strong> ({promoBadgeTitle}) will make it immediately redeemable against MigratePay platform fees matching your rules.
                            </Text>
                            <HStack justify="flex-end" gap={2} mt={5}>
                                <Button size="sm" variant="outline" borderRadius="xl" onClick={() => setConfirmPublishOpen(false)}>Cancel</Button>
                                <Button size="sm" bg="#155EEF" color="white" borderRadius="xl" onClick={() => handleSubmit(true)} disabled={saving}>
                                    {saving ? 'Activating...' : 'Confirm & Publish'}
                                </Button>
                            </HStack>
                        </Box>
                    </Flex>
                </Portal>
            )}

            {previewOpen && (
                <Portal>
                    <Flex position="fixed" inset={0} zIndex={1600} bg="rgba(15,23,42,0.55)" align="center" justify="center" p={4} onClick={() => setPreviewOpen(false)}>
                        <Box bg="white" borderRadius="2xl" maxW="420px" w="full" p={5} onClick={(e) => e.stopPropagation()}>
                            <Flex justify="space-between" align="center" mb={3}>
                                <Text fontSize="sm" fontWeight="800">User Deal Checkout Preview</Text>
                                <Button size="xs" variant="ghost" onClick={() => setPreviewOpen(false)}><CloseIcon size={16} /></Button>
                            </Flex>
                            <Box p={4} borderRadius="xl" bg="#ECFDF3" borderWidth="1px" borderColor="#ABEFC6">
                                <Text fontSize="xs" fontWeight="800" color="#027A48">✓ Coupon "{form.code || 'CODE'}" Applied</Text>
                                <Text fontSize="xs" color="#065F46" mt={1}>
                                    Saves <strong>৳{estDiscount.toFixed(2)}</strong> on a ৳10,000 deal's platform fee (Principal ৳10,000 remains unchanged).
                                </Text>
                            </Box>
                        </Box>
                    </Flex>
                </Portal>
            )}
        </Box>
    );
};

export default CouponEditorPage;
