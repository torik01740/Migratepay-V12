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
    Portal,
} from '@chakra-ui/react';
import adminApi from '../../../services/adminApi';
import { toaster } from '../../../components/feedback/toaster';
import { MigratePayDatePicker } from '../../../components/common/MigratePayCalendar';
import {
    ArrowLeftIcon,
    EyeIcon,
    SendIcon,
    SearchIcon,
    TypeIcon,
    ImageIcon,
    TagIcon,
    CalendarIcon,
    MousePointerIcon,
    StarIcon,
    CodeIcon,
    LayersIcon,
    SlidersIcon,
    MonitorIcon,
    TabletIcon,
    SmartphoneIcon,
    UndoIcon,
    RedoIcon,
    CopyIcon,
    TrashIcon,
    LockIcon,
    UnlockIcon,
    PlusIcon,
    CloseIcon,
} from '../../../components/common/Icons';

const DEFAULT_CANVAS_W = 680;
const DEFAULT_CANVAS_H = 260;

const BACKGROUND_GRADIENTS = [
    { label: 'Royal Blue', value: 'linear-gradient(125deg, #0F172A 0%, #1D4ED8 55%, #0284C7 100%)' },
    { label: 'Indigo Promo', value: 'linear-gradient(135deg, #312E81 0%, #4F46E5 50%, #7C3AED 100%)' },
    { label: 'Emerald Escrow', value: 'linear-gradient(135deg, #064E3B 0%, #059669 55%, #10B981 100%)' },
    { label: 'Midnight Gold', value: 'linear-gradient(135deg, #0A1128 0%, #1E293B 65%, #334155 100%)' },
    { label: 'Sunset Flash', value: 'linear-gradient(135deg, #7C2D12 0%, #EA580C 55%, #F59E0B 100%)' },
];

const BUILT_IN_TEMPLATES = [
    {
        id: 'tpl-30off',
        name: '30% OFF Coupon Launch',
        campaign_type: 'coupon',
        placement: 'above_header',
        design: {
            mode: 'canvas',
            bg_color: '#1D4ED8',
            bg_gradient: BACKGROUND_GRADIENTS[0].value,
            text_color: '#FFFFFF',
            border_radius: 16,
            height: 240,
            show_close: true,
        },
        elements: [
            { id: 'el-1', type: 'promo_label', content: 'LIMITED TIME OFFER', x: 240, y: 26, width: 170, height: 28, fontSize: 11, fontWeight: 800, bgColor: '#FACC15', color: '#0F172A', opacity: 1, rotation: 0, mobileX: 20, mobileY: 20, mobileHidden: false },
            { id: 'el-2', type: 'heading', content: 'Get 30% OFF', x: 240, y: 66, width: 360, height: 48, fontSize: 38, fontWeight: 900, color: '#FACC15', opacity: 1, rotation: 0, mobileX: 20, mobileY: 56, mobileFontSize: 24 },
            { id: 'el-3', type: 'coupon', content: 'MIGRATE30', label: 'Use code:', x: 240, y: 124, width: 250, height: 34, fontSize: 14, fontWeight: 800, color: '#FFFFFF', opacity: 1, rotation: 0, mobileX: 20, mobileY: 96 },
            { id: 'el-4', type: 'button', content: 'Shop Now', link: '/auth', x: 240, y: 172, width: 160, height: 40, fontSize: 14, fontWeight: 800, bgColor: '#FACC15', textColor: '#0F172A', borderRadius: 999, opacity: 1, rotation: 0, mobileX: 20, mobileY: 140 },
            { id: 'el-5', type: 'shape', content: 'GIFT', x: 36, y: 42, width: 164, height: 164, bgColor: 'linear-gradient(135deg, #8B5CF6, #6366F1)', borderRadius: 24, opacity: 0.95, rotation: -4, mobileHidden: true },
        ],
    },
    {
        id: 'tpl-flash',
        name: 'Flash Deal Countdown',
        campaign_type: 'seasonal',
        placement: 'below_header',
        design: {
            mode: 'canvas',
            bg_color: '#312E81',
            bg_gradient: BACKGROUND_GRADIENTS[1].value,
            text_color: '#FFFFFF',
            border_radius: 16,
            height: 220,
            show_close: true,
        },
        elements: [
            { id: 'f-1', type: 'discount_badge', content: '50% FEE OFF', x: 36, y: 30, width: 130, height: 28, fontSize: 12, fontWeight: 800, bgColor: '#F97316', color: '#FFFFFF', opacity: 1, rotation: 0 },
            { id: 'f-2', type: 'heading', content: '48-Hour Escrow Fee Flash Sale', x: 36, y: 70, width: 450, height: 42, fontSize: 28, fontWeight: 900, color: '#FFFFFF', opacity: 1, rotation: 0 },
            { id: 'f-3', type: 'countdown', content: 'Ends Soon', targetDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 16), x: 36, y: 120, width: 220, height: 30, fontSize: 13, fontWeight: 700, color: '#FDE047', opacity: 1, rotation: 0 },
            { id: 'f-4', type: 'button', content: 'Initiate Deal Now', link: '/auth', x: 36, y: 162, width: 185, height: 38, fontSize: 13, fontWeight: 800, bgColor: '#FFFFFF', textColor: '#312E81', borderRadius: 999, opacity: 1, rotation: 0 },
        ],
    },
    {
        id: 'tpl-free-setup',
        name: 'Zero Setup Escrow Offer',
        campaign_type: 'promotional',
        placement: 'between_sections',
        design: {
            mode: 'canvas',
            bg_color: '#059669',
            bg_gradient: BACKGROUND_GRADIENTS[2].value,
            text_color: '#FFFFFF',
            border_radius: 16,
            height: 200,
            show_close: true,
        },
        elements: [
            { id: 'z-1', type: 'heading', content: 'Free First Deal Protection', x: 36, y: 36, width: 420, height: 40, fontSize: 28, fontWeight: 900, color: '#FFFFFF', opacity: 1, rotation: 0 },
            { id: 'z-2', type: 'paragraph', content: 'Verify your account today and waive 100% platform escrow fees on your first transaction.', x: 36, y: 84, width: 460, height: 44, fontSize: 14, fontWeight: 500, color: '#ECFDF5', opacity: 1, rotation: 0 },
            { id: 'z-3', type: 'button', content: 'Claim Free Deal', link: '/auth', x: 36, y: 140, width: 170, height: 38, fontSize: 13, fontWeight: 800, bgColor: '#FDE047', textColor: '#064E3B', borderRadius: 12, opacity: 1, rotation: 0 },
        ],
    },
];

const ELEMENT_LIBRARY = [
    { group: 'Basic', type: 'heading', label: 'Heading', icon: TypeIcon, defaults: { content: 'Headline Text', width: 320, height: 44, fontSize: 28, fontWeight: 900, color: '#FFFFFF' } },
    { group: 'Basic', type: 'subheading', label: 'Subheading', icon: TypeIcon, defaults: { content: 'Supporting promotional headline', width: 340, height: 32, fontSize: 17, fontWeight: 700, color: '#E2E8F0' } },
    { group: 'Basic', type: 'paragraph', label: 'Paragraph', icon: TypeIcon, defaults: { content: 'Describe your limited-time escrow promotion clearly.', width: 360, height: 44, fontSize: 14, fontWeight: 500, color: '#F8FAFC' } },
    { group: 'Basic', type: 'image', label: 'Image Layer', icon: ImageIcon, defaults: { src: '', alt: 'Promotional artwork', width: 140, height: 140, objectFit: 'contain', borderRadius: 12, opacity: 1 } },
    { group: 'Basic', type: 'button', label: 'CTA Button', icon: MousePointerIcon, defaults: { content: 'Claim Offer', link: '/auth', width: 156, height: 40, fontSize: 14, fontWeight: 800, bgColor: '#FACC15', textColor: '#0F172A', borderRadius: 999 } },
    { group: 'Basic', type: 'icon', label: 'Badge Icon', icon: StarIcon, defaults: { content: 'VERIFIED PROMO', width: 130, height: 30, fontSize: 12, fontWeight: 800, color: '#FDE047' } },
    { group: 'Basic', type: 'divider', label: 'Divider', icon: LayersIcon, defaults: { width: 280, height: 4, bgColor: 'rgba(255,255,255,0.35)' } },
    { group: 'Basic', type: 'spacer', label: 'Spacer', icon: SlidersIcon, defaults: { width: 100, height: 24 } },
    { group: 'Promotional', type: 'coupon', label: 'Coupon Code', icon: TagIcon, defaults: { content: 'MIGRATE20', label: 'Code:', width: 220, height: 36, fontSize: 13, fontWeight: 800, color: '#FFFFFF' } },
    { group: 'Promotional', type: 'discount_badge', label: 'Discount Badge', icon: TagIcon, defaults: { content: '25% OFF', width: 120, height: 30, fontSize: 12, fontWeight: 900, bgColor: '#FACC15', color: '#0F172A' } },
    { group: 'Promotional', type: 'countdown', label: 'Countdown', icon: CalendarIcon, defaults: { content: 'Limited Time', targetDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16), width: 200, height: 32, fontSize: 13, fontWeight: 700, color: '#FDE047' } },
    { group: 'Promotional', type: 'promo_label', label: 'Promo Pill', icon: StarIcon, defaults: { content: 'SPECIAL OFFER', width: 140, height: 28, fontSize: 11, fontWeight: 800, bgColor: '#38BDF8', color: '#0F172A' } },
    { group: 'Promotional', type: 'price', label: 'Savings Text', icon: TagIcon, defaults: { content: 'Save up to ৳500 on Escrow Fees', width: 260, height: 32, fontSize: 14, fontWeight: 800, color: '#FACC15' } },
    { group: 'Advanced', type: 'shape', label: 'Shape / Accent', icon: LayersIcon, defaults: { content: '', width: 120, height: 120, bgColor: 'rgba(255,255,255,0.16)', borderRadius: 24, opacity: 0.9 } },
    { group: 'Advanced', type: 'rich_text', label: 'Custom HTML', icon: CodeIcon, defaults: { content: 'Limited Campaign Offer', width: 280, height: 36, fontSize: 14, fontWeight: 600, color: '#FFFFFF' } },
];

export const BannerEditorPage = ({ bannerId = null, onBack, onSaved }) => {
    const isNew = !bannerId;
    const draftStorageKey = `mp_banner_autosave_${bannerId || 'new'}`;

    const [loading, setLoading] = useState(Boolean(bannerId));
    const [saving, setSaving] = useState(false);
    const [name, setName] = useState('New Year Special Offer');
    const [description, setDescription] = useState('');
    const [campaignType, setCampaignType] = useState('coupon');
    const [status, setStatus] = useState('draft');
    const [placement, setPlacement] = useState('above_header');
    const [priority, setPriority] = useState(1);
    const [positionBehavior, setPositionBehavior] = useState('static');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [targeting, setTargeting] = useState({ desktop_visible: true, mobile_visible: true });
    const [design, setDesign] = useState(BUILT_IN_TEMPLATES[0].design);
    const [elements, setElements] = useState(BUILT_IN_TEMPLATES[0].elements);

    // Studio UI state
    const [leftTab, setLeftTab] = useState('elements'); // 'elements' | 'templates' | 'layers'
    const [rightTab, setRightTab] = useState('properties'); // 'properties' | 'canvas'
    const [libSearch, setLibSearch] = useState('');
    const [canvasViewport, setCanvasViewport] = useState('desktop'); // 'desktop' | 'tablet' | 'mobile'
    const [previewViewport, setPreviewViewport] = useState('mobile'); // contextual live homepage preview
    const [selectedId, setSelectedId] = useState('el-4');
    const [showGrid, setShowGrid] = useState(true);
    const [snapGrid, setSnapGrid] = useState(true);
    const [customTemplates, setCustomTemplates] = useState([]);
    const [recoveredDraftBanner, setRecoveredDraftBanner] = useState(false);

    // Undo / Redo stacks
    const [historyPast, setHistoryPast] = useState([]);
    const [historyFuture, setHistoryFuture] = useState([]);

    // Media Vault Modal & Direct Uploads
    const [mediaModalOpen, setMediaModalOpen] = useState(false);
    const [mediaTarget, setMediaTarget] = useState('element'); // 'element' | 'background'
    const [mediaItems, setMediaItems] = useState([]);
    const [mediaLoading, setMediaLoading] = useState(false);
    const [previewModalOpen, setPreviewModalOpen] = useState(false);

    const canvasRef = useRef(null);
    const fileInputRef = useRef(null);
    const dragSessionRef = useRef(null);

    const pushHistory = useCallback((nextElements, nextDesign = design) => {
        setHistoryPast((prev) => [...prev.slice(-24), { elements: JSON.parse(JSON.stringify(elements)), design: { ...design } }]);
        setHistoryFuture([]);
        setElements(nextElements);
        if (nextDesign !== design) setDesign(nextDesign);
    }, [elements, design]);

    const handleUndo = () => {
        if (historyPast.length === 0) return;
        const last = historyPast[historyPast.length - 1];
        setHistoryFuture((f) => [{ elements: JSON.parse(JSON.stringify(elements)), design: { ...design } }, ...f]);
        setHistoryPast((p) => p.slice(0, -1));
        setElements(last.elements);
        setDesign(last.design);
    };

    const handleRedo = () => {
        if (historyFuture.length === 0) return;
        const next = historyFuture[0];
        setHistoryPast((p) => [...p, { elements: JSON.parse(JSON.stringify(elements)), design: { ...design } }]);
        setHistoryFuture((f) => f.slice(1));
        setElements(next.elements);
        setDesign(next.design);
    };

    useEffect(() => {
        adminApi.getBanners({ templates_only: 1 }).then((res) => {
            setCustomTemplates(res.banners || res.data || []);
        }).catch(() => {});

        if (!bannerId) {
            try {
                const raw = localStorage.getItem(draftStorageKey);
                if (raw) {
                    const saved = JSON.parse(raw);
                    if (saved?.elements?.length) {
                        setRecoveredDraftBanner(true);
                    }
                }
            } catch {}
            return;
        }

        setLoading(true);
        adminApi.getBanner(bannerId)
            .then((res) => {
                const b = res.banner || res.data;
                if (!b) return;
                setName(b.name || 'Untitled Banner');
                setDescription(b.description || '');
                setCampaignType(b.campaign_type || 'promotional');
                setStatus(b.status === 'disabled' ? 'paused' : (b.status || 'draft'));
                setPlacement(b.placement || 'above_header');
                setPriority(b.priority ?? 10);
                setPositionBehavior(b.position_behavior || 'static');
                setStartDate(b.start_date ? String(b.start_date).slice(0, 16) : '');
                setEndDate(b.end_date ? String(b.end_date).slice(0, 16) : '');
                setTargeting(b.targeting || { desktop_visible: true, mobile_visible: true });
                const d = b.design || {};
                setDesign({
                    mode: 'canvas',
                    bg_color: d.bg_color || '#1D4ED8',
                    bg_gradient: d.bg_gradient || BACKGROUND_GRADIENTS[0].value,
                    bg_image: d.bg_image || '',
                    text_color: d.text_color || '#FFFFFF',
                    border_radius: d.border_radius ?? 16,
                    height: d.height ?? 240,
                    show_close: d.show_close ?? true,
                });
                const loadedEls = Array.isArray(b.elements) ? b.elements.map((el, i) => ({
                    id: el.id || `el-${i}-${Date.now()}`,
                    x: el.x ?? 40,
                    y: el.y ?? (30 + i * 44),
                    width: el.width ?? 280,
                    height: el.height ?? 40,
                    opacity: el.opacity ?? 1,
                    rotation: el.rotation ?? 0,
                    ...el,
                })) : [];
                setElements(loadedEls);
                if (loadedEls[0]) setSelectedId(loadedEls[0].id);
            })
            .catch(() => {
                toaster.error({ title: 'Load Failed', description: 'Could not load banner details.' });
            })
            .finally(() => setLoading(false));
    }, [bannerId, draftStorageKey]);

    // Autosave working draft locally every 3s
    useEffect(() => {
        if (loading) return;
        const timer = setTimeout(() => {
            try {
                localStorage.setItem(draftStorageKey, JSON.stringify({
                    name, description, campaignType, placement, priority, design, elements, updatedAt: Date.now(),
                }));
            } catch {}
        }, 1200);
        return () => clearTimeout(timer);
    }, [loading, draftStorageKey, name, description, campaignType, placement, priority, design, elements]);

    const restoreAutosavedDraft = () => {
        try {
            const saved = JSON.parse(localStorage.getItem(draftStorageKey) || '{}');
            if (saved.name) setName(saved.name);
            if (saved.description !== undefined) setDescription(saved.description);
            if (saved.campaignType) setCampaignType(saved.campaignType);
            if (saved.placement) setPlacement(saved.placement);
            if (saved.priority) setPriority(saved.priority);
            if (saved.design) setDesign(saved.design);
            if (Array.isArray(saved.elements)) setElements(saved.elements);
            setRecoveredDraftBanner(false);
            toaster.success({ title: 'Draft Restored', description: 'Unsaved canvas changes recovered.' });
        } catch {}
    };

    const selectedEl = elements.find((e) => e.id === selectedId) || null;

    const updateSelectedElement = (patch, recordUndo = false) => {
        if (!selectedId) return;
        const next = elements.map((el) => (el.id === selectedId ? { ...el, ...patch } : el));
        if (recordUndo) {
            pushHistory(next);
        } else {
            setElements(next);
        }
    };

    const addElementToCanvas = (libItem, dropX = null, dropY = null) => {
        const id = `el-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        const isMobile = canvasViewport === 'mobile';
        const baseX = dropX !== null ? Math.max(8, Math.round(dropX)) : 48 + (elements.length % 4) * 20;
        const baseY = dropY !== null ? Math.max(8, Math.round(dropY)) : 32 + (elements.length % 4) * 32;

        const newEl = {
            id,
            type: libItem.type,
            x: baseX,
            y: baseY,
            mobileX: Math.min(baseX, 20),
            mobileY: baseY,
            rotation: 0,
            opacity: 1,
            locked: false,
            mobileHidden: false,
            ...libItem.defaults,
        };
        if (isMobile) {
            newEl.mobileX = baseX;
            newEl.mobileY = baseY;
        }
        const next = [...elements, newEl];
        pushHistory(next);
        setSelectedId(id);
        if (libItem.type === 'image') {
            openMediaVault('element', id);
        }
    };

    const duplicateElement = (id) => {
        const src = elements.find((e) => e.id === id);
        if (!src) return;
        const copy = { ...src, id: `el-${Date.now()}`, x: (src.x || 0) + 18, y: (src.y || 0) + 18 };
        pushHistory([...elements, copy]);
        setSelectedId(copy.id);
    };

    const deleteElement = (id) => {
        const next = elements.filter((e) => e.id !== id);
        pushHistory(next);
        if (selectedId === id) setSelectedId(next[0]?.id || null);
    };

    const moveLayer = (id, dir) => {
        const idx = elements.findIndex((e) => e.id === id);
        if (idx === -1) return;
        const target = idx + dir;
        if (target < 0 || target >= elements.length) return;
        const copy = [...elements];
        const [item] = copy.splice(idx, 1);
        copy.splice(target, 0, item);
        pushHistory(copy);
    };

    // Direct Pointer Drag / Corner Resize Engine
    const handlePointerDownElement = (e, el, mode = 'move') => {
        e.stopPropagation();
        setSelectedId(el.id);
        if (el.locked) return;

        const isMobile = canvasViewport === 'mobile';
        const startX = e.clientX;
        const startY = e.clientY;
        const origX = isMobile ? (el.mobileX ?? el.x ?? 20) : (el.x ?? 20);
        const origY = isMobile ? (el.mobileY ?? el.y ?? 20) : (el.y ?? 20);
        const origW = isMobile ? (el.mobileWidth ?? el.width ?? 200) : (el.width ?? 200);
        const origH = el.height ?? 40;

        dragSessionRef.current = { id: el.id, mode, startX, startY, origX, origY, origW, origH, isMobile };

        const onMove = (ev) => {
            const s = dragSessionRef.current;
            if (!s) return;
            const dx = ev.clientX - s.startX;
            const dy = ev.clientY - s.startY;
            const snap = (v) => (snapGrid ? Math.round(v / 10) * 10 : Math.round(v));

            setElements((prev) => prev.map((item) => {
                if (item.id !== s.id) return item;
                if (s.mode === 'move') {
                    const nx = Math.max(0, snap(s.origX + dx));
                    const ny = Math.max(0, snap(s.origY + dy));
                    return s.isMobile ? { ...item, mobileX: nx, mobileY: ny } : { ...item, x: nx, y: ny };
                }
                const nw = Math.max(36, snap(s.origW + dx));
                const nh = Math.max(20, snap(s.origH + dy));
                return s.isMobile ? { ...item, mobileWidth: nw, height: nh } : { ...item, width: nw, height: nh };
            }));
        };

        const onUp = () => {
            dragSessionRef.current = null;
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
    };

    const handleCanvasDrop = async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const rect = canvasRef.current?.getBoundingClientRect();
        const dropX = rect ? e.clientX - rect.left - 40 : 40;
        const dropY = rect ? e.clientY - rect.top - 16 : 40;

        // 1. Dropped library element card
        const libType = e.dataTransfer.getData('application/mp-element-type');
        if (libType) {
            const item = ELEMENT_LIBRARY.find((x) => x.type === libType);
            if (item) addElementToCanvas(item, dropX, dropY);
            return;
        }

        // 2. Dropped image file from desktop
        const file = e.dataTransfer.files?.[0];
        if (file && file.type.startsWith('image/')) {
            await uploadImageToBanner(file, 'element', dropX, dropY);
        }
    };

    const uploadImageToBanner = async (file, target = 'element', x = 40, y = 40) => {
        if (!file || !file.type.startsWith('image/')) {
            toaster.error({ title: 'Invalid Image', description: 'Select a valid PNG, JPG, WEBP, or GIF file.' });
            return;
        }
        const fd = new FormData();
        fd.append('file', file);
        try {
            const res = await adminApi.uploadMedia(fd);
            if (res?.success && res.media) {
                const url = res.media.url;
                if (target === 'background') {
                    setDesign((d) => ({ ...d, bg_image: url }));
                } else if (selectedEl?.type === 'image') {
                    updateSelectedElement({ src: url, alt: res.media.alt_text || selectedEl.alt }, true);
                } else {
                    const id = `el-${Date.now()}`;
                    pushHistory([...elements, { id, type: 'image', src: url, alt: res.media.alt_text || 'Banner image', x, y, width: 150, height: 150, objectFit: 'contain', borderRadius: 12, opacity: 1, rotation: 0 }]);
                    setSelectedId(id);
                }
                toaster.success({ title: 'Image Attached', description: 'Uploaded to Media Vault and placed on canvas.' });
            }
        } catch (err) {
            toaster.error({ title: 'Upload Failed', description: err?.response?.data?.message || 'Unable to upload image.' });
        } finally {
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const openMediaVault = async (target = 'element', forceSelectId = null) => {
        setMediaTarget(target);
        if (forceSelectId) setSelectedId(forceSelectId);
        setMediaModalOpen(true);
        setMediaLoading(true);
        try {
            const res = await adminApi.getMedia({ category: 'image', per_page: 24 });
            setMediaItems(res.media || res.data || []);
        } catch {
            setMediaItems([]);
        } finally {
            setMediaLoading(false);
        }
    };

    const handleSelectMediaAsset = (media) => {
        if (mediaTarget === 'background') {
            setDesign((d) => ({ ...d, bg_image: media.url }));
        } else if (selectedEl?.type === 'image') {
            updateSelectedElement({ src: media.url, alt: media.alt_text || selectedEl.alt }, true);
        } else {
            const id = `el-${Date.now()}`;
            pushHistory([...elements, { id, type: 'image', src: media.url, alt: media.alt_text || 'Promo asset', x: 36, y: 36, width: 150, height: 150, objectFit: 'contain', borderRadius: 12, opacity: 1, rotation: 0 }]);
            setSelectedId(id);
        }
        setMediaModalOpen(false);
    };

    const applyTemplate = (tpl) => {
        const cloneDesign = { ...(tpl.design || BUILT_IN_TEMPLATES[0].design), mode: 'canvas' };
        const cloneEls = (tpl.elements || []).map((e, i) => ({ ...e, id: `el-${Date.now()}-${i}` }));
        pushHistory(cloneEls, cloneDesign);
        setCampaignType(tpl.campaign_type || 'promotional');
        if (tpl.placement) setPlacement(tpl.placement);
        if (cloneEls[0]) setSelectedId(cloneEls[0].id);
        toaster.success({ title: 'Template Applied', description: `"${tpl.name}" loaded into studio.` });
    };

    const handleSave = async (nextStatus = status, asTemplate = false) => {
        if (!name.trim()) {
            toaster.error({ title: 'Name Required', description: 'Enter a campaign name for this banner.' });
            return;
        }
        if (nextStatus === 'active' && elements.length === 0) {
            toaster.error({ title: 'Empty Canvas', description: 'Add at least one text, image, or button element before publishing.' });
            return;
        }
        if (nextStatus === 'scheduled' && !startDate) {
            toaster.error({ title: 'Schedule Required', description: 'Choose a Start Date & Time before scheduling.' });
            return;
        }
        const invalidBtn = elements.find((e) => (e.type === 'button' || e.type === 'cta') && (!e.content?.trim() || !e.link?.trim()));
        if (nextStatus === 'active' && invalidBtn) {
            toaster.error({ title: 'Invalid Button URL', description: 'Published CTA buttons must have both label text and a destination URL.' });
            return;
        }

        setSaving(true);
        try {
            const payload = {
                name: asTemplate ? `${name.trim()} Template` : name.trim(),
                description: description.trim() || null,
                campaign_type: campaignType,
                status: nextStatus === 'paused' ? 'disabled' : nextStatus,
                placement,
                priority: Number(priority) || 10,
                position_behavior: positionBehavior,
                start_date: startDate || null,
                end_date: endDate || null,
                targeting,
                design: { ...design, mode: 'canvas' },
                elements,
                is_template: asTemplate,
            };

            if (asTemplate) {
                const res = await adminApi.createBanner({ ...payload, status: 'draft' });
                setCustomTemplates((prev) => [res.banner || res.data, ...prev]);
                toaster.success({ title: 'Template Saved', description: 'Reusable banner template added to your library.' });
                return;
            }

            if (isNew) {
                await adminApi.createBanner(payload);
                toaster.success({ title: 'Banner Saved', description: nextStatus === 'active' ? 'Banner published live to homepage.' : 'Banner created.' });
            } else {
                await adminApi.updateBanner(bannerId, payload);
                toaster.success({ title: 'Banner Updated', description: nextStatus === 'active' ? 'Banner changes are live.' : 'Changes saved.' });
            }

            try { localStorage.removeItem(draftStorageKey); } catch {}
            onSaved?.();
        } catch (err) {
            toaster.error({
                title: 'Save Failed',
                description: err?.response?.data?.message || 'Unable to save banner configuration.',
            });
        } finally {
            setSaving(false);
        }
    };

    const renderElementInner = (el, isMobileView = false) => {
        const fs = isMobileView && el.mobileFontSize ? el.mobileFontSize : (el.fontSize || 14);
        switch (el.type) {
            case 'heading':
            case 'subheading':
            case 'paragraph':
            case 'description':
            case 'rich_text':
            case 'price':
                return (
                    <Text fontSize={`${fs}px`} fontWeight={el.fontWeight || 700} color={el.color || design.text_color || '#FFFFFF'} lineHeight={el.lineHeight || 1.25} letterSpacing={`${el.letterSpacing || 0}px`} textAlign={el.textAlign || 'left'}>
                        {el.content}
                    </Text>
                );
            case 'promo_label':
            case 'discount_badge':
            case 'icon':
                return (
                    <Badge bg={el.bgColor || '#FACC15'} color={el.color || '#0F172A'} px={3} py={1} borderRadius="full" fontSize={`${fs}px`} fontWeight="900">
                        {el.content}
                    </Badge>
                );
            case 'coupon':
                return (
                    <Flex align="center" gap={2} px={3} py={1} borderRadius="lg" bg="rgba(15,23,42,0.45)" borderWidth="1.5px" borderStyle="dashed" borderColor="whiteAlpha.700" color="white" fontSize={`${fs}px`} fontWeight="700">
                        <Text>{el.label || 'Code:'}</Text>
                        <Text fontFamily="mono" color="#FACC15" fontWeight="900">{el.content}</Text>
                    </Flex>
                );
            case 'countdown':
                return (
                    <Flex align="center" gap={1.5} px={2.5} py={1} borderRadius="lg" bg="rgba(255,255,255,0.16)" color={el.color || '#FDE047'} fontSize={`${fs}px`} fontWeight="800">
                        <CalendarIcon size={13} />
                        <Text>{el.targetDate ? `Ends ${new Date(el.targetDate).toLocaleDateString()}` : el.content}</Text>
                    </Flex>
                );
            case 'button':
            case 'cta':
                return (
                    <Flex align="center" justify="center" w="full" h="full" px={4} bg={el.bgColor || '#FACC15'} color={el.textColor || '#0F172A'} borderRadius={`${el.borderRadius ?? 999}px`} fontSize={`${fs}px`} fontWeight="800" boxShadow="0 4px 12px rgba(0,0,0,0.2)">
                        {el.content} →
                    </Flex>
                );
            case 'image':
                return el.src ? (
                    <img
                        src={el.src}
                        alt={el.alt || 'Banner visual'}
                        style={{ width: '100%', height: '100%', objectFit: el.objectFit || 'contain', borderRadius: `${el.borderRadius || 0}px`, pointerEvents: 'none' }}
                    />
                ) : (
                    <Flex w="full" h="full" borderRadius="xl" bg="rgba(255,255,255,0.16)" borderWidth="1px" borderStyle="dashed" borderColor="whiteAlpha.600" align="center" justify="center" direction="column" color="white" p={2}>
                        <ImageIcon size={20} />
                        <Text fontSize="10px" mt={1}>Select Image</Text>
                    </Flex>
                );
            case 'shape':
                return (
                    <Box w="full" h="full" background={el.bgColor || 'rgba(255,255,255,0.2)'} borderRadius={`${el.borderRadius ?? 20}px`} display="flex" alignItems="center" justifyContent="center">
                        {el.content === 'GIFT' && (
                            <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
                                <rect x="10" y="24" width="44" height="30" rx="6" fill="#7C3AED" stroke="#DDD6FE" strokeWidth="2" />
                                <rect x="8" y="18" width="48" height="10" rx="4" fill="#8B5CF6" />
                                <rect x="29" y="18" width="6" height="36" fill="#FACC15" />
                                <rect x="10" y="24" width="44" height="5" fill="#FDE047" />
                                <circle cx="26" cy="14" r="5" stroke="#FACC15" strokeWidth="3" />
                                <circle cx="38" cy="14" r="5" stroke="#FACC15" strokeWidth="3" />
                            </svg>
                        )}
                    </Box>
                );
            case 'divider':
                return <Box w="full" h="2px" bg={el.bgColor || 'rgba(255,255,255,0.35)'} />;
            default:
                return <Text fontSize="xs" color="white">{el.content}</Text>;
        }
    };

    const canvasBgStyle = design.bg_image
        ? `linear-gradient(rgba(10,17,40,0.45), rgba(10,17,40,0.45)), url('${design.bg_image}') center/cover no-repeat`
        : (design.bg_gradient || design.bg_color || BACKGROUND_GRADIENTS[0].value);

    const canvasDims = canvasViewport === 'mobile'
        ? { w: 340, h: Math.max(200, Number(design.height) || 220) }
        : canvasViewport === 'tablet'
            ? { w: 540, h: Number(design.height) || 240 }
            : { w: DEFAULT_CANVAS_W, h: Number(design.height) || DEFAULT_CANVAS_H };

    if (loading) {
        return (
            <Flex py={20} justify="center" align="center" gap={3}>
                <Spinner color="#155EEF" size="lg" />
                <Text fontSize="sm" fontWeight="700" color="#475467">Loading Visual Banner Studio...</Text>
            </Flex>
        );
    }

    return (
        <Box maxW="1480px" mx="auto" spaceY={4}>
            <input
                type="file"
                accept="image/*"
                ref={fileInputRef}
                style={{ display: 'none' }}
                onChange={(e) => uploadImageToBanner(e.target.files?.[0], mediaTarget)}
            />

            {recoveredDraftBanner && (
                <Flex bg="#FFFAEB" borderWidth="1px" borderColor="#FEDF89" borderRadius="xl" px={4} py={2.5} justify="space-between" align="center" gap={3}>
                    <Text fontSize="xs" fontWeight="700" color="#B54708">
                        An unsaved autosaved draft of this banner was found locally.
                    </Text>
                    <HStack gap={2}>
                        <Button size="xs" bg="#F79009" color="white" borderRadius="lg" onClick={restoreAutosavedDraft}>Restore Draft</Button>
                        <Button size="xs" variant="ghost" onClick={() => setRecoveredDraftBanner(false)}>Dismiss</Button>
                    </HStack>
                </Flex>
            )}

            {/* Studio Top Action Bar */}
            <Flex
                bg="white"
                borderRadius="2xl"
                borderWidth="1px"
                borderColor="#E5EAF2"
                px={4}
                py={3}
                justify="space-between"
                align="center"
                gap={3}
                flexWrap="wrap"
                boxShadow="0 2px 10px rgba(15,23,42,0.03)"
            >
                <HStack gap={3} flex="1" minW="260px">
                    <Button size="xs" variant="outline" borderRadius="xl" onClick={onBack}>
                        <HStack gap={1.5}><ArrowLeftIcon size={13} /><Text>Notice Banners</Text></HStack>
                    </Button>
                    <Text color="#98A2B3">›</Text>
                    <Input
                        size="sm"
                        maxW="320px"
                        fontWeight="800"
                        borderRadius="xl"
                        borderColor="#E5EAF2"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Banner Campaign Title..."
                    />
                    <Badge bg="#EFF6FF" color="#155EEF" borderRadius="full" px={2.5} py={0.5} fontSize="11px" fontWeight="700">
                        {placement.replace(/_/g, ' ')}
                    </Badge>
                </HStack>

                <HStack gap={2} flexWrap="wrap">
                    <Button size="sm" variant="outline" borderRadius="xl" onClick={() => handleSave('draft', true)} disabled={saving}>
                        Save as Template
                    </Button>
                    <Button size="sm" variant="outline" borderRadius="xl" onClick={() => setPreviewModalOpen(true)}>
                        <HStack gap={1.5}><EyeIcon size={14} /><Text>Preview</Text></HStack>
                    </Button>
                    <Button size="sm" variant="outline" borderRadius="xl" onClick={() => handleSave('draft')} disabled={saving}>
                        Save Draft
                    </Button>
                    <Button
                        size="sm"
                        bg="#155EEF"
                        color="white"
                        borderRadius="xl"
                        px={4}
                        fontWeight="800"
                        _hover={{ bg: '#1D4ED8' }}
                        disabled={saving}
                        onClick={() => handleSave(status === 'scheduled' ? 'scheduled' : 'active')}
                    >
                        <HStack gap={1.5}><SendIcon size={14} /><Text>{status === 'scheduled' ? 'Schedule Banner' : 'Publish Banner'}</Text></HStack>
                    </Button>
                </HStack>
            </Flex>

            {/* THREE-PANEL VISUAL STUDIO */}
            <Grid
                templateColumns={{ base: '1fr', lg: '260px minmax(0, 1fr) 325px' }}
                gap={4}
                alignItems="start"
            >
                {/* LEFT PANEL: ELEMENTS / TEMPLATES / LAYERS */}
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={3.5} boxShadow="0 2px 10px rgba(15,23,42,0.03)">
                    <SimpleGrid columns={3} bg="#F8FAFC" p={1} borderRadius="xl" mb={3} gap={1}>
                        {[
                            { id: 'elements', label: 'Elements' },
                            { id: 'templates', label: 'Templates' },
                            { id: 'layers', label: 'Layers' },
                        ].map((t) => (
                            <Button
                                key={t.id}
                                size="xs"
                                h="30px"
                                borderRadius="lg"
                                bg={leftTab === t.id ? '#155EEF' : 'transparent'}
                                color={leftTab === t.id ? 'white' : '#475467'}
                                fontWeight="700"
                                onClick={() => setLeftTab(t.id)}
                            >
                                {t.label}
                            </Button>
                        ))}
                    </SimpleGrid>

                    {leftTab === 'elements' && (
                        <VStack align="stretch" gap={3} maxH="620px" overflowY="auto" pr={0.5}>
                            <Box position="relative">
                                <Box position="absolute" left={2.5} top="50%" transform="translateY(-50%)" color="#98A2B3">
                                    <SearchIcon size={13} />
                                </Box>
                                <Input size="xs" pl={7} borderRadius="lg" placeholder="Search elements..." value={libSearch} onChange={(e) => setLibSearch(e.target.value)} />
                            </Box>
                            {['Basic', 'Promotional', 'Advanced'].map((groupName) => {
                                const groupItems = ELEMENT_LIBRARY.filter((x) =>
                                    x.group === groupName && (!libSearch.trim() || x.label.toLowerCase().includes(libSearch.toLowerCase()))
                                );
                                if (groupItems.length === 0) return null;
                                return (
                                    <Box key={groupName}>
                                        <Text fontSize="10px" fontWeight="800" color="#667085" textTransform="uppercase" mb={1.5}>
                                            {groupName} Elements
                                        </Text>
                                        <SimpleGrid columns={2} gap={2}>
                                            {groupItems.map((item) => {
                                                const Icon = item.icon;
                                                return (
                                                    <Flex
                                                        key={item.type}
                                                        draggable
                                                        onDragStart={(e) => e.dataTransfer.setData('application/mp-element-type', item.type)}
                                                        direction="column"
                                                        align="center"
                                                        justify="center"
                                                        p={2.5}
                                                        borderRadius="xl"
                                                        borderWidth="1px"
                                                        borderColor="#E5EAF2"
                                                        bg="#F8FAFC"
                                                        cursor="grab"
                                                        gap={1.5}
                                                        _hover={{ borderColor: '#155EEF', bg: '#EFF6FF', color: '#155EEF' }}
                                                        onClick={() => addElementToCanvas(item)}
                                                    >
                                                        <Icon size={16} />
                                                        <Text fontSize="10px" fontWeight="700" textAlign="center">{item.label}</Text>
                                                    </Flex>
                                                );
                                            })}
                                        </SimpleGrid>
                                    </Box>
                                );
                            })}
                        </VStack>
                    )}

                    {leftTab === 'templates' && (
                        <VStack align="stretch" gap={2.5} maxH="620px" overflowY="auto">
                            {[...BUILT_IN_TEMPLATES, ...customTemplates].map((tpl) => (
                                <Box
                                    key={tpl.id}
                                    p={2.5}
                                    borderRadius="xl"
                                    borderWidth="1px"
                                    borderColor="#E5EAF2"
                                    cursor="pointer"
                                    _hover={{ borderColor: '#155EEF', bg: '#F8FAFF' }}
                                    onClick={() => applyTemplate(tpl)}
                                >
                                    <Box h="44px" borderRadius="lg" background={tpl.design?.bg_gradient || tpl.design?.bg_color || '#155EEF'} mb={1.5} />
                                    <Text fontSize="xs" fontWeight="800" color="#101828">{tpl.name}</Text>
                                    <Text fontSize="10px" color="#667085">{tpl.elements?.length || 0} elements</Text>
                                </Box>
                            ))}
                        </VStack>
                    )}

                    {leftTab === 'layers' && (
                        <VStack align="stretch" gap={1.5} maxH="620px" overflowY="auto">
                            {elements.length === 0 ? (
                                <Text fontSize="xs" color="#667085" textAlign="center" py={6}>No layers on canvas</Text>
                            ) : (
                                [...elements].reverse().map((el) => {
                                    const active = el.id === selectedId;
                                    return (
                                        <Flex
                                            key={el.id}
                                            align="center"
                                            justify="space-between"
                                            p={2}
                                            borderRadius="lg"
                                            bg={active ? '#EFF6FF' : '#F8FAFC'}
                                            borderWidth="1px"
                                            borderColor={active ? '#155EEF' : '#E5EAF2'}
                                            cursor="pointer"
                                            onClick={() => setSelectedId(el.id)}
                                        >
                                            <Box minW={0} flex="1">
                                                <Text fontSize="xs" fontWeight="700" color="#101828" truncate>
                                                    {el.content || el.alt || el.type}
                                                </Text>
                                                <Text fontSize="10px" color="#667085">{el.type}{el.mobileHidden ? ' • Hidden Mobile' : ''}</Text>
                                            </Box>
                                            <HStack gap={0.5}>
                                                <Button size="2xs" variant="ghost" title="Bring Forward" onClick={(e) => { e.stopPropagation(); moveLayer(el.id, 1); }}>↑</Button>
                                                <Button size="2xs" variant="ghost" title="Send Backward" onClick={(e) => { e.stopPropagation(); moveLayer(el.id, -1); }}>↓</Button>
                                                <Button size="2xs" variant="ghost" color="#D92D20" onClick={(e) => { e.stopPropagation(); deleteElement(el.id); }}>×</Button>
                                            </HStack>
                                        </Flex>
                                    );
                                })
                            )}
                        </VStack>
                    )}
                </Box>

                {/* CENTER PANEL: INTERACTIVE DRAG & DROP CANVAS */}
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={4} boxShadow="0 2px 10px rgba(15,23,42,0.03)">
                    {/* Canvas Toolbar */}
                    <Flex justify="space-between" align="center" mb={4} pb={3} borderBottomWidth="1px" borderColor="#F1F5F9" flexWrap="wrap" gap={2}>
                        <HStack gap={1} bg="#F8FAFC" p={1} borderRadius="xl" borderWidth="1px" borderColor="#E5EAF2">
                            <Button size="xs" borderRadius="lg" bg={canvasViewport === 'desktop' ? '#155EEF' : 'transparent'} color={canvasViewport === 'desktop' ? 'white' : '#475467'} onClick={() => setCanvasViewport('desktop')}>
                                <HStack gap={1}><MonitorIcon size={13} /><Text>Desktop</Text></HStack>
                            </Button>
                            <Button size="xs" borderRadius="lg" bg={canvasViewport === 'tablet' ? '#155EEF' : 'transparent'} color={canvasViewport === 'tablet' ? 'white' : '#475467'} onClick={() => setCanvasViewport('tablet')}>
                                <HStack gap={1}><TabletIcon size={13} /><Text>Tablet</Text></HStack>
                            </Button>
                            <Button size="xs" borderRadius="lg" bg={canvasViewport === 'mobile' ? '#155EEF' : 'transparent'} color={canvasViewport === 'mobile' ? 'white' : '#475467'} onClick={() => setCanvasViewport('mobile')}>
                                <HStack gap={1}><SmartphoneIcon size={13} /><Text>Mobile</Text></HStack>
                            </Button>
                        </HStack>

                        <HStack gap={1.5}>
                            <Button size="xs" variant="outline" borderRadius="lg" bg={snapGrid ? '#EFF6FF' : 'white'} color={snapGrid ? '#155EEF' : '#475467'} onClick={() => { setShowGrid(!showGrid); setSnapGrid(!snapGrid); }}>
                                {snapGrid ? 'Snap Grid: ON' : 'Grid: OFF'}
                            </Button>
                            <Button size="xs" variant="outline" borderRadius="lg" disabled={historyPast.length === 0} onClick={handleUndo} title="Undo">
                                <UndoIcon size={13} />
                            </Button>
                            <Button size="xs" variant="outline" borderRadius="lg" disabled={historyFuture.length === 0} onClick={handleRedo} title="Redo">
                                <RedoIcon size={13} />
                            </Button>
                        </HStack>
                    </Flex>

                    {/* Design Surface */}
                    <Flex
                        bg="#F1F5F9"
                        borderRadius="xl"
                        p={5}
                        minH="380px"
                        align="center"
                        justify="center"
                        overflow="auto"
                        position="relative"
                        style={showGrid ? { backgroundImage: 'radial-gradient(#CBD5E1 1px, transparent 1px)', backgroundSize: '16px 16px' } : {}}
                    >
                        <Box
                            ref={canvasRef}
                            w={`${canvasDims.w}px`}
                            minW={`${canvasDims.w}px`}
                            h={`${canvasDims.h}px`}
                            borderRadius={`${design.border_radius ?? 16}px`}
                            background={canvasBgStyle}
                            position="relative"
                            overflow="hidden"
                            boxShadow="0 16px 38px rgba(15, 23, 42, 0.22)"
                            onDragOver={(e) => { e.preventDefault(); }}
                            onDrop={handleCanvasDrop}
                            onClick={() => setSelectedId(null)}
                        >
                            {elements.map((el) => {
                                const isMobile = canvasViewport === 'mobile';
                                if (isMobile && el.mobileHidden) return null;

                                const x = isMobile ? (el.mobileX ?? Math.min(el.x ?? 20, 20)) : (el.x ?? 20);
                                const y = isMobile ? (el.mobileY ?? el.y ?? 20) : (el.y ?? 20);
                                const w = isMobile ? (el.mobileWidth ?? Math.min(el.width ?? 220, 300)) : (el.width ?? 220);
                                const h = el.height ?? 38;
                                const isSel = el.id === selectedId;

                                return (
                                    <Box
                                        key={el.id}
                                        position="absolute"
                                        left={`${x}px`}
                                        top={`${y}px`}
                                        w={`${w}px`}
                                        h={`${h}px`}
                                        opacity={el.opacity ?? 1}
                                        transform={`rotate(${el.rotation || 0}deg)`}
                                        cursor={el.locked ? 'not-allowed' : 'move'}
                                        outline={isSel ? '2px solid #FACC15' : 'none'}
                                        outlineOffset="2px"
                                        userSelect="none"
                                        onPointerDown={(e) => handlePointerDownElement(e, el, 'move')}
                                        onClick={(e) => e.stopPropagation()}
                                    >
                                        {renderElementInner(el, isMobile)}

                                        {isSel && !el.locked && (
                                            <Box
                                                position="absolute"
                                                right="-5px"
                                                bottom="-5px"
                                                w="10px"
                                                h="10px"
                                                bg="#FACC15"
                                                border="2px solid #0F172A"
                                                borderRadius="sm"
                                                cursor="nwse-resize"
                                                onPointerDown={(e) => handlePointerDownElement(e, el, 'resize')}
                                            />
                                        )}
                                    </Box>
                                );
                            })}
                        </Box>
                    </Flex>

                    {/* Quick Selected Element Bar */}
                    <Flex mt={3} px={2} justify="space-between" align="center" flexWrap="wrap" gap={2}>
                        <Text fontSize="xs" color="#667085">
                            {canvasViewport === 'mobile'
                                ? 'Editing independent Mobile positions & visibility (Desktop layout untouched).'
                                : 'Drag elements from the left panel onto the canvas or drop local image files directly.'}
                        </Text>
                        {selectedEl && (
                            <HStack gap={1.5}>
                                <Button size="xs" variant="outline" borderRadius="lg" onClick={() => duplicateElement(selectedEl.id)} title="Duplicate">
                                    <CopyIcon size={12} />
                                </Button>
                                <Button size="xs" variant="outline" borderRadius="lg" onClick={() => updateSelectedElement({ locked: !selectedEl.locked })} title={selectedEl.locked ? 'Unlock' : 'Lock'}>
                                    {selectedEl.locked ? <LockIcon size={12} /> : <UnlockIcon size={12} />}
                                </Button>
                                <Button size="xs" bg="#FEF3F2" color="#D92D20" borderRadius="lg" onClick={() => deleteElement(selectedEl.id)} title="Delete">
                                    <TrashIcon size={12} />
                                </Button>
                            </HStack>
                        )}
                    </Flex>
                </Box>

                {/* RIGHT PANEL: PROPERTIES & LIVE CONTEXTUAL HOMEPAGE PREVIEW */}
                <VStack align="stretch" gap={4}>
                    {/* Inspector Card */}
                    <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={4} boxShadow="0 2px 10px rgba(15,23,42,0.03)">
                        <SimpleGrid columns={2} bg="#F8FAFC" p={1} borderRadius="xl" mb={3.5} gap={1}>
                            <Button size="xs" h="30px" borderRadius="lg" bg={rightTab === 'properties' ? '#155EEF' : 'transparent'} color={rightTab === 'properties' ? 'white' : '#475467'} fontWeight="700" onClick={() => setRightTab('properties')}>
                                Properties
                            </Button>
                            <Button size="xs" h="30px" borderRadius="lg" bg={rightTab === 'canvas' ? '#155EEF' : 'transparent'} color={rightTab === 'canvas' ? 'white' : '#475467'} fontWeight="700" onClick={() => setRightTab('canvas')}>
                                Slot & Style
                            </Button>
                        </SimpleGrid>

                        {rightTab === 'properties' && selectedEl ? (
                            <VStack align="stretch" gap={2.5} maxH="340px" overflowY="auto" pr={0.5}>
                                <Text fontSize="xs" fontWeight="800" color="#101828" textTransform="capitalize">
                                    {selectedEl.type.replace(/_/g, ' ')} Settings
                                </Text>

                                {['heading', 'subheading', 'paragraph', 'description', 'button', 'cta', 'coupon', 'discount_badge', 'promo_label', 'icon', 'price', 'rich_text'].includes(selectedEl.type) && (
                                    <Box>
                                        <Text fontSize="11px" fontWeight="700" color="#475467" mb={1}>Text / Content</Text>
                                        <Input size="xs" borderRadius="lg" value={selectedEl.content || ''} onChange={(e) => updateSelectedElement({ content: e.target.value })} />
                                    </Box>
                                )}

                                {(selectedEl.type === 'button' || selectedEl.type === 'cta') && (
                                    <Box>
                                        <Text fontSize="11px" fontWeight="700" color="#475467" mb={1}>Destination Link URL</Text>
                                        <Input size="xs" borderRadius="lg" value={selectedEl.link || ''} onChange={(e) => updateSelectedElement({ link: e.target.value })} placeholder="https://migratepay.com/deals" />
                                    </Box>
                                )}

                                {selectedEl.type === 'countdown' && (
                                    <Box>
                                        <Text fontSize="11px" fontWeight="700" color="#475467" mb={1}>Countdown End Time</Text>
                                        <MigratePayDatePicker
                                            size="xs"
                                            borderRadius="lg"
                                            enableTime
                                            align="right"
                                            placeholder="Pick countdown end"
                                            value={selectedEl.targetDate || ''}
                                            onChange={(val) => updateSelectedElement({ targetDate: val })}
                                        />
                                    </Box>
                                )}

                                {selectedEl.type === 'image' && (
                                    <>
                                        <HStack gap={1.5}>
                                            <Button size="xs" flex="1" bg="#EFF6FF" color="#155EEF" borderRadius="lg" onClick={() => openMediaVault('element')}>Media Vault</Button>
                                            <Button size="xs" flex="1" variant="outline" borderRadius="lg" onClick={() => { setMediaTarget('element'); fileInputRef.current?.click(); }}>Upload Image</Button>
                                        </HStack>
                                        <Box>
                                            <Text fontSize="11px" fontWeight="700" color="#475467" mb={1}>Alt Text</Text>
                                            <Input size="xs" borderRadius="lg" value={selectedEl.alt || ''} onChange={(e) => updateSelectedElement({ alt: e.target.value })} />
                                        </Box>
                                        <Box>
                                            <Text fontSize="11px" fontWeight="700" color="#475467" mb={1}>Crop Fit</Text>
                                            <select value={selectedEl.objectFit || 'contain'} onChange={(e) => updateSelectedElement({ objectFit: e.target.value })} style={{ width: '100%', height: '28px', borderRadius: '8px', border: '1px solid #D0D5DD', fontSize: '12px', padding: '0 6px' }}>
                                                <option value="contain">Contain (Full Artwork)</option>
                                                <option value="cover">Cover (Crop to Fill)</option>
                                            </select>
                                        </Box>
                                    </>
                                )}

                                <SimpleGrid columns={2} gap={2}>
                                    <Box>
                                        <Text fontSize="10px" fontWeight="700" color="#667085">X / Width</Text>
                                        <HStack gap={1} mt={0.5}>
                                            <Input size="xs" type="number" value={canvasViewport === 'mobile' ? (selectedEl.mobileX ?? selectedEl.x ?? 0) : (selectedEl.x ?? 0)} onChange={(e) => updateSelectedElement(canvasViewport === 'mobile' ? { mobileX: Number(e.target.value) } : { x: Number(e.target.value) })} />
                                            <Input size="xs" type="number" value={canvasViewport === 'mobile' ? (selectedEl.mobileWidth ?? selectedEl.width ?? 160) : (selectedEl.width ?? 160)} onChange={(e) => updateSelectedElement(canvasViewport === 'mobile' ? { mobileWidth: Number(e.target.value) } : { width: Number(e.target.value) })} />
                                        </HStack>
                                    </Box>
                                    <Box>
                                        <Text fontSize="10px" fontWeight="700" color="#667085">Y / Height</Text>
                                        <HStack gap={1} mt={0.5}>
                                            <Input size="xs" type="number" value={canvasViewport === 'mobile' ? (selectedEl.mobileY ?? selectedEl.y ?? 0) : (selectedEl.y ?? 0)} onChange={(e) => updateSelectedElement(canvasViewport === 'mobile' ? { mobileY: Number(e.target.value) } : { y: Number(e.target.value) })} />
                                            <Input size="xs" type="number" value={selectedEl.height ?? 36} onChange={(e) => updateSelectedElement({ height: Number(e.target.value) })} />
                                        </HStack>
                                    </Box>
                                </SimpleGrid>

                                <SimpleGrid columns={3} gap={2}>
                                    <Box>
                                        <Text fontSize="10px" fontWeight="700" color="#667085">Font Size</Text>
                                        <Input size="xs" type="number" value={canvasViewport === 'mobile' ? (selectedEl.mobileFontSize ?? selectedEl.fontSize ?? 14) : (selectedEl.fontSize ?? 14)} onChange={(e) => updateSelectedElement(canvasViewport === 'mobile' ? { mobileFontSize: Number(e.target.value) } : { fontSize: Number(e.target.value) })} />
                                    </Box>
                                    <Box>
                                        <Text fontSize="10px" fontWeight="700" color="#667085">Rotate °</Text>
                                        <Input size="xs" type="number" value={selectedEl.rotation ?? 0} onChange={(e) => updateSelectedElement({ rotation: Number(e.target.value) })} />
                                    </Box>
                                    <Box>
                                        <Text fontSize="10px" fontWeight="700" color="#667085">Opacity</Text>
                                        <Input size="xs" type="number" step="0.1" min="0.1" max="1" value={selectedEl.opacity ?? 1} onChange={(e) => updateSelectedElement({ opacity: Number(e.target.value) })} />
                                    </Box>
                                </SimpleGrid>

                                <Flex justify="space-between" align="center" pt={1}>
                                    <HStack gap={2}>
                                        <Text fontSize="11px" fontWeight="700" color="#475467">Color:</Text>
                                        <input
                                            type="color"
                                            value={selectedEl.bgColor || selectedEl.color || '#FACC15'}
                                            onChange={(e) => updateSelectedElement((selectedEl.type === 'button' || selectedEl.type === 'cta' || selectedEl.type === 'promo_label' || selectedEl.type === 'discount_badge') ? { bgColor: e.target.value } : { color: e.target.value })}
                                        />
                                    </HStack>
                                    <HStack gap={1.5}>
                                        <input id="hide-mob" type="checkbox" checked={Boolean(selectedEl.mobileHidden)} onChange={(e) => updateSelectedElement({ mobileHidden: e.target.checked })} />
                                        <label htmlFor="hide-mob" style={{ fontSize: '11px', fontWeight: 700, color: '#475467' }}>Hide on Mobile</label>
                                    </HStack>
                                </Flex>
                            </VStack>
                        ) : (
                            <VStack align="stretch" gap={2.5} maxH="340px" overflowY="auto" pr={0.5}>
                                <Box>
                                    <Text fontSize="11px" fontWeight="700" color="#475467" mb={1}>Homepage Placement Slot</Text>
                                    <select value={placement} onChange={(e) => setPlacement(e.target.value)} style={{ width: '100%', height: '32px', borderRadius: '10px', border: '1px solid #D0D5DD', fontSize: '12px', fontWeight: 700, padding: '0 8px' }}>
                                        <option value="above_header">Above Main Header (Top Strip)</option>
                                        <option value="below_header">Below Header / Hero Top</option>
                                        <option value="between_sections">Between Homepage Sections</option>
                                        <option value="promo_section">Promotional Area (Pre-CTA)</option>
                                        <option value="above_footer">Above Footer</option>
                                    </select>
                                </Box>

                                <SimpleGrid columns={2} gap={2}>
                                    <Box>
                                        <Text fontSize="11px" fontWeight="700" color="#475467" mb={1}>Campaign Type</Text>
                                        <select value={campaignType} onChange={(e) => setCampaignType(e.target.value)} style={{ width: '100%', height: '30px', borderRadius: '8px', border: '1px solid #D0D5DD', fontSize: '12px', padding: '0 6px' }}>
                                            <option value="coupon">Coupon Offer</option>
                                            <option value="promotional">Promotional</option>
                                            <option value="seasonal">Seasonal Sale</option>
                                            <option value="announcement">Announcement</option>
                                        </select>
                                    </Box>
                                    <Box>
                                        <Text fontSize="11px" fontWeight="700" color="#475467" mb={1}>Priority (1 = Highest)</Text>
                                        <Input size="xs" type="number" min={1} max={999} value={priority} onChange={(e) => setPriority(e.target.value)} />
                                    </Box>
                                </SimpleGrid>

                                <Box>
                                    <Text fontSize="11px" fontWeight="700" color="#475467" mb={1}>Background Gradient Presets</Text>
                                    <HStack gap={1.5}>
                                        {BACKGROUND_GRADIENTS.map((g) => (
                                            <Box
                                                key={g.label}
                                                w="24px"
                                                h="24px"
                                                borderRadius="full"
                                                background={g.value}
                                                border={design.bg_gradient === g.value ? '2px solid #155EEF' : '1px solid #CBD5E1'}
                                                cursor="pointer"
                                                title={g.label}
                                                onClick={() => setDesign((d) => ({ ...d, bg_gradient: g.value, bg_image: '' }))}
                                            />
                                        ))}
                                        <Button size="xs" variant="outline" borderRadius="lg" onClick={() => openMediaVault('background')}>BG Image</Button>
                                    </HStack>
                                </Box>

                                <SimpleGrid columns={2} gap={2}>
                                    <Box>
                                        <Text fontSize="10px" fontWeight="700" color="#667085" mb={1}>Start Date (Schedule)</Text>
                                        <MigratePayDatePicker
                                            size="xs"
                                            borderRadius="lg"
                                            enableTime
                                            align="right"
                                            placeholder="Start date & time"
                                            value={startDate}
                                            onChange={(val) => {
                                                setStartDate(val);
                                                if (val) setStatus('scheduled');
                                            }}
                                        />
                                    </Box>
                                    <Box>
                                        <Text fontSize="10px" fontWeight="700" color="#667085" mb={1}>End Date</Text>
                                        <MigratePayDatePicker
                                            size="xs"
                                            borderRadius="lg"
                                            enableTime
                                            align="right"
                                            placeholder="End date & time"
                                            minDate={startDate ? startDate.slice(0, 10) : ''}
                                            value={endDate}
                                            onChange={(val) => setEndDate(val)}
                                        />
                                    </Box>
                                </SimpleGrid>

                                <HStack justify="space-between" fontSize="11px">
                                    <HStack gap={1.5}>
                                        <input id="vis-desk" type="checkbox" checked={targeting.desktop_visible ?? true} onChange={(e) => setTargeting((t) => ({ ...t, desktop_visible: e.target.checked }))} />
                                        <label htmlFor="vis-desk">Desktop Visible</label>
                                    </HStack>
                                    <HStack gap={1.5}>
                                        <input id="vis-mob" type="checkbox" checked={targeting.mobile_visible ?? true} onChange={(e) => setTargeting((t) => ({ ...t, mobile_visible: e.target.checked }))} />
                                        <label htmlFor="vis-mob">Mobile Visible</label>
                                    </HStack>
                                </HStack>
                            </VStack>
                        )}
                    </Box>

                    {/* LIVE HOMEPAGE CONTEXT PREVIEW */}
                    <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={3.5} boxShadow="0 2px 10px rgba(15,23,42,0.03)">
                        <Flex justify="space-between" align="center" mb={2.5}>
                            <HStack gap={1.5}>
                                <Box w="8px" h="8px" borderRadius="full" bg="#12B76A" />
                                <Text fontSize="xs" fontWeight="800" color="#101828">Live Preview</Text>
                            </HStack>
                            <HStack gap={1}>
                                <Button size="2xs" borderRadius="md" bg={previewViewport === 'desktop' ? '#EFF6FF' : 'transparent'} color={previewViewport === 'desktop' ? '#155EEF' : '#667085'} onClick={() => setPreviewViewport('desktop')}>
                                    <MonitorIcon size={12} />
                                </Button>
                                <Button size="2xs" borderRadius="md" bg={previewViewport === 'mobile' ? '#EFF6FF' : 'transparent'} color={previewViewport === 'mobile' ? '#155EEF' : '#667085'} onClick={() => setPreviewViewport('mobile')}>
                                    <SmartphoneIcon size={12} />
                                </Button>
                            </HStack>
                        </Flex>

                        {/* Realistic MigratePay Homepage Context Shell */}
                        <Box bg="#0A1128" borderRadius="xl" overflow="hidden" borderWidth="1px" borderColor="#CBD5E1" mx="auto" maxW={previewViewport === 'mobile' ? '260px' : '100%'}>
                            {placement === 'above_header' && (
                                <Box background={canvasBgStyle} p={2} color="white">
                                    <Text fontSize="10px" fontWeight="900" truncate>{elements.find((e) => e.type === 'heading')?.content || name}</Text>
                                    <Text fontSize="9px" opacity={0.9} truncate>{elements.find((e) => e.type === 'coupon' || e.type === 'paragraph')?.content || 'Promotional Offer'}</Text>
                                </Box>
                            )}

                            <Flex px={3} py={2} bg="#FFFFFF" align="center" justify="space-between" borderBottomWidth="1px" borderColor="#E5EAF2">
                                <Text fontSize="11px" fontWeight="900" color="#155EEF">MigratePay</Text>
                                <Badge bg="#155EEF" color="white" fontSize="9px" borderRadius="full" px={2}>Login</Badge>
                            </Flex>

                            {placement === 'below_header' && (
                                <Box m={2} p={2.5} borderRadius="lg" background={canvasBgStyle} color="white">
                                    <Text fontSize="10px" fontWeight="900">{elements.find((e) => e.type === 'heading')?.content || name}</Text>
                                </Box>
                            )}

                            <Box p={3} color="white" bg="linear-gradient(135deg, #0F172A 0%, #1E293B 100%)">
                                <Text fontSize="12px" fontWeight="900">Welcome to MigratePay</Text>
                                <Text fontSize="10px" color="whiteAlpha.800" mt={0.5}>Your trusted escrow payment partner.</Text>
                                <Badge mt={2} bg="#155EEF" color="white" borderRadius="md" px={2.5} py={1} fontSize="9px">Get Started →</Badge>
                            </Box>

                            {['between_sections', 'promo_section', 'above_footer'].includes(placement) && (
                                <Box m={2} p={2.5} borderRadius="lg" background={canvasBgStyle} color="white">
                                    <Text fontSize="10px" fontWeight="900">{elements.find((e) => e.type === 'heading')?.content || name}</Text>
                                    <Text fontSize="9px" opacity={0.9}>Slot: {placement.replace(/_/g, ' ')}</Text>
                                </Box>
                            )}

                            <Box px={3} py={1.5} bg="#0F172A" borderTopWidth="1px" borderColor="whiteAlpha.100">
                                <Text fontSize="9px" color="whiteAlpha.600" textAlign="center">
                                    Slot active on {placement.replace(/_/g, ' ')}
                                </Text>
                            </Box>
                        </Box>
                    </Box>
                </VStack>
            </Grid>

            {/* Media Vault Picker Modal */}
            {mediaModalOpen && (
                <Portal>
                    <Flex position="fixed" inset={0} zIndex={1650} bg="rgba(15,23,42,0.65)" align="center" justify="center" p={4} onClick={() => setMediaModalOpen(false)}>
                        <Box bg="white" borderRadius="2xl" maxW="640px" w="full" p={5} onClick={(e) => e.stopPropagation()}>
                            <Flex justify="space-between" align="center" mb={4}>
                                <Text fontSize="md" fontWeight="800" color="#101828">Select Asset from Media Vault</Text>
                                <HStack gap={2}>
                                    <Button size="xs" bg="#155EEF" color="white" borderRadius="lg" onClick={() => fileInputRef.current?.click()}>
                                        <HStack gap={1}><PlusIcon size={12} /><Text>Upload New</Text></HStack>
                                    </Button>
                                    <Button size="xs" variant="ghost" onClick={() => setMediaModalOpen(false)}><CloseIcon size={16} /></Button>
                                </HStack>
                            </Flex>
                            {mediaLoading ? (
                                <Flex py={10} justify="center"><Spinner color="#155EEF" /></Flex>
                            ) : mediaItems.length === 0 ? (
                                <Box py={10} textAlign="center" bg="#F8FAFC" borderRadius="xl">
                                    <Text fontSize="xs" color="#667085">No images in Media Vault yet. Click "Upload New" to add one.</Text>
                                </Box>
                            ) : (
                                <SimpleGrid columns={4} gap={3} maxH="340px" overflowY="auto">
                                    {mediaItems.map((m) => (
                                        <Box
                                            key={m.id}
                                            borderRadius="xl"
                                            overflow="hidden"
                                            borderWidth="1px"
                                            borderColor="#E5EAF2"
                                            cursor="pointer"
                                            _hover={{ borderColor: '#155EEF', transform: 'scale(1.02)' }}
                                            onClick={() => handleSelectMediaAsset(m)}
                                        >
                                            <img src={m.url} alt={m.alt_text || m.display_name} style={{ width: '100%', height: '84px', objectFit: 'cover' }} />
                                            <Text fontSize="10px" fontWeight="600" p={1.5} truncate>{m.display_name || 'Asset'}</Text>
                                        </Box>
                                    ))}
                                </SimpleGrid>
                            )}
                        </Box>
                    </Flex>
                </Portal>
            )}

            {/* Full Interactive Preview Modal */}
            {previewModalOpen && (
                <Portal>
                    <Flex position="fixed" inset={0} zIndex={1650} bg="rgba(15,23,42,0.72)" align="center" justify="center" p={4} onClick={() => setPreviewModalOpen(false)}>
                        <Box bg="white" borderRadius="2xl" maxW="760px" w="full" overflow="hidden" onClick={(e) => e.stopPropagation()}>
                            <Flex px={5} py={3.5} justify="space-between" align="center" borderBottomWidth="1px" borderColor="#E5EAF2">
                                <Text fontSize="sm" fontWeight="800" color="#101828">Responsive Homepage Banner Preview</Text>
                                <Button size="xs" variant="ghost" onClick={() => setPreviewModalOpen(false)}><CloseIcon size={16} /></Button>
                            </Flex>
                            <Box p={6} bg="#F8FAFC">
                                <Box borderRadius={`${design.border_radius ?? 16}px`} background={canvasBgStyle} p={6} color="white">
                                    <VStack align="flex-start" gap={2}>
                                        {elements.filter((e) => e.type !== 'image' && e.type !== 'shape').map((el) => (
                                            <Box key={el.id}>{renderElementInner(el)}</Box>
                                        ))}
                                    </VStack>
                                </Box>
                            </Box>
                        </Box>
                    </Flex>
                </Portal>
            )}
        </Box>
    );
};

export default BannerEditorPage;
