import React, { useState, useRef } from 'react';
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
import { UserAvatar } from '../../../../components/common/UserAvatar';
import { MigratePayDatePicker } from '../../../../components/common/MigratePayCalendar';
import { getTodayString } from '../../../../utils/calendarDate';
import { userProfileApi } from '../../../../services/dashboardApi';
import { toaster } from '../../../../components/feedback/toaster';
import {
    DEFAULT_COVER_URL,
    resolveMediaUrl,
    formatShortDate,
    formatMonthYear,
    getVerificationMeta,
    computeClientCompletion,
    ShieldCheckIcon,
    ClockIcon,
    AlertTriangleIcon,
    CameraIcon,
    UploadIcon,
    EditPencilIcon,
    EyeIcon,
    MapPinIcon,
    CalendarIcon,
    LockIcon,
    CheckIcon,
    PlusIcon,
} from './profileHelpers';

export const ProfileOverviewView = ({
    user,
    completionData,
    onRefresh,
    onSwitchToPublic,
    onGoToEdit,
    onNavigate,
}) => {
    const coverInputRef = useRef(null);
    const avatarInputRef = useRef(null);
    const [uploadingCover, setUploadingCover] = useState(false);
    const [uploadingAvatar, setUploadingAvatar] = useState(false);

    // Verification request / resubmit modal state
    const [verifyModalOpen, setVerifyModalOpen] = useState(false);
    const [verifyLoading, setVerifyLoading] = useState(false);
    const [docFile, setDocFile] = useState(null);
    const [verifyForm, setVerifyForm] = useState({
        name: user?.name || '',
        date_of_birth: user?.date_of_birth ? String(user.date_of_birth).slice(0, 10) : '',
        id_type: user?.id_type === 'Birth Certificate' ? 'Birth Certificate' : 'National ID',
        nid_number: user?.nid_number || '',
        note: user?.verification_note || '',
    });

    const completion = computeClientCompletion(user, completionData);
    const verificationMeta = getVerificationMeta(user?.verification_status);
    const coverSrc = resolveMediaUrl(user?.cover_photo, DEFAULT_COVER_URL);
    const avatarSrc = resolveMediaUrl(user?.profile_photo, null);
    const displayName = user?.display_name || user?.name || 'MigratePay User';
    const locationText = [user?.city, user?.country].filter(Boolean).join(', ') || user?.location || 'Location not set';
    const memberType = user?.verification_status === 'VERIFIED' ? 'Verified Escrow Member' : 'Standard Escrow Member';

    const readFileAsDataUrl = (file) =>
        new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new Error('Failed to read selected image.'));
            reader.readAsDataURL(file);
        });

    const handlePhotoUpload = async (file, fieldName, setLoading) => {
        if (!file) return;
        if (file.size > 5 * 1024 * 1024) {
            toaster.create({ title: 'Image Too Large', description: 'Please choose an image under 5MB.', type: 'error' });
            return;
        }
        setLoading(true);
        try {
            const dataUri = await readFileAsDataUrl(file);
            const res = await userProfileApi.updateProfile({ [fieldName]: dataUri });
            if (res.success) {
                toaster.create({
                    title: fieldName === 'cover_photo' ? 'Cover Image Updated' : 'Profile Photo Updated',
                    description: 'Your profile media has been saved.',
                    type: 'success',
                });
                if (onRefresh) await onRefresh();
            }
        } catch (err) {
            toaster.create({ title: 'Upload Failed', description: err?.message || 'Unable to upload image.', type: 'error' });
        } finally {
            setLoading(false);
        }
    };

    const handleResetCover = async () => {
        setUploadingCover(true);
        try {
            const res = await userProfileApi.updateProfile({ remove_cover_photo: true });
            if (res.success) {
                toaster.create({ title: 'Cover Reset', description: 'Restored default MigratePay cover banner.', type: 'info' });
                if (onRefresh) await onRefresh();
            }
        } catch (err) {
            toaster.create({ title: 'Error', description: err?.message || 'Failed to reset cover image.', type: 'error' });
        } finally {
            setUploadingCover(false);
        }
    };

    const openVerifyModal = () => {
        setVerifyForm({
            name: user?.name || '',
            date_of_birth: user?.date_of_birth ? String(user.date_of_birth).slice(0, 10) : '',
            id_type: user?.id_type === 'Birth Certificate' ? 'Birth Certificate' : 'National ID',
            nid_number: user?.nid_number || '',
            note: user?.verification_note || '',
        });
        setDocFile(null);
        setVerifyModalOpen(true);
    };

    const handleSubmitVerification = async (e) => {
        e.preventDefault();
        setVerifyLoading(true);
        try {
            const fd = new FormData();
            if (verifyForm.name) fd.append('name', verifyForm.name.trim());
            if (verifyForm.date_of_birth) fd.append('date_of_birth', verifyForm.date_of_birth);
            if (verifyForm.id_type) fd.append('id_type', verifyForm.id_type);
            if (verifyForm.nid_number) fd.append('nid_number', verifyForm.nid_number.trim());
            if (verifyForm.note !== undefined) fd.append('note', verifyForm.note.trim());
            if (docFile) fd.append('document_file', docFile);

            const res = await userProfileApi.requestVerification(fd);
            if (res.success) {
                toaster.create({
                    title: user?.verification_status === 'REJECTED' ? 'Verification Resubmitted' : 'Verification Submitted',
                    description: res.message,
                    type: 'success',
                });
                setVerifyModalOpen(false);
                if (onRefresh) await onRefresh();
            }
        } catch (err) {
            toaster.create({
                title: 'Verification Requirements Missing',
                description: err?.message || 'Please complete all mandatory verification fields and upload your ID document.',
                type: 'error',
            });
        } finally {
            setVerifyLoading(false);
        }
    };

    const historyItems = Array.isArray(user?.verification_history) ? [...user.verification_history].reverse() : [];

    return (
        <VStack align="stretch" gap={6}>
            {/* Top Action / View Switcher Bar */}
            <Flex
                justify="space-between"
                align={{ base: 'flex-start', md: 'center' }}
                direction={{ base: 'column', md: 'row' }}
                gap={3}
            >
                <Box>
                    <Heading fontSize={{ base: 'xl', md: '2xl' }} fontWeight="800" color="#0A1128" letterSpacing="-0.02em">
                        My Profile Overview
                    </Heading>
                    <Text fontSize="sm" color="gray.600">
                        Manage your verified identity, profile completeness, and counterparty appearance.
                    </Text>
                </Box>

                <HStack gap={2} flexWrap="wrap">
                    <Flex
                        bg="#F1F5F9"
                        p={1}
                        borderRadius="xl"
                        borderWidth="1px"
                        borderColor="gray.200"
                        gap={1}
                    >
                        <Button
                            size="xs"
                            borderRadius="lg"
                            bg="#0A1128"
                            color="white"
                            px={3.5}
                            fontWeight="700"
                        >
                            My Profile
                        </Button>
                        <Button
                            size="xs"
                            borderRadius="lg"
                            variant="ghost"
                            color="gray.700"
                            px={3.5}
                            fontWeight="600"
                            _hover={{ bg: 'white', color: '#1769FF' }}
                            onClick={onSwitchToPublic}
                        >
                            <EyeIcon size={14} />
                            <Text as="span" ml={1.5}>Public View</Text>
                        </Button>
                    </Flex>

                    <Button
                        size="sm"
                        bg="#1769FF"
                        color="white"
                        _hover={{ bg: '#0E56D8' }}
                        borderRadius="xl"
                        px={4}
                        fontWeight="700"
                        onClick={() => onGoToEdit('personal')}
                    >
                        <EditPencilIcon size={14} color="white" />
                        <Text as="span" ml={1.5}>Edit Profile</Text>
                    </Button>
                </HStack>
            </Flex>

            {/* Premium Profile Header Card (Cover + Avatar + Identity Summary) */}
            <Box
                bg="white"
                borderRadius="2xl"
                borderWidth="1px"
                borderColor="gray.200"
                overflow="hidden"
                boxShadow="0 8px 28px rgba(10, 17, 40, 0.06)"
            >
                {/* Cover Banner */}
                <Box position="relative" h={{ base: '170px', md: '220px' }} bg="#0A1128" overflow="hidden">
                    <img
                        src={coverSrc}
                        alt="Profile Cover"
                        onError={(e) => {
                            if (e.currentTarget.src !== window.location.origin + DEFAULT_COVER_URL) {
                                e.currentTarget.src = DEFAULT_COVER_URL;
                            }
                        }}
                        style={{
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                            display: 'block',
                        }}
                    />
                    <Box
                        position="absolute"
                        inset={0}
                        bg="linear-gradient(180deg, rgba(10,17,40,0.08) 0%, rgba(10,17,40,0.62) 100%)"
                    />

                    {/* Hidden File Inputs */}
                    <input
                        ref={coverInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        style={{ display: 'none' }}
                        onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handlePhotoUpload(file, 'cover_photo', setUploadingCover);
                            e.target.value = '';
                        }}
                    />
                    <input
                        ref={avatarInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        style={{ display: 'none' }}
                        onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handlePhotoUpload(file, 'profile_photo', setUploadingAvatar);
                            e.target.value = '';
                        }}
                    />

                    {/* Cover Controls */}
                    <HStack position="absolute" top={4} right={4} gap={2} zIndex={2}>
                        {user?.cover_photo && (
                            <Button
                                size="xs"
                                bg="blackAlpha.600"
                                color="white"
                                borderWidth="1px"
                                borderColor="whiteAlpha.300"
                                _hover={{ bg: 'blackAlpha.800' }}
                                borderRadius="lg"
                                loading={uploadingCover}
                                onClick={handleResetCover}
                            >
                                Reset Default
                            </Button>
                        )}
                        <Button
                            size="xs"
                            bg="whiteAlpha.900"
                            color="#0A1128"
                            _hover={{ bg: 'white' }}
                            borderRadius="lg"
                            fontWeight="700"
                            loading={uploadingCover}
                            onClick={() => coverInputRef.current?.click()}
                        >
                            <UploadIcon size={14} color="#0A1128" />
                            <Text as="span" ml={1.5}>Upload Cover</Text>
                        </Button>
                    </HStack>
                </Box>

                {/* Avatar + Identity Meta */}
                <Box px={{ base: 5, md: 8 }} pb={6} pt={3}>
                    <Flex
                        direction={{ base: 'column', md: 'row' }}
                        align={{ base: 'flex-start', md: 'center' }}
                        justify="space-between"
                        gap={4}
                        position="relative"
                        zIndex={2}
                    >
                        <Flex align={{ base: 'flex-start', md: 'center' }} direction={{ base: 'column', sm: 'row' }} gap={{ base: 3, sm: 5 }}>
                            <Box position="relative" mt={{ base: '-44px', md: '-52px' }} flexShrink={0}>
                                <Flex
                                    w={{ base: '78px', md: '92px' }}
                                    h={{ base: '78px', md: '92px' }}
                                    borderRadius="full"
                                    borderWidth="4px"
                                    borderColor="white"
                                    bg="linear-gradient(135deg, #0A1128 0%, #1769FF 100%)"
                                    color="white"
                                    align="center"
                                    justify="center"
                                    overflow="hidden"
                                    boxShadow="0 10px 25px rgba(10, 17, 40, 0.18)"
                                    fontSize={{ base: 'xl', md: '2xl' }}
                                    fontWeight="800"
                                >
                                    {avatarSrc ? (
                                        <img
                                            src={avatarSrc}
                                            alt={displayName}
                                            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                                        />
                                    ) : (
                                        displayName
                                            .split(/\s+/)
                                            .filter(Boolean)
                                            .slice(0, 2)
                                            .map((p) => p[0]?.toUpperCase())
                                            .join('') || 'U'
                                    )}
                                </Flex>
                                {user?.show_online_status && (
                                    <Box
                                        position="absolute"
                                        top="6px"
                                        right="6px"
                                        w="14px"
                                        h="14px"
                                        borderRadius="full"
                                        bg="#10B981"
                                        borderWidth="2.5px"
                                        borderColor="white"
                                    />
                                )}
                                <Button
                                    size="xs"
                                    position="absolute"
                                    bottom="0px"
                                    right="0px"
                                    zIndex={4}
                                    borderRadius="full"
                                    bg="#0A1128"
                                    color="white"
                                    borderWidth="2px"
                                    borderColor="white"
                                    px={0}
                                    h="30px"
                                    w="30px"
                                    minW="30px"
                                    _hover={{ bg: '#1769FF' }}
                                    loading={uploadingAvatar}
                                    onClick={() => avatarInputRef.current?.click()}
                                    title="Change Profile Picture"
                                >
                                    <CameraIcon size={13} color="white" />
                                </Button>
                            </Box>

                            <Box>
                                <HStack gap={2.5} flexWrap="wrap" mb={1}>
                                    <Heading fontSize={{ base: 'xl', md: '2xl' }} fontWeight="800" color="#0A1128">
                                        {displayName}
                                    </Heading>
                                    <Badge
                                        px={2.5}
                                        py={0.5}
                                        borderRadius="full"
                                        fontSize="xs"
                                        fontWeight="700"
                                        bg={verificationMeta.bg}
                                        color={verificationMeta.color}
                                        borderWidth="1px"
                                        borderColor={verificationMeta.borderColor}
                                    >
                                        {verificationMeta.label}
                                    </Badge>
                                </HStack>

                                <HStack gap={3} flexWrap="wrap" color="gray.600" fontSize="xs" fontWeight="600">
                                    <Text color="#1769FF" fontWeight="700">
                                        @{user?.username || 'member'}
                                    </Text>
                                    <Text color="gray.300">•</Text>
                                    <Badge bg="#EFF6FF" color="#1D4ED8" px={2} py={0.5} borderRadius="md" fontSize="2xs" fontWeight="700">
                                        {memberType}
                                    </Badge>
                                    <HStack gap={1}>
                                        <MapPinIcon size={13} color="#64748B" />
                                        <Text>{locationText}</Text>
                                    </HStack>
                                    <HStack gap={1}>
                                        <CalendarIcon size={13} color="#64748B" />
                                        <Text>Joined {formatMonthYear(user?.created_at)}</Text>
                                    </HStack>
                                </HStack>
                            </Box>
                        </Flex>

                        <Button
                            size="sm"
                            variant="outline"
                            borderColor="gray.300"
                            borderRadius="xl"
                            color="#0A1128"
                            fontWeight="700"
                            loading={uploadingAvatar}
                            onClick={() => avatarInputRef.current?.click()}
                        >
                            <CameraIcon size={14} color="#0A1128" />
                            <Text as="span" ml={1.5}>Change Photo</Text>
                        </Button>
                    </Flex>

                    {user?.headline && (
                        <Text mt={4} fontSize="sm" color="gray.700" fontWeight="500" bg="#F8FAFC" px={4} py={2.5} borderRadius="xl" borderWidth="1px" borderColor="gray.100">
                            {user.headline}
                        </Text>
                    )}
                </Box>
            </Box>

            {/* 2-Column Main Content Grid */}
            <Grid templateColumns={{ base: '1fr', lg: '1.15fr 0.85fr' }} gap={6} alignItems="start">
                {/* Left Column: Completion + Personal Identity Card */}
                <VStack align="stretch" gap={6}>
                    {/* Profile Completion Progress Card */}
                    <Box
                        bg="white"
                        borderRadius="2xl"
                        borderWidth="1px"
                        borderColor="gray.200"
                        p={6}
                        boxShadow="0 4px 16px rgba(10, 17, 40, 0.04)"
                    >
                        <Flex justify="space-between" align="center" mb={3}>
                            <Box>
                                <Text fontSize="md" fontWeight="800" color="#0A1128">
                                    Profile Completion
                                </Text>
                                <Text fontSize="xs" color="gray.500">
                                    {completion.completed_count} of {completion.total_count} profile milestones completed
                                </Text>
                            </Box>
                            <Badge
                                bg={completion.percentage >= 80 ? '#ECFDF5' : '#EFF6FF'}
                                color={completion.percentage >= 80 ? '#047857' : '#1769FF'}
                                fontSize="md"
                                fontWeight="800"
                                px={3}
                                py={1}
                                borderRadius="xl"
                            >
                                {completion.percentage}%
                            </Badge>
                        </Flex>

                        <Box h="10px" bg="#E2E8F0" borderRadius="full" overflow="hidden" mb={4}>
                            <Box
                                h="100%"
                                w={`${completion.percentage}%`}
                                bg="linear-gradient(90deg, #1769FF 0%, #10B981 100%)"
                                borderRadius="full"
                                transition="width 0.4s ease"
                            />
                        </Box>

                        {completion.missing_fields?.length > 0 ? (
                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="gray.600" mb={2}>
                                    Complete missing items to strengthen counterparty trust:
                                </Text>
                                <Flex gap={2} flexWrap="wrap">
                                    {completion.missing_fields.slice(0, 8).map((item) => (
                                        <Button
                                            key={item.key}
                                            size="xs"
                                            variant="outline"
                                            borderColor="#BFDBFE"
                                            bg="#F8FAFC"
                                            color="#1D4ED8"
                                            borderRadius="lg"
                                            _hover={{ bg: '#EFF6FF', borderColor: '#1769FF' }}
                                            onClick={() => onGoToEdit(item.tab || 'personal')}
                                        >
                                            <PlusIcon size={12} color="#1D4ED8" />
                                            <Text as="span" ml={1}>{item.label}</Text>
                                        </Button>
                                    ))}
                                </Flex>
                            </Box>
                        ) : (
                            <Flex align="center" gap={2} bg="#ECFDF5" color="#047857" p={3} borderRadius="xl" fontSize="xs" fontWeight="700">
                                <CheckIcon size={16} color="#047857" />
                                <Text>Your profile is 100% complete and ready for trusted escrow transactions.</Text>
                            </Flex>
                        )}
                    </Box>

                    {/* Personal Identity Card */}
                    <Box
                        bg="white"
                        borderRadius="2xl"
                        borderWidth="1px"
                        borderColor="gray.200"
                        p={6}
                        boxShadow="0 4px 16px rgba(10, 17, 40, 0.04)"
                    >
                        <Flex justify="space-between" align="center" mb={5}>
                            <Box>
                                <Text fontSize="md" fontWeight="800" color="#0A1128">
                                    Personal Identity & Contact Summary
                                </Text>
                                <Text fontSize="xs" color="gray.500">
                                    Private account details visible only to you and verification reviewers.
                                </Text>
                            </Box>
                            <Button
                                size="xs"
                                variant="outline"
                                borderRadius="lg"
                                color="#1769FF"
                                borderColor="#BFDBFE"
                                fontWeight="700"
                                onClick={() => onGoToEdit('personal')}
                            >
                                <EditPencilIcon size={13} color="#1769FF" />
                                <Text as="span" ml={1}>Edit My Information</Text>
                            </Button>
                        </Flex>

                        <Grid templateColumns={{ base: '1fr', sm: 'repeat(2, 1fr)' }} gap={4}>
                            {[
                                { label: 'Full Legal Name', value: user?.name || 'Not set' },
                                { label: 'Display Name', value: user?.display_name || user?.name || 'Not set' },
                                { label: 'Username', value: `@${user?.username || 'not_set'}` },
                                { label: 'Account ID', value: user?.user_id_string || `#${user?.id}` },
                                { label: 'Email Address', value: user?.email || 'Not set' },
                                { label: 'Phone Number', value: user?.phone || 'Not set' },
                                { label: 'Date of Birth', value: user?.date_of_birth ? formatShortDate(user.date_of_birth) : 'Not set' },
                                { label: 'Gender', value: user?.gender || 'Not set' },
                                { label: 'ID Document Type', value: user?.id_type || 'Not set' },
                                { label: 'ID / NID Number', value: user?.nid_number || 'Not set' },
                                { label: 'Country & City', value: [user?.city, user?.country].filter(Boolean).join(', ') || user?.location || 'Not set' },
                                { label: 'Residential Address', value: user?.address || 'Not set' },
                            ].map((row) => (
                                <Box key={row.label} p={3} bg="#F8FAFC" borderRadius="xl" borderWidth="1px" borderColor="gray.100">
                                    <Text fontSize="2xs" fontWeight="700" color="gray.500" textTransform="uppercase" letterSpacing="0.04em" mb={0.5}>
                                        {row.label}
                                    </Text>
                                    <Text fontSize="xs" fontWeight="700" color="#0A1128" wordBreak="break-word">
                                        {row.value}
                                    </Text>
                                </Box>
                            ))}
                        </Grid>
                    </Box>
                </VStack>

                {/* Right Column: Profile Verification + Privacy Notice */}
                <VStack align="stretch" gap={6}>
                    {/* Profile Verification Workflow Card */}
                    <Box
                        bg="white"
                        borderRadius="2xl"
                        borderWidth="1px"
                        borderColor={verificationMeta.borderColor}
                        p={6}
                        boxShadow="0 4px 16px rgba(10, 17, 40, 0.05)"
                    >
                        <Flex align="center" gap={3} mb={3}>
                            <Flex
                                w="42px"
                                h="42px"
                                borderRadius="xl"
                                bg={verificationMeta.bg}
                                color={verificationMeta.color}
                                align="center"
                                justify="center"
                                flexShrink={0}
                            >
                                {user?.verification_status === 'VERIFIED' ? (
                                    <ShieldCheckIcon size={22} color={verificationMeta.color} />
                                ) : user?.verification_status === 'PENDING' ? (
                                    <ClockIcon size={22} color={verificationMeta.color} />
                                ) : user?.verification_status === 'REJECTED' ? (
                                    <AlertTriangleIcon size={22} color={verificationMeta.color} />
                                ) : (
                                    <ShieldCheckIcon size={22} color={verificationMeta.color} />
                                )}
                            </Flex>
                            <Box>
                                <Text fontSize="md" fontWeight="800" color="#0A1128">
                                    Identity Verification
                                </Text>
                                <Badge bg={verificationMeta.bg} color={verificationMeta.color} fontSize="2xs" px={2} py={0.5} borderRadius="md">
                                    {verificationMeta.label}
                                </Badge>
                            </Box>
                        </Flex>

                        <Text fontSize="xs" color="gray.600" mb={4} lineHeight="1.6">
                            {verificationMeta.description}
                        </Text>

                        {/* Rejected Admin Reason Box */}
                        {user?.verification_status === 'REJECTED' && (
                            <Box bg="#FEF2F2" borderWidth="1px" borderColor="#FECACA" borderRadius="xl" p={3.5} mb={4}>
                                <Text fontSize="xs" fontWeight="800" color="#991B1B" mb={1}>
                                    Administrator Rejection Reason
                                </Text>
                                <Text fontSize="xs" color="#B91C1C" lineHeight="1.5">
                                    {user?.rejection_reason || 'Verification documents were declined by administrator.'}
                                </Text>
                                {user?.verification_note && (
                                    <Text fontSize="xs" color="#991B1B" fontWeight="600" mt={1.5}>
                                        Message: {user.verification_note}
                                    </Text>
                                )}
                                <Text fontSize="2xs" color="#7F1D1D" mt={2}>
                                    You can resubmit immediately using your saved details and document, or update them before resubmitting.
                                </Text>
                            </Box>
                        )}

                        {/* Mandatory Verification Requirements Checklist */}
                        <Box bg="#F8FAFC" borderRadius="xl" p={3.5} borderWidth="1px" borderColor="gray.200" mb={4}>
                            <Text fontSize="2xs" fontWeight="800" color="gray.500" textTransform="uppercase" mb={2}>
                                Mandatory Verification Checklist
                            </Text>
                            <VStack align="stretch" gap={1.5}>
                                {[
                                    { label: 'Full Legal Name', ready: Boolean(user?.name) },
                                    { label: 'Date of Birth', ready: Boolean(user?.date_of_birth) },
                                    { label: 'Government ID / NID Number', ready: Boolean(user?.nid_number) },
                                    { label: 'Government ID Document Upload', ready: Boolean(user?.kyc_document_path) },
                                ].map((req) => (
                                    <Flex key={req.label} justify="space-between" align="center" fontSize="xs">
                                        <Text color="#0A1128" fontWeight="600">{req.label}</Text>
                                        <Badge colorPalette={req.ready ? 'green' : 'gray'} fontSize="2xs">
                                            {req.ready ? 'Provided' : 'Required'}
                                        </Badge>
                                    </Flex>
                                ))}
                            </VStack>
                        </Box>

                        {user?.verification_status === 'VERIFIED' ? (
                            <Box bg="#ECFDF5" borderRadius="xl" p={3.5} borderWidth="1px" borderColor="#A7F3D0">
                                <Text fontSize="xs" fontWeight="700" color="#047857">
                                    Verified on {formatShortDate(user?.verified_at || user?.verification_updated_at)}
                                </Text>
                                <Text fontSize="2xs" color="#065F46" mt={0.5}>
                                    Escrow deal creation and trusted counterparty features are active.
                                </Text>
                            </Box>
                        ) : user?.verification_status === 'PENDING' ? (
                            <Button
                                w="100%"
                                size="sm"
                                borderRadius="xl"
                                bg="#FEF3C7"
                                color="#B45309"
                                disabled
                                cursor="not-allowed"
                                fontWeight="700"
                            >
                                <ClockIcon size={15} color="#B45309" />
                                <Text as="span" ml={1.5}>Pending Administrator Review</Text>
                            </Button>
                        ) : (
                            <Button
                                w="100%"
                                size="sm"
                                borderRadius="xl"
                                bg={user?.verification_status === 'REJECTED' ? '#DC2626' : '#1769FF'}
                                color="white"
                                _hover={{ bg: user?.verification_status === 'REJECTED' ? '#B91C1C' : '#0E56D8' }}
                                fontWeight="700"
                                onClick={openVerifyModal}
                            >
                                <ShieldCheckIcon size={16} color="white" />
                                <Text as="span" ml={1.5}>
                                    {user?.verification_status === 'REJECTED'
                                        ? 'Resubmit Profile Verification'
                                        : 'Request Profile Verification'}
                                </Text>
                            </Button>
                        )}

                        {historyItems.length > 0 && (
                            <Box mt={4} pt={4} borderTopWidth="1px" borderColor="gray.100">
                                <Text fontSize="2xs" fontWeight="800" color="gray.500" textTransform="uppercase" mb={2}>
                                    Verification History
                                </Text>
                                <VStack align="stretch" gap={2}>
                                    {historyItems.slice(0, 4).map((entry, idx) => (
                                        <Flex key={idx} justify="space-between" align="flex-start" fontSize="2xs" bg="gray.50" p={2} borderRadius="lg">
                                            <Box>
                                                <Text fontWeight="700" color="#0A1128" textTransform="capitalize">
                                                    {entry.action || entry.status}
                                                </Text>
                                                {entry.reason && (
                                                    <Text color="red.600">{entry.reason}</Text>
                                                )}
                                            </Box>
                                            <Text color="gray.500">{formatShortDate(entry.timestamp)}</Text>
                                        </Flex>
                                    ))}
                                </VStack>
                            </Box>
                        )}
                    </Box>

                    {/* Privacy Notice + Public Profile Preview Card */}
                    <Box
                        bg="linear-gradient(135deg, #0A1128 0%, #10255A 100%)"
                        color="white"
                        borderRadius="2xl"
                        p={6}
                        boxShadow="0 10px 28px rgba(10, 17, 40, 0.16)"
                    >
                        <Flex align="center" gap={2.5} mb={2.5}>
                            <LockIcon size={18} color="#34D399" />
                            <Text fontSize="md" fontWeight="800">
                                Counterparty Privacy Protection
                            </Text>
                        </Flex>
                        <Text fontSize="xs" color="whiteAlpha.800" lineHeight="1.65" mb={4}>
                            Your National ID number, date of birth, residential address, private contact details, wallet balance, and withdrawal destinations are strictly protected and never displayed on your Public Profile.
                        </Text>

                        <HStack gap={2} mb={4} flexWrap="wrap">
                            <Badge bg="whiteAlpha.200" color="white" fontSize="2xs" px={2.5} py={1} borderRadius="lg">
                                Email Public: {user?.show_email_publicly ? 'Visible' : 'Hidden'}
                            </Badge>
                            <Badge bg="whiteAlpha.200" color="white" fontSize="2xs" px={2.5} py={1} borderRadius="lg">
                                Online Status: {user?.show_online_status ? 'Shown' : 'Hidden'}
                            </Badge>
                        </HStack>

                        <VStack align="stretch" gap={2}>
                            <Button
                                size="sm"
                                bg="#1769FF"
                                color="white"
                                _hover={{ bg: '#2563EB' }}
                                borderRadius="xl"
                                fontWeight="700"
                                onClick={onSwitchToPublic}
                            >
                                <EyeIcon size={15} color="white" />
                                <Text as="span" ml={1.5}>Preview My Public Profile</Text>
                            </Button>
                            {onNavigate && (
                                <Button
                                    size="xs"
                                    variant="ghost"
                                    color="whiteAlpha.800"
                                    _hover={{ bg: 'whiteAlpha.150', color: 'white' }}
                                    onClick={() => onNavigate('Security')}
                                >
                                    Manage Password, Email, Phone & 2FA →
                                </Button>
                            )}
                        </VStack>
                    </Box>
                </VStack>
            </Grid>

            {/* Request / Resubmit Profile Verification Modal */}
            {verifyModalOpen && (
                <Box
                    position="fixed"
                    inset={0}
                    bg="blackAlpha.650"
                    zIndex={1200}
                    display="flex"
                    alignItems="center"
                    justifyContent="center"
                    p={4}
                >
                    <Box
                        bg="white"
                        borderRadius="2xl"
                        maxW="540px"
                        w="100%"
                        p={6}
                        boxShadow="2xl"
                        maxH="90vh"
                        overflowY="auto"
                    >
                        <Flex justify="space-between" align="center" mb={4}>
                            <Box>
                                <Heading size="md" color="#0A1128">
                                    {user?.verification_status === 'REJECTED'
                                        ? 'Resubmit Profile Verification'
                                        : 'Submit Profile Verification'}
                                </Heading>
                                <Text fontSize="xs" color="gray.500">
                                    All submissions are securely audited by MigratePay compliance administrators.
                                </Text>
                            </Box>
                            <Button size="xs" variant="ghost" onClick={() => setVerifyModalOpen(false)}>
                                Close
                            </Button>
                        </Flex>

                        {user?.verification_status === 'REJECTED' && user?.rejection_reason && (
                            <Box bg="#FEF2F2" borderWidth="1px" borderColor="#FECACA" borderRadius="xl" p={3} mb={4}>
                                <Text fontSize="xs" fontWeight="700" color="#991B1B">Previous Rejection Note:</Text>
                                <Text fontSize="xs" color="#B91C1C">{user.rejection_reason}</Text>
                            </Box>
                        )}

                        <form onSubmit={handleSubmitVerification}>
                            <VStack align="stretch" gap={3.5}>
                                <Box>
                                    <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>Full Legal Name *</Text>
                                    <Input
                                        size="sm"
                                        borderRadius="xl"
                                        value={verifyForm.name}
                                        onChange={(e) => setVerifyForm({ ...verifyForm, name: e.target.value })}
                                        required
                                    />
                                </Box>

                                <Grid templateColumns={{ base: '1fr', sm: '1fr 1fr' }} gap={3}>
                                    <Box>
                                        <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>Date of Birth *</Text>
                                        <MigratePayDatePicker
                                            size="sm"
                                            borderRadius="xl"
                                            placeholder="Select date of birth"
                                            maxDate={getTodayString()}
                                            clearable={false}
                                            value={verifyForm.date_of_birth}
                                            onChange={(val) => setVerifyForm({ ...verifyForm, date_of_birth: val })}
                                        />
                                    </Box>
                                    <Box>
                                        <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>Document Type *</Text>
                                        <select
                                            value={verifyForm.id_type}
                                            onChange={(e) => setVerifyForm({ ...verifyForm, id_type: e.target.value })}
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
                                </Grid>

                                <Box>
                                    <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>Government ID / NID Number *</Text>
                                    <Input
                                        size="sm"
                                        borderRadius="xl"
                                        placeholder="Enter ID number"
                                        value={verifyForm.nid_number}
                                        onChange={(e) => setVerifyForm({ ...verifyForm, nid_number: e.target.value })}
                                        required
                                    />
                                </Box>

                                <Box>
                                    <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>
                                        Upload ID Document (JPG, PNG, PDF){user?.kyc_document_path ? ' — Optional if keeping existing file' : ' *'}
                                    </Text>
                                    {user?.kyc_document_path && (
                                        <Text fontSize="2xs" color="#047857" mb={1}>
                                            Previously uploaded document is already stored safely. You may keep it or upload a new file.
                                        </Text>
                                    )}
                                    <input
                                        type="file"
                                        accept=".jpg,.jpeg,.png,.pdf"
                                        onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                                        style={{ fontSize: '12px', width: '100%' }}
                                    />
                                </Box>

                                <Box>
                                    <Text fontSize="xs" fontWeight="700" color="#0A1128" mb={1}>Note to Reviewer (Optional)</Text>
                                    <Textarea
                                        size="sm"
                                        borderRadius="xl"
                                        rows={2}
                                        placeholder="Any additional clarification for the review team..."
                                        value={verifyForm.note}
                                        onChange={(e) => setVerifyForm({ ...verifyForm, note: e.target.value })}
                                    />
                                </Box>

                                <Flex justify="flex-end" gap={2} pt={2}>
                                    <Button size="sm" variant="outline" borderRadius="xl" onClick={() => setVerifyModalOpen(false)}>
                                        Cancel
                                    </Button>
                                    <Button
                                        type="submit"
                                        size="sm"
                                        bg="#1769FF"
                                        color="white"
                                        _hover={{ bg: '#0E56D8' }}
                                        borderRadius="xl"
                                        loading={verifyLoading}
                                        fontWeight="700"
                                    >
                                        {user?.verification_status === 'REJECTED' ? 'Confirm & Resubmit' : 'Submit Verification'}
                                    </Button>
                                </Flex>
                            </VStack>
                        </form>
                    </Box>
                </Box>
            )}
        </VStack>
    );
};
