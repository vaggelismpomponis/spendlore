import React from 'react';
import { Headphones, Clock, CheckCircle2, Inbox } from 'lucide-react';

const AdminTicketStats = ({ tickets = [], translate = (k) => k }) => {
    const openCount = tickets.filter(t => (t.status || 'open') === 'open').length;
    const inProgressCount = tickets.filter(t => t.status === 'in_progress').length;
    const resolvedCount = tickets.filter(t => t.status === 'resolved').length;
    const supportCount = tickets.filter(t => t.type === 'support' || (t.message || '').includes('[Support]')).length;

    return (
        <div className="bg-white dark:bg-surface-dark2 rounded-xl border border-gray-200 dark:border-white/10 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-gray-200 dark:divide-white/10">
            <div className="p-4">
                <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 uppercase tracking-widest">
                        {translate('admin_ticket_stats_open') || 'Open Tickets'}
                    </span>
                    <Clock size={14} className="text-amber-500" />
                </div>
                <span className="block text-xl font-extrabold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
                    {openCount}
                </span>
            </div>

            <div className="p-4">
                <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-sky-600 dark:text-sky-400 uppercase tracking-widest">
                        {translate('admin_ticket_stats_in_progress') || 'In Progress'}
                    </span>
                    <Inbox size={14} className="text-sky-500" />
                </div>
                <span className="block text-xl font-extrabold text-sky-600 dark:text-sky-400 mt-1 tabular-nums">
                    {inProgressCount}
                </span>
            </div>

            <div className="p-4">
                <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-widest">
                        {translate('admin_ticket_stats_resolved') || 'Resolved'}
                    </span>
                    <CheckCircle2 size={14} className="text-emerald-500" />
                </div>
                <span className="block text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                    {resolvedCount}
                </span>
            </div>

            <div className="p-4">
                <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest">
                        {translate('admin_ticket_stats_support') || 'Direct Support'}
                    </span>
                    <Headphones size={14} className="text-gray-400" />
                </div>
                <span className="block text-xl font-extrabold text-gray-950 dark:text-white mt-1 tabular-nums">
                    {supportCount} <span className="text-xs font-medium text-gray-400">/ {tickets.length} {translate('admin_total_label') || 'total'}</span>
                </span>
            </div>
        </div>
    );
};

export default AdminTicketStats;
