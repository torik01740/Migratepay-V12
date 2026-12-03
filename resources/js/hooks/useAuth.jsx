import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import authService from '../services/auth';
import api from '../services/api';
import { getEcho } from '../services/echo';

const AuthContext = createContext(null);

export const AuthProvider = ({ children, initialUser = null, portal = 'user' }) => {
    const [user, setUser] = useState(() => {
        if (initialUser) return initialUser;
        if (typeof window !== 'undefined' && window.AUTH_USER) {
            return window.AUTH_USER;
        }
        return null;
    });

    const [loading, setLoading] = useState(!user);
    const [unreadCount, setUnreadCountState] = useState(0);
    const [notifications, setNotificationsState] = useState([]);
    const [lastSyncedAt, setLastSyncedAt] = useState(null);
    const userRef = useRef(user);
    const syncInFlightRef = useRef(null);
    const notifMutationEpochRef = useRef(0);

    const setUnreadCount = useCallback((updater) => {
        notifMutationEpochRef.current += 1;
        setUnreadCountState(updater);
    }, []);

    const setNotifications = useCallback((updater) => {
        notifMutationEpochRef.current += 1;
        setNotificationsState(updater);
    }, []);

    useEffect(() => {
        userRef.current = user;
        if (typeof window !== 'undefined' && user) {
            window.AUTH_USER = user;
        }
    }, [user]);

    const syncNotifications = useCallback(async () => {
        if (!userRef.current?.id) return;
        const epochAtStart = notifMutationEpochRef.current;
        try {
            const res = await api.get('/api/notifications');
            if (res?.data?.success && epochAtStart === notifMutationEpochRef.current) {
                setNotificationsState(res.data.notifications || []);
                setUnreadCountState(Number(res.data.unread_count || 0));
            }
        } catch (_) {
            // Silent resilience if notifications endpoint temporarily fails
        }
    }, []);

    const syncWallet = useCallback(async ({ silent = true, includeNotifications = true } = {}) => {
        if (syncInFlightRef.current) {
            return syncInFlightRef.current;
        }

        const task = (async () => {
            try {
                if (!silent) {
                    setLoading(true);
                }
                const freshUser = await authService.getCurrentUser();
                if (freshUser) {
                    setUser(freshUser);
                    userRef.current = freshUser;
                }
                if (includeNotifications && (freshUser?.id || userRef.current?.id)) {
                    await syncNotifications();
                }
                setLastSyncedAt(new Date().toISOString());
                if (typeof window !== 'undefined') {
                    window.dispatchEvent(new CustomEvent('migratepay:synced', {
                        detail: { wallet_balance: freshUser?.wallet_balance },
                    }));
                }
                return freshUser;
            } catch (err) {
                console.error('Failed to sync authenticated user:', err);
                return null;
            } finally {
                if (!silent) {
                    setLoading(false);
                }
                syncInFlightRef.current = null;
            }
        })();

        syncInFlightRef.current = task;
        return task;
    }, [syncNotifications]);

    const refreshUser = useCallback(() => {
        return syncWallet({ silent: Boolean(userRef.current), includeNotifications: true });
    }, [syncWallet]);

    useEffect(() => {
        if (!user) {
            syncWallet({ silent: false, includeNotifications: true });
        } else {
            syncNotifications();
        }
    }, [Boolean(user?.id)]); // eslint-disable-line react-hooks/exhaustive-deps

    // Unified real-time sync listeners: API mutation bus, BroadcastChannel (cross-tab), focus/online, polling
    useEffect(() => {
        if (typeof window === 'undefined' || !user?.id) return undefined;

        const handleSyncEvent = () => {
            syncWallet({ silent: true, includeNotifications: true });
        };

        const handleVisibility = () => {
            if (document.visibilityState === 'visible') {
                syncWallet({ silent: true, includeNotifications: true });
            }
        };

        window.addEventListener('migratepay:sync', handleSyncEvent);
        window.addEventListener('focus', handleSyncEvent);
        window.addEventListener('online', handleSyncEvent);
        document.addEventListener('visibilitychange', handleVisibility);

        let channel = null;
        try {
            if (typeof BroadcastChannel !== 'undefined') {
                channel = new BroadcastChannel('migratepay_sync');
                channel.onmessage = (event) => {
                    if (event?.data?.type === 'sync') {
                        syncWallet({ silent: true, includeNotifications: true });
                    }
                };
            }
        } catch (_) {
            // BroadcastChannel unavailable
        }

        const interval = setInterval(() => {
            if (document.visibilityState === 'visible') {
                syncWallet({ silent: true, includeNotifications: true });
            }
        }, 15000);

        let echoChannel = null;
        try {
            const echo = getEcho();
            if (echo) {
                echoChannel = echo.private(`App.Models.User.${user.id}`);
                echoChannel.notification(() => {
                    syncWallet({ silent: true, includeNotifications: true });
                });
            }
        } catch (_) {
            // Reverb optional in local dev
        }

        return () => {
            window.removeEventListener('migratepay:sync', handleSyncEvent);
            window.removeEventListener('focus', handleSyncEvent);
            window.removeEventListener('online', handleSyncEvent);
            document.removeEventListener('visibilitychange', handleVisibility);
            clearInterval(interval);
            if (channel) {
                try {
                    channel.close();
                } catch (_) {
                    // ignore
                }
            }
            if (echoChannel) {
                try {
                    echoChannel.stopListening('.Illuminate\\Notifications\\Events\\BroadcastNotificationCreated');
                } catch (_) {
                    // ignore
                }
            }
        };
    }, [user?.id, syncWallet]);

    const logout = useCallback(() => {
        authService.logout();
    }, []);

    const value = {
        user,
        setUser,
        loading,
        unreadCount,
        setUnreadCount,
        notifications,
        setNotifications,
        lastSyncedAt,
        isAdmin: authService.isAdmin(user),
        portal,
        currency: '৳',
        refreshUser,
        syncWallet,
        syncNotifications,
        logout,
    };

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};

export default useAuth;

