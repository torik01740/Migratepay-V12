import React, { useState, useEffect, useCallback } from 'react';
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
import { MigratePayDateRangePicker } from '../../../components/common/MigratePayCalendar';
import {
    AdminKpiCard,
    StatusPill,
    UserAvatarBadge,
    formatDateTime,
    formatRelativeTime,
} from '../../../components/admin/AdminUiPrimitives';
import {
    UsersIcon,
    PlusIcon,
    CheckCircleIcon,
    PauseIcon,
    ShieldIcon,
    ActivityIcon,
    SearchIcon,
    RefreshIcon,
    MoreVerticalIcon,
    BriefcaseIcon,
    SupportIcon,
    LockIcon,
    CloseIcon,
    LogoutIcon,
    EditIcon,
    EyeIcon,
} from '../../../components/common/Icons';
import { StaffEditorPage } from './StaffEditorPage';

const ROLE_STYLES = {
    master_controller: { bg: '#FFFAEB', color: '#B54708', borderColor: '#FEDF89', Icon: ShieldIcon },
    admin: { bg: '#EFF6FF', color: '#155EEF', borderColor: '#B2DDFF', Icon: ShieldIcon },
    manager: { bg: '#F5F3FF', color: '#6D28D9', borderColor: '#DDD6FE', Icon: BriefcaseIcon },
    support_agent: { bg: '#ECFDF3', color: '#027A48', borderColor: '#ABEFC6', Icon: SupportIcon },
};

const RolePill = ({ roleKey, title }) => {
    const st = ROLE_STYLES[roleKey] || ROLE_STYLES.admin;
    const RIcon = st.Icon;
    return (
        <Badge
            display="inline-flex"
            alignItems="center"
            gap={1.5}
            bg={st.bg}
            color={st.color}
            borderWidth="1px"
            borderColor={st.borderColor}
            borderRadius="full"
            px={2.5}
            py={1}
            fontSize="11px"
            fontWeight="800"
            textTransform="none"
            whiteSpace="nowrap"
        >
            <RIcon size={12} color={st.color} />
            {title}
        </Badge>
    );
};

export const UserSettingsModule = () => {
    const [activeView, setActiveView] = useState('directory'); // directory | audit | editor
    const [editorStaffId, setEditorStaffId] = useState(null);

    // Directory state
    const [summary, setSummary] = useState({
        total_staff: 0,
        active_staff: 0,
        inactive_staff: 0,
        roles_defined: 4,
        active_sessions: 0,
    });
    const [staff, setStaff] = useState([]);
    const [meta, setMeta] = useState({ roles: [], assignable_roles: [], responsibility_groups: [], actor_access: {} });
    const [pagination, setPagination] = useState({ total: 0, per_page: 10, current_page: 1, last_page: 1 });
    const [loading, setLoading] = useState(true);

    // Filters
    const [search, setSearch] = useState('');
    const [roleFilter, setRoleFilter] = useState('all');
    const [statusFilter, setStatusFilter] = useState('all');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [datePreset, setDatePreset] = useState('custom');
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(10);

    // Row actions menu & Modals
    const [openMenuId, setOpenMenuId] = useState(null);
    const [profileModalStaff, setProfileModalStaff] = useState(null);
    const [sessionsModalStaff, setSessionsModalStaff] = useState(null);
    const [sessionsList, setSessionsList] = useState([]);
    const [loadingSessions, setLoadingSessions] = useState(false);
    const [confirmLogoutAllStaff, setConfirmLogoutAllStaff] = useState(null);

    // Audit Logs view state
    const [auditLogs, setAuditLogs] = useState([]);
    const [auditPagination, setAuditPagination] = useState({ total: 0, per_page: 15, current_page: 1, last_page: 1 });
    const [auditLoading, setAuditLoading] = useState(false);
    const [auditStaffId, setAuditStaffId] = useState('all');
    const [auditModule, setAuditModule] = useState('all');
    const [auditStatus, setAuditStatus] = useState('all');
    const [auditActionSearch, setAuditActionSearch] = useState('');
    const [auditDateFrom, setAuditDateFrom] = useState('');
    const [auditDateTo, setAuditDateTo] = useState('');
    const [auditPage, setAuditPage] = useState(1);

    const fetchDirectory = useCallback(async (customPage = page) => {
        setLoading(true);
        try {
            const res = await adminApi.getStaffDirectory({
                search: search.trim() || undefined,
                role_key: roleFilter,
                status: statusFilter,
                date_from: dateFrom || undefined,
                date_to: dateTo || undefined,
                page: customPage,
                per_page: perPage,
            });
            if (res?.success) {
                setSummary(res.summary || {});
                setStaff(Array.isArray(res.staff) ? res.staff : []);
                setMeta(res.meta || {});
                setPagination(res.pagination || { total: 0, per_page: perPage, current_page: customPage, last_page: 1 });
            }
        } catch (err) {
            toaster.create({
                title: 'Failed to Load Staff Privileges',
                description: err?.response?.data?.message || 'Unable to query staff directory.',
                type: 'error',
            });
        } finally {
            setLoading(false);
        }
    }, [search, roleFilter, statusFilter, dateFrom, dateTo, page, perPage]);

    useEffect(() => {
        if (activeView === 'directory') {
            const t = setTimeout(() => fetchDirectory(page), 120);
            return () => clearTimeout(t);
        }
        return undefined;
    }, [activeView, page, perPage, search, roleFilter, statusFilter, dateFrom, dateTo]);

    const fetchAuditLogs = useCallback(async (customPage = auditPage) => {
        setAuditLoading(true);
        try {
            const res = await adminApi.getStaffActivityLogs({
                staff_id: auditStaffId,
                module: auditModule,
                status: auditStatus,
                action: auditActionSearch.trim() || undefined,
                date_from: auditDateFrom || undefined,
                date_to: auditDateTo || undefined,
                page: customPage,
                per_page: 15,
            });
            if (res?.success) {
                setAuditLogs(Array.isArray(res.logs) ? res.logs : []);
                setAuditPagination(res.pagination || { total: 0, per_page: 15, current_page: customPage, last_page: 1 });
            }
        } catch (err) {
            toaster.create({ title: 'Failed to Load Activity Logs', type: 'error' });
        } finally {
            setAuditLoading(false);
        }
    }, [auditStaffId, auditModule, auditStatus, auditActionSearch, auditDateFrom, auditDateTo, auditPage]);

    useEffect(() => {
        if (activeView === 'audit') {
            fetchAuditLogs(auditPage);
        }
    }, [activeView, auditPage, auditStaffId, auditModule, auditStatus, auditDateFrom, auditDateTo]);

    const canCreateStaff = Array.isArray(meta.assignable_roles) && meta.assignable_roles.length > 0;

    const canEditTarget = (member) => {
        const actorRole = meta.actor_access?.role_key;
        if (!actorRole || !canCreateStaff) return false;
        if (actorRole === 'master_controller') return true;
        if (member.is_protected_master || member.role_key === 'master_controller') return false;
        if (actorRole === 'admin') return ['admin', 'manager', 'support_agent'].includes(member.role_key);
        if (actorRole === 'manager') return member.role_key === 'support_agent';
        return false;
    };

    const handleOpenProfile = async (member) => {
        setOpenMenuId(null);
        setProfileModalStaff(member);
        try {
            const res = await adminApi.getStaffMember(member.id);
            if (res?.success && res.staff) setProfileModalStaff(res.staff);
        } catch (_) {}
    };

    const handleOpenSessions = async (member) => {
        setOpenMenuId(null);
        setSessionsModalStaff(member);
        setLoadingSessions(true);
        try {
            const res = await adminApi.getStaffSessions(member.id);
            setSessionsList(Array.isArray(res?.sessions) ? res.sessions : []);
        } catch (err) {
            setSessionsList([]);
        } finally {
            setLoadingSessions(false);
        }
    };

    const handleRevokeSession = async (staffId, sessionId) => {
        try {
            const res = await adminApi.revokeStaffSession(staffId, sessionId);
            if (res?.success) {
                toaster.create({ title: 'Session Terminated', type: 'success' });
                const refreshed = await adminApi.getStaffSessions(staffId);
                setSessionsList(Array.isArray(refreshed?.sessions) ? refreshed.sessions : []);
                fetchDirectory(page);
            }
        } catch (err) {
            toaster.create({ title: 'Action Denied', description: err?.response?.data?.message || 'Unable to revoke session.', type: 'error' });
        }
    };

    const handleLogoutAllDevices = async () => {
        if (!confirmLogoutAllStaff) return;
        const target = confirmLogoutAllStaff;
        setConfirmLogoutAllStaff(null);
        try {
            const res = await adminApi.logoutAllStaffDevices(target.id);
            if (res?.success) {
                toaster.create({ title: 'All Devices Logged Out', description: res.message, type: 'success' });
                if (sessionsModalStaff?.id === target.id) {
                    const refreshed = await adminApi.getStaffSessions(target.id);
                    setSessionsList(Array.isArray(refreshed?.sessions) ? refreshed.sessions : []);
                }
                fetchDirectory(page);
            }
        } catch (err) {
            toaster.create({ title: 'Logout All Denied', description: err?.response?.data?.message || 'Insufficient authority.', type: 'error' });
        }
    };

    const handleToggleStatus = async (member) => {
        setOpenMenuId(null);
        const nextStatus = member.status === 'Active' ? 'Suspended' : 'Active';
        if (nextStatus === 'Suspended' && !window.confirm(`Suspend ${member.name}? This will terminate all active sessions.`)) {
            return;
        }
        try {
            const res = await adminApi.toggleStaffStatus(member.id, nextStatus);
            if (res?.success) {
                toaster.create({ title: res.message, type: 'success' });
                fetchDirectory(page);
            }
        } catch (err) {
            toaster.create({ title: 'Update Blocked', description: err?.response?.data?.message || 'Unable to change status.', type: 'error' });
        }
    };

    if (activeView === 'editor') {
        return (
            <StaffEditorPage
                staffId={editorStaffId}
                meta={meta}
                onBack={() => {
                    setActiveView('directory');
                    setEditorStaffId(null);
                }}
                onSaved={() => {
                    setActiveView('directory');
                    setEditorStaffId(null);
                    fetchDirectory(page);
                }}
            />
        );
    }

    const total = Number(pagination.total || 0);
    const startItem = total === 0 ? 0 : (pagination.current_page - 1) * pagination.per_page + 1;
    const endItem = Math.min(total, pagination.current_page * pagination.per_page);

    return (
        <VStack align="stretch" gap={5}>
            {/* Approved Diagonal-Facet Blue Hero Banner */}
            <Box
                position="relative"
                overflow="hidden"
                borderRadius="2xl"
                bg="linear-gradient(125deg, #1E40AF 0%, #2563EB 54%, #38BDF8 100%)"
                px={{ base: 5, md: 7 }}
                py={{ base: 5, md: 6 }}
                color="white"
                boxShadow="0 10px 28px rgba(21, 94, 239, 0.22)"
            >
                <svg
                    viewBox="0 0 900 180"
                    preserveAspectRatio="none"
                    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', opacity: 0.22 }}
                >
                    <polygon points="520,0 760,0 640,180 420,180" fill="#FFFFFF" opacity="0.24" />
                    <polygon points="700,0 900,0 900,140 610,180" fill="#FFFFFF" opacity="0.16" />
                    <polygon points="360,0 530,0 410,180 280,180" fill="#93C5FD" opacity="0.2" />
                </svg>

                <Flex
                    direction={{ base: 'column', sm: 'row' }}
                    justify="space-between"
                    align={{ base: 'flex-start', sm: 'center' }}
                    gap={4}
                    position="relative"
                    zIndex={1}
                >
                    <HStack gap={4}>
                        <Flex
                            w="54px"
                            h="54px"
                            borderRadius="2xl"
                            bg="rgba(255,255,255,0.18)"
                            borderWidth="1px"
                            borderColor="rgba(255,255,255,0.32)"
                            align="center"
                            justify="center"
                            flexShrink={0}
                            boxShadow="0 6px 16px rgba(15, 23, 42, 0.14)"
                        >
                            <UsersIcon size={26} color="#FFFFFF" />
                        </Flex>
                        <Box>
                            <Text fontSize={{ base: 'xl', md: '2xl' }} fontWeight="900" letterSpacing="-0.02em">
                                Staff Privileges
                            </Text>
                            <Text fontSize={{ base: 'xs', md: 'sm' }} color="whiteAlpha.900" fontWeight="500" mt={0.5}>
                                Manage staff accounts, roles and responsibilities with granular permissions.
                            </Text>
                        </Box>
                    </HStack>

                    <HStack gap={2.5} flexWrap="wrap">
                        <Button
                            size="sm"
                            h="40px"
                            px={4}
                            bg="rgba(255,255,255,0.16)"
                            color="white"
                            borderWidth="1px"
                            borderColor="rgba(255,255,255,0.32)"
                            borderRadius="xl"
                            fontWeight="700"
                            fontSize="xs"
                            _hover={{ bg: 'rgba(255,255,255,0.26)' }}
                            leftIcon={<ActivityIcon size={14} />}
                            onClick={() => setActiveView((v) => (v === 'audit' ? 'directory' : 'audit'))}
                        >
                            {activeView === 'audit' ? 'Staff Directory' : 'Activity Audit Trail'}
                        </Button>
                        {canCreateStaff && (
                            <Button
                                size="sm"
                                h="40px"
                                px={5}
                                bg="white"
                                color="#101828"
                                borderRadius="xl"
                                fontWeight="800"
                                fontSize="xs"
                                boxShadow="0 4px 12px rgba(15, 23, 42, 0.15)"
                                _hover={{ bg: '#F8FAFC' }}
                                leftIcon={<PlusIcon size={15} color="#155EEF" />}
                                onClick={() => {
                                    setEditorStaffId(null);
                                    setActiveView('editor');
                                }}
                            >
                                Add Staff Member
                            </Button>
                        )}
                    </HStack>
                </Flex>
            </Box>

            {/* 5 Differentiated KPI Cards */}
            <Grid templateColumns={{ base: 'repeat(1, 1fr)', sm: 'repeat(2, 1fr)', lg: 'repeat(5, 1fr)' }} gap={4}>
                <AdminKpiCard
                    label="Total Staff"
                    value={Number(summary.total_staff || 0).toLocaleString()}
                    icon={<UsersIcon size={19} />}
                    iconBg="#155EEF"
                    gradient="linear-gradient(145deg, #EFF6FF 0%, #FFFFFF 82%)"
                    borderColor="#DBEAFE"
                    waveColor="#3B82F6"
                    onClick={() => { setStatusFilter('all'); setRoleFilter('all'); setActiveView('directory'); }}
                />
                <AdminKpiCard
                    label="Active Staff"
                    value={Number(summary.active_staff || 0).toLocaleString()}
                    icon={<CheckCircleIcon size={19} />}
                    iconBg="#12B76A"
                    gradient="linear-gradient(145deg, #ECFDF3 0%, #FFFFFF 82%)"
                    borderColor="#ABEFC6"
                    waveColor="#12B76A"
                    onClick={() => { setStatusFilter('Active'); setActiveView('directory'); }}
                />
                <AdminKpiCard
                    label="Inactive Staff"
                    value={Number(summary.inactive_staff || 0).toLocaleString()}
                    icon={<PauseIcon size={18} />}
                    iconBg="#F79009"
                    gradient="linear-gradient(145deg, #FFFAEB 0%, #FFFFFF 82%)"
                    borderColor="#FEDF89"
                    waveColor="#F79009"
                    onClick={() => { setStatusFilter('Suspended'); setActiveView('directory'); }}
                />
                <AdminKpiCard
                    label="Roles Defined"
                    value={Number(summary.roles_defined || 4).toLocaleString()}
                    icon={<ShieldIcon size={19} />}
                    iconBg="#7C3AED"
                    gradient="linear-gradient(145deg, #F5F3FF 0%, #FFFFFF 82%)"
                    borderColor="#DDD6FE"
                    waveColor="#7C3AED"
                />
                <AdminKpiCard
                    label="Active Sessions"
                    value={Number(summary.active_sessions || 0).toLocaleString()}
                    icon={<ActivityIcon size={19} />}
                    iconBg="#0EA5E9"
                    gradient="linear-gradient(145deg, #F0F9FF 0%, #FFFFFF 82%)"
                    borderColor="#BAE6FD"
                    waveColor="#0EA5E9"
                />
            </Grid>

            {/* VIEW 1: STAFF DIRECTORY */}
            {activeView === 'directory' && (
                <>
                    {/* Filter Strip */}
                    <Box
                        bg="white"
                        borderRadius="2xl"
                        borderWidth="1px"
                        borderColor="#E5EAF2"
                        p={3.5}
                        boxShadow="0 2px 8px rgba(15, 23, 42, 0.03)"
                    >
                        <Flex gap={3} flexWrap="wrap" align="center">
                            <Flex align="center" borderWidth="1px" borderColor="#D0D5DD" borderRadius="xl" px={3} h="38px" flex="1 1 240px" minW="210px">
                                <SearchIcon size={14} color="#667085" />
                                <Input
                                    border="none"
                                    _focus={{ boxShadow: 'none' }}
                                    fontSize="xs"
                                    placeholder="Search staff by name, username or email..."
                                    value={search}
                                    onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                                />
                            </Flex>

                            <select
                                value={roleFilter}
                                onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }}
                                style={{ height: '38px', borderRadius: '12px', border: '1px solid #D0D5DD', padding: '0 12px', fontSize: '12px', fontWeight: 700, background: 'white' }}
                            >
                                <option value="all">All Roles</option>
                                {(meta.roles || []).map((r) => (
                                    <option key={r.key} value={r.key}>{r.title}</option>
                                ))}
                            </select>

                            <select
                                value={statusFilter}
                                onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
                                style={{ height: '38px', borderRadius: '12px', border: '1px solid #D0D5DD', padding: '0 12px', fontSize: '12px', fontWeight: 700, background: 'white' }}
                            >
                                <option value="all">All Status</option>
                                <option value="Active">Active</option>
                                <option value="Suspended">Suspended</option>
                                <option value="Inactive">Inactive</option>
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
                                minW="190px"
                                placeholder="Select Date Range"
                            />

                            <Button
                                size="sm"
                                h="38px"
                                variant="outline"
                                borderColor="#D0D5DD"
                                borderRadius="xl"
                                fontSize="xs"
                                fontWeight="700"
                                leftIcon={<RefreshIcon size={13} />}
                                onClick={() => {
                                    setSearch('');
                                    setRoleFilter('all');
                                    setStatusFilter('all');
                                    setDateFrom('');
                                    setDateTo('');
                                    setDatePreset('custom');
                                    setPage(1);
                                    fetchDirectory(1);
                                }}
                            >
                                Refresh
                            </Button>
                        </Flex>
                    </Box>

                    {/* Staff Directory Table */}
                    <Box
                        bg="white"
                        borderRadius="2xl"
                        borderWidth="1px"
                        borderColor="#E5EAF2"
                        boxShadow="0 2px 10px rgba(15, 23, 42, 0.04)"
                        overflow="visible"
                    >
                        {loading ? (
                            <Flex justify="center" align="center" py={16} gap={3}>
                                <Spinner color="#155EEF" />
                                <Text fontSize="sm" color="#667085" fontWeight="600">Loading staff privileges directory...</Text>
                            </Flex>
                        ) : staff.length === 0 ? (
                            <Flex direction="column" align="center" py={14} textAlign="center" gap={2}>
                                <UsersIcon size={28} color="#98A2B3" />
                                <Text fontSize="sm" fontWeight="800" color="#101828">No matching staff members found</Text>
                                <Button size="xs" variant="outline" onClick={() => { setSearch(''); setRoleFilter('all'); setStatusFilter('all'); }}>
                                    Reset Filters
                                </Button>
                            </Flex>
                        ) : (
                            <Box overflowX="auto">
                                <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '820px' }}>
                                    <thead>
                                        <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E5EAF2' }}>
                                            {['#', 'Staff Member', 'Username', 'Role', 'Responsibilities', 'Status', 'Last Login', 'Actions'].map((h) => (
                                                <th
                                                    key={h}
                                                    style={{
                                                        padding: '12px 12px',
                                                        textAlign: h === 'Actions' ? 'center' : 'left',
                                                        fontSize: '12px',
                                                        fontWeight: 800,
                                                        color: '#344054',
                                                        whiteSpace: 'nowrap',
                                                    }}
                                                >
                                                    {h}
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {staff.map((m, idx) => {
                                            const rowNo = (pagination.current_page - 1) * pagination.per_page + idx + 1;
                                            const editable = canEditTarget(m);
                                            return (
                                                <tr
                                                    key={m.id}
                                                    style={{ borderBottom: '1px solid #F1F5F9' }}
                                                    onMouseEnter={(e) => { e.currentTarget.style.background = '#F8FAFC'; }}
                                                    onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                                                >
                                                    <td style={{ padding: '12px 12px', fontWeight: 700, fontSize: '12px', color: '#475467' }}>
                                                        {rowNo}
                                                    </td>
                                                    <td style={{ padding: '12px 12px', maxWidth: '280px' }}>
                                                        <HStack gap={2.5}>
                                                            <UserAvatarBadge name={m.name} photo={m.avatar} size="34px" />
                                                            <Box minW={0}>
                                                                <HStack gap={1.5}>
                                                                    <Text fontSize="xs" fontWeight="900" color="#101828" noOfLines={1}>{m.name}</Text>
                                                                    {m.is_protected_master && <LockIcon size={11} color="#B54708" />}
                                                                </HStack>
                                                                <Text fontSize="11px" color="#667085" noOfLines={1} title={`${m.email} • ${m.staff_code}`}>
                                                                    {m.email} • {m.staff_code}
                                                                </Text>
                                                            </Box>
                                                        </HStack>
                                                    </td>
                                                    <td style={{ padding: '12px 12px', maxWidth: '170px' }}>
                                                        <Badge bg="#F2F4F7" color="#344054" borderRadius="md" px={2} py={0.5} fontSize="11px" fontWeight="700" textTransform="none" maxW="155px" overflow="hidden" textOverflow="ellipsis" whiteSpace="nowrap" display="inline-block">
                                                            {m.username || 'staff'}
                                                        </Badge>
                                                    </td>
                                                    <td style={{ padding: '12px 12px', whiteSpace: 'nowrap' }}>
                                                        <RolePill roleKey={m.role_key} title={m.role_title} />
                                                    </td>
                                                    <td style={{ padding: '12px 12px', whiteSpace: 'nowrap' }}>
                                                        <Button
                                                            size="xs"
                                                            variant="ghost"
                                                            color="#155EEF"
                                                            fontWeight="800"
                                                            onClick={() => handleOpenProfile(m)}
                                                        >
                                                            {m.areas_count || 0} {Number(m.areas_count) === 1 ? 'Area' : 'Areas'}
                                                        </Button>
                                                    </td>
                                                    <td style={{ padding: '12px 12px', whiteSpace: 'nowrap' }}>
                                                        <StatusPill status={m.status} label={m.status} />
                                                    </td>
                                                    <td style={{ padding: '12px 12px', whiteSpace: 'nowrap' }}>
                                                        <Text fontSize="xs" fontWeight="600" color="#475467">
                                                            {m.last_login_at ? formatRelativeTime(m.last_login_at) : 'Never logged in'}
                                                        </Text>
                                                    </td>
                                                    <td style={{ padding: '12px 12px', position: 'relative', whiteSpace: 'nowrap', textAlign: 'center' }}>
                                                        <Button
                                                            size="xs"
                                                            variant="outline"
                                                            borderColor="#D0D5DD"
                                                            h="30px"
                                                            w="30px"
                                                            p={0}
                                                            borderRadius="lg"
                                                            onClick={() => setOpenMenuId((cur) => (cur === m.id ? null : m.id))}
                                                            aria-label={`Actions for ${m.name}`}
                                                        >
                                                            <MoreVerticalIcon size={14} />
                                                        </Button>

                                                        {openMenuId === m.id && (
                                                            <Box
                                                                position="absolute"
                                                                right={4}
                                                                top="46px"
                                                                w="215px"
                                                                bg="white"
                                                                borderWidth="1px"
                                                                borderColor="#E2E8F0"
                                                                borderRadius="xl"
                                                                boxShadow="xl"
                                                                zIndex={40}
                                                                py={1.5}
                                                            >
                                                                {[
                                                                    { label: 'View Profile', action: () => handleOpenProfile(m), show: true },
                                                                    {
                                                                        label: 'Edit Staff',
                                                                        action: () => {
                                                                            setOpenMenuId(null);
                                                                            setEditorStaffId(m.id);
                                                                            setActiveView('editor');
                                                                        },
                                                                        show: editable,
                                                                    },
                                                                    {
                                                                        label: 'Manage Responsibilities',
                                                                        action: () => {
                                                                            setOpenMenuId(null);
                                                                            setEditorStaffId(m.id);
                                                                            setActiveView('editor');
                                                                        },
                                                                        show: editable,
                                                                    },
                                                                    {
                                                                        label: 'View Activity Logs',
                                                                        action: () => {
                                                                            setOpenMenuId(null);
                                                                            setAuditStaffId(String(m.id));
                                                                            setAuditPage(1);
                                                                            setActiveView('audit');
                                                                        },
                                                                        show: true,
                                                                    },
                                                                    { label: 'View Active Sessions', action: () => handleOpenSessions(m), show: true },
                                                                    {
                                                                        label: 'Log Out All Devices',
                                                                        action: () => {
                                                                            setOpenMenuId(null);
                                                                            setConfirmLogoutAllStaff(m);
                                                                        },
                                                                        show: editable,
                                                                        danger: true,
                                                                    },
                                                                    {
                                                                        label: m.status === 'Active' ? 'Suspend Account' : 'Reactivate Account',
                                                                        action: () => handleToggleStatus(m),
                                                                        show: editable && !m.is_protected_master,
                                                                        danger: m.status === 'Active',
                                                                    },
                                                                ]
                                                                    .filter((x) => x.show)
                                                                    .map((item) => (
                                                                        <Box
                                                                            key={item.label}
                                                                            as="button"
                                                                            type="button"
                                                                            w="100%"
                                                                            textAlign="left"
                                                                            px={3.5}
                                                                            py={2}
                                                                            fontSize="xs"
                                                                            fontWeight="700"
                                                                            color={item.danger ? '#B42318' : '#344054'}
                                                                            _hover={{ bg: item.danger ? '#FEF3F2' : '#F8FAFC' }}
                                                                            onClick={item.action}
                                                                        >
                                                                            {item.label}
                                                                        </Box>
                                                                    ))}
                                                            </Box>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </Box>
                        )}

                        {/* Pagination Footer */}
                        <Flex px={5} py={3.5} borderTopWidth="1px" borderColor="#F1F5F9" justify="space-between" align="center" flexWrap="wrap" gap={3} bg="#FCFCFD">
                            <Text fontSize="xs" color="#475467" fontWeight="600">
                                Showing {startItem} to {endItem} of {total} staff members
                            </Text>
                            <HStack gap={2}>
                                <Button size="xs" variant="outline" isDisabled={pagination.current_page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>&lt;</Button>
                                <Button size="xs" bg="#155EEF" color="white">{pagination.current_page}</Button>
                                <Text fontSize="xs" color="#667085">/ {pagination.last_page}</Text>
                                <Button size="xs" variant="outline" isDisabled={pagination.current_page >= pagination.last_page} onClick={() => setPage((p) => Math.min(pagination.last_page, p + 1))}>&gt;</Button>
                                <select
                                    value={perPage}
                                    onChange={(e) => { setPerPage(Number(e.target.value)); setPage(1); }}
                                    style={{ height: '28px', borderRadius: '8px', border: '1px solid #D0D5DD', padding: '0 8px', fontSize: '12px', fontWeight: 700 }}
                                >
                                    {[10, 25, 50].map((n) => <option key={n} value={n}>{n} / page</option>)}
                                </select>
                            </HStack>
                        </Flex>
                    </Box>
                </>
            )}

            {/* VIEW 2: IMMUTABLE STAFF ACTIVITY AUDIT TRAIL */}
            {activeView === 'audit' && (
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={5} boxShadow="0 2px 10px rgba(15, 23, 42, 0.04)">
                    <Flex justify="space-between" align="center" mb={4} flexWrap="wrap" gap={3}>
                        <Box>
                            <Text fontSize="md" fontWeight="900" color="#101828">Immutable Staff Activity Audit Trail</Text>
                            <Text fontSize="xs" color="#667085">Tamper-resistant append-only log of staff logins, role changes, menu edits, and security blocks.</Text>
                        </Box>
                        <Flex gap={2} flexWrap="wrap">
                            <Input
                                size="sm"
                                h="34px"
                                w="170px"
                                borderRadius="xl"
                                placeholder="Filter action..."
                                value={auditActionSearch}
                                onChange={(e) => { setAuditActionSearch(e.target.value); setAuditPage(1); }}
                            />
                            <select
                                value={auditStaffId}
                                onChange={(e) => { setAuditStaffId(e.target.value); setAuditPage(1); }}
                                style={{ height: '34px', borderRadius: '10px', border: '1px solid #D0D5DD', padding: '0 8px', fontSize: '12px', fontWeight: 600 }}
                            >
                                <option value="all">All Staff</option>
                                {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                            </select>
                            <select
                                value={auditModule}
                                onChange={(e) => { setAuditModule(e.target.value); setAuditPage(1); }}
                                style={{ height: '34px', borderRadius: '10px', border: '1px solid #D0D5DD', padding: '0 8px', fontSize: '12px', fontWeight: 600 }}
                            >
                                <option value="all">All Modules</option>
                                <option value="Authentication">Authentication</option>
                                <option value="Settings">Settings &amp; Menus</option>
                                <option value="Financial Control">Financial Control</option>
                                <option value="Users & Support">Users &amp; Support</option>
                                <option value="Content Engine">Content Engine</option>
                            </select>
                            <select
                                value={auditStatus}
                                onChange={(e) => { setAuditStatus(e.target.value); setAuditPage(1); }}
                                style={{ height: '34px', borderRadius: '10px', border: '1px solid #D0D5DD', padding: '0 8px', fontSize: '12px', fontWeight: 600 }}
                            >
                                <option value="all">All Statuses</option>
                                <option value="success">Success</option>
                                <option value="blocked">Blocked</option>
                                <option value="failed">Failed</option>
                            </select>
                            <MigratePayDateRangePicker
                                dateFrom={auditDateFrom}
                                dateTo={auditDateTo}
                                onApply={({ dateFrom: f, dateTo: t }) => { setAuditDateFrom(f); setAuditDateTo(t); setAuditPage(1); }}
                                onClear={() => { setAuditDateFrom(''); setAuditDateTo(''); setAuditPage(1); }}
                                size="sm"
                                h="34px"
                                minW="165px"
                                placeholder="Date Range"
                            />
                            <Button size="sm" h="34px" variant="outline" onClick={() => fetchAuditLogs(auditPage)}>
                                <RefreshIcon size={13} />
                            </Button>
                        </Flex>
                    </Flex>

                    {auditLoading ? (
                        <Flex justify="center" py={12}><Spinner color="#155EEF" /></Flex>
                    ) : auditLogs.length === 0 ? (
                        <Text fontSize="sm" color="#667085" textAlign="center" py={10}>No audit log events match the selected filters.</Text>
                    ) : (
                        <Box overflowX="auto">
                            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '820px' }}>
                                <thead>
                                    <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E5EAF2' }}>
                                        {['Timestamp', 'Staff Member', 'Role at Action', 'Action', 'Module', 'IP Address', 'Status'].map((h) => (
                                            <th key={h} style={{ padding: '10px 12px', textAlign: 'left', fontSize: '11px', fontWeight: 800, color: '#475467' }}>{h}</th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {auditLogs.map((l) => (
                                        <tr key={l.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                                            <td style={{ padding: '10px 12px', fontSize: '11.5px', color: '#475467', whiteSpace: 'nowrap' }}>
                                                {formatDateTime(l.created_at)}
                                            </td>
                                            <td style={{ padding: '10px 12px', fontSize: '12px', fontWeight: 800, color: '#101828' }}>
                                                {l.staff_name || 'System'} {l.staff_code ? `(${l.staff_code})` : ''}
                                            </td>
                                            <td style={{ padding: '10px 12px', fontSize: '11.5px', color: '#475467' }}>
                                                {l.role_at_action || '—'}
                                            </td>
                                            <td style={{ padding: '10px 12px', fontSize: '11.5px', fontWeight: 700, color: '#155EEF' }}>
                                                {l.action}
                                            </td>
                                            <td style={{ padding: '10px 12px', fontSize: '11.5px', color: '#344054' }}>
                                                {l.module}
                                            </td>
                                            <td style={{ padding: '10px 12px', fontSize: '11.5px', fontFamily: 'mono', color: '#667085' }}>
                                                {l.ip_address || '—'}
                                            </td>
                                            <td style={{ padding: '10px 12px' }}>
                                                <StatusPill
                                                    status={l.status === 'success' ? 'active' : 'rejected'}
                                                    label={String(l.status || 'success').toUpperCase()}
                                                />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </Box>
                    )}

                    <Flex mt={4} justify="space-between" align="center">
                        <Text fontSize="xs" color="#667085">Total recorded audit events: {auditPagination.total}</Text>
                        <HStack gap={2}>
                            <Button size="xs" variant="outline" isDisabled={auditPagination.current_page <= 1} onClick={() => setAuditPage((p) => Math.max(1, p - 1))}>&lt;</Button>
                            <Button size="xs" bg="#155EEF" color="white">{auditPagination.current_page}</Button>
                            <Button size="xs" variant="outline" isDisabled={auditPagination.current_page >= auditPagination.last_page} onClick={() => setAuditPage((p) => Math.min(auditPagination.last_page, p + 1))}>&gt;</Button>
                        </HStack>
                    </Flex>
                </Box>
            )}

            {/* Modal: View Staff Profile & Permissions */}
            {profileModalStaff && (
                <Box position="fixed" inset={0} bg="rgba(15, 23, 42, 0.55)" backdropFilter="blur(3px)" zIndex={1400} display="flex" alignItems="center" justifyContent="center" p={4}>
                    <Box bg="white" borderRadius="2xl" maxW="560px" w="100%" p={6} boxShadow="2xl">
                        <Flex justify="space-between" align="center" mb={4}>
                            <HStack gap={3}>
                                <UserAvatarBadge name={profileModalStaff.name} photo={profileModalStaff.avatar} size="44px" />
                                <Box>
                                    <Text fontSize="md" fontWeight="900" color="#101828">{profileModalStaff.name}</Text>
                                    <Text fontSize="xs" color="#667085">{profileModalStaff.staff_code} • {profileModalStaff.email}</Text>
                                </Box>
                            </HStack>
                            <Button size="xs" variant="ghost" onClick={() => setProfileModalStaff(null)}><CloseIcon size={15} /></Button>
                        </Flex>

                        <VStack align="stretch" gap={3}>
                            <HStack gap={2}>
                                <RolePill roleKey={profileModalStaff.role_key} title={profileModalStaff.role_title} />
                                <StatusPill status={profileModalStaff.status} label={profileModalStaff.status} />
                            </HStack>
                            <Box p={3.5} borderRadius="xl" bg="#F8FAFC" borderWidth="1px" borderColor="#E5EAF2">
                                <Text fontSize="xs" fontWeight="800" color="#101828" mb={2}>Assigned Responsibility Areas</Text>
                                <Flex gap={1.5} flexWrap="wrap">
                                    {(profileModalStaff.responsibilities || []).map((area) => {
                                        const grp = (meta.responsibility_groups || []).find((g) => g.key === area);
                                        return (
                                            <Badge key={area} bg="#EFF6FF" color="#155EEF" borderRadius="full" px={2.5} py={0.5} fontSize="11px">
                                                {grp?.label || area}
                                            </Badge>
                                        );
                                    })}
                                </Flex>
                            </Box>
                        </VStack>

                        <Flex justify="flex-end" gap={2} mt={5}>
                            {canEditTarget(profileModalStaff) && (
                                <Button
                                    size="sm"
                                    bg="#155EEF"
                                    color="white"
                                    leftIcon={<EditIcon size={13} />}
                                    onClick={() => {
                                        const id = profileModalStaff.id;
                                        setProfileModalStaff(null);
                                        setEditorStaffId(id);
                                        setActiveView('editor');
                                    }}
                                >
                                    Edit Staff Privileges
                                </Button>
                            )}
                            <Button size="sm" variant="outline" onClick={() => setProfileModalStaff(null)}>Close</Button>
                        </Flex>
                    </Box>
                </Box>
            )}

            {/* Modal: Active Sessions & Individual Session Revocation */}
            {sessionsModalStaff && (
                <Box position="fixed" inset={0} bg="rgba(15, 23, 42, 0.55)" backdropFilter="blur(3px)" zIndex={1400} display="flex" alignItems="center" justifyContent="center" p={4}>
                    <Box bg="white" borderRadius="2xl" maxW="640px" w="100%" maxH="86vh" overflowY="auto" p={6} boxShadow="2xl">
                        <Flex justify="space-between" align="center" mb={4}>
                            <Box>
                                <Text fontSize="md" fontWeight="900" color="#101828">Active Device Sessions</Text>
                                <Text fontSize="xs" color="#667085">{sessionsModalStaff.name} ({sessionsModalStaff.staff_code})</Text>
                            </Box>
                            <Button size="xs" variant="ghost" onClick={() => setSessionsModalStaff(null)}><CloseIcon size={15} /></Button>
                        </Flex>

                        {loadingSessions ? (
                            <Flex justify="center" py={10}><Spinner color="#155EEF" /></Flex>
                        ) : sessionsList.length === 0 ? (
                            <Text fontSize="xs" color="#667085" textAlign="center" py={8}>No session records recorded yet.</Text>
                        ) : (
                            <VStack align="stretch" gap={2.5}>
                                {sessionsList.map((s) => (
                                    <Flex key={s.id} p={3.5} borderRadius="xl" borderWidth="1px" borderColor="#E5EAF2" bg={s.is_revoked ? '#F8FAFC' : 'white'} justify="space-between" align="center" gap={3}>
                                        <Box>
                                            <HStack gap={2} mb={0.5}>
                                                <Text fontSize="xs" fontWeight="800" color="#101828">{s.device_label}</Text>
                                                {s.is_current && <Badge bg="#ECFDF3" color="#027A48" fontSize="10px">Current Session</Badge>}
                                                <StatusPill status={s.is_revoked ? 'inactive' : 'active'} label={s.is_revoked ? 'Revoked' : 'Active'} />
                                            </HStack>
                                            <Text fontSize="11px" color="#667085">
                                                IP: {s.ip_address} • Last activity {formatRelativeTime(s.last_activity_at)} • Logged in {formatDateTime(s.login_at)}
                                            </Text>
                                        </Box>
                                        {!s.is_revoked && canEditTarget(sessionsModalStaff) && (
                                            <Button
                                                size="xs"
                                                variant="outline"
                                                borderColor="#FECDCA"
                                                color="#B42318"
                                                onClick={() => handleRevokeSession(sessionsModalStaff.id, s.id)}
                                            >
                                                Revoke
                                            </Button>
                                        )}
                                    </Flex>
                                ))}
                            </VStack>
                        )}

                        <Flex justify="space-between" align="center" mt={5} pt={4} borderTopWidth="1px" borderColor="#F1F5F9">
                            {canEditTarget(sessionsModalStaff) ? (
                                <Button
                                    size="sm"
                                    bg="#F04438"
                                    color="white"
                                    leftIcon={<LogoutIcon size={13} />}
                                    onClick={() => setConfirmLogoutAllStaff(sessionsModalStaff)}
                                >
                                    Log Out All Devices
                                </Button>
                            ) : <Box />}
                            <Button size="sm" variant="outline" onClick={() => setSessionsModalStaff(null)}>Close</Button>
                        </Flex>
                    </Box>
                </Box>
            )}

            {/* Confirmation Dialog: Log Out All Devices */}
            {confirmLogoutAllStaff && (
                <Box position="fixed" inset={0} bg="rgba(15, 23, 42, 0.6)" zIndex={1500} display="flex" alignItems="center" justifyContent="center" p={4}>
                    <Box bg="white" borderRadius="2xl" maxW="460px" w="100%" p={6} boxShadow="2xl">
                        <Text fontSize="md" fontWeight="900" color="#101828" mb={2}>Confirm Log Out All Devices</Text>
                        <Text fontSize="xs" color="#475467" lineHeight="1.6" mb={5}>
                            Are you sure you want to terminate every active server session and remember-me token for <strong>{confirmLogoutAllStaff.name}</strong> ({confirmLogoutAllStaff.staff_code})? They will be required to reauthenticate immediately.
                        </Text>
                        <Flex justify="flex-end" gap={2}>
                            <Button size="sm" variant="outline" onClick={() => setConfirmLogoutAllStaff(null)}>Cancel</Button>
                            <Button size="sm" bg="#F04438" color="white" onClick={handleLogoutAllDevices}>
                                Confirm Termination
                            </Button>
                        </Flex>
                    </Box>
                </Box>
            )}
        </VStack>
    );
};
