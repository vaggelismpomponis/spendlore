import { describe, it, expect } from 'vitest';
import {
    formatNotificationTime,
    formatNotificationAmount,
    isBudgetNotification,
    resolveNotificationChannel,
    parseBudgetDetails,
    mapCloudSystemNotifications,
    getSystemPushBadgeLabel,
} from '../notificationFormatters';

describe('notificationFormatters', () => {
    describe('isBudgetNotification & resolveNotificationChannel', () => {
        it('classifies new type="budget" notifications as alerts', () => {
            const notif = {
                id: 'b1',
                type: 'budget',
                message: 'Budget Alert',
                metadata: {
                    category: 'entertainment',
                    budgetLimit: 150,
                    spent: 120.6,
                    percentage: 80,
                },
            };

            expect(isBudgetNotification(notif)).toBe(true);
            expect(resolveNotificationChannel(notif)).toBe('alerts');
        });

        it('classifies legacy type="info" budget notifications with metadata.amount as alerts, never transactions', () => {
            const legacyNotif = {
                id: 'legacy-1',
                type: 'info',
                message: 'Προϋπολογισμός «Διασκέδαση»: Έχετε φτάσει στο 80% του μηνιαίου σας ορίου (120.60€ από 150.00€).',
                metadata: {
                    category: 'Διασκέδαση',
                    amount: 150,
                    percentage: 80,
                },
            };

            expect(isBudgetNotification(legacyNotif)).toBe(true);
            expect(resolveNotificationChannel(legacyNotif)).toBe('alerts');
        });

        it('classifies expense/income transaction notifications under transactions', () => {
            const txNotif = {
                id: 't1',
                type: 'add',
                message: 'New expense recorded',
                metadata: { amount: 24.5, txType: 'expense', category: 'Food' },
            };

            expect(isBudgetNotification(txNotif)).toBe(false);
            expect(resolveNotificationChannel(txNotif)).toBe('transactions');
        });

        it('classifies generic system info notifications under system', () => {
            const sysNotif = {
                id: 's1',
                type: 'info',
                message: 'Sync complete',
                metadata: {},
            };

            expect(isBudgetNotification(sysNotif)).toBe(false);
            expect(resolveNotificationChannel(sysNotif)).toBe('system');
        });
    });

    describe('parseBudgetDetails', () => {
        it('extracts spent, budgetLimit, percentage, and non-duplicated Greek copy from legacy alert', () => {
            const legacyNotif = {
                id: 'legacy-1',
                type: 'info',
                message: 'Προϋπολογισμός «Διασκέδαση»: Έχετε φτάσει στο 80% του μηνιαίου σας ορίου (120.60€ από 150.00€).',
                metadata: {
                    category: 'Διασκέδαση',
                    amount: 150,
                    percentage: 80,
                },
            };

            const details = parseBudgetDetails(legacyNotif, {
                isGreek: true,
                getCategoryTranslation: (c) => c,
            });

            expect(details.spent).toBeCloseTo(120.6);
            expect(details.budgetLimit).toBe(150);
            expect(details.percentage).toBe(80);
            expect(details.isExceeded).toBe(false);
            expect(details.categoryLabel).toBe('Διασκέδαση');
            expect(details.title).toBe('Ειδοποίηση Προϋπολογισμού');
            expect(details.body).toBe('Έχετε φτάσει στο 80% του μηνιαίου ορίου για «Διασκέδαση».');
            expect(details.currency).toBe('€');
        });

        it('parses exceeded English structured budget notifications (105%)', () => {
            const newNotif = {
                id: 'b2',
                type: 'budget',
                message: 'Budget Limit Exceeded',
                metadata: {
                    category: 'Food',
                    budgetLimit: 200,
                    spent: 210,
                    percentage: 105,
                    isExceeded: true,
                    currency: '€',
                },
            };

            const details = parseBudgetDetails(newNotif, {
                isGreek: false,
                getCategoryTranslation: (c) => c,
            });

            expect(details.isExceeded).toBe(true);
            expect(details.spent).toBe(210);
            expect(details.budgetLimit).toBe(200);
            expect(details.percentage).toBe(105);
            expect(details.title).toBe('Budget Limit Exceeded');
            expect(details.body).toBe('You exceeded your monthly limit for "Food" (105%).');
        });
    });

    describe('formatNotificationAmount & formatNotificationTime', () => {
        it('formats currency amounts cleanly and rejects invalid dates', () => {
            expect(formatNotificationAmount(120.6, '€')).toBe('120,60 €');
            expect(formatNotificationAmount('invalid')).toBe('');
            expect(formatNotificationTime('invalid-date', true)).toBe('');
            expect(formatNotificationTime('2026-11-28T23:26:00.000Z', true)).toMatch(/^\d{2}:\d{2}$/);
        });
    });

    describe('system push & broadcast mapping', () => {
        it('keeps admin_broadcast push mentioning budget/προϋπολογισμός under system, not alerts', () => {
            const adminNotif = {
                id: 'push_p1',
                type: 'system',
                message: 'Νέο feature Προϋπολογισμός!',
                body: 'Δοκιμάστε τον νέο μηνιαίο προϋπολογισμό (budget) στο 80%.',
                metadata: {
                    source: 'push',
                    pushType: 'admin_broadcast',
                },
            };

            expect(isBudgetNotification(adminNotif)).toBe(false);
            expect(resolveNotificationChannel(adminNotif)).toBe('system');
        });

        it('maps push_delivery_logs and deduplicates matching broadcasts within 5 minutes while respecting dismissedIds', () => {
            const pushLogs = [
                {
                    id: 'log-1',
                    notification_type: 'admin_broadcast',
                    period_key: 'bkey-1',
                    title: 'Σημαντική Ενημέρωση',
                    body: 'Κυκλοφόρησε νέα έκδοση.',
                    sent_at: '2026-11-30T09:00:00.000Z',
                },
                {
                    id: 'log-2',
                    notification_type: 'evening_reminder',
                    period_key: '2026-11-29',
                    title: 'Βραδινή υπενθύμιση',
                    body: 'Μην ξεχάσετε τα έξοδα της ημέρας.',
                    sent_at: '2026-11-29T19:00:00.000Z',
                },
                {
                    id: 'log-dismissed',
                    notification_type: 'weekly_summary',
                    period_key: '2026-W48',
                    title: 'Σύνοψη',
                    body: 'Dismissed item',
                    sent_at: '2026-11-29T16:00:00.000Z',
                },
            ];

            const broadcasts = [
                {
                    id: 'br-dup',
                    title: 'Σημαντική Ενημέρωση',
                    message: 'Κυκλοφόρησε νέα έκδοση.',
                    created_at: '2026-11-30T09:01:00.000Z', // within 5 min of push log-1 -> deduped
                },
                {
                    id: 'br-unique',
                    title: 'Συντήρηση Συστήματος',
                    message: 'Προγραμματισμένη συντήρηση αύριο.',
                    created_at: '2026-11-28T10:00:00.000Z',
                },
            ];

            const mapped = mapCloudSystemNotifications(pushLogs, broadcasts, ['push_log-dismissed']);
            expect(mapped.map(m => m.id)).toEqual(['push_log-1', 'push_log-2', 'broadcast_br-unique']);
            expect(mapped[0]).toMatchObject({
                type: 'system',
                message: 'Σημαντική Ενημέρωση',
                body: 'Κυκλοφόρησε νέα έκδοση.',
                metadata: { source: 'push', pushType: 'admin_broadcast', periodKey: 'bkey-1' },
            });
            expect(mapped[2]).toMatchObject({
                type: 'system',
                message: 'Συντήρηση Συστήματος',
                body: 'Προγραμματισμένη συντήρηση αύριο.',
                metadata: { source: 'broadcast', pushType: 'admin_broadcast' },
            });
        });

        it('returns localized badge labels for system push types', () => {
            expect(getSystemPushBadgeLabel('admin_broadcast', 'push', true)).toBe('Ανακοίνωση');
            expect(getSystemPushBadgeLabel('admin_broadcast', 'broadcast', false)).toBe('Announcement');
            expect(getSystemPushBadgeLabel('evening_reminder', 'push', true)).toBe('Βραδινή υπενθύμιση');
            expect(getSystemPushBadgeLabel('midday_nudge', 'push', false)).toBe('Midday check-in');
            expect(getSystemPushBadgeLabel('weekly_summary', 'push', true)).toBe('Εβδομαδιαία σύνοψη');
            expect(getSystemPushBadgeLabel(null, null, true)).toBeNull();
        });
    });
});
