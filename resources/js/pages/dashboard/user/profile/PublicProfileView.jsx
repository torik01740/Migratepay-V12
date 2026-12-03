import React, { useState, useEffect, useCallback } from 'react';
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
    Spinner,
} from '@chakra-ui/react';
import { UserAvatar } from '../../../../components/common/UserAvatar';
import { userProfileApi } from '../../../../services/dashboardApi';
import {
    DEFAULT_COVER_URL,
    resolveMediaUrl,
    formatMonthYear,
    formatShortDate,
    getVerificationMeta,
    MapPinIcon,
    CalendarIcon,
    ShieldCheckIcon,
    StarIcon,
    GlobeIcon,
    GraduationCapIcon,
    AwardIcon,
    ExternalLinkIcon,
    EditPencilIcon,
} from './profileHelpers';

export const PublicProfileView = ({
    identifier = '',
    onSwitchToMyProfile,
    onGoToEdit,
}) => {
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [roleFilter, setRoleFilter] = useState('all'); // 'all' | 'buyer' | 'seller'
    const [profileData, setProfileData] = useState(null);
    const [reviews, setReviews] = useState([]);
    const [page, setPage] = useState(1);

    const fetchPublicProfile = useCallback(async (role = 'all', targetPage = 1, append = false) => {
        if (append) {
            setLoadingMore(true);
        } else {
            setLoading(true);
        }
        try {
            const res = await userProfileApi.getPublicProfile(identifier, {
                role,
                page: targetPage,
                per_page: 5,
            });
            if (res.success) {
                setProfileData(res);
                setReviews((prev) => (append ? [...prev, ...(res.reviews || [])] : (res.reviews || [])));
                setPage(targetPage);
            }
        } catch (err) {
            console.error('Failed to load public profile:', err);
        } finally {
            setLoading(false);
            setLoadingMore(false);
        }
    }, [identifier]);

    useEffect(() => {
        fetchPublicProfile(roleFilter, 1, false);
    }, [roleFilter, fetchPublicProfile]);

    if (loading && !profileData) {
        return (
            <Flex justify="center" align="center" minH="320px">
                <VStack gap={3}>
                    <Spinner size="lg" color="#1769FF" />
                    <Text fontSize="sm" color="gray.500">Loading public profile view...</Text>
                </VStack>
            </Flex>
        );
    }

    const pubUser = profileData?.user || {};
    const coverSrc = resolveMediaUrl(pubUser.cover_photo, DEFAULT_COVER_URL);
    const avatarSrc = resolveMediaUrl(pubUser.profile_photo, null);
    const displayName = pubUser.display_name || pubUser.name || 'MigratePay Counterparty';
    const verificationMeta = getVerificationMeta(pubUser.verification_status);
    const publicLocation = [pubUser.city, pubUser.country].filter(Boolean).join(', ') || pubUser.location || 'Location not specified';
    const counts = profileData?.review_counts || { all: 0, buyer: 0, seller: 0 };
    const breakdown = profileData?.rating_breakdown || { communication: 0, behavior: 0, delivery: 0, reliability: 0 };
    const hasMore = Boolean(profileData?.reviews_meta?.has_more);

    const skills = Array.isArray(pubUser.skills) ? pubUser.skills : [];
    const languages = Array.isArray(pubUser.languages) ? pubUser.languages : [];
    const education = Array.isArray(pubUser.education) ? pubUser.education : [];
    const certifications = Array.isArray(pubUser.certifications) ? pubUser.certifications : [];
    const links = Array.isArray(pubUser.professional_links) ? pubUser.professional_links : [];

    return (
        <VStack align="stretch" gap={6}>
            {/* Top Preview Banner + Switcher */}
            <Flex
                justify="space-between"
                align={{ base: 'flex-start', md: 'center' }}
                direction={{ base: 'column', md: 'row' }}
                gap={3}
                bg="#EFF6FF"
                borderWidth="1px"
                borderColor="#BFDBFE"
                borderRadius="2xl"
                px={5}
                py={3.5}
            >
                <HStack gap={2.5}>
                    <ShieldCheckIcon size={20} color="#1769FF" />
                    <Box>
                        <Text fontSize="sm" fontWeight="800" color="#0A1128">
                            Public Counterparty Profile Preview
                        </Text>
                        <Text fontSize="xs" color="#1E40AF">
                            Sensitive identity, date of birth, NID, address, wallet balance & payout nodes are hidden from visitors.
                        </Text>
                    </Box>
                </HStack>

                <Flex
                    bg="white"
                    p={1}
                    borderRadius="xl"
                    borderWidth="1px"
                    borderColor="#BFDBFE"
                    gap={1}
                >
                    <Button
                        size="xs"
                        borderRadius="lg"
                        variant="ghost"
                        color="gray.700"
                        px={3.5}
                        fontWeight="600"
                        onClick={onSwitchToMyProfile}
                    >
                        My Profile
                    </Button>
                    <Button
                        size="xs"
                        borderRadius="lg"
                        bg="#1769FF"
                        color="white"
                        px={3.5}
                        fontWeight="700"
                    >
                        Public View
                    </Button>
                </Flex>
            </Flex>

            {/* Sanitized Public Header */}
            <Box
                bg="white"
                borderRadius="2xl"
                borderWidth="1px"
                borderColor="gray.200"
                overflow="hidden"
                boxShadow="0 8px 28px rgba(10, 17, 40, 0.06)"
            >
                <Box position="relative" h={{ base: '160px', md: '205px' }} bg="#0A1128" overflow="hidden">
                    <img
                        src={coverSrc}
                        alt="Public Cover"
                        onError={(e) => {
                            if (e.currentTarget.src !== window.location.origin + DEFAULT_COVER_URL) {
                                e.currentTarget.src = DEFAULT_COVER_URL;
                            }
                        }}
                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                    <Box position="absolute" inset={0} bg="linear-gradient(180deg, rgba(10,17,40,0.08) 0%, rgba(10,17,40,0.6) 100%)" />
                </Box>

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
                                {pubUser.show_online_status && (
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
                            </Box>
                            <Box>
                                <HStack gap={2.5} flexWrap="wrap" mb={1}>
                                    <Heading fontSize={{ base: 'xl', md: '2xl' }} fontWeight="800" color="#0A1128">
                                        {displayName}
                                    </Heading>
                                    {pubUser.verification_status === 'VERIFIED' ? (
                                        <Badge bg="#ECFDF5" color="#047857" borderWidth="1px" borderColor="#A7F3D0" borderRadius="full" px={2.5} py={0.5} fontSize="xs" fontWeight="700">
                                            Verified Counterparty
                                        </Badge>
                                    ) : (
                                        <Badge bg={verificationMeta.bg} color={verificationMeta.color} borderRadius="full" px={2.5} py={0.5} fontSize="xs" fontWeight="700">
                                            {verificationMeta.shortLabel}
                                        </Badge>
                                    )}
                                </HStack>

                                <HStack gap={3} flexWrap="wrap" fontSize="xs" color="gray.600" fontWeight="600">
                                    <Text color="#1769FF" fontWeight="700">@{pubUser.username || 'member'}</Text>
                                    <HStack gap={1}>
                                        <MapPinIcon size={13} color="#64748B" />
                                        <Text>{publicLocation}</Text>
                                    </HStack>
                                    <HStack gap={1}>
                                        <CalendarIcon size={13} color="#64748B" />
                                        <Text>Member since {formatMonthYear(pubUser.created_at)}</Text>
                                    </HStack>
                                    {pubUser.show_email_publicly && pubUser.email && (
                                        <Text color="gray.700">{pubUser.email}</Text>
                                    )}
                                </HStack>
                            </Box>
                        </Flex>

                        {onGoToEdit && (
                            <Button
                                size="xs"
                                variant="outline"
                                borderRadius="xl"
                                onClick={() => onGoToEdit('professional')}
                            >
                                <EditPencilIcon size={13} />
                                <Text as="span" ml={1.5}>Edit Public Bio & Skills</Text>
                            </Button>
                        )}
                    </Flex>

                    {pubUser.headline && (
                        <Text mt={4} fontSize="sm" fontWeight="600" color="#0A1128">
                            {pubUser.headline}
                        </Text>
                    )}
                </Box>
            </Box>

            {/* 4 Marketplace Trust Stat Cards */}
            <Grid templateColumns={{ base: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }} gap={4}>
                {[
                    {
                        label: 'Deals Completed',
                        value: String(profileData?.completed_deals_count ?? 0),
                        sub: 'Settled escrow contracts',
                        accent: '#1769FF',
                        bg: '#EFF6FF',
                    },
                    {
                        label: 'Overall Rating',
                        value: profileData?.overall_rating !== null && profileData?.overall_rating !== undefined
                            ? `${profileData.overall_rating} / 5.0`
                            : 'No ratings yet',
                        sub: 'Verified deal feedback',
                        accent: '#F59E0B',
                        bg: '#FFFBEB',
                    },
                    {
                        label: 'Total Reviews',
                        value: String(profileData?.total_reviews ?? 0),
                        sub: 'Buyer & seller combined',
                        accent: '#10B981',
                        bg: '#ECFDF5',
                    },
                    {
                        label: 'Response Rate',
                        value: profileData?.response_rate !== null && profileData?.response_rate !== undefined
                            ? `${profileData.response_rate}%`
                            : 'No data yet',
                        sub: 'Counterparty responsiveness',
                        accent: '#6366F1',
                        bg: '#EEF2FF',
                    },
                ].map((stat) => (
                    <Box
                        key={stat.label}
                        bg="white"
                        borderRadius="2xl"
                        borderWidth="1px"
                        borderColor="gray.200"
                        p={4}
                        boxShadow="0 4px 12px rgba(10, 17, 40, 0.03)"
                    >
                        <Text fontSize="2xs" fontWeight="800" color="gray.500" textTransform="uppercase" letterSpacing="0.05em" mb={1}>
                            {stat.label}
                        </Text>
                        <Text fontSize={{ base: 'lg', md: 'xl' }} fontWeight="800" color="#0A1128">
                            {stat.value}
                        </Text>
                        <Text fontSize="2xs" color="gray.500" mt={0.5}>
                            {stat.sub}
                        </Text>
                    </Box>
                ))}
            </Grid>

            {/* About / Credentials + Rating Breakdown */}
            <Grid templateColumns={{ base: '1fr', lg: '1.2fr 0.8fr' }} gap={6} alignItems="start">
                <VStack align="stretch" gap={6}>
                    {/* Title & Bio */}
                    <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="gray.200" p={6}>
                        <Heading fontSize="md" fontWeight="800" color="#0A1128" mb={3}>
                            About {displayName}
                        </Heading>
                        {pubUser.headline && (
                            <Box mb={3} pb={2.5} borderBottomWidth="1px" borderColor="gray.100">
                                <Text fontSize="2xs" fontWeight="700" color="gray.500" textTransform="uppercase" letterSpacing="0.04em" mb={0.5}>
                                    Professional Title
                                </Text>
                                <Text fontSize="sm" fontWeight="800" color="#1D4ED8">
                                    {pubUser.headline}
                                </Text>
                            </Box>
                        )}
                        <Box>
                            {pubUser.headline && (
                                <Text fontSize="2xs" fontWeight="700" color="gray.500" textTransform="uppercase" letterSpacing="0.04em" mb={1}>
                                    Description
                                </Text>
                            )}
                            <Text fontSize="sm" color={pubUser.bio ? 'gray.700' : 'gray.400'} lineHeight="1.7" whiteSpace="pre-line">
                                {pubUser.bio || 'No professional bio added yet.'}
                            </Text>
                        </Box>
                    </Box>

                    {/* Skills & Languages */}
                    <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="gray.200" p={6}>
                        <Heading fontSize="md" fontWeight="800" color="#0A1128" mb={4}>
                            Skills & Languages
                        </Heading>
                        <VStack align="stretch" gap={4}>
                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="gray.500" mb={2} textTransform="uppercase">
                                    Core Skills
                                </Text>
                                {skills.length > 0 ? (
                                    <Flex gap={2} flexWrap="wrap">
                                        {skills.map((s) => (
                                            <Badge key={s} bg="#EFF6FF" color="#1D4ED8" px={3} py={1} borderRadius="full" fontSize="xs" fontWeight="700">
                                                {s}
                                            </Badge>
                                        ))}
                                    </Flex>
                                ) : (
                                    <Text fontSize="xs" color="gray.400">No skills listed yet.</Text>
                                )}
                            </Box>

                            <Box>
                                <Text fontSize="xs" fontWeight="700" color="gray.500" mb={2} textTransform="uppercase">
                                    Languages
                                </Text>
                                {languages.length > 0 ? (
                                    <Flex gap={2} flexWrap="wrap">
                                        {languages.map((lang, idx) => (
                                            <Badge key={idx} bg="#F1F5F9" color="#0A1128" px={3} py={1} borderRadius="lg" fontSize="xs" fontWeight="600">
                                                {lang.name || lang} {lang.proficiency ? `(${lang.proficiency})` : ''}
                                            </Badge>
                                        ))}
                                    </Flex>
                                ) : (
                                    <Text fontSize="xs" color="gray.400">No languages listed yet.</Text>
                                )}
                            </Box>
                        </VStack>
                    </Box>

                    {/* Education & Certifications */}
                    <Grid templateColumns={{ base: '1fr', md: '1fr 1fr' }} gap={5}>
                        <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="gray.200" p={5}>
                            <HStack gap={2} mb={3}>
                                <GraduationCapIcon size={18} color="#1769FF" />
                                <Heading fontSize="sm" fontWeight="800" color="#0A1128">Education</Heading>
                            </HStack>
                            {education.length > 0 ? (
                                <VStack align="stretch" gap={3}>
                                    {education.map((edu, idx) => (
                                        <Box key={edu.id || idx} p={3} bg="#F8FAFC" borderRadius="xl" borderWidth="1px" borderColor="gray.100">
                                            <Text fontSize="xs" fontWeight="800" color="#0A1128">{edu.degree || edu.institution}</Text>
                                            <Text fontSize="xs" color="gray.600">{edu.institution}{edu.field_of_study ? ` • ${edu.field_of_study}` : ''}</Text>
                                            {(edu.start_year || edu.end_year) && (
                                                <Text fontSize="2xs" color="gray.500" mt={0.5}>{edu.start_year || '—'} – {edu.end_year || 'Present'}</Text>
                                            )}
                                        </Box>
                                    ))}
                                </VStack>
                            ) : (
                                <Text fontSize="xs" color="gray.400">No education entries added yet.</Text>
                            )}
                        </Box>

                        <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="gray.200" p={5}>
                            <HStack gap={2} mb={3}>
                                <AwardIcon size={18} color="#10B981" />
                                <Heading fontSize="sm" fontWeight="800" color="#0A1128">Certifications</Heading>
                            </HStack>
                            {certifications.length > 0 ? (
                                <VStack align="stretch" gap={3}>
                                    {certifications.map((cert, idx) => (
                                        <Box key={cert.id || idx} p={3} bg="#F8FAFC" borderRadius="xl" borderWidth="1px" borderColor="gray.100">
                                            <Text fontSize="xs" fontWeight="800" color="#0A1128">{cert.title}</Text>
                                            <Text fontSize="xs" color="gray.600">{cert.issuer}{cert.issue_year ? ` • ${cert.issue_year}` : ''}</Text>
                                            {cert.credential_id && (
                                                <Text fontSize="2xs" fontFamily="mono" color="gray.500">ID: {cert.credential_id}</Text>
                                            )}
                                        </Box>
                                    ))}
                                </VStack>
                            ) : (
                                <Text fontSize="xs" color="gray.400">No certifications added yet.</Text>
                            )}
                        </Box>
                    </Grid>

                    {/* Professional Links */}
                    {links.length > 0 && (
                        <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="gray.200" p={5}>
                            <HStack gap={2} mb={3}>
                                <GlobeIcon size={18} color="#1769FF" />
                                <Heading fontSize="sm" fontWeight="800" color="#0A1128">Professional Links</Heading>
                            </HStack>
                            <Flex gap={2.5} flexWrap="wrap">
                                {links.map((link, idx) => (
                                    <Button
                                        key={link.id || idx}
                                        as="a"
                                        href={link.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        size="xs"
                                        variant="outline"
                                        borderRadius="xl"
                                        color="#0A1128"
                                    >
                                        <Text as="span" mr={1.5}>{link.platform || 'Link'}</Text>
                                        <ExternalLinkIcon size={12} color="#1769FF" />
                                    </Button>
                                ))}
                            </Flex>
                        </Box>
                    )}
                </VStack>

                {/* Right Column: Rating Breakdown */}
                <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="gray.200" p={6}>
                    <Heading fontSize="md" fontWeight="800" color="#0A1128" mb={1}>
                        Rating Breakdown
                    </Heading>
                    <Text fontSize="xs" color="gray.500" mb={4}>
                        Category averages from verified counterparties across completed deals.
                    </Text>

                    <VStack align="stretch" gap={4}>
                        {[
                            { key: 'communication', label: 'Communication' },
                            { key: 'behavior', label: 'Behavior' },
                            { key: 'delivery', label: 'Delivery' },
                            { key: 'reliability', label: 'Reliability' },
                        ].map((cat) => {
                            const val = Number(breakdown[cat.key] || 0);
                            const pct = Math.min(100, Math.round((val / 5) * 100));
                            return (
                                <Box key={cat.key}>
                                    <Flex justify="space-between" fontSize="xs" fontWeight="700" mb={1}>
                                        <Text color="#0A1128">{cat.label}</Text>
                                        <HStack gap={1}>
                                            <StarIcon size={13} color="#F59E0B" />
                                            <Text color="#0A1128">{counts.all > 0 ? val.toFixed(1) : '0.0'}</Text>
                                        </HStack>
                                    </Flex>
                                    <Box h="8px" bg="#E2E8F0" borderRadius="full" overflow="hidden">
                                        <Box
                                            h="100%"
                                            w={`${pct}%`}
                                            bg="linear-gradient(90deg, #1769FF 0%, #10B981 100%)"
                                            borderRadius="full"
                                        />
                                    </Box>
                                </Box>
                            );
                        })}
                    </VStack>
                </Box>
            </Grid>

            {/* Reviews Section with 3 Mandatory Role Filter Buttons */}
            <Box bg="white" borderRadius="2xl" borderWidth="1px" borderColor="gray.200" p={6}>
                <Flex
                    justify="space-between"
                    align={{ base: 'flex-start', md: 'center' }}
                    direction={{ base: 'column', md: 'row' }}
                    gap={4}
                    mb={5}
                >
                    <Box>
                        <Heading fontSize="md" fontWeight="800" color="#0A1128">
                            Reviews
                        </Heading>
                        <Text fontSize="xs" color="gray.500">
                            Filter feedback based on whether {displayName} acted as Buyer or Seller in each deal.
                        </Text>
                    </Box>

                    {/* Mandatory 3-Button Filter Bar */}
                    <HStack gap={2} flexWrap="wrap">
                        {[
                            { id: 'all', label: `All Reviews (${counts.all})` },
                            { id: 'buyer', label: `As Buyer (${counts.buyer})` },
                            { id: 'seller', label: `As Seller (${counts.seller})` },
                        ].map((btn) => {
                            const active = roleFilter === btn.id;
                            return (
                                <Button
                                    key={btn.id}
                                    size="xs"
                                    borderRadius="xl"
                                    px={3.5}
                                    fontWeight="700"
                                    bg={active ? '#0A1128' : '#F1F5F9'}
                                    color={active ? 'white' : '#0A1128'}
                                    _hover={{ bg: active ? '#0A1128' : '#E2E8F0' }}
                                    onClick={() => setRoleFilter(btn.id)}
                                >
                                    {btn.label}
                                </Button>
                            );
                        })}
                    </HStack>
                </Flex>

                {reviews.length === 0 ? (
                    <Box textAlign="center" py={10} bg="#F8FAFC" borderRadius="2xl" borderWidth="1px" borderColor="gray.100">
                        <Text fontSize="sm" fontWeight="700" color="#0A1128" mb={1}>
                            {roleFilter === 'buyer'
                                ? 'No reviews as Buyer yet'
                                : roleFilter === 'seller'
                                    ? 'No reviews as Seller yet'
                                    : 'No reviews yet'}
                        </Text>
                        <Text fontSize="xs" color="gray.500">
                            Completed escrow transactions with ratings will appear here automatically.
                        </Text>
                    </Box>
                ) : (
                    <VStack align="stretch" gap={4}>
                        {reviews.map((rev) => (
                            <Box
                                key={rev.id}
                                p={4}
                                borderRadius="xl"
                                borderWidth="1px"
                                borderColor="gray.200"
                                bg="#F8FAFC"
                            >
                                <Flex justify="space-between" align="flex-start" gap={3} flexWrap="wrap" mb={2.5}>
                                    <HStack gap={3}>
                                        <UserAvatar
                                            name={rev.reviewer?.name || 'Reviewer'}
                                            src={resolveMediaUrl(rev.reviewer?.profile_photo, null)}
                                            size="sm"
                                            isVerified={rev.reviewer?.verification_status === 'VERIFIED'}
                                        />
                                        <Box>
                                            <HStack gap={2} flexWrap="wrap">
                                                <Text fontSize="xs" fontWeight="800" color="#0A1128">
                                                    {rev.reviewer?.name || 'Escrow Counterparty'}
                                                </Text>
                                                <Badge
                                                    bg={rev.profile_owner_role === 'buyer' ? '#EFF6FF' : '#ECFDF5'}
                                                    color={rev.profile_owner_role === 'buyer' ? '#1D4ED8' : '#047857'}
                                                    fontSize="2xs"
                                                    px={2}
                                                    py={0.5}
                                                    borderRadius="full"
                                                >
                                                    {rev.profile_owner_role === 'buyer' ? 'As Buyer' : 'As Seller'}
                                                </Badge>
                                            </HStack>
                                            <Text fontSize="2xs" color="gray.500">
                                                {rev.deal_title ? `${rev.deal_title} (${rev.deal_code || ''}) • ` : ''}
                                                {formatShortDate(rev.created_at)}
                                            </Text>
                                        </Box>
                                    </HStack>

                                    <HStack gap={1} bg="white" px={2.5} py={1} borderRadius="lg" borderWidth="1px" borderColor="gray.200">
                                        <StarIcon size={14} color="#F59E0B" />
                                        <Text fontSize="xs" fontWeight="800" color="#0A1128">
                                            {Number(rev.overall_rating || 0).toFixed(1)}
                                        </Text>
                                    </HStack>
                                </Flex>

                                {rev.comment && (
                                    <Text fontSize="xs" color="gray.700" lineHeight="1.6" mb={3}>
                                        {rev.comment}
                                    </Text>
                                )}

                                <HStack gap={3} flexWrap="wrap" fontSize="2xs" color="gray.600" fontWeight="600">
                                    <Text>Communication: <strong>{rev.communication}/5</strong></Text>
                                    <Text>Behavior: <strong>{rev.behavior}/5</strong></Text>
                                    <Text>Delivery: <strong>{rev.delivery}/5</strong></Text>
                                    <Text>Reliability: <strong>{rev.reliability}/5</strong></Text>
                                </HStack>
                            </Box>
                        ))}

                        {hasMore && (
                            <Flex justify="center" pt={2}>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    borderRadius="xl"
                                    loading={loadingMore}
                                    onClick={() => fetchPublicProfile(roleFilter, page + 1, true)}
                                >
                                    Load More Reviews
                                </Button>
                            </Flex>
                        )}
                    </VStack>
                )}
            </Box>
        </VStack>
    );
};
