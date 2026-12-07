import React, { useState, useEffect } from 'react';
import { Box } from '@chakra-ui/react';
import { DashboardLayout } from './DashboardLayout';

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
    blog: 'Blog',
    media: 'Media',
    aichat: 'AiLiveChat',
    submissions: 'ProjectSubmissions',
    projectsubmissions: 'ProjectSubmissions',
    projects: 'ProjectSubmissions',
    announcements: 'Announcements',
    broadcasts: 'Announcements',
    broadcastcomposer: 'BroadcastComposer',
    broadcastanalytics: 'BroadcastAnalytics',
    sitesettings: 'SiteSettings',
    staff: 'StaffSettings',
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
            if ((sub === 'projects' || sub === 'projectsubmissions' || sub === 'submissions') && third) {
                return { nav: mapped, subId: Number(third) || null };
            }
            return { nav: mapped, subId: null };
        }
        return { nav: 'Dashboard', subId: null };
    };

    const initialRoute = parseDeepSubRoute();
    const [activeNav, setActiveNav] = useState(initialRoute.nav);
    const [deepProjectId, setDeepProjectId] = useState(initialRoute.nav === 'ProjectSubmissions' ? initialRoute.subId : null);
    const [editingBannerId, setEditingBannerId] = useState(initialRoute.nav === 'BannerEditor' ? initialRoute.subId : null);
    const [editingCouponId, setEditingCouponId] = useState(initialRoute.nav === 'CouponEditor' ? initialRoute.subId : null);
    const [analyticsCouponId, setAnalyticsCouponId] = useState(null);
    const [editingBroadcastId, setEditingBroadcastId] = useState(initialRoute.nav === 'BroadcastComposer' ? initialRoute.subId : null);
    const [analyticsBroadcastId, setAnalyticsBroadcastId] = useState(null);

    const handleNavSelect = (navId) => {
        setActiveNav(navId);
        setDeepProjectId(null);
        if (navId === 'CouponEditor') setEditingCouponId(null);
        if (navId === 'CouponAnalytics') setAnalyticsCouponId(null);
        if (navId === 'BroadcastComposer') setEditingBroadcastId(null);
        if (navId === 'BroadcastAnalytics') setAnalyticsBroadcastId(null);
        if (navId === 'BannerEditor') setEditingBannerId(null);

        const slug = navId === 'Dashboard' ? '' : navId.toLowerCase();
        const newPath = slug ? `/faitor/${slug}` : '/faitor';
        if (window.location.pathname !== newPath) {
            window.history.pushState({ navId }, '', newPath);
        }
    };

    useEffect(() => {
        const handlePopState = (e) => {
            if (e.state && e.state.navId) {
                setActiveNav(e.state.navId);
                setDeepProjectId(e.state.projectId || null);
            } else {
                const parsed = parseDeepSubRoute();
                setActiveNav(parsed.nav);
                setDeepProjectId(parsed.nav === 'ProjectSubmissions' ? parsed.subId : null);
                setEditingBannerId(parsed.nav === 'BannerEditor' ? parsed.subId : null);
                setEditingCouponId(parsed.nav === 'CouponEditor' ? parsed.subId : null);
                setEditingBroadcastId(parsed.nav === 'BroadcastComposer' ? parsed.subId : null);
            }
        };

        window.addEventListener('popstate', handlePopState);
        return () => window.removeEventListener('popstate', handlePopState);
    }, []);

    const renderContent = () => {
        switch (activeNav) {
            case 'Dashboard':
                return <AdminDashboardHome onNavigate={handleNavSelect} />;
            case 'Users':
                return <UsersManagementModule />;
            case 'Deposits':
                return <DepositsManagementModule onNavigate={handleNavSelect} />;
            case 'Withdrawals':
                return <WithdrawalsManagementModule onNavigate={handleNavSelect} />;
            case 'Deals':
                return <DealsManagementModule />;
            case 'ConnectOversight':
                return <ConnectOversightModule />;
            case 'Gateways':
                return <PaymentGatewaysModule />;
            case 'Charges':
                return <ChargeManagementModule />;
            case 'Support':
                return <SupportTicketsModule />;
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