import React, { useState, useEffect, useMemo } from 'react';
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
    Spinner,
} from '@chakra-ui/react';
import adminApi from '../../../services/adminApi';
import { toaster } from '../../../components/feedback/toaster';
import {
    ArrowLeftIcon,
    UserPlusIcon,
    SettingsIcon,
    DashboardIcon,
    FileTextIcon,
    MegaphoneIcon,
    WalletIcon,
    UsersIcon,
    EyeIcon,
    CopyIcon,
    LockIcon,
    CheckIcon,
    ShieldIcon,
} from '../../../components/common/Icons';

const AREA_VISUALS = {
    core_operations: { icon: DashboardIcon, color: '#155EEF' },
    content_engine: { icon: FileTextIcon, color: '#2563EB' },
    promotion_marketing: { icon: MegaphoneIcon, color: '#0284C7' },
    financial_control: { icon: WalletIcon, color: '#1D4ED8' },
    users_support: { icon: UsersIcon, color: '#155EEF' },
    settings: { icon: SettingsIcon, color: '#334155' },
};

const ACTION_LABELS = {
    view: 'View',
    create: 'Create',
    edit: 'Edit',
    delete: 'Delete',
    approve: 'Approve',
    reject: 'Reject',
    manage: 'Manage',
    export: 'Export',
};

export const StaffEditorPage = ({
    staffId = null,
    meta,
    onBack,
    onSaved,
}) => {
    const isEdit = Boolean(staffId);
    const [loading, setLoading] = useState(isEdit);
    const [saving, setSaving] = useState(false);
    const [showPass, setShowPass] = useState(false);
    const [showConfirmPass, setShowConfirmPass] = useState(false);
    const [showGranular, setShowGranular] = useState(true);
    const [originalRole, setOriginalRole] = useState(null);
    const [isProtectedMaster, setIsProtectedMaster] = useState(false);

    const roles = meta?.roles || [];
    const assignableRoles = meta?.assignable_roles || [];
    const responsibilityGroups = meta?.responsibility_groups || [];
    const actorAccess = meta?.actor_access || {};

    const [form, setForm] = useState({
        name: '',
        username: '',
        email: '',
        password: '',
        password_confirmation: '',
        role_key: assignableRoles.includes('manager') ? 'manager' : (assignableRoles[0] || 'support_agent'),
        status: 'Active',
        staff_code: 'Auto-generated on create',
        responsibilities: ['promotion_marketing', 'users_support'],
        permissions: {
            promotion_marketing: ['view', 'create', 'edit', 'manage'],
            users_support: ['view', 'create', 'edit', 'manage'],
        },
    });

    useEffect(() => {
        if (!isEdit) return;
        let active = true;
        setLoading(true);
        adminApi.getStaffMember(staffId)
            .then((res) => {
                if (!active || !res?.success || !res.staff) return;
                const s = res.staff;
                setOriginalRole(s.role_key);
                setIsProtectedMaster(Boolean(s.is_protected_master));
                setForm({
                    name: s.name || '',
                    username: s.username || '',
                    email: s.email || '',
                    password: '',
                    password_confirmation: '',
                    role_key: s.role_key || 'support_agent',
                    status: s.status || 'Active',
                    staff_code: s.staff_code || '',
                    responsibilities: Array.isArray(s.responsibilities) ? s.responsibilities : [],
                    permissions: s.permissions && typeof s.permissions === 'object' ? s.permissions : {},
                });
            })
            .catch((err) => {
                toaster.create({
                    title: 'Failed to Load Staff Account',
                    description: err?.response?.data?.message || 'Unable to load staff permissions.',
                    type: 'error',
                });
                onBack?.();
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => { active = false; };
    }, [staffId, isEdit]);

    const isAreaPermittedForRole = (areaKey, roleKey) => {
        if (roleKey === 'support_agent') {
            return ['promotion_marketing', 'users_support'].includes(areaKey);
        }
        return true;
    };

    const isAreaPermittedByActor = (areaKey) => {
        if (actorAccess?.role_key === 'master_controller') return true;
        return Array.isArray(actorAccess?.responsibilities) && actorAccess.responsibilities.includes(areaKey);
    };

    const isActionPermitted = (areaKey, action, roleKey) => {
        if (action === 'delete' && roleKey === 'support_agent') return false;
        if (actorAccess?.role_key === 'master_controller') return true;
        const actorAreaActions = actorAccess?.permissions?.[areaKey] || [];
        return actorAreaActions.includes(action);
    };

    const handleRoleChange = (newRoleKey) => {
        setForm((prev) => {
            const validAreas = prev.responsibilities.filter((a) => isAreaPermittedForRole(a, newRoleKey) && isAreaPermittedByActor(a));
            const fallbackAreas = newRoleKey === 'support_agent'
                ? ['promotion_marketing', 'users_support']
                : validAreas;
            const finalAreas = fallbackAreas.length > 0 ? fallbackAreas : ['users_support'];

            const nextPerms = { ...prev.permissions };
            finalAreas.forEach((area) => {
                const grp = responsibilityGroups.find((g) => g.key === area);
                const allowed = (grp?.actions || ['view']).filter((act) => isActionPermitted(area, act, newRoleKey));
                if (!Array.isArray(nextPerms[area]) || nextPerms[area].length === 0) {
                    nextPerms[area] = newRoleKey === 'master_controller'
                        ? allowed
                        : allowed.filter((a) => a !== 'delete');
                } else {
                    nextPerms[area] = nextPerms[area].filter((act) => allowed.includes(act));
                }
            });

            return {
                ...prev,
                role_key: newRoleKey,
                responsibilities: finalAreas,
                permissions: nextPerms,
            };
        });
    };

    const toggleArea = (areaKey) => {
        if (!isAreaPermittedForRole(areaKey, form.role_key) || !isAreaPermittedByActor(areaKey)) return;
        setForm((prev) => {
            const exists = prev.responsibilities.includes(areaKey);
            const nextAreas = exists
                ? prev.responsibilities.filter((a) => a !== areaKey)
                : [...prev.responsibilities, areaKey];

            const nextPerms = { ...prev.permissions };
            if (!exists) {
                const grp = responsibilityGroups.find((g) => g.key === areaKey);
                const allowed = (grp?.actions || ['view']).filter((act) => isActionPermitted(areaKey, act, prev.role_key));
                nextPerms[areaKey] = prev.role_key === 'master_controller'
                    ? allowed
                    : allowed.filter((a) => a !== 'delete');
            }
            return { ...prev, responsibilities: nextAreas, permissions: nextPerms };
        });
    };

    const toggleAction = (areaKey, action) => {
        if (!isActionPermitted(areaKey, action, form.role_key)) return;
        setForm((prev) => {
            const cur = Array.isArray(prev.permissions[areaKey]) ? prev.permissions[areaKey] : ['view'];
            let next = cur.includes(action) ? cur.filter((a) => a !== action) : [...cur, action];
            if (next.length === 0) next = ['view'];
            return {
                ...prev,
                permissions: {
                    ...prev.permissions,
                    [areaKey]: next,
                },
            };
        });
    };

    const selectedCount = form.responsibilities.length;

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!form.name.trim() || !form.username.trim() || !form.email.trim()) {
            toaster.create({ title: 'Full Name, Username, and Email are required.', type: 'warning' });
            return;
        }
        if (!isEdit && (!form.password || form.password.length < 8)) {
            toaster.create({ title: 'Password must be at least 8 characters.', type: 'warning' });
            return;
        }
        if (form.password && form.password !== form.password_confirmation) {
            toaster.create({ title: 'Password confirmation does not match.', type: 'warning' });
            return;
        }
        if (form.responsibilities.length === 0) {
            toaster.create({ title: 'Select at least one responsibility area.', type: 'warning' });
            return;
        }

        if (isEdit && originalRole && originalRole !== form.role_key) {
            if (!window.confirm(`Confirm changing this staff member's fixed role to ${form.role_key.replace('_', ' ')}?`)) {
                return;
            }
        }

        setSaving(true);
        try {
            const payload = {
                name: form.name.trim(),
                username: form.username.trim(),
                email: form.email.trim(),
                role_key: form.role_key,
                status: form.status,
                responsibilities: form.responsibilities,
                permissions: form.permissions,
            };
            if (form.password) {
                payload.password = form.password;
                payload.password_confirmation = form.password_confirmation;
            }

            const res = isEdit
                ? await adminApi.updateStaffMember(staffId, payload)
                : await adminApi.createStaffMember(payload);

            if (res?.success) {
                toaster.create({
                    title: isEdit ? 'Staff Account Updated' : 'Staff Member Created',
                    description: res.message,
                    type: 'success',
                });
                onSaved?.();
            }
        } catch (err) {
            toaster.create({
                title: 'Save Failed',
                description: err?.response?.data?.message || 'Unable to save staff privileges.',
                type: 'error',
            });
        } finally {
            setSaving(false);
        }
    };

    const handleCopyCode = () => {
        if (!form.staff_code || form.staff_code.startsWith('Auto')) return;
        navigator.clipboard?.writeText(form.staff_code);
        toaster.create({ title: `Copied ${form.staff_code}`, type: 'info' });
    };

    if (loading) {
        return (
            <Flex justify="center" align="center" minH="380px" gap={3}>
                <Spinner color="#155EEF" />
                <Text fontSize="sm" color="#667085" fontWeight="600">Loading staff privileges...</Text>
            </Flex>
        );
    }

    return (
        <form onSubmit={handleSubmit}>
            <VStack align="stretch" gap={5}>
                {/* Breadcrumb Top Bar */}
                <Flex justify="space-between" align="center" flexWrap="wrap" gap={3}>
                    <HStack gap={2}>
                        <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            borderColor="#D0D5DD"
                            bg="white"
                            borderRadius="lg"
                            leftIcon={<ArrowLeftIcon size={13} />}
                            onClick={onBack}
                        >
                            Staff Privileges
                        </Button>
                        <Text fontSize="xs" color="#667085">&gt;</Text>
                        <Text fontSize="sm" fontWeight="900" color="#101828">
                            {isEdit ? `Edit Staff Member (${form.staff_code})` : 'Add Staff Member'}
                        </Text>
                    </HStack>
                    {isProtectedMaster && (
                        <Badge bg="#FEF3C7" color="#92400E" borderRadius="full" px={3} py={1} fontSize="xs" fontWeight="800">
                            Protected Master Controller
                        </Badge>
                    )}
                </Flex>

                {/* Two-Column Approved Layout */}
                <Grid templateColumns={{ base: '1fr', xl: '1fr 1.25fr' }} gap={5} alignItems="start">
                    {/* Left Card: Staff Information */}
                    <Box
                        bg="white"
                        borderRadius="2xl"
                        borderWidth="1px"
                        borderColor="#E5EAF2"
                        p={{ base: 5, md: 6 }}
                        boxShadow="0 2px 10px rgba(15, 23, 42, 0.04)"
                    >
                        <HStack gap={2.5} mb={5}>
                            <Flex w="34px" h="34px" borderRadius="xl" bg="#EFF6FF" color="#155EEF" align="center" justify="center">
                                <UserPlusIcon size={18} />
                            </Flex>
                            <Text fontSize="md" fontWeight="900" color="#101828">Staff Information</Text>
                        </HStack>

                        <Grid templateColumns={{ base: '1fr', md: '1fr 1fr' }} gap={4}>
                            <Box>
                                <Text fontSize="xs" fontWeight="800" color="#344054" mb={1.5}>Full Name *</Text>
                                <Input
                                    size="sm"
                                    h="40px"
                                    borderRadius="xl"
                                    borderColor="#D0D5DD"
                                    value={form.name}
                                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                                    placeholder="e.g. Sarah Johnson"
                                    required
                                />
                            </Box>

                            <Box>
                                <Text fontSize="xs" fontWeight="800" color="#344054" mb={1.5}>
                                    {isEdit ? 'New Password (optional)' : 'Password *'}
                                </Text>
                                <Flex align="center" borderWidth="1px" borderColor="#D0D5DD" borderRadius="xl" h="40px" px={2.5}>
                                    <Input
                                        type={showPass ? 'text' : 'password'}
                                        border="none"
                                        _focus={{ boxShadow: 'none' }}
                                        fontSize="xs"
                                        value={form.password}
                                        onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                                        placeholder={isEdit ? 'Leave blank to keep existing' : 'Minimum 8 characters'}
                                    />
                                    <Button type="button" size="xs" variant="ghost" onClick={() => setShowPass((v) => !v)} aria-label="Toggle password">
                                        <EyeIcon size={14} color="#667085" />
                                    </Button>
                                </Flex>
                            </Box>

                            <Box>
                                <Text fontSize="xs" fontWeight="800" color="#344054" mb={1.5}>Username *</Text>
                                <Input
                                    size="sm"
                                    h="40px"
                                    borderRadius="xl"
                                    borderColor="#D0D5DD"
                                    value={form.username}
                                    onChange={(e) => setForm((p) => ({ ...p, username: e.target.value }))}
                                    placeholder="e.g. sarah.johnson"
                                    required
                                />
                            </Box>

                            <Box>
                                <Text fontSize="xs" fontWeight="800" color="#344054" mb={1.5}>
                                    {isEdit ? 'Confirm New Password' : 'Confirm Password *'}
                                </Text>
                                <Flex align="center" borderWidth="1px" borderColor="#D0D5DD" borderRadius="xl" h="40px" px={2.5}>
                                    <Input
                                        type={showConfirmPass ? 'text' : 'password'}
                                        border="none"
                                        _focus={{ boxShadow: 'none' }}
                                        fontSize="xs"
                                        value={form.password_confirmation}
                                        onChange={(e) => setForm((p) => ({ ...p, password_confirmation: e.target.value }))}
                                        placeholder="Re-enter password"
                                    />
                                    <Button type="button" size="xs" variant="ghost" onClick={() => setShowConfirmPass((v) => !v)} aria-label="Toggle confirmation password">
                                        <EyeIcon size={14} color="#667085" />
                                    </Button>
                                </Flex>
                            </Box>

                            <Box>
                                <Text fontSize="xs" fontWeight="800" color="#344054" mb={1.5}>Email Address *</Text>
                                <Input
                                    type="email"
                                    size="sm"
                                    h="40px"
                                    borderRadius="xl"
                                    borderColor="#D0D5DD"
                                    value={form.email}
                                    onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                                    placeholder="name@migratepay.com"
                                    required
                                />
                            </Box>

                            <Box>
                                <Text fontSize="xs" fontWeight="800" color="#344054" mb={1.5}>Role Title *</Text>
                                <select
                                    value={form.role_key}
                                    disabled={isProtectedMaster}
                                    onChange={(e) => handleRoleChange(e.target.value)}
                                    style={{
                                        width: '100%',
                                        height: '40px',
                                        borderRadius: '12px',
                                        border: '1px solid #D0D5DD',
                                        padding: '0 12px',
                                        fontSize: '13px',
                                        fontWeight: 700,
                                        color: '#101828',
                                        background: isProtectedMaster ? '#F8FAFC' : '#FFFFFF',
                                    }}
                                >
                                    {roles.map((r) => {
                                        const canAssign = assignableRoles.includes(r.key) || form.role_key === r.key;
                                        return (
                                            <option key={r.key} value={r.key} disabled={!canAssign}>
                                                {r.title}{!canAssign ? ' (Restricted)' : ''}
                                            </option>
                                        );
                                    })}
                                </select>
                            </Box>

                            <Box>
                                <Text fontSize="xs" fontWeight="800" color="#344054" mb={1.5}>Staff ID</Text>
                                <Flex
                                    align="center"
                                    justify="space-between"
                                    h="40px"
                                    px={3}
                                    bg="#F2F4F7"
                                    borderRadius="xl"
                                    borderWidth="1px"
                                    borderColor="#E4E7EC"
                                >
                                    <Text fontSize="xs" fontWeight="800" color="#475467" fontFamily="mono">
                                        {form.staff_code}
                                    </Text>
                                    {isEdit && (
                                        <Button type="button" size="xs" variant="ghost" onClick={handleCopyCode} aria-label="Copy Staff ID">
                                            <CopyIcon size={13} color="#667085" />
                                        </Button>
                                    )}
                                </Flex>
                            </Box>

                            <Box>
                                <Text fontSize="xs" fontWeight="800" color="#344054" mb={1.5}>Account Status</Text>
                                <Flex align="center" h="40px" gap={3}>
                                    <Box
                                        as="button"
                                        type="button"
                                        disabled={isProtectedMaster}
                                        onClick={() => !isProtectedMaster && setForm((p) => ({ ...p, status: p.status === 'Active' ? 'Suspended' : 'Active' }))}
                                        w="46px"
                                        h="26px"
                                        borderRadius="full"
                                        bg={form.status === 'Active' ? '#12B76A' : '#CBD5E1'}
                                        position="relative"
                                        transition="all 0.2s ease"
                                        cursor={isProtectedMaster ? 'not-allowed' : 'pointer'}
                                    >
                                        <Box
                                            w="20px"
                                            h="20px"
                                            borderRadius="full"
                                            bg="white"
                                            position="absolute"
                                            top="3px"
                                            left={form.status === 'Active' ? '23px' : '3px'}
                                            transition="all 0.2s ease"
                                            boxShadow="sm"
                                        />
                                    </Box>
                                    <Text fontSize="xs" fontWeight="800" color={form.status === 'Active' ? '#027A48' : '#B42318'}>
                                        {form.status}
                                    </Text>
                                </Flex>
                            </Box>
                        </Grid>
                    </Box>

                    {/* Right Card: Assign Responsibilities + Granular Permissions */}
                    <Box
                        bg="white"
                        borderRadius="2xl"
                        borderWidth="1px"
                        borderColor="#E5EAF2"
                        p={{ base: 5, md: 6 }}
                        boxShadow="0 2px 10px rgba(15, 23, 42, 0.04)"
                    >
                        <Flex justify="space-between" align="flex-start" mb={4} flexWrap="wrap" gap={2}>
                            <HStack gap={2.5}>
                                <Flex w="34px" h="34px" borderRadius="xl" bg="#EFF6FF" color="#155EEF" align="center" justify="center">
                                    <SettingsIcon size={18} />
                                </Flex>
                                <Box>
                                    <Text fontSize="md" fontWeight="900" color="#101828">Assign Responsibilities</Text>
                                    <Text fontSize="xs" color="#667085">Select the sections this staff member will manage.</Text>
                                </Box>
                            </HStack>
                            <Button
                                type="button"
                                size="xs"
                                variant="outline"
                                borderColor="#D0D5DD"
                                borderRadius="lg"
                                onClick={() => setShowGranular((v) => !v)}
                            >
                                {showGranular ? 'Hide Action Matrix' : 'Configure Actions'}
                            </Button>
                        </Flex>

                        {/* 3x2 Exact Six Responsibility Cards */}
                        <Grid templateColumns={{ base: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)' }} gap={3}>
                            {responsibilityGroups.map((grp) => {
                                const visual = AREA_VISUALS[grp.key] || { icon: ShieldIcon, color: '#155EEF' };
                                const AreaIcon = visual.icon;
                                const roleOk = isAreaPermittedForRole(grp.key, form.role_key);
                                const actorOk = isAreaPermittedByActor(grp.key);
                                const disabled = !roleOk || !actorOk || isProtectedMaster;
                                const checked = form.responsibilities.includes(grp.key);

                                return (
                                    <Box
                                        key={grp.key}
                                        p={3.5}
                                        borderRadius="xl"
                                        borderWidth="1px"
                                        borderColor={checked ? '#93C5FD' : '#E5EAF2'}
                                        bg={disabled ? '#F8FAFC' : checked ? '#F5F9FF' : '#FFFFFF'}
                                        opacity={disabled && !isProtectedMaster ? 0.55 : 1}
                                        cursor={disabled ? 'not-allowed' : 'pointer'}
                                        onClick={() => !disabled && toggleArea(grp.key)}
                                        transition="all 0.15s ease"
                                    >
                                        <Flex justify="space-between" align="flex-start" mb={2}>
                                            <Flex w="32px" h="32px" borderRadius="lg" bg="#EFF6FF" align="center" justify="center">
                                                <AreaIcon size={17} color={visual.color} />
                                            </Flex>
                                            <Flex
                                                w="18px"
                                                h="18px"
                                                borderRadius="md"
                                                bg={checked ? '#155EEF' : 'white'}
                                                borderWidth="1.5px"
                                                borderColor={checked ? '#155EEF' : '#CBD5E1'}
                                                align="center"
                                                justify="center"
                                            >
                                                {checked ? <CheckIcon size={11} color="white" /> : (!roleOk || !actorOk) ? <LockIcon size={10} color="#94A3B8" /> : null}
                                            </Flex>
                                        </Flex>
                                        <Text fontSize="xs" fontWeight="900" color={checked ? '#155EEF' : '#101828'} mb={0.5}>
                                            {grp.label}
                                        </Text>
                                        <Text fontSize="11px" color="#667085" lineHeight="1.35">
                                            {grp.description}
                                        </Text>
                                    </Box>
                                );
                            })}
                        </Grid>

                        {/* Selection Info Banner */}
                        <Flex
                            mt={4}
                            px={3.5}
                            py={2.5}
                            borderRadius="xl"
                            bg="#EFF6FF"
                            borderWidth="1px"
                            borderColor="#DBEAFE"
                            align="center"
                            justify="space-between"
                            gap={2}
                            flexWrap="wrap"
                        >
                            <HStack gap={2}>
                                <Flex w="18px" h="18px" borderRadius="full" bg="#155EEF" color="white" fontSize="10px" fontWeight="900" align="center" justify="center">
                                    i
                                </Flex>
                                <Text fontSize="xs" fontWeight="700" color="#1E40AF">
                                    Selected: {selectedCount} of {responsibilityGroups.length || 6} responsibility areas
                                </Text>
                            </HStack>
                            {form.role_key === 'support_agent' && (
                                <Text fontSize="11px" fontWeight="700" color="#027A48">
                                    Support Agent guard: Financial Control, Settings &amp; Delete actions are locked off.
                                </Text>
                            )}
                        </Flex>

                        {/* Granular Action Matrix for Selected Areas */}
                        {showGranular && form.responsibilities.length > 0 && (
                            <Box mt={4} pt={4} borderTopWidth="1px" borderColor="#F1F5F9">
                                <Text fontSize="xs" fontWeight="900" color="#101828" mb={2.5}>
                                    Granular Module Action Permissions
                                </Text>
                                <VStack align="stretch" gap={2.5}>
                                    {form.responsibilities.map((areaKey) => {
                                        const grp = responsibilityGroups.find((g) => g.key === areaKey);
                                        if (!grp) return null;
                                        const selectedActs = form.permissions[areaKey] || ['view'];
                                        return (
                                            <Box key={areaKey} p={3} borderRadius="xl" borderWidth="1px" borderColor="#E5EAF2" bg="#F8FAFC">
                                                <Text fontSize="xs" fontWeight="800" color="#101828" mb={2}>{grp.label}</Text>
                                                <Flex gap={2} flexWrap="wrap">
                                                    {(grp.actions || []).map((act) => {
                                                        const permitted = isActionPermitted(areaKey, act, form.role_key);
                                                        const active = selectedActs.includes(act);
                                                        return (
                                                            <Button
                                                                key={act}
                                                                type="button"
                                                                size="xs"
                                                                h="26px"
                                                                px={2.5}
                                                                borderRadius="lg"
                                                                isDisabled={!permitted || isProtectedMaster}
                                                                bg={active ? (act === 'delete' ? '#FEF3F2' : '#EFF6FF') : 'white'}
                                                                color={active ? (act === 'delete' ? '#B42318' : '#155EEF') : '#667085'}
                                                                borderWidth="1px"
                                                                borderColor={active ? (act === 'delete' ? '#FECDCA' : '#93C5FD') : '#D0D5DD'}
                                                                fontWeight="700"
                                                                leftIcon={!permitted ? <LockIcon size={10} /> : active ? <CheckIcon size={10} /> : undefined}
                                                                onClick={() => toggleAction(areaKey, act)}
                                                            >
                                                                {ACTION_LABELS[act] || act}
                                                            </Button>
                                                        );
                                                    })}
                                                </Flex>
                                            </Box>
                                        );
                                    })}
                                </VStack>
                            </Box>
                        )}
                    </Box>
                </Grid>

                {/* Bottom Action Footer */}
                <Flex justify="flex-end" gap={3} pt={2}>
                    <Button
                        type="button"
                        size="md"
                        variant="outline"
                        borderColor="#D0D5DD"
                        bg="white"
                        borderRadius="xl"
                        px={6}
                        fontWeight="700"
                        fontSize="xs"
                        onClick={onBack}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        size="md"
                        bg="#155EEF"
                        color="white"
                        borderRadius="xl"
                        px={6}
                        fontWeight="800"
                        fontSize="xs"
                        _hover={{ bg: '#1D4ED8' }}
                        isLoading={saving}
                    >
                        {isEdit ? 'Save Staff Changes' : 'Create Staff Member'}
                    </Button>
                </Flex>
            </VStack>
        </form>
    );
};
