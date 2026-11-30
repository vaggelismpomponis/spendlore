import React, { useState, useMemo, useEffect } from 'react';
import {
    Search, ChevronRight, MoreVertical, ExternalLink, Mail, Copy, FileText,
    Users, ArrowUpDown, Smartphone, Monitor, Globe, Clock, ShieldCheck, ShieldAlert,
    Download, Trash2
} from 'lucide-react';
import ProBadge from '../ProBadge';
import AdminPaginationBar from './AdminPaginationBar';

const getTimeAgo = (dateStr, translate = (k) => k) => {
    if (!dateStr) return null;
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    const hours = Math.floor(mins / 60);
    const days = Math.floor(hours / 24);
    if (mins < 2) return translate('admin_just_now') || 'just now';
    if (mins < 60) return translate('admin_mins_ago', { mins }) || `${mins}m ago`;
    if (hours < 24) return translate('admin_hours_ago', { hours }) || `${hours}h ago`;
    if (days < 30) return translate('admin_days_ago', { days }) || `${days}d ago`;
    return new Date(dateStr).toLocaleDateString();
};

const formatDate = (dateStr) => {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
};

const UserRow = ({ profile, onProfileClick, onSubClick, onDropdownAction, activeDropdown, setActiveDropdown, translate = (k) => k, sessions }) => {
    const lastActive = profile.latest_session?.last_active;
    const sessionCount = sessions.filter(s => s.user_id === profile.id).length;
    const isOnline = lastActive && (Date.now() - new Date(lastActive).getTime()) < 15 * 60 * 1000;

    const deviceIcon = () => {
        const d = profile.latest_session?.device || '';
        if (d.includes('iPhone') || d.includes('Android') || d.includes('Mobile')) return <Smartphone size={11} />;
        if (d.includes('Windows') || d.includes('Mac') || d.includes('Linux')) return <Monitor size={11} />;
        return <Globe size={11} />;
    };

    const isDropdownOpen = activeDropdown === profile.id;

    useEffect(() => {
        if (!isDropdownOpen) return;
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') setActiveDropdown(null);
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isDropdownOpen, setActiveDropdown]);

    return (
        <div
            onClick={() => onProfileClick(profile)}
            className={`group relative hover:bg-gray-50/80 dark:hover:bg-white/[0.03] transition-colors cursor-pointer ${isDropdownOpen ? 'z-30' : 'z-0'}`}
        >
            <div className="flex items-center gap-3.5 px-4 sm:px-5 py-3.5">
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                        {isOnline && <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" title="Online" />}
                        <p className="text-[13px] font-bold text-gray-900 dark:text-white leading-tight truncate">
                            {profile.display_name || profile.latest_session?.display_name || profile.email?.split('@')[0]}
                        </p>
                        {profile.subscription_status === 'pro' && <ProBadge />}
                        {profile.subscription_status === 'canceled' && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-rose-100 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 uppercase tracking-wider shrink-0">
                                {translate('admin_canceled') || 'Canceled'}
                            </span>
                        )}
                    </div>
                    <p className="text-[11px] text-gray-400 truncate mt-0.5">{profile.email}</p>
                    <div className="flex items-center gap-2 mt-1 flex-wrap text-[11px] text-gray-400">
                        {profile.created_at && (
                            <span>{translate('admin_joined') || 'Joined'} {formatDate(profile.created_at)}</span>
                        )}
                        {lastActive && (
                            <>
                                <span className="text-gray-300 dark:text-white/10">&middot;</span>
                                <span className="inline-flex items-center gap-1">
                                    <Clock size={10} />
                                    {getTimeAgo(lastActive, translate)}
                                </span>
                            </>
                        )}
                        {profile.latest_session?.device && (
                            <>
                                <span className="text-gray-300 dark:text-white/10">&middot;</span>
                                <span className="inline-flex items-center gap-1">
                                    {deviceIcon()}
                                    <span className="truncate max-w-[140px]">{profile.latest_session.device}</span>
                                </span>
                            </>
                        )}
                    </div>
                </div>

                <div className="shrink-0 flex items-center gap-3" onClick={e => e.stopPropagation()}>
                    <div className="hidden sm:flex items-center gap-4 text-right tabular-nums mr-1">
                        {profile.stats?.transactions > 0 && (
                            <div>
                                <span className="block text-xs font-extrabold text-gray-900 dark:text-white leading-none">{profile.stats.transactions}</span>
                                <span className="text-[10px] uppercase font-semibold text-gray-400">{translate('admin_txs_count') || 'txs'}</span>
                            </div>
                        )}
                        {sessionCount > 0 && (
                            <div>
                                <span className="block text-xs font-extrabold text-gray-900 dark:text-white leading-none">{sessionCount}</span>
                                <span className="text-[10px] uppercase font-semibold text-gray-400">{translate('admin_session_count') || 'sess.'}</span>
                            </div>
                        )}
                    </div>

                    <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onSubClick(profile, profile.subscription_status === 'pro' ? 'free' : 'pro'); }}
                        className={`hidden sm:block px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors border whitespace-nowrap ${
                            profile.subscription_status === 'pro'
                                ? 'border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-500/30 dark:hover:bg-rose-500/10 dark:text-rose-400'
                                : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-500/30 dark:hover:bg-emerald-500/10 dark:text-emerald-400'
                        }`}
                    >
                        {profile.subscription_status === 'pro' ? translate('admin_revoke_pro') : translate('admin_grant_pro')}
                    </button>

                    <div className="relative">
                        <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setActiveDropdown(isDropdownOpen ? null : profile.id); }}
                            className={`p-1.5 rounded-lg transition-colors ${
                                isDropdownOpen
                                    ? 'bg-gray-200 dark:bg-white/20 text-gray-900 dark:text-white'
                                    : 'text-gray-400 hover:bg-gray-100 dark:hover:bg-white/10 hover:text-gray-700 dark:hover:text-gray-200'
                            }`}
                            aria-label="User actions"
                        >
                            <MoreVertical size={15} />
                        </button>
                        {isDropdownOpen && (
                            <>
                                <div className="fixed inset-0 z-40" onClick={(e) => { e.stopPropagation(); setActiveDropdown(null); }} />
                                <div className="absolute right-0 top-full mt-1.5 w-52 bg-white dark:bg-surface-dark2 border border-gray-200 dark:border-white/10 rounded-xl shadow-lg z-50 overflow-hidden py-1.5 animate-fade-in">
                                    <button
                                        type="button"
                                        onClick={(e) => { e.stopPropagation(); onSubClick(profile, profile.subscription_status === 'pro' ? 'free' : 'pro'); setActiveDropdown(null); }}
                                        className="sm:hidden w-full text-left px-4 py-2 text-xs text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/5 flex items-center gap-2.5 font-medium"
                                    >
                                        {profile.subscription_status === 'pro' ? (
                                            <>
                                                <ShieldAlert size={14} className="text-rose-500 shrink-0" />
                                                <span>{translate('admin_revoke_pro') || 'Revoke Pro'}</span>
                                            </>
                                        ) : (
                                            <>
                                                <ShieldCheck size={14} className="text-emerald-500 shrink-0" />
                                                <span>{translate('admin_grant_pro') || 'Grant Pro'}</span>
                                            </>
                                        )}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={(e) => { e.stopPropagation(); onDropdownAction('stripe', profile); setActiveDropdown(null); }}
                                        className="w-full text-left px-4 py-2 text-xs text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/5 flex items-center gap-2.5 font-medium"
                                    >
                                        <ExternalLink size={14} className="text-gray-400 shrink-0" />
                                        <span>{translate('admin_view_on_stripe')}</span>
                                    </button>
                                    <a
                                        href={`mailto:${profile.email}`}
                                        onClick={(e) => { e.stopPropagation(); setActiveDropdown(null); }}
                                        className="w-full text-left px-4 py-2 text-xs text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/5 flex items-center gap-2.5 font-medium"
                                    >
                                        <Mail size={14} className="text-gray-400 shrink-0" />
                                        <span>{translate('admin_send_email')}</span>
                                    </a>
                                    <button
                                        type="button"
                                        onClick={(e) => { e.stopPropagation(); onDropdownAction('copyId', profile); setActiveDropdown(null); }}
                                        className="w-full text-left px-4 py-2 text-xs text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/5 flex items-center gap-2.5 font-medium"
                                    >
                                        <Copy size={14} className="text-gray-400 shrink-0" />
                                        <span>{translate('admin_copy_user_id')}</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={(e) => { e.stopPropagation(); onDropdownAction('notes', profile); setActiveDropdown(null); }}
                                        className="w-full text-left px-4 py-2 text-xs text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/5 flex items-center gap-2.5 font-medium border-t border-gray-100 dark:border-white/5"
                                    >
                                        <FileText size={14} className="text-gray-400 shrink-0" />
                                        <span>{translate('admin_notes')}</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={(e) => { e.stopPropagation(); onDropdownAction('delete', profile); setActiveDropdown(null); }}
                                        className="w-full text-left px-4 py-2 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 flex items-center gap-2.5 font-bold border-t border-gray-100 dark:border-white/5"
                                    >
                                        <Trash2 size={14} className="text-rose-500 shrink-0" />
                                        <span>{translate('admin_delete_user') || 'Delete User'}</span>
                                    </button>
                                </div>
                            </>
                        )}
                    </div>
                    <ChevronRight size={14} className="text-gray-300 dark:text-gray-600 group-hover:text-gray-900 dark:group-hover:text-white transition-colors" />
                </div>
            </div>
        </div>
    );
};

const AdminUsersList = ({
    profiles = [],
    sessions = [],
    onProfileClick,
    onSubClick,
    onDropdownAction,
    activeDropdown,
    setActiveDropdown,
    translate = (k) => k
}) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [filter, setFilter] = useState('all');
    const [sortBy, setSortBy] = useState('joined');
    const [sortDir, setSortDir] = useState('desc');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);

    const sessionCountMap = useMemo(() => {
        return sessions.reduce((acc, s) => {
            acc[s.user_id] = (acc[s.user_id] || 0) + 1;
            return acc;
        }, {});
    }, [sessions]);

    const proCount = useMemo(() => profiles.filter(p => p.subscription_status === 'pro').length, [profiles]);
    const freeCount = useMemo(() => profiles.filter(p => p.subscription_status === 'free').length, [profiles]);
    const sevenDaysAgo = useMemo(() => new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), []);
    const active7Count = useMemo(() => {
        return profiles.filter(p => {
            const last = p.latest_session?.last_active;
            return last && new Date(last) >= sevenDaysAgo;
        }).length;
    }, [profiles, sevenDaysAgo]);

    const handleExportUsers = () => {
        try {
            const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(profiles, null, 2));
            const downloadAnchor = document.createElement('a');
            downloadAnchor.setAttribute('href', dataStr);
            downloadAnchor.setAttribute('download', `spendlore-users-${new Date().toISOString().slice(0, 10)}.json`);
            document.body.appendChild(downloadAnchor);
            downloadAnchor.click();
            downloadAnchor.remove();
        } catch (e) {
            console.error('Export users error:', e);
        }
    };

    const filtered = useMemo(() => {
        let list = profiles.filter(p => {
            const matchFilter = filter === 'all' || p.subscription_status === filter;
            const q = searchTerm.toLowerCase();
            const matchSearch = !q || (p.email || '').toLowerCase().includes(q) || (p.display_name || '').toLowerCase().includes(q);
            return matchFilter && matchSearch;
        });

        list = [...list].sort((a, b) => {
            let va, vb;
            if (sortBy === 'name') {
                va = (a.display_name || a.email || '').toLowerCase();
                vb = (b.display_name || b.email || '').toLowerCase();
            } else if (sortBy === 'active') {
                va = new Date(a.latest_session?.last_active || 0).getTime();
                vb = new Date(b.latest_session?.last_active || 0).getTime();
            } else if (sortBy === 'sessions') {
                va = sessionCountMap[a.id] || 0;
                vb = sessionCountMap[b.id] || 0;
            } else {
                va = new Date(a.created_at || 0).getTime();
                vb = new Date(b.created_at || 0).getTime();
            }
            return sortDir === 'asc' ? (va > vb ? 1 : -1) : (va < vb ? 1 : -1);
        });
        return list;
    }, [profiles, filter, searchTerm, sortBy, sortDir, sessionCountMap]);

    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const safePage = Math.min(page, totalPages);
    const pagedUsers = useMemo(() => {
        const start = (safePage - 1) * pageSize;
        return filtered.slice(start, start + pageSize);
    }, [filtered, safePage, pageSize]);

    const toggleSort = (col) => {
        if (sortBy === col) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
        else { setSortBy(col); setSortDir('desc'); }
        setPage(1);
    };

    const SortBtn = ({ col, label }) => (
        <button
            type="button"
            onClick={() => toggleSort(col)}
            className={`flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider px-2.5 py-1.5 rounded-lg transition-colors ${
                sortBy === col
                    ? 'bg-white dark:bg-surface-dark3 text-gray-900 dark:text-white shadow-xs'
                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
            }`}
        >
            <span>{label}</span>
            <ArrowUpDown size={10} className={sortBy === col ? 'opacity-100' : 'opacity-40'} />
        </button>
    );

    return (
        <div className="space-y-5 animate-fade-in">

            {/* ─────── Compact Header Row ─────── */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-gray-950 dark:text-white tracking-tight">
                        {translate('admin_users_hub_title') || 'User Accounts & Subscriptions'}
                    </h2>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        {translate('admin_users_hub_subtitle') || 'Directory of registered accounts, subscription tiers, and session activity'}
                    </p>
                </div>
                {profiles.length > 0 && (
                    <button
                        type="button"
                        onClick={handleExportUsers}
                        className="px-3.5 py-2 rounded-lg bg-white dark:bg-surface-dark2 hover:bg-gray-50 dark:hover:bg-white/10 border border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-200 font-semibold text-xs inline-flex items-center gap-2 active:scale-95 transition-all w-fit shrink-0"
                    >
                        <Download size={14} />
                        <span>{translate('admin_export_directory') || 'Export Directory'}</span>
                    </button>
                )}
            </div>

            {/* ─────── Unified 4-Column Hairline KPI Strip ─────── */}
            <div className="bg-white dark:bg-surface-dark2 rounded-xl border border-gray-200 dark:border-white/10 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-gray-200 dark:divide-white/10">
                <div className="p-4">
                    <span className="block text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest">
                        {translate('admin_total_accounts') || 'Total Accounts'}
                    </span>
                    <span className="block text-xl font-extrabold text-gray-950 dark:text-white mt-1 tabular-nums">{profiles.length}</span>
                </div>
                <div className="p-4">
                    <span className="block text-[11px] font-bold text-sky-600 dark:text-sky-400 uppercase tracking-widest">
                        {translate('admin_pro_subscribers') || 'Pro Subscribers'}
                    </span>
                    <span className="block text-xl font-extrabold text-sky-600 dark:text-sky-400 mt-1 tabular-nums">{proCount}</span>
                </div>
                <div className="p-4">
                    <span className="block text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest">
                        {translate('admin_free_accounts') || 'Free Accounts'}
                    </span>
                    <span className="block text-xl font-extrabold text-gray-950 dark:text-white mt-1 tabular-nums">{freeCount}</span>
                </div>
                <div className="p-4">
                    <span className="block text-[11px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-widest">
                        {translate('admin_active_7d') || 'Active (7 Days)'}
                    </span>
                    <span className="block text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">{active7Count}</span>
                </div>
            </div>

            {/* ─────── Search & Action Controls Toolbar ─────── */}
            <div className="bg-white dark:bg-surface-dark2 p-3.5 rounded-xl border border-gray-200 dark:border-white/10 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
                <div className="relative flex-1">
                    <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                        type="text"
                        placeholder={translate('admin_search_users_placeholder') || 'Search users by name or email…'}
                        value={searchTerm}
                        onChange={e => { setSearchTerm(e.target.value); setPage(1); }}
                        className="w-full pl-10 pr-4 py-2 bg-gray-50 dark:bg-white/[0.04] border border-gray-200 dark:border-white/10 rounded-lg text-xs font-medium text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-1 focus:ring-gray-950 dark:focus:ring-white transition-all"
                    />
                </div>

                <div className="flex items-center gap-2 flex-wrap justify-between md:justify-end">
                    <div className="flex bg-gray-100 dark:bg-white/[0.06] p-1 rounded-lg gap-1">
                        {[
                            { key: 'all', label: `${translate('admin_all') || 'All'} (${profiles.length})` },
                            { key: 'pro', label: `Pro (${proCount})` },
                            { key: 'free', label: `${translate('admin_free_tier') || 'Free'} (${freeCount})` }
                        ].map(tab => (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => { setFilter(tab.key); setPage(1); }}
                                className={`px-3 py-1 rounded-md text-xs font-bold transition-colors ${
                                    filter === tab.key
                                        ? 'bg-white dark:bg-surface-dark3 text-gray-900 dark:text-white shadow-xs'
                                        : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    <div className="hidden lg:flex items-center gap-1 bg-gray-100 dark:bg-white/[0.06] p-1 rounded-lg">
                        <SortBtn col="joined" label={translate('admin_sort_joined') || 'Joined'} />
                        <SortBtn col="active" label={translate('admin_sort_active') || 'Active'} />
                        <SortBtn col="sessions" label={translate('admin_sort_sessions') || 'Sessions'} />
                        <SortBtn col="name" label={translate('admin_sort_name') || 'Name'} />
                    </div>
                </div>
            </div>

            {/* ─────── Unified Directory Container ─────── */}
            {filtered.length === 0 ? (
                <div className="p-12 text-center bg-white dark:bg-surface-dark2 rounded-xl border border-gray-200 dark:border-white/10">
                    <Users size={24} className="text-gray-400 mx-auto mb-2.5" />
                    <p className="text-sm font-bold text-gray-900 dark:text-white mb-1">{translate('admin_no_users')}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 max-w-md mx-auto">
                        {translate('admin_no_users_match') || 'No registered accounts match your current filter and search query.'}
                    </p>
                </div>
            ) : (
                <div className="space-y-3">
                    <div className="bg-white dark:bg-surface-dark2 rounded-xl border border-gray-200 dark:border-white/10 divide-y divide-gray-100 dark:divide-white/[0.06]">
                        {pagedUsers.map(profile => (
                            <UserRow
                                key={profile.id}
                                profile={profile}
                                sessions={sessions}
                                onProfileClick={onProfileClick}
                                onSubClick={onSubClick}
                                onDropdownAction={onDropdownAction}
                                activeDropdown={activeDropdown}
                                setActiveDropdown={setActiveDropdown}
                                translate={translate}
                            />
                        ))}
                    </div>

                    <AdminPaginationBar
                        page={safePage}
                        pageSize={pageSize}
                        totalCount={filtered.length}
                        totalPages={totalPages}
                        onPageChange={setPage}
                        onPageSizeChange={(size) => { setPageSize(size); setPage(1); }}
                        translate={translate}
                    />
                </div>
            )}
        </div>
    );
};

export default AdminUsersList;
