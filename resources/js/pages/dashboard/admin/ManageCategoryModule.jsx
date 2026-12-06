import React, { useState, useEffect, useCallback } from 'react';
import {
    Box,
    Flex,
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
import { AdminHeroBanner, AdminKpiCard, StatusPill, formatShortDate } from '../../../components/admin/AdminUiPrimitives';
import { PlusIcon, CloseIcon, CheckCircleIcon, DealsIcon, ActivityIcon } from '../../../components/common/Icons';

const CategoryHeroTilesSvg = () => (
    <svg width="96" height="72" viewBox="0 0 96 72" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="8" y="8" width="36" height="30" rx="8" fill="#BAE6FD" fillOpacity="0.92" />
        <rect x="48" y="8" width="36" height="30" rx="8" fill="#60A5FA" stroke="#FFFFFF" strokeOpacity="0.4" />
        <path d="M66 17V29M60 23H72" stroke="#1E3A8A" strokeWidth="2.6" strokeLinecap="round" />
        <rect x="8" y="42" width="36" height="24" rx="8" fill="#93C5FD" />
        <rect x="48" y="42" width="36" height="24" rx="8" fill="#3B82F6" stroke="#FFFFFF" strokeOpacity="0.35" />
        <path d="M66 49V59M61 54H71" stroke="#0F172A" strokeOpacity="0.55" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
);

export const CATEGORY_ICON_PRESETS = [
    {
        id: 'gaming',
        label: 'Gaming ID',
        bg: '#EFF6FF',
        color: '#2563EB',
        svg: (
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="6" y1="12" x2="10" y2="12" />
                <line x1="8" y1="10" x2="8" y2="14" />
                <line x1="15" y1="13" x2="15.01" y2="13" />
                <line x1="18" y1="11" x2="18.01" y2="11" />
                <rect x="2" y="6" width="20" height="12" rx="6" />
            </svg>
        ),
    },
    {
        id: 'adsense',
        label: 'AdSense',
        bg: '#FFF7ED',
        color: '#EA580C',
        svg: (
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <path d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.5c-.2 1.2-1 2.3-2 3v2.5h3.2c1.9-1.7 3.1-4.3 3.1-7.3z" fill="#4285F4" />
                <path d="M12 22c2.7 0 5-0.9 6.7-2.5l-3.2-2.5c-.9.6-2.1 1-3.5 1-2.7 0-4.9-1.8-5.7-4.3H3v2.6C4.7 19.7 8.1 22 12 22z" fill="#34A853" />
                <path d="M6.3 13.7c-.2-.6-.3-1.2-.3-1.7s.1-1.1.3-1.7V7.7H3C2.4 9 2 10.4 2 12s.4 3 1 4.3l3.3-2.6z" fill="#FBBC05" />
                <path d="M12 6c1.5 0 2.8.5 3.9 1.5l2.9-2.9C17 2.9 14.7 2 12 2 8.1 2 4.7 4.3 3 7.7l3.3 2.6C7.1 7.8 9.3 6 12 6z" fill="#EA4335" />
            </svg>
        ),
    },
    {
        id: 'globe',
        label: 'Domain',
        bg: '#EFF8FF',
        color: '#0284C7',
        svg: (
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <line x1="2" y1="12" x2="22" y2="12" />
                <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
            </svg>
        ),
    },
    {
        id: 'design',
        label: 'Design',
        bg: '#F3E8FF',
        color: '#7C3AED',
        svg: (
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 19l7-7 3 3-7 7-3-3z" />
                <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z" />
                <path d="M2 2l7.586 7.586" />
                <circle cx="11" cy="11" r="2" />
            </svg>
        ),
    },
    {
        id: 'code',
        label: 'Development',
        bg: '#EEF2FF',
        color: '#1D4ED8',
        svg: (
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="16 18 22 12 16 6" />
                <polyline points="8 6 2 12 8 18" />
            </svg>
        ),
    },
    {
        id: 'social',
        label: 'Social Media',
        bg: '#FCE7F3',
        color: '#DB2777',
        svg: (
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="5" y="2" width="14" height="20" rx="2" ry="2" />
                <line x1="12" y1="18" x2="12.01" y2="18" />
            </svg>
        ),
    },
    {
        id: 'briefcase',
        label: 'Services',
        bg: '#ECFDF3',
        color: '#059669',
        svg: (
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="7" width="20" height="14" rx="2" ry="2" />
                <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
            </svg>
        ),
    },
    {
        id: 'layers',
        label: 'General',
        bg: '#F1F5F9',
        color: '#334155',
        svg: (
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="12 2 2 7 12 12 22 7 12 2" />
                <polyline points="2 17 12 22 22 17" />
                <polyline points="2 12 12 17 22 12" />
            </svg>
        ),
    },
];

function inferCategoryIcon(cat) {
    const rawIcon = String(cat?.icon || '').toLowerCase();
    const matchByIcon = CATEGORY_ICON_PRESETS.find((p) => p.id === rawIcon);
    if (matchByIcon) return matchByIcon;

    const txt = `${cat?.name || ''} ${cat?.slug || ''}`.toLowerCase();
    if (txt.includes('game') || txt.includes('gaming')) return CATEGORY_ICON_PRESETS[0];
    if (txt.includes('adsense') || txt.includes('google')) return CATEGORY_ICON_PRESETS[1];
    if (txt.includes('domain') || txt.includes('web3')) return CATEGORY_ICON_PRESETS[2];
    if (txt.includes('logo') || txt.includes('design') || txt.includes('ui')) return CATEGORY_ICON_PRESETS[3];
    if (txt.includes('web') || txt.includes('dev') || txt.includes('code') || txt.includes('software')) return CATEGORY_ICON_PRESETS[4];
    if (txt.includes('social') || txt.includes('youtube') || txt.includes('channel')) return CATEGORY_ICON_PRESETS[5];
    if (txt.includes('service') || txt.includes('consult')) return CATEGORY_ICON_PRESETS[6];
    return CATEGORY_ICON_PRESETS[7];
}

const slugify = (val) =>
    String(val || '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-');

export const ManageCategoryModule = () => {
    const [categories, setCategories] = useState([]);
    const [summary, setSummary] = useState({ total: 0, active: 0, inactive: 0, used_in_deals: 0 });
    const [loading, setLoading] = useState(true);

    // Filter & layout controls
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [sortBy, setSortBy] = useState('newest');
    const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'

    // Modal state: create / edit
    const [isEditorOpen, setIsEditorOpen] = useState(false);
    const [editingCategory, setEditingCategory] = useState(null);
    const [formData, setFormData] = useState({
        name: '',
        slug: '',
        description: '',
        icon: 'layers',
        is_active: true,
    });
    const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    // View detail modal & Delete confirmation modal
    const [viewingCategory, setViewingCategory] = useState(null);
    const [deletingCategory, setDeletingCategory] = useState(null);

    const fetchCategories = useCallback(async () => {
        setLoading(true);
        try {
            const res = await adminApi.getCategories({
                search: search.trim() || undefined,
                status: statusFilter !== 'all' ? statusFilter : undefined,
                sort: sortBy,
            });
            setCategories(res.categories || []);
            if (res.summary) {
                setSummary(res.summary);
            }
        } catch (err) {
            toaster.error({
                title: 'Load failed',
                description: err?.response?.data?.message || 'Unable to load deal categories.',
            });
        } finally {
            setLoading(false);
        }
    }, [search, statusFilter, sortBy]);

    useEffect(() => {
        if (!search) {
            fetchCategories();
            return;
        }
        const timer = setTimeout(() => {
            fetchCategories();
        }, 180);
        return () => clearTimeout(timer);
    }, [fetchCategories, search]);

    const openCreateModal = () => {
        setEditingCategory(null);
        setSlugManuallyEdited(false);
        setFormData({
            name: '',
            slug: '',
            description: '',
            icon: 'layers',
            is_active: true,
        });
        setIsEditorOpen(true);
    };

    const openEditModal = (cat) => {
        const inferred = inferCategoryIcon(cat);
        setEditingCategory(cat);
        setSlugManuallyEdited(true);
        setFormData({
            name: cat.name || '',
            slug: cat.slug || '',
            description: cat.description || '',
            icon: cat.icon || inferred.id,
            is_active: Boolean(cat.is_active),
        });
        setIsEditorOpen(true);
    };

    const handleNameChange = (value) => {
        setFormData((prev) => ({
            ...prev,
            name: value,
            slug: !slugManuallyEdited ? slugify(value) : prev.slug,
        }));
    };

    const handleSaveCategory = async (e) => {
        e.preventDefault();
        if (!formData.name.trim()) {
            toaster.error({ title: 'Validation error', description: 'Category name is required.' });
            return;
        }

        setSubmitting(true);
        try {
            const payload = {
                name: formData.name.trim(),
                slug: (formData.slug || slugify(formData.name)).trim(),
                description: formData.description.trim() || null,
                icon: formData.icon || 'layers',
                is_active: Boolean(formData.is_active),
            };

            if (editingCategory) {
                await adminApi.updateCategory(editingCategory.id, payload);
                toaster.success({ title: 'Category Updated', description: `"${payload.name}" changes saved.` });
            } else {
                await adminApi.createCategory(payload);
                toaster.success({ title: 'Category Created', description: `"${payload.name}" is now available.` });
            }
            setIsEditorOpen(false);
            fetchCategories();
        } catch (err) {
            toaster.error({
                title: 'Save Failed',
                description: err?.response?.data?.message || 'Unable to save category details.',
            });
        } finally {
            setSubmitting(false);
        }
    };

    const handleConfirmDelete = async () => {
        if (!deletingCategory) return;
        setSubmitting(true);
        try {
            await adminApi.deleteCategory(deletingCategory.id);
            toaster.success({ title: 'Category Deleted', description: `"${deletingCategory.name}" has been removed.` });
            setDeletingCategory(null);
            fetchCategories();
        } catch (err) {
            toaster.error({
                title: 'Cannot Delete Category',
                description: err?.response?.data?.message || 'Failed to delete category.',
            });
        } finally {
            setSubmitting(false);
        }
    };

    const handleDeactivateInstead = async (cat) => {
        setSubmitting(true);
        try {
            await adminApi.updateCategory(cat.id, {
                name: cat.name,
                slug: cat.slug,
                description: cat.description,
                icon: cat.icon || 'layers',
                is_active: false,
            });
            toaster.success({
                title: 'Category Deactivated',
                description: `"${cat.name}" is now hidden from new Initiate Deal forms while historical deals remain intact.`,
            });
            setDeletingCategory(null);
            fetchCategories();
        } catch (err) {
            toaster.error({ title: 'Update Failed', description: err?.response?.data?.message || 'Unable to deactivate category.' });
        } finally {
            setSubmitting(false);
        }
    };

    const selectedPreset = CATEGORY_ICON_PRESETS.find((p) => p.id === formData.icon) || CATEGORY_ICON_PRESETS[7];

    return (
        <Box maxW="1440px" mx="auto" spaceY={5}>
            {/* 1. Blue Hero Banner */}
            <AdminHeroBanner
                illustration={<CategoryHeroTilesSvg />}
                title="Deal Categories"
                subtitle="Manage the categories for deals. These will be shown in the user 'Initiate Deal' section."
                actions={
                    <Button
                        bg="white"
                        color="#155EEF"
                        fontWeight="800"
                        fontSize="sm"
                        px={5}
                        h="42px"
                        borderRadius="xl"
                        boxShadow="0 4px 12px rgba(15, 23, 42, 0.14)"
                        _hover={{ bg: '#F8FAFC', transform: 'translateY(-1px)' }}
                        onClick={openCreateModal}
                    >
                        <HStack gap={2}>
                            <PlusIcon size={16} />
                            <Text>Add New Category</Text>
                        </HStack>
                    </Button>
                }
            />

            {/* 2. Four Color-Coded Real Metric KPI Cards */}
            <SimpleGrid columns={{ base: 1, sm: 2, lg: 4 }} gap={4}>
                <AdminKpiCard
                    label="Total Categories"
                    value={summary.total}
                    icon={<DealsIcon size={20} />}
                    iconBg="#155EEF"
                    gradient="linear-gradient(145deg, #EFF6FF 0%, #FFFFFF 84%)"
                    borderColor="#DBEAFE"
                    waveColor="#3B82F6"
                    onClick={() => setStatusFilter('all')}
                />
                <AdminKpiCard
                    label="Active Categories"
                    value={summary.active}
                    icon={<CheckCircleIcon size={20} />}
                    iconBg="#12B76A"
                    gradient="linear-gradient(145deg, #ECFDF3 0%, #FFFFFF 84%)"
                    borderColor="#D1FADF"
                    waveColor="#10B981"
                    onClick={() => setStatusFilter('active')}
                />
                <AdminKpiCard
                    label="Inactive Categories"
                    value={summary.inactive}
                    icon={
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                            <line x1="10" y1="7" x2="10" y2="17" />
                            <line x1="14" y1="7" x2="14" y2="17" />
                        </svg>
                    }
                    iconBg="#F04438"
                    gradient="linear-gradient(145deg, #FEF2F2 0%, #FFFFFF 84%)"
                    borderColor="#FECDCA"
                    waveColor="#EF4444"
                    onClick={() => setStatusFilter('inactive')}
                />
                <AdminKpiCard
                    label="Used in Deals"
                    value={summary.used_in_deals}
                    subLabel="Categories"
                    icon={<ActivityIcon size={20} />}
                    iconBg="#7C3AED"
                    gradient="linear-gradient(145deg, #F5F3FF 0%, #FFFFFF 84%)"
                    borderColor="#E9D5FF"
                    waveColor="#8B5CF6"
                    onClick={() => setSortBy('most_used')}
                />
            </SimpleGrid>

            {/* 3. Search, Filter, Sort & Grid/List Switcher */}
            <Box
                bg="white"
                borderRadius="2xl"
                borderWidth="1px"
                borderColor="#E5EAF2"
                p={{ base: 4, md: 5 }}
                boxShadow="0 2px 12px rgba(15, 23, 42, 0.03)"
            >
                <Flex
                    direction={{ base: 'column', md: 'row' }}
                    align={{ base: 'stretch', md: 'center' }}
                    justify="space-between"
                    gap={3}
                    mb={5}
                >
                    <Box position="relative" flex="1" maxW={{ md: '440px' }}>
                        <Box position="absolute" left={3.5} top="50%" transform="translateY(-50%)" color="#667085" pointerEvents="none">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <circle cx="11" cy="11" r="8" />
                                <line x1="21" y1="21" x2="16.65" y2="16.65" />
                            </svg>
                        </Box>
                        <Input
                            pl={10}
                            h="40px"
                            borderRadius="xl"
                            borderColor="#D0D5DD"
                            bg="#F8FAFC"
                            fontSize="sm"
                            placeholder="Search categories..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                    </Box>

                    <HStack gap={2.5} flexWrap="wrap">
                        <select
                            aria-label="Filter status"
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            style={{
                                height: '40px',
                                padding: '0 14px',
                                borderRadius: '12px',
                                border: '1px solid #D0D5DD',
                                background: '#FFFFFF',
                                fontSize: '13px',
                                fontWeight: 600,
                                color: '#344054',
                                cursor: 'pointer',
                            }}
                        >
                            <option value="all">All Status</option>
                            <option value="active">Active</option>
                            <option value="inactive">Inactive</option>
                        </select>

                        <select
                            aria-label="Sort categories"
                            value={sortBy}
                            onChange={(e) => setSortBy(e.target.value)}
                            style={{
                                height: '40px',
                                padding: '0 14px',
                                borderRadius: '12px',
                                border: '1px solid #D0D5DD',
                                background: '#FFFFFF',
                                fontSize: '13px',
                                fontWeight: 600,
                                color: '#344054',
                                cursor: 'pointer',
                            }}
                        >
                            <option value="newest">Sort by: Newest First</option>
                            <option value="name_asc">Sort by: Name (A–Z)</option>
                            <option value="name_desc">Sort by: Name (Z–A)</option>
                            <option value="most_used">Sort by: Most Used</option>
                            <option value="oldest">Sort by: Oldest First</option>
                        </select>

                        <HStack bg="#F2F4F7" p={1} borderRadius="xl" gap={1}>
                            <Button
                                size="sm"
                                h="32px"
                                px={2.5}
                                borderRadius="lg"
                                bg={viewMode === 'grid' ? '#155EEF' : 'transparent'}
                                color={viewMode === 'grid' ? 'white' : '#475467'}
                                _hover={{ bg: viewMode === 'grid' ? '#155EEF' : '#E2E8F0' }}
                                aria-label="Grid View"
                                onClick={() => setViewMode('grid')}
                            >
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                                    <rect x="3" y="3" width="7" height="7" rx="1" />
                                    <rect x="14" y="3" width="7" height="7" rx="1" />
                                    <rect x="3" y="14" width="7" height="7" rx="1" />
                                    <rect x="14" y="14" width="7" height="7" rx="1" />
                                </svg>
                            </Button>
                            <Button
                                size="sm"
                                h="32px"
                                px={2.5}
                                borderRadius="lg"
                                bg={viewMode === 'list' ? '#155EEF' : 'transparent'}
                                color={viewMode === 'list' ? 'white' : '#475467'}
                                _hover={{ bg: viewMode === 'list' ? '#155EEF' : '#E2E8F0' }}
                                aria-label="List View"
                                onClick={() => setViewMode('list')}
                            >
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                                    <line x1="8" y1="6" x2="21" y2="6" />
                                    <line x1="8" y1="12" x2="21" y2="12" />
                                    <line x1="8" y1="18" x2="21" y2="18" />
                                    <circle cx="4" cy="6" r="1" />
                                    <circle cx="4" cy="12" r="1" />
                                    <circle cx="4" cy="18" r="1" />
                                </svg>
                            </Button>
                        </HStack>
                    </HStack>
                </Flex>

                {/* 4. Category Cards / List / Empty State */}
                {loading ? (
                    <Flex py={14} justify="center" align="center" gap={3}>
                        <Spinner color="#155EEF" />
                        <Text fontSize="sm" color="#475467" fontWeight="600">Loading deal categories...</Text>
                    </Flex>
                ) : categories.length === 0 ? (
                    <Flex
                        direction="column"
                        align="center"
                        justify="center"
                        py={14}
                        px={6}
                        borderRadius="2xl"
                        borderWidth="1px"
                        borderStyle="dashed"
                        borderColor="#CBD5E1"
                        bg="#F8FAFC"
                        textAlign="center"
                    >
                        <Flex w="52px" h="52px" borderRadius="2xl" bg="#EFF6FF" color="#155EEF" align="center" justify="center" mb={3}>
                            <DealsIcon size={24} />
                        </Flex>
                        <Text fontSize="md" fontWeight="800" color="#101828">No Categories Found</Text>
                        <Text fontSize="sm" color="#667085" mt={1} maxW="380px">
                            {search || statusFilter !== 'all'
                                ? 'No categories match your current search or filter criteria.'
                                : 'Get started by creating your first deal category for users to select.'}
                        </Text>
                        <HStack mt={4} gap={2.5}>
                            {(search || statusFilter !== 'all') && (
                                <Button size="sm" variant="outline" borderRadius="xl" onClick={() => { setSearch(''); setStatusFilter('all'); }}>
                                    Reset Filters
                                </Button>
                            )}
                            <Button size="sm" bg="#155EEF" color="white" borderRadius="xl" onClick={openCreateModal}>
                                + Add New Category
                            </Button>
                        </HStack>
                    </Flex>
                ) : viewMode === 'grid' ? (
                    <SimpleGrid columns={{ base: 1, md: 2, lg: 3 }} gap={4}>
                        {categories.map((cat) => {
                            const iconMeta = inferCategoryIcon(cat);
                            return (
                                <Box
                                    key={cat.id}
                                    bg="#FFFFFF"
                                    borderRadius="2xl"
                                    borderWidth="1px"
                                    borderColor="#E5EAF2"
                                    p={4}
                                    display="flex"
                                    flexDirection="column"
                                    justifyContent="space-between"
                                    transition="all 0.16s ease"
                                    _hover={{ borderColor: '#BFDBFE', boxShadow: '0 8px 22px rgba(21, 94, 239, 0.08)' }}
                                >
                                    <Flex align="flex-start" gap={3.5}>
                                        <Flex
                                            w="54px"
                                            h="54px"
                                            borderRadius="xl"
                                            bg={iconMeta.bg}
                                            color={iconMeta.color}
                                            align="center"
                                            justify="center"
                                            flexShrink={0}
                                            borderWidth="1px"
                                            borderColor="blackAlpha.50"
                                        >
                                            {iconMeta.svg}
                                        </Flex>
                                        <Box flex="1" minW={0}>
                                            <Flex align="center" justify="space-between" gap={2}>
                                                <Text fontSize="md" fontWeight="800" color="#101828" truncate>
                                                    {cat.name}
                                                </Text>
                                                <Button
                                                    size="xs"
                                                    variant="ghost"
                                                    color="#667085"
                                                    px={1.5}
                                                    onClick={() => openEditModal(cat)}
                                                    aria-label={`Quick edit ${cat.name}`}
                                                >
                                                    •••
                                                </Button>
                                            </Flex>
                                            <Text fontSize="xs" color="#475467" mt={1} lineClamp={2} minH="32px">
                                                {cat.description || 'Verified escrow deal category available during deal initiation.'}
                                            </Text>
                                            <HStack mt={2.5} gap={2} flexWrap="wrap">
                                                <StatusPill
                                                    status={cat.is_active ? 'active' : 'default'}
                                                    label={cat.is_active ? 'Active' : 'Inactive'}
                                                />
                                                <Badge bg="#F8FAFC" color="#475467" borderWidth="1px" borderColor="#E2E8F0" borderRadius="full" px={2} py={0.5} fontSize="10px" fontWeight="700">
                                                    {cat.deals_count ?? 0} {(cat.deals_count ?? 0) === 1 ? 'deal' : 'deals'}
                                                </Badge>
                                            </HStack>
                                        </Box>
                                    </Flex>

                                    <HStack mt={4} pt={3} borderTopWidth="1px" borderColor="#F1F5F9" gap={2}>
                                        <Button
                                            flex="1"
                                            size="sm"
                                            h="34px"
                                            borderRadius="xl"
                                            bg="#F8FAFC"
                                            color="#344054"
                                            borderWidth="1px"
                                            borderColor="#E2E8F0"
                                            fontWeight="700"
                                            fontSize="xs"
                                            _hover={{ bg: '#EFF6FF', color: '#155EEF', borderColor: '#BFDBFE' }}
                                            onClick={() => setViewingCategory(cat)}
                                        >
                                            View
                                        </Button>
                                        <Button
                                            flex="1"
                                            size="sm"
                                            h="34px"
                                            borderRadius="xl"
                                            bg="#F8FAFC"
                                            color="#344054"
                                            borderWidth="1px"
                                            borderColor="#E2E8F0"
                                            fontWeight="700"
                                            fontSize="xs"
                                            _hover={{ bg: '#EEF2FF', color: '#1D4ED8', borderColor: '#C7D2FE' }}
                                            onClick={() => openEditModal(cat)}
                                        >
                                            Edit
                                        </Button>
                                        <Button
                                            flex="1"
                                            size="sm"
                                            h="34px"
                                            borderRadius="xl"
                                            bg="#FEF3F2"
                                            color="#D92D20"
                                            borderWidth="1px"
                                            borderColor="#FECDCA"
                                            fontWeight="700"
                                            fontSize="xs"
                                            _hover={{ bg: '#FEE4E2' }}
                                            onClick={() => setDeletingCategory(cat)}
                                        >
                                            Delete
                                        </Button>
                                    </HStack>
                                </Box>
                            );
                        })}
                    </SimpleGrid>
                ) : (
                    <Box overflowX="auto" borderWidth="1px" borderColor="#E5EAF2" borderRadius="xl">
                        <Table.Root size="sm">
                            <Table.Header bg="#F8FAFC">
                                <Table.Row>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">CATEGORY</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">SLUG</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">DESCRIPTION</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">DEALS USED</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467">STATUS</Table.ColumnHeader>
                                    <Table.ColumnHeader py={3} fontSize="11px" fontWeight="800" color="#475467" textAlign="right">ACTIONS</Table.ColumnHeader>
                                </Table.Row>
                            </Table.Header>
                            <Table.Body>
                                {categories.map((cat) => {
                                    const iconMeta = inferCategoryIcon(cat);
                                    return (
                                        <Table.Row key={cat.id} _hover={{ bg: '#F8FAFC' }}>
                                            <Table.Cell py={3}>
                                                <HStack gap={2.5}>
                                                    <Flex w="36px" h="36px" borderRadius="lg" bg={iconMeta.bg} color={iconMeta.color} align="center" justify="center">
                                                        {iconMeta.svg}
                                                    </Flex>
                                                    <Text fontWeight="700" color="#101828" fontSize="sm">{cat.name}</Text>
                                                </HStack>
                                            </Table.Cell>
                                            <Table.Cell py={3}>
                                                <Text fontFamily="mono" fontSize="xs" color="#475467">{cat.slug}</Text>
                                            </Table.Cell>
                                            <Table.Cell py={3} maxW="300px">
                                                <Text fontSize="xs" color="#475467" truncate>{cat.description || '—'}</Text>
                                            </Table.Cell>
                                            <Table.Cell py={3}>
                                                <Badge bg="#EFF6FF" color="#155EEF" borderRadius="full" px={2.5} py={0.5} fontSize="xs" fontWeight="700">
                                                    {cat.deals_count ?? 0}
                                                </Badge>
                                            </Table.Cell>
                                            <Table.Cell py={3}>
                                                <StatusPill
                                                    status={cat.is_active ? 'active' : 'default'}
                                                    label={cat.is_active ? 'Active' : 'Inactive'}
                                                />
                                            </Table.Cell>
                                            <Table.Cell py={3} textAlign="right">
                                                <HStack justify="flex-end" gap={1.5}>
                                                    <Button size="xs" variant="outline" borderRadius="lg" onClick={() => setViewingCategory(cat)}>View</Button>
                                                    <Button size="xs" variant="outline" borderRadius="lg" onClick={() => openEditModal(cat)}>Edit</Button>
                                                    <Button size="xs" bg="#FEF3F2" color="#D92D20" borderRadius="lg" onClick={() => setDeletingCategory(cat)}>Delete</Button>
                                                </HStack>
                                            </Table.Cell>
                                        </Table.Row>
                                    );
                                })}
                            </Table.Body>
                        </Table.Root>
                    </Box>
                )}
            </Box>

            {/* 5. Add / Edit Category Modal (faithful to approved mockup) */}
            {isEditorOpen && (
                <Portal>
                    <Flex
                        position="fixed"
                        inset={0}
                        zIndex={1500}
                        bg="rgba(15, 23, 42, 0.52)"
                        backdropFilter="blur(3px)"
                        align="center"
                        justify="center"
                        p={4}
                        onClick={() => !submitting && setIsEditorOpen(false)}
                    >
                        <Box
                            as="form"
                            onSubmit={handleSaveCategory}
                            bg="white"
                            borderRadius="2xl"
                            borderWidth="1px"
                            borderColor="#E5EAF2"
                            boxShadow="0 25px 50px rgba(15, 23, 42, 0.22)"
                            w="full"
                            maxW="500px"
                            overflow="hidden"
                            onClick={(e) => e.stopPropagation()}
                        >
                            {/* Modal Header */}
                            <Flex px={6} pt={5} pb={4} align="flex-start" justify="space-between" borderBottomWidth="1px" borderColor="#F1F5F9">
                                <HStack gap={3.5}>
                                    <Flex
                                        w="42px"
                                        h="42px"
                                        borderRadius="xl"
                                        bg={selectedPreset.bg}
                                        color={selectedPreset.color}
                                        align="center"
                                        justify="center"
                                    >
                                        {selectedPreset.svg}
                                    </Flex>
                                    <Box>
                                        <Text fontSize="lg" fontWeight="800" color="#101828">
                                            {editingCategory ? 'Edit Category' : 'Add New Category'}
                                        </Text>
                                        <Text fontSize="xs" color="#667085">
                                            {editingCategory
                                                ? 'Update the details of this category.'
                                                : 'Create a category to display in user Initiate Deal workflows.'}
                                        </Text>
                                    </Box>
                                </HStack>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    color="#667085"
                                    onClick={() => setIsEditorOpen(false)}
                                    aria-label="Close"
                                >
                                    <CloseIcon size={18} />
                                </Button>
                            </Flex>

                            {/* Modal Body */}
                            <VStack px={6} py={5} gap={4} align="stretch" maxH="72vh" overflowY="auto">
                                <Box>
                                    <Text fontSize="xs" fontWeight="700" color="#344054" mb={1.5}>
                                        Category Name <Text as="span" color="#F04438">*</Text>
                                    </Text>
                                    <Input
                                        h="42px"
                                        borderRadius="xl"
                                        borderColor="#D0D5DD"
                                        placeholder="e.g., Logo Designing"
                                        value={formData.name}
                                        onChange={(e) => handleNameChange(e.target.value)}
                                        required
                                    />
                                </Box>

                                <Box>
                                    <Text fontSize="xs" fontWeight="700" color="#344054" mb={1.5}>
                                        Slug <Text as="span" color="#F04438">*</Text>
                                    </Text>
                                    <Input
                                        h="42px"
                                        borderRadius="xl"
                                        borderColor="#D0D5DD"
                                        fontFamily="mono"
                                        fontSize="sm"
                                        placeholder="logo-designing"
                                        value={formData.slug}
                                        onChange={(e) => {
                                            setSlugManuallyEdited(true);
                                            setFormData((p) => ({ ...p, slug: e.target.value }));
                                        }}
                                    />
                                    <Text fontSize="11px" color="#667085" mt={1}>
                                        URL-friendly name. Use lowercase letters and hyphens.
                                    </Text>
                                </Box>

                                <Box>
                                    <Text fontSize="xs" fontWeight="700" color="#344054" mb={1.5}>Description</Text>
                                    <Textarea
                                        rows={3}
                                        borderRadius="xl"
                                        borderColor="#D0D5DD"
                                        fontSize="sm"
                                        placeholder="Describe the deals belonging to this category..."
                                        maxLength={160}
                                        value={formData.description}
                                        onChange={(e) => setFormData((p) => ({ ...p, description: e.target.value }))}
                                    />
                                    <Text fontSize="11px" color="#667085" textAlign="right" mt={1}>
                                        {formData.description.length}/160
                                    </Text>
                                </Box>

                                <Box>
                                    <Text fontSize="xs" fontWeight="700" color="#344054" mb={1.5}>Icon (Optional)</Text>
                                    <Flex
                                        p={3}
                                        borderRadius="xl"
                                        borderWidth="1px"
                                        borderColor="#E5EAF2"
                                        bg="#F8FAFC"
                                        align="center"
                                        gap={3.5}
                                        mb={2.5}
                                    >
                                        <Flex
                                            w="52px"
                                            h="52px"
                                            borderRadius="xl"
                                            bg={selectedPreset.bg}
                                            color={selectedPreset.color}
                                            align="center"
                                            justify="center"
                                            flexShrink={0}
                                            borderWidth="1px"
                                            borderColor="blackAlpha.100"
                                        >
                                            {selectedPreset.svg}
                                        </Flex>
                                        <Box>
                                            <Text fontSize="sm" fontWeight="700" color="#101828">
                                                Selected: {selectedPreset.label}
                                            </Text>
                                            <Text fontSize="11px" color="#667085">
                                                Choose a crisp icon badge displayed on user & admin cards.
                                            </Text>
                                        </Box>
                                    </Flex>
                                    <SimpleGrid columns={4} gap={2}>
                                        {CATEGORY_ICON_PRESETS.map((preset) => {
                                            const active = formData.icon === preset.id;
                                            return (
                                                <Button
                                                    key={preset.id}
                                                    type="button"
                                                    size="sm"
                                                    h="44px"
                                                    borderRadius="xl"
                                                    bg={active ? preset.bg : '#FFFFFF'}
                                                    color={active ? preset.color : '#475467'}
                                                    borderWidth={active ? '2px' : '1px'}
                                                    borderColor={active ? '#155EEF' : '#E2E8F0'}
                                                    onClick={() => setFormData((p) => ({ ...p, icon: preset.id }))}
                                                    title={preset.label}
                                                >
                                                    {preset.svg}
                                                </Button>
                                            );
                                        })}
                                    </SimpleGrid>
                                </Box>

                                <Flex align="center" justify="space-between" pt={1}>
                                    <HStack gap={2.5}>
                                        <Text fontSize="xs" fontWeight="700" color="#344054">Status</Text>
                                        <StatusPill
                                            status={formData.is_active ? 'active' : 'default'}
                                            label={formData.is_active ? 'Active' : 'Inactive'}
                                        />
                                    </HStack>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        borderRadius="xl"
                                        onClick={() => setFormData((p) => ({ ...p, is_active: !p.is_active }))}
                                    >
                                        {formData.is_active ? 'Set Inactive' : 'Set Active'}
                                    </Button>
                                </Flex>
                            </VStack>

                            {/* Modal Footer */}
                            <Flex px={6} py={4} bg="#F8FAFC" borderTopWidth="1px" borderColor="#F1F5F9" justify="flex-end" gap={2.5}>
                                <Button
                                    type="button"
                                    variant="outline"
                                    borderRadius="xl"
                                    px={5}
                                    onClick={() => setIsEditorOpen(false)}
                                    disabled={submitting}
                                >
                                    Cancel
                                </Button>
                                <Button
                                    type="submit"
                                    bg="#155EEF"
                                    color="white"
                                    borderRadius="xl"
                                    px={6}
                                    fontWeight="700"
                                    _hover={{ bg: '#1D4ED8' }}
                                    disabled={submitting}
                                >
                                    {submitting ? 'Saving...' : editingCategory ? 'Update Category' : 'Create Category'}
                                </Button>
                            </Flex>
                        </Box>
                    </Flex>
                </Portal>
            )}

            {/* 6. View Category Modal */}
            {viewingCategory && (
                <Portal>
                    <Flex
                        position="fixed"
                        inset={0}
                        zIndex={1500}
                        bg="rgba(15, 23, 42, 0.5)"
                        align="center"
                        justify="center"
                        p={4}
                        onClick={() => setViewingCategory(null)}
                    >
                        <Box
                            bg="white"
                            borderRadius="2xl"
                            borderWidth="1px"
                            borderColor="#E5EAF2"
                            w="full"
                            maxW="440px"
                            p={6}
                            boxShadow="0 20px 44px rgba(15, 23, 42, 0.2)"
                            onClick={(e) => e.stopPropagation()}
                        >
                            {(() => {
                                const iconMeta = inferCategoryIcon(viewingCategory);
                                return (
                                    <VStack align="stretch" gap={4}>
                                        <Flex justify="space-between" align="flex-start">
                                            <HStack gap={3}>
                                                <Flex w="48px" h="48px" borderRadius="xl" bg={iconMeta.bg} color={iconMeta.color} align="center" justify="center">
                                                    {iconMeta.svg}
                                                </Flex>
                                                <Box>
                                                    <Text fontSize="lg" fontWeight="800" color="#101828">{viewingCategory.name}</Text>
                                                    <Text fontSize="xs" fontFamily="mono" color="#667085">/{viewingCategory.slug}</Text>
                                                </Box>
                                            </HStack>
                                            <Button variant="ghost" size="sm" onClick={() => setViewingCategory(null)}><CloseIcon size={16} /></Button>
                                        </Flex>
                                        <Text fontSize="sm" color="#475467">{viewingCategory.description || 'No description provided.'}</Text>
                                        <SimpleGrid columns={2} gap={3} bg="#F8FAFC" p={3.5} borderRadius="xl" borderWidth="1px" borderColor="#E5EAF2">
                                            <Box>
                                                <Text fontSize="11px" fontWeight="700" color="#667085">STATUS</Text>
                                                <Box mt={1}><StatusPill status={viewingCategory.is_active ? 'active' : 'default'} label={viewingCategory.is_active ? 'Active' : 'Inactive'} /></Box>
                                            </Box>
                                            <Box>
                                                <Text fontSize="11px" fontWeight="700" color="#667085">DEALS LINKED</Text>
                                                <Text fontSize="md" fontWeight="800" color="#101828" mt={0.5}>{viewingCategory.deals_count ?? 0}</Text>
                                            </Box>
                                            <Box>
                                                <Text fontSize="11px" fontWeight="700" color="#667085">CREATED</Text>
                                                <Text fontSize="xs" fontWeight="600" color="#344054" mt={0.5}>{formatShortDate(viewingCategory.created_at)}</Text>
                                            </Box>
                                            <Box>
                                                <Text fontSize="11px" fontWeight="700" color="#667085">UPDATED</Text>
                                                <Text fontSize="xs" fontWeight="600" color="#344054" mt={0.5}>{formatShortDate(viewingCategory.updated_at)}</Text>
                                            </Box>
                                        </SimpleGrid>
                                        <HStack justify="flex-end" gap={2}>
                                            <Button variant="outline" borderRadius="xl" onClick={() => setViewingCategory(null)}>Close</Button>
                                            <Button
                                                bg="#155EEF"
                                                color="white"
                                                borderRadius="xl"
                                                onClick={() => {
                                                    const c = viewingCategory;
                                                    setViewingCategory(null);
                                                    openEditModal(c);
                                                }}
                                            >
                                                Edit Category
                                            </Button>
                                        </HStack>
                                    </VStack>
                                );
                            })()}
                        </Box>
                    </Flex>
                </Portal>
            )}

            {/* 7. Safe Delete Confirmation Modal */}
            {deletingCategory && (
                <Portal>
                    <Flex
                        position="fixed"
                        inset={0}
                        zIndex={1500}
                        bg="rgba(15, 23, 42, 0.52)"
                        align="center"
                        justify="center"
                        p={4}
                        onClick={() => !submitting && setDeletingCategory(null)}
                    >
                        <Box
                            bg="white"
                            borderRadius="2xl"
                            borderWidth="1px"
                            borderColor="#E5EAF2"
                            w="full"
                            maxW="440px"
                            p={6}
                            boxShadow="0 20px 44px rgba(15, 23, 42, 0.2)"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <Text fontSize="lg" fontWeight="800" color="#101828">
                                {(deletingCategory.deals_count ?? 0) > 0 ? 'Category Linked to Active/Historical Deals' : 'Delete Category?'}
                            </Text>
                            <Text fontSize="sm" color="#475467" mt={2}>
                                {(deletingCategory.deals_count ?? 0) > 0
                                    ? `"${deletingCategory.name}" is referenced by ${deletingCategory.deals_count} deal(s). Deleting is blocked to preserve historical deal data integrity. You can deactivate it instead so it stops appearing in Initiate Deal.`
                                    : `Are you sure you want to permanently delete "${deletingCategory.name}"? This action cannot be undone.`}
                            </Text>
                            <HStack justify="flex-end" gap={2.5} mt={6}>
                                <Button variant="outline" borderRadius="xl" onClick={() => setDeletingCategory(null)} disabled={submitting}>
                                    Cancel
                                </Button>
                                {(deletingCategory.deals_count ?? 0) > 0 ? (
                                    <Button
                                        bg="#155EEF"
                                        color="white"
                                        borderRadius="xl"
                                        onClick={() => handleDeactivateInstead(deletingCategory)}
                                        disabled={submitting}
                                    >
                                        {submitting ? 'Updating...' : 'Set Inactive Instead'}
                                    </Button>
                                ) : (
                                    <Button
                                        bg="#D92D20"
                                        color="white"
                                        borderRadius="xl"
                                        onClick={handleConfirmDelete}
                                        disabled={submitting}
                                    >
                                        {submitting ? 'Deleting...' : 'Confirm Delete'}
                                    </Button>
                                )}
                            </HStack>
                        </Box>
                    </Flex>
                </Portal>
            )}
        </Box>
    );
};

export default ManageCategoryModule;
