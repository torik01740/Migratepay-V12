import React, { useState, useEffect, useMemo } from 'react';
import {
    Box,
    Flex,
    VStack,
    HStack,
    Heading,
    Text,
    Button,
    Badge,
    Grid,
    Input,
    Textarea,
} from '@chakra-ui/react';
import { userProfileApi } from '../../../../services/dashboardApi';
import { toaster } from '../../../../components/feedback/toaster';
import { ConfirmationDialog } from '../../../../components/common/ConfirmationDialog';
import { MigratePayDatePicker } from '../../../../components/common/MigratePayCalendar';
import { getTodayString } from '../../../../utils/calendarDate';
import {
    PlusIcon,
    TrashIcon,
    EditPencilIcon,
    CheckIcon,
    GraduationCapIcon,
    AwardIcon,
    GlobeIcon,
} from './profileHelpers';

const TABS = [
    { id: 'personal', label: 'Personal Information' },
    { id: 'contact', label: 'Contact Information' },
    { id: 'education', label: 'Education' },
    { id: 'skills', label: 'Skills' },
    { id: 'certifications', label: 'Certifications' },
    { id: 'professional', label: 'Professional Info' },
];

function buildInitialForm(user) {
    return {
        name: user?.name || '',
        display_name: user?.display_name || '',
        username: user?.username || '',
        date_of_birth: user?.date_of_birth ? String(user.date_of_birth).slice(0, 10) : '',
        gender: user?.gender || '',
        id_type: user?.id_type === 'Birth Certificate' ? 'Birth Certificate' : 'National ID',
        nid_number: user?.nid_number || '',
        country: user?.country || '',
        city: user?.city || '',
        division: user?.division || '',
        district: user?.district || '',
        location: user?.location || '',
        address: user?.address || '',
        phone: user?.phone || '',
        show_email_publicly: Boolean(user?.show_email_publicly),
        show_online_status: user?.show_online_status !== undefined ? Boolean(user.show_online_status) : true,
        headline: user?.headline || '',
        bio: user?.bio || '',
        skills: Array.isArray(user?.skills) ? user.skills : [],
        languages: Array.isArray(user?.languages) ? user.languages : [],
        education: Array.isArray(user?.education) ? user.education : [],
        certifications: Array.isArray(user?.certifications) ? user.certifications : [],
        professional_links: Array.isArray(user?.professional_links) ? user.professional_links : [],
    };
}

export const EditProfileView = ({
    user,
    initialTab = 'personal',
    onRefresh,
    onBackToOverview,
    onNavigate,
}) => {
    const [activeTab, setActiveTab] = useState(TABS.some((t) => t.id === initialTab) ? initialTab : 'personal');
    const [form, setForm] = useState(() => buildInitialForm(user));
    const [savedSnapshot, setSavedSnapshot] = useState(() => JSON.stringify(buildInitialForm(user)));
    const [saving, setSaving] = useState(false);
    const [leaveDialog, setLeaveDialog] = useState(null);

    // Sync initial form only if user changes and form wasn't modified yet
    useEffect(() => {
        if (user) {
            const next = buildInitialForm(user);
            const nextStr = JSON.stringify(next);
            if (JSON.stringify(form) === savedSnapshot) {
                setForm(next);
                setSavedSnapshot(nextStr);
            }
        }
    }, [user]);

    useEffect(() => {
        if (TABS.some((t) => t.id === initialTab)) {
            setActiveTab(initialTab);
        }
    }, [initialTab]);

    const isDirty = useMemo(() => JSON.stringify(form) !== savedSnapshot, [form, savedSnapshot]);

    useEffect(() => {
        const handleBeforeUnload = (e) => {
            if (isDirty) {
                e.preventDefault();
                e.returnValue = '';
            }
        };
        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, [isDirty]);

    // Sub-editors local state
    const [newSkill, setNewSkill] = useState('');
    const [langInput, setLangInput] = useState({ name: '', proficiency: 'Fluent' });
    const [linkInput, setLinkInput] = useState({ platform: 'LinkedIn', url: '' });

    const [eduEditingIndex, setEduEditingIndex] = useState(null);
    const [eduDraft, setEduDraft] = useState({
        institution: '',
        degree: '',
        field_of_study: '',
        start_year: '',
        end_year: '',
        description: '',
    });

    const [certEditingIndex, setCertEditingIndex] = useState(null);
    const [certDraft, setCertDraft] = useState({
        title: '',
        issuer: '',
        issue_year: '',
        credential_id: '',
        credential_url: '',
    });

    const handleAttemptLeave = (targetAction) => {
        if (isDirty) {
            setLeaveDialog(() => targetAction);
        } else {
            targetAction();
        }
    };

    const handleSaveAll = async () => {
        if (!form.name.trim()) {
            toaster.create({ title: 'Validation Error', description: 'Full Legal Name is required.', type: 'error' });
            setActiveTab('personal');
            return;
        }
        if (form.username && !/^[a-zA-Z0-9._-]+$/.test(form.username.replace(/^@/, '').trim())) {
            toaster.create({
                title: 'Invalid Username',
                description: 'Username can only contain letters, numbers, dots, underscores, and hyphens.',
                type: 'error',
            });
            setActiveTab('personal');
            return;
        }

        setSaving(true);
        try {
            const payload = {
                ...form,
                username: form.username ? form.username.replace(/^@/, '').trim().toLowerCase() : null,
            };
            const res = await userProfileApi.updateProfile(payload);
            if (res.success) {
                const updated = buildInitialForm(res.user);
                setForm(updated);
                setSavedSnapshot(JSON.stringify(updated));
                toaster.create({
                    title: 'Profile Changes Saved',
                    description: 'All profile sections have been updated successfully.',
                    type: 'success',
                });
                if (onRefresh) await onRefresh();
            }
        } catch (err) {
            toaster.create({
                title: 'Save Failed',
                description: err?.message || 'Unable to save profile changes. Please verify your fields.',
                type: 'error',
            });
        } finally {
            setSaving(false);
        }
    };

    // Skills handlers
    const addSkill = () => {
        const clean = newSkill.trim();
        if (!clean) return;
        const exists = form.skills.some((s) => s.toLowerCase() === clean.toLowerCase());
        if (exists) {
            toaster.create({ title: 'Duplicate Skill', description: `"${clean}" is already in your skills list.`, type: 'warning' });
            return;
        }
        setForm({ ...form, skills: [...form.skills, clean] });
        setNewSkill('');
    };

    const removeSkill = (skillToRemove) => {
        setForm({ ...form, skills: form.skills.filter((s) => s !== skillToRemove) });
    };

    // Education handlers
    const saveEducationDraft = () => {
        if (!eduDraft.institution.trim() || !eduDraft.degree.trim()) {
            toaster.create({ title: 'Missing Fields', description: 'Please enter both Institution and Degree.', type: 'warning' });
            return;
        }
        const record = {
            ...eduDraft,
            id: eduDraft.id || `edu-${Date.now()}`,
            institution: eduDraft.institution.trim(),
            degree: eduDraft.degree.trim(),
            field_of_study: eduDraft.field_of_study.trim(),
        };
        const updated = [...form.education];
        if (eduEditingIndex !== null) {
            updated[eduEditingIndex] = record;
        } else {
            updated.push(record);
        }
        setForm({ ...form, education: updated });
        setEduEditingIndex(null);
        setEduDraft({ institution: '', degree: '', field_of_study: '', start_year: '', end_year: '', description: '' });
    };

    // Certification handlers
    const saveCertificationDraft = () => {
        if (!certDraft.title.trim() || !certDraft.issuer.trim()) {
            toaster.create({ title: 'Missing Fields', description: 'Please enter both Certification Title and Issuer.', type: 'warning' });
            return;
        }
        const record = {
            ...certDraft,
            id: certDraft.id || `cert-${Date.now()}`,
            title: certDraft.title.trim(),
            issuer: certDraft.issuer.trim(),
        };
        const updated = [...form.certifications];
        if (certEditingIndex !== null) {
            updated[certEditingIndex] = record;
        } else {
            updated.push(record);
        }
        setForm({ ...form, certifications: updated });
        setCertEditingIndex(null);
        setCertDraft({ title: '', issuer: '', issue_year: '', credential_id: '', credential_url: '' });
    };

    // Languages handlers
    const addLanguage = () => {
        const clean = langInput.name.trim();
        if (!clean) return;
        const exists = form.languages.some((l) => (l.name || l).toLowerCase() === clean.toLowerCase());
        if (exists) {
            toaster.create({ title: 'Duplicate Language', description: `"${clean}" is already listed.`, type: 'warning' });
            return;
        }
        setForm({ ...form, languages: [...form.languages, { name: clean, proficiency: langInput.proficiency }] });
        setLangInput({ name: '', proficiency: 'Fluent' });
    };

    // Professional Links handlers
    const addLink = () => {
        const rawUrl = linkInput.url.trim();
        if (!rawUrl) return;
        const normalizedUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
        const exists = form.professional_links.some((l) => l.url.toLowerCase() === normalizedUrl.toLowerCase());
        if (exists) {
            toaster.create({ title: 'Duplicate Link', description: 'This URL is already listed.', type: 'warning' });
            return;
        }
        setForm({
            ...form,
            professional_links: [
                ...form.professional_links,
                { id: `link-${Date.now()}`, platform: linkInput.platform, url: normalizedUrl },
            ],
        });
        setLinkInput({ ...linkInput, url: '' });
    };

    return (
        <VStack align="stretch" gap={6}>
            {/* Header + Sticky Save Bar */}
            <Flex
                justify="space-between"
                align={{ base: 'flex-start', md: 'center' }}
                direction={{ base: 'column', md: 'row' }}
                gap={3}
                bg="white"
                p={5}
                borderRadius="2xl"
                borderWidth="1px"
                borderColor="gray.200"
                boxShadow="0 4px 16px rgba(10, 17, 40, 0.04)"
            >
                <Box>
                    <HStack gap={2.5} flexWrap="wrap">
                        <Heading fontSize={{ base: 'xl', md: '2xl' }} fontWeight="800" color="#0A1128">
                            Edit Profile
                        </Heading>
                        {isDirty && (
                            <Badge bg="#FEF3C7" color="#B45309" borderRadius="full" px={2.5} py={0.5} fontSize="2xs" fontWeight="800">
                                Unsaved Changes
                            </Badge>
                        )}
                    </HStack>
                    <Text fontSize="xs" color="gray.500" mt={0.5}>
                        Switch smoothly across all 6 tabs before clicking Save Changes — edits remain intact until saved.
                    </Text>
                </Box>

                <HStack gap={2.5} flexWrap="wrap">
                    <Button
                        size="sm"
                        variant="outline"
                        borderRadius="xl"
                        onClick={() => handleAttemptLeave(onBackToOverview)}
                    >
                        Back to Overview
                    </Button>
                    <Button
                        size="sm"
                        bg="#1769FF"
                        color="white"
                        _hover={{ bg: '#0E56D8' }}
                        borderRadius="xl"
                        px={5}
                        fontWeight="700"
                        loading={saving}
                        onClick={handleSaveAll}
                    >
                        <CheckIcon size={15} color="white" />
                        <Text as="span" ml={1.5}>Save Changes</Text>
                    </Button>
                </HStack>
            </Flex>

            {/* 6-Tab Navigation Strip */}
            <Box overflowX="auto" pb={1}>
                <HStack gap={2} minW="max-content" bg="#F1F5F9" p={1.5} borderRadius="2xl" borderWidth="1px" borderColor="gray.200">
                    {TABS.map((tab, idx) => {
                        const active = activeTab === tab.id;
                        return (
                            <Button
                                key={tab.id}
                                size="xs"
                                borderRadius="xl"
                                px={4}
                                py={2}
                                bg={active ? '#0A1128' : 'transparent'}
                                color={active ? 'white' : 'gray.700'}
                                fontWeight={active ? '700' : '600'}
                                _hover={{ bg: active ? '#0A1128' : 'white' }}
                                onClick={() => setActiveTab(tab.id)}
                            >
                                {idx + 1}. {tab.label}
                            </Button>
                        );
                    })}
                </HStack>
            </Box>

            {/* Tab Content Container */}
            <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="gray.200" p={{ base: 5, md: 7 }} boxShadow="0 4px 16px rgba(10, 17, 40, 0.04)">
                {activeTab === 'personal' && (
                    <VStack align="stretch" gap={5}>
                        <Box>
                            <Heading fontSize="md" fontWeight="800" color="#0A1128">Personal & Identity Information</Heading>
                            <Text fontSize="xs" color="gray.500">Legal identity fields are used for verification and never displayed on your Public Profile.</Text>
                        </Box>

                        <Grid templateColumns={{ base: '1fr', md: '1fr 1fr' }} gap={4}>
                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>Full Legal Name *</Text>
                                <Input
                                    size="sm"
                                    borderRadius="xl"
                                    value={form.name}
                                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                                    placeholder="e.g. Pulok Halder"
                                />
                            </Box>
                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>Display Name</Text>
                                <Input
                                    size="sm"
                                    borderRadius="xl"
                                    value={form.display_name}
                                    onChange={(e) => setForm({ ...form, display_name: e.target.value })}
                                    placeholder="Shown on public profile (defaults to Full Name)"
                                />
                            </Box>
                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>Username</Text>
                                <Input
                                    size="sm"
                                    borderRadius="xl"
                                    value={form.username}
                                    onChange={(e) => setForm({ ...form, username: e.target.value.replace(/^@/, '') })}
                                    placeholder="username"
                                />
                            </Box>
                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>Date of Birth (Private)</Text>
                                <MigratePayDatePicker
                                    size="sm"
                                    borderRadius="xl"
                                    placeholder="Select date of birth"
                                    maxDate={getTodayString()}
                                    value={form.date_of_birth}
                                    onChange={(val) => setForm({ ...form, date_of_birth: val })}
                                />
                            </Box>
                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>Gender</Text>
                                <select
                                    value={form.gender}
                                    onChange={(e) => setForm({ ...form, gender: e.target.value })}
                                    style={{
                                        width: '100%',
                                        height: '36px',
                                        borderRadius: '12px',
                                        border: '1px solid #CBD5E1',
                                        padding: '0 10px',
                                        fontSize: '13px',
                                        background: 'white',
                                    }}
                                >
                                    <option value="">Select Gender</option>
                                    <option value="Male">Male</option>
                                    <option value="Female">Female</option>
                                    <option value="Other">Other</option>
                                    <option value="Prefer not to say">Prefer not to say</option>
                                </select>
                            </Box>
                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>Government ID Type</Text>
                                <select
                                    value={form.id_type}
                                    onChange={(e) => setForm({ ...form, id_type: e.target.value })}
                                    style={{
                                        width: '100%',
                                        height: '36px',
                                        borderRadius: '12px',
                                        border: '1px solid #CBD5E1',
                                        padding: '0 10px',
                                        fontSize: '13px',
                                        background: 'white',
                                    }}
                                >
                                    <option value="National ID">National ID (NID)</option>
                                    <option value="Birth Certificate">Birth Certificate</option>
                                </select>
                            </Box>
                            <Box gridColumn={{ base: 'auto', md: 'span 2' }}>
                                <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>Government ID / NID Number (Private)</Text>
                                <Input
                                    size="sm"
                                    borderRadius="xl"
                                    value={form.nid_number}
                                    onChange={(e) => setForm({ ...form, nid_number: e.target.value })}
                                    placeholder="Enter National ID or Birth Certificate number"
                                />
                            </Box>
                        </Grid>
                    </VStack>
                )}

                {activeTab === 'contact' && (
                    <VStack align="stretch" gap={5}>
                        <Box>
                            <Heading fontSize="md" fontWeight="800" color="#0A1128">Contact & Location Information</Heading>
                            <Text fontSize="xs" color="gray.500">City & Country appear on your Public Profile; full street address and contact details remain private unless opted in.</Text>
                        </Box>

                        <Grid templateColumns={{ base: '1fr', md: '1fr 1fr' }} gap={4}>
                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>Primary Account Email</Text>
                                <Flex gap={2} align="center">
                                    <Input size="sm" borderRadius="xl" value={user?.email || ''} readOnly bg="gray.50" />
                                    {onNavigate && (
                                        <Button
                                            size="xs"
                                            variant="outline"
                                            borderRadius="xl"
                                            flexShrink={0}
                                            onClick={() => handleAttemptLeave(() => onNavigate('Security'))}
                                        >
                                            Change in Security
                                        </Button>
                                    )}
                                </Flex>
                            </Box>
                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>Contact Phone Number</Text>
                                <Flex gap={2} align="center">
                                    <Input
                                        size="sm"
                                        borderRadius="xl"
                                        value={form.phone}
                                        onChange={(e) => setForm({ ...form, phone: e.target.value })}
                                        placeholder="+8801XXXXXXXXX"
                                    />
                                    {onNavigate && (
                                        <Button
                                            size="xs"
                                            variant="outline"
                                            borderRadius="xl"
                                            flexShrink={0}
                                            onClick={() => handleAttemptLeave(() => onNavigate('Security'))}
                                        >
                                            Verify Phone
                                        </Button>
                                    )}
                                </Flex>
                            </Box>

                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>Country</Text>
                                <Input
                                    size="sm"
                                    borderRadius="xl"
                                    value={form.country}
                                    onChange={(e) => setForm({ ...form, country: e.target.value })}
                                    placeholder="e.g. Bangladesh"
                                />
                            </Box>
                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>City</Text>
                                <Input
                                    size="sm"
                                    borderRadius="xl"
                                    value={form.city}
                                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                                    placeholder="e.g. Dhaka"
                                />
                            </Box>
                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>Division / State</Text>
                                <Input
                                    size="sm"
                                    borderRadius="xl"
                                    value={form.division}
                                    onChange={(e) => setForm({ ...form, division: e.target.value })}
                                    placeholder="e.g. Dhaka"
                                />
                            </Box>
                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>District</Text>
                                <Input
                                    size="sm"
                                    borderRadius="xl"
                                    value={form.district}
                                    onChange={(e) => setForm({ ...form, district: e.target.value })}
                                    placeholder="e.g. Dhaka"
                                />
                            </Box>
                            <Box gridColumn={{ base: 'auto', md: 'span 2' }}>
                                <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>Residential Street Address (Strictly Private)</Text>
                                <Textarea
                                    size="sm"
                                    borderRadius="xl"
                                    rows={2}
                                    value={form.address}
                                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                                    placeholder="House, Road, Postal Code"
                                />
                            </Box>
                        </Grid>

                        <Box bg="#F8FAFC" p={4} borderRadius="xl" borderWidth="1px" borderColor="gray.200">
                            <Text fontSize="xs" fontWeight="800" color="#0A1128" mb={2.5}>Public Privacy Preferences</Text>
                            <VStack align="stretch" gap={2}>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
                                    <input
                                        type="checkbox"
                                        checked={form.show_email_publicly}
                                        onChange={(e) => setForm({ ...form, show_email_publicly: e.target.checked })}
                                    />
                                    Show my primary email address on Public Profile
                                </label>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
                                    <input
                                        type="checkbox"
                                        checked={form.show_online_status}
                                        onChange={(e) => setForm({ ...form, show_online_status: e.target.checked })}
                                    />
                                    Show my live online presence badge to counterparties
                                </label>
                            </VStack>
                        </Box>
                    </VStack>
                )}

                {activeTab === 'education' && (
                    <VStack align="stretch" gap={5}>
                        <Box>
                            <Heading fontSize="md" fontWeight="800" color="#0A1128">Education History</Heading>
                            <Text fontSize="xs" color="gray.500">Add degrees, academic backgrounds, and technical diplomas shown on your Public Profile.</Text>
                        </Box>

                        {form.education.length > 0 && (
                            <VStack align="stretch" gap={3}>
                                {form.education.map((edu, idx) => (
                                    <Flex
                                        key={edu.id || idx}
                                        justify="space-between"
                                        align="flex-start"
                                        gap={3}
                                        p={4}
                                        bg="#F8FAFC"
                                        borderRadius="xl"
                                        borderWidth="1px"
                                        borderColor="gray.200"
                                    >
                                        <HStack align="flex-start" gap={3}>
                                            <Box mt={0.5}><GraduationCapIcon size={18} color="#1769FF" /></Box>
                                            <Box>
                                                <Text fontSize="sm" fontWeight="800" color="#0A1128">{edu.degree}</Text>
                                                <Text fontSize="xs" color="gray.600">{edu.institution}{edu.field_of_study ? ` • ${edu.field_of_study}` : ''}</Text>
                                                {(edu.start_year || edu.end_year) && (
                                                    <Text fontSize="2xs" color="gray.500">{edu.start_year || '—'} – {edu.end_year || 'Present'}</Text>
                                                )}
                                                {edu.description && <Text fontSize="xs" color="gray.600" mt={1}>{edu.description}</Text>}
                                            </Box>
                                        </HStack>
                                        <HStack gap={1.5}>
                                            <Button
                                                size="xs"
                                                variant="outline"
                                                borderRadius="lg"
                                                onClick={() => {
                                                    setEduEditingIndex(idx);
                                                    setEduDraft({ ...edu });
                                                }}
                                            >
                                                <EditPencilIcon size={13} />
                                            </Button>
                                            <Button
                                                size="xs"
                                                variant="outline"
                                                colorPalette="red"
                                                borderRadius="lg"
                                                onClick={() => setForm({ ...form, education: form.education.filter((_, i) => i !== idx) })}
                                            >
                                                <TrashIcon size={13} />
                                            </Button>
                                        </HStack>
                                    </Flex>
                                ))}
                            </VStack>
                        )}

                        <Box p={4} bg="#F8FAFC" borderRadius="2xl" borderWidth="1px" borderColor="#CBD5E1">
                            <Text fontSize="xs" fontWeight="800" color="#0A1128" mb={3}>
                                {eduEditingIndex !== null ? 'Update Education Record' : 'Add New Education Record'}
                            </Text>
                            <Grid templateColumns={{ base: '1fr', md: '1fr 1fr' }} gap={3}>
                                <Input
                                    size="sm"
                                    bg="white"
                                    borderRadius="xl"
                                    placeholder="Institution / University *"
                                    value={eduDraft.institution}
                                    onChange={(e) => setEduDraft({ ...eduDraft, institution: e.target.value })}
                                />
                                <Input
                                    size="sm"
                                    bg="white"
                                    borderRadius="xl"
                                    placeholder="Degree / Diploma *"
                                    value={eduDraft.degree}
                                    onChange={(e) => setEduDraft({ ...eduDraft, degree: e.target.value })}
                                />
                                <Input
                                    size="sm"
                                    bg="white"
                                    borderRadius="xl"
                                    placeholder="Field of Study (e.g. Computer Science)"
                                    value={eduDraft.field_of_study}
                                    onChange={(e) => setEduDraft({ ...eduDraft, field_of_study: e.target.value })}
                                />
                                <Flex gap={2}>
                                    <Input
                                        size="sm"
                                        bg="white"
                                        borderRadius="xl"
                                        placeholder="Start Year"
                                        value={eduDraft.start_year}
                                        onChange={(e) => setEduDraft({ ...eduDraft, start_year: e.target.value })}
                                    />
                                    <Input
                                        size="sm"
                                        bg="white"
                                        borderRadius="xl"
                                        placeholder="End Year"
                                        value={eduDraft.end_year}
                                        onChange={(e) => setEduDraft({ ...eduDraft, end_year: e.target.value })}
                                    />
                                </Flex>
                                <Box gridColumn={{ base: 'auto', md: 'span 2' }}>
                                    <Textarea
                                        size="sm"
                                        bg="white"
                                        borderRadius="xl"
                                        rows={2}
                                        placeholder="Honors, thesis, or coursework highlights (optional)"
                                        value={eduDraft.description}
                                        onChange={(e) => setEduDraft({ ...eduDraft, description: e.target.value })}
                                    />
                                </Box>
                            </Grid>
                            <HStack gap={2} mt={3}>
                                <Button size="xs" bg="#0A1128" color="white" borderRadius="xl" px={4} onClick={saveEducationDraft}>
                                    <PlusIcon size={13} color="white" />
                                    <Text as="span" ml={1}>{eduEditingIndex !== null ? 'Update Record' : 'Add Education'}</Text>
                                </Button>
                                {eduEditingIndex !== null && (
                                    <Button
                                        size="xs"
                                        variant="ghost"
                                        onClick={() => {
                                            setEduEditingIndex(null);
                                            setEduDraft({ institution: '', degree: '', field_of_study: '', start_year: '', end_year: '', description: '' });
                                        }}
                                    >
                                        Cancel Edit
                                    </Button>
                                )}
                            </HStack>
                        </Box>
                    </VStack>
                )}

                {activeTab === 'skills' && (
                    <VStack align="stretch" gap={5}>
                        <Box>
                            <Heading fontSize="md" fontWeight="800" color="#0A1128">Core Skills & Expertise</Heading>
                            <Text fontSize="xs" color="gray.500">Add verified domain skills as tags. Duplicate entries are automatically prevented.</Text>
                        </Box>

                        <Flex gap={2}>
                            <Input
                                size="sm"
                                borderRadius="xl"
                                value={newSkill}
                                placeholder="e.g. Full-Stack Web Development, UI/UX Design, Domain Trading"
                                onChange={(e) => setNewSkill(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        addSkill();
                                    }
                                }}
                            />
                            <Button size="sm" bg="#1769FF" color="white" borderRadius="xl" px={5} onClick={addSkill} flexShrink={0}>
                                <PlusIcon size={14} color="white" />
                                <Text as="span" ml={1}>Add Skill</Text>
                            </Button>
                        </Flex>

                        {form.skills.length > 0 ? (
                            <Flex gap={2} flexWrap="wrap">
                                {form.skills.map((skill) => (
                                    <Flex
                                        key={skill}
                                        align="center"
                                        gap={2}
                                        bg="#EFF6FF"
                                        color="#1D4ED8"
                                        borderWidth="1px"
                                        borderColor="#BFDBFE"
                                        px={3}
                                        py={1.5}
                                        borderRadius="full"
                                        fontSize="xs"
                                        fontWeight="700"
                                    >
                                        <Text>{skill}</Text>
                                        <button
                                            type="button"
                                            onClick={() => removeSkill(skill)}
                                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#1E40AF', fontWeight: 800 }}
                                            aria-label={`Remove ${skill}`}
                                        >
                                            ×
                                        </button>
                                    </Flex>
                                ))}
                            </Flex>
                        ) : (
                            <Box p={6} textAlign="center" bg="#F8FAFC" borderRadius="xl" borderWidth="1px" borderColor="gray.100">
                                <Text fontSize="xs" color="gray.500">No skills added yet. Type a skill above and press Add.</Text>
                            </Box>
                        )}
                    </VStack>
                )}

                {activeTab === 'certifications' && (
                    <VStack align="stretch" gap={5}>
                        <Box>
                            <Heading fontSize="md" fontWeight="800" color="#0A1128">Licenses & Certifications</Heading>
                            <Text fontSize="xs" color="gray.500">Showcase accredited certificates and credentials to boost escrow confidence.</Text>
                        </Box>

                        {form.certifications.length > 0 && (
                            <VStack align="stretch" gap={3}>
                                {form.certifications.map((cert, idx) => (
                                    <Flex
                                        key={cert.id || idx}
                                        justify="space-between"
                                        align="flex-start"
                                        gap={3}
                                        p={4}
                                        bg="#F8FAFC"
                                        borderRadius="xl"
                                        borderWidth="1px"
                                        borderColor="gray.200"
                                    >
                                        <HStack align="flex-start" gap={3}>
                                            <Box mt={0.5}><AwardIcon size={18} color="#10B981" /></Box>
                                            <Box>
                                                <Text fontSize="sm" fontWeight="800" color="#0A1128">{cert.title}</Text>
                                                <Text fontSize="xs" color="gray.600">{cert.issuer}{cert.issue_year ? ` • ${cert.issue_year}` : ''}</Text>
                                                {cert.credential_id && (
                                                    <Text fontSize="2xs" fontFamily="mono" color="gray.500">Credential ID: {cert.credential_id}</Text>
                                                )}
                                            </Box>
                                        </HStack>
                                        <HStack gap={1.5}>
                                            <Button
                                                size="xs"
                                                variant="outline"
                                                borderRadius="lg"
                                                onClick={() => {
                                                    setCertEditingIndex(idx);
                                                    setCertDraft({ ...cert });
                                                }}
                                            >
                                                <EditPencilIcon size={13} />
                                            </Button>
                                            <Button
                                                size="xs"
                                                variant="outline"
                                                colorPalette="red"
                                                borderRadius="lg"
                                                onClick={() => setForm({ ...form, certifications: form.certifications.filter((_, i) => i !== idx) })}
                                            >
                                                <TrashIcon size={13} />
                                            </Button>
                                        </HStack>
                                    </Flex>
                                ))}
                            </VStack>
                        )}

                        <Box p={4} bg="#F8FAFC" borderRadius="2xl" borderWidth="1px" borderColor="#CBD5E1">
                            <Text fontSize="xs" fontWeight="800" color="#0A1128" mb={3}>
                                {certEditingIndex !== null ? 'Update Certification' : 'Add Certification'}
                            </Text>
                            <Grid templateColumns={{ base: '1fr', md: '1fr 1fr' }} gap={3}>
                                <Input
                                    size="sm"
                                    bg="white"
                                    borderRadius="xl"
                                    placeholder="Certification Title *"
                                    value={certDraft.title}
                                    onChange={(e) => setCertDraft({ ...certDraft, title: e.target.value })}
                                />
                                <Input
                                    size="sm"
                                    bg="white"
                                    borderRadius="xl"
                                    placeholder="Issuing Organization *"
                                    value={certDraft.issuer}
                                    onChange={(e) => setCertDraft({ ...certDraft, issuer: e.target.value })}
                                />
                                <Input
                                    size="sm"
                                    bg="white"
                                    borderRadius="xl"
                                    placeholder="Issue Year (e.g. 2025)"
                                    value={certDraft.issue_year}
                                    onChange={(e) => setCertDraft({ ...certDraft, issue_year: e.target.value })}
                                />
                                <Input
                                    size="sm"
                                    bg="white"
                                    borderRadius="xl"
                                    placeholder="Credential ID (optional)"
                                    value={certDraft.credential_id}
                                    onChange={(e) => setCertDraft({ ...certDraft, credential_id: e.target.value })}
                                />
                                <Box gridColumn={{ base: 'auto', md: 'span 2' }}>
                                    <Input
                                        size="sm"
                                        bg="white"
                                        borderRadius="xl"
                                        placeholder="Verification URL (optional)"
                                        value={certDraft.credential_url}
                                        onChange={(e) => setCertDraft({ ...certDraft, credential_url: e.target.value })}
                                    />
                                </Box>
                            </Grid>
                            <HStack gap={2} mt={3}>
                                <Button size="xs" bg="#10B981" color="white" borderRadius="xl" px={4} onClick={saveCertificationDraft}>
                                    <PlusIcon size={13} color="white" />
                                    <Text as="span" ml={1}>{certEditingIndex !== null ? 'Update Certification' : 'Add Certification'}</Text>
                                </Button>
                                {certEditingIndex !== null && (
                                    <Button
                                        size="xs"
                                        variant="ghost"
                                        onClick={() => {
                                            setCertEditingIndex(null);
                                            setCertDraft({ title: '', issuer: '', issue_year: '', credential_id: '', credential_url: '' });
                                        }}
                                    >
                                        Cancel Edit
                                    </Button>
                                )}
                            </HStack>
                        </Box>
                    </VStack>
                )}

                {activeTab === 'professional' && (
                    <VStack align="stretch" gap={5}>
                        <Box>
                            <Heading fontSize="md" fontWeight="800" color="#0A1128">Professional Summary, Languages & Links</Heading>
                            <Text fontSize="xs" color="gray.500">These fields shape how potential buyers and sellers evaluate your expertise.</Text>
                        </Box>

                        <Box>
                            <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>Professional Headline</Text>
                            <Input
                                size="sm"
                                borderRadius="xl"
                                value={form.headline}
                                onChange={(e) => setForm({ ...form, headline: e.target.value })}
                                placeholder="e.g. Senior Full-Stack Engineer & Digital Asset Broker"
                            />
                        </Box>

                        <Box>
                            <Flex justify="space-between" mb={1}>
                                <Text fontSize="xs" fontWeight="700" color="#0A1128">Bio / Professional Introduction</Text>
                                <Text fontSize="2xs" color="gray.500">{form.bio.length} / 3000</Text>
                            </Flex>
                            <Textarea
                                size="sm"
                                borderRadius="xl"
                                rows={4}
                                value={form.bio}
                                onChange={(e) => setForm({ ...form, bio: e.target.value.slice(0, 3000) })}
                                placeholder="Describe your service standards, turnaround times, and escrow trade experience..."
                            />
                        </Box>

                        {/* Languages Multi-Entry */}
                        <Box p={4} bg="#F8FAFC" borderRadius="xl" borderWidth="1px" borderColor="gray.200">
                            <Text fontSize="xs" fontWeight="800" color="#0A1128" mb={2.5}>Languages Spoken</Text>
                            <Flex gap={2} flexWrap={{ base: 'wrap', sm: 'nowrap' }} mb={3}>
                                <Input
                                    size="sm"
                                    bg="white"
                                    borderRadius="xl"
                                    placeholder="Language (e.g. English, Bengali)"
                                    value={langInput.name}
                                    onChange={(e) => setLangInput({ ...langInput, name: e.target.value })}
                                />
                                <select
                                    value={langInput.proficiency}
                                    onChange={(e) => setLangInput({ ...langInput, proficiency: e.target.value })}
                                    style={{
                                        height: '36px',
                                        borderRadius: '12px',
                                        border: '1px solid #CBD5E1',
                                        padding: '0 10px',
                                        fontSize: '13px',
                                        background: 'white',
                                    }}
                                >
                                    <option value="Native">Native</option>
                                    <option value="Fluent">Fluent</option>
                                    <option value="Conversational">Conversational</option>
                                    <option value="Basic">Basic</option>
                                </select>
                                <Button size="sm" bg="#0A1128" color="white" borderRadius="xl" px={4} onClick={addLanguage} flexShrink={0}>
                                    Add
                                </Button>
                            </Flex>
                            <Flex gap={2} flexWrap="wrap">
                                {form.languages.map((lang, idx) => (
                                    <Flex
                                        key={idx}
                                        align="center"
                                        gap={2}
                                        bg="white"
                                        borderWidth="1px"
                                        borderColor="gray.200"
                                        px={3}
                                        py={1}
                                        borderRadius="full"
                                        fontSize="xs"
                                        fontWeight="600"
                                    >
                                        <Text>{lang.name || lang} ({lang.proficiency || 'Fluent'})</Text>
                                        <button
                                            type="button"
                                            onClick={() => setForm({ ...form, languages: form.languages.filter((_, i) => i !== idx) })}
                                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#DC2626', fontWeight: 700 }}
                                        >
                                            ×
                                        </button>
                                    </Flex>
                                ))}
                            </Flex>
                        </Box>

                        {/* Professional Links Multi-Entry */}
                        <Box p={4} bg="#F8FAFC" borderRadius="xl" borderWidth="1px" borderColor="gray.200">
                            <HStack gap={2} mb={2.5}>
                                <GlobeIcon size={16} color="#1769FF" />
                                <Text fontSize="xs" fontWeight="800" color="#0A1128">Professional Portfolio & Social Links</Text>
                            </HStack>
                            <Flex gap={2} flexWrap={{ base: 'wrap', sm: 'nowrap' }} mb={3}>
                                <select
                                    value={linkInput.platform}
                                    onChange={(e) => setLinkInput({ ...linkInput, platform: e.target.value })}
                                    style={{
                                        height: '36px',
                                        borderRadius: '12px',
                                        border: '1px solid #CBD5E1',
                                        padding: '0 10px',
                                        fontSize: '13px',
                                        background: 'white',
                                    }}
                                >
                                    <option value="LinkedIn">LinkedIn</option>
                                    <option value="GitHub">GitHub</option>
                                    <option value="Facebook">Facebook</option>
                                    <option value="Twitter / X">Twitter / X</option>
                                    <option value="Instagram">Instagram</option>
                                    <option value="YouTube">YouTube</option>
                                    <option value="Dribbble">Dribbble</option>
                                    <option value="Behance">Behance</option>
                                    <option value="Fiverr">Fiverr</option>
                                    <option value="Upwork">Upwork</option>
                                    <option value="Portfolio">Portfolio</option>
                                    <option value="Website">Website</option>
                                </select>
                                <Input
                                    size="sm"
                                    bg="white"
                                    borderRadius="xl"
                                    placeholder="https://example.com/your-profile"
                                    value={linkInput.url}
                                    onChange={(e) => setLinkInput({ ...linkInput, url: e.target.value })}
                                />
                                <Button size="sm" bg="#1769FF" color="white" borderRadius="xl" px={4} onClick={addLink} flexShrink={0}>
                                    Add Link
                                </Button>
                            </Flex>
                            <VStack align="stretch" gap={2}>
                                {form.professional_links.map((link, idx) => (
                                    <Flex key={link.id || idx} justify="space-between" align="center" bg="white" px={3} py={2} borderRadius="xl" borderWidth="1px" borderColor="gray.200">
                                        <Box>
                                            <Text fontSize="xs" fontWeight="800" color="#0A1128">{link.platform}</Text>
                                            <Text fontSize="2xs" color="#1769FF" wordBreak="break-all">{link.url}</Text>
                                        </Box>
                                        <Button
                                            size="xs"
                                            variant="ghost"
                                            colorPalette="red"
                                            onClick={() => setForm({ ...form, professional_links: form.professional_links.filter((_, i) => i !== idx) })}
                                        >
                                            <TrashIcon size={13} />
                                        </Button>
                                    </Flex>
                                ))}
                            </VStack>
                        </Box>
                    </VStack>
                )}

                {/* Bottom Action Footer */}
                <Flex justify="space-between" align="center" pt={6} mt={6} borderTopWidth="1px" borderColor="gray.100" flexWrap="wrap" gap={3}>
                    <Text fontSize="xs" color={isDirty ? '#B45309' : 'gray.500'} fontWeight="600">
                        {isDirty ? 'You have unsaved edits across your profile tabs.' : 'All profile edits are synced.'}
                    </Text>
                    <HStack gap={2}>
                        <Button
                            size="sm"
                            variant="outline"
                            borderRadius="xl"
                            onClick={() => handleAttemptLeave(onBackToOverview)}
                        >
                            Cancel
                        </Button>
                        <Button
                            size="sm"
                            bg="#1769FF"
                            color="white"
                            _hover={{ bg: '#0E56D8' }}
                            borderRadius="xl"
                            px={6}
                            fontWeight="700"
                            loading={saving}
                            onClick={handleSaveAll}
                        >
                            Save Changes
                        </Button>
                    </HStack>
                </Flex>
            </Box>

            <ConfirmationDialog
                open={Boolean(leaveDialog)}
                onOpenChange={(e) => {
                    if (!e?.open) setLeaveDialog(null);
                }}
                onConfirm={() => {
                    const fn = leaveDialog;
                    setLeaveDialog(null);
                    if (typeof fn === 'function') fn();
                }}
                onCancel={() => setLeaveDialog(null)}
                title="Unsaved Profile Changes"
                description="You have unsaved edits in Edit Profile. Leave this page and discard those changes?"
                confirmLabel="Discard Changes"
                cancelLabel="Stay & Save"
                confirmColorPalette="red"
            />
        </VStack>
    );
};
