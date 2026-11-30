/**
 * Pure formatting, classification, and parsing helpers for notifications.
 * Handles both structured (`type: 'budget'`) and legacy stored budget alerts.
 */

export function formatNotificationTime(isoString, isGreek = false) {
    if (!isoString) return '';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString(isGreek ? 'el-GR' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    });
}

export function formatNotificationAmount(value, currency = '€') {
    const num = Number(value);
    if (!Number.isFinite(num)) return '';
    const formatted = num.toLocaleString('el-GR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
    return `${formatted} ${currency || '€'}`.trim();
}

function parseNumericToken(raw) {
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;

    let normalized = trimmed;
    const hasDot = normalized.includes('.');
    const hasComma = normalized.includes(',');

    if (hasDot && hasComma) {
        if (normalized.lastIndexOf(',') > normalized.lastIndexOf('.')) {
            normalized = normalized.replace(/\./g, '').replace(',', '.');
        } else {
            normalized = normalized.replace(/,/g, '');
        }
    } else if (hasComma) {
        normalized = normalized.replace(',', '.');
    }

    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : null;
}

function toFiniteNumber(value) {
    if (value === null || value === undefined || value === '') return null;
    const num = Number(value);
    return Number.isFinite(num) ? num : null;
}

export function isSystemPushNotification(notif) {
    if (!notif) return false;
    const meta = notif.metadata || {};
    return (
        notif.type === 'system' ||
        notif.type === 'push' ||
        notif.type === 'broadcast' ||
        meta.source === 'push' ||
        meta.source === 'broadcast' ||
        Boolean(meta.pushType)
    );
}

export function isBudgetNotification(notif) {
    if (!notif) return false;
    if (isSystemPushNotification(notif)) return false;
    if (notif.type === 'budget') return true;

    const meta = notif.metadata || {};
    if (
        meta.percentage != null ||
        meta.budgetLimit != null ||
        meta.spent != null
    ) {
        return true;
    }

    const combined = `${notif.message || ''} ${meta.body || notif.body || ''}`.toLowerCase();
    if (/προϋπολογισμ|budget|μηνιαίου σας ορίου|monthly limit|monthly budget/i.test(combined)) {
        return true;
    }
    if (combined.includes('όριο') && combined.includes('%')) {
        return true;
    }

    return false;
}

export function resolveNotificationChannel(notif) {
    if (!notif) return 'system';

    if (isSystemPushNotification(notif)) {
        return 'system';
    }

    if (isBudgetNotification(notif)) {
        return 'alerts';
    }

    const meta = notif.metadata || {};
    const combined = `${notif.message || ''} ${meta.body || notif.body || ''}`.toLowerCase();

    if (
        notif.type === 'alert' ||
        notif.type === 'warning' ||
        /όριο|υπέρβαση|αξιολόγηση|limit exceeded|review/i.test(combined)
    ) {
        return 'alerts';
    }

    if (
        notif.type === 'add' ||
        notif.type === 'edit' ||
        notif.type === 'delete' ||
        Boolean(meta.txType) ||
        (meta.amount !== undefined && meta.amount !== null)
    ) {
        return 'transactions';
    }

    return 'system';
}

function resolveTitleTranslation(t, key, fallback) {
    if (typeof t !== 'function') return fallback;
    const result = t(key);
    if (!result || result === key || result === `t_${key}`) {
        return fallback;
    }
    return result;
}

export function parseBudgetDetails(notif, { t, isGreek = false, getCategoryTranslation } = {}) {
    const meta = notif?.metadata || {};
    const rawBody = meta.body || notif?.body || '';
    const rawMessage = notif?.message || '';
    const rawText = `${rawMessage} ${rawBody}`.trim();

    // Recover spent / budgetLimit / currency from legacy parenthetical:
    // e.g. "(120.60€ από 150.00€)" or "(120.60€ of 150.00€)"
    const parenMatch = rawText.match(
        /\(([\d.,]+)\s*([€$£]?)\s*(?:από|of)\s*([\d.,]+)\s*([€$£]?)\)/i
    );
    const parsedSpent = parenMatch ? parseNumericToken(parenMatch[1]) : null;
    const parsedLimit = parenMatch ? parseNumericToken(parenMatch[3]) : null;
    const parsedCurrency = parenMatch?.[2] || parenMatch?.[4] || '';

    const budgetLimit =
        toFiniteNumber(meta.budgetLimit) ??
        toFiniteNumber(meta.amount) ??
        parsedLimit ??
        null;

    const spent = toFiniteNumber(meta.spent) ?? parsedSpent ?? null;

    const pctMatch = rawText.match(/(\d+(?:[.,]\d+)?)\s*%/);
    const parsedPct = pctMatch ? parseNumericToken(pctMatch[1]) : null;

    let percentage = toFiniteNumber(meta.percentage) ?? parsedPct ?? null;
    if (percentage === null && spent !== null && budgetLimit !== null && budgetLimit > 0) {
        percentage = Math.floor((spent / budgetLimit) * 100);
    }

    const isExceeded =
        Boolean(meta.isExceeded) ||
        (percentage !== null && percentage >= 100) ||
        /υπέρβαση|exceeded/i.test(rawText);

    const categoryMatch = rawText.match(/[«"]([^»"]+)[»"]/);
    const category = meta.category || null;
    const translatedCategory = category
        ? (typeof getCategoryTranslation === 'function' ? getCategoryTranslation(category, t) : category) || category
        : null;
    const categoryLabel = translatedCategory || (categoryMatch ? categoryMatch[1] : null);

    const currency = meta.currency || parsedCurrency || '€';

    const titleKey = isExceeded ? 'budget_exceeded_title' : 'budget_alert_title';
    const titleFallback = isGreek
        ? (isExceeded ? 'Υπέρβαση Προϋπολογισμού' : 'Ειδοποίηση Προϋπολογισμού')
        : (isExceeded ? 'Budget Limit Exceeded' : 'Budget Alert');
    const title = resolveTitleTranslation(t, titleKey, titleFallback);

    let body = '';
    if (categoryLabel && percentage !== null) {
        if (isGreek) {
            body = isExceeded
                ? `Υπερβήκατε το μηνιαίο όριο για «${categoryLabel}» (${percentage}%).`
                : `Έχετε φτάσει στο ${percentage}% του μηνιαίου ορίου για «${categoryLabel}».`;
        } else {
            body = isExceeded
                ? `You exceeded your monthly limit for "${categoryLabel}" (${percentage}%).`
                : `You reached ${percentage}% of your monthly limit for "${categoryLabel}".`;
        }
    } else {
        const candidate = (rawBody || rawMessage)
            .replace(/^(?:Προϋπολογισμός|Budget)\s*[«"][^»"]+[»"]\s*:\s*/i, '')
            .trim();
        body = candidate && candidate !== title ? candidate : '';
    }

    return {
        category,
        categoryLabel,
        currency,
        spent,
        budgetLimit,
        percentage,
        isExceeded,
        title,
        body,
    };
}

const FIVE_MINUTES_MS = 5 * 60 * 1000;

function normalizeText(str) {
    return String(str || '').trim().toLowerCase();
}

export function mapCloudSystemNotifications(pushLogs = [], broadcasts = [], dismissedIds = []) {
    const dismissedSet = new Set(Array.isArray(dismissedIds) ? dismissedIds : []);
    const pushItems = [];

    if (Array.isArray(pushLogs)) {
        for (const row of pushLogs) {
            if (!row || !row.id) continue;
            const id = `push_${row.id}`;
            if (dismissedSet.has(id)) continue;
            pushItems.push({
                id,
                type: 'system',
                message: row.title || 'Spendlore',
                body: row.body || '',
                timestamp: row.sent_at || new Date().toISOString(),
                read: false,
                metadata: {
                    source: 'push',
                    pushType: row.notification_type || 'push',
                    periodKey: row.period_key || null,
                },
            });
        }
    }

    const broadcastItems = [];
    if (Array.isArray(broadcasts)) {
        for (const row of broadcasts) {
            if (!row || !row.id) continue;
            const id = `broadcast_${row.id}`;
            if (dismissedSet.has(id)) continue;

            const normTitle = normalizeText(row.title);
            const normBody = normalizeText(row.message);
            const createdMs = new Date(row.created_at || 0).getTime();

            const duplicatesPush = pushItems.some((p) => {
                if (normalizeText(p.message) !== normTitle || normalizeText(p.body) !== normBody) {
                    return false;
                }
                const pushMs = new Date(p.timestamp || 0).getTime();
                return Math.abs(pushMs - createdMs) <= FIVE_MINUTES_MS;
            });

            if (duplicatesPush) continue;

            broadcastItems.push({
                id,
                type: 'system',
                message: row.title || 'Spendlore',
                body: row.message || '',
                timestamp: row.created_at || new Date().toISOString(),
                read: false,
                metadata: {
                    source: 'broadcast',
                    pushType: 'admin_broadcast',
                },
            });
        }
    }

    return [...pushItems, ...broadcastItems].sort(
        (a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime()
    );
}

export function getSystemPushBadgeLabel(pushType, source, isGreek = false) {
    if (pushType === 'admin_broadcast' || source === 'broadcast') {
        return isGreek ? 'Ανακοίνωση' : 'Announcement';
    }
    if (pushType === 'evening_reminder') {
        return isGreek ? 'Βραδινή υπενθύμιση' : 'Evening reminder';
    }
    if (pushType === 'midday_nudge') {
        return isGreek ? 'Μεσημεριανό check-in' : 'Midday check-in';
    }
    if (pushType === 'weekly_summary') {
        return isGreek ? 'Εβδομαδιαία σύνοψη' : 'Weekly summary';
    }
    if (source === 'push' || Boolean(pushType)) {
        return isGreek ? 'Push ειδοποίηση' : 'Push notification';
    }
    return null;
}

