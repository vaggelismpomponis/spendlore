import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
    sentryLogger,
    compareErrorsChronologically,
    sanitizeSearchTerm,
    SENTRY_ERROR_COLUMNS,
} from '../sentryLogger';
import { supabase } from '../../supabase';

describe('sentryLogger chronological sorting & full-stack pagination', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
        sentryLogger.memoryLogs = [];
    });

    it('sorts errors strictly chronologically with deterministic id tie-breaker', () => {
        const items = [
            { id: 'b', timestamp: '2026-11-29T10:00:00Z' },
            { id: 'a', timestamp: '2026-11-29T10:00:00Z' },
            { id: 'c', timestamp: '2026-11-30T08:00:00Z' },
            { id: 'd', timestamp: '2026-11-28T08:00:00Z' },
        ];

        const desc = [...items].sort((x, y) => compareErrorsChronologically(x, y, 'desc'));
        expect(desc.map(i => i.id)).toEqual(['c', 'b', 'a', 'd']);

        const asc = [...items].sort((x, y) => compareErrorsChronologically(x, y, 'asc'));
        expect(asc.map(i => i.id)).toEqual(['d', 'a', 'b', 'c']);
    });

    it('sanitizes PostgREST filter delimiters from search input', () => {
        expect(sanitizeSearchTerm('  TypeError(foo, bar)  ')).toBe('TypeError foo bar');
        expect(sanitizeSearchTerm('')).toBe('');
    });

    it('queries Supabase with explicit columns, chronological order, range, and global counts', async () => {
        const rangeSpy = vi.fn().mockResolvedValue({
            data: [
                {
                    id: 'uuid-2',
                    event_id: 'evt-2',
                    message: 'Second newest error',
                    level: 'error',
                    context: 'Router',
                    stack: 'at Router',
                    url: '/stats',
                    user_email: 'a@b.com',
                    user_id: 'u1',
                    metadata: null,
                    created_at: '2026-11-30T09:00:00Z',
                },
            ],
            count: 45,
            error: null,
        });

        let queryIndex = 0;
        const makeChain = () => {
            const idx = queryIndex++;
            const chain = {
                select: vi.fn((cols, opts) => {
                    if (idx === 0) {
                        expect(cols).toBe(SENTRY_ERROR_COLUMNS);
                        expect(opts).toEqual({ count: 'exact' });
                    }
                    return chain;
                }),
                not: vi.fn(() => chain),
                in: vi.fn(() => chain),
                or: vi.fn(() => chain),
                order: vi.fn(() => chain),
                range: rangeSpy,
            };
            if (idx > 0) {
                const countsByCall = [45, 40, 5];
                chain.then = (resolve) =>
                    Promise.resolve({ count: countsByCall[idx - 1], error: null }).then(resolve);
            }
            return chain;
        };

        supabase.from.mockImplementation(() => makeChain());

        const res = await sentryLogger.fetchErrorsPage({
            page: 2,
            pageSize: 20,
            level: 'error',
            search: 'TypeError',
            sortOrder: 'desc',
        });

        expect(rangeSpy).toHaveBeenCalledWith(20, 39);
        expect(res.source).toBe('cloud');
        expect(res.page).toBe(2);
        expect(res.totalCount).toBe(45);
        expect(res.totalPages).toBe(3);
        expect(res.counts).toEqual({ total: 45, errors: 40, warnings: 5 });
        expect(res.items).toHaveLength(1);
        expect(res.items[0].id).toBe('evt-2');
    });

    it('falls back to local chronological pagination when Supabase query errors', async () => {
        localStorage.setItem(
            'spendlore_sentry_errors',
            JSON.stringify(
                Array.from({ length: 12 }, (_, idx) => ({
                    id: `local-${idx + 1}`,
                    message: `Local error ${idx + 1}`,
                    level: idx % 2 === 0 ? 'error' : 'warning',
                    context: 'Local',
                    timestamp: new Date(Date.UTC(2026, 10, 30, 8, idx, 0)).toISOString(),
                    stack: 'stack',
                }))
            )
        );

        supabase.from.mockImplementation(() => ({
            select: vi.fn(() => Promise.resolve({ data: null, error: new Error('offline') })),
        }));

        const res = await sentryLogger.fetchErrorsPage({
            page: 2,
            pageSize: 5,
            level: 'all',
            sortOrder: 'asc',
        });

        expect(res.source).toBe('local');
        expect(res.totalCount).toBe(12);
        expect(res.totalPages).toBe(3);
        expect(res.items).toHaveLength(5);
        expect(res.items[0].id).toBe('local-6');
        expect(res.counts).toEqual({ total: 12, errors: 6, warnings: 6 });
    });
});
