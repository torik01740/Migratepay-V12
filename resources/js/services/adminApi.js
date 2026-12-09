import api from './api';

export const adminApi = {
    // 1. User Management, Profile Workspace & Authoritative KYC Verification
    async getUsers(params = {}) {
        const response = await api.get('/api/admin/users', { params });
        return response.data;
    },
    async getUserDetail(userId) {
        const response = await api.get(`/api/admin/users/${userId}`);
        return response.data;
    },
    async updateUserProfile(userId, payload) {
        const response = await api.put(`/api/admin/users/${userId}`, payload);
        return response.data;
    },
    async updateUserStatus(userId, status, reason = '') {
        const response = await api.put(`/api/admin/users/${userId}/status`, { status, reason });
        return response.data;
    },
    async updateUserVerification(userId, verificationStatus, note = '', decisionMessage = '') {
        const response = await api.put(`/api/admin/users/${userId}/verification`, {
            verification_status: verificationStatus,
            rejection_reason: note,
            decision_message: decisionMessage || undefined,
        });
        return response.data;
    },
    async walletAdjustment(userId, payload) {
        const response = await api.post(`/api/admin/users/${userId}/wallet-adjustment`, payload);
        return response.data;
    },
    async addUserNote(userId, note) {
        const response = await api.post(`/api/admin/users/${userId}/notes`, { note });
        return response.data;
    },
    async bulkUsersAction(payload) {
        const response = await api.post('/api/admin/users/bulk', payload);
        return response.data;
    },
    exportUsersCsv(ids = []) {
        const q = ids.length ? `?ids=${ids.join(',')}` : '';
        window.open(`/api/admin/users/export${q}`, '_blank', 'noopener,noreferrer');
    },

    // 2. Deposits Management
    async getDeposits(paramsOrStatus = '') {
        const params = typeof paramsOrStatus === 'string'
            ? (paramsOrStatus ? { status: paramsOrStatus } : {})
            : (paramsOrStatus || {});
        const response = await api.get('/api/admin/deposits', { params });
        return response.data;
    },
    async getDepositDetail(depositId) {
        const response = await api.get(`/api/admin/deposits/${depositId}`);
        return response.data;
    },
    async approveDeposit(depositId, adminNote = '', decisionMessage = '') {
        const response = await api.post(`/api/admin/deposits/${depositId}/approve`, {
            admin_note: adminNote,
            decision_message: decisionMessage || undefined,
        });
        return response.data;
    },
    async rejectDeposit(depositId, adminNote = '', decisionMessage = '') {
        const response = await api.post(`/api/admin/deposits/${depositId}/reject`, {
            admin_note: adminNote,
            decision_message: decisionMessage || undefined,
        });
        return response.data;
    },
    async markDepositRead(depositId) {
        const response = await api.post(`/api/admin/deposits/${depositId}/read`);
        return response.data;
    },

    // 3. Withdrawals Management
    async getWithdrawals(paramsOrStatus = '') {
        const params = typeof paramsOrStatus === 'string'
            ? (paramsOrStatus ? { status: paramsOrStatus } : {})
            : (paramsOrStatus || {});
        const response = await api.get('/api/admin/withdrawals', { params });
        return response.data;
    },
    async getWithdrawalDetail(withdrawalId, reveal = false) {
        const response = await api.get(`/api/admin/withdrawals/${withdrawalId}`, {
            params: reveal ? { reveal: 1 } : {},
        });
        return response.data;
    },
    async approveWithdrawal(withdrawalId, adminNote = '', decisionMessage = '') {
        const response = await api.post(`/api/admin/withdrawals/${withdrawalId}/approve`, {
            admin_note: adminNote,
            decision_message: decisionMessage || undefined,
        });
        return response.data;
    },
    async processWithdrawal(withdrawalId, payload = {}) {
        const response = await api.post(`/api/admin/withdrawals/${withdrawalId}/process`, payload);
        return response.data;
    },
    async completeWithdrawal(withdrawalId, payload = {}) {
        const response = await api.post(`/api/admin/withdrawals/${withdrawalId}/complete`, payload);
        return response.data;
    },
    async rejectWithdrawal(withdrawalId, adminNote = '', decisionMessage = '') {
        const response = await api.post(`/api/admin/withdrawals/${withdrawalId}/reject`, {
            admin_note: adminNote,
            decision_message: decisionMessage || undefined,
        });
        return response.data;
    },
    async failWithdrawal(withdrawalId, adminNote = '', decisionMessage = '') {
        const response = await api.post(`/api/admin/withdrawals/${withdrawalId}/fail`, {
            admin_note: adminNote,
            decision_message: decisionMessage || undefined,
        });
        return response.data;
    },

    // 4. Deals, Projects & Escrow Disbursal
    async getDeals(status = '') {
        const response = await api.get('/api/admin/deals', {
            params: status ? { status } : {},
        });
        return response.data;
    },
    async getProjects(params = {}) {
        const response = await api.get('/api/admin/projects', { params });
        return response.data;
    },
    async getProjectDetail(projectId) {
        const response = await api.get(`/api/admin/projects/${projectId}`);
        return response.data;
    },
    async interveneProject(projectId, message, reason = '') {
        const response = await api.post(`/api/admin/projects/${projectId}/intervene`, {
            message,
            reason: reason || undefined,
        });
        return response.data;
    },
    async approveDealFunds(dealId) {
        const response = await api.post(`/api/admin/deals/${dealId}/approve-funds`);
        return response.data;
    },

    // 5. Disputes & Deals Management + Individual Dispute Workspace
    async getReports(status = '') {
        const response = await api.get('/api/admin/reports', {
            params: status ? { status } : {},
        });
        return response.data;
    },
    async resolveReport(reportId, resolutionNote) {
        const response = await api.post(`/api/admin/reports/${reportId}/resolve`, {
            resolution_note: resolutionNote,
        });
        return response.data;
    },
    async getDisputes(params = {}) {
        const response = await api.get('/api/admin/disputes', { params });
        return response.data;
    },
    async getDisputeWorkspace(id, by = 'report') {
        const response = await api.get(`/api/admin/disputes/${id}`, {
            params: by === 'deal' ? { by: 'deal' } : {},
        });
        return response.data;
    },
    async postDisputeMessage(reportId, formData) {
        const response = await api.post(`/api/admin/disputes/${reportId}/message`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
        });
        return response.data;
    },
    async updateDisputeStatus(reportId, status, note = '') {
        const response = await api.post(`/api/admin/disputes/${reportId}/status`, { status, note });
        return response.data;
    },
    async assignDisputeStaff(reportId, assignedTo = null) {
        const response = await api.post(`/api/admin/disputes/${reportId}/assign`, { assigned_to: assignedTo });
        return response.data;
    },
    async updateDisputePriority(reportId, priority) {
        const response = await api.post(`/api/admin/disputes/${reportId}/priority`, { priority });
        return response.data;
    },
    async requestDisputeEvidence(reportId, target, message) {
        const response = await api.post(`/api/admin/disputes/${reportId}/request-evidence`, { target, message });
        return response.data;
    },
    async resolveDisputeFinancial(reportId, decision, resolutionNote) {
        const response = await api.post(`/api/admin/disputes/${reportId}/resolve`, {
            decision,
            resolution_note: resolutionNote,
        });
        return response.data;
    },

    // 6. Payment Vault Configuration & Analytics
    async getGatewaySettings() {
        const response = await api.get('/api/admin/payment-gateways');
        return response.data;
    },
    async createPaymentGateway(payload) {
        const response = await api.post('/api/admin/payment-gateways', payload);
        return response.data;
    },
    async updateGatewaySettings(gatewayIdOrSlug, settings) {
        const response = await api.put(`/api/admin/payment-gateways/${gatewayIdOrSlug}`, settings);
        return response.data;
    },
    async duplicatePaymentGateway(id) {
        const response = await api.post(`/api/admin/payment-gateways/${id}/duplicate`);
        return response.data;
    },
    async togglePaymentGatewayStatus(id, status, maintenanceMessage = '') {
        const response = await api.post(`/api/admin/payment-gateways/${id}/toggle`, {
            status,
            maintenance_message: maintenanceMessage || undefined,
        });
        return response.data;
    },
    async testPaymentGatewayConnection(id) {
        const response = await api.post(`/api/admin/payment-gateways/${id}/test-connection`);
        return response.data;
    },
    async deletePaymentGateway(id) {
        const response = await api.delete(`/api/admin/payment-gateways/${id}`);
        return response.data;
    },
    async uploadGatewayAsset(formData) {
        const response = await api.post('/api/admin/payment-gateways/upload-asset', formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
        });
        return response.data;
    },
    async getGatewayTransactions(params = {}) {
        const response = await api.get('/api/admin/payment-gateways/transactions', { params });
        return response.data;
    },

    // 6b. Master Financial Control Center, Reconciliation, Expenses & Exports
    async getFinancialOverview(params = {}) {
        const response = await api.get('/api/admin/financial/overview', { params });
        return response.data;
    },
    async getFinancialTransactions(params = {}) {
        const response = await api.get('/api/admin/financial/transactions', { params });
        return response.data;
    },
    async getFinancialTransactionDetail(id) {
        const response = await api.get(`/api/admin/financial/transactions/${id}`);
        return response.data;
    },
    async getFinancialReconciliation(params = {}) {
        const response = await api.get('/api/admin/financial/reconciliation', { params });
        return response.data;
    },
    async getExpenses(params = {}) {
        const response = await api.get('/api/admin/financial/expenses', { params });
        return response.data;
    },
    async createExpense(formData) {
        const response = await api.post('/api/admin/financial/expenses', formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
        });
        return response.data;
    },
    async updateExpense(id, formData) {
        const response = await api.post(`/api/admin/financial/expenses/${id}`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
        });
        return response.data;
    },
    async reverseExpense(id, reason) {
        const response = await api.post(`/api/admin/financial/expenses/${id}/reverse`, { reason });
        return response.data;
    },
    async downloadFinancialPdf(params = {}) {
        return api.get('/api/admin/financial/export/pdf', { params, responseType: 'blob' });
    },
    async downloadFinancialExcel(params = {}) {
        return api.get('/api/admin/financial/export/excel', { params, responseType: 'blob' });
    },

    // 7. Support Tickets Desk
    async getTickets() {
        const response = await api.get('/api/support-tickets');
        return response.data;
    },
    async getSupportQueue(params = {}) {
        const response = await api.get('/api/admin/support-tickets', { params });
        return response.data;
    },
    async createAdminTicket(formData) {
        const response = await api.post('/api/admin/support-tickets', formData, {
            headers: formData instanceof FormData ? { 'Content-Type': 'multipart/form-data' } : undefined,
        });
        return response.data;
    },
    async replyTicket(ticketId, formData) {
        const response = await api.post(`/api/admin/support-tickets/${ticketId}/reply`, formData, {
            headers: formData instanceof FormData ? { 'Content-Type': 'multipart/form-data' } : undefined,
        });
        return response.data;
    },
    async updateTicketStatus(ticketId, status, note = '') {
        const response = await api.post(`/api/admin/support-tickets/${ticketId}/status`, { status, note });
        return response.data;
    },
    async assignTicket(ticketId, assignedTo = null) {
        const response = await api.post(`/api/admin/support-tickets/${ticketId}/assign`, { assigned_to: assignedTo });
        return response.data;
    },
    async updateTicketPriority(ticketId, priority) {
        const response = await api.post(`/api/admin/support-tickets/${ticketId}/priority`, { priority });
        return response.data;
    },
    async markTicketRead(ticketId) {
        const response = await api.post(`/api/admin/support-tickets/${ticketId}/read`);
        return response.data;
    },
    async closeTicket(ticketId) {
        const response = await api.post(`/api/admin/support-tickets/${ticketId}/close`);
        return response.data;
    },

    // 8. Categories CRUD
    async getCategories(params = {}) {
        const response = await api.get('/api/admin/categories', { params });
        return response.data;
    },
    async createCategory(payload) {
        const response = await api.post('/api/admin/categories', payload);
        return response.data;
    },
    async updateCategory(categoryId, payload) {
        const response = await api.put(`/api/admin/categories/${categoryId}`, payload);
        return response.data;
    },
    async deleteCategory(categoryId) {
        const response = await api.delete(`/api/admin/categories/${categoryId}`);
        return response.data;
    },

    // 9. Coupons CRUD & Analytics
    async getCoupons(params = {}) {
        const response = await api.get('/api/admin/coupons', { params });
        return response.data;
    },
    async getCoupon(couponId) {
        const response = await api.get(`/api/admin/coupons/${couponId}`);
        return response.data;
    },
    async createCoupon(payload) {
        const response = await api.post('/api/admin/coupons', payload);
        return response.data;
    },
    async updateCoupon(couponId, payload) {
        const response = await api.put(`/api/admin/coupons/${couponId}`, payload);
        return response.data;
    },
    async duplicateCoupon(couponId) {
        const response = await api.post(`/api/admin/coupons/${couponId}/duplicate`);
        return response.data;
    },
    async toggleCouponStatus(couponId) {
        const response = await api.post(`/api/admin/coupons/${couponId}/toggle`);
        return response.data;
    },
    async deleteCoupon(couponId) {
        const response = await api.delete(`/api/admin/coupons/${couponId}`);
        return response.data;
    },
    async getCouponAnalytics(params = {}) {
        const response = await api.get('/api/admin/coupons/analytics', { params });
        return response.data;
    },

    // 10. Banners Management & Visual Editor
    async getBanners(params = {}) {
        const response = await api.get('/api/admin/banners', { params });
        return response.data;
    },
    async getBanner(bannerId) {
        const response = await api.get(`/api/admin/banners/${bannerId}`);
        return response.data;
    },
    async createBanner(payload) {
        const response = await api.post('/api/admin/banners', payload);
        return response.data;
    },
    async updateBanner(bannerId, payload) {
        const response = await api.put(`/api/admin/banners/${bannerId}`, payload);
        return response.data;
    },
    async duplicateBanner(bannerId) {
        const response = await api.post(`/api/admin/banners/${bannerId}/duplicate`);
        return response.data;
    },
    async toggleBannerStatus(bannerId, status) {
        const response = await api.post(`/api/admin/banners/${bannerId}/toggle`, { status });
        return response.data;
    },
    async deleteBanner(bannerId) {
        const response = await api.delete(`/api/admin/banners/${bannerId}`);
        return response.data;
    },

    // 10b. Broadcast Alerts & Delivery Analytics
    async getBroadcasts(params = {}) {
        const response = await api.get('/api/admin/broadcasts', { params });
        return response.data;
    },
    async getBroadcast(id) {
        const response = await api.get(`/api/admin/broadcasts/${id}`);
        return response.data;
    },
    async createBroadcast(payload) {
        const response = await api.post('/api/admin/broadcasts', payload);
        return response.data;
    },
    async updateBroadcast(id, payload) {
        const response = await api.put(`/api/admin/broadcasts/${id}`, payload);
        return response.data;
    },
    async duplicateBroadcast(id) {
        const response = await api.post(`/api/admin/broadcasts/${id}/duplicate`);
        return response.data;
    },
    async cancelBroadcast(id) {
        const response = await api.post(`/api/admin/broadcasts/${id}/cancel`);
        return response.data;
    },
    async retryBroadcast(id) {
        const response = await api.post(`/api/admin/broadcasts/${id}/retry`);
        return response.data;
    },
    async sendTestBroadcast(payload) {
        const response = await api.post('/api/admin/broadcasts/test', payload);
        return response.data;
    },
    async previewBroadcastAudience(params = {}) {
        const response = await api.get('/api/admin/broadcasts/audience-preview', { params });
        return response.data;
    },
    async searchBroadcastUsers(search = '') {
        const response = await api.get('/api/admin/broadcasts/users', { params: { search } });
        return response.data;
    },
    async getBroadcastAnalytics(params = {}) {
        const response = await api.get('/api/admin/broadcasts/analytics', { params });
        return response.data;
    },

    // 11. CMS Pages Management
    async getCmsPages() {
        const response = await api.get('/api/admin/cms');
        return response.data;
    },
    async saveCmsPage(payload, id = null) {
        if (id) {
            const response = await api.put(`/api/admin/cms/${id}`, payload);
            return response.data;
        }
        const response = await api.post('/api/admin/cms', payload);
        return response.data;
    },
    async deleteCmsPage(id) {
        const response = await api.delete(`/api/admin/cms/${id}`);
        return response.data;
    },

    // 12. Blog Engine
    async getBlogPosts(params = {}) {
        const response = await api.get('/api/admin/blog', { params });
        return response.data;
    },
    async getBlogPost(id) {
        const response = await api.get(`/api/admin/blog/${id}`);
        return response.data;
    },
    async saveBlogPost(payload, id = null) {
        if (id) {
            const response = await api.put(`/api/admin/blog/${id}`, payload);
            return response.data;
        }
        const response = await api.post('/api/admin/blog', payload);
        return response.data;
    },
    async duplicateBlogPost(id) {
        const response = await api.post(`/api/admin/blog/${id}/duplicate`);
        return response.data;
    },
    async bulkBlogAction(payload) {
        const response = await api.post('/api/admin/blog/bulk', payload);
        return response.data;
    },
    async deleteBlogPost(id) {
        const response = await api.delete(`/api/admin/blog/${id}`);
        return response.data;
    },

    // 13. System Analytics, Control Tower & Commissions
    async getAnalyticsDashboard() {
        const response = await api.get('/api/admin/analytics/dashboard');
        return response.data;
    },
    async getControlTower(params = {}) {
        const response = await api.get('/api/admin/analytics/control-tower', { params });
        return response.data;
    },
    async getLedger() {
        const response = await api.get('/api/admin/reports/ledger');
        return response.data;
    },
    async getCommissions() {
        const response = await api.get('/api/admin/commissions');
        return response.data;
    },
    async saveCommissions(payload) {
        const response = await api.post('/api/admin/commissions', payload);
        return response.data;
    },
    async simulateCommission(payload) {
        const response = await api.post('/api/admin/commissions/simulate', payload);
        return response.data;
    },

    // 13b. Media Vault Asset Library
    async getMedia(params = {}) {
        const response = await api.get('/api/admin/media', { params });
        return response.data;
    },
    async uploadMedia(formData, onUploadProgress) {
        const response = await api.post('/api/admin/media/upload', formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
            onUploadProgress,
        });
        return response.data;
    },
    async updateMedia(id, payload) {
        const response = await api.put(`/api/admin/media/${id}`, payload);
        return response.data;
    },
    async replaceMedia(id, formData) {
        const response = await api.post(`/api/admin/media/${id}/replace`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
        });
        return response.data;
    },
    async bulkMediaAction(payload) {
        const response = await api.post('/api/admin/media/bulk', payload);
        return response.data;
    },
    async deleteMedia(id, force = false) {
        const response = await api.delete(`/api/admin/media/${id}`, {
            params: force ? { force: 1 } : {},
        });
        return response.data;
    },

    // 14. AI Assistant & Knowledge Base
    async getAiSettings() {
        const response = await api.get('/api/admin/ai-settings');
        return response.data;
    },
    async saveAiSettings(settings) {
        const response = await api.post('/api/admin/ai-settings', settings);
        return response.data;
    },
    async getAiChatHistory() {
        const response = await api.get('/api/admin/ai-chat-history');
        return response.data;
    },
    async getKnowledgeBase(params = {}) {
        const response = await api.get('/api/admin/knowledge-base', { params });
        return response.data;
    },
    async saveKnowledgeBase(payload, id = null) {
        if (id) {
            const response = await api.put(`/api/admin/knowledge-base/${id}`, payload);
            return response.data;
        }
        const response = await api.post('/api/admin/knowledge-base', payload);
        return response.data;
    },
    async deleteKnowledgeBase(id) {
        const response = await api.delete(`/api/admin/knowledge-base/${id}`);
        return response.data;
    },
    async createKbCategory(payload) {
        const response = await api.post('/api/admin/knowledge-base/categories', payload);
        return response.data;
    },
    async updateKbCategory(id, payload) {
        const response = await api.put(`/api/admin/knowledge-base/categories/${id}`, payload);
        return response.data;
    },
    async deleteKbCategory(id, reassignTo = null) {
        const response = await api.delete(`/api/admin/knowledge-base/categories/${id}`, {
            data: reassignTo ? { reassign_to: reassignTo } : undefined,
        });
        return response.data;
    },

    // 15. Reviews
    async getReviews() {
        const response = await api.get('/api/admin/reviews');
        return response.data;
    },
    async deleteReview(id) {
        const response = await api.delete(`/api/admin/reviews/${id}`);
        return response.data;
    },

    // 16. Broadcast Notification / Announcements
    async sendBroadcastAnnouncement(payload) {
        const response = await api.post('/api/notifications', payload);
        return response.data;
    },

    // 17. Security Governance & Policies
    async getSecurityPolicies() {
        const response = await api.get('/api/admin/security/policies');
        return response.data;
    },
    async updateSecurityPolicies(payload) {
        const response = await api.post('/api/admin/security/policies', payload);
        return response.data;
    },

    // 18. Connect Communication Oversight & Audit Logs
    async getConnectConversations(params = {}) {
        const response = await api.get('/api/admin/connect/conversations', { params });
        return response.data;
    },
    async getUserConnectConversations(userId, params = {}) {
        const response = await api.get(`/api/admin/connect/users/${userId}/conversations`, { params });
        return response.data;
    },
    async getConnectConversationDetail(conversationId, params = {}) {
        const response = await api.get(`/api/admin/connect/conversations/${conversationId}`, { params });
        return response.data;
    },
    async lockConnectConversation(conversationId, reason) {
        const response = await api.post(`/api/admin/connect/conversations/${conversationId}/lock`, { reason });
        return response.data;
    },
    async unlockConnectConversation(conversationId, reason) {
        const response = await api.post(`/api/admin/connect/conversations/${conversationId}/unlock`, { reason });
        return response.data;
    },
    async postConnectAdminNotice(conversationId, body, reason) {
        const response = await api.post(`/api/admin/connect/conversations/${conversationId}/notice`, { body, reason });
        return response.data;
    },
    async getConnectAuditLogs(params = {}) {
        const response = await api.get('/api/admin/connect/audit-logs', { params });
        return response.data;
    },

    // 19. Staff Privileges, Role Hierarchy, Sessions & Activity Audit
    async getStaffDirectory(params = {}) {
        const response = await api.get('/api/admin/staff', { params });
        return response.data;
    },
    async getStaffMember(id) {
        const response = await api.get(`/api/admin/staff/${id}`);
        return response.data;
    },
    async createStaffMember(payload) {
        const response = await api.post('/api/admin/staff', payload);
        return response.data;
    },
    async updateStaffMember(id, payload) {
        const response = await api.put(`/api/admin/staff/${id}`, payload);
        return response.data;
    },
    async toggleStaffStatus(id, status) {
        const response = await api.post(`/api/admin/staff/${id}/status`, { status });
        return response.data;
    },
    async getStaffSessions(id) {
        const response = await api.get(`/api/admin/staff/${id}/sessions`);
        return response.data;
    },
    async revokeStaffSession(staffId, sessionId) {
        const response = await api.post(`/api/admin/staff/${staffId}/sessions/${sessionId}/revoke`);
        return response.data;
    },
    async logoutAllStaffDevices(staffId) {
        const response = await api.post(`/api/admin/staff/${staffId}/logout-all`);
        return response.data;
    },
    async getStaffActivityLogs(params = {}) {
        const response = await api.get('/api/admin/staff/activity-logs', { params });
        return response.data;
    },

    // 20. Navigation Menu Builder
    async getNavigationMenus() {
        const response = await api.get('/api/admin/menus');
        return response.data;
    },
    async createNavigationMenu(payload) {
        const response = await api.post('/api/admin/menus', payload);
        return response.data;
    },
    async saveNavigationMenuStructure(id, payload) {
        const response = await api.put(`/api/admin/menus/${id}`, payload);
        return response.data;
    },
    async publishNavigationMenu(id) {
        const response = await api.post(`/api/admin/menus/${id}/publish`);
        return response.data;
    },
    async duplicateNavigationMenu(id) {
        const response = await api.post(`/api/admin/menus/${id}/duplicate`);
        return response.data;
    },
    async deleteNavigationMenu(id) {
        const response = await api.delete(`/api/admin/menus/${id}`);
        return response.data;
    },
};

export default adminApi;

