import api from './api';

export const connectApi = {
    getConversations: (params = {}) =>
        api.get('/api/connect/conversations', { params }).then((res) => res.data),

    discoverByEmail: (email) =>
        api.post('/api/connect/discover', { email }).then((res) => res.data),

    startConversation: (payload) =>
        api.post('/api/connect/conversations', payload).then((res) => res.data),

    getConversation: (conversationId, params = {}) =>
        api.get(`/api/connect/conversations/${conversationId}`, { params }).then((res) => res.data),

    sendMessage: (conversationId, formData, onUploadProgress = null) =>
        api.post(`/api/connect/conversations/${conversationId}/messages`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
            onUploadProgress: onUploadProgress || undefined,
        }).then((res) => res.data),

    markRead: (conversationId, messageId = null) =>
        api.post(`/api/connect/conversations/${conversationId}/read`, messageId ? { message_id: messageId } : {}).then((res) => res.data),

    markDelivered: (conversationId, messageIds = []) =>
        api.post(`/api/connect/conversations/${conversationId}/delivered`, { message_ids: messageIds }).then((res) => res.data),

    sendTyping: (conversationId, isTyping) =>
        api.post(`/api/connect/conversations/${conversationId}/typing`, { is_typing: Boolean(isTyping) }).then((res) => res.data),

    pingPresence: () =>
        api.post('/api/connect/presence/ping').then((res) => res.data),
};

export default connectApi;
