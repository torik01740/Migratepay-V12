import React, { useState } from 'react';
import { Box, Flex, HStack, VStack, Text, Badge, Button } from '@chakra-ui/react';
import {
    CheckIcon,
    DoubleCheckIcon,
    ClockIcon,
    AlertCircleIcon,
    FileIcon,
    DownloadIcon,
    SecurityIcon,
} from '../common/Icons';

const formatFileSize = (bytes) => {
    if (!bytes || bytes < 1024) return `${bytes || 0} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const formatTime = (iso) => {
    if (!iso) return '';
    try {
        return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
        return '';
    }
};

export const MessageBubble = ({
    message,
    currentUserId,
    otherLastReadMessageId = 0,
    onRetry,
    onImagePreview,
}) => {
    const isAdminNotice = message.type === 'admin_notice';
    const isSystem = message.type === 'system';
    const isMine = !isAdminNotice && !isSystem && message.sender_id === currentUserId;

    if (isAdminNotice) {
        const adminName = message.metadata?.admin_name || message.sender?.name || 'Platform Administrator';
        const adminRole = message.metadata?.admin_role || message.sender?.role || 'admin';
        return (
            <Flex justify="center" my={2}>
                <Box
                    maxW="86%"
                    bg="#FFFBEB"
                    borderWidth="1px"
                    borderColor="#F59E0B"
                    borderRadius="xl"
                    px={4}
                    py={3}
                    shadow="xs"
                >
                    <HStack gap={2} mb={1}>
                        <SecurityIcon size={14} color="#B45309" />
                        <Text fontSize="2xs" fontWeight="800" color="#92400E" textTransform="uppercase" letterSpacing="0.04em">
                            Official Administrator Notice • {adminName} ({adminRole})
                        </Text>
                    </HStack>
                    <Text fontSize="xs" color="#451A03" whiteSpace="pre-wrap" wordBreak="break-word" lineHeight="1.5">
                        {message.body}
                    </Text>
                    <Text fontSize="3xs" color="#92400E" mt={1.5} textAlign="right">
                        {formatTime(message.created_at)}
                    </Text>
                </Box>
            </Flex>
        );
    }

    if (isSystem) {
        return (
            <Flex justify="center" my={1.5}>
                <Badge bg="#E2E8F0" color="#475569" fontSize="2xs" px={3} py={1} borderRadius="full" fontWeight="600">
                    {message.body}
                </Badge>
            </Flex>
        );
    }

    // Truthful delivery/read state (only derived from server-confirmed fields)
    const renderStatusIndicator = () => {
        if (!isMine) return null;

        if (message._localStatus === 'sending') {
            return (
                <HStack gap={1} color="whiteAlpha.800">
                    <ClockIcon size={11} />
                    <Text fontSize="3xs">Sending</Text>
                </HStack>
            );
        }

        if (message._localStatus === 'failed') {
            return (
                <HStack gap={1} color="#FCA5A5">
                    <AlertCircleIcon size={11} />
                    <Text
                        as="button"
                        type="button"
                        fontSize="3xs"
                        fontWeight="700"
                        textDecoration="underline"
                        cursor="pointer"
                        onClick={() => onRetry?.(message)}
                    >
                        Failed • Retry
                    </Text>
                </HStack>
            );
        }

        const isRead = Boolean(message.read_at) || (otherLastReadMessageId && message.id <= otherLastReadMessageId);
        const isDelivered = Boolean(message.delivered_at) || isRead;

        if (isRead) {
            return (
                <HStack gap={1} color="#60A5FA" title={`Read ${message.read_at ? formatTime(message.read_at) : ''}`}>
                    <DoubleCheckIcon size={12} color="#60A5FA" />
                    <Text fontSize="3xs" fontWeight="600">Read</Text>
                </HStack>
            );
        }

        if (isDelivered) {
            return (
                <HStack gap={1} color="whiteAlpha.800" title="Delivered">
                    <DoubleCheckIcon size={12} />
                    <Text fontSize="3xs">Delivered</Text>
                </HStack>
            );
        }

        return (
            <HStack gap={1} color="whiteAlpha.700" title="Sent">
                <CheckIcon size={11} />
                <Text fontSize="3xs">Sent</Text>
            </HStack>
        );
    };

    const attachments = Array.isArray(message.attachments) ? message.attachments : [];

    return (
        <Flex justify={isMine ? 'flex-end' : 'flex-start'} w="100%">
            <Box
                maxW={{ base: '85%', sm: '74%', lg: '66%' }}
                bg={isMine ? '#002147' : 'white'}
                color={isMine ? 'white' : '#0A1128'}
                px={3.5}
                py={2.5}
                borderRadius={isMine ? '18px 18px 4px 18px' : '18px 18px 18px 4px'}
                borderWidth={isMine ? '0px' : '1px'}
                borderColor="#E2E8F0"
                boxShadow={isMine ? '0 2px 6px rgba(0, 33, 71, 0.14)' : '0 1px 3px rgba(15, 23, 42, 0.05)'}
                opacity={message._localStatus === 'sending' ? 0.8 : 1}
            >
                {/* Attachments */}
                {attachments.length > 0 && (
                    <VStack gap={2} align="stretch" mb={message.body ? 2 : 0}>
                        {attachments.map((att, idx) =>
                            att.is_image && att.preview_url ? (
                                <Box
                                    key={att.id || idx}
                                    borderRadius="lg"
                                    overflow="hidden"
                                    borderWidth="1px"
                                    borderColor={isMine ? 'whiteAlpha.200' : '#E2E8F0'}
                                    position="relative"
                                    bg={isMine ? '#0A1128' : '#F8FAFC'}
                                >
                                    <img
                                        src={att.preview_url}
                                        alt={att.original_name}
                                        style={{
                                            maxWidth: '260px',
                                            maxHeight: '200px',
                                            width: '100%',
                                            objectFit: 'cover',
                                            display: 'block',
                                            cursor: 'pointer',
                                        }}
                                        onClick={() => onImagePreview?.(att)}
                                    />
                                    <Flex
                                        px={2.5}
                                        py={1.5}
                                        align="center"
                                        justify="space-between"
                                        gap={2}
                                        bg={isMine ? 'rgba(10,17,40,0.85)' : 'white'}
                                    >
                                        <Text fontSize="2xs" truncate maxW="170px">
                                            {att.original_name}
                                        </Text>
                                        <a
                                            href={att.download_url}
                                            download={att.original_name}
                                            style={{
                                                color: isMine ? '#93C5FD' : '#1769FF',
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                            }}
                                            title="Download image"
                                        >
                                            <DownloadIcon size={13} />
                                        </a>
                                    </Flex>
                                </Box>
                            ) : (
                                <Flex
                                    key={att.id || idx}
                                    align="center"
                                    gap={2.5}
                                    p={2.5}
                                    borderRadius="lg"
                                    bg={isMine ? 'whiteAlpha.100' : '#F8FAFC'}
                                    borderWidth="1px"
                                    borderColor={isMine ? 'whiteAlpha.200' : '#E2E8F0'}
                                >
                                    <Flex
                                        w={8}
                                        h={8}
                                        borderRadius="md"
                                        bg={isMine ? 'whiteAlpha.200' : '#EEF6FF'}
                                        color={isMine ? 'white' : '#1769FF'}
                                        align="center"
                                        justify="center"
                                        flexShrink={0}
                                    >
                                        <FileIcon size={16} />
                                    </Flex>
                                    <Box flex={1} minW={0}>
                                        <Text fontSize="xs" fontWeight="600" truncate>
                                            {att.original_name}
                                        </Text>
                                        <Text fontSize="3xs" opacity={0.75}>
                                            {formatFileSize(att.file_size)}
                                        </Text>
                                    </Box>
                                    {att.download_url && (
                                        <a
                                            href={att.download_url}
                                            download={att.original_name}
                                            style={{
                                                padding: '6px',
                                                borderRadius: '8px',
                                                color: isMine ? '#FFFFFF' : '#1769FF',
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                            }}
                                            title="Download file"
                                        >
                                            <DownloadIcon size={15} />
                                        </a>
                                    )}
                                </Flex>
                            )
                        )}
                    </VStack>
                )}

                {/* Message Text */}
                {message.body && (
                    <Text
                        fontSize="13.5px"
                        lineHeight="1.5"
                        whiteSpace="pre-wrap"
                        wordBreak="break-word"
                    >
                        {message.body}
                    </Text>
                )}

                {/* Timestamp + Status */}
                <HStack justify="flex-end" gap={2} mt={1.5}>
                    <Text
                        fontSize="3xs"
                        color={isMine ? 'whiteAlpha.700' : '#94A3B8'}
                    >
                        {formatTime(message.created_at)}
                    </Text>
                    {renderStatusIndicator()}
                </HStack>
            </Box>
        </Flex>
    );
};

export default MessageBubble;
