import React, { useState, useEffect } from 'react';
import { Box, Text, Button, Flex } from '@chakra-ui/react';
import { DashboardLayout } from './DashboardLayout';
import { useAuth } from '../hooks/useAuth';

// Core Reconstructed Modules
import { AdminDashboardHome } from '../pages/dashboard/admin/DashboardHome';
import { UsersManagementModule } from '../pages/dashboard/admin/UsersManagementModule';
import { DepositsManagementModule } from '../pages/dashboard/admin/DepositsManagementModule';
import { WithdrawalsManagementModule } from '../pages/dashboard/admin/WithdrawalsManagementModule';
import { DealsManagementModule } from '../pages/dashboard/admin/DealsManagementModule';
import { PaymentGatewaysModule } from '../pages/dashboard/admin/PaymentGatewaysModule';
import { ChargeManagementModule } from '../pages/dashboard/admin/ChargeManagementModule';
import { SupportTicketsModule } from '../pages/dashboard/admin/SupportTicketsModule';
import { ReportsManagementModule } from '../pages/dashboard/admin/ReportsManagementModule';
import { AnalyticsModule } from '../pages/dashboard/admin/AnalyticsModule';
import { ManageCategoryModule } from '../pages/dashboard/admin/ManageCategoryModule';
import { CouponsModule } from '../pages/dashboard/admin/CouponsModule';
import { CouponEditorPage } from '../pages/dashboard/admin/CouponEditorPage';
import { CouponAnalyticsPage } from '../pages/dashboard/admin/CouponAnalyticsPage';
import { BannersModule } from '../pages/dashboard/admin/BannersModule';
import { BannerEditorPage } from '../pages/dashboard/admin/BannerEditorPage';
import { ManagePagesModule } from '../pages/dashboard/admin/ManagePagesModule';
import { BlogPostsModule } from '../pages/dashboard/admin/BlogPostsModule';
import { MediaModule } from '../pages/dashboard/admin/MediaModule';
import { AiLiveChatModule } from '../pages/dashboard/admin/AiLiveChatModule';
import { ProjectSubmissionModule } from '../pages/dashboard/admin/ProjectSubmissionModule';
import { AnnouncementsModule } from '../pages/dashboard/admin/AnnouncementsModule';
import { BroadcastComposerPage } from '../pages/dashboard/admin/BroadcastComposerPage';
import { BroadcastAnalyticsPage } from '../pages/dashboard/admin/BroadcastAnalyticsPage';
import { SiteSettingsModule } from '../pages/dashboard/admin/SiteSettingsModule';
import { UserSettingsModule } from '../pages/dashboard/admin/UserSettingsModule';
import { MenusModule } from '../pages/dashboard/admin/MenusModule';
import { BackupModule } from '../pages/dashboard/admin/BackupModule';
import { ReviewsModerationModule } from '../pages/dashboard/admin/ReviewsModerationModule';
import { KnowledgeBaseModule } from '../pages/dashboard/admin/KnowledgeBaseModule';
import { LedgerAuditModule } from '../pages/dashboard/admin/LedgerAuditModule';
import { SecurityPoliciesModule } from '../pages/dashboard/admin/SecurityPoliciesModule';
import { SystemAlertsModule, UnreadBanner } from '../pages/dashboard/admin/SystemAlertsModule';
import { ConnectOversightModule } from '../pages/dashboard/admin/ConnectOversightModule';

const ROUTE_NAV_MAP = {
    users: 'Users',
    deposits: 'Deposits',
    withdrawals: 'Withdrawals',
    deals: 'Deals',
    disputes: 'Deals',
    connect: 'ConnectOversight',
    connectoversight: 'ConnectOversight',
    gateways: 'Gateways',
    charges: 'Charges',
    support: 'Support',
    reports: 'Reports',
    analytics: 'Analytics',
    categories: 'Categories',
    coupons: 'Coupons',
    couponeditor: 'CouponEditor',
    couponanalytics: 'CouponAnalytics',
    banners: 'Banners',
    bannereditor: 'BannerEditor',
    cms: 'ManagePages',
    pages: 'ManagePages',
    managepages: 'ManagePages',
    blog: 'Blog',
    media: 'Media',
    aichat: 'AiLiveChat',
    ailivechat: 'AiLiveChat',
    submissions: 'ProjectSubmissions',
    projectsubmissions: 'ProjectSubmissions',
    projects: 'ProjectSubmissions',
    announcements: 'Announcements',
    broadcasts: 'Announcements',
    broadcastcomposer: 'BroadcastComposer',
    broadcastanalytics: 'BroadcastAnalytics',
    sitesettings: 'SiteSettings',
    staff: 'StaffSettings',
    staffsettings: 'StaffSettings',
    'staff-privileges': 'StaffSettings',
    staffprivileges: 'StaffSettings',
    usersettings: 'StaffSettings',
    menus: 'Menus',
    backup: 'Backup',
    reviews: 'Reviews',
    kb: 'KnowledgeBase',
    knowledgebase: 'KnowledgeBase',
    ledger: 'Ledger',
    security: 'Security',
    alerts: 'Alerts',
};

export const AdminLayout = () => {
    const { user } = useAuth();
    const parseDeepSubRoute = () => {
        if (typeof window === 'undefined') return { nav: 'Dashboard', subId: null };
        const pathParts = window.location.pathname.split('/').filter(Boolean);
        const sub = (pathParts[1] || '').toLowerCase();
        const third = pathParts[2] || null;

        if (sub === 'banners' && third) {
            return { nav: 'BannerEditor', subId: third === 'new' ? null : Number(third) || null };
        }
        if (sub === 'coupons' && third) {
            if (third.toLowerCase() === 'analytics') return { nav: 'CouponAnalytics', subId: null };
            if (third.toLowerCase() === 'new' || third.toLowerCase() === 'editor') return { nav: 'CouponEditor', subId: null };
            return { nav: 'CouponEditor', subId: Number(third) || null };
        }
        if ((sub === 'broadcasts' || sub === 'announcements') && third) {
            if (third.toLowerCase() === 'analytics') return { nav: 'BroadcastAnalytics', subId: null };
            if (third.toLowerCase() === 'compose' || third.toLowerCase() === 'new') return { nav: 'BroadcastComposer', subId: null };
            return { nav: 'BroadcastComposer', subId: Number(third) || null };
        }
        if (sub && ROUTE_NAV_MAP[sub]) {
            const mapped = ROUTE_NAV_MAP[sub];
            if ((sub === 'projects' || sub === 'projectsubmissions' || sub === 'submissions' || sub === 'deals' || sub === 'disputes' || sub === 'users') && third) {
                return { nav: mapped, subId: Number(third) || null };
            }
            return { nav: mapped, subId: null };
        }
        return { nav: 'Dashboard', subId: null };
    };

    const initialRoute = parseDeepSubRoute();
    const [activeNav, setActiveNav] = useState(initialRoute.nav);
    const [deepProjectId, setDeepProjectId] = useState(initialRoute.nav === 'ProjectSubmissions' ? initialRoute.subId : null);
    const [deepDisputeDealId, setDeepDisputeDealId] = useState(initialRoute.nav === 'Deals' ? initialRoute.subId : null);
    const [deepUserId, setDeepUserId] = useState(initialRoute.nav === 'Users' ? initialRoute.subId : null);
    const [editingBannerId, setEditingBannerId] = useState(initialRoute.nav === 'BannerEditor' ? initialRoute.subId : null);
    const [editingCouponId, setEditingCouponId] = useState(initialRoute.nav === 'CouponEditor' ? initialRoute.subId : null);
    const [analyticsCouponId, setAnalyticsCouponId] = useState(null);
    const [editingBroadcastId, setEditingBroadcastId] = useState(initialRoute.nav === 'BroadcastComposer' ? initialRoute.subId : null);
    const [analyticsBroadcastId, setAnalyticsBroadcastId] = useState(null);

    const handleNavSelect = (navId, targetId = null) => {
        const resolvedNav = navId === 'Projects' ? 'ProjectSubmissions' : navId;
        setActiveNav(resolvedNav);
        setDeepProjectId(resolvedNav === 'ProjectSubmissions' ? targetId : null);
        setDeepDisputeDealId(resolvedNav === 'Deals' ? targetId : null);
        setDeepUserId(resolvedNav === 'Users' ? targetId : null);
        if (resolvedNav === 'CouponEditor') setEditingCouponId(null);
        if (resolvedNav === 'CouponAnalytics') setAnalyticsCouponId(null);
        if (resolvedNav === 'BroadcastComposer') setEditingBroadcastId(null);
        if (resolvedNav === 'BroadcastAnalytics') setAnalyticsBroadcastId(null);
        if (resolvedNav === 'BannerEditor') setEditingBannerId(null);

        const slug = resolvedNav === 'Dashboard' ? '' : resolvedNav.toLowerCase();
        const newPath = slug ? (targetId ? `/faitor/${slug}/${targetId}` : `/faitor/${slug}`) : '/faitor';
        if (window.location.pathname !== newPath) {
            window.history.pushState({ navId: resolvedNav, subId: targetId }, '', newPath);
        }
    };

    useEffect(() => {
        const handlePopState = (e) => {
            if (e.state && e.state.navId) {
                setActiveNav(e.state.navId);
                setDeepProjectId(e.state.navId === 'ProjectSubmissions' ? (e.state.subId || e.state.projectId || null) : null);
                setDeepDisputeDealId(e.state.navId === 'Deals' ? (e.state.subId || null) : null);
                setDeepUserId(e.state.navId === 'Users' ? (e.state.subId || null) : null);
            } else {
                const parsed = parseDeepSubRoute();
                setActiveNav(parsed.nav);
                setDeepProjectId(parsed.nav === 'ProjectSubmissions' ? parsed.subId : null);
                setDeepDisputeDealId(parsed.nav === 'Deals' ? parsed.subId : null);
                setDeepUserId(parsed.nav === 'Users' ? parsed.subId : null);
                setEditingBannerId(parsed.nav === 'BannerEditor' ? parsed.subId : null);
                setEditingCouponId(parsed.nav === 'CouponEditor' ? parsed.subId : null);
                setEditingBroadcastId(parsed.nav === 'BroadcastComposer' ? parsed.subId : null);
            }
        };

        window.addEventListener('popstate', handlePopState);
        return () => window.removeEventListener('popstate', handlePopState);
    }, []);

    const renderContent = () => {
        const allowedModules = Array.isArray(user?.effective_access?.allowed_modules)
            ? user.effective_access.allowed_modules
            : null;
        if (allowedModules && !allowedModules.includes(activeNav)) {
            const firstAllowed = allowedModules[0] || 'Support';
            return (
                <Flex direction="column" align="center" justify="center" bg="white" borderRadius="2xl" borderWidth="1px" borderColor="#E5EAF2" p={10} textAlign="center" gap={3} boxShadow="sm">
                    <Text fontSize="lg" fontWeight="900" color="#101828">Access Restricted</Text>
                    <Text fontSize="sm" color="#667085" maxW="460px">
                        Your current staff role ({user?.effective_access?.role_title || user?.role}) does not include permission to access this module.
                    </Text>
                    <Button size="sm" bg="#155EEF" color="white" borderRadius="xl" onClick={() => handleNavSelect(firstAllowed)}>
                        Go to Authorized Workspace
                    </Button>
                </Flex>
            );
        }

        switch (activeNav) {
            case 'Dashboard':
                return <AdminDashboardHome onNavigate={handleNavSelect} />;
            case 'Users':
                return <UsersManagementModule initialUserId={deepUserId} />;
            case 'Deposits':
                return <DepositsManagementModule onNavigate={handleNavSelect} />;
            case 'Withdrawals':
                return <WithdrawalsManagementModule onNavigate={handleNavSelect} />;
            case 'Deals':
                return <DealsManagementModule initialSubId={deepDisputeDealId} onNavigate={handleNavSelect} />;
            case 'ConnectOversight':
                return <ConnectOversightModule />;
            case 'Gateways':
                return <PaymentGatewaysModule />;
            case 'Charges':
                return <ChargeManagementModule />;
            case 'Support':
                return <SupportTicketsModule onNavigate={handleNavSelect} />;
            case 'Reports':
                return <ReportsManagementModule />;
            case 'Analytics':
                return <AnalyticsModule />;
            case 'Categories':
                return <ManageCategoryModule />;
            case 'Coupons':
                return (
                    <CouponsModule
                        onOpenEditor={(id = null) => {
                            setEditingCouponId(id);
                            setActiveNav('CouponEditor');
                            window.history.pushState({ navId: 'CouponEditor' }, '', id ? `/faitor/coupons/${id}` : '/faitor/coupons/new');
                        }}
                        onOpenAnalytics={() => handleNavSelect('CouponAnalytics')}
                        onViewCouponAnalytics={(id) => {
                            setAnalyticsCouponId(id);
                            setActiveNav('CouponAnalytics');
                            window.history.pushState({ navId: 'CouponAnalytics' }, '', '/faitor/coupons/analytics');
                        }}
                    />
                );
            case 'CouponEditor':
                return (
                    <CouponEditorPage
                        couponId={editingCouponId}
                        onBack={() => handleNavSelect('Coupons')}
                        onSaved={() => handleNavSelect('Coupons')}
                    />
                );
            case 'CouponAnalytics':
                return (
                    <CouponAnalyticsPage
                        initialCouponId={analyticsCouponId}
                        onBackToCoupons={() => handleNavSelect('Coupons')}
                    />
                );
            case 'Banners':
                return <BannersModule />;
            case 'BannerEditor':
                return (
                    <BannerEditorPage
                        bannerId={editingBannerId}
                        onBack={() => handleNavSelect('Banners')}
                        onSaved={() => handleNavSelect('Banners')}
                    />
                );
            case 'ManagePages':
                return <ManagePagesModule />;
            case 'Blog':
                return <BlogPostsModule />;
            case 'Media':
                return <MediaModule />;
            case 'AiLiveChat':
                return <AiLiveChatModule />;
            case 'ProjectSubmissions':
                return <ProjectSubmissionModule initialProjectId={deepProjectId} onNavigate={handleNavSelect} />;
            case 'Announcements':
                return (
                    <AnnouncementsModule
                        onOpenComposer={(id = null) => {
                            setEditingBroadcastId(id);
                            setActiveNav('BroadcastComposer');
                            window.history.pushState({ navId: 'BroadcastComposer' }, '', id ? `/faitor/broadcasts/${id}` : '/faitor/broadcasts/compose');
                        }}
                        onOpenAnalytics={() => handleNavSelect('BroadcastAnalytics')}
                        onViewBroadcastAnalytics={(id) => {
                            setAnalyticsBroadcastId(id);
                            setActiveNav('BroadcastAnalytics');
                            window.history.pushState({ navId: 'BroadcastAnalytics' }, '', '/faitor/broadcasts/analytics');
                        }}
                    />
                );
            case 'BroadcastComposer':
                return (
                    <BroadcastComposerPage
                        campaignId={editingBroadcastId}
                        onBack={() => handleNavSelect('Announcements')}
                        onSaved={() => handleNavSelect('Announcements')}
                    />
                );
            case 'BroadcastAnalytics':
                return (
                    <BroadcastAnalyticsPage
                        initialCampaignId={analyticsBroadcastId}
                        onBackToDashboard={() => handleNavSelect('Announcements')}
                    />
                );
            case 'SiteSettings':
                return <SiteSettingsModule />;
            case 'StaffSettings':
                return <UserSettingsModule />;
            case 'Menus':
                return <MenusModule />;
            case 'Backup':
                return <BackupModule />;
            case 'Reviews':
                return <ReviewsModerationModule />;
            case 'KnowledgeBase':
                return <KnowledgeBaseModule />;
            case 'Ledger':
                return <LedgerAuditModule />;
            case 'Security':
                return <SecurityPoliciesModule />;
            case 'Alerts':
                return <SystemAlertsModule onNavigate={handleNavSelect} />;
            default:
                return <AdminDashboardHome onNavigate={handleNavSelect} />;
        }
    };

    return (
        <DashboardLayout
            portal="admin"
            activeNav={activeNav}
            onNavSelect={handleNavSelect}
        >
            <Box>
                {activeNav !== 'Alerts' && activeNav !== 'Deposits' && (
                    <UnreadBanner onNavigate={handleNavSelect} />
                )}
                {renderContent()}
            </Box>
        </DashboardLayout>
    );
};

export default AdminLayout;