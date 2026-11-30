import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from "react";
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { supabase } from '../supabase';
import { mapCloudSystemNotifications } from '../utils/notificationFormatters';

const NotificationContext = createContext();

export const useNotifications = () => useContext(NotificationContext);

const MAX_NOTIFICATIONS = 50;
const MAX_DISMISSED_IDS = 200;
const STORAGE_KEY = (userId) => `spendwise_notifications_${userId}`;
const LEGACY_STORAGE_KEY = 'spendwise_notifications';
const DISMISSED_STORAGE_KEY = (userId) => `spendwise_dismissed_notifs_${userId}`;

const loadFromStorage = (userId) => {
    if (!userId) return [];
    try {
        const raw = localStorage.getItem(STORAGE_KEY(userId));
        if (raw) return JSON.parse(raw);
        // Fallback to legacy un-scoped key
        const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
        if (legacy) {
            const parsed = JSON.parse(legacy);
            localStorage.setItem(STORAGE_KEY(userId), legacy);
            return parsed;
        }
        return [];
    } catch {
        return [];
    }
};

const saveToStorage = (userId, notifications) => {
    if (!userId) return;
    try {
        localStorage.setItem(STORAGE_KEY(userId), JSON.stringify(notifications));
    } catch {
        // ignore storage errors
    }
};

const loadDismissedIds = (userId) => {
    if (!userId) return [];
    try {
        const raw = localStorage.getItem(DISMISSED_STORAGE_KEY(userId));
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
};

const saveDismissedIds = (userId, ids) => {
    if (!userId) return [];
    const deduped = Array.from(new Set(Array.isArray(ids) ? ids : [])).slice(-MAX_DISMISSED_IDS);
    try {
        localStorage.setItem(DISMISSED_STORAGE_KEY(userId), JSON.stringify(deduped));
    } catch {
        // ignore storage errors
    }
    return deduped;
};

export const mergeNotifications = (listA = [], listB = []) => {
    const map = new Map();

    const addList = (list) => {
        if (!Array.isArray(list)) return;
        for (const item of list) {
            if (!item || !item.id) continue;
            if (map.has(item.id)) {
                const existing = map.get(item.id);
                // If either is marked read, it stays read across devices
                const isRead = !!(existing.read || item.read);
                // Keep the newer timestamp or item data
                const dateExisting = new Date(existing.timestamp || 0).getTime();
                const dateItem = new Date(item.timestamp || 0).getTime();
                const base = dateItem >= dateExisting ? item : existing;
                map.set(item.id, {
                    ...base,
                    read: isRead,
                    metadata: {
                        ...(existing.metadata || {}),
                        ...(item.metadata || {})
                    }
                });
            } else {
                map.set(item.id, { ...item, read: !!item.read });
            }
        }
    };

    addList(listA);
    addList(listB);

    return Array.from(map.values())
        .sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime())
        .slice(0, MAX_NOTIFICATIONS);
};

export const NotificationProvider = ({ children }) => {
    const [userId, setUserId] = useState(null);
    const userIdRef = useRef(userId);
    const [notifications, setNotifications] = useState([]);
    const notificationsRef = useRef(notifications);
    const dismissedIdsRef = useRef([]);

    const notificationsChannelRef = useRef(null);

    useEffect(() => {
        userIdRef.current = userId;
    }, [userId]);

    useEffect(() => {
        notificationsRef.current = notifications;
    }, [notifications]);

    // Hydrate notifications from legacy user_metadata, push_delivery_logs, and broadcasts
    const refetchNotifications = useCallback(async () => {
        const uid = userId || userIdRef.current;
        if (!uid) return;

        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const legacyCloudNotifs = Array.isArray(user.user_metadata?.notifications)
                ? user.user_metadata.notifications
                : [];

            let broadcastQuery = supabase
                .from('broadcasts')
                .select('id, title, message, created_at')
                .order('created_at', { ascending: false })
                .limit(15);
            if (user.created_at) {
                broadcastQuery = broadcastQuery.gte('created_at', user.created_at);
            }

            const [logsRes, broadcastsRes] = await Promise.all([
                supabase
                    .from('push_delivery_logs')
                    .select('id, notification_type, period_key, title, body, sent_at')
                    .eq('user_id', uid)
                    .order('sent_at', { ascending: false })
                    .limit(30)
                    .catch(() => ({ data: [], error: true })),
                Promise.resolve(broadcastQuery).catch(() => ({ data: [], error: true })),
            ]);

            const logsOk = !logsRes?.error;
            const broadcastsOk = !broadcastsRes?.error;
            const pushLogs = logsOk ? (logsRes?.data || []) : [];
            const broadcasts = broadcastsOk ? (broadcastsRes?.data || []) : [];

            const livePushIds = logsOk && pushLogs.length < 30
                ? new Set(pushLogs.map(r => `push_${r.id}`))
                : null;
            const liveBroadcastIds = broadcastsOk && broadcasts.length < 15
                ? new Set(broadcasts.map(r => `broadcast_${r.id}`))
                : null;

            const cloudSystemNotifs = mapCloudSystemNotifications(
                pushLogs,
                broadcasts,
                dismissedIdsRef.current
            );

            const incoming = [...legacyCloudNotifs, ...cloudSystemNotifs];
            if (incoming.length > 0 || livePushIds !== null || liveBroadcastIds !== null) {
                const dismissedSet = new Set(dismissedIdsRef.current);
                setNotifications(prev => {
                    const prunedPrev = (prev || []).filter(n => {
                        if (typeof n?.id !== 'string') return true;
                        if (livePushIds !== null && n.id.startsWith('push_') && !livePushIds.has(n.id)) {
                            return false;
                        }
                        if (liveBroadcastIds !== null && n.id.startsWith('broadcast_') && !liveBroadcastIds.has(n.id)) {
                            return false;
                        }
                        return true;
                    });
                    const merged = mergeNotifications(prunedPrev, incoming).filter(n => !dismissedSet.has(n.id));
                    saveToStorage(uid, merged);
                    return merged;
                });
            }

            if (legacyCloudNotifs.length > 0) {
                // Clean up user_metadata so notifications don't bloat the Auth JWT token
                await supabase.auth.updateUser({
                    data: { notifications: null }
                }).catch(() => {});
            }
        } catch (err) {
            console.warn('Could not re-fetch notifications from Supabase:', err);
        }
    }, [userId]);

    // Auth state listener
    useEffect(() => {
        supabase.auth.getSession().then(({ data: { session } }) => {
            const id = session?.user?.id || null;
            setUserId(id);
            userIdRef.current = id;
        });

        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
            const id = session?.user?.id || null;
            setUserId(id);
            userIdRef.current = id;
        });

        return () => subscription?.unsubscribe();
    }, []);

    // Setup channel, initial load, and foreground / live push listeners
    useEffect(() => {
        if (!userId) {
            dismissedIdsRef.current = [];
            setNotifications([]);
            return;
        }

        // 1. Initial fast load from local cache (filtering out dismissed cloud IDs)
        const dismissed = loadDismissedIds(userId);
        dismissedIdsRef.current = dismissed;
        const dismissedSet = new Set(dismissed);
        const localNotifs = loadFromStorage(userId).filter(n => !dismissedSet.has(n.id));
        setNotifications(localNotifs);

        // 2. Fetch remote push logs, broadcasts, and legacy notifications
        refetchNotifications();

        // 3. Realtime Broadcast & Postgres Changes channel across devices
        const channel = supabase.channel(`notifications-sync-${userId}`);
        notificationsChannelRef.current = channel;

        channel
            .on('broadcast', { event: 'notifications-update' }, ({ payload }) => {
                if (Array.isArray(payload?.dismissedIds)) {
                    dismissedIdsRef.current = saveDismissedIds(userId, [
                        ...dismissedIdsRef.current,
                        ...payload.dismissedIds,
                    ]);
                }
                const currentDismissed = new Set(dismissedIdsRef.current);
                if (Array.isArray(payload?.notifications)) {
                    setNotifications(prev => {
                        const merged = mergeNotifications(prev, payload.notifications).filter(
                            n => !currentDismissed.has(n.id)
                        );
                        saveToStorage(userId, merged);
                        return merged;
                    });
                }
            })
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'push_delivery_logs',
                    filter: `user_id=eq.${userId}`,
                },
                (payload) => {
                    if (!payload?.new) return;
                    const mapped = mapCloudSystemNotifications([payload.new], [], dismissedIdsRef.current);
                    if (mapped.length === 0) return;
                    const currentDismissed = new Set(dismissedIdsRef.current);
                    setNotifications(prev => {
                        const merged = mergeNotifications(prev, mapped).filter(
                            n => !currentDismissed.has(n.id)
                        );
                        saveToStorage(userId, merged);
                        return merged;
                    });
                }
            )
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'broadcasts',
                },
                (payload) => {
                    if (!payload?.new) return;
                    const existingPush = (notificationsRef.current || []).filter(
                        n => typeof n.id === 'string' && n.id.startsWith('push_')
                    );
                    const syntheticPushLogs = existingPush.map(n => ({
                        id: n.id.replace(/^push_/, ''),
                        notification_type: n.metadata?.pushType,
                        period_key: n.metadata?.periodKey,
                        title: n.message,
                        body: n.body || '',
                        sent_at: n.timestamp,
                    }));
                    const mapped = mapCloudSystemNotifications(
                        syntheticPushLogs,
                        [payload.new],
                        dismissedIdsRef.current
                    ).filter(n => typeof n.id === 'string' && n.id.startsWith('broadcast_'));
                    if (mapped.length === 0) return;
                    const currentDismissed = new Set(dismissedIdsRef.current);
                    setNotifications(prev => {
                        const merged = mergeNotifications(prev, mapped).filter(
                            n => !currentDismissed.has(n.id)
                        );
                        saveToStorage(userId, merged);
                        return merged;
                    });
                }
            )
            .subscribe();

        // 4. Foreground resume re-sync
        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                refetchNotifications();
            }
        };

        const handleFocus = () => {
            refetchNotifications();
        };

        window.addEventListener('visibilitychange', handleVisibilityChange);
        window.addEventListener('focus', handleFocus);

        // 5. Live Web Service Worker push arrival listener
        let swPushTimer = null;
        let swMessageHandler = null;
        if (!Capacitor.isNativePlatform() && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
            swMessageHandler = (event) => {
                if (event?.data?.type === 'SPENDLORE_PUSH_RECEIVED') {
                    if (swPushTimer) clearTimeout(swPushTimer);
                    swPushTimer = setTimeout(() => {
                        refetchNotifications();
                    }, 600);
                }
            };
            navigator.serviceWorker.addEventListener('message', swMessageHandler);
        }

        // 6. Native app state & live FCM push arrival listeners
        let appStateListener = null;
        let nativePushListener = null;
        if (Capacitor.isNativePlatform()) {
            try {
                const p = CapApp.addListener('appStateChange', ({ isActive }) => {
                    if (isActive) {
                        refetchNotifications();
                    }
                });
                Promise.resolve(p).then(handle => { appStateListener = handle; }).catch(() => {});
            } catch {
                // ignore
            }
            try {
                const pPush = PushNotifications.addListener('pushNotificationReceived', () => {
                    refetchNotifications();
                });
                Promise.resolve(pPush).then(handle => { nativePushListener = handle; }).catch(() => {});
            } catch {
                // ignore
            }
        }

        return () => {
            supabase.removeChannel(channel);
            notificationsChannelRef.current = null;
            window.removeEventListener('visibilitychange', handleVisibilityChange);
            window.removeEventListener('focus', handleFocus);
            if (swPushTimer) {
                clearTimeout(swPushTimer);
            }
            if (swMessageHandler && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
                navigator.serviceWorker.removeEventListener('message', swMessageHandler);
            }
            if (appStateListener?.remove) {
                appStateListener.remove();
            }
            if (nativePushListener?.remove) {
                nativePushListener.remove();
            }
        };
    }, [userId, refetchNotifications]);

    const broadcastNotifications = useCallback((updatedNotifs, dismissedIds = dismissedIdsRef.current) => {
        if (notificationsChannelRef.current) {
            notificationsChannelRef.current.send({
                type: 'broadcast',
                event: 'notifications-update',
                payload: { notifications: updatedNotifs, dismissedIds }
            }).catch(() => {});
        }
    }, []);

    // Mutation handlers (deterministic, state + storage + broadcast)
    const addNotification = useCallback((type, message, metadata = {}) => {
        const newNotif = {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            type,
            message,
            metadata,
            timestamp: new Date().toISOString(),
            read: false,
        };

        const current = notificationsRef.current || [];
        const updated = [newNotif, ...current].slice(0, MAX_NOTIFICATIONS);
        setNotifications(updated);

        const uid = userId || userIdRef.current;
        if (uid) {
            saveToStorage(uid, updated);
            broadcastNotifications(updated);
        }
    }, [userId, broadcastNotifications]);

    const markAllRead = useCallback(() => {
        const current = notificationsRef.current || [];
        const updated = current.map(n => ({ ...n, read: true }));
        setNotifications(updated);

        const uid = userId || userIdRef.current;
        if (uid) {
            saveToStorage(uid, updated);
            broadcastNotifications(updated);
        }
    }, [userId, broadcastNotifications]);

    const clearAll = useCallback(() => {
        const current = notificationsRef.current || [];
        const cloudIdsToDismiss = current
            .map(n => n?.id)
            .filter(id => typeof id === 'string' && (id.startsWith('push_') || id.startsWith('broadcast_')));

        const uid = userId || userIdRef.current;
        if (uid && cloudIdsToDismiss.length > 0) {
            dismissedIdsRef.current = saveDismissedIds(uid, [
                ...dismissedIdsRef.current,
                ...cloudIdsToDismiss,
            ]);
        }

        setNotifications([]);
        if (uid) {
            saveToStorage(uid, []);
            broadcastNotifications([], dismissedIdsRef.current);
        }
    }, [userId, broadcastNotifications]);

    const deleteNotification = useCallback((id) => {
        const uid = userId || userIdRef.current;
        if (uid && typeof id === 'string' && (id.startsWith('push_') || id.startsWith('broadcast_'))) {
            dismissedIdsRef.current = saveDismissedIds(uid, [...dismissedIdsRef.current, id]);
        }

        const current = notificationsRef.current || [];
        const updated = current.filter(n => n.id !== id);
        setNotifications(updated);

        if (uid) {
            saveToStorage(uid, updated);
            broadcastNotifications(updated, dismissedIdsRef.current);
        }
    }, [userId, broadcastNotifications]);

    const unreadCount = notifications.filter(n => !n.read).length;

    return (
        <NotificationContext.Provider value={{
            notifications,
            addNotification,
            markAllRead,
            clearAll,
            deleteNotification,
            unreadCount,
            refetchNotifications
        }}>
            {children}
        </NotificationContext.Provider>
    );
};
