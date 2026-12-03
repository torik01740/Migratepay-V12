import React, { useState, useEffect, useRef, useCallback } from 'react';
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
} from '@chakra-ui/react';
import adminApi from '../../../services/adminApi';
import { toaster } from '../../../components/feedback/toaster';
import {
    PlusIcon,
    FileIcon,
    DownloadIcon,
    CloseIcon,
    CheckCircleIcon,
} from '../../../components/common/Icons';

const MediaHeroSvg = () => (
    <svg width="124" height="84" viewBox="0 0 124 84" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="8" y="20" width="60" height="46" rx="10" fill="#F59E0B" />
        <path d="M8 22C8 17.58 11.58 14 16 14H32L38 20H62C65.31 20 68 22.69 68 26V30H8V22Z" fill="#FBBF24" />
        <rect x="36" y="10" width="44" height="34" rx="8" fill="#FFFFFF" fillOpacity="0.94" />
        <circle cx="48" cy="21" r="4" fill="#38BDF8" />
        <path d="M41 38L52 26L61 34L68 28L75 38H41Z" fill="#155EEF" fillOpacity="0.85" />
        <rect x="64" y="42" width="46" height="32" rx="8" fill="#1D4ED8" stroke="#93C5FD" strokeWidth="1.5" />
        <polygon points="82,51 96,58 82,65" fill="#FFFFFF" />
    </svg>
);

const CATEGORIES = [
    { key: 'all', label: 'All Files' },
    { key: 'image', label: 'Images' },
    { key: 'video', label: 'Videos' },
    { key: 'audio', label: 'Audio' },
    { key: 'pdf', label: 'PDFs' },
    { key: 'document', label: 'Documents' },
    { key: 'archive', label: 'Archives' },
];

const FileTypeGlyph = ({ item, size = 34 }) => {
    const ext = String(item.extension || 'FILE').toUpperCase();
    const cat = item.category;
    const badgeColor = cat === 'pdf' ? '#EF4444' : cat === 'video' ? '#2563EB' : cat === 'audio' ? '#7C3AED' : cat === 'archive' ? '#D97706' : '#0284C7';
    return (
        <Flex direction="column" align="center" justify="center" h="100%" w="100%" bg="#F1F5F9" gap={1.5}>
            <Flex
                px={3}
                py={1.5}
                borderRadius="xl"
                bg={badgeColor}
                color="white"
                fontSize={size > 30 ? 'xs' : '2xs'}
                fontWeight="900"
                letterSpacing="0.06em"
                boxShadow="0 4px 10px rgba(16,24,40,0.12)"
            >
                {ext}
            </Flex>
            <Text fontSize="10px" color="#667085" fontWeight="700" textTransform="uppercase">
                {cat}
            </Text>
        </Flex>
    );
};

export const MediaModule = () => {
    const fileInputRef = useRef(null);
    const replaceInputRef = useRef(null);

    const [mediaItems, setMediaItems] = useState([]);
    const [counts, setCounts] = useState({ all: 0, image: 0, video: 0, audio: 0, pdf: 0, document: 0, archive: 0 });
    const [storage, setStorage] = useState(null);
    const [maxUploadMb, setMaxUploadMb] = useState(10);
    const [pagination, setPagination] = useState({ total: 0, current_page: 1, last_page: 1, from: 0, to: 0 });

    const [search, setSearch] = useState('');
    const [category, setCategory] = useState('all');
    const [status, setStatus] = useState('all');
    const [sort, setSort] = useState('latest');
    const [viewMode, setViewMode] = useState('grid');
    const [page, setPage] = useState(1);

    const [loading, setLoading] = useState(true);
    const [dragActive, setDragActive] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [failedFiles, setFailedFiles] = useState([]);

    const [selectedIds, setSelectedIds] = useState([]);
    const [activeFile, setActiveFile] = useState(null);
    const [previewItem, setPreviewItem] = useState(null);
    const [editForm, setEditForm] = useState({ display_name: '', alt_text: '', caption: '', description: '', category: 'image', status: 'active' });
    const [savingMeta, setSavingMeta] = useState(false);

    const fetchMedia = useCallback(async () => {
        setLoading(true);
        try {
            const res = await adminApi.getMedia({
                search: search.trim() || undefined,
                category,
                status,
                sort,
                page,
                per_page: 12,
            });
            if (res?.success) {
                const list = res.media || [];
                setMediaItems(list);
                setCounts(res.counts || {});
                setStorage(res.storage || null);
                setMaxUploadMb(res.max_upload_mb || 10);
                setPagination(res.pagination || { total: 0, current_page: 1, last_page: 1, from: 0, to: 0 });
                if (list.length > 0 && !activeFile) {
                    selectFileForInspector(list[0]);
                }
            }
        } catch (err) {
            console.error('Failed to load Media Vault:', err);
        } finally {
            setLoading(false);
        }
    }, [search, category, status, sort, page]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        fetchMedia();
    }, [fetchMedia]);

    const selectFileForInspector = (item) => {
        setActiveFile(item);
        setEditForm({
            display_name: item.display_name || item.original_name || '',
            alt_text: item.alt_text || '',
            caption: item.caption || '',
            description: item.description || '',
            category: item.category || 'other',
            status: item.status || 'active',
        });
    };

    const uploadFileList = async (filesList) => {
        const files = Array.from(filesList || []);
        if (files.length === 0) return;

        setUploading(true);
        setUploadProgress(0);
        setFailedFiles([]);

        const fd = new FormData();
        files.forEach((f) => fd.append('files[]', f));

        try {
            const res = await adminApi.uploadMedia(fd, (evt) => {
                if (evt.total) {
                    setUploadProgress(Math.round((evt.loaded / evt.total) * 100));
                }
            });
            if (res?.success) {
                toaster.create({
                    title: 'Upload Complete',
                    description: res.message || `${files.length} file(s) uploaded.`,
                    type: 'success',
                });
                if (Array.isArray(res.errors) && res.errors.length > 0) {
                    setFailedFiles(files);
                    toaster.create({ title: 'Partial Warnings', description: res.errors[0], type: 'warning' });
                }
                if (res.media) selectFileForInspector(res.media);
                setPage(1);
                fetchMedia();
            }
        } catch (err) {
            setFailedFiles(files);
            toaster.create({
                title: 'Upload Failed',
                description: err.response?.data?.message || 'Could not upload selected file(s).',
                type: 'error',
            });
        } finally {
            setUploading(false);
            setUploadProgress(0);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const handleDrop = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setDragActive(false);
        if (e.dataTransfer?.files?.length) {
            uploadFileList(e.dataTransfer.files);
        }
    };

    const handleSaveMetadata = async () => {
        if (!activeFile) return;
        setSavingMeta(true);
        try {
            const res = await adminApi.updateMedia(activeFile.id, editForm);
            if (res?.success && res.media) {
                setActiveFile(res.media);
                setMediaItems((prev) => prev.map((m) => (m.id === res.media.id ? res.media : m)));
                toaster.create({ title: 'Details Saved', description: 'Media metadata updated cleanly.', type: 'success' });
            }
        } catch (err) {
            toaster.create({ title: 'Save Failed', description: err.response?.data?.message || 'Error updating metadata.', type: 'error' });
        } finally {
            setSavingMeta(false);
        }
    };

    const handleReplaceFile = async (e) => {
        const file = e.target.files?.[0];
        if (!file || !activeFile) return;
        const fd = new FormData();
        fd.append('file', file);
        try {
            const res = await adminApi.replaceMedia(activeFile.id, fd);
            if (res?.success && res.media) {
                selectFileForInspector(res.media);
                fetchMedia();
                toaster.create({ title: 'Asset Replaced', description: 'Original URL and references preserved.', type: 'success' });
            }
        } catch (err) {
            toaster.create({ title: 'Replace Failed', description: err.response?.data?.message || 'Could not replace file.', type: 'error' });
        } finally {
            if (replaceInputRef.current) replaceInputRef.current.value = '';
        }
    };

    const handleDelete = async (item) => {
        if (!window.confirm(`Delete "${item.display_name}" from Media Library?`)) return;
        try {
            await adminApi.deleteMedia(item.id, false);
            toaster.create({ title: 'Asset Deleted', description: `"${item.display_name}" removed.`, type: 'success' });
            if (activeFile?.id === item.id) setActiveFile(null);
            fetchMedia();
        } catch (err) {
            if (err.response?.status === 409) {
                const refs = err.response?.data?.references || [];
                const okForce = window.confirm(
                    `Warning: This asset is actively used in:\n• ${refs.join('\n• ')}\n\nDeleting it may break those references. Delete anyway?`
                );
                if (okForce) {
                    await adminApi.deleteMedia(item.id, true);
                    if (activeFile?.id === item.id) setActiveFile(null);
                    fetchMedia();
                }
            } else {
                toaster.create({ title: 'Delete Failed', description: err.response?.data?.message || 'Unable to delete file.', type: 'error' });
            }
        }
    };

    const handleBulkAction = async (action, targetCat = null) => {
        if (selectedIds.length === 0) return;
        if (action === 'delete' && !window.confirm(`Delete ${selectedIds.length} selected files?`)) return;
        try {
            const res = await adminApi.bulkMediaAction({
                action,
                ids: selectedIds,
                category: targetCat || undefined,
            });
            toaster.create({ title: 'Bulk Update Complete', description: res.message || 'Done.', type: 'success' });
            setSelectedIds([]);
            fetchMedia();
        } catch (err) {
            toaster.create({
                title: 'Bulk Safeguard Notice',
                description: err.response?.data?.message || 'Some referenced items were skipped.',
                type: 'warning',
            });
            fetchMedia();
        }
    };

    const copyUrl = (item) => {
        const full = `${window.location.origin}${item.url}`;
        navigator.clipboard?.writeText(full);
        toaster.create({ title: 'Copied Asset URL', description: full, type: 'info' });
    };

    const toggleSelect = (id) => {
        setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };

    const diskPct = Math.min(100, Math.max(0, Number(storage?.disk_used_percent || 0)));

    return (
        <VStack align="stretch" gap={5} pb={10}>
            {/* Hero Banner */}
            <Flex
                borderRadius="2xl"
                bg="linear-gradient(120deg, #071B3A 0%, #155EEF 58%, #4F46E5 100%)"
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
                        <MediaHeroSvg />
                    </Box>
                    <Box>
                        <Text as="h1" fontSize={{ base: 'xl', md: '2xl' }} fontWeight="900" letterSpacing="-0.02em">
                            Media Library
                        </Text>
                        <Text fontSize="sm" color="whiteAlpha.900" mt={0.5}>
                            Manage all your uploaded media files in one place.
                        </Text>
                    </Box>
                </HStack>

                <HStack gap={2}>
                    <input
                        type="file"
                        multiple
                        ref={fileInputRef}
                        style={{ display: 'none' }}
                        onChange={(e) => uploadFileList(e.target.files)}
                    />
                    <Button
                        size="sm"
                        h="40px"
                        px={5}
                        borderRadius="xl"
                        bg="white"
                        color="#155EEF"
                        fontWeight="800"
                        _hover={{ bg: '#EFF6FF' }}
                        onClick={() => fileInputRef.current?.click()}
                        data-testid="media-upload-btn"
                    >
                        <PlusIcon size={15} style={{ marginRight: '6px' }} />
                        Upload Files
                    </Button>
                </HStack>
            </Flex>

            {/* Drag & Drop Upload Zone */}
            <Box
                borderRadius="2xl"
                borderWidth="2px"
                borderStyle="dashed"
                borderColor={dragActive ? '#155EEF' : '#D0D5DD'}
                bg={dragActive ? '#EFF6FF' : 'white'}
                py={7}
                px={5}
                textAlign="center"
                cursor="pointer"
                transition="all 0.16s ease"
                _hover={{ borderColor: '#155EEF', bg: '#F8FAFF' }}
                onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                data-testid="media-dropzone"
            >
                <Flex w={12} h={12} borderRadius="2xl" bg="#EFF6FF" align="center" justify="center" mx="auto" mb={2.5}>
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#155EEF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="16 16 12 12 8 16" />
                        <line x1="12" y1="12" x2="12" y2="21" />
                        <path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3" />
                    </svg>
                </Flex>
                <Text fontSize="md" fontWeight="800" color="#101828">
                    Drag & Drop Files Here
                </Text>
                <Text fontSize="xs" color="#667085" mt={0.5}>
                    or click to browse from your device
                </Text>
                <Text fontSize="2xs" color="#667085" fontWeight="600" mt={2}>
                    Supports: Images (JPG, PNG, WebP, GIF, SVG), Videos (MP4, WebM), Audio (MP3, WAV), PDF, Office Docs & ZIP • Server Max File Size: {maxUploadMb} MB
                </Text>

                {uploading && (
                    <Box maxW="360px" mx="auto" mt={4}>
                        <Box h="6px" bg="#E5EAF2" borderRadius="full" overflow="hidden">
                            <Box h="100%" w={`${uploadProgress}%`} bg="#155EEF" transition="width 0.15s ease" />
                        </Box>
                        <Text fontSize="2xs" fontWeight="700" color="#155EEF" mt={1}>
                            Uploading... {uploadProgress}%
                        </Text>
                    </Box>
                )}

                {failedFiles.length > 0 && !uploading && (
                    <Button
                        mt={3}
                        size="xs"
                        bg="#F04438"
                        color="white"
                        borderRadius="lg"
                        onClick={(e) => {
                            e.stopPropagation();
                            uploadFileList(failedFiles);
                        }}
                    >
                        Retry Failed Upload
                    </Button>
                )}
            </Box>

            {/* Main Media Library Workspace */}
            <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={{ base: 4, md: 6 }}>
                {/* Category Chips */}
                <HStack gap={2} flexWrap="wrap" mb={4}>
                    {CATEGORIES.map((cat) => {
                        const active = category === cat.key;
                        return (
                            <Button
                                key={cat.key}
                                size="xs"
                                h="32px"
                                px={3}
                                borderRadius="full"
                                bg={active ? '#155EEF' : '#F8FAFC'}
                                color={active ? 'white' : '#344054'}
                                borderWidth="1px"
                                borderColor={active ? '#155EEF' : '#E5EAF2'}
                                fontWeight="700"
                                onClick={() => { setCategory(cat.key); setPage(1); }}
                            >
                                {cat.label} ({counts[cat.key] ?? 0})
                            </Button>
                        );
                    })}
                </HStack>

                {/* Search + Status + Sort + View Mode */}
                <Flex justify="space-between" align="center" gap={3} mb={4} flexWrap="wrap">
                    <HStack gap={2} flexWrap="wrap" flex={1}>
                        <Input
                            size="sm"
                            h="36px"
                            w={{ base: '100%', sm: '240px' }}
                            borderRadius="xl"
                            placeholder="Search files by name, type, alt text..."
                            value={search}
                            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                        />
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
                            value={status}
                            onChange={(e) => { setStatus(e.target.value); setPage(1); }}
                        >
                            <option value="all">All Status</option>
                            <option value="active">Active</option>
                            <option value="archived">Archived</option>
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
                            <option value="latest">Sort by: Latest First</option>
                            <option value="oldest">Oldest First</option>
                            <option value="name_asc">Name A–Z</option>
                            <option value="name_desc">Name Z–A</option>
                            <option value="size_desc">Largest First</option>
                            <option value="size_asc">Smallest First</option>
                        </Box>
                    </HStack>

                    <HStack gap={1.5}>
                        <Button
                            size="xs"
                            borderRadius="lg"
                            bg={viewMode === 'grid' ? '#155EEF' : 'white'}
                            color={viewMode === 'grid' ? 'white' : '#475467'}
                            borderWidth="1px"
                            borderColor="#E5EAF2"
                            onClick={() => setViewMode('grid')}
                        >
                            Grid
                        </Button>
                        <Button
                            size="xs"
                            borderRadius="lg"
                            bg={viewMode === 'list' ? '#155EEF' : 'white'}
                            color={viewMode === 'list' ? 'white' : '#475467'}
                            borderWidth="1px"
                            borderColor="#E5EAF2"
                            onClick={() => setViewMode('list')}
                        >
                            List
                        </Button>
                    </HStack>
                </Flex>

                {/* Bulk Selection Bar */}
                {selectedIds.length > 0 && (
                    <Flex mb={4} px={4} py={2.5} borderRadius="xl" bg="#EFF6FF" borderWidth="1px" borderColor="#B2DDFF" justify="space-between" align="center" flexWrap="wrap" gap={2}>
                        <Text fontSize="xs" fontWeight="800" color="#155EEF">{selectedIds.length} item(s) selected</Text>
                        <HStack gap={2} flexWrap="wrap">
                            <Button size="xs" variant="outline" bg="white" borderRadius="lg" onClick={() => handleBulkAction('archive')}>Archive</Button>
                            <Button size="xs" variant="outline" bg="white" borderRadius="lg" onClick={() => handleBulkAction('activate')}>Set Active</Button>
                            <Button size="xs" bg="#F04438" color="white" borderRadius="lg" onClick={() => handleBulkAction('delete')}>Delete Selected</Button>
                        </HStack>
                    </Flex>
                )}

                {/* Media Items */}
                {loading ? (
                    <Flex py={16} justify="center"><Spinner size="lg" color="#155EEF" /></Flex>
                ) : mediaItems.length === 0 ? (
                    <Flex py={14} direction="column" align="center" textAlign="center" bg="#F8FAFC" borderRadius="2xl" borderWidth="1px" borderStyle="dashed" borderColor="#D0D5DD">
                        <FileIcon size={32} color="#98A2B3" />
                        <Text fontSize="sm" fontWeight="800" color="#101828" mt={3}>No media assets found</Text>
                        <Text fontSize="xs" color="#667085" mt={1}>Upload images, PDFs, documents, or videos above to populate your library.</Text>
                    </Flex>
                ) : viewMode === 'grid' ? (
                    <SimpleGrid columns={{ base: 1, sm: 2, md: 3, xl: 4 }} gap={4}>
                        {mediaItems.map((item) => {
                            const selected = activeFile?.id === item.id;
                            return (
                                <Box
                                    key={item.id}
                                    borderRadius="2xl"
                                    borderWidth={selected ? '2px' : '1px'}
                                    borderColor={selected ? '#155EEF' : '#E5EAF2'}
                                    overflow="hidden"
                                    bg="white"
                                    transition="all 0.15s ease"
                                    _hover={{ boxShadow: '0 8px 20px rgba(16,24,40,0.06)' }}
                                    onClick={() => selectFileForInspector(item)}
                                    cursor="pointer"
                                >
                                    <Box h="132px" position="relative" bg="#F1F5F9" overflow="hidden">
                                        {item.category === 'image' ? (
                                            <img
                                                src={item.url}
                                                alt={item.alt_text || item.display_name}
                                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                            />
                                        ) : (
                                            <FileTypeGlyph item={item} />
                                        )}

                                        <Box position="absolute" top={2.5} left={2.5} onClick={(e) => e.stopPropagation()}>
                                            <input
                                                type="checkbox"
                                                checked={selectedIds.includes(item.id)}
                                                onChange={() => toggleSelect(item.id)}
                                            />
                                        </Box>
                                        <Badge
                                            position="absolute"
                                            top={2.5}
                                            right={2.5}
                                            bg={item.status === 'active' ? '#ECFDF3' : '#F2F4F7'}
                                            color={item.status === 'active' ? '#067647' : '#475467'}
                                            borderRadius="full"
                                            px={2}
                                            fontSize="10px"
                                            fontWeight="800"
                                        >
                                            {item.status === 'active' ? 'Active' : 'Archived'}
                                        </Badge>
                                    </Box>

                                    <Box p={3}>
                                        <Text fontSize="xs" fontWeight="800" color="#101828" truncate>
                                            {item.display_name}
                                        </Text>
                                        <Text fontSize="11px" color="#667085" mt={0.5}>
                                            {item.formatted_size} • {item.extension}
                                        </Text>

                                        <HStack gap={1.5} mt={3} onClick={(e) => e.stopPropagation()}>
                                            <Button
                                                size="xs"
                                                flex={1}
                                                bg="#F8FAFC"
                                                color="#344054"
                                                borderWidth="1px"
                                                borderColor="#E5EAF2"
                                                borderRadius="lg"
                                                fontSize="11px"
                                                fontWeight="700"
                                                _hover={{ bg: '#EFF6FF', color: '#155EEF' }}
                                                onClick={() => setPreviewItem(item)}
                                            >
                                                Preview
                                            </Button>
                                            <Button size="xs" flex={1} bg="#EFF6FF" color="#155EEF" borderRadius="lg" fontSize="11px" onClick={() => copyUrl(item)}>
                                                Copy
                                            </Button>
                                            <Button as="a" href={`${item.url}?download=1`} size="xs" variant="outline" borderRadius="lg" fontSize="11px">
                                                DL
                                            </Button>
                                            <Button size="xs" variant="ghost" color="#F04438" borderRadius="lg" fontSize="11px" onClick={() => handleDelete(item)}>
                                                Del
                                            </Button>
                                        </HStack>
                                    </Box>
                                </Box>
                            );
                        })}
                    </SimpleGrid>
                ) : (
                    <VStack align="stretch" gap={2}>
                        {mediaItems.map((item) => (
                            <Flex
                                key={item.id}
                                p={3}
                                borderRadius="xl"
                                borderWidth="1px"
                                borderColor={activeFile?.id === item.id ? '#155EEF' : '#E5EAF2'}
                                align="center"
                                justify="space-between"
                                gap={3}
                                cursor="pointer"
                                _hover={{ bg: '#F8FAFC' }}
                                onClick={() => selectFileForInspector(item)}
                            >
                                <HStack gap={3} minW={0} flex={1}>
                                    <Box onClick={(e) => e.stopPropagation()}>
                                        <input type="checkbox" checked={selectedIds.includes(item.id)} onChange={() => toggleSelect(item.id)} />
                                    </Box>
                                    <Box w="46px" h="46px" borderRadius="lg" overflow="hidden" flexShrink={0}>
                                        {item.category === 'image' ? (
                                            <img src={item.url} alt={item.display_name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                        ) : (
                                            <FileTypeGlyph item={item} size={20} />
                                        )}
                                    </Box>
                                    <Box minW={0}>
                                        <Text fontSize="xs" fontWeight="800" color="#101828" truncate>{item.display_name}</Text>
                                        <Text fontSize="11px" color="#667085">{item.formatted_size} • {item.extension} • {new Date(item.created_at).toLocaleDateString()}</Text>
                                    </Box>
                                </HStack>
                                <HStack gap={1.5} onClick={(e) => e.stopPropagation()}>
                                    <Button size="xs" variant="outline" onClick={() => setPreviewItem(item)}>Preview</Button>
                                    <Button size="xs" bg="#EFF6FF" color="#155EEF" onClick={() => copyUrl(item)}>Copy URL</Button>
                                    <Button size="xs" variant="ghost" color="#F04438" onClick={() => handleDelete(item)}>Delete</Button>
                                </HStack>
                            </Flex>
                        ))}
                    </VStack>
                )}

                {/* Pagination */}
                {pagination.total > 0 && (
                    <Flex justify="space-between" align="center" mt={5} pt={4} borderTopWidth="1px" borderColor="#F2F4F7" flexWrap="wrap" gap={2}>
                        <Text fontSize="xs" color="#667085" fontWeight="600">
                            Showing {pagination.from} to {pagination.to} of {pagination.total} files
                        </Text>
                        <HStack gap={1.5}>
                            <Button size="xs" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</Button>
                            <Badge bg="#155EEF" color="white" px={2.5} py={1} borderRadius="lg">{pagination.current_page} / {pagination.last_page}</Badge>
                            <Button size="xs" variant="outline" disabled={page >= pagination.last_page} onClick={() => setPage((p) => p + 1)}>Next</Button>
                        </HStack>
                    </Flex>
                )}
            </Box>

            {/* Bottom Row: Type-Aware File Details Inspector + Real Server Storage Usage */}
            <Grid templateColumns={{ base: '1fr', xl: '1.5fr 1fr' }} gap={5}>
                {/* Custom File Details Panel */}
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={{ base: 4, md: 6 }}>
                    <Text fontSize="md" fontWeight="800" color="#101828" mb={4}>
                        File Details & Metadata
                    </Text>

                    {!activeFile ? (
                        <Text fontSize="xs" color="#667085">Select any media item above to preview, rename, edit metadata, or replace the file.</Text>
                    ) : (
                        <Grid templateColumns={{ base: '1fr', md: '190px 1fr' }} gap={5} alignItems="start">
                            <Box>
                                <Box h="140px" borderRadius="xl" overflow="hidden" bg="#F1F5F9" borderWidth="1px" borderColor="#E5EAF2">
                                    {activeFile.category === 'image' ? (
                                        <img src={activeFile.url} alt={activeFile.alt_text || activeFile.display_name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                    ) : activeFile.category === 'video' ? (
                                        <video controls src={activeFile.url} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                    ) : activeFile.category === 'audio' ? (
                                        <Flex h="100%" align="center" justify="center" p={3}>
                                            <audio controls src={activeFile.url} style={{ width: '100%' }} />
                                        </Flex>
                                    ) : (
                                        <FileTypeGlyph item={activeFile} />
                                    )}
                                </Box>

                                <VStack align="stretch" gap={1.5} mt={3}>
                                    <input type="file" ref={replaceInputRef} style={{ display: 'none' }} onChange={handleReplaceFile} />
                                    <Button size="xs" variant="outline" borderRadius="lg" onClick={() => replaceInputRef.current?.click()}>
                                        Replace Asset File
                                    </Button>
                                    <Button as="a" href={`${activeFile.url}?download=1`} size="xs" variant="outline" borderRadius="lg">
                                        Download File
                                    </Button>
                                    <Button size="xs" bg="#EFF6FF" color="#155EEF" borderRadius="lg" onClick={() => copyUrl(activeFile)}>
                                        Copy URL
                                    </Button>
                                </VStack>
                            </Box>

                            <VStack align="stretch" gap={2.5}>
                                <Box>
                                    <Text fontSize="2xs" fontWeight="700" color="#344054" mb={1}>Display Name</Text>
                                    <Input
                                        size="sm"
                                        borderRadius="xl"
                                        value={editForm.display_name}
                                        onChange={(e) => setEditForm((p) => ({ ...p, display_name: e.target.value }))}
                                    />
                                </Box>

                                {activeFile.category === 'image' && (
                                    <SimpleGrid columns={{ base: 1, sm: 2 }} gap={2.5}>
                                        <Box>
                                            <Text fontSize="2xs" fontWeight="700" color="#344054" mb={1}>Alternative Text</Text>
                                            <Input
                                                size="sm"
                                                borderRadius="xl"
                                                value={editForm.alt_text}
                                                onChange={(e) => setEditForm((p) => ({ ...p, alt_text: e.target.value }))}
                                                placeholder="Describe image..."
                                            />
                                        </Box>
                                        <Box>
                                            <Text fontSize="2xs" fontWeight="700" color="#344054" mb={1}>Caption</Text>
                                            <Input
                                                size="sm"
                                                borderRadius="xl"
                                                value={editForm.caption}
                                                onChange={(e) => setEditForm((p) => ({ ...p, caption: e.target.value }))}
                                                placeholder="Optional caption"
                                            />
                                        </Box>
                                    </SimpleGrid>
                                )}

                                <Box>
                                    <Text fontSize="2xs" fontWeight="700" color="#344054" mb={1}>Description</Text>
                                    <Textarea
                                        size="sm"
                                        rows={2}
                                        borderRadius="xl"
                                        value={editForm.description}
                                        onChange={(e) => setEditForm((p) => ({ ...p, description: e.target.value }))}
                                        placeholder="Internal notes or asset usage description..."
                                    />
                                </Box>

                                <Flex justify="space-between" align="center" pt={1} flexWrap="wrap" gap={2}>
                                    <Text fontSize="11px" color="#667085">
                                        {activeFile.mime_type} • {activeFile.formatted_size} • Uploaded {new Date(activeFile.created_at).toLocaleDateString()}
                                    </Text>
                                    <Button size="sm" bg="#155EEF" color="white" borderRadius="xl" px={4} loading={savingMeta} onClick={handleSaveMetadata}>
                                        Save Details
                                    </Button>
                                </Flex>
                            </VStack>
                        </Grid>
                    )}
                </Box>

                {/* Real Server Storage Usage */}
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={{ base: 4, md: 6 }}>
                    <Text fontSize="md" fontWeight="800" color="#101828" mb={4}>
                        Storage Usage
                    </Text>

                    <Flex align="center" gap={5} flexWrap="wrap">
                        <Box position="relative" w="100px" h="100px" flexShrink={0}>
                            <svg width="100" height="100" viewBox="0 0 100 100">
                                <circle cx="50" cy="50" r="40" stroke="#EEF2F6" strokeWidth="10" fill="none" />
                                <circle
                                    cx="50"
                                    cy="50"
                                    r="40"
                                    stroke="#12B76A"
                                    strokeWidth="10"
                                    fill="none"
                                    strokeDasharray={`${(diskPct / 100) * 251.2} 251.2`}
                                    strokeLinecap="round"
                                    transform="rotate(-90 50 50)"
                                />
                            </svg>
                            <Flex position="absolute" inset={0} align="center" justify="center" direction="column">
                                <Text fontSize="md" fontWeight="900" color="#101828">{diskPct}%</Text>
                                <Text fontSize="9px" color="#667085" fontWeight="700">Volume</Text>
                            </Flex>
                        </Box>

                        <VStack align="stretch" gap={1.5} flex={1} minW="160px">
                            <Flex justify="space-between" fontSize="xs">
                                <Text color="#667085">Media Library Used</Text>
                                <Text fontWeight="800" color="#101828">{storage?.library_formatted || '0 B'}</Text>
                            </Flex>
                            <Flex justify="space-between" fontSize="xs">
                                <Text color="#667085">Available Disk Space</Text>
                                <Text fontWeight="800" color="#12B76A">{storage?.disk_free_formatted || 'Unavailable'}</Text>
                            </Flex>
                            <Flex justify="space-between" fontSize="xs">
                                <Text color="#667085">Total Disk Capacity</Text>
                                <Text fontWeight="700" color="#344054">{storage?.disk_total_formatted || 'Unavailable'}</Text>
                            </Flex>
                            <Flex justify="space-between" fontSize="xs">
                                <Text color="#667085">Stored Files</Text>
                                <Badge bg="#EFF6FF" color="#155EEF" borderRadius="full" px={2.5}>{storage?.file_count ?? 0}</Badge>
                            </Flex>
                        </VStack>
                    </Flex>
                </Box>
            </Grid>

            {/* Full Asset Preview Modal */}
            {previewItem && (
                <Flex position="fixed" inset={0} bg="rgba(16, 24, 40, 0.72)" zIndex={1250} align="center" justify="center" p={4} onClick={() => setPreviewItem(null)}>
                    <Box bg="white" borderRadius="2xl" maxW="820px" w="100%" p={5} onClick={(e) => e.stopPropagation()}>
                        <Flex justify="space-between" align="center" mb={3}>
                            <Text fontSize="sm" fontWeight="800" color="#101828" truncate>{previewItem.display_name}</Text>
                            <Button size="xs" variant="ghost" onClick={() => setPreviewItem(null)}><CloseIcon size={16} /></Button>
                        </Flex>
                        <Box borderRadius="xl" overflow="hidden" bg="#F8FAFC" maxH="70vh" textAlign="center">
                            {previewItem.category === 'image' ? (
                                <img src={previewItem.url} alt={previewItem.alt_text || previewItem.display_name} style={{ maxWidth: '100%', maxHeight: '65vh', margin: '0 auto' }} />
                            ) : previewItem.category === 'video' ? (
                                <video controls autoPlay src={previewItem.url} style={{ width: '100%', maxHeight: '65vh' }} />
                            ) : previewItem.category === 'audio' ? (
                                <Box p={8}><audio controls autoPlay src={previewItem.url} style={{ width: '100%' }} /></Box>
                            ) : previewItem.category === 'pdf' ? (
                                <iframe src={previewItem.url} title={previewItem.display_name} style={{ width: '100%', height: '65vh', border: 'none' }} />
                            ) : (
                                <Flex py={14} direction="column" align="center" gap={3}>
                                    <FileTypeGlyph item={previewItem} />
                                    <Button as="a" href={`${previewItem.url}?download=1`} bg="#155EEF" color="white" size="sm">
                                        Download {previewItem.original_name}
                                    </Button>
                                </Flex>
                            )}
                        </Box>
                    </Box>
                </Flex>
            )}
        </VStack>
    );
};

export default MediaModule;
