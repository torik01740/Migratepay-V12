import React, { useState, useEffect, useCallback, useRef } from 'react';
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
    Textarea,
    Spinner,
} from '@chakra-ui/react';
import adminApi from '../../../services/adminApi';
import { toaster } from '../../../components/feedback/toaster';
import { StatusPill, formatDateTime } from '../../../components/admin/AdminUiPrimitives';
import {
    BookOpenIcon,
    SearchIcon,
    PlusIcon,
    StarIcon,
    EyeIcon,
    EditIcon,
    TrashIcon,
    WalletIcon,
    DealsIcon,
    CreditCardIcon,
    UsersIcon,
    VerifiedBadgeIcon,
    SecurityIcon,
    WithdrawalIcon,
    DepositIcon,
    FolderIcon,
    CloseIcon,
    ThumbsUpIcon,
    ThumbsDownIcon,
    ImageIcon,
    ChevronRightIcon,
} from '../../../components/common/Icons';

const getCategoryIcon = (iconKey, color = '#155EEF', size = 18) => {
    switch (String(iconKey || '').toLowerCase()) {
        case 'credit-card':
        case 'payments':
            return <CreditCardIcon size={size} color={color} />;
        case 'wallet':
            return <WalletIcon size={size} color={color} />;
        case 'deals':
            return <DealsIcon size={size} color={color} />;
        case 'user':
        case 'account':
            return <UsersIcon size={size} color={color} />;
        case 'badge-check':
        case 'verification':
            return <VerifiedBadgeIcon size={size} color={color} />;
        case 'shield':
        case 'security':
            return <SecurityIcon size={size} color={color} />;
        case 'withdrawal':
        case 'withdrawals':
            return <WithdrawalIcon size={size} color={color} />;
        case 'deposit':
        case 'deposits':
            return <DepositIcon size={size} color={color} />;
        case 'book-open':
        default:
            return <FolderIcon size={size} color={color} />;
    }
};

const stripHtml = (html) => String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

const slugify = (val) =>
    String(val || '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');

export const KnowledgeBaseModule = () => {
    const [articles, setArticles] = useState([]);
    const [categories, setCategories] = useState([]);
    const [stats, setStats] = useState({ total: 0, active: 0, draft: 0, featured: 0, total_views: 0 });
    const [loading, setLoading] = useState(true);

    // Filters
    const [search, setSearch] = useState('');
    const [selectedCategoryId, setSelectedCategoryId] = useState('all');
    const [statusFilter, setStatusFilter] = useState('all');
    const [showAllDirectory, setShowAllDirectory] = useState(false);

    // Article Modal State
    const [articleModalOpen, setArticleModalOpen] = useState(false);
    const [editingArticle, setEditingArticle] = useState(null);
    const [savingArticle, setSavingArticle] = useState(false);
    const [slugTouched, setSlugTouched] = useState(false);
    const [articleForm, setArticleForm] = useState({
        question: '',
        slug: '',
        kb_category_id: '',
        category: '',
        summary: '',
        answer: '',
        keywords: '',
        status: 'Active',
        is_featured: false,
        read_time_minutes: 2,
    });
    const contentRef = useRef(null);

    // Media Vault Picker inside Article Editor
    const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
    const [mediaItems, setMediaItems] = useState([]);
    const [loadingMedia, setLoadingMedia] = useState(false);

    // Preview Modal State
    const [previewArticle, setPreviewArticle] = useState(null);

    // Category Modal State
    const [categoryModalOpen, setCategoryModalOpen] = useState(false);
    const [editingCategory, setEditingCategory] = useState(null);
    const [catForm, setCatForm] = useState({ name: '', slug: '', description: '', icon: 'folder', is_active: true });
    const [savingCategory, setSavingCategory] = useState(false);
    const [deleteCatTarget, setDeleteCatTarget] = useState(null);
    const [reassignCatId, setReassignCatId] = useState('');

    const fetchKnowledgeBase = useCallback(async () => {
        setLoading(true);
        try {
            const data = await adminApi.getKnowledgeBase({
                search: search.trim() || undefined,
                category_id: selectedCategoryId !== 'all' ? selectedCategoryId : undefined,
                status: statusFilter !== 'all' ? statusFilter : undefined,
            });
            if (data?.success) {
                setArticles(Array.isArray(data.articles) ? data.articles : []);
                setCategories(Array.isArray(data.categories) ? data.categories : []);
                setStats(data.stats || { total: 0, active: 0, draft: 0, featured: 0, total_views: 0 });
            }
        } catch (err) {
            toaster.create({
                title: 'Failed to Load Knowledge Base',
                description: err?.response?.data?.message || 'Unable to load articles and categories.',
                type: 'error',
            });
        } finally {
            setLoading(false);
        }
    }, [search, selectedCategoryId, statusFilter]);

    useEffect(() => {
        const t = setTimeout(fetchKnowledgeBase, 120);
        return () => clearTimeout(t);
    }, [fetchKnowledgeBase]);

    const openCreateArticle = () => {
        const defaultCat = categories.find((c) => c.slug !== 'all') || categories[0];
        setEditingArticle(null);
        setSlugTouched(false);
        setArticleForm({
            question: '',
            slug: '',
            kb_category_id: defaultCat?.id ? String(defaultCat.id) : '',
            category: defaultCat?.name || 'Payments',
            summary: '',
            answer: '',
            keywords: '',
            status: 'Active',
            is_featured: false,
            read_time_minutes: 2,
        });
        setArticleModalOpen(true);
    };

    const openEditArticle = (article) => {
        setEditingArticle(article);
        setSlugTouched(true);
        setArticleForm({
            question: article.question || '',
            slug: article.slug || '',
            kb_category_id: article.kb_category_id ? String(article.kb_category_id) : '',
            category: article.category || '',
            summary: article.excerpt || article.summary || '',
            answer: article.answer || '',
            keywords: article.keywords || '',
            status: article.status || 'Active',
            is_featured: Boolean(article.is_featured),
            read_time_minutes: Number(article.read_time_minutes || 2),
        });
        setArticleModalOpen(true);
    };

    const handleSaveArticle = async (e) => {
        e.preventDefault();
        if (!articleForm.question.trim() || !articleForm.answer.trim()) {
            toaster.create({ title: 'Title and article content are required', type: 'warning' });
            return;
        }
        setSavingArticle(true);
        try {
            const selectedCat = categories.find((c) => String(c.id) === String(articleForm.kb_category_id));
            const payload = {
                ...articleForm,
                kb_category_id: articleForm.kb_category_id ? Number(articleForm.kb_category_id) : null,
                category: selectedCat?.name || articleForm.category || 'General',
            };
            const res = await adminApi.saveKnowledgeBase(payload, editingArticle?.id || null);
            if (res?.success) {
                toaster.create({
                    title: editingArticle ? 'Article Updated' : 'Article Published',
                    description: `"${articleForm.question}" saved successfully.`,
                    type: 'success',
                });
                setArticleModalOpen(false);
                fetchKnowledgeBase();
            }
        } catch (err) {
            toaster.create({
                title: 'Save Failed',
                description: err?.response?.data?.message || 'Unable to save article.',
                type: 'error',
            });
        } finally {
            setSavingArticle(false);
        }
    };

    const handleToggleFeatured = async (article) => {
        try {
            const res = await adminApi.saveKnowledgeBase({
                question: article.question,
                slug: article.slug,
                kb_category_id: article.kb_category_id,
                category: article.category,
                summary: article.summary,
                answer: article.answer,
                keywords: article.keywords,
                status: article.status,
                is_featured: !article.is_featured,
                read_time_minutes: article.read_time_minutes || 2,
            }, article.id);
            if (res?.success) {
                toaster.create({
                    title: !article.is_featured ? 'Marked as Featured Article' : 'Removed from Featured',
                    type: 'success',
                });
                fetchKnowledgeBase();
            }
        } catch (err) {
            toaster.create({ title: 'Update Failed', type: 'error' });
        }
    };

    const handleDeleteArticle = async (article) => {
        if (!window.confirm(`Delete article "${article.question}"?`)) return;
        try {
            const res = await adminApi.deleteKnowledgeBase(article.id);
            if (res?.success) {
                toaster.create({ title: 'Article Deleted', type: 'info' });
                fetchKnowledgeBase();
            }
        } catch (err) {
            toaster.create({ title: 'Delete Failed', type: 'error' });
        }
    };

    const insertHtmlSnippet = (before, after = '') => {
        const el = contentRef.current;
        const val = articleForm.answer || '';
        if (!el) {
            setArticleForm((p) => ({ ...p, answer: `${val}${before}${after}` }));
            return;
        }
        const start = el.selectionStart || 0;
        const end = el.selectionEnd || 0;
        const selected = val.slice(start, end) || 'Text';
        const next = `${val.slice(0, start)}${before}${selected}${after}${val.slice(end)}`;
        setArticleForm((p) => ({ ...p, answer: next }));
    };

    const openMediaVaultPicker = async () => {
        setMediaPickerOpen(true);
        setLoadingMedia(true);
        try {
            const res = await adminApi.getMedia({ per_page: 24 });
            setMediaItems(Array.isArray(res?.items) ? res.items : []);
        } catch (err) {
            setMediaItems([]);
        } finally {
            setLoadingMedia(false);
        }
    };

    const openCreateCategory = () => {
        setEditingCategory(null);
        setCatForm({ name: '', slug: '', description: '', icon: 'folder', is_active: true });
        setCategoryModalOpen(true);
    };

    const openEditCategory = (cat) => {
        setEditingCategory(cat);
        setCatForm({
            name: cat.name || '',
            slug: cat.slug || '',
            description: cat.description || '',
            icon: cat.icon || 'folder',
            is_active: cat.is_active !== false,
        });
        setCategoryModalOpen(true);
    };

    const handleSaveCategory = async (e) => {
        e.preventDefault();
        if (!catForm.name.trim()) return;
        setSavingCategory(true);
        try {
            const res = editingCategory
                ? await adminApi.updateKbCategory(editingCategory.id, catForm)
                : await adminApi.createKbCategory(catForm);
            if (res?.success) {
                toaster.create({ title: editingCategory ? 'Category Updated' : 'Category Created', type: 'success' });
                setCategoryModalOpen(false);
                fetchKnowledgeBase();
            }
        } catch (err) {
            toaster.create({
                title: 'Category Save Failed',
                description: err?.response?.data?.message || 'Unable to save category.',
                type: 'error',
            });
        } finally {
            setSavingCategory(false);
        }
    };

    const confirmDeleteCategory = async () => {
        if (!deleteCatTarget) return;
        setSavingCategory(true);
        try {
            const res = await adminApi.deleteKbCategory(
                deleteCatTarget.id,
                reassignCatId ? Number(reassignCatId) : null
            );
            if (res?.success) {
                toaster.create({ title: 'Category Removed & Articles Reassigned', type: 'info' });
                setDeleteCatTarget(null);
                if (String(selectedCategoryId) === String(deleteCatTarget.id)) {
                    setSelectedCategoryId('all');
                }
                fetchKnowledgeBase();
            }
        } catch (err) {
            toaster.create({ title: 'Delete Failed', type: 'error' });
        } finally {
            setSavingCategory(false);
        }
    };

    const featuredArticles = articles.filter((a) => a.is_featured).slice(0, showAllDirectory ? 6 : 3);
    const totalArticlesCount = stats.total || categories.reduce((sum, c) => sum + Number(c.articles_count || 0), 0);

    return (
        <VStack align="stretch" gap={5}>
            {/* Approved Diagonal Facet Blue Knowledge Base Banner */}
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
                {/* Crisp geometric diagonal facets matching approved KB banner */}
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
                            <BookOpenIcon size={26} color="#FFFFFF" />
                        </Flex>
                        <Box>
                            <Text fontSize={{ base: 'xl', md: '2xl' }} fontWeight="900" letterSpacing="-0.02em">
                                Knowledge Base
                            </Text>
                            <Text fontSize={{ base: 'xs', md: 'sm' }} color="whiteAlpha.900" fontWeight="500" mt={0.5}>
                                Find answers to common questions and get instant help.
                            </Text>
                        </Box>
                    </HStack>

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
                        onClick={openCreateArticle}
                    >
                        Add Article
                    </Button>
                </Flex>
            </Box>

            {/* Full-Width Search Input */}
            <Box
                bg="white"
                borderRadius="xl"
                borderWidth="1px"
                borderColor="#E5EAF2"
                px={4}
                h="46px"
                display="flex"
                alignItems="center"
                gap={3}
                boxShadow="0 1px 4px rgba(15, 23, 42, 0.03)"
            >
                <SearchIcon size={17} color="#667085" />
                <Input
                    border="none"
                    _focus={{ boxShadow: 'none' }}
                    fontSize="sm"
                    placeholder="Search knowledge base articles..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                />
                {search && (
                    <Button size="xs" variant="ghost" onClick={() => setSearch('')} aria-label="Clear search">
                        <CloseIcon size={13} />
                    </Button>
                )}
            </Box>

            {/* Horizontal Category Filter Pills */}
            <Flex gap={2} flexWrap="wrap" align="center">
                <Button
                    size="sm"
                    h="34px"
                    px={3.5}
                    borderRadius="full"
                    bg={selectedCategoryId === 'all' ? '#071B3A' : 'white'}
                    color={selectedCategoryId === 'all' ? 'white' : '#344054'}
                    borderWidth="1px"
                    borderColor={selectedCategoryId === 'all' ? '#071B3A' : '#E2E8F0'}
                    fontSize="xs"
                    fontWeight="800"
                    _hover={{ bg: selectedCategoryId === 'all' ? '#0B2447' : '#F8FAFC' }}
                    onClick={() => setSelectedCategoryId('all')}
                >
                    <HStack gap={2}>
                        <Text>All Articles</Text>
                        <Box
                            px={1.5}
                            py="1px"
                            borderRadius="full"
                            fontSize="10.5px"
                            bg={selectedCategoryId === 'all' ? 'rgba(255,255,255,0.22)' : '#F2F4F7'}
                            color={selectedCategoryId === 'all' ? 'white' : '#475467'}
                        >
                            {totalArticlesCount}
                        </Box>
                    </HStack>
                </Button>

                {categories.map((cat) => {
                    const active = String(selectedCategoryId) === String(cat.id);
                    return (
                        <Button
                            key={cat.id}
                            size="sm"
                            h="34px"
                            px={3.5}
                            borderRadius="full"
                            bg={active ? '#071B3A' : 'white'}
                            color={active ? 'white' : '#344054'}
                            borderWidth="1px"
                            borderColor={active ? '#071B3A' : '#E2E8F0'}
                            fontSize="xs"
                            fontWeight="700"
                            _hover={{ bg: active ? '#0B2447' : '#F8FAFC' }}
                            onClick={() => setSelectedCategoryId(String(cat.id))}
                        >
                            <HStack gap={2}>
                                <Text>{cat.name}</Text>
                                <Box
                                    px={1.5}
                                    py="1px"
                                    borderRadius="full"
                                    fontSize="10.5px"
                                    bg={active ? 'rgba(255,255,255,0.22)' : '#F2F4F7'}
                                    color={active ? 'white' : '#475467'}
                                >
                                    {cat.articles_count || 0}
                                </Box>
                            </HStack>
                        </Button>
                    );
                })}
            </Flex>

            {/* Main Two-Column Content Grid */}
            <Grid templateColumns={{ base: '1fr', lg: '250px minmax(0, 1fr)' }} gap={5} alignItems="start">
                {/* Left Categories Panel */}
                <Box
                    bg="white"
                    borderRadius="2xl"
                    borderWidth="1px"
                    borderColor="#E5EAF2"
                    p={4}
                    boxShadow="0 2px 8px rgba(15, 23, 42, 0.03)"
                >
                    <Flex justify="space-between" align="center" mb={3}>
                        <Text fontSize="sm" fontWeight="900" color="#101828">Categories</Text>
                        <Button
                            size="xs"
                            variant="ghost"
                            color="#155EEF"
                            fontWeight="800"
                            leftIcon={<PlusIcon size={12} />}
                            onClick={openCreateCategory}
                        >
                            Add
                        </Button>
                    </Flex>

                    <VStack align="stretch" gap={1}>
                        <Flex
                            as="button"
                            type="button"
                            align="center"
                            justify="space-between"
                            px={3}
                            py={2.5}
                            borderRadius="xl"
                            bg={selectedCategoryId === 'all' ? '#EFF6FF' : 'transparent'}
                            color={selectedCategoryId === 'all' ? '#155EEF' : '#344054'}
                            fontWeight={selectedCategoryId === 'all' ? '800' : '600'}
                            fontSize="xs"
                            _hover={{ bg: selectedCategoryId === 'all' ? '#EFF6FF' : '#F8FAFC' }}
                            onClick={() => setSelectedCategoryId('all')}
                        >
                            <HStack gap={2.5}>
                                <BookOpenIcon size={15} color={selectedCategoryId === 'all' ? '#155EEF' : '#667085'} />
                                <Text>All Categories</Text>
                            </HStack>
                            <Text fontWeight="800">{totalArticlesCount}</Text>
                        </Flex>

                        {categories.map((cat) => {
                            const active = String(selectedCategoryId) === String(cat.id);
                            return (
                                <Flex
                                    key={cat.id}
                                    align="center"
                                    justify="space-between"
                                    px={3}
                                    py={2}
                                    borderRadius="xl"
                                    bg={active ? '#EFF6FF' : 'transparent'}
                                    _hover={{ bg: active ? '#EFF6FF' : '#F8FAFC' }}
                                    role="group"
                                >
                                    <Flex
                                        as="button"
                                        type="button"
                                        flex={1}
                                        align="center"
                                        gap={2.5}
                                        textAlign="left"
                                        color={active ? '#155EEF' : '#344054'}
                                        fontWeight={active ? '800' : '600'}
                                        fontSize="xs"
                                        onClick={() => setSelectedCategoryId(String(cat.id))}
                                    >
                                        {getCategoryIcon(cat.icon || cat.slug, active ? '#155EEF' : '#667085', 15)}
                                        <Text noOfLines={1}>{cat.name}</Text>
                                    </Flex>

                                    <HStack gap={1}>
                                        <Button
                                            size="xs"
                                            variant="ghost"
                                            h="22px"
                                            w="22px"
                                            p={0}
                                            color="#667085"
                                            onClick={() => openEditCategory(cat)}
                                            aria-label={`Edit ${cat.name}`}
                                        >
                                            <EditIcon size={11} />
                                        </Button>
                                        {categories.length > 1 && (
                                            <Button
                                                size="xs"
                                                variant="ghost"
                                                h="22px"
                                                w="22px"
                                                p={0}
                                                color="#98A2B3"
                                                _hover={{ color: '#F04438' }}
                                                onClick={() => {
                                                    const fallback = categories.find((c) => c.id !== cat.id);
                                                    setReassignCatId(fallback ? String(fallback.id) : '');
                                                    setDeleteCatTarget(cat);
                                                }}
                                                aria-label={`Delete ${cat.name}`}
                                            >
                                                <TrashIcon size={11} />
                                            </Button>
                                        )}
                                        <Text fontSize="xs" fontWeight="700" color={active ? '#155EEF' : '#667085'} minW="18px" textAlign="right">
                                            {cat.articles_count || 0}
                                        </Text>
                                    </HStack>
                                </Flex>
                            );
                        })}
                    </VStack>
                </Box>

                {/* Right Articles & Featured Section */}
                <VStack align="stretch" gap={5}>
                    {/* Featured Articles */}
                    <Box
                        bg="white"
                        borderRadius="2xl"
                        borderWidth="1px"
                        borderColor="#E5EAF2"
                        p={5}
                        boxShadow="0 2px 8px rgba(15, 23, 42, 0.03)"
                    >
                        <Flex justify="space-between" align="center" mb={4}>
                            <HStack gap={2}>
                                <StarIcon size={17} color="#F79009" fill="#F79009" />
                                <Text fontSize="md" fontWeight="900" color="#101828">Featured Articles</Text>
                            </HStack>
                            <Button
                                size="xs"
                                variant="ghost"
                                color="#155EEF"
                                fontWeight="800"
                                rightIcon={<ChevronRightIcon size={13} />}
                                onClick={() => {
                                    setSelectedCategoryId('all');
                                    setStatusFilter('all');
                                    setShowAllDirectory(true);
                                }}
                            >
                                View All
                            </Button>
                        </Flex>

                        {loading ? (
                            <Flex justify="center" py={8}><Spinner color="#155EEF" /></Flex>
                        ) : featuredArticles.length === 0 ? (
                            <Box py={6} textAlign="center" color="#667085">
                                <Text fontSize="xs">No featured articles selected in this filter. Star any article below to feature it here.</Text>
                            </Box>
                        ) : (
                            <Grid templateColumns={{ base: '1fr', md: 'repeat(3, 1fr)' }} gap={4}>
                                {featuredArticles.map((art) => (
                                    <Box
                                        key={art.id}
                                        borderRadius="2xl"
                                        borderWidth="1px"
                                        borderColor="#E5EAF2"
                                        p={4}
                                        bg="#FFFFFF"
                                        display="flex"
                                        flexDirection="column"
                                        justifyContent="space-between"
                                        transition="all 0.16s ease"
                                        _hover={{ borderColor: '#B2DDFF', boxShadow: '0 8px 20px rgba(21, 94, 239, 0.08)' }}
                                    >
                                        <Box>
                                            <Flex justify="space-between" align="flex-start" mb={3}>
                                                <Flex
                                                    w="40px"
                                                    h="40px"
                                                    borderRadius="xl"
                                                    bg="#EFF6FF"
                                                    align="center"
                                                    justify="center"
                                                >
                                                    {getCategoryIcon(art.kb_category?.icon || art.category, '#155EEF', 20)}
                                                </Flex>
                                                <Badge bg="#EFF6FF" color="#155EEF" borderRadius="full" fontSize="10px" px={2} fontWeight="800">
                                                    {art.kb_category?.name || art.category || 'Guide'}
                                                </Badge>
                                            </Flex>
                                            <Text fontSize="sm" fontWeight="900" color="#101828" mb={1.5} noOfLines={2}>
                                                {art.question}
                                            </Text>
                                            <Text fontSize="xs" color="#667085" noOfLines={2} lineHeight="1.5">
                                                {art.excerpt || art.summary || stripHtml(art.answer)}
                                            </Text>
                                        </Box>

                                        <Flex justify="space-between" align="center" mt={4} pt={3} borderTopWidth="1px" borderColor="#F2F4F7">
                                            <HStack gap={3} fontSize="11px" color="#667085" fontWeight="600">
                                                <Text>{art.read_time_minutes || 2} min read</Text>
                                                <HStack gap={1}>
                                                    <EyeIcon size={12} />
                                                    <Text>{Number(art.views_count || 0).toLocaleString()}</Text>
                                                </HStack>
                                            </HStack>
                                            <Button
                                                size="xs"
                                                variant="outline"
                                                borderColor="#D0D5DD"
                                                color="#155EEF"
                                                borderRadius="lg"
                                                fontWeight="800"
                                                onClick={() => setPreviewArticle(art)}
                                            >
                                                View Article →
                                            </Button>
                                        </Flex>
                                    </Box>
                                ))}
                            </Grid>
                        )}
                    </Box>

                    {/* Complete Articles Directory & Analytics Table */}
                    <Box
                        bg="white"
                        borderRadius="2xl"
                        borderWidth="1px"
                        borderColor="#E5EAF2"
                        p={5}
                        boxShadow="0 2px 8px rgba(15, 23, 42, 0.03)"
                    >
                        <Flex justify="space-between" align="center" mb={4} flexWrap="wrap" gap={3}>
                            <Box>
                                <Text fontSize="md" fontWeight="900" color="#101828">
                                    Help Center Articles ({articles.length})
                                </Text>
                                <Text fontSize="xs" color="#667085">
                                    Create, organize, preview and monitor helpfulness metrics across user Help Center and AI assistant.
                                </Text>
                            </Box>
                            <HStack gap={2}>
                                <select
                                    value={statusFilter}
                                    onChange={(e) => setStatusFilter(e.target.value)}
                                    style={{
                                        height: '34px',
                                        borderRadius: '10px',
                                        border: '1px solid #D0D5DD',
                                        padding: '0 10px',
                                        fontSize: '12px',
                                        fontWeight: 700,
                                        background: 'white',
                                    }}
                                >
                                    <option value="all">All Statuses</option>
                                    <option value="Active">Published (Active)</option>
                                    <option value="Draft">Draft</option>
                                    <option value="Inactive">Inactive</option>
                                </select>
                            </HStack>
                        </Flex>

                        {loading ? (
                            <Flex justify="center" py={10}><Spinner color="#155EEF" /></Flex>
                        ) : articles.length === 0 ? (
                            <Flex direction="column" align="center" py={10} gap={2} color="#667085">
                                <BookOpenIcon size={28} />
                                <Text fontSize="sm" fontWeight="800" color="#101828">No articles match your criteria</Text>
                                <Button size="xs" bg="#155EEF" color="white" onClick={openCreateArticle}>+ Create First Article</Button>
                            </Flex>
                        ) : (
                            <VStack align="stretch" gap={2.5}>
                                {articles.map((art) => (
                                    <Flex
                                        key={art.id}
                                        p={3.5}
                                        borderRadius="xl"
                                        borderWidth="1px"
                                        borderColor="#E5EAF2"
                                        justify="space-between"
                                        align={{ base: 'flex-start', md: 'center' }}
                                        direction={{ base: 'column', md: 'row' }}
                                        gap={3}
                                        _hover={{ bg: '#F8FAFC' }}
                                    >
                                        <HStack gap={3} minW={0} flex={1}>
                                            <Flex
                                                w="38px"
                                                h="38px"
                                                borderRadius="xl"
                                                bg="#EFF6FF"
                                                align="center"
                                                justify="center"
                                                flexShrink={0}
                                            >
                                                {getCategoryIcon(art.kb_category?.icon || art.category, '#155EEF', 18)}
                                            </Flex>
                                            <Box minW={0}>
                                                <HStack gap={2} flexWrap="wrap">
                                                    <Text fontSize="sm" fontWeight="800" color="#101828" noOfLines={1}>
                                                        {art.question}
                                                    </Text>
                                                    <StatusPill
                                                        status={art.status}
                                                        label={art.status === 'Active' ? 'Published' : art.status}
                                                    />
                                                    {art.is_featured && (
                                                        <Badge bg="#FFFAEB" color="#B54708" borderRadius="full" fontSize="10px" px={2}>
                                                            Featured
                                                        </Badge>
                                                    )}
                                                </HStack>
                                                <HStack gap={3} fontSize="11px" color="#667085" mt={0.5} flexWrap="wrap">
                                                    <Text fontWeight="700">{art.kb_category?.name || art.category}</Text>
                                                    <Text>• {art.read_time_minutes || 2} min read</Text>
                                                    <HStack gap={1}><EyeIcon size={11} /><Text>{art.views_count || 0}</Text></HStack>
                                                    <HStack gap={1}><ThumbsUpIcon size={11} color="#12B76A" /><Text>{art.helpful_count || 0}</Text></HStack>
                                                    <HStack gap={1}><ThumbsDownIcon size={11} color="#F04438" /><Text>{art.not_helpful_count || 0}</Text></HStack>
                                                </HStack>
                                            </Box>
                                        </HStack>

                                        <HStack gap={1.5} flexShrink={0}>
                                            <Button
                                                size="xs"
                                                variant="ghost"
                                                color={art.is_featured ? '#F79009' : '#98A2B3'}
                                                onClick={() => handleToggleFeatured(art)}
                                                title={art.is_featured ? 'Unfeature' : 'Feature Article'}
                                            >
                                                <StarIcon size={14} fill={art.is_featured ? '#F79009' : 'none'} />
                                            </Button>
                                            <Button
                                                size="xs"
                                                variant="outline"
                                                borderColor="#D0D5DD"
                                                onClick={() => setPreviewArticle(art)}
                                                leftIcon={<EyeIcon size={12} />}
                                            >
                                                Preview
                                            </Button>
                                            <Button
                                                size="xs"
                                                variant="outline"
                                                borderColor="#D0D5DD"
                                                onClick={() => openEditArticle(art)}
                                                leftIcon={<EditIcon size={12} />}
                                            >
                                                Edit
                                            </Button>
                                            <Button
                                                size="xs"
                                                variant="ghost"
                                                color="#F04438"
                                                onClick={() => handleDeleteArticle(art)}
                                                aria-label="Delete article"
                                            >
                                                <TrashIcon size={13} />
                                            </Button>
                                        </HStack>
                                    </Flex>
                                ))}
                            </VStack>
                        )}
                    </Box>
                </VStack>
            </Grid>

            {/* Add / Edit Article Modal */}
            {articleModalOpen && (
                <Box position="fixed" inset={0} bg="rgba(15, 23, 42, 0.55)" backdropFilter="blur(3px)" zIndex={1400} display="flex" alignItems="center" justifyContent="center" p={4}>
                    <Box bg="white" borderRadius="2xl" maxW="760px" w="100%" maxH="90vh" overflowY="auto" p={6} boxShadow="2xl">
                        <Flex justify="space-between" align="center" mb={4}>
                            <Text fontSize="lg" fontWeight="900" color="#101828">
                                {editingArticle ? 'Edit Knowledge Base Article' : 'Add Knowledge Base Article'}
                            </Text>
                            <Button size="xs" variant="ghost" onClick={() => setArticleModalOpen(false)}><CloseIcon size={15} /></Button>
                        </Flex>

                        <form onSubmit={handleSaveArticle}>
                            <VStack align="stretch" gap={4}>
                                <Grid templateColumns={{ base: '1fr', md: '2fr 1fr' }} gap={3}>
                                    <Box>
                                        <Text fontSize="xs" fontWeight="700" color="#344054" mb={1}>Article Title *</Text>
                                        <Input
                                            size="sm"
                                            borderRadius="xl"
                                            value={articleForm.question}
                                            onChange={(e) => {
                                                const val = e.target.value;
                                                setArticleForm((p) => ({
                                                    ...p,
                                                    question: val,
                                                    slug: slugTouched ? p.slug : slugify(val),
                                                }));
                                            }}
                                            placeholder="e.g. How to Deposit Funds?"
                                        />
                                    </Box>
                                    <Box>
                                        <Text fontSize="xs" fontWeight="700" color="#344054" mb={1}>URL Slug</Text>
                                        <Input
                                            size="sm"
                                            borderRadius="xl"
                                            value={articleForm.slug}
                                            onChange={(e) => {
                                                setSlugTouched(true);
                                                setArticleForm((p) => ({ ...p, slug: e.target.value }));
                                            }}
                                            placeholder="how-to-deposit-funds"
                                        />
                                    </Box>
                                </Grid>

                                <Grid templateColumns={{ base: '1fr', md: '1fr 1fr 1fr' }} gap={3}>
                                    <Box>
                                        <Text fontSize="xs" fontWeight="700" color="#344054" mb={1}>Category</Text>
                                        <select
                                            value={articleForm.kb_category_id}
                                            onChange={(e) => {
                                                const cat = categories.find((c) => String(c.id) === e.target.value);
                                                setArticleForm((p) => ({
                                                    ...p,
                                                    kb_category_id: e.target.value,
                                                    category: cat?.name || p.category,
                                                }));
                                            }}
                                            style={{
                                                width: '100%',
                                                height: '36px',
                                                borderRadius: '10px',
                                                border: '1px solid #D0D5DD',
                                                padding: '0 10px',
                                                fontSize: '13px',
                                                fontWeight: 600,
                                            }}
                                        >
                                            {categories.map((c) => (
                                                <option key={c.id} value={c.id}>{c.name}</option>
                                            ))}
                                        </select>
                                    </Box>

                                    <Box>
                                        <Text fontSize="xs" fontWeight="700" color="#344054" mb={1}>Publishing Status</Text>
                                        <select
                                            value={articleForm.status}
                                            onChange={(e) => setArticleForm((p) => ({ ...p, status: e.target.value }))}
                                            style={{
                                                width: '100%',
                                                height: '36px',
                                                borderRadius: '10px',
                                                border: '1px solid #D0D5DD',
                                                padding: '0 10px',
                                                fontSize: '13px',
                                                fontWeight: 600,
                                            }}
                                        >
                                            <option value="Active">Published (Visible to Users)</option>
                                            <option value="Draft">Draft (Admin Only)</option>
                                            <option value="Inactive">Inactive (Hidden)</option>
                                        </select>
                                    </Box>

                                    <Box>
                                        <Text fontSize="xs" fontWeight="700" color="#344054" mb={1}>Read Time (mins)</Text>
                                        <Input
                                            type="number"
                                            min={1}
                                            max={60}
                                            size="sm"
                                            borderRadius="xl"
                                            value={articleForm.read_time_minutes}
                                            onChange={(e) => setArticleForm((p) => ({ ...p, read_time_minutes: Number(e.target.value) || 2 }))}
                                        />
                                    </Box>
                                </Grid>

                                <Box>
                                    <Text fontSize="xs" fontWeight="700" color="#344054" mb={1}>Short Summary (Shown on Cards)</Text>
                                    <Input
                                        size="sm"
                                        borderRadius="xl"
                                        value={articleForm.summary}
                                        onChange={(e) => setArticleForm((p) => ({ ...p, summary: e.target.value }))}
                                        placeholder="Concise 1-2 line overview for search and category cards..."
                                    />
                                </Box>

                                <Box>
                                    <Flex justify="space-between" align="center" mb={1.5} flexWrap="wrap" gap={2}>
                                        <Text fontSize="xs" fontWeight="700" color="#344054">Article Body *</Text>
                                        <HStack gap={1} flexWrap="wrap">
                                            <Button type="button" size="xs" variant="outline" onClick={() => insertHtmlSnippet('<h3>', '</h3>')}>Heading</Button>
                                            <Button type="button" size="xs" variant="outline" onClick={() => insertHtmlSnippet('<strong>', '</strong>')}>Bold</Button>
                                            <Button type="button" size="xs" variant="outline" onClick={() => insertHtmlSnippet('<ul>\n  <li>', '</li>\n</ul>')}>List</Button>
                                            <Button type="button" size="xs" variant="outline" onClick={() => insertHtmlSnippet('<a href="https://" target="_blank">', '</a>')}>Link</Button>
                                            <Button
                                                type="button"
                                                size="xs"
                                                variant="outline"
                                                leftIcon={<ImageIcon size={12} />}
                                                onClick={openMediaVaultPicker}
                                            >
                                                Media Vault
                                            </Button>
                                        </HStack>
                                    </Flex>
                                    <Textarea
                                        ref={contentRef}
                                        rows={8}
                                        borderRadius="xl"
                                        fontSize="sm"
                                        value={articleForm.answer}
                                        onChange={(e) => setArticleForm((p) => ({ ...p, answer: e.target.value }))}
                                        placeholder="Write step-by-step instructions or clean HTML content..."
                                    />
                                </Box>

                                <Grid templateColumns={{ base: '1fr', md: '1fr auto' }} gap={3} alignItems="center">
                                    <Box>
                                        <Text fontSize="xs" fontWeight="700" color="#344054" mb={1}>Keywords / Search Tags</Text>
                                        <Input
                                            size="sm"
                                            borderRadius="xl"
                                            value={articleForm.keywords}
                                            onChange={(e) => setArticleForm((p) => ({ ...p, keywords: e.target.value }))}
                                            placeholder="deposit, bkash, wallet, escrow"
                                        />
                                    </Box>
                                    <Flex align="center" gap={2} pt={4}>
                                        <input
                                            id="kb_featured_chk"
                                            type="checkbox"
                                            checked={articleForm.is_featured}
                                            onChange={(e) => setArticleForm((p) => ({ ...p, is_featured: e.target.checked }))}
                                        />
                                        <label htmlFor="kb_featured_chk" style={{ fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}>
                                            Feature on Help Center Home
                                        </label>
                                    </Flex>
                                </Grid>

                                <Flex justify="flex-end" gap={2} pt={2}>
                                    <Button size="sm" variant="outline" onClick={() => setArticleModalOpen(false)}>Cancel</Button>
                                    <Button
                                        type="submit"
                                        size="sm"
                                        bg="#155EEF"
                                        color="white"
                                        _hover={{ bg: '#1D4ED8' }}
                                        isLoading={savingArticle}
                                    >
                                        {editingArticle ? 'Update Article' : 'Save & Publish'}
                                    </Button>
                                </Flex>
                            </VStack>
                        </form>
                    </Box>
                </Box>
            )}

            {/* Media Vault Picker inside Article Editor */}
            {mediaPickerOpen && (
                <Box position="fixed" inset={0} bg="rgba(15, 23, 42, 0.6)" zIndex={1500} display="flex" alignItems="center" justifyContent="center" p={4}>
                    <Box bg="white" borderRadius="2xl" maxW="640px" w="100%" maxH="80vh" overflowY="auto" p={5} boxShadow="2xl">
                        <Flex justify="space-between" align="center" mb={4}>
                            <Text fontSize="md" fontWeight="900" color="#101828">Insert Image from Media Vault</Text>
                            <Button size="xs" variant="ghost" onClick={() => setMediaPickerOpen(false)}><CloseIcon size={14} /></Button>
                        </Flex>
                        {loadingMedia ? (
                            <Flex justify="center" py={10}><Spinner color="#155EEF" /></Flex>
                        ) : mediaItems.length === 0 ? (
                            <Text fontSize="xs" color="#667085" textAlign="center" py={8}>No media assets found in Media Vault.</Text>
                        ) : (
                            <Grid templateColumns="repeat(3, 1fr)" gap={3}>
                                {mediaItems.map((m) => (
                                    <Box
                                        key={m.id}
                                        borderWidth="1px"
                                        borderColor="#E2E8F0"
                                        borderRadius="xl"
                                        overflow="hidden"
                                        cursor="pointer"
                                        _hover={{ borderColor: '#155EEF' }}
                                        onClick={() => {
                                            const imgUrl = m.url || m.file_url || `/storage/${m.path}`;
                                            insertHtmlSnippet(`<p><img src="${imgUrl}" alt="${m.title || 'Guide image'}" style="max-width:100%;border-radius:10px;" /></p>`, '');
                                            setMediaPickerOpen(false);
                                        }}
                                    >
                                        <img
                                            src={m.url || m.file_url || `/storage/${m.path}`}
                                            alt={m.title || 'Media'}
                                            style={{ width: '100%', height: '92px', objectFit: 'cover' }}
                                        />
                                        <Text fontSize="11px" fontWeight="700" p={2} noOfLines={1}>{m.title || m.original_name}</Text>
                                    </Box>
                                ))}
                            </Grid>
                        )}
                    </Box>
                </Box>
            )}

            {/* Preview Modal */}
            {previewArticle && (
                <Box position="fixed" inset={0} bg="rgba(15, 23, 42, 0.55)" backdropFilter="blur(3px)" zIndex={1400} display="flex" alignItems="center" justifyContent="center" p={4}>
                    <Box bg="white" borderRadius="2xl" maxW="720px" w="100%" maxH="88vh" overflowY="auto" p={6} boxShadow="2xl">
                        <Flex justify="space-between" align="flex-start" mb={4}>
                            <Box>
                                <HStack gap={2} mb={1}>
                                    <Badge bg="#EFF6FF" color="#155EEF" borderRadius="full" px={2.5}>{previewArticle.kb_category?.name || previewArticle.category}</Badge>
                                    <StatusPill status={previewArticle.status} label={previewArticle.status === 'Active' ? 'Published' : previewArticle.status} />
                                </HStack>
                                <Text fontSize="xl" fontWeight="900" color="#101828">{previewArticle.question}</Text>
                                <Text fontSize="xs" color="#667085" mt={1}>
                                    {previewArticle.read_time_minutes || 2} min read • {previewArticle.views_count || 0} views • Updated {formatDateTime(previewArticle.updated_at)}
                                </Text>
                            </Box>
                            <Button size="xs" variant="ghost" onClick={() => setPreviewArticle(null)}><CloseIcon size={15} /></Button>
                        </Flex>

                        <Box
                            p={4}
                            borderRadius="xl"
                            bg="#F8FAFC"
                            borderWidth="1px"
                            borderColor="#E5EAF2"
                            fontSize="sm"
                            color="#344054"
                            lineHeight="1.7"
                            dangerouslySetInnerHTML={{ __html: previewArticle.answer || '' }}
                        />

                        <Flex justify="flex-end" gap={2} mt={4}>
                            <Button size="sm" variant="outline" onClick={() => { openEditArticle(previewArticle); setPreviewArticle(null); }}>
                                Edit Article
                            </Button>
                            <Button size="sm" bg="#155EEF" color="white" onClick={() => setPreviewArticle(null)}>Close Preview</Button>
                        </Flex>
                    </Box>
                </Box>
            )}

            {/* Category Create / Edit Modal */}
            {categoryModalOpen && (
                <Box position="fixed" inset={0} bg="rgba(15, 23, 42, 0.55)" zIndex={1400} display="flex" alignItems="center" justifyContent="center" p={4}>
                    <Box bg="white" borderRadius="2xl" maxW="460px" w="100%" p={6} boxShadow="2xl">
                        <Flex justify="space-between" align="center" mb={4}>
                            <Text fontSize="md" fontWeight="900" color="#101828">
                                {editingCategory ? 'Edit Category' : 'Add Knowledge Base Category'}
                            </Text>
                            <Button size="xs" variant="ghost" onClick={() => setCategoryModalOpen(false)}><CloseIcon size={14} /></Button>
                        </Flex>
                        <form onSubmit={handleSaveCategory}>
                            <VStack align="stretch" gap={3}>
                                <Box>
                                    <Text fontSize="xs" fontWeight="700" mb={1}>Category Name *</Text>
                                    <Input
                                        size="sm"
                                        borderRadius="xl"
                                        value={catForm.name}
                                        onChange={(e) => setCatForm((p) => ({
                                            ...p,
                                            name: e.target.value,
                                            slug: editingCategory ? p.slug : slugify(e.target.value),
                                        }))}
                                    />
                                </Box>
                                <Box>
                                    <Text fontSize="xs" fontWeight="700" mb={1}>Icon Style</Text>
                                    <select
                                        value={catForm.icon}
                                        onChange={(e) => setCatForm((p) => ({ ...p, icon: e.target.value }))}
                                        style={{
                                            width: '100%',
                                            height: '36px',
                                            borderRadius: '10px',
                                            border: '1px solid #D0D5DD',
                                            padding: '0 10px',
                                            fontSize: '13px',
                                        }}
                                    >
                                        <option value="credit-card">Payments</option>
                                        <option value="wallet">Wallet</option>
                                        <option value="deals">Deals</option>
                                        <option value="user">Account</option>
                                        <option value="badge-check">Verification</option>
                                        <option value="shield">Security</option>
                                        <option value="withdrawal">Withdrawals</option>
                                        <option value="deposit">Deposits</option>
                                        <option value="folder">General Folder</option>
                                    </select>
                                </Box>
                                <Box>
                                    <Text fontSize="xs" fontWeight="700" mb={1}>Description</Text>
                                    <Input
                                        size="sm"
                                        borderRadius="xl"
                                        value={catForm.description}
                                        onChange={(e) => setCatForm((p) => ({ ...p, description: e.target.value }))}
                                    />
                                </Box>
                                <Flex justify="flex-end" gap={2} pt={2}>
                                    <Button size="sm" variant="outline" onClick={() => setCategoryModalOpen(false)}>Cancel</Button>
                                    <Button type="submit" size="sm" bg="#155EEF" color="white" isLoading={savingCategory}>
                                        Save Category
                                    </Button>
                                </Flex>
                            </VStack>
                        </form>
                    </Box>
                </Box>
            )}

            {/* Safe Category Delete + Reassign Modal */}
            {deleteCatTarget && (
                <Box position="fixed" inset={0} bg="rgba(15, 23, 42, 0.55)" zIndex={1400} display="flex" alignItems="center" justifyContent="center" p={4}>
                    <Box bg="white" borderRadius="2xl" maxW="460px" w="100%" p={6} boxShadow="2xl">
                        <Text fontSize="md" fontWeight="900" color="#101828" mb={2}>Delete Category &amp; Reassign Articles</Text>
                        <Text fontSize="xs" color="#475467" mb={4}>
                            Deleting <strong>{deleteCatTarget.name}</strong> safely moves all {deleteCatTarget.articles_count || 0} linked articles into the replacement category selected below.
                        </Text>
                        <Box mb={4}>
                            <Text fontSize="xs" fontWeight="700" mb={1}>Reassign Articles To</Text>
                            <select
                                value={reassignCatId}
                                onChange={(e) => setReassignCatId(e.target.value)}
                                style={{
                                    width: '100%',
                                    height: '36px',
                                    borderRadius: '10px',
                                    border: '1px solid #D0D5DD',
                                    padding: '0 10px',
                                    fontSize: '13px',
                                }}
                            >
                                {categories.filter((c) => c.id !== deleteCatTarget.id).map((c) => (
                                    <option key={c.id} value={c.id}>{c.name}</option>
                                ))}
                            </select>
                        </Box>
                        <Flex justify="flex-end" gap={2}>
                            <Button size="sm" variant="outline" onClick={() => setDeleteCatTarget(null)}>Cancel</Button>
                            <Button size="sm" bg="#F04438" color="white" isLoading={savingCategory} onClick={confirmDeleteCategory}>
                                Delete &amp; Reassign
                            </Button>
                        </Flex>
                    </Box>
                </Box>
            )}
        </VStack>
    );
};
