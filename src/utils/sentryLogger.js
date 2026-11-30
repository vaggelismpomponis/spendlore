import { supabase } from '../supabase';
import { isUserCancellationError } from './authErrors';

const STORAGE_KEY = 'spendlore_sentry_errors';
const MAX_LOCAL_LOGS = 150;
const DEFAULT_PAGE_SIZE = 20;

export const SENTRY_ERROR_COLUMNS = [
    'id',
    'event_id',
    'message',
    'level',
    'context',
    'stack',
    'url',
    'user_email',
    'user_id',
    'metadata',
    'created_at',
].join(', ');

export function sanitizeSearchTerm(raw) {
    return String(raw || '')
        .trim()
        .replace(/[,()]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

export function compareErrorsChronologically(a, b, sortOrder = 'desc') {
    const timeA = Date.parse(a?.timestamp || a?.created_at || '') || 0;
    const timeB = Date.parse(b?.timestamp || b?.created_at || '') || 0;
    const diff = sortOrder === 'asc' ? timeA - timeB : timeB - timeA;
    if (diff !== 0) return diff;

    const idA = String(a?.id || '');
    const idB = String(b?.id || '');
    return sortOrder === 'asc' ? idA.localeCompare(idB) : idB.localeCompare(idA);
}

function normalizeCloudRow(item) {
    return {
        id: item.event_id || item.id,
        dbId: item.id,
        timestamp: item.created_at,
        message: item.message,
        level: (item.level || 'error').toLowerCase(),
        context: item.context || 'General',
        stack: item.stack,
        url: item.url || '',
        userEmail: item.user_email || null,
        userId: item.user_id || null,
        extras: item.metadata || null,
        isCloudSynced: true,
    };
}

function matchesLevelFilter(item, level) {
    const lvl = (item?.level || 'error').toLowerCase();
    if (level === 'error') return lvl === 'error' || lvl === 'fatal';
    if (level === 'warning') return lvl === 'warning' || lvl === 'warn';
    return true;
}

function matchesSearchFilter(item, searchTerm) {
    if (!searchTerm) return true;
    const needle = searchTerm.toLowerCase();
    return (
        (item?.message || '').toLowerCase().includes(needle) ||
        (item?.context || '').toLowerCase().includes(needle) ||
        (item?.url || '').toLowerCase().includes(needle) ||
        (item?.userEmail || '').toLowerCase().includes(needle) ||
        (item?.stack || '').toLowerCase().includes(needle)
    );
}

function excludeCancellations(query) {
    return query
        .not('message', 'ilike', '%cancelled by user%')
        .not('message', 'ilike', '%canceled by user%')
        .not('message', 'ilike', '%popup_closed_by_user%');
}

function applyCloudFilters(query, level, search) {
    let q = excludeCancellations(query);
    if (level === 'error') {
        q = q.in('level', ['error', 'fatal']);
    } else if (level === 'warning') {
        q = q.in('level', ['warning', 'warn']);
    }
    const cleanSearch = sanitizeSearchTerm(search);
    if (cleanSearch) {
        q = q.or(
            `message.ilike.%${cleanSearch}%,context.ilike.%${cleanSearch}%,url.ilike.%${cleanSearch}%,user_email.ilike.%${cleanSearch}%,stack.ilike.%${cleanSearch}%`
        );
    }
    return q;
}

class SentryLogger {
    constructor() {
        this.memoryLogs = [];
        this.loadLocalLogs();
    }

    loadLocalLogs() {
        if (typeof window === 'undefined') return;
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) {
                    this.memoryLogs = parsed.filter(item =>
                        !isUserCancellationError(item) &&
                        !isUserCancellationError(item?.message) &&
                        !isUserCancellationError(item?.stack)
                    );
                    this.saveLocalLogs();
                }
            }
        } catch (e) {
            this.memoryLogs = [];
        }
    }

    saveLocalLogs() {
        if (typeof window === 'undefined') return;
        try {
            const trimmed = this.memoryLogs.slice(0, MAX_LOCAL_LOGS);
            localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
        } catch (e) {
            // Ignore storage quota or restricted environment errors
        }
    }

    /**
     * Record a new Sentry / Application error log
     */
    recordError({
        message,
        error = null,
        context = 'App',
        level = 'error',
        extras = null,
        sentryEventId = null,
        stack = null
    }) {
        try {
            if (
                isUserCancellationError(error) ||
                isUserCancellationError(message) ||
                isUserCancellationError(stack)
            ) {
                return null;
            }

            const errStr = error
                ? (error instanceof Error
                    ? (error.message || String(error))
                    : (typeof error === 'object' ? JSON.stringify(error) : String(error)))
                : '';

            const errorStack = stack || (error instanceof Error ? error.stack : null) || (new Error().stack || '');
            const finalMessage = message
                ? (errStr && !message.includes(errStr) ? `${message}: ${errStr}` : message)
                : (errStr || 'Unknown Error');

            if (
                isUserCancellationError(finalMessage) ||
                isUserCancellationError(errorStack)
            ) {
                return null;
            }

            let userEmail = null;
            let userId = null;
            if (typeof window !== 'undefined') {
                try {
                    const sessionRaw = localStorage.getItem('sb-session');
                    if (sessionRaw) {
                        const parsed = JSON.parse(sessionRaw);
                        userEmail = parsed?.user?.email || null;
                        userId = parsed?.user?.id || null;
                    }
                } catch (e) {}
            }

            const logEntry = {
                id: sentryEventId || `sentry_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
                timestamp: new Date().toISOString(),
                message: finalMessage,
                level: (level || 'error').toLowerCase(),
                context: context || 'General',
                stack: errorStack,
                url: typeof window !== 'undefined' ? window.location.pathname + window.location.search : '',
                userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
                userId,
                userEmail,
                extras: extras || null,
                sentryEventId: sentryEventId || null
            };

            const isDuplicate = this.memoryLogs.length > 0 &&
                this.memoryLogs[0].message === logEntry.message &&
                Math.abs(new Date(this.memoryLogs[0].timestamp).getTime() - new Date(logEntry.timestamp).getTime()) < 1500;

            if (!isDuplicate) {
                this.memoryLogs = [logEntry, ...this.memoryLogs].slice(0, MAX_LOCAL_LOGS);
                this.saveLocalLogs();

                if (typeof window !== 'undefined') {
                    window.dispatchEvent(new CustomEvent('spendlore:sentry-error-recorded', { detail: logEntry }));
                }

                this.syncToCloud(logEntry);
            }

            return logEntry;
        } catch (e) {
            console.warn('[SentryLogger] Error recording log entry:', e);
            return null;
        }
    }

    async syncToCloud(logEntry) {
        if (!supabase) return;
        try {
            // Let PostgreSQL DEFAULT NOW() assign created_at so skewed client clocks never corrupt ordering
            await supabase.from('sentry_errors').insert([{
                event_id: logEntry.id,
                message: logEntry.message,
                level: logEntry.level,
                context: logEntry.context,
                stack: logEntry.stack,
                url: logEntry.url,
                user_email: logEntry.userEmail,
                user_id: logEntry.userId,
                metadata: logEntry.extras
            }]);
        } catch (e) {
            // Silently ignore if table doesn't exist or RLS prohibits
        }
    }

    buildLocalPageResult({ page = 1, pageSize = DEFAULT_PAGE_SIZE, level = 'all', search = '', sortOrder = 'desc' } = {}) {
        this.loadLocalLogs();
        const safePageSize = Math.min(100, Math.max(5, Number(pageSize) || DEFAULT_PAGE_SIZE));
        const cleanSearch = sanitizeSearchTerm(search);

        const validLocal = this.memoryLogs.filter(item =>
            item &&
            item.id &&
            !isUserCancellationError(item) &&
            !isUserCancellationError(item.message) &&
            !isUserCancellationError(item.stack)
        );

        const filtered = validLocal
            .filter(item => matchesLevelFilter(item, level) && matchesSearchFilter(item, cleanSearch))
            .sort((a, b) => compareErrorsChronologically(a, b, sortOrder));

        const totalCount = filtered.length;
        const totalPages = Math.max(1, Math.ceil(totalCount / safePageSize));
        const resolvedPage = Math.min(Math.max(1, Number(page) || 1), totalPages);
        const from = (resolvedPage - 1) * safePageSize;

        return {
            items: filtered.slice(from, from + safePageSize),
            totalCount,
            page: resolvedPage,
            pageSize: safePageSize,
            totalPages,
            counts: {
                total: validLocal.length,
                errors: validLocal.filter(item => matchesLevelFilter(item, 'error')).length,
                warnings: validLocal.filter(item => matchesLevelFilter(item, 'warning')).length,
            },
            source: 'local',
        };
    }

    /**
     * Fetch a server-paginated, chronologically ordered page of Sentry errors
     */
    async fetchErrorsPage({ page = 1, pageSize = DEFAULT_PAGE_SIZE, level = 'all', search = '', sortOrder = 'desc' } = {}) {
        const safePage = Math.max(1, Number(page) || 1);
        const safePageSize = Math.min(100, Math.max(5, Number(pageSize) || DEFAULT_PAGE_SIZE));
        const safeSortOrder = sortOrder === 'asc' ? 'asc' : 'desc';
        const ascending = safeSortOrder === 'asc';

        if (!supabase) {
            return this.buildLocalPageResult({ page: safePage, pageSize: safePageSize, level, search, sortOrder: safeSortOrder });
        }

        try {
            const buildPageQuery = (fromIdx, toIdx) => {
                const base = supabase
                    .from('sentry_errors')
                    .select(SENTRY_ERROR_COLUMNS, { count: 'exact' });
                return applyCloudFilters(base, level, search)
                    .order('created_at', { ascending })
                    .order('id', { ascending })
                    .range(fromIdx, toIdx);
            };

            const from = (safePage - 1) * safePageSize;
            const to = from + safePageSize - 1;

            const [pageRes, totalCountRes, errorCountRes, warnCountRes] = await Promise.all([
                buildPageQuery(from, to),
                excludeCancellations(supabase.from('sentry_errors').select('id', { count: 'exact', head: true })),
                excludeCancellations(supabase.from('sentry_errors').select('id', { count: 'exact', head: true }).in('level', ['error', 'fatal'])),
                excludeCancellations(supabase.from('sentry_errors').select('id', { count: 'exact', head: true }).in('level', ['warning', 'warn'])),
            ]);

            if (pageRes.error) {
                throw pageRes.error;
            }

            const totalCount = Number(pageRes.count ?? 0);
            const totalPages = Math.max(1, Math.ceil(totalCount / safePageSize));
            let resolvedPage = safePage;
            let rawRows = Array.isArray(pageRes.data) ? pageRes.data : [];

            if (totalCount > 0 && safePage > totalPages) {
                resolvedPage = totalPages;
                const clampedFrom = (resolvedPage - 1) * safePageSize;
                const clampedRes = await buildPageQuery(clampedFrom, clampedFrom + safePageSize - 1);
                if (!clampedRes.error && Array.isArray(clampedRes.data)) {
                    rawRows = clampedRes.data;
                }
            }

            const items = rawRows
                .filter(item =>
                    !isUserCancellationError(item) &&
                    !isUserCancellationError(item.message) &&
                    !isUserCancellationError(item.stack)
                )
                .map(normalizeCloudRow)
                .sort((a, b) => compareErrorsChronologically(a, b, safeSortOrder));

            return {
                items,
                totalCount,
                page: resolvedPage,
                pageSize: safePageSize,
                totalPages,
                counts: {
                    total: Number(totalCountRes?.count ?? totalCount),
                    errors: Number(errorCountRes?.count ?? 0),
                    warnings: Number(warnCountRes?.count ?? 0),
                },
                source: 'cloud',
            };
        } catch (e) {
            return this.buildLocalPageResult({ page: safePage, pageSize: safePageSize, level, search, sortOrder: safeSortOrder });
        }
    }

    /**
     * Retrieve full error logs (used for JSON export / legacy callers)
     */
    async fetchAllErrors() {
        this.loadLocalLogs();
        let cloudErrors = [];

        if (supabase) {
            try {
                const { data, error } = await excludeCancellations(
                    supabase
                        .from('sentry_errors')
                        .select(SENTRY_ERROR_COLUMNS)
                )
                    .order('created_at', { ascending: false })
                    .order('id', { ascending: false })
                    .limit(1000);

                if (!error && Array.isArray(data)) {
                    cloudErrors = data
                        .filter(item =>
                            !isUserCancellationError(item) &&
                            !isUserCancellationError(item.message) &&
                            !isUserCancellationError(item.stack)
                        )
                        .map(normalizeCloudRow);
                }
            } catch (e) {
                // Table doesn't exist or offline — fallback to local logs
            }
        }

        const mergedMap = new Map();
        [...cloudErrors, ...this.memoryLogs].forEach(item => {
            if (
                item &&
                item.id &&
                !mergedMap.has(item.id) &&
                !isUserCancellationError(item) &&
                !isUserCancellationError(item.message) &&
                !isUserCancellationError(item.stack)
            ) {
                mergedMap.set(item.id, item);
            }
        });

        return Array.from(mergedMap.values()).sort((a, b) => compareErrorsChronologically(a, b, 'desc'));
    }

    /**
     * Clear all recorded errors locally and in cloud
     */
    async clearErrors() {
        this.memoryLogs = [];
        if (typeof window !== 'undefined') {
            try {
                localStorage.removeItem(STORAGE_KEY);
            } catch (e) {}
        }

        if (supabase) {
            try {
                await supabase.from('sentry_errors').delete().neq('id', '00000000-0000-0000-0000-000000000000');
            } catch (e) {}
        }

        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('spendlore:sentry-error-cleared'));
        }
    }
}

export const sentryLogger = new SentryLogger();
export default sentryLogger;
