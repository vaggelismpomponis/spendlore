import React from 'react';
import { ChevronsLeft, ChevronLeft, ChevronRight, ChevronsRight } from 'lucide-react';

const resolveTranslation = (translateFn, key, fallback, params) => {
    let text = fallback !== undefined ? fallback : key;
    if (typeof translateFn === 'function') {
        const val = translateFn(key, params);
        if (val && val !== key) text = val;
    }
    if (params && typeof text === 'string') {
        Object.keys(params).forEach((param) => {
            text = text.replace(`{${param}}`, String(params[param]));
        });
    }
    return text;
};

function getPageNumbers(currentPage, totalPages) {
    if (totalPages <= 7) {
        return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages = [1];
    const start = Math.max(2, currentPage - 1);
    const end = Math.min(totalPages - 1, currentPage + 1);

    if (start > 2) pages.push('ellipsis-left');
    for (let p = start; p <= end; p += 1) pages.push(p);
    if (end < totalPages - 1) pages.push('ellipsis-right');
    pages.push(totalPages);
    return pages;
}

const navBtnCls =
    'p-2 rounded-lg border border-gray-200 dark:border-white/10 bg-white dark:bg-surface-dark3 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/10 disabled:opacity-40 disabled:pointer-events-none transition-colors';

export default function AdminPaginationBar({
    page = 1,
    pageSize = 20,
    totalCount = 0,
    totalPages = 1,
    loading = false,
    onPageChange,
    onPageSizeChange,
    pageSizeOptions = [10, 20, 50, 100],
    translate = (k) => k,
}) {
    if (totalCount <= 0) return null;

    const safeTotalPages = Math.max(1, totalPages);
    const safePage = Math.min(Math.max(1, page), safeTotalPages);
    const from = (safePage - 1) * pageSize + 1;
    const to = Math.min(safePage * pageSize, totalCount);
    const pageItems = getPageNumbers(safePage, safeTotalPages);

    const t = (k, fb, p) => resolveTranslation(translate, k, fb, p);

    return (
        <div className="bg-white dark:bg-surface-dark2 p-3.5 sm:p-4 rounded-2xl border border-gray-200 dark:border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 text-xs text-gray-600 dark:text-gray-300 font-medium">
                <span className="tabular-nums">
                    {t('admin_showing_range', `Showing ${from}–${to} of ${totalCount}`, { from, to, total: totalCount })}
                </span>
                {typeof onPageSizeChange === 'function' && (
                    <label className="flex items-center gap-1.5">
                        <select
                            aria-label={t('admin_per_page', 'per page')}
                            value={pageSize}
                            disabled={loading}
                            onChange={(e) => onPageSizeChange(Number(e.target.value))}
                            className="py-1.5 px-2.5 bg-gray-50 dark:bg-surface-dark3 border border-gray-200 dark:border-white/10 rounded-lg text-xs font-bold text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-gray-950 dark:focus:ring-white disabled:opacity-50"
                        >
                            {pageSizeOptions.map((opt) => (
                                <option key={opt} value={opt}>{opt}</option>
                            ))}
                        </select>
                        <span className="text-[11px] text-gray-500 dark:text-gray-400">
                            {t('admin_per_page', 'per page')}
                        </span>
                    </label>
                )}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap justify-center">
                <button
                    type="button"
                    onClick={() => onPageChange?.(1)}
                    disabled={loading || safePage <= 1}
                    aria-label={t('admin_first_page', 'First page')}
                    className={navBtnCls}
                >
                    <ChevronsLeft size={14} />
                </button>
                <button
                    type="button"
                    onClick={() => onPageChange?.(safePage - 1)}
                    disabled={loading || safePage <= 1}
                    aria-label={t('admin_prev_page', 'Previous page')}
                    className={navBtnCls}
                >
                    <ChevronLeft size={14} />
                </button>

                <div className="hidden sm:flex items-center gap-1">
                    {pageItems.map((item) =>
                        typeof item === 'string' ? (
                            <span key={item} className="px-1.5 text-xs text-gray-400 select-none">…</span>
                        ) : (
                            <button
                                key={item}
                                type="button"
                                onClick={() => onPageChange?.(item)}
                                disabled={loading}
                                aria-current={item === safePage ? 'page' : undefined}
                                className={`min-w-[32px] h-8 px-2 rounded-lg text-xs font-bold tabular-nums transition-colors ${
                                    item === safePage
                                        ? 'bg-gray-900 text-white dark:bg-white dark:text-gray-900'
                                        : 'border border-gray-200 dark:border-white/10 bg-white dark:bg-surface-dark3 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/10'
                                }`}
                            >
                                {item}
                            </button>
                        )
                    )}
                </div>

                <span className="sm:hidden px-2 text-xs font-bold text-gray-700 dark:text-gray-200 tabular-nums">
                    {t('admin_page_of', `Page ${safePage} of ${safeTotalPages}`, { page: safePage, total: safeTotalPages })}
                </span>

                <button
                    type="button"
                    onClick={() => onPageChange?.(safePage + 1)}
                    disabled={loading || safePage >= safeTotalPages}
                    aria-label={t('admin_next_page', 'Next page')}
                    className={navBtnCls}
                >
                    <ChevronRight size={14} />
                </button>
                <button
                    type="button"
                    onClick={() => onPageChange?.(safeTotalPages)}
                    disabled={loading || safePage >= safeTotalPages}
                    aria-label={t('admin_last_page', 'Last page')}
                    className={navBtnCls}
                >
                    <ChevronsRight size={14} />
                </button>
            </div>
        </div>
    );
}
