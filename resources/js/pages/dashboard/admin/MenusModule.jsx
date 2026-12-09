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
import {
    MenuIcon,
    EyeIcon,
    PlusIcon,
    SearchIcon,
    ChevronDownIcon,
    TrashIcon,
    CopyIcon,
    RefreshIcon,
    FileTextIcon,
    BookOpenIcon,
    TagIcon,
    ExternalLinkIcon,
    DealsIcon,
    SupportIcon,
    DashboardIcon,
    ShieldIcon,
    UsersIcon,
    CloseIcon,
    CheckIcon,
    UploadIcon,
    ArrowLeftIcon,
    MonitorIcon,
    SmartphoneIcon,
} from '../../../components/common/Icons';

const GripIcon = ({ size = 14, color = '#94A3B8' }) => (
    <svg width={size} height={size} viewBox="0 0 16 16" fill={color} style={{ flexShrink: 0 }}>
        <circle cx="5" cy="3.5" r="1.3" />
        <circle cx="11" cy="3.5" r="1.3" />
        <circle cx="5" cy="8" r="1.3" />
        <circle cx="11" cy="8" r="1.3" />
        <circle cx="5" cy="12.5" r="1.3" />
        <circle cx="11" cy="12.5" r="1.3" />
    </svg>
);

const getItemIcon = (iconKey, size = 15, color = '#155EEF') => {
    switch (String(iconKey || '').toLowerCase()) {
        case 'home':
            return <DashboardIcon size={size} color={color} />;
        case 'deals':
            return <DealsIcon size={size} color={color} />;
        case 'support':
            return <SupportIcon size={size} color={color} />;
        case 'book':
            return <BookOpenIcon size={size} color={color} />;
        case 'tag':
            return <TagIcon size={size} color={color} />;
        case 'shield':
            return <ShieldIcon size={size} color={color} />;
        case 'users':
            return <UsersIcon size={size} color={color} />;
        case 'external':
            return <ExternalLinkIcon size={size} color={color} />;
        default:
            return <FileTextIcon size={size} color={color} />;
    }
};

const makeClientId = () => `n_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

const attachClientKeys = (nodes) =>
    (Array.isArray(nodes) ? nodes : []).map((n) => ({
        ...n,
        _cid: n._cid || makeClientId(),
        children: attachClientKeys(n.children || []),
    }));

const stripClientKeys = (nodes) =>
    (Array.isArray(nodes) ? nodes : []).map((n) => ({
        label: n.label,
        url: n.url,
        item_type: n.item_type || 'custom',
        reference_id: n.reference_id || null,
        reference_slug: n.reference_slug || null,
        icon: n.icon || 'file',
        target: n.target || '_self',
        is_visible: n.is_visible !== false,
        children: stripClientKeys(n.children || []),
    }));

// Deep tree manipulation helpers (immutable, preserves exact visual order & parent-child structure)
const containsNode = (nodes, searchCid) => {
    for (const n of nodes) {
        if (n._cid === searchCid) return true;
        if (containsNode(n.children || [], searchCid)) return true;
    }
    return false;
};

const removeNodeByCid = (nodes, cid) => {
    let removed = null;
    const walk = (list) =>
        list.reduce((acc, item) => {
            if (item._cid === cid) {
                removed = item;
                return acc;
            }
            const nextChildren = walk(item.children || []);
            acc.push({ ...item, children: nextChildren });
            return acc;
        }, []);
    const tree = walk(nodes);
    return { tree, removed };
};

const updateNodeByCid = (nodes, cid, patch) =>
    nodes.map((n) => ({
        ...n,
        ...(n._cid === cid ? patch : {}),
        children: updateNodeByCid(n.children || [], cid, patch),
    }));

const insertRelativeToTarget = (nodes, targetCid, position, nodeToInsert) => {
    const walk = (list) => {
        const result = [];
        for (let i = 0; i < list.length; i++) {
            const cur = list[i];
            if (cur._cid === targetCid) {
                if (position === 'before') {
                    result.push(nodeToInsert);
                    result.push(cur);
                } else if (position === 'after') {
                    result.push(cur);
                    result.push(nodeToInsert);
                } else if (position === 'inside') {
                    result.push({
                        ...cur,
                        children: [...(cur.children || []), nodeToInsert],
                    });
                }
            } else {
                result.push({
                    ...cur,
                    children: walk(cur.children || []),
                });
            }
        }
        return result;
    };
    return walk(nodes);
};

const moveNodeVertical = (nodes, cid, direction) => {
    const walk = (list) => {
        const idx = list.findIndex((x) => x._cid === cid);
        if (idx !== -1) {
            const nextIdx = direction === 'up' ? idx - 1 : idx + 1;
            if (nextIdx < 0 || nextIdx >= list.length) return list;
            const copy = [...list];
            const [item] = copy.splice(idx, 1);
            copy.splice(nextIdx, 0, item);
            return copy;
        }
        return list.map((x) => ({ ...x, children: walk(x.children || []) }));
    };
    return walk(nodes);
};

const indentNodeRight = (nodes, cid) => {
    const walk = (list) => {
        const idx = list.findIndex((x) => x._cid === cid);
        if (idx > 0) {
            const copy = [...list];
            const [moved] = copy.splice(idx, 1);
            const prevSibling = copy[idx - 1];
            copy[idx - 1] = {
                ...prevSibling,
                children: [...(prevSibling.children || []), moved],
            };
            return copy;
        }
        return list.map((x) => ({ ...x, children: walk(x.children || []) }));
    };
    return walk(nodes);
};

const outdentNodeLeft = (nodes, cid) => {
    const walk = (list) => {
        const result = [];
        for (let i = 0; i < list.length; i++) {
            const cur = list[i];
            const childIdx = (cur.children || []).findIndex((c) => c._cid === cid);
            if (childIdx !== -1) {
                const childCopy = [...cur.children];
                const [moved] = childCopy.splice(childIdx, 1);
                result.push({ ...cur, children: childCopy });
                result.push(moved);
            } else {
                result.push({ ...cur, children: walk(cur.children || []) });
            }
        }
        return result;
    };
    return walk(nodes);
};

const collectUrls = (nodes, set = new Set()) => {
    nodes.forEach((n) => {
        if (n.url) set.add(String(n.url).toLowerCase());
        if (n.children) collectUrls(n.children, set);
    });
    return set;
};

export const MenusModule = () => {
    const [loading, setLoading] = useState(true);
    const [menus, setMenus] = useState([]);
    const [locations, setLocations] = useState([]);
    const [available, setAvailable] = useState({ pages: [], posts: [], categories: [] });

    // Selected Active Menu & Working Editor State
    const [selectedMenuId, setSelectedMenuId] = useState(null);
    const [menuName, setMenuName] = useState('');
    const [menuLocation, setMenuLocation] = useState('header');
    const [menuActive, setMenuActive] = useState(true);
    const [menuPublished, setMenuPublished] = useState(true);
    const [menuVersion, setMenuVersion] = useState(1);
    const [treeItems, setTreeItems] = useState([]);
    const [savedSnapshot, setSavedSnapshot] = useState('');
    const [expandedCid, setExpandedCid] = useState(null);
    const [saving, setSaving] = useState(false);

    // Left Panel Source Controls
    const [sourceTab, setSourceTab] = useState('pages'); // pages | posts | categories | custom
    const [sourceSearch, setSourceSearch] = useState('');
    const [customLink, setCustomLink] = useState({ label: '', url: 'https://', newTab: false });

    // Drag & Drop State (supports reordering tree nodes AND dragging new items from left panel)
    const [dragState, setDragState] = useState(null); // { source: 'tree'|'left', cid?, item? }
    const [dropHint, setDropHint] = useState(null); // { targetCid, position: 'before'|'inside'|'after' }

    // Create / Rename Menu Modal & Live Preview Modal
    const [createModalOpen, setCreateModalOpen] = useState(false);
    const [newMenuForm, setNewMenuForm] = useState({ name: '', location: 'header', description: '' });
    const [previewOpen, setPreviewOpen] = useState(false);
    const [previewViewport, setPreviewViewport] = useState('desktop');

    const loadMenuIntoEditor = (menuObj) => {
        if (!menuObj) return;
        const keyed = attachClientKeys(menuObj.items || []);
        setSelectedMenuId(menuObj.id);
        setMenuName(menuObj.name || '');
        setMenuLocation(menuObj.location || 'unassigned');
        setMenuActive(menuObj.is_active !== false);
        setMenuPublished(menuObj.is_published !== false);
        setMenuVersion(Number(menuObj.version || 1));
        setTreeItems(keyed);
        setSavedSnapshot(JSON.stringify({ name: menuObj.name, location: menuObj.location, items: stripClientKeys(keyed) }));
        setExpandedCid(null);
    };

    const fetchMenus = useCallback(async (preferredId = null) => {
        setLoading(true);
        try {
            const res = await adminApi.getNavigationMenus();
            if (res?.success) {
                const list = Array.isArray(res.menus) ? res.menus : [];
                setMenus(list);
                setLocations(Array.isArray(res.locations) ? res.locations : []);
                setAvailable(res.available_items || { pages: [], posts: [], categories: [] });
                const target = list.find((m) => m.id === (preferredId || selectedMenuId)) || list[0];
                if (target) loadMenuIntoEditor(target);
            }
        } catch (err) {
            toaster.create({
                title: 'Failed to Load Navigation Menus',
                description: err?.response?.data?.message || 'Unable to load saved website menus.',
                type: 'error',
            });
        } finally {
            setLoading(false);
        }
    }, [selectedMenuId]);

    useEffect(() => {
        fetchMenus();
    }, []);

    const currentUrls = collectUrls(treeItems);
    const isDirty = savedSnapshot !== JSON.stringify({ name: menuName, location: menuLocation, items: stripClientKeys(treeItems) });

    const handleAddSourceItem = (item) => {
        if (item.is_published === false) {
            toaster.create({ title: 'Unpublished Destination', description: 'Publish this page/post before linking it live.', type: 'warning' });
            return;
        }
        if (currentUrls.has(String(item.url || '').toLowerCase())) {
            toaster.create({ title: 'Already in Menu', description: `"${item.label}" is already present in this menu.`, type: 'info' });
            return;
        }
        const newNode = {
            _cid: makeClientId(),
            label: item.label,
            url: item.url,
            item_type: item.item_type || 'page',
            reference_id: item.reference_id || null,
            reference_slug: item.reference_slug || null,
            icon: item.icon || 'file',
            target: '_self',
            is_visible: true,
            children: [],
        };
        setTreeItems((prev) => [...prev, newNode]);
    };

    const handleAddCustomLink = (e) => {
        e.preventDefault();
        const label = customLink.label.trim();
        const url = customLink.url.trim();
        if (!label || !url) {
            toaster.create({ title: 'Label and URL are required', type: 'warning' });
            return;
        }
        const lower = url.toLowerCase();
        if (lower.startsWith('javascript:') || lower.startsWith('data:')) {
            toaster.create({ title: 'Unsafe URL Blocked', type: 'error' });
            return;
        }
        if (!url.startsWith('/') && !url.startsWith('#') && !lower.startsWith('https://') && !lower.startsWith('http://')) {
            toaster.create({ title: 'URL must start with /, #, https://, or http://', type: 'warning' });
            return;
        }
        setTreeItems((prev) => [
            ...prev,
            {
                _cid: makeClientId(),
                label,
                url,
                item_type: 'custom',
                icon: lower.startsWith('http') ? 'external' : 'file',
                target: customLink.newTab ? '_blank' : '_self',
                is_visible: true,
                children: [],
            },
        ]);
        setCustomLink({ label: '', url: 'https://', newTab: false });
    };

    const handleDropOnRow = (e, targetCid, position) => {
        e.preventDefault();
        e.stopPropagation();
        setDropHint(null);
        if (!dragState) return;

        if (dragState.source === 'tree' && dragState.cid) {
            if (dragState.cid === targetCid) return;
            const { tree: withoutMoved, removed } = removeNodeByCid(treeItems, dragState.cid);
            if (!removed) return;
            // Prevent dropping into self or own descendants
            if (containsNode([removed], targetCid)) return;
            setTreeItems(insertRelativeToTarget(withoutMoved, targetCid, position, removed));
        } else if (dragState.source === 'left' && dragState.item) {
            const src = dragState.item;
            if (src.is_published === false) return;
            const node = {
                _cid: makeClientId(),
                label: src.label,
                url: src.url,
                item_type: src.item_type || 'page',
                reference_id: src.reference_id || null,
                reference_slug: src.reference_slug || null,
                icon: src.icon || 'file',
                target: '_self',
                is_visible: true,
                children: [],
            };
            setTreeItems((prev) => insertRelativeToTarget(prev, targetCid, position, node));
        }
        setDragState(null);
    };

    const handleSaveChanges = async (publishNow = false) => {
        if (!selectedMenuId) return;
        setSaving(true);
        try {
            const payload = {
                name: menuName.trim(),
                location: menuLocation,
                is_active: menuActive,
                publish: publishNow ? true : menuPublished,
                version: menuVersion,
                items: stripClientKeys(treeItems),
            };
            const res = await adminApi.saveNavigationMenuStructure(selectedMenuId, payload);
            if (res?.success && res.menu) {
                toaster.create({
                    title: publishNow ? 'Menu Saved & Published Live' : 'Menu Structure Saved',
                    description: 'Exact ordering and submenu hierarchy persisted to database.',
                    type: 'success',
                });
                loadMenuIntoEditor(res.menu);
                setMenus((prev) => prev.map((m) => (m.id === res.menu.id ? res.menu : m)));
            }
        } catch (err) {
            toaster.create({
                title: err?.response?.status === 409 ? 'Concurrent Edit Detected' : 'Save Failed',
                description: err?.response?.data?.message || 'Could not persist menu structure.',
                type: 'error',
            });
        } finally {
            setSaving(false);
        }
    };

    const handleResetMenu = () => {
        const current = menus.find((m) => m.id === selectedMenuId);
        if (current) {
            loadMenuIntoEditor(current);
            toaster.create({ title: 'Restored Last Saved Menu Configuration', type: 'info' });
        }
    };

    const handleCreateMenu = async (e) => {
        e.preventDefault();
        if (!newMenuForm.name.trim()) return;
        try {
            const res = await adminApi.createNavigationMenu(newMenuForm);
            if (res?.success && res.menu) {
                toaster.create({ title: `Created "${res.menu.name}"`, type: 'success' });
                setCreateModalOpen(false);
                setNewMenuForm({ name: '', location: 'unassigned', description: '' });
                await fetchMenus(res.menu.id);
            }
        } catch (err) {
            toaster.create({ title: 'Create Failed', description: err?.response?.data?.message || 'Unable to create menu.', type: 'error' });
        }
    };

    const handleDuplicateMenu = async () => {
        if (!selectedMenuId) return;
        try {
            const res = await adminApi.duplicateNavigationMenu(selectedMenuId);
            if (res?.success && res.menu) {
                toaster.create({ title: `Duplicated as "${res.menu.name}"`, type: 'success' });
                await fetchMenus(res.menu.id);
            }
        } catch (err) {
            toaster.create({ title: 'Duplicate Failed', type: 'error' });
        }
    };

    const handleDeleteMenu = async () => {
        if (!selectedMenuId) return;
        if (!window.confirm(`Delete menu "${menuName}"?`)) return;
        try {
            const res = await adminApi.deleteNavigationMenu(selectedMenuId);
            if (res?.success) {
                toaster.create({ title: 'Menu Deleted', type: 'info' });
                await fetchMenus();
            }
        } catch (err) {
            toaster.create({ title: 'Delete Blocked', description: err?.response?.data?.message || 'Cannot delete active menu.', type: 'error' });
        }
    };

    const sourceList = (available[sourceTab] || []).filter((item) => {
        if (!sourceSearch.trim()) return true;
        const q = sourceSearch.toLowerCase();
        return String(item.label || '').toLowerCase().includes(q) || String(item.url || '').toLowerCase().includes(q);
    });

    const renderMenuNode = (node, depth = 0) => {
        const isExpanded = expandedCid === node._cid;
        const isBeforeDrop = dropHint?.targetCid === node._cid && dropHint?.position === 'before';
        const isInsideDrop = dropHint?.targetCid === node._cid && dropHint?.position === 'inside';
        const isAfterDrop = dropHint?.targetCid === node._cid && dropHint?.position === 'after';
        const hasChildren = Array.isArray(node.children) && node.children.length > 0;

        return (
            <Box key={node._cid} position="relative">
                {isBeforeDrop && <Box h="3px" bg="#155EEF" borderRadius="full" my={1} />}

                <Box
                    draggable
                    onDragStart={(e) => {
                        e.stopPropagation();
                        setDragState({ source: 'tree', cid: node._cid });
                        e.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragEnd={() => {
                        setDragState(null);
                        setDropHint(null);
                    }}
                    onDragOver={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const rect = e.currentTarget.getBoundingClientRect();
                        const relY = e.clientY - rect.top;
                        const position = relY < rect.height * 0.28
                            ? 'before'
                            : (relY > rect.height * 0.72 || depth >= 2)
                                ? 'after'
                                : 'inside';
                        setDropHint({ targetCid: node._cid, position });
                    }}
                    onDrop={(e) => handleDropOnRow(e, node._cid, dropHint?.position || 'after')}
                    bg={isInsideDrop ? '#EFF6FF' : '#FFFFFF'}
                    borderWidth="1px"
                    borderColor={isInsideDrop ? '#155EEF' : isExpanded ? '#93C5FD' : '#E5EAF2'}
                    borderRadius="xl"
                    boxShadow="0 1px 4px rgba(15, 23, 42, 0.03)"
                    transition="all 0.14s ease"
                >
                    <Flex align="center" justify="space-between" px={3.5} py={2.5} gap={3}>
                        <HStack gap={3} minW={0} flex={1}>
                            <Flex
                                w="30px"
                                h="30px"
                                borderRadius="lg"
                                bg={depth === 0 ? '#EFF6FF' : '#F8FAFC'}
                                align="center"
                                justify="center"
                                flexShrink={0}
                            >
                                {getItemIcon(node.icon, 15, depth === 0 ? '#155EEF' : '#667085')}
                            </Flex>
                            <Text fontSize="xs" fontWeight="800" color={node.is_visible === false ? '#98A2B3' : '#101828'} noOfLines={1}>
                                {node.label}
                            </Text>
                            {node.is_visible === false && (
                                <Badge bg="#F2F4F7" color="#667085" fontSize="9.5px" borderRadius="full">Hidden</Badge>
                            )}
                            {node.target === '_blank' && (
                                <Badge bg="#EFF6FF" color="#155EEF" fontSize="9.5px" borderRadius="full">New Tab</Badge>
                            )}
                        </HStack>

                        <HStack gap={2} flexShrink={0}>
                            <Text fontSize="11.5px" color="#667085" fontFamily="mono" maxW="180px" isTruncated display={{ base: 'none', md: 'block' }}>
                                {node.url}
                            </Text>
                            <Button
                                type="button"
                                size="xs"
                                variant="ghost"
                                h="26px"
                                w="26px"
                                p={0}
                                color="#475467"
                                onClick={() => setExpandedCid((cur) => (cur === node._cid ? null : node._cid))}
                                aria-label="Edit item settings"
                            >
                                <ChevronDownIcon
                                    size={14}
                                    style={{ transform: isExpanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }}
                                />
                            </Button>
                            <Box cursor="grab" px={1} py={1} aria-label="Drag to reorder">
                                <GripIcon size={14} color="#94A3B8" />
                            </Box>
                        </HStack>
                    </Flex>

                    {/* Expanded Inline Item Settings */}
                    {isExpanded && (
                        <Box px={4} pb={4} pt={2} borderTopWidth="1px" borderColor="#F1F5F9" bg="#F8FAFC" borderBottomRadius="xl">
                            <Grid templateColumns={{ base: '1fr', md: '1fr 1fr' }} gap={3} mb={3}>
                                <Box>
                                    <Text fontSize="11px" fontWeight="700" color="#475467" mb={1}>Navigation Label</Text>
                                    <Input
                                        size="sm"
                                        h="34px"
                                        bg="white"
                                        borderRadius="lg"
                                        value={node.label}
                                        onChange={(e) => setTreeItems((p) => updateNodeByCid(p, node._cid, { label: e.target.value }))}
                                    />
                                </Box>
                                <Box>
                                    <Text fontSize="11px" fontWeight="700" color="#475467" mb={1}>Destination URL</Text>
                                    <Input
                                        size="sm"
                                        h="34px"
                                        bg="white"
                                        borderRadius="lg"
                                        value={node.url}
                                        onChange={(e) => setTreeItems((p) => updateNodeByCid(p, node._cid, { url: e.target.value }))}
                                    />
                                </Box>
                            </Grid>

                            <Flex justify="space-between" align="center" flexWrap="wrap" gap={2}>
                                <HStack gap={2} flexWrap="wrap">
                                    <Button type="button" size="xs" variant="outline" bg="white" onClick={() => setTreeItems((p) => moveNodeVertical(p, node._cid, 'up'))}>
                                        Move Up
                                    </Button>
                                    <Button type="button" size="xs" variant="outline" bg="white" onClick={() => setTreeItems((p) => moveNodeVertical(p, node._cid, 'down'))}>
                                        Move Down
                                    </Button>
                                    {depth < 2 && (
                                        <Button type="button" size="xs" variant="outline" bg="white" onClick={() => setTreeItems((p) => indentNodeRight(p, node._cid))}>
                                            Make Submenu →
                                        </Button>
                                    )}
                                    {depth > 0 && (
                                        <Button type="button" size="xs" variant="outline" bg="white" onClick={() => setTreeItems((p) => outdentNodeLeft(p, node._cid))}>
                                            ← Outdent
                                        </Button>
                                    )}
                                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer' }}>
                                        <input
                                            type="checkbox"
                                            checked={node.target === '_blank'}
                                            onChange={(e) => setTreeItems((p) => updateNodeByCid(p, node._cid, { target: e.target.checked ? '_blank' : '_self' }))}
                                        />
                                        New Tab
                                    </label>
                                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer' }}>
                                        <input
                                            type="checkbox"
                                            checked={node.is_visible !== false}
                                            onChange={(e) => setTreeItems((p) => updateNodeByCid(p, node._cid, { is_visible: e.target.checked }))}
                                        />
                                        Visible
                                    </label>
                                </HStack>

                                <Button
                                    type="button"
                                    size="xs"
                                    variant="ghost"
                                    color="#B42318"
                                    leftIcon={<TrashIcon size={12} />}
                                    onClick={() => setTreeItems((p) => removeNodeByCid(p, node._cid).tree)}
                                >
                                    Remove
                                </Button>
                            </Flex>
                        </Box>
                    )}
                </Box>

                {isAfterDrop && <Box h="3px" bg="#155EEF" borderRadius="full" my={1} />}

                {/* Nested Submenu Children with crisp tree connector line */}
                {hasChildren && (
                    <VStack
                        align="stretch"
                        gap={2}
                        mt={2}
                        ml={7}
                        pl={4}
                        borderLeftWidth="1.5px"
                        borderColor="#CBD5E1"
                    >
                        {node.children.map((child) => renderMenuNode(child, depth + 1))}
                    </VStack>
                )}
            </Box>
        );
    };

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
                </svg>

                <Flex direction={{ base: 'column', sm: 'row' }} justify="space-between" align={{ base: 'flex-start', sm: 'center' }} gap={4} position="relative" zIndex={1}>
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
                            <MenuIcon size={25} color="#FFFFFF" />
                        </Flex>
                        <Box>
                            <Text fontSize={{ base: 'xl', md: '2xl' }} fontWeight="900" letterSpacing="-0.02em">
                                Navigation Menus
                            </Text>
                            <Text fontSize={{ base: 'xs', md: 'sm' }} color="whiteAlpha.900" fontWeight="500" mt={0.5}>
                                Create and manage your website navigation menus with ease.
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
                        leftIcon={<EyeIcon size={15} color="#155EEF" />}
                        onClick={() => setPreviewOpen(true)}
                    >
                        Preview Menu
                    </Button>
                </Flex>
            </Box>

            {/* Menu Switcher & Actions Bar */}
            <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" px={4} py={3} boxShadow="0 1px 4px rgba(15,23,42,0.03)">
                <Flex justify="space-between" align="center" flexWrap="wrap" gap={3}>
                    <HStack gap={2.5} flexWrap="wrap">
                        <Text fontSize="xs" fontWeight="800" color="#475467">Active Menu:</Text>
                        <select
                            value={selectedMenuId || ''}
                            onChange={(e) => {
                                const target = menus.find((m) => m.id === Number(e.target.value));
                                if (target) loadMenuIntoEditor(target);
                            }}
                            style={{
                                height: '34px',
                                borderRadius: '10px',
                                border: '1px solid #D0D5DD',
                                padding: '0 10px',
                                fontSize: '12.5px',
                                fontWeight: 800,
                                color: '#101828',
                                background: 'white',
                            }}
                        >
                            {menus.map((m) => (
                                <option key={m.id} value={m.id}>
                                    {m.name} ({m.location})
                                </option>
                            ))}
                        </select>
                        <Input
                            size="sm"
                            h="34px"
                            w="200px"
                            borderRadius="10px"
                            value={menuName}
                            onChange={(e) => setMenuName(e.target.value)}
                            placeholder="Menu Name"
                        />
                        {isDirty && (
                            <Badge bg="#FFFAEB" color="#B54708" borderRadius="full" px={2.5} py={0.5} fontSize="10px">
                                Unsaved Changes
                            </Badge>
                        )}
                    </HStack>

                    <HStack gap={2} flexWrap="wrap">
                        <Button size="xs" h="32px" variant="outline" borderColor="#D0D5DD" leftIcon={<PlusIcon size={12} />} onClick={() => setCreateModalOpen(true)}>
                            New Menu
                        </Button>
                        <Button size="xs" h="32px" variant="outline" borderColor="#D0D5DD" leftIcon={<CopyIcon size={12} />} onClick={handleDuplicateMenu}>
                            Duplicate
                        </Button>
                        <Button size="xs" h="32px" variant="ghost" color="#B42318" leftIcon={<TrashIcon size={12} />} onClick={handleDeleteMenu}>
                            Delete
                        </Button>
                    </HStack>
                </Flex>
            </Box>

            {/* Main Two-Column Menu Builder */}
            {loading ? (
                <Flex justify="center" py={16}><Spinner color="#155EEF" /></Flex>
            ) : (
                <Grid templateColumns={{ base: '1fr', lg: '340px minmax(0, 1fr)' }} gap={5} alignItems="start">
                    {/* LEFT COLUMN: AVAILABLE MENU ITEMS */}
                    <Box
                        bg="white"
                        borderRadius="2xl"
                        borderWidth="1px"
                        borderColor="#E5EAF2"
                        p={5}
                        boxShadow="0 2px 10px rgba(15, 23, 42, 0.04)"
                    >
                        <Text fontSize="md" fontWeight="900" color="#101828">Menu Items</Text>
                        <Text fontSize="xs" color="#667085" mb={4}>Add pages, posts or custom links to your menu.</Text>

                        {/* 4 Source Group Tabs */}
                        <Flex borderBottomWidth="1px" borderColor="#E5EAF2" gap={1} mb={3.5}>
                            {[
                                { id: 'pages', label: 'Pages' },
                                { id: 'posts', label: 'Posts' },
                                { id: 'categories', label: 'Categories' },
                                { id: 'custom', label: 'Custom Links' },
                            ].map((t) => {
                                const active = sourceTab === t.id;
                                return (
                                    <Box
                                        key={t.id}
                                        as="button"
                                        type="button"
                                        px={2.5}
                                        py={2}
                                        fontSize="11.5px"
                                        fontWeight={active ? '800' : '600'}
                                        color={active ? '#155EEF' : '#475467'}
                                        borderBottomWidth="2px"
                                        borderColor={active ? '#155EEF' : 'transparent'}
                                        onClick={() => { setSourceTab(t.id); setSourceSearch(''); }}
                                    >
                                        {t.label}
                                    </Box>
                                );
                            })}
                        </Flex>

                        {sourceTab === 'custom' ? (
                            <form onSubmit={handleAddCustomLink}>
                                <VStack align="stretch" gap={3}>
                                    <Box>
                                        <Text fontSize="xs" fontWeight="700" color="#344054" mb={1}>Navigation Label *</Text>
                                        <Input
                                            size="sm"
                                            borderRadius="xl"
                                            value={customLink.label}
                                            onChange={(e) => setCustomLink((p) => ({ ...p, label: e.target.value }))}
                                            placeholder="e.g. Support Portal"
                                        />
                                    </Box>
                                    <Box>
                                        <Text fontSize="xs" fontWeight="700" color="#344054" mb={1}>Destination URL *</Text>
                                        <Input
                                            size="sm"
                                            borderRadius="xl"
                                            value={customLink.url}
                                            onChange={(e) => setCustomLink((p) => ({ ...p, url: e.target.value }))}
                                            placeholder="https://... or /path"
                                        />
                                    </Box>
                                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600 }}>
                                        <input
                                            type="checkbox"
                                            checked={customLink.newTab}
                                            onChange={(e) => setCustomLink((p) => ({ ...p, newTab: e.target.checked }))}
                                        />
                                        Open link in new browser tab
                                    </label>
                                    <Button type="submit" size="sm" bg="#155EEF" color="white" borderRadius="xl" leftIcon={<PlusIcon size={14} />}>
                                        Add to Menu
                                    </Button>
                                </VStack>
                            </form>
                        ) : (
                            <>
                                <Flex align="center" borderWidth="1px" borderColor="#D0D5DD" borderRadius="xl" px={3} h="36px" mb={3}>
                                    <SearchIcon size={14} color="#667085" />
                                    <Input
                                        border="none"
                                        _focus={{ boxShadow: 'none' }}
                                        fontSize="xs"
                                        placeholder={`Search ${sourceTab}...`}
                                        value={sourceSearch}
                                        onChange={(e) => setSourceSearch(e.target.value)}
                                    />
                                </Flex>

                                <VStack align="stretch" gap={2} maxH="410px" overflowY="auto" pr={1}>
                                    {sourceList.length === 0 ? (
                                        <Text fontSize="xs" color="#667085" textAlign="center" py={6}>No matching {sourceTab} found.</Text>
                                    ) : (
                                        sourceList.map((item) => {
                                            const added = currentUrls.has(String(item.url || '').toLowerCase());
                                            const unpub = item.is_published === false;
                                            return (
                                                <Flex
                                                    key={item.key}
                                                    draggable={!unpub}
                                                    onDragStart={() => setDragState({ source: 'left', item })}
                                                    onDragEnd={() => { setDragState(null); setDropHint(null); }}
                                                    p={2.5}
                                                    borderRadius="xl"
                                                    borderWidth="1px"
                                                    borderColor="#E5EAF2"
                                                    bg={unpub ? '#F8FAFC' : '#FFFFFF'}
                                                    justify="space-between"
                                                    align="center"
                                                    gap={2}
                                                    cursor={unpub ? 'not-allowed' : 'grab'}
                                                    _hover={!unpub ? { borderColor: '#B2DDFF', bg: '#F8FAFC' } : undefined}
                                                >
                                                    <HStack gap={2.5} minW={0}>
                                                        <Flex w="28px" h="28px" borderRadius="lg" bg="#EFF6FF" align="center" justify="center" flexShrink={0}>
                                                            {getItemIcon(item.icon, 14, '#155EEF')}
                                                        </Flex>
                                                        <Box minW={0}>
                                                            <HStack gap={1.5}>
                                                                <Text fontSize="xs" fontWeight="800" color="#101828" noOfLines={1}>{item.label}</Text>
                                                                {unpub && <Badge bg="#FEF3F2" color="#B42318" fontSize="9px">Draft</Badge>}
                                                            </HStack>
                                                            <Text fontSize="10.5px" color="#667085" noOfLines={1}>{item.url}</Text>
                                                        </Box>
                                                    </HStack>

                                                    <Button
                                                        type="button"
                                                        size="xs"
                                                        w="26px"
                                                        h="26px"
                                                        p={0}
                                                        borderRadius="full"
                                                        bg={added ? '#ECFDF3' : '#EFF6FF'}
                                                        color={added ? '#027A48' : '#155EEF'}
                                                        isDisabled={unpub}
                                                        onClick={() => handleAddSourceItem(item)}
                                                        aria-label={`Add ${item.label}`}
                                                    >
                                                        {added ? <CheckIcon size={12} /> : <PlusIcon size={13} />}
                                                    </Button>
                                                </Flex>
                                            );
                                        })
                                    )}
                                </VStack>
                            </>
                        )}

                        {/* Bottom Hint Box matching reference */}
                        <Flex mt={4} p={3} borderRadius="xl" bg="#EFF6FF" borderWidth="1px" borderColor="#DBEAFE" align="center" gap={2.5}>
                            <Flex w="20px" h="20px" borderRadius="full" bg="#155EEF" color="white" fontSize="11px" fontWeight="900" align="center" justify="center" flexShrink={0}>
                                i
                            </Flex>
                            <Text fontSize="11.5px" fontWeight="600" color="#1E40AF" lineHeight="1.35">
                                Drag and drop items to the right panel to build your menu.
                            </Text>
                        </Flex>
                    </Box>

                    {/* RIGHT COLUMN: MENU STRUCTURE EDITOR */}
                    <Box
                        bg="white"
                        borderRadius="2xl"
                        borderWidth="1px"
                        borderColor="#E5EAF2"
                        p={5}
                        boxShadow="0 2px 10px rgba(15, 23, 42, 0.04)"
                    >
                        <Flex justify="space-between" align={{ base: 'flex-start', md: 'center' }} direction={{ base: 'column', md: 'row' }} gap={3} mb={4}>
                            <Box>
                                <Text fontSize="md" fontWeight="900" color="#101828">Menu Structure</Text>
                                <Text fontSize="xs" color="#667085">
                                    Drag and drop to arrange your menu items. Changes will be reflected on your website immediately upon save &amp; publish.
                                </Text>
                            </Box>

                            <HStack gap={2} flexShrink={0}>
                                <Text fontSize="xs" fontWeight="700" color="#475467">Menu Type:</Text>
                                <select
                                    value={menuLocation}
                                    onChange={(e) => setMenuLocation(e.target.value)}
                                    style={{
                                        height: '36px',
                                        borderRadius: '10px',
                                        border: '1px solid #D0D5DD',
                                        padding: '0 10px',
                                        fontSize: '12.5px',
                                        fontWeight: 700,
                                        color: '#101828',
                                        background: '#FFFFFF',
                                    }}
                                >
                                    {locations.map((loc) => (
                                        <option key={loc.key} value={loc.key}>{loc.label}</option>
                                    ))}
                                </select>
                            </HStack>
                        </Flex>

                        {/* Drop Canvas */}
                        <Box
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={(e) => {
                                if (treeItems.length === 0 && dragState?.source === 'left' && dragState.item) {
                                    e.preventDefault();
                                    handleAddSourceItem(dragState.item);
                                    setDragState(null);
                                    setDropHint(null);
                                }
                            }}
                            minH="280px"
                        >
                            {treeItems.length === 0 ? (
                                <Flex direction="column" align="center" justify="center" py={14} borderWidth="1.5px" borderStyle="dashed" borderColor="#CBD5E1" borderRadius="xl" bg="#F8FAFC" gap={2}>
                                    <MenuIcon size={28} color="#94A3B8" />
                                    <Text fontSize="sm" fontWeight="800" color="#101828">No items in this menu yet</Text>
                                    <Text fontSize="xs" color="#667085">Click + on any Page, Post, Category, or Custom Link from the left column to add it.</Text>
                                </Flex>
                            ) : (
                                <VStack align="stretch" gap={2.5}>
                                    {treeItems.map((node) => renderMenuNode(node, 0))}
                                </VStack>
                            )}
                        </Box>

                        {/* Footer Controls matching approved UI */}
                        <Flex justify="space-between" align="center" mt={6} pt={4} borderTopWidth="1px" borderColor="#F1F5F9" flexWrap="wrap" gap={3}>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                borderColor="#FECDCA"
                                color="#B42318"
                                bg="#FEF3F2"
                                borderRadius="xl"
                                fontWeight="700"
                                fontSize="xs"
                                leftIcon={<RefreshIcon size={13} />}
                                onClick={handleResetMenu}
                            >
                                Reset Menu
                            </Button>

                            <HStack gap={2.5} flexWrap="wrap">
                                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: '#344054' }}>
                                    <input
                                        type="checkbox"
                                        checked={menuActive}
                                        onChange={(e) => setMenuActive(e.target.checked)}
                                    />
                                    Menu Active
                                </label>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    borderColor="#D0D5DD"
                                    borderRadius="xl"
                                    fontWeight="700"
                                    fontSize="xs"
                                    isLoading={saving}
                                    onClick={() => handleSaveChanges(false)}
                                >
                                    Save Draft
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    h="38px"
                                    px={5}
                                    bg="#155EEF"
                                    color="white"
                                    borderRadius="xl"
                                    fontWeight="800"
                                    fontSize="xs"
                                    _hover={{ bg: '#1D4ED8' }}
                                    isLoading={saving}
                                    onClick={() => handleSaveChanges(true)}
                                >
                                    Save Changes
                                </Button>
                            </HStack>
                        </Flex>
                    </Box>
                </Grid>
            )}

            {/* Create Custom Menu Modal */}
            {createModalOpen && (
                <Box position="fixed" inset={0} bg="rgba(15, 23, 42, 0.55)" backdropFilter="blur(3px)" zIndex={1400} display="flex" alignItems="center" justifyContent="center" p={4}>
                    <Box bg="white" borderRadius="2xl" maxW="460px" w="100%" p={6} boxShadow="2xl">
                        <Flex justify="space-between" align="center" mb={4}>
                            <Text fontSize="md" fontWeight="900" color="#101828">Create Navigation Menu</Text>
                            <Button size="xs" variant="ghost" onClick={() => setCreateModalOpen(false)}><CloseIcon size={14} /></Button>
                        </Flex>
                        <form onSubmit={handleCreateMenu}>
                            <VStack align="stretch" gap={3.5}>
                                <Box>
                                    <Text fontSize="xs" fontWeight="700" mb={1}>Menu Name *</Text>
                                    <Input
                                        size="sm"
                                        borderRadius="xl"
                                        value={newMenuForm.name}
                                        onChange={(e) => setNewMenuForm((p) => ({ ...p, name: e.target.value }))}
                                        placeholder="e.g. Seasonal Campaigns Header"
                                        required
                                    />
                                </Box>
                                <Box>
                                    <Text fontSize="xs" fontWeight="700" mb={1}>Display Location</Text>
                                    <select
                                        value={newMenuForm.location}
                                        onChange={(e) => setNewMenuForm((p) => ({ ...p, location: e.target.value }))}
                                        style={{ width: '100%', height: '36px', borderRadius: '10px', border: '1px solid #D0D5DD', padding: '0 10px', fontSize: '12.5px' }}
                                    >
                                        {locations.map((l) => <option key={l.key} value={l.key}>{l.label}</option>)}
                                    </select>
                                </Box>
                                <Flex justify="flex-end" gap={2} pt={2}>
                                    <Button size="sm" variant="outline" onClick={() => setCreateModalOpen(false)}>Cancel</Button>
                                    <Button type="submit" size="sm" bg="#155EEF" color="white">Create Menu</Button>
                                </Flex>
                            </VStack>
                        </form>
                    </Box>
                </Box>
            )}

            {/* Live Pre-Publish Desktop & Mobile Preview Modal */}
            {previewOpen && (
                <Box position="fixed" inset={0} bg="rgba(15, 23, 42, 0.62)" backdropFilter="blur(3px)" zIndex={1400} display="flex" alignItems="center" justifyContent="center" p={4}>
                    <Box bg="white" borderRadius="2xl" maxW="780px" w="100%" p={6} boxShadow="2xl">
                        <Flex justify="space-between" align="center" mb={4} flexWrap="wrap" gap={2}>
                            <Box>
                                <Text fontSize="md" fontWeight="900" color="#101828">Live Menu Preview ({menuName})</Text>
                                <Text fontSize="xs" color="#667085">Location: {menuLocation} — previewing unsaved arrangement without publishing.</Text>
                            </Box>
                            <HStack gap={2}>
                                <Button size="xs" variant={previewViewport === 'desktop' ? 'solid' : 'outline'} bg={previewViewport === 'desktop' ? '#155EEF' : 'white'} color={previewViewport === 'desktop' ? 'white' : '#344054'} leftIcon={<MonitorIcon size={12} />} onClick={() => setPreviewViewport('desktop')}>
                                    Desktop
                                </Button>
                                <Button size="xs" variant={previewViewport === 'mobile' ? 'solid' : 'outline'} bg={previewViewport === 'mobile' ? '#155EEF' : 'white'} color={previewViewport === 'mobile' ? 'white' : '#344054'} leftIcon={<SmartphoneIcon size={12} />} onClick={() => setPreviewViewport('mobile')}>
                                    Mobile
                                </Button>
                                <Button size="xs" variant="ghost" onClick={() => setPreviewOpen(false)}><CloseIcon size={15} /></Button>
                            </HStack>
                        </Flex>

                        {previewViewport === 'desktop' ? (
                            <Box p={4} borderRadius="xl" bg="#F8FAFC" borderWidth="1px" borderColor="#E2E8F0">
                                <Flex bg="white" borderRadius="full" px={5} py={3} boxShadow="md" justify="space-between" align="center" flexWrap="wrap" gap={3}>
                                    <Text fontSize="sm" fontWeight="900" color="#071B3A">MigratePay</Text>
                                    <HStack gap={4} flexWrap="wrap">
                                        {treeItems.filter((i) => i.is_visible !== false).map((item) => (
                                            <Box key={item._cid}>
                                                <Text fontSize="xs" fontWeight="800" color="#0F172A">
                                                    {item.label} {item.children?.length ? '▾' : ''}
                                                </Text>
                                                {item.children?.length > 0 && (
                                                    <VStack align="flex-start" gap={0.5} pl={2} mt={1} borderLeftWidth="2px" borderColor="#BFDBFE">
                                                        {item.children.filter((c) => c.is_visible !== false).map((c) => (
                                                            <Text key={c._cid} fontSize="11px" color="#475467" fontWeight="600">{c.label}</Text>
                                                        ))}
                                                    </VStack>
                                                )}
                                            </Box>
                                        ))}
                                    </HStack>
                                    <Badge bg="#155EEF" color="white" borderRadius="full" px={3} py={1} fontSize="10px">LOGIN</Badge>
                                </Flex>
                            </Box>
                        ) : (
                            <Flex justify="center">
                                <Box w="320px" p={5} borderRadius="2xl" bg="#F8FAFC" borderWidth="1px" borderColor="#CBD5E1">
                                    <VStack align="center" gap={3}>
                                        {treeItems.filter((i) => i.is_visible !== false).map((item) => (
                                            <VStack key={item._cid} gap={1} align="center">
                                                <Text fontSize="sm" fontWeight="900" color="#0F172A">{item.label}</Text>
                                                {item.children?.filter((c) => c.is_visible !== false).map((c) => (
                                                    <Text key={c._cid} fontSize="xs" color="#475467" fontWeight="600">{c.label}</Text>
                                                ))}
                                            </VStack>
                                        ))}
                                    </VStack>
                                </Box>
                            </Flex>
                        )}
                    </Box>
                </Box>
            )}
        </VStack>
    );
};
