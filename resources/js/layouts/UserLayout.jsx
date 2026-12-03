import React, { useState, useEffect } from 'react';
import { DashboardLayout } from './DashboardLayout';

// User Dashboard Modules
import { DashboardHome } from '../pages/dashboard/user/DashboardHome';
import { ProjectManagementModule } from '../pages/dashboard/user/ProjectManagementModule';
import { CreateDealModule } from '../pages/dashboard/user/CreateDealModule';
import { DepositModule } from '../pages/dashboard/user/DepositModule';
import { WithdrawalModule } from '../pages/dashboard/user/WithdrawalModule';
import { ActivityModule } from '../pages/dashboard/user/ActivityModule';
import { MessagesModule } from '../pages/dashboard/user/MessagesModule';
import { ProfileModule } from '../pages/dashboard/user/ProfileModule';
import { SupportModule } from '../pages/dashboard/user/SupportModule';
import { SecurityModule } from '../pages/dashboard/user/SecurityModule';
import { WithdrawalMethodsModule } from '../pages/dashboard/user/WithdrawalMethodsModule';

const ROUTE_TO_NAV = {
    dashboard: 'Dashboard',
    deals: 'Deals',
    projects: 'Deals',
    'create-deal': 'CreateDeal',
    createdeal: 'CreateDeal',
    initiate: 'CreateDeal',
    deposit: 'Deposit',
    withdraw: 'Withdraw',
    activity: 'Activity',
    ledger: 'Activity',
    messages: 'Messages',
    connect: 'Messages',
    profile: 'Profile',
    'profile/overview': 'Profile',
    'profile/public': 'ProfilePublic',
    'profile/edit': 'ProfileEdit',
    'profile/security': 'Security',
    'profile/withdrawal-methods': 'WithdrawalMethods',
    'withdrawal-methods': 'WithdrawalMethods',
    kyc: 'Profile',
    support: 'Support',
    security: 'Security',
};

const NAV_TO_SLUG = {
    Dashboard: '',
    Deals: 'deals',
    CreateDeal: 'create-deal',
    Deposit: 'deposit',
    Withdraw: 'withdraw',
    Activity: 'activity',
    Messages: 'connect',
    Profile: 'profile',
    ProfilePublic: 'profile/public',
    ProfileEdit: 'profile/edit',
    ProfileSecurity: 'profile/security',
    WithdrawalMethods: 'profile/withdrawal-methods',
    Support: 'support',
    Security: 'security',
};

function resolveNavFromPath(pathname) {
    const clean = (pathname || '').replace(/^\/+|\/+$/g, '').toLowerCase();
    const parts = clean.split('/');
    // parts[0] is 'dashboard'
    if (parts[0] !== 'dashboard' || parts.length === 1) {
        return 'Dashboard';
    }
    const twoPart = parts.slice(1, 3).join('/');
    if (ROUTE_TO_NAV[twoPart]) {
        return ROUTE_TO_NAV[twoPart];
    }
    const single = parts[1];
    if (ROUTE_TO_NAV[single]) {
        return ROUTE_TO_NAV[single];
    }
    return 'Dashboard';
}

export const UserLayout = () => {
    const [activeNav, setActiveNav] = useState(() => {
        if (typeof window !== 'undefined') {
            return resolveNavFromPath(window.location.pathname);
        }
        return 'Dashboard';
    });

    // Sync browser URL history on nav change
    const handleNavSelect = (navId) => {
        setActiveNav(navId);
        const slug = NAV_TO_SLUG[navId] !== undefined ? NAV_TO_SLUG[navId] : navId.toLowerCase();
        const newPath = slug ? `/dashboard/${slug}` : '/dashboard';
        if (window.location.pathname !== newPath) {
            window.history.pushState({ navId }, '', newPath);
        }
    };

    useEffect(() => {
        const handlePopState = (e) => {
            if (e.state && e.state.navId) {
                setActiveNav(e.state.navId);
            } else {
                setActiveNav(resolveNavFromPath(window.location.pathname));
            }
        };

        window.addEventListener('popstate', handlePopState);
        return () => window.removeEventListener('popstate', handlePopState);
    }, []);

    const renderContent = () => {
        switch (activeNav) {
            case 'Dashboard':
            case 'Command Center':
                return <DashboardHome onNavigate={handleNavSelect} />;
            case 'Deals':
            case 'Projects':
            case 'Project Management':
                return <ProjectManagementModule onNavigate={handleNavSelect} />;
            case 'CreateDeal':
            case 'Initiate New':
                return <CreateDealModule onNavigate={handleNavSelect} />;
            case 'Deposit':
            case 'Add Balance':
                return <DepositModule onNavigate={handleNavSelect} />;
            case 'Withdraw':
            case 'Withdraw Funds':
                return <WithdrawalModule onNavigate={handleNavSelect} />;
            case 'Activity':
            case 'Financial Ledger':
                return <ActivityModule onNavigate={handleNavSelect} />;
            case 'Messages':
            case 'Deal Messages':
                return <MessagesModule onNavigate={handleNavSelect} />;
            case 'Profile':
            case 'Profile Settings':
            case 'KYC':
                return <ProfileModule initialView="overview" onNavigate={handleNavSelect} />;
            case 'ProfilePublic':
                return <ProfileModule initialView="public" onNavigate={handleNavSelect} />;
            case 'ProfileEdit':
                return <ProfileModule initialView="edit" onNavigate={handleNavSelect} />;
            case 'Support':
            case 'Support Tickets':
                return <SupportModule onNavigate={handleNavSelect} />;
            case 'Security':
            case 'ProfileSecurity':
            case 'Privacy & Security':
            case 'Ironclad Security':
                return <SecurityModule onNavigate={handleNavSelect} />;
            case 'WithdrawalMethods':
                return <WithdrawalMethodsModule onNavigate={handleNavSelect} />;
            default:
                return <DashboardHome onNavigate={handleNavSelect} />;
        }
    };

    return (
        <DashboardLayout
            portal="user"
            activeNav={activeNav}
            onNavSelect={handleNavSelect}
        >
            {renderContent()}
        </DashboardLayout>
    );
};

export default UserLayout;
