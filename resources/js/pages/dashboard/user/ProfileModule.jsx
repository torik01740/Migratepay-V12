import React, { useState, useEffect, useCallback } from 'react';
import { VStack } from '@chakra-ui/react';
import { useAuth } from '../../../hooks/useAuth';
import { userProfileApi } from '../../../services/dashboardApi';
import { ProfileOverviewView } from './profile/ProfileOverviewView';
import { PublicProfileView } from './profile/PublicProfileView';
import { EditProfileView } from './profile/EditProfileView';

export const ProfileModule = ({ initialView = 'overview', onNavigate }) => {
    const { user, refreshUser } = useAuth();
    const [view, setView] = useState(initialView || 'overview');
    const [editTab, setEditTab] = useState('personal');
    const [completionData, setCompletionData] = useState(null);

    useEffect(() => {
        if (initialView) {
            setView(initialView);
        }
    }, [initialView]);

    const syncProfile = useCallback(async () => {
        try {
            const res = await userProfileApi.getMe();
            if (res?.completion) {
                setCompletionData(res.completion);
            }
            if (refreshUser) {
                await refreshUser();
            }
        } catch (err) {
            console.error('Failed to sync profile:', err);
        }
    }, [refreshUser]);

    useEffect(() => {
        syncProfile();
    }, []);

    const navigateView = (nextView, nextTab = 'personal') => {
        if (nextTab) setEditTab(nextTab);
        setView(nextView);

        if (onNavigate) {
            if (nextView === 'overview') onNavigate('Profile');
            else if (nextView === 'public') onNavigate('ProfilePublic');
            else if (nextView === 'edit') onNavigate('ProfileEdit');
        }
    };

    return (
        <VStack align="stretch" gap={0} maxW="100%" overflowX="hidden">
            {view === 'overview' && (
                <ProfileOverviewView
                    user={user}
                    completionData={completionData}
                    onRefresh={syncProfile}
                    onSwitchToPublic={() => navigateView('public')}
                    onGoToEdit={(tab = 'personal') => navigateView('edit', tab)}
                    onNavigate={onNavigate}
                />
            )}

            {view === 'public' && (
                <PublicProfileView
                    onSwitchToMyProfile={() => navigateView('overview')}
                    onGoToEdit={(tab = 'professional') => navigateView('edit', tab)}
                />
            )}

            {view === 'edit' && (
                <EditProfileView
                    user={user}
                    initialTab={editTab}
                    onRefresh={syncProfile}
                    onBackToOverview={() => navigateView('overview')}
                    onNavigate={onNavigate}
                />
            )}
        </VStack>
    );
};

export default ProfileModule;
