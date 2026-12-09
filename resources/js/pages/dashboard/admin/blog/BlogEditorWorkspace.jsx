import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
    Box,
    Flex,
    Grid,
    HStack,
    VStack,
    Text,
    Button,
    Input,
    Textarea,
    Badge,
    SimpleGrid,
    Spinner,
} from '@chakra-ui/react';
import adminApi from '../../../../services/adminApi';
import { toaster } from '../../../../components/feedback/toaster';
import { MigratePayDatePicker } from '../../../../components/common/MigratePayCalendar';
import {
    ArrowLeftIcon,
    CheckCircleIcon,
    ClockIcon,
    FileIcon,
    SearchIcon,
    SendIcon,
    PlusIcon,
    CloseIcon,
    ImageIcon,
    UploadIcon,
} from '../../../../components/common/Icons';

function slugify(str) {
    return String(str || '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '');
}

/**
 * Normalize manual slug keystrokes without stripping trailing hyphens mid-typing.
 */
function normalizeSlugTyping(str) {
    return String(str || '')
        .toLowerCase()
        .replace(/\s+/g, '-')
        .replace(/[^a-z0-9-]/g, '')
        .replace(/-{2,}/g, '-');
}

function toYouTubeOrVimeoEmbed(rawUrl) {
    const url = String(rawUrl || '').trim();
    if (!url) return null;
    const ytMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{6,})/);
    if (ytMatch) return `https://www.youtube.com/embed/${ytMatch[1]}`;
    const vimeoMatch = url.match(/vimeo\.com\/(\d+)/);
    if (vimeoMatch) return `https://player.vimeo.com/video/${vimeoMatch[1]}`;
    return null;
}

const MediaPickerModal = ({ isOpen, target = 'featured', initialTab = 'vault', onClose, onSelect }) => {
    const isImageOnly = target === 'featured' || target === 'og';
    const [activeTab, setActiveTab] = useState(initialTab);
    const [categoryFilter, setCategoryFilter] = useState('all');
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(false);
    const [search, setSearch] = useState('');
    const [uploading, setUploading] = useState(false);
    const [dragOver, setDragOver] = useState(false);
    const [altText, setAltText] = useState('');
    const fileRef = useRef(null);

    useEffect(() => {
        if (isOpen) {
            setActiveTab(initialTab || 'vault');
            setCategoryFilter(isImageOnly ? 'image' : 'all');
            setDragOver(false);
            setAltText('');
        }
    }, [isOpen, initialTab, isImageOnly]);

    const loadMedia = useCallback(async () => {
        setLoading(true);
        try {
            const cat = isImageOnly ? 'image' : categoryFilter;
            const res = await adminApi.getMedia({ category: cat, search, per_page: 24 });
            if (res?.success) {
                setItems(res.media || []);
            }
        } catch (_) {
            setItems([]);
        } finally {
            setLoading(false);
        }
    }, [search, categoryFilter, isImageOnly]);

    useEffect(() => {
        if (isOpen && activeTab === 'vault') {
            loadMedia();
        }
    }, [isOpen, activeTab, loadMedia]);

    const uploadMediaFile = async (file) => {
        if (!file) return;
        if (isImageOnly && (!file.type || !file.type.startsWith('image/'))) {
            toaster.create({
                title: 'Image Required',
                description: 'Please choose an image file (PNG, JPG, WEBP, GIF, SVG).',
                type: 'warning',
            });
            return;
        }
        setUploading(true);
        try {
            const fd = new FormData();
            fd.append('file', file);
            if (altText.trim()) {
                fd.append('alt_text', altText.trim());
            }
            const res = await adminApi.uploadMedia(fd);
            const uploadedItem = res?.media || res?.items?.[0];
            if (res?.success && uploadedItem) {
                toaster.create({
                    title: 'Uploaded to Media Vault',
                    description: `${uploadedItem.display_name || file.name} is ready and inserted.`,
                    type: 'success',
                });
                onSelect(uploadedItem);
                onClose();
            }
        } catch (err) {
            toaster.create({
                title: 'Upload Failed',
                description: err.response?.data?.message || 'Could not upload file to Media Vault.',
                type: 'error',
            });
        } finally {
            setUploading(false);
            if (fileRef.current) fileRef.current.value = '';
        }
    };

    const handleFileInputChange = async (e) => {
        const file = e.target.files?.[0];
        await uploadMediaFile(file);
    };

    const handleModalDrop = async (e) => {
        e.preventDefault();
        e.stopPropagation();
        setDragOver(false);
        const file = e.dataTransfer?.files?.[0];
        await uploadMediaFile(file);
    };

    if (!isOpen) return null;

    const targetSubtitle =
        target === 'inline'
            ? 'Select existing media or upload a new file to insert into your article.'
            : target === 'og'
              ? 'Choose or upload an Open Graph image for social sharing.'
              : 'Choose existing media or upload a new featured image.';

    return (
        <Flex
            position="fixed"
            inset={0}
            bg="rgba(16, 24, 40, 0.58)"
            backdropFilter="blur(2px)"
            zIndex={1250}
            align="center"
            justify="center"
            p={4}
            onClick={onClose}
        >
            <Box
                bg="white"
                borderRadius="2xl"
                w="100%"
                maxW="820px"
                maxH="86vh"
                display="flex"
                flexDirection="column"
                overflow="hidden"
                boxShadow="0 24px 60px rgba(16, 24, 40, 0.25)"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <Flex px={5} py={4} borderBottomWidth="1px" borderColor="#E5EAF2" justify="space-between" align="center" gap={3}>
                    <HStack gap={3}>
                        <Flex w="36px" h="36px" borderRadius="xl" bg="#EFF6FF" color="#155EEF" align="center" justify="center" flexShrink={0}>
                            <ImageIcon size={18} />
                        </Flex>
                        <Box>
                            <Text fontSize="md" fontWeight="800" color="#101828">
                                Media Vault
                            </Text>
                            <Text fontSize="xs" color="#667085">
                                {targetSubtitle}
                            </Text>
                        </Box>
                    </HStack>
                    <Button size="xs" variant="ghost" borderRadius="lg" onClick={onClose} aria-label="Close Media Vault">
                        <CloseIcon size={16} />
                    </Button>
                </Flex>

                {/* Two Tabs: Existing Media vs Upload Media */}
                <Flex px={5} pt={3} gap={2} borderBottomWidth="1px" borderColor="#E5EAF2" bg="#F8FAFC">
                    <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        borderRadius="0"
                        borderTopRadius="lg"
                        px={4}
                        py={2}
                        h="38px"
                        fontSize="xs"
                        fontWeight="800"
                        bg={activeTab === 'vault' ? 'white' : 'transparent'}
                        color={activeTab === 'vault' ? '#155EEF' : '#475467'}
                        borderWidth={activeTab === 'vault' ? '1px' : '0px'}
                        borderBottomWidth="0"
                        borderColor="#E5EAF2"
                        mb="-1px"
                        onClick={() => setActiveTab('vault')}
                    >
                        <HStack gap={1.5}>
                            <ImageIcon size={14} />
                            <span>Existing Media</span>
                        </HStack>
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        borderRadius="0"
                        borderTopRadius="lg"
                        px={4}
                        py={2}
                        h="38px"
                        fontSize="xs"
                        fontWeight="800"
                        bg={activeTab === 'upload' ? 'white' : 'transparent'}
                        color={activeTab === 'upload' ? '#155EEF' : '#475467'}
                        borderWidth={activeTab === 'upload' ? '1px' : '0px'}
                        borderBottomWidth="0"
                        borderColor="#E5EAF2"
                        mb="-1px"
                        onClick={() => setActiveTab('upload')}
                    >
                        <HStack gap={1.5}>
                            <UploadIcon size={14} />
                            <span>Upload New Media</span>
                        </HStack>
                    </Button>
                </Flex>

                {activeTab === 'vault' ? (
                    <>
                        <Flex px={5} py={3} borderBottomWidth="1px" borderColor="#F2F4F7" gap={2.5} flexWrap="wrap" align="center" justify="space-between">
                            <Box position="relative" flex="1" minW="200px">
                                <Box position="absolute" left={3} top="50%" transform="translateY(-50%)" color="#667085">
                                    <SearchIcon size={14} />
                                </Box>
                                <Input
                                    pl={8}
                                    size="sm"
                                    borderRadius="xl"
                                    placeholder={isImageOnly ? 'Search uploaded images...' : 'Search Media Vault files...'}
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                />
                            </Box>
                            {!isImageOnly && (
                                <HStack gap={1} bg="#F8FAFC" p={1} borderRadius="xl" borderWidth="1px" borderColor="#E5EAF2">
                                    {[
                                        { id: 'all', label: 'All' },
                                        { id: 'image', label: 'Images' },
                                        { id: 'video', label: 'Videos' },
                                        { id: 'pdf', label: 'PDF' },
                                    ].map((cat) => (
                                        <Button
                                            key={cat.id}
                                            type="button"
                                            size="xs"
                                            h="26px"
                                            px={2.5}
                                            borderRadius="lg"
                                            bg={categoryFilter === cat.id ? '#155EEF' : 'transparent'}
                                            color={categoryFilter === cat.id ? 'white' : '#475467'}
                                            fontWeight="700"
                                            onClick={() => setCategoryFilter(cat.id)}
                                        >
                                            {cat.label}
                                        </Button>
                                    ))}
                                </HStack>
                            )}
                        </Flex>

                        <Box p={5} overflowY="auto" flex={1}>
                            {loading ? (
                                <Flex py={12} justify="center"><Spinner color="#155EEF" /></Flex>
                            ) : items.length === 0 ? (
                                <Flex py={12} direction="column" align="center" textAlign="center">
                                    <Flex w="48px" h="48px" borderRadius="xl" bg="#EFF6FF" color="#155EEF" align="center" justify="center" mb={3}>
                                        <ImageIcon size={22} />
                                    </Flex>
                                    <Text fontSize="sm" fontWeight="700" color="#344054">No matching media found</Text>
                                    <Text fontSize="xs" color="#667085" mt={1} mb={3}>Upload a new file directly using the Upload New Media tab.</Text>
                                    <Button size="xs" bg="#155EEF" color="white" borderRadius="lg" px={3.5} onClick={() => setActiveTab('upload')}>
                                        Go to Upload New Media
                                    </Button>
                                </Flex>
                            ) : (
                                <SimpleGrid columns={{ base: 2, sm: 3, md: 4 }} gap={3}>
                                    {items.map((m) => {
                                        const isImg = m.category === 'image' || String(m.mime_type || '').startsWith('image/');
                                        return (
                                            <Box
                                                key={m.id}
                                                as="button"
                                                type="button"
                                                borderRadius="xl"
                                                borderWidth="1px"
                                                borderColor="#E5EAF2"
                                                overflow="hidden"
                                                textAlign="left"
                                                bg="#F8FAFC"
                                                cursor="pointer"
                                                transition="all 0.14s ease"
                                                _hover={{ borderColor: '#155EEF', boxShadow: '0 6px 14px rgba(21, 94, 239, 0.14)' }}
                                                onClick={() => {
                                                    onSelect(m);
                                                    onClose();
                                                }}
                                            >
                                                <Box h="104px" bg="#EEF2F6" overflow="hidden" position="relative" display="flex" alignItems="center" justifyContent="center">
                                                    {isImg ? (
                                                        <img src={m.url} alt={m.alt_text || m.display_name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                                    ) : (
                                                        <VStack gap={1} color="#475467">
                                                            <FileIcon size={26} />
                                                            <Badge bg="#EFF6FF" color="#155EEF" fontSize="9px" fontWeight="800" px={2} borderRadius="full">
                                                                {m.extension || m.category || 'FILE'}
                                                            </Badge>
                                                        </VStack>
                                                    )}
                                                </Box>
                                                <Box p={2}>
                                                    <Text fontSize="2xs" fontWeight="700" color="#101828" truncate>
                                                        {m.display_name}
                                                    </Text>
                                                    <Text fontSize="10px" color="#667085">{m.formatted_size}</Text>
                                                </Box>
                                            </Box>
                                        );
                                    })}
                                </SimpleGrid>
                            )}
                        </Box>
                    </>
                ) : (
                    <Box p={6} overflowY="auto" flex={1}>
                        <input
                            type="file"
                            accept={isImageOnly ? 'image/*' : 'image/*,video/mp4,video/webm,audio/*,.pdf,.doc,.docx,.txt'}
                            ref={fileRef}
                            style={{ display: 'none' }}
                            onChange={handleFileInputChange}
                        />
                        <Flex
                            direction="column"
                            align="center"
                            justify="center"
                            textAlign="center"
                            minH="250px"
                            p={6}
                            borderRadius="2xl"
                            borderWidth="2px"
                            borderStyle="dashed"
                            borderColor={dragOver ? '#155EEF' : '#CBD5E1'}
                            bg={dragOver ? '#EFF6FF' : '#F8FAFC'}
                            cursor={uploading ? 'wait' : 'pointer'}
                            transition="all 0.15s ease"
                            onDragOver={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setDragOver(true);
                            }}
                            onDragLeave={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setDragOver(false);
                            }}
                            onDrop={handleModalDrop}
                            onClick={() => !uploading && fileRef.current?.click()}
                        >
                            <Flex
                                w="56px"
                                h="56px"
                                borderRadius="2xl"
                                bg={dragOver ? '#155EEF' : '#EFF6FF'}
                                color={dragOver ? 'white' : '#155EEF'}
                                align="center"
                                justify="center"
                                mb={3}
                            >
                                {uploading ? <Spinner size="sm" /> : <UploadIcon size={24} />}
                            </Flex>
                            <Text fontSize="sm" fontWeight="800" color="#101828">
                                {uploading
                                    ? 'Uploading to Media Vault...'
                                    : dragOver
                                      ? 'Drop your file here to upload'
                                      : 'Drag & drop media file here'}
                            </Text>
                            <Text fontSize="xs" color="#667085" mt={1} maxW="420px">
                                {isImageOnly
                                    ? 'Supports PNG, JPG, WEBP, GIF, and SVG. Uploaded images are stored permanently in Media Vault and inserted automatically.'
                                    : 'Supports Images, Videos (MP4/WebM), Audio, and PDF/Documents. Uploaded files are stored in Media Vault and inserted at your cursor.'}
                            </Text>
                            <Button
                                type="button"
                                size="sm"
                                mt={4}
                                bg="#155EEF"
                                color="white"
                                borderRadius="xl"
                                px={4}
                                loading={uploading}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    fileRef.current?.click();
                                }}
                            >
                                Browse &amp; Upload File
                            </Button>
                        </Flex>

                        <Box mt={4}>
                            <Text fontSize="xs" fontWeight="700" color="#344054" mb={1.5}>
                                Alt Text / Label (Optional)
                            </Text>
                            <Input
                                size="sm"
                                borderRadius="xl"
                                placeholder="Describe image for accessibility & Media Vault search..."
                                value={altText}
                                onChange={(e) => setAltText(e.target.value)}
                            />
                        </Box>
                    </Box>
                )}
            </Box>
        </Flex>
    );
};

export const BlogEditorWorkspace = ({ initialPost = null, categories = [], onBack, onSaved }) => {
    const isNew = !initialPost?.id;
    const [postId, setPostId] = useState(initialPost?.id || null);

    const [form, setForm] = useState({
        title: initialPost?.title || '',
        slug: initialPost?.slug || '',
        excerpt: initialPost?.excerpt || '',
        content: initialPost?.content || '<p>Start writing your article here...</p>',
        category: initialPost?.category || categories[0] || 'Guides',
        tags: Array.isArray(initialPost?.tags) ? initialPost.tags : [],
        featured_image: initialPost?.featured_image || '',
        featured_image_alt: initialPost?.featured_image_alt || '',
        status: initialPost?.status || 'draft',
        meta_title: initialPost?.meta_title || '',
        meta_description: initialPost?.meta_description || '',
        canonical_url: initialPost?.canonical_url || '',
        focus_keyword: initialPost?.focus_keyword || '',
        robots_index: initialPost?.robots_index ?? true,
        robots_follow: initialPost?.robots_follow ?? true,
        og_title: initialPost?.og_title || '',
        og_description: initialPost?.og_description || '',
        og_image: initialPost?.og_image || '',
        allow_comments: initialPost?.allow_comments ?? true,
        is_featured: initialPost?.is_featured ?? false,
        scheduled_at: initialPost?.scheduled_at ? String(initialPost.scheduled_at).slice(0, 16) : '',
    });

    const [slugCustomized, setSlugCustomized] = useState(() => {
        if (!initialPost?.slug) return false;
        return initialPost.slug !== slugify(initialPost.title || '');
    });
    const [tagInput, setTagInput] = useState('');
    const [customCategory, setCustomCategory] = useState('');
    const [featuredDragOver, setFeaturedDragOver] = useState(false);
    const [saveState, setSaveState] = useState(isNew ? 'unsaved' : 'saved'); // 'saved' | 'saving' | 'unsaved' | 'failed'
    const [lastSavedAt, setLastSavedAt] = useState(initialPost?.updated_at || null);
    const [fullscreen, setFullscreen] = useState(false);
    const [htmlSourceMode, setHtmlSourceMode] = useState(false);
    const [previewOpen, setPreviewOpen] = useState(false);
    const [mediaPickerTarget, setMediaPickerTarget] = useState(null); // 'featured' | 'og' | 'inline' | null
    const [mediaPickerTab, setMediaPickerTab] = useState('vault'); // 'vault' | 'upload'
    const openMediaPicker = (target, tab = 'vault') => {
        setMediaPickerTab(tab);
        setMediaPickerTarget(target);
    };
    const [activeToolModal, setActiveToolModal] = useState(null); // 'link' | 'video' | 'table' | null
    const [toolInput, setToolInput] = useState({ url: '', label: '', rows: '3', cols: '3' });
    const [textColor, setTextColor] = useState('#101828');
    const [highlightColor, setHighlightColor] = useState('#FEF08A');

    const editorRef = useRef(null);
    const savedSelectionRef = useRef(null);
    const uploadFeaturedRef = useRef(null);
    const saveSeqRef = useRef(0);
    const savingInFlightRef = useRef(false);
    const formRef = useRef(form);
    const postIdRef = useRef(postId);

    useEffect(() => {
        formRef.current = form;
    }, [form]);

    useEffect(() => {
        postIdRef.current = postId;
    }, [postId]);

    // Populate WYSIWYG DOM once on mount or source toggle
    useEffect(() => {
        if (!htmlSourceMode && editorRef.current && editorRef.current.innerHTML !== form.content) {
            editorRef.current.innerHTML = form.content || '<p></p>';
        }
    }, [htmlSourceMode]); // eslint-disable-line react-hooks/exhaustive-deps

    // Warn before tab close when unsaved
    useEffect(() => {
        const handleBeforeUnload = (e) => {
            if (saveState === 'unsaved') {
                e.preventDefault();
                e.returnValue = '';
            }
        };
        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, [saveState]);

    const updateField = (key, value) => {
        setSaveState('unsaved');
        setForm((prev) => {
            const next = { ...prev, [key]: value };
            if (key === 'title' && !slugCustomized) {
                next.slug = slugify(value);
            }
            return next;
        });
    };

    const savePost = useCallback(async (overrideStatus = null, isAuto = false) => {
        if (savingInFlightRef.current && isAuto) {
            return null;
        }
        const current = formRef.current;
        if (!current.title.trim()) {
            if (!isAuto) {
                toaster.create({ title: 'Title Required', description: 'Please enter a post title before saving.', type: 'warning' });
            }
            return null;
        }
        if (!String(current.content || '').trim()) {
            if (!isAuto) {
                toaster.create({ title: 'Content Required', description: 'Please write article content before saving.', type: 'warning' });
            }
            return null;
        }

        const seq = ++saveSeqRef.current;
        setSaveState('saving');

        const nextStatus = overrideStatus || current.status;
        if (nextStatus === 'scheduled' && !current.scheduled_at) {
            setSaveState('failed');
            toaster.create({ title: 'Schedule Date Missing', description: 'Select a future publication date/time for scheduled posts.', type: 'warning' });
            return null;
        }

        const payload = {
            ...current,
            status: nextStatus,
            slug: current.slug.trim() || slugify(current.title),
            scheduled_at: nextStatus === 'scheduled' ? current.scheduled_at : null,
            canonical_url: current.canonical_url.trim() || null,
        };

        savingInFlightRef.current = true;
        try {
            const res = await adminApi.saveBlogPost(payload, postIdRef.current);
            if (seq !== saveSeqRef.current) {
                // Ignore stale autosave completion if user typed/saved newer revision
                return res?.post || null;
            }
            if (res?.success && res.post) {
                setPostId(res.post.id);
                postIdRef.current = res.post.id;
                setForm((prev) => ({
                    ...prev,
                    status: res.post.status,
                    slug: res.post.slug,
                }));
                setSaveState('saved');
                setLastSavedAt(res.post.updated_at || new Date().toISOString());
                if (!isAuto) {
                    toaster.create({
                        title: nextStatus === 'published' ? 'Post Published' : nextStatus === 'scheduled' ? 'Post Scheduled' : 'Draft Saved',
                        description: `"${res.post.title}" saved cleanly.`,
                        type: 'success',
                    });
                }
                if (onSaved) onSaved(res.post);
                return res.post;
            }
            setSaveState('failed');
            return null;
        } catch (err) {
            if (seq === saveSeqRef.current) {
                setSaveState('failed');
            }
            if (!isAuto) {
                toaster.create({
                    title: 'Save Failed',
                    description: err.response?.data?.message || 'Validation or network error occurred.',
                    type: 'error',
                });
            }
            return null;
        } finally {
            savingInFlightRef.current = false;
        }
    }, [onSaved]);

    // Safe debounced autosave when editing an existing draft or after first manual save
    useEffect(() => {
        if (saveState !== 'unsaved' || !postId || !form.title.trim()) return undefined;
        const timer = setTimeout(() => {
            savePost(form.status === 'published' ? 'published' : null, true);
        }, 4500);
        return () => clearTimeout(timer);
    }, [saveState, postId, form.title, form.content, form.excerpt, form.meta_title, form.meta_description, savePost]);

    const captureSelection = () => {
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0 && editorRef.current?.contains(sel.anchorNode)) {
            savedSelectionRef.current = sel.getRangeAt(0).cloneRange();
        }
    };

    const restoreSelection = () => {
        const sel = window.getSelection();
        if (savedSelectionRef.current && sel) {
            sel.removeAllRanges();
            sel.addRange(savedSelectionRef.current);
        } else if (editorRef.current) {
            editorRef.current.focus();
        }
    };

    const syncFromEditorDom = () => {
        if (editorRef.current) {
            updateField('content', editorRef.current.innerHTML);
        }
    };

    const execCmd = (cmd, val = null) => {
        if (htmlSourceMode) return;
        editorRef.current?.focus();
        document.execCommand(cmd, false, val);
        syncFromEditorDom();
    };

    const insertHtmlAtCursor = (html) => {
        if (htmlSourceMode) {
            updateField('content', `${form.content}\n${html}`);
            return;
        }
        const editorEl = editorRef.current;
        if (!editorEl) return;

        editorEl.focus();
        const sel = window.getSelection();
        if (sel) {
            if (savedSelectionRef.current && editorEl.contains(savedSelectionRef.current.startContainer)) {
                sel.removeAllRanges();
                sel.addRange(savedSelectionRef.current);
            } else {
                const fallbackRange = document.createRange();
                fallbackRange.selectNodeContents(editorEl);
                fallbackRange.collapse(false);
                sel.removeAllRanges();
                sel.addRange(fallbackRange);
            }
        }

        const inserted = document.execCommand('insertHTML', false, html);
        if (!inserted && sel && sel.rangeCount > 0) {
            const range = sel.getRangeAt(0);
            range.deleteContents();
            const fragment = range.createContextualFragment(html);
            range.insertNode(fragment);
            range.collapse(false);
        }
        captureSelection();
        syncFromEditorDom();
    };

    const handleInsertChecklist = () => {
        insertHtmlAtCursor(
            '<ul class="mp-checklist" style="list-style:none;padding-left:4px;"><li style="margin:6px 0;"><label><input type="checkbox" style="margin-right:8px;" /> Checklist item</label></li></ul><p></p>'
        );
    };

    const handleInsertCodeBlock = () => {
        insertHtmlAtCursor(
            '<pre style="background:#0F172A;color:#E2E8F0;padding:14px;border-radius:10px;font-family:monospace;font-size:13px;overflow-x:auto;"><code>// Code snippet</code></pre><p></p>'
        );
    };

    const applyToolModal = () => {
        if (activeToolModal === 'link') {
            const url = toolInput.url.trim();
            if (!url) return;
            const safeUrl = /^(https?:\/\/|\/|#)/i.test(url) ? url : `https://${url}`;
            const label = toolInput.label.trim() || safeUrl;
            insertHtmlAtCursor(`<a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="color:#155EEF;text-decoration:underline;">${label}</a>`);
        } else if (activeToolModal === 'video') {
            const embed = toYouTubeOrVimeoEmbed(toolInput.url);
            if (!embed) {
                toaster.create({ title: 'Invalid Video URL', description: 'Enter a valid YouTube or Vimeo link.', type: 'warning' });
                return;
            }
            insertHtmlAtCursor(
                `<div style="position:relative;padding-bottom:56.25%;height:0;overflow:hidden;border-radius:12px;margin:16px 0;"><iframe src="${embed}" style="position:absolute;top:0;left:0;width:100%;height:100%;border:0;" allowfullscreen></iframe></div><p></p>`
            );
        } else if (activeToolModal === 'table') {
            const rows = Math.min(10, Math.max(1, parseInt(toolInput.rows, 10) || 3));
            const cols = Math.min(8, Math.max(1, parseInt(toolInput.cols, 10) || 3));
            let html = '<table style="width:100%;border-collapse:collapse;margin:14px 0;font-size:14px;"><thead><tr>';
            for (let c = 0; c < cols; c++) {
                html += `<th style="border:1px solid #D0D5DD;padding:8px;background:#F8FAFC;text-align:left;">Header ${c + 1}</th>`;
            }
            html += '</tr></thead><tbody>';
            for (let r = 1; r < rows; r++) {
                html += '<tr>';
                for (let c = 0; c < cols; c++) {
                    html += '<td style="border:1px solid #D0D5DD;padding:8px;">Cell</td>';
                }
                html += '</tr>';
            }
            html += '</tbody></table><p></p>';
            insertHtmlAtCursor(html);
        }
        setActiveToolModal(null);
        setToolInput({ url: '', label: '', rows: '3', cols: '3' });
    };

    const handleMediaSelected = (media) => {
        if (mediaPickerTarget === 'featured') {
            updateField('featured_image', media.url);
            if (!form.featured_image_alt && media.alt_text) {
                updateField('featured_image_alt', media.alt_text);
            }
        } else if (mediaPickerTarget === 'og') {
            updateField('og_image', media.url);
        } else if (mediaPickerTarget === 'inline') {
            const alt = media.alt_text || media.display_name || 'Article media';
            const mime = String(media.mime_type || '').toLowerCase();
            if (media.category === 'video' || mime.startsWith('video/')) {
                insertHtmlAtCursor(
                    `<figure style="margin:16px 0;"><video controls style="max-width:100%;border-radius:12px;display:block;margin:0 auto;"><source src="${media.url}" type="${media.mime_type || 'video/mp4'}" /></video></figure><p></p>`
                );
            } else if (media.category === 'audio' || mime.startsWith('audio/')) {
                insertHtmlAtCursor(
                    `<figure style="margin:16px 0;"><audio controls src="${media.url}" style="width:100%;"></audio></figure><p></p>`
                );
            } else if (media.category === 'image' || mime.startsWith('image/')) {
                const captionHtml = media.caption ? `<figcaption style="font-size:12px;color:#667085;margin-top:6px;text-align:center;">${media.caption}</figcaption>` : '';
                insertHtmlAtCursor(
                    `<figure style="margin:16px 0;"><img src="${media.url}" alt="${alt}" style="max-width:100%;height:auto;border-radius:12px;display:block;margin:0 auto;" />${captionHtml}</figure><p></p>`
                );
            } else {
                const sizeLabel = media.formatted_size ? ` (${media.extension || 'FILE'} • ${media.formatted_size})` : '';
                insertHtmlAtCursor(
                    `<p style="margin:12px 0;"><a href="${media.url}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;gap:8px;padding:8px 14px;background:#EFF6FF;color:#155EEF;border:1px solid #BFDBFE;border-radius:10px;font-weight:700;text-decoration:none;">📎 ${media.display_name || 'Download Attachment'}${sizeLabel}</a></p><p></p>`
                );
            }
        }
    };

    const uploadFeaturedFile = async (file) => {
        if (!file) return;
        if (!file.type || !file.type.startsWith('image/')) {
            toaster.create({ title: 'Invalid File Type', description: 'Please drop or select a valid image file (PNG, JPG, WEBP, GIF).', type: 'error' });
            return;
        }
        const fd = new FormData();
        fd.append('file', file);
        try {
            const res = await adminApi.uploadMedia(fd);
            if (res?.success && res.media) {
                updateField('featured_image', res.media.url);
                if (!form.featured_image_alt && res.media.alt_text) {
                    updateField('featured_image_alt', res.media.alt_text);
                }
                toaster.create({ title: 'Image Uploaded', description: 'Uploaded to Media Vault and attached.', type: 'success' });
            }
        } catch (err) {
            toaster.create({ title: 'Upload Failed', description: err.response?.data?.message || 'Error uploading image.', type: 'error' });
        } finally {
            if (uploadFeaturedRef.current) uploadFeaturedRef.current.value = '';
        }
    };

    const handleDirectFeaturedUpload = async (e) => {
        const file = e.target.files?.[0];
        await uploadFeaturedFile(file);
    };

    const handleFeaturedDrop = async (e) => {
        e.preventDefault();
        e.stopPropagation();
        setFeaturedDragOver(false);
        const file = e.dataTransfer?.files?.[0];
        await uploadFeaturedFile(file);
    };

    const handleAddTag = (e) => {
        if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            const clean = tagInput.trim().replace(/,$/, '');
            if (clean && !form.tags.includes(clean)) {
                updateField('tags', [...form.tags, clean]);
            }
            setTagInput('');
        }
    };

    const handleCopySlugUrl = () => {
        const url = `${window.location.origin}/blog/${form.slug || slugify(form.title)}`;
        navigator.clipboard?.writeText(url);
        toaster.create({ title: 'Copied Article URL', description: url, type: 'info' });
    };

    const handleAttemptBack = () => {
        if (saveState === 'unsaved' && !window.confirm('You have unsaved changes. Leave the editor anyway?')) {
            return;
        }
        onBack();
    };

    // Content & SEO Diagnostics
    const plainText = String(form.content || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const wordCount = plainText ? plainText.split(' ').length : 0;
    const readMinutes = Math.max(1, Math.ceil(wordCount / 200));
    const h1Count = (String(form.content || '').match(/<h1\b/gi) || []).length;
    const seoTitle = form.meta_title || form.title || 'Post Title';
    const seoDesc = form.meta_description || form.excerpt || plainText.slice(0, 155) || 'Add a meta description to preview how this article appears in search results.';
    const kw = form.focus_keyword.trim().toLowerCase();
    const kwInTitle = kw && seoTitle.toLowerCase().includes(kw);
    const kwInDesc = kw && seoDesc.toLowerCase().includes(kw);
    const kwInBody = kw && plainText.toLowerCase().includes(kw);

    const saveStatusBadge = {
        saved: { label: lastSavedAt ? `Saved` : 'Saved', bg: '#ECFDF3', color: '#067647' },
        saving: { label: 'Saving...', bg: '#EFF6FF', color: '#155EEF' },
        unsaved: { label: 'Unsaved Changes', bg: '#FFFAEB', color: '#B54708' },
        failed: { label: 'Save Failed', bg: '#FEF3F2', color: '#B42318' },
    }[saveState];

    const categoryOptions = Array.from(new Set([...(categories || []), 'Guides', 'Escrow Insights', 'Fintech Security', 'Platform Updates', form.category].filter(Boolean)));

    return (
        <Box
            position={fullscreen ? 'fixed' : 'relative'}
            inset={fullscreen ? 0 : undefined}
            zIndex={fullscreen ? 1100 : undefined}
            bg={fullscreen ? '#F5F7FC' : 'transparent'}
            p={fullscreen ? 4 : 0}
            overflowY={fullscreen ? 'auto' : undefined}
            spaceY={4}
        >
            {/* SECTION A — Top Header Inside Main Workspace (Actions + Full-Width Title & Slug) */}
            <Box
                bg="white"
                borderRadius="2xl"
                borderWidth="1px"
                borderColor="#E5EAF2"
                px={{ base: 4, md: 5 }}
                py={4}
                boxShadow="0 2px 10px rgba(16, 24, 40, 0.03)"
            >
                <Flex
                    justify="space-between"
                    align="center"
                    gap={3}
                    flexWrap="wrap"
                    mb={!fullscreen ? 4 : 0}
                >
                    <HStack gap={3} minW={0} flex={1}>
                        <Button
                            size="xs"
                            variant="outline"
                            borderRadius="xl"
                            borderColor="#D0D5DD"
                            onClick={handleAttemptBack}
                        >
                            <ArrowLeftIcon size={14} style={{ marginRight: '5px' }} />
                            Back to Blog Management
                        </Button>
                        <Text fontSize="sm" fontWeight="800" color="#101828" truncate>
                            {form.title || 'New Post'}
                        </Text>
                        <Badge bg={saveStatusBadge.bg} color={saveStatusBadge.color} borderRadius="full" px={2.5} py={0.5} fontSize="2xs" fontWeight="800">
                            {saveStatusBadge.label}
                        </Badge>
                    </HStack>

                    <HStack gap={2} flexWrap="wrap">
                        <Button
                            size="sm"
                            variant="outline"
                            borderRadius="xl"
                            borderColor="#D0D5DD"
                            fontWeight="700"
                            onClick={() => savePost('draft')}
                            disabled={saveState === 'saving'}
                        >
                            Save Draft
                        </Button>
                        <Button
                            size="sm"
                            variant="outline"
                            borderRadius="xl"
                            borderColor="#D0D5DD"
                            fontWeight="700"
                            onClick={() => setPreviewOpen(true)}
                            title="Instant preview article (works in Draft, Pending Review, Scheduled & Published)"
                        >
                            Instant Preview
                        </Button>
                        <Button
                            size="sm"
                            bg="#155EEF"
                            color="white"
                            borderRadius="xl"
                            px={4}
                            fontWeight="700"
                            _hover={{ bg: '#1249C4' }}
                            onClick={() => savePost(form.status === 'scheduled' ? 'scheduled' : 'published')}
                            disabled={saveState === 'saving'}
                        >
                            <SendIcon size={14} style={{ marginRight: '6px' }} />
                            {form.status === 'scheduled' ? 'Schedule Post' : 'Publish Post'}
                        </Button>
                    </HStack>
                </Flex>

                {!fullscreen && (
                    <VStack align="stretch" gap={3} pt={3} borderTopWidth="1px" borderColor="#F2F4F7">
                        <Box>
                            <Flex justify="space-between" mb={1}>
                                <Text fontSize="xs" fontWeight="700" color="#344054">Title *</Text>
                                <Text fontSize="2xs" color="#667085">{form.title.length}/255</Text>
                            </Flex>
                            <Input
                                size="sm"
                                borderRadius="xl"
                                value={form.title}
                                onChange={(e) => updateField('title', e.target.value)}
                                placeholder="Enter engaging article title..."
                            />
                        </Box>

                        <Box>
                            <Flex justify="space-between" align="center" mb={1}>
                                <HStack gap={2}>
                                    <Text fontSize="xs" fontWeight="700" color="#344054">Slug / URL</Text>
                                    <Badge
                                        fontSize="10px"
                                        borderRadius="full"
                                        px={2}
                                        py="1px"
                                        bg={slugCustomized ? '#FFFAEB' : '#EFF6FF'}
                                        color={slugCustomized ? '#B54708' : '#155EEF'}
                                        fontWeight="700"
                                    >
                                        {slugCustomized ? 'Manual Slug' : 'Auto from Title'}
                                    </Badge>
                                </HStack>
                                <Text fontSize="11px" color="#667085" fontFamily="monospace" truncate maxW="380px">
                                    /blog/{form.slug || slugify(form.title) || 'post-url-slug'}
                                </Text>
                            </Flex>
                            <HStack gap={1.5}>
                                <Input
                                    size="sm"
                                    borderRadius="xl"
                                    fontFamily="monospace"
                                    fontSize="xs"
                                    value={form.slug}
                                    onChange={(e) => {
                                        const typed = normalizeSlugTyping(e.target.value);
                                        if (typed === '') {
                                            setSlugCustomized(false);
                                            updateField('slug', '');
                                        } else {
                                            setSlugCustomized(true);
                                            updateField('slug', typed);
                                        }
                                    }}
                                    onBlur={() => {
                                        if (form.slug) {
                                            updateField('slug', slugify(form.slug));
                                        }
                                    }}
                                    placeholder={slugify(form.title) || 'post-url-slug'}
                                />
                                {slugCustomized && (
                                    <Button
                                        size="xs"
                                        variant="outline"
                                        borderRadius="lg"
                                        color="#155EEF"
                                        borderColor="#BFDBFE"
                                        bg="#EFF6FF"
                                        onClick={() => {
                                            setSlugCustomized(false);
                                            updateField('slug', slugify(form.title));
                                        }}
                                        title="Re-sync URL slug automatically from Title"
                                    >
                                        Auto
                                    </Button>
                                )}
                                <Button size="xs" variant="outline" borderRadius="lg" onClick={handleCopySlugUrl} title="Copy public article URL">
                                    Copy
                                </Button>
                            </HStack>
                        </Box>
                    </VStack>
                )}
            </Box>

            {/* SECTION B — Main Two-Column Content Area (Wider Left Editor + Narrower Right Sidebar) */}
            <Grid
                templateColumns={fullscreen ? { base: '1fr' } : { base: '1fr', md: 'minmax(0, 62%) minmax(260px, 38%)', xl: 'minmax(0, 68%) minmax(310px, 32%)' }}
                gap={4}
                alignItems="start"
            >
                {/* LEFT COLUMN: Rich-Text WYSIWYG Editor */}
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" overflow="hidden" display="flex" flexDirection="column">
                    {/* Grouped Rich Formatting Toolbar */}
                    <Flex
                        px={3}
                        py={2.5}
                        bg="#F8FAFC"
                        borderBottomWidth="1px"
                        borderColor="#E5EAF2"
                        gap={1.5}
                        flexWrap="wrap"
                        align="center"
                    >
                        <Box
                            as="select"
                            h="30px"
                            px={2}
                            borderRadius="lg"
                            borderWidth="1px"
                            borderColor="#D0D5DD"
                            bg="white"
                            fontSize="xs"
                            fontWeight="700"
                            color="#344054"
                            onChange={(e) => {
                                if (e.target.value) execCmd('formatBlock', e.target.value);
                                e.target.value = '';
                            }}
                            defaultValue=""
                        >
                            <option value="" disabled>Block Format</option>
                            <option value="P">Paragraph</option>
                            <option value="H1">Heading 1 (H1)</option>
                            <option value="H2">Heading 2 (H2)</option>
                            <option value="H3">Heading 3 (H3)</option>
                            <option value="H4">Heading 4 (H4)</option>
                            <option value="H5">Heading 5 (H5)</option>
                            <option value="H6">Heading 6 (H6)</option>
                            <option value="BLOCKQUOTE">Blockquote</option>
                        </Box>

                        <HStack gap={0.5} bg="white" px={1} py={0.5} borderRadius="lg" borderWidth="1px" borderColor="#E5EAF2">
                            <ToolbarBtn label="B" title="Bold (Ctrl+B)" bold onClick={() => execCmd('bold')} />
                            <ToolbarBtn label="I" title="Italic (Ctrl+I)" italic onClick={() => execCmd('italic')} />
                            <ToolbarBtn label="U" title="Underline (Ctrl+U)" underline onClick={() => execCmd('underline')} />
                            <ToolbarBtn label="S" title="Strikethrough" strike onClick={() => execCmd('strikeThrough')} />
                            <ToolbarBtn label="x²" title="Superscript" onClick={() => execCmd('superscript')} />
                            <ToolbarBtn label="x₂" title="Subscript" onClick={() => execCmd('subscript')} />
                            <ToolbarBtn label="Tx" title="Clear Formatting" onClick={() => execCmd('removeFormat')} />
                        </HStack>

                        <HStack gap={0.5} bg="white" px={1} py={0.5} borderRadius="lg" borderWidth="1px" borderColor="#E5EAF2">
                            <ToolbarBtn label="≡L" title="Align Left" onClick={() => execCmd('justifyLeft')} />
                            <ToolbarBtn label="≡C" title="Align Center" onClick={() => execCmd('justifyCenter')} />
                            <ToolbarBtn label="≡R" title="Align Right" onClick={() => execCmd('justifyRight')} />
                            <ToolbarBtn label="≡J" title="Justify" onClick={() => execCmd('justifyFull')} />
                        </HStack>

                        <HStack gap={0.5} bg="white" px={1} py={0.5} borderRadius="lg" borderWidth="1px" borderColor="#E5EAF2">
                            <ToolbarBtn label="• List" title="Bulleted List" onClick={() => execCmd('insertUnorderedList')} />
                            <ToolbarBtn label="1. List" title="Numbered List" onClick={() => execCmd('insertOrderedList')} />
                            <ToolbarBtn label="☑" title="Checklist" onClick={handleInsertChecklist} />
                        </HStack>

                        <HStack gap={1} bg="white" px={1.5} py={0.5} borderRadius="lg" borderWidth="1px" borderColor="#E5EAF2">
                            <input
                                type="color"
                                value={textColor}
                                title="Text Color"
                                style={{ width: '20px', height: '20px', border: 'none', background: 'transparent', cursor: 'pointer' }}
                                onChange={(e) => {
                                    setTextColor(e.target.value);
                                    execCmd('foreColor', e.target.value);
                                }}
                            />
                            <input
                                type="color"
                                value={highlightColor}
                                title="Highlight Color"
                                style={{ width: '20px', height: '20px', border: 'none', background: 'transparent', cursor: 'pointer' }}
                                onChange={(e) => {
                                    setHighlightColor(e.target.value);
                                    execCmd('hiliteColor', e.target.value);
                                }}
                            />
                        </HStack>

                        <HStack gap={0.5} bg="white" px={1} py={0.5} borderRadius="lg" borderWidth="1px" borderColor="#E5EAF2">
                            <ToolbarBtn label="🔗" title="Insert / Edit Hyperlink" onClick={() => { captureSelection(); setToolInput({ url: '', label: '', rows: '3', cols: '3' }); setActiveToolModal('link'); }} />
                            <ToolbarBtn label="Unlink" title="Remove Link" onClick={() => execCmd('unlink')} />
                            <Button
                                type="button"
                                size="xs"
                                variant="ghost"
                                h="26px"
                                px={2}
                                borderRadius="md"
                                bg="#EFF6FF"
                                color="#155EEF"
                                fontSize="xs"
                                fontWeight="700"
                                _hover={{ bg: '#DBEAFE' }}
                                title="Add Media from Media Vault or Upload New"
                                onClick={() => { captureSelection(); openMediaPicker('inline', 'vault'); }}
                            >
                                <HStack gap={1}>
                                    <ImageIcon size={13} />
                                    <span>Add Media</span>
                                </HStack>
                            </Button>
                            <ToolbarBtn label="▶" title="Embed Video" onClick={() => { captureSelection(); setToolInput({ url: '', label: '', rows: '3', cols: '3' }); setActiveToolModal('video'); }} />
                            <ToolbarBtn label="⊞" title="Insert Table" onClick={() => { captureSelection(); setToolInput({ url: '', label: '', rows: '3', cols: '3' }); setActiveToolModal('table'); }} />
                            <ToolbarBtn label="—" title="Divider" onClick={() => execCmd('insertHorizontalRule')} />
                            <ToolbarBtn label="</>" title="Code Block" onClick={handleInsertCodeBlock} />
                        </HStack>

                        <HStack gap={0.5} bg="white" px={1} py={0.5} borderRadius="lg" borderWidth="1px" borderColor="#E5EAF2">
                            <ToolbarBtn label="↶" title="Undo" onClick={() => execCmd('undo')} />
                            <ToolbarBtn label="↷" title="Redo" onClick={() => execCmd('redo')} />
                            <ToolbarBtn label={htmlSourceMode ? 'Visual' : 'HTML'} title="Toggle Visual / HTML Source" onClick={() => setHtmlSourceMode((p) => !p)} />
                            <ToolbarBtn label={fullscreen ? 'Exit' : '⛶'} title="Toggle Fullscreen Editor" onClick={() => setFullscreen((p) => !p)} />
                        </HStack>
                    </Flex>

                    {/* Active Inline Insert Bar (Link / Video / Table) */}
                    {activeToolModal && (
                        <Flex px={4} py={2.5} bg="#EFF6FF" borderBottomWidth="1px" borderColor="#B2DDFF" gap={2} align="center" flexWrap="wrap">
                            {activeToolModal === 'link' && (
                                <>
                                    <Input size="xs" w="200px" bg="white" borderRadius="lg" placeholder="https://example.com" value={toolInput.url} onChange={(e) => setToolInput((p) => ({ ...p, url: e.target.value }))} />
                                    <Input size="xs" w="150px" bg="white" borderRadius="lg" placeholder="Link label (optional)" value={toolInput.label} onChange={(e) => setToolInput((p) => ({ ...p, label: e.target.value }))} />
                                </>
                            )}
                            {activeToolModal === 'video' && (
                                <Input size="xs" w="260px" bg="white" borderRadius="lg" placeholder="Paste YouTube or Vimeo URL..." value={toolInput.url} onChange={(e) => setToolInput((p) => ({ ...p, url: e.target.value }))} />
                            )}
                            {activeToolModal === 'table' && (
                                <>
                                    <Text fontSize="xs" fontWeight="700">Rows:</Text>
                                    <Input size="xs" w="60px" type="number" bg="white" borderRadius="lg" value={toolInput.rows} onChange={(e) => setToolInput((p) => ({ ...p, rows: e.target.value }))} />
                                    <Text fontSize="xs" fontWeight="700">Cols:</Text>
                                    <Input size="xs" w="60px" type="number" bg="white" borderRadius="lg" value={toolInput.cols} onChange={(e) => setToolInput((p) => ({ ...p, cols: e.target.value }))} />
                                </>
                            )}
                            <Button size="xs" bg="#155EEF" color="white" borderRadius="lg" onClick={applyToolModal}>Insert</Button>
                            <Button size="xs" variant="ghost" onClick={() => setActiveToolModal(null)}>Cancel</Button>
                        </Flex>
                    )}

                    {/* Main Writing Surface */}
                    <Box p={{ base: 4, md: 6 }} flex={1} minH={fullscreen ? '72vh' : '560px'}>
                        {htmlSourceMode ? (
                            <Textarea
                                value={form.content}
                                onChange={(e) => updateField('content', e.target.value)}
                                fontFamily="monospace"
                                fontSize="xs"
                                minH="520px"
                                borderRadius="xl"
                            />
                        ) : (
                            <Box
                                ref={editorRef}
                                contentEditable
                                suppressContentEditableWarning
                                onInput={syncFromEditorDom}
                                onBlur={() => { captureSelection(); syncFromEditorDom(); }}
                                onKeyUp={captureSelection}
                                onMouseUp={captureSelection}
                                minH="520px"
                                outline="none"
                                fontSize="md"
                                lineHeight="1.75"
                                color="#1D2939"
                                css={{
                                    '& h1': { fontSize: '1.85rem', fontWeight: 800, margin: '1rem 0 0.5rem', color: '#101828' },
                                    '& h2': { fontSize: '1.45rem', fontWeight: 800, margin: '1rem 0 0.5rem', color: '#101828' },
                                    '& h3': { fontSize: '1.2rem', fontWeight: 700, margin: '0.85rem 0 0.4rem', color: '#101828' },
                                    '& blockquote': { borderLeft: '4px solid #155EEF', paddingLeft: '14px', color: '#475467', margin: '12px 0', fontStyle: 'italic' },
                                    '& ul, & ol': { paddingLeft: '24px', margin: '10px 0' },
                                    '& p': { margin: '0 0 12px' },
                                }}
                            />
                        )}
                    </Box>

                    {/* Footer Telemetry Bar */}
                    <Flex px={5} py={2.5} bg="#F8FAFC" borderTopWidth="1px" borderColor="#E5EAF2" justify="space-between" align="center" flexWrap="wrap" gap={2}>
                        <HStack gap={4} fontSize="xs" color="#667085" fontWeight="600">
                            <Text>{wordCount.toLocaleString()} words</Text>
                            <Text>~{readMinutes} min read</Text>
                            {h1Count > 1 && (
                                <Text color="#F79009">Tip: Multiple H1 tags detected in body ({h1Count}); prefer H2/H3 subsections.</Text>
                            )}
                        </HStack>
                        <Text fontSize="2xs" color="#98A2B3">Rich HTML sanitized automatically on save</Text>
                    </Flex>
                </Box>

                {/* RIGHT COLUMN: Publishing Settings -> Category -> Tags -> Featured Image */}
                {!fullscreen && (
                    <VStack align="stretch" gap={4}>
                        {/* 1. Publishing Settings */}
                        <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={4}>
                            <Text fontSize="sm" fontWeight="800" color="#101828" mb={3}>
                                Publishing Settings
                            </Text>
                            <VStack align="stretch" gap={3}>
                                <Box>
                                    <Text fontSize="xs" fontWeight="700" color="#344054" mb={1}>Post Status</Text>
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
                                        fontWeight="700"
                                        value={form.status}
                                        onChange={(e) => updateField('status', e.target.value)}
                                    >
                                        <option value="published">Publish Immediately</option>
                                        <option value="draft">Draft</option>
                                        <option value="pending_review">Pending Review</option>
                                        <option value="scheduled">Schedule Publication</option>
                                        <option value="archived">Archived</option>
                                    </Box>
                                </Box>

                                {form.status === 'scheduled' && (
                                    <Box>
                                        <Text fontSize="xs" fontWeight="700" color="#344054" mb={1}>Schedule Date & Time</Text>
                                        <MigratePayDatePicker
                                            size="sm"
                                            borderRadius="xl"
                                            enableTime
                                            placeholder="Select publish date & time"
                                            value={form.scheduled_at}
                                            onChange={(val) => updateField('scheduled_at', val)}
                                        />
                                    </Box>
                                )}

                                <Flex justify="space-between" align="center">
                                    <Text fontSize="xs" fontWeight="600" color="#344054">Allow Comments</Text>
                                    <input
                                        type="checkbox"
                                        checked={form.allow_comments}
                                        onChange={(e) => updateField('allow_comments', e.target.checked)}
                                    />
                                </Flex>

                                <Flex justify="space-between" align="center">
                                    <Text fontSize="xs" fontWeight="600" color="#344054">Featured Article</Text>
                                    <input
                                        type="checkbox"
                                        checked={form.is_featured}
                                        onChange={(e) => updateField('is_featured', e.target.checked)}
                                    />
                                </Flex>
                            </VStack>
                        </Box>

                        {/* 2. Category */}
                        <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={4}>
                            <Text fontSize="sm" fontWeight="800" color="#101828" mb={2.5}>
                                Category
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
                                value={form.category}
                                onChange={(e) => updateField('category', e.target.value)}
                            >
                                {categoryOptions.map((c) => (
                                    <option key={c} value={c}>{c}</option>
                                ))}
                            </Box>
                            <HStack mt={2} gap={1.5}>
                                <Input
                                    size="xs"
                                    borderRadius="lg"
                                    placeholder="Or add new category..."
                                    value={customCategory}
                                    onChange={(e) => setCustomCategory(e.target.value)}
                                />
                                <Button
                                    size="xs"
                                    variant="outline"
                                    borderRadius="lg"
                                    onClick={() => {
                                        if (customCategory.trim()) {
                                            updateField('category', customCategory.trim());
                                            setCustomCategory('');
                                        }
                                    }}
                                >
                                    Use
                                </Button>
                            </HStack>
                        </Box>

                        {/* 3. Tags */}
                        <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={4}>
                            <Text fontSize="sm" fontWeight="800" color="#101828" mb={2.5}>
                                Tags
                            </Text>
                            <Flex gap={1.5} flexWrap="wrap" mb={form.tags.length > 0 ? 2 : 0}>
                                {form.tags.map((tag) => (
                                    <Badge
                                        key={tag}
                                        bg="#EFF6FF"
                                        color="#155EEF"
                                        borderRadius="full"
                                        px={2.5}
                                        py={0.5}
                                        fontSize="2xs"
                                        fontWeight="700"
                                        cursor="pointer"
                                        onClick={() => updateField('tags', form.tags.filter((t) => t !== tag))}
                                    >
                                        {tag} ×
                                    </Badge>
                                ))}
                            </Flex>
                            <Input
                                size="sm"
                                borderRadius="xl"
                                value={tagInput}
                                onChange={(e) => setTagInput(e.target.value)}
                                onKeyDown={handleAddTag}
                                placeholder="Type tag & press Enter..."
                            />
                        </Box>

                        {/* 4. Featured Image (Drag & Drop + Media Vault + Alt Text) */}
                        <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={4}>
                            <Text fontSize="sm" fontWeight="800" color="#101828" mb={2.5}>
                                Featured Image
                            </Text>
                            <input type="file" accept="image/*" ref={uploadFeaturedRef} style={{ display: 'none' }} onChange={handleDirectFeaturedUpload} />
                            <Box
                                onDragOver={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setFeaturedDragOver(true);
                                }}
                                onDragLeave={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setFeaturedDragOver(false);
                                }}
                                onDrop={handleFeaturedDrop}
                                borderRadius="xl"
                                borderWidth={featuredDragOver ? '2px' : '1px'}
                                borderStyle={form.featured_image && !featuredDragOver ? 'solid' : 'dashed'}
                                borderColor={featuredDragOver ? '#155EEF' : form.featured_image ? '#E5EAF2' : '#CBD5E1'}
                                bg={featuredDragOver ? '#EFF6FF' : form.featured_image ? 'transparent' : '#F8FAFC'}
                                overflow="hidden"
                                mb={2.5}
                                transition="all 0.15s ease"
                                position="relative"
                            >
                                {form.featured_image ? (
                                    <Box
                                        position="relative"
                                        cursor="pointer"
                                        title="Click to select or upload featured image in Media Vault"
                                        onClick={() => openMediaPicker('featured', 'vault')}
                                    >
                                        <img
                                            src={form.featured_image}
                                            alt={form.featured_image_alt || form.title}
                                            style={{ width: '100%', height: '140px', objectFit: 'cover', display: 'block', opacity: featuredDragOver ? 0.5 : 1 }}
                                        />
                                        {featuredDragOver && (
                                            <Flex position="absolute" inset={0} align="center" justify="center" bg="rgba(21, 94, 239, 0.14)">
                                                <Text fontSize="xs" fontWeight="800" color="#155EEF" bg="white" px={3} py={1} borderRadius="full">
                                                    Drop image to replace
                                                </Text>
                                            </Flex>
                                        )}
                                    </Box>
                                ) : (
                                    <Flex
                                        h="104px"
                                        direction="column"
                                        align="center"
                                        justify="center"
                                        px={3}
                                        textAlign="center"
                                        cursor="pointer"
                                        onClick={() => openMediaPicker('featured', 'vault')}
                                    >
                                        <Text fontSize="xs" fontWeight="700" color={featuredDragOver ? '#155EEF' : '#475467'}>
                                            {featuredDragOver ? 'Drop image here to upload' : 'Drag & drop featured image here'}
                                        </Text>
                                        <Text fontSize="2xs" color="#667085" mt={0.5}>
                                            or click to open Media Vault &amp; upload
                                        </Text>
                                    </Flex>
                                )}
                            </Box>
                            <HStack gap={1.5} flexWrap="wrap" mb={3}>
                                <Button size="xs" bg="#EFF6FF" color="#155EEF" borderRadius="lg" onClick={() => openMediaPicker('featured', 'vault')}>
                                    Media Vault
                                </Button>
                                <Button size="xs" variant="outline" borderRadius="lg" onClick={() => openMediaPicker('featured', 'upload')}>
                                    {form.featured_image ? 'Replace Image' : 'Upload New'}
                                </Button>
                                {form.featured_image && (
                                    <Button size="xs" variant="ghost" color="#F04438" onClick={() => updateField('featured_image', '')}>
                                        Remove
                                    </Button>
                                )}
                            </HStack>

                            <Text fontSize="2xs" fontWeight="700" color="#344054" mb={1}>
                                Featured Image Alt Text (Accessibility)
                            </Text>
                            <Input
                                size="xs"
                                borderRadius="lg"
                                value={form.featured_image_alt}
                                onChange={(e) => updateField('featured_image_alt', e.target.value)}
                                placeholder="Describe the image for screen readers..."
                            />
                        </Box>
                    </VStack>
                )}
            </Grid>

            {/* SECTION C — Full-Width Excerpt / Summary Below Two-Column Content */}
            {!fullscreen && (
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={4}>
                    <Flex justify="space-between" mb={1.5}>
                        <Text fontSize="sm" fontWeight="800" color="#101828">Excerpt / Summary</Text>
                        <Text fontSize="2xs" color="#667085">{form.excerpt.length}/300</Text>
                    </Flex>
                    <Textarea
                        size="sm"
                        rows={3}
                        borderRadius="xl"
                        value={form.excerpt}
                        onChange={(e) => updateField('excerpt', e.target.value)}
                        placeholder="Short summary displayed on cards and meta fallbacks..."
                    />
                </Box>
            )}

            {/* SECTION D — Full-Width SEO & Social Metadata Directly Underneath Excerpt */}
            {!fullscreen && (
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={{ base: 4, md: 5 }}>
                    <Text fontSize="sm" fontWeight="800" color="#101828" mb={3.5}>
                        SEO & Social Metadata
                    </Text>
                    <SimpleGrid columns={{ base: 1, lg: 2 }} gap={5} alignItems="start">
                        <VStack align="stretch" gap={3}>
                            <Box>
                                <Flex justify="space-between" mb={1}>
                                    <Text fontSize="xs" fontWeight="700" color="#344054">Meta Title</Text>
                                    <Text fontSize="2xs" color={seoTitle.length > 65 ? '#F79009' : '#667085'}>
                                        {form.meta_title.length}/60
                                    </Text>
                                </Flex>
                                <Input
                                    size="sm"
                                    borderRadius="xl"
                                    value={form.meta_title}
                                    onChange={(e) => updateField('meta_title', e.target.value)}
                                    placeholder="Recommended 50–60 chars"
                                />
                            </Box>

                            <Box>
                                <Flex justify="space-between" mb={1}>
                                    <Text fontSize="xs" fontWeight="700" color="#344054">Meta Description</Text>
                                    <Text fontSize="2xs" color={form.meta_description.length > 160 ? '#F79009' : '#667085'}>
                                        {form.meta_description.length}/160
                                    </Text>
                                </Flex>
                                <Textarea
                                    size="sm"
                                    rows={3}
                                    borderRadius="xl"
                                    value={form.meta_description}
                                    onChange={(e) => updateField('meta_description', e.target.value)}
                                    placeholder="Concise summary for search snippets..."
                                />
                            </Box>

                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#344054" mb={1}>Focus Keyword</Text>
                                <Input
                                    size="sm"
                                    borderRadius="xl"
                                    value={form.focus_keyword}
                                    onChange={(e) => updateField('focus_keyword', e.target.value)}
                                    placeholder="e.g. cross-border payments"
                                />
                                {kw && (
                                    <HStack gap={2} mt={1.5} flexWrap="wrap">
                                        <Badge fontSize="10px" colorPalette={kwInTitle ? 'green' : 'gray'}>
                                            {kwInTitle ? '✓ In Title' : 'Missing in Title'}
                                        </Badge>
                                        <Badge fontSize="10px" colorPalette={kwInDesc ? 'green' : 'gray'}>
                                            {kwInDesc ? '✓ In Meta Desc' : 'Not in Meta Desc'}
                                        </Badge>
                                        <Badge fontSize="10px" colorPalette={kwInBody ? 'green' : 'gray'}>
                                            {kwInBody ? '✓ In Content' : 'Not in Content'}
                                        </Badge>
                                    </HStack>
                                )}
                            </Box>

                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#344054" mb={1}>Canonical URL (Optional)</Text>
                                <Input
                                    size="sm"
                                    borderRadius="xl"
                                    value={form.canonical_url}
                                    onChange={(e) => updateField('canonical_url', e.target.value)}
                                    placeholder={`https://migratepay.com/blog/${form.slug || 'article'}`}
                                />
                            </Box>

                            {/* Robots */}
                            <SimpleGrid columns={2} gap={2}>
                                <Flex align="center" justify="space-between" p={2} bg="#F8FAFC" borderRadius="lg">
                                    <Text fontSize="2xs" fontWeight="700">Index</Text>
                                    <input type="checkbox" checked={form.robots_index} onChange={(e) => updateField('robots_index', e.target.checked)} />
                                </Flex>
                                <Flex align="center" justify="space-between" p={2} bg="#F8FAFC" borderRadius="lg">
                                    <Text fontSize="2xs" fontWeight="700">Follow</Text>
                                    <input type="checkbox" checked={form.robots_follow} onChange={(e) => updateField('robots_follow', e.target.checked)} />
                                </Flex>
                            </SimpleGrid>
                        </VStack>

                        <VStack align="stretch" gap={4}>
                            {/* Google SERP Live Preview */}
                            <Box p={3.5} borderRadius="xl" bg="#F8FAFC" borderWidth="1px" borderColor="#E5EAF2">
                                <Text fontSize="10px" fontWeight="800" color="#667085" textTransform="uppercase" mb={1}>
                                    Search Result Preview
                                </Text>
                                <Text fontSize="xs" fontWeight="700" color="#1A0DAB" truncate>
                                    {seoTitle} | MigratePay
                                </Text>
                                <Text fontSize="10px" color="#006621" truncate>
                                    {form.canonical_url || `${window.location.origin}/blog/${form.slug || 'post-slug'}`}
                                </Text>
                                <Text fontSize="11px" color="#545454" mt={0.5} lineHeight="1.35">
                                    {seoDesc.slice(0, 155)}
                                </Text>
                            </Box>

                            {/* Open Graph */}
                            <Box pt={3} borderTopWidth="1px" borderColor="#F2F4F7">
                                <Text fontSize="xs" fontWeight="800" color="#101828" mb={2}>
                                    Open Graph / Social Sharing
                                </Text>
                                <VStack align="stretch" gap={2.5}>
                                    <Input
                                        size="xs"
                                        borderRadius="lg"
                                        placeholder="OG Title (defaults to Meta Title)"
                                        value={form.og_title}
                                        onChange={(e) => updateField('og_title', e.target.value)}
                                    />
                                    <Textarea
                                        size="xs"
                                        rows={2}
                                        borderRadius="lg"
                                        placeholder="OG Description"
                                        value={form.og_description}
                                        onChange={(e) => updateField('og_description', e.target.value)}
                                    />
                                    <HStack gap={1.5}>
                                        <Input
                                            size="xs"
                                            borderRadius="lg"
                                            placeholder="OG Image URL"
                                            value={form.og_image}
                                            onChange={(e) => updateField('og_image', e.target.value)}
                                        />
                                        <Button size="xs" bg="#EFF6FF" color="#155EEF" onClick={() => openMediaPicker('og', 'vault')}>
                                            Vault
                                        </Button>
                                    </HStack>
                                </VStack>
                            </Box>
                        </VStack>
                    </SimpleGrid>
                </Box>
            )}

            {/* Media Vault Picker Modal */}
            <MediaPickerModal
                isOpen={Boolean(mediaPickerTarget)}
                target={mediaPickerTarget || 'featured'}
                initialTab={mediaPickerTab}
                onClose={() => setMediaPickerTarget(null)}
                onSelect={handleMediaSelected}
            />

            {/* Frontend Article Preview Modal */}
            {previewOpen && (
                <Flex
                    position="fixed"
                    inset={0}
                    bg="rgba(16, 24, 40, 0.65)"
                    zIndex={1250}
                    align="center"
                    justify="center"
                    p={4}
                    onClick={() => setPreviewOpen(false)}
                >
                    <Box
                        bg="white"
                        borderRadius="2xl"
                        w="100%"
                        maxW="860px"
                        maxH="90vh"
                        overflowY="auto"
                        p={{ base: 5, md: 8 }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <Flex justify="space-between" align="center" mb={5} pb={3} borderBottomWidth="1px" borderColor="#E5EAF2" gap={2} flexWrap="wrap">
                            <HStack gap={2} flexWrap="wrap">
                                <Badge bg="#EFF6FF" color="#155EEF" borderRadius="full" px={3} py={1} fontSize="xs" fontWeight="700">
                                    Instant Preview • {form.category || 'General'}
                                </Badge>
                                <Badge
                                    bg={form.status === 'published' ? '#ECFDF3' : form.status === 'pending_review' ? '#EEF2FF' : '#FFFAEB'}
                                    color={form.status === 'published' ? '#067647' : form.status === 'pending_review' ? '#3730A3' : '#B54708'}
                                    borderRadius="full"
                                    px={2.5}
                                    py={1}
                                    fontSize="2xs"
                                    fontWeight="800"
                                    textTransform="uppercase"
                                >
                                    {String(form.status || 'draft').replace('_', ' ')}
                                </Badge>
                            </HStack>
                            <HStack gap={2}>
                                <Button
                                    size="xs"
                                    bg="#155EEF"
                                    color="white"
                                    borderRadius="lg"
                                    onClick={async () => {
                                        let currentSlug = form.slug || slugify(form.title);
                                        if (!postIdRef.current || saveState === 'unsaved') {
                                            const saved = await savePost(form.status || 'draft');
                                            if (!saved?.slug) return;
                                            currentSlug = saved.slug;
                                        }
                                        const url = form.status === 'published'
                                            ? `/blog/${currentSlug}`
                                            : `/blog/${currentSlug}?preview=1`;
                                        window.open(url, '_blank', 'noopener,noreferrer');
                                    }}
                                >
                                    Open Live Page Preview ↗
                                </Button>
                                <Button size="xs" variant="outline" onClick={() => setPreviewOpen(false)}>Close Preview</Button>
                            </HStack>
                        </Flex>

                        <Text as="h1" fontSize={{ base: '2xl', md: '3xl' }} fontWeight="900" color="#101828" lineHeight="1.2">
                            {form.title || 'Untitled Article'}
                        </Text>
                        {form.excerpt && (
                            <Text fontSize="md" color="#475467" mt={3} lineHeight="1.6">
                                {form.excerpt}
                            </Text>
                        )}
                        {form.featured_image && (
                            <Box borderRadius="xl" overflow="hidden" my={5} borderWidth="1px" borderColor="#E5EAF2">
                                <img src={form.featured_image} alt={form.featured_image_alt || form.title} style={{ width: '100%', maxHeight: '380px', objectFit: 'cover' }} />
                            </Box>
                        )}
                        <Box
                            fontSize="md"
                            lineHeight="1.75"
                            color="#1D2939"
                            mt={4}
                            dangerouslySetInnerHTML={{ __html: form.content }}
                        />
                    </Box>
                </Flex>
            )}
        </Box>
    );
};

const ToolbarBtn = ({ label, title, onClick, bold, italic, underline, strike }) => (
    <Button
        type="button"
        size="xs"
        variant="ghost"
        h="26px"
        minW="26px"
        px={1.5}
        fontSize="xs"
        fontWeight={bold ? '900' : '600'}
        fontStyle={italic ? 'italic' : 'normal'}
        textDecoration={underline ? 'underline' : strike ? 'line-through' : 'none'}
        color="#344054"
        _hover={{ bg: '#EFF6FF', color: '#155EEF' }}
        onClick={onClick}
        title={title}
    >
        {label}
    </Button>
);

export default BlogEditorWorkspace;
