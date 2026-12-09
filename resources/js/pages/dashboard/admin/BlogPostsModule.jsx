import React, { useState, useEffect, useCallback } from 'react';
import {
    Box,
    Flex,
    HStack,
    VStack,
    Text,
    Button,
    Input,
    Badge,
    SimpleGrid,
    Spinner,
} from '@chakra-ui/react';
import adminApi from '../../../services/adminApi';
import { toaster } from '../../../components/feedback/toaster';
import { BlogEditorWorkspace } from './blog/BlogEditorWorkspace';
import {
    PlusIcon,
    SearchIcon,
    CheckCircleIcon,
    ClockIcon,
    FileIcon,
} from '../../../components/common/Icons';

const STATUS_STYLES = {
    published: { label: 'Published', bg: '#ECFDF3', color: '#067647', dot: '#12B76A' },
    draft: { label: 'Draft', bg: '#FFFAEB', color: '#B54708', dot: '#F79009' },
    pending_review: { label: 'Pending Review', bg: '#EEF2FF', color: '#3730A3', dot: '#4F46E5' },
    scheduled: { label: 'Scheduled', bg: '#F5F3FF', color: '#6941C6', dot: '#7C3AED' },
    archived: { label: 'Archived', bg: '#F2F4F7', color: '#344054', dot: '#667085' },
};

const EditorialBannerSvg = () => (
    <svg width="110" height="72" viewBox="0 0 110 72" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="8" y="8" width="56" height="56" rx="12" fill="rgba(255,255,255,0.18)" stroke="rgba(255,255,255,0.35)" />
        <rect x="18" y="20" width="34" height="5" rx="2.5" fill="#FFFFFF" fillOpacity="0.9" />
        <rect x="18" y="30" width="26" height="4" rx="2" fill="#BFDBFE" />
        <rect x="18" y="39" width="30" height="4" rx="2" fill="#BFDBFE" />
        <rect x="18" y="48" width="20" height="4" rx="2" fill="#93C5FD" />
        <g transform="translate(56, 22) rotate(-18)">
            <rect x="0" y="0" width="12" height="36" rx="3" fill="#38BDF8" />
            <polygon points="0,36 12,36 6,46" fill="#E0F2FE" />
        </g>
    </svg>
);

export const BlogPostsModule = () => {
    const [mode, setMode] = useState('list'); // 'list' | 'editor'
    const [editingPost, setEditingPost] = useState(null);

    const [posts, setPosts] = useState([]);
    const [stats, setStats] = useState({ total: 0, published: 0, draft: 0, scheduled: 0, archived: 0 });
    const [categories, setCategories] = useState([]);
    const [authors, setAuthors] = useState([]);
    const [canDelete, setCanDelete] = useState(false);
    const [pagination, setPagination] = useState({ total: 0, current_page: 1, last_page: 1, from: 0, to: 0 });

    const [search, setSearch] = useState('');
    const [category, setCategory] = useState('all');
    const [status, setStatus] = useState('all');
    const [authorId, setAuthorId] = useState('all');
    const [sort, setSort] = useState('latest');
    const [viewMode, setViewMode] = useState('list'); // 'list' | 'grid'
    const [page, setPage] = useState(1);

    const [selectedIds, setSelectedIds] = useState([]);
    const [bulkCategory, setBulkCategory] = useState('');
    const [loading, setLoading] = useState(true);

    const fetchPosts = useCallback(async () => {
        setLoading(true);
        try {
            const res = await adminApi.getBlogPosts({
                search: search.trim() || undefined,
                category: category !== 'all' ? category : undefined,
                status: status !== 'all' ? status : undefined,
                author_id: authorId !== 'all' ? authorId : undefined,
                sort,
                page,
                per_page: 8,
            });
            if (res?.success) {
                setPosts(res.posts || []);
                setStats(res.stats || { total: 0, published: 0, draft: 0, scheduled: 0, archived: 0 });
                setCategories(res.categories || []);
                setAuthors(res.authors || []);
                setCanDelete(Boolean(res.can_delete));
                setPagination(res.pagination || { total: 0, current_page: 1, last_page: 1, from: 0, to: 0 });
            }
        } catch (err) {
            console.error('Failed to load blog posts:', err);
        } finally {
            setLoading(false);
        }
    }, [search, category, status, authorId, sort, page]);

    useEffect(() => {
        if (mode === 'list') {
            fetchPosts();
        }
    }, [mode, fetchPosts]);

    const handleOpenCreate = () => {
        setEditingPost(null);
        setMode('editor');
    };

    const handleOpenEdit = async (post) => {
        try {
            const res = await adminApi.getBlogPost(post.id);
            setEditingPost(res?.post || post);
            setMode('editor');
        } catch (_) {
            setEditingPost(post);
            setMode('editor');
        }
    };

    const handleDuplicate = async (post) => {
        try {
            const res = await adminApi.duplicateBlogPost(post.id);
            if (res?.success) {
                toaster.create({ title: 'Post Duplicated', description: 'Created an editable draft copy.', type: 'success' });
                fetchPosts();
            }
        } catch (err) {
            toaster.create({ title: 'Duplicate Failed', description: err.response?.data?.message || 'Error duplicating post.', type: 'error' });
        }
    };

    const handleDelete = async (post) => {
        if (!window.confirm(`Permanently delete "${post.title}"?`)) return;
        try {
            await adminApi.deleteBlogPost(post.id);
            setSelectedIds((prev) => prev.filter((id) => id !== post.id));
            toaster.create({ title: 'Post Deleted', description: `"${post.title}" removed.`, type: 'success' });
            fetchPosts();
        } catch (err) {
            toaster.create({ title: 'Delete Failed', description: err.response?.data?.message || 'Unable to delete.', type: 'error' });
        }
    };

    const handleBulkAction = async (action) => {
        if (selectedIds.length === 0) return;
        if (action === 'delete' && !window.confirm(`Permanently delete ${selectedIds.length} selected posts?`)) {
            return;
        }
        try {
            await adminApi.bulkBlogAction({
                action,
                ids: selectedIds,
                category: action === 'category' ? bulkCategory : undefined,
            });
            toaster.create({ title: 'Bulk Action Complete', description: `Applied '${action}' to ${selectedIds.length} posts.`, type: 'success' });
            setSelectedIds([]);
            fetchPosts();
        } catch (err) {
            toaster.create({ title: 'Bulk Action Failed', description: err.response?.data?.message || 'Action failed.', type: 'error' });
        }
    };

    const toggleSelectAll = () => {
        if (selectedIds.length === posts.length) {
            setSelectedIds([]);
        } else {
            setSelectedIds(posts.map((p) => p.id));
        }
    };

    const toggleSelectOne = (id) => {
        setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };

    if (mode === 'editor') {
        return (
            <BlogEditorWorkspace
                initialPost={editingPost}
                categories={categories}
                onBack={() => {
                    setMode('list');
                    fetchPosts();
                }}
                onSaved={() => {
                    // keep editor open on autosave/manual save
                }}
            />
        );
    }

    const statusTabs = [
        { key: 'all', label: `All (${stats.total})` },
        { key: 'published', label: `Published (${stats.published})`, dot: '#12B76A' },
        { key: 'draft', label: `Draft (${stats.draft})`, dot: '#F79009' },
        { key: 'pending_review', label: `Pending Review (${stats.pending_review || 0})`, dot: '#4F46E5' },
        { key: 'scheduled', label: `Scheduled (${stats.scheduled})`, dot: '#7C3AED' },
        { key: 'archived', label: `Archived (${stats.archived})`, dot: '#667085' },
    ];

    return (
        <VStack align="stretch" gap={5} pb={10}>
            {/* Hero Banner */}
            <Flex
                borderRadius="2xl"
                bg="linear-gradient(120deg, #155EEF 0%, #2563EB 55%, #4F46E5 100%)"
                color="white"
                px={{ base: 5, md: 7 }}
                py={{ base: 5, md: 6 }}
                justify="space-between"
                align={{ base: 'flex-start', md: 'center' }}
                direction={{ base: 'column', md: 'row' }}
                gap={4}
                boxShadow="0 12px 30px rgba(21, 94, 239, 0.22)"
            >
                <HStack gap={4} align="center">
                    <Box display={{ base: 'none', sm: 'block' }} flexShrink={0}>
                        <EditorialBannerSvg />
                    </Box>
                    <Box>
                        <Text as="h1" fontSize={{ base: 'xl', md: '2xl' }} fontWeight="900" letterSpacing="-0.02em">
                            Blog Management
                        </Text>
                        <Text fontSize="sm" color="whiteAlpha.900" mt={0.5}>
                            Create, manage and organize your blog posts for better engagement and SEO.
                        </Text>
                    </Box>
                </HStack>

                <Button
                    size="sm"
                    h="40px"
                    px={5}
                    borderRadius="xl"
                    bg="white"
                    color="#155EEF"
                    fontWeight="800"
                    _hover={{ bg: '#EFF6FF' }}
                    onClick={handleOpenCreate}
                    data-testid="blog-create-post-btn"
                >
                    <PlusIcon size={15} style={{ marginRight: '6px' }} />
                    Create New Post
                </Button>
            </Flex>

            {/* Filter & Listing Workspace Card */}
            <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={{ base: 4, md: 6 }}>
                {/* Top Row: Title + Search + Filters */}
                <Flex justify="space-between" align={{ base: 'stretch', xl: 'center' }} direction={{ base: 'column', xl: 'row' }} gap={3} mb={4}>
                    <HStack gap={2.5}>
                        <Flex w={9} h={9} borderRadius="xl" bg="#EFF6FF" align="center" justify="center">
                            <FileIcon size={18} color="#155EEF" />
                        </Flex>
                        <Text fontSize="md" fontWeight="800" color="#101828">
                            All Blog Posts
                        </Text>
                    </HStack>

                    <HStack gap={2} flexWrap="wrap">
                        <Box position="relative" w={{ base: '100%', sm: '230px' }}>
                            <Input
                                size="sm"
                                h="36px"
                                borderRadius="xl"
                                placeholder="Search blogs by title, excerpt..."
                                value={search}
                                onChange={(e) => {
                                    setSearch(e.target.value);
                                    setPage(1);
                                }}
                            />
                        </Box>

                        <Box
                            as="select"
                            h="36px"
                            px={3}
                            borderRadius="xl"
                            borderWidth="1px"
                            borderColor="#E5EAF2"
                            bg="white"
                            fontSize="xs"
                            fontWeight="600"
                            value={category}
                            onChange={(e) => { setCategory(e.target.value); setPage(1); }}
                        >
                            <option value="all">All Categories</option>
                            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                        </Box>

                        <Box
                            as="select"
                            h="36px"
                            px={3}
                            borderRadius="xl"
                            borderWidth="1px"
                            borderColor="#E5EAF2"
                            bg="white"
                            fontSize="xs"
                            fontWeight="600"
                            value={authorId}
                            onChange={(e) => { setAuthorId(e.target.value); setPage(1); }}
                        >
                            <option value="all">All Authors</option>
                            {authors.map((a) => <option key={a.id} value={a.id}>{a.display_name || a.name}</option>)}
                        </Box>

                        <Box
                            as="select"
                            h="36px"
                            px={3}
                            borderRadius="xl"
                            borderWidth="1px"
                            borderColor="#E5EAF2"
                            bg="white"
                            fontSize="xs"
                            fontWeight="600"
                            value={sort}
                            onChange={(e) => { setSort(e.target.value); setPage(1); }}
                        >
                            <option value="latest">Sort: Latest First</option>
                            <option value="oldest">Oldest First</option>
                            <option value="updated">Recently Updated</option>
                            <option value="title_asc">Alphabetical</option>
                            <option value="views">Most Viewed</option>
                        </Box>
                    </HStack>
                </Flex>

                {/* Status Filter Pills + Grid/List Switch */}
                <Flex justify="space-between" align="center" gap={3} mb={4} flexWrap="wrap">
                    <HStack gap={2} flexWrap="wrap">
                        {statusTabs.map((tab) => {
                            const active = status === tab.key;
                            return (
                                <Button
                                    key={tab.key}
                                    size="xs"
                                    h="32px"
                                    px={3}
                                    borderRadius="full"
                                    bg={active ? '#155EEF' : '#F8FAFC'}
                                    color={active ? 'white' : '#344054'}
                                    borderWidth="1px"
                                    borderColor={active ? '#155EEF' : '#E5EAF2'}
                                    fontWeight="700"
                                    _hover={{ bg: active ? '#155EEF' : '#EFF6FF' }}
                                    onClick={() => { setStatus(tab.key); setPage(1); }}
                                >
                                    {tab.dot && (
                                        <Box w={2} h={2} borderRadius="full" bg={active ? 'white' : tab.dot} mr={1.5} />
                                    )}
                                    {tab.label}
                                </Button>
                            );
                        })}
                    </HStack>

                    <HStack gap={1.5}>
                        <Button
                            size="xs"
                            variant={viewMode === 'grid' ? 'solid' : 'outline'}
                            bg={viewMode === 'grid' ? '#155EEF' : 'white'}
                            color={viewMode === 'grid' ? 'white' : '#475467'}
                            borderRadius="lg"
                            onClick={() => setViewMode('grid')}
                        >
                            Grid View
                        </Button>
                        <Button
                            size="xs"
                            variant={viewMode === 'list' ? 'solid' : 'outline'}
                            bg={viewMode === 'list' ? '#155EEF' : 'white'}
                            color={viewMode === 'list' ? 'white' : '#475467'}
                            borderRadius="lg"
                            onClick={() => setViewMode('list')}
                        >
                            List View
                        </Button>
                    </HStack>
                </Flex>

                {/* Bulk Selection Toolbar */}
                {selectedIds.length > 0 && (
                    <Flex
                        mb={4}
                        px={4}
                        py={2.5}
                        borderRadius="xl"
                        bg="#EFF6FF"
                        borderWidth="1px"
                        borderColor="#B2DDFF"
                        justify="space-between"
                        align="center"
                        flexWrap="wrap"
                        gap={2}
                    >
                        <Text fontSize="xs" fontWeight="800" color="#155EEF">
                            {selectedIds.length} post{selectedIds.length === 1 ? '' : 's'} selected
                        </Text>
                        <HStack gap={2} flexWrap="wrap">
                            <Button size="xs" bg="#12B76A" color="white" borderRadius="lg" onClick={() => handleBulkAction('publish')}>
                                Publish
                            </Button>
                            <Button size="xs" bg="#F79009" color="white" borderRadius="lg" onClick={() => handleBulkAction('draft')}>
                                Move to Draft
                            </Button>
                            <Button size="xs" variant="outline" bg="white" borderRadius="lg" onClick={() => handleBulkAction('archive')}>
                                Archive
                            </Button>
                            <Input
                                size="xs"
                                w="130px"
                                bg="white"
                                borderRadius="lg"
                                placeholder="Category name..."
                                value={bulkCategory}
                                onChange={(e) => setBulkCategory(e.target.value)}
                            />
                            <Button size="xs" variant="outline" bg="white" borderRadius="lg" onClick={() => handleBulkAction('category')}>
                                Assign Cat
                            </Button>
                            {canDelete && (
                                <Button size="xs" bg="#F04438" color="white" borderRadius="lg" onClick={() => handleBulkAction('delete')}>
                                    Delete Selected
                                </Button>
                            )}
                        </HStack>
                    </Flex>
                )}

                {/* Posts Content */}
                {loading ? (
                    <Flex py={16} justify="center"><Spinner size="lg" color="#155EEF" /></Flex>
                ) : posts.length === 0 ? (
                    <Flex
                        direction="column"
                        align="center"
                        justify="center"
                        py={14}
                        px={6}
                        bg="#F8FAFC"
                        borderRadius="2xl"
                        borderWidth="1px"
                        borderStyle="dashed"
                        borderColor="#D0D5DD"
                        textAlign="center"
                    >
                        <FileIcon size={34} color="#98A2B3" />
                        <Text fontSize="md" fontWeight="800" color="#101828" mt={3}>
                            No blog posts match your criteria
                        </Text>
                        <Text fontSize="xs" color="#667085" mt={1} maxW="360px">
                            Create SEO-optimized fintech & MigratePay guides using the 3-panel rich-text editor.
                        </Text>
                        <Button mt={4} size="sm" bg="#155EEF" color="white" borderRadius="xl" px={5} onClick={handleOpenCreate}>
                            Create Your First Post
                        </Button>
                    </Flex>
                ) : viewMode === 'grid' ? (
                    <SimpleGrid columns={{ base: 1, md: 2, xl: 3 }} gap={4}>
                        {posts.map((post) => {
                            const st = STATUS_STYLES[post.status] || STATUS_STYLES.draft;
                            return (
                                <Box
                                    key={post.id}
                                    borderRadius="2xl"
                                    borderWidth="1px"
                                    borderColor="#E5EAF2"
                                    overflow="hidden"
                                    bg="white"
                                    display="flex"
                                    flexDirection="column"
                                    _hover={{ boxShadow: '0 10px 24px rgba(16, 24, 40, 0.06)' }}
                                >
                                    <Box h="140px" bg="linear-gradient(135deg, #071B3A 0%, #155EEF 100%)" position="relative">
                                        {post.featured_image && (
                                            <img
                                                src={post.featured_image}
                                                alt={post.featured_image_alt || post.title}
                                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                            />
                                        )}
                                        <Box position="absolute" top={3} left={3}>
                                            <input
                                                type="checkbox"
                                                checked={selectedIds.includes(post.id)}
                                                onChange={() => toggleSelectOne(post.id)}
                                            />
                                        </Box>
                                        <Badge position="absolute" top={3} right={3} bg={st.bg} color={st.color} borderRadius="full" px={2.5} py={0.5} fontSize="2xs" fontWeight="800">
                                            {st.label}
                                        </Badge>
                                    </Box>

                                    <VStack align="stretch" gap={2} p={4} flex={1} justify="space-between">
                                        <Box>
                                            <Text fontSize="2xs" fontWeight="700" color="#155EEF" textTransform="uppercase">
                                                {post.category || 'General'}
                                            </Text>
                                            <Text fontSize="sm" fontWeight="800" color="#101828" mt={0.5} lineHeight="1.3">
                                                {post.title}
                                            </Text>
                                            <Text fontSize="xs" color="#667085" mt={1} lineHeight="1.4">
                                                {post.excerpt || String(post.content || '').replace(/<[^>]+>/g, '').slice(0, 90)}
                                            </Text>
                                        </Box>

                                        <Box pt={2} borderTopWidth="1px" borderColor="#F2F4F7">
                                            <Flex justify="space-between" fontSize="11px" color="#667085" mb={2.5}>
                                                <Text>{post.author?.display_name || post.author?.name || 'Editorial'}</Text>
                                                <Text>{Number(post.views_count || 0).toLocaleString()} views</Text>
                                            </Flex>
                                            <HStack gap={1.5} flexWrap="wrap">
                                                <Button size="xs" bg="#EFF6FF" color="#155EEF" borderRadius="lg" onClick={() => handleOpenEdit(post)}>
                                                    Edit
                                                </Button>
                                                <Button size="xs" variant="outline" borderRadius="lg" onClick={() => handleDuplicate(post)}>
                                                    Duplicate
                                                </Button>
                                                <Button
                                                    as="a"
                                                    href={post.status === 'published' ? `/blog/${post.slug}` : `/blog/${post.slug}?preview=1`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    size="xs"
                                                    variant="outline"
                                                    borderRadius="lg"
                                                >
                                                    {post.status === 'published' ? 'View Live' : 'Instant Preview'}
                                                </Button>
                                                {canDelete && (
                                                    <Button size="xs" variant="ghost" color="#F04438" onClick={() => handleDelete(post)}>
                                                        Delete
                                                    </Button>
                                                )}
                                            </HStack>
                                        </Box>
                                    </VStack>
                                </Box>
                            );
                        })}
                    </SimpleGrid>
                ) : (
                    <VStack align="stretch" gap={2.5}>
                        <Flex px={3} py={1.5} align="center" gap={3} fontSize="2xs" fontWeight="800" color="#667085" textTransform="uppercase">
                            <input
                                type="checkbox"
                                checked={posts.length > 0 && selectedIds.length === posts.length}
                                onChange={toggleSelectAll}
                            />
                            <Text flex={1}>Article</Text>
                            <Text display={{ base: 'none', md: 'block' }} w="120px">Status</Text>
                            <Text display={{ base: 'none', lg: 'block' }} w="170px">Actions</Text>
                        </Flex>

                        {posts.map((post) => {
                            const st = STATUS_STYLES[post.status] || STATUS_STYLES.draft;
                            return (
                                <Flex
                                    key={post.id}
                                    p={3.5}
                                    borderRadius="xl"
                                    borderWidth="1px"
                                    borderColor="#E5EAF2"
                                    align={{ base: 'flex-start', md: 'center' }}
                                    justify="space-between"
                                    direction={{ base: 'column', md: 'row' }}
                                    gap={3}
                                    _hover={{ bg: '#F8FAFC' }}
                                >
                                    <HStack gap={3} minW={0} flex={1}>
                                        <input
                                            type="checkbox"
                                            checked={selectedIds.includes(post.id)}
                                            onChange={() => toggleSelectOne(post.id)}
                                        />
                                        <Box
                                            w="72px"
                                            h="50px"
                                            borderRadius="lg"
                                            overflow="hidden"
                                            bg="linear-gradient(135deg, #071B3A 0%, #155EEF 100%)"
                                            flexShrink={0}
                                        >
                                            {post.featured_image && (
                                                <img
                                                    src={post.featured_image}
                                                    alt={post.featured_image_alt || post.title}
                                                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                                />
                                            )}
                                        </Box>
                                        <Box minW={0} flex={1}>
                                            <Text fontSize="sm" fontWeight="800" color="#101828" truncate>
                                                {post.title}
                                            </Text>
                                            <Text fontSize="xs" color="#667085" truncate mt={0.5}>
                                                {post.excerpt || String(post.content || '').replace(/<[^>]+>/g, '').slice(0, 100)}
                                            </Text>
                                            <HStack gap={3} mt={1} fontSize="11px" color="#667085" flexWrap="wrap">
                                                <Badge fontSize="10px" bg="#EFF6FF" color="#155EEF" borderRadius="full" px={2}>
                                                    {post.category || 'General'}
                                                </Badge>
                                                <Text>{new Date(post.published_at || post.created_at).toLocaleDateString()}</Text>
                                                <Text>{post.author?.display_name || post.author?.name || 'Editorial'}</Text>
                                                <Text>{Number(post.views_count || 0).toLocaleString()} views</Text>
                                            </HStack>
                                        </Box>
                                    </HStack>

                                    <HStack gap={3} flexShrink={0} flexWrap="wrap">
                                        <Badge bg={st.bg} color={st.color} borderRadius="full" px={3} py={1} fontSize="2xs" fontWeight="800">
                                            ● {st.label}
                                        </Badge>

                                        <HStack gap={1.5}>
                                            <Button
                                                as="a"
                                                href={post.status === 'published' ? `/blog/${post.slug}` : `/blog/${post.slug}?preview=1`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                size="xs"
                                                variant="outline"
                                                borderRadius="lg"
                                            >
                                                {post.status === 'published' ? 'View Live' : 'Instant Preview'}
                                            </Button>
                                            <Button size="xs" bg="#EFF6FF" color="#155EEF" borderRadius="lg" onClick={() => handleOpenEdit(post)}>
                                                Edit
                                            </Button>
                                            <Button size="xs" variant="outline" borderRadius="lg" onClick={() => handleDuplicate(post)}>
                                                Copy
                                            </Button>
                                            {canDelete && (
                                                <Button size="xs" variant="ghost" color="#F04438" onClick={() => handleDelete(post)}>
                                                    Delete
                                                </Button>
                                            )}
                                        </HStack>
                                    </HStack>
                                </Flex>
                            );
                        })}
                    </VStack>
                )}

                {/* Pagination */}
                {pagination.total > 0 && (
                    <Flex justify="space-between" align="center" mt={5} pt={4} borderTopWidth="1px" borderColor="#F2F4F7" flexWrap="wrap" gap={2}>
                        <Text fontSize="xs" color="#667085" fontWeight="600">
                            Showing {pagination.from} to {pagination.to} of {pagination.total} posts
                        </Text>
                        <HStack gap={1.5}>
                            <Button
                                size="xs"
                                variant="outline"
                                borderRadius="lg"
                                disabled={page <= 1}
                                onClick={() => setPage((p) => Math.max(1, p - 1))}
                            >
                                Previous
                            </Button>
                            <Badge bg="#155EEF" color="white" borderRadius="lg" px={2.5} py={1} fontSize="xs">
                                {pagination.current_page} / {pagination.last_page}
                            </Badge>
                            <Button
                                size="xs"
                                variant="outline"
                                borderRadius="lg"
                                disabled={page >= pagination.last_page}
                                onClick={() => setPage((p) => p + 1)}
                            >
                                Next
                            </Button>
                        </HStack>
                    </Flex>
                )}
            </Box>
        </VStack>
    );
};

export default BlogPostsModule;
