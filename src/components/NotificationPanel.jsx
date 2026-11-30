import React, { useState, useRef, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence, useAnimationControls, useMotionValue, useTransform } from "framer-motion";
import {
    Bell, X, CheckCheck, Trash2,
    MoreHorizontal, ChevronDown, Check, CreditCard, Radio
} from "lucide-react";
import { useNotifications } from "../contexts/NotificationContext";
import { useSettings } from "../contexts/SettingsContext";
import { getCategoryTranslation } from "../utils/categoryTranslations";
import {
    formatNotificationTime,
    formatNotificationAmount,
    isBudgetNotification,
    resolveNotificationChannel,
    parseBudgetDetails,
    getSystemPushBadgeLabel,
} from "../utils/notificationFormatters";
import ConfirmationModal from "./ConfirmationModal";
import CategoryIcon from "./CategoryIcon";
import { hapticImpactLight } from "../utils/haptics";

const REVERSE_TITLE_MAP = {
    "Transaction deleted": "notification_deleted",
    "Συναλλαγή διαγράφηκε": "notification_deleted",
    "New expense recorded": "notification_added_expense",
    "Νέο έξοδο καταγράφηκε": "notification_added_expense",
    "New income recorded": "notification_added_income",
    "Νέο εισόδημα καταγράφηκε": "notification_added_income",
    "Transaction edited": "notification_edited",
    "Συναλλαγή τροποποιήθηκε": "notification_edited",
};

function getChannelIcon(channel) {
    switch (channel) {
        case "transactions":
            return CreditCard;
        case "alerts":
            return Bell;
        case "system":
        default:
            return Radio;
    }
}

const BudgetNotificationBody = ({ budgetDetails, isGreek }) => {
    const showProgress = budgetDetails.percentage !== null;
    const hasFooter =
        budgetDetails.spent !== null ||
        budgetDetails.budgetLimit !== null ||
        showProgress ||
        Boolean(budgetDetails.categoryLabel);

    const budgetToneClass = budgetDetails.isExceeded
        ? "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20"
        : "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20";

    return (
        <>
            {budgetDetails.body && budgetDetails.body !== budgetDetails.title && (
                <p className="text-xs sm:text-[13px] text-gray-600 dark:text-gray-300 font-normal leading-relaxed mt-1">
                    {budgetDetails.body}
                </p>
            )}

            {showProgress && (
                <div
                    role="progressbar"
                    aria-valuenow={Math.min(Math.max(budgetDetails.percentage, 0), 100)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="h-1.5 w-full rounded-full bg-gray-200/80 dark:bg-white/10 overflow-hidden mt-2"
                >
                    <div
                        className={`h-full rounded-full transition-all duration-300 ${
                            budgetDetails.isExceeded ? "bg-rose-500" : "bg-amber-500"
                        }`}
                        style={{ width: `${Math.min(Math.max(budgetDetails.percentage, 0), 100)}%` }}
                    />
                </div>
            )}

            {hasFooter && (
                <div className="flex flex-wrap items-center gap-2 mt-2 pt-1.5 border-t border-gray-200/50 dark:border-white/5">
                    {budgetDetails.spent !== null && budgetDetails.budgetLimit !== null ? (
                        <span className={`text-[12px] font-bold px-2 py-0.5 rounded-lg border flex-shrink-0 tabular-nums ${budgetToneClass}`}>
                            <span>{formatNotificationAmount(budgetDetails.spent, budgetDetails.currency)}</span>
                            <span className="font-medium opacity-75">
                                {" / "}
                                {formatNotificationAmount(budgetDetails.budgetLimit, budgetDetails.currency)}
                            </span>
                        </span>
                    ) : budgetDetails.budgetLimit !== null ? (
                        <span className={`text-[12px] font-bold px-2 py-0.5 rounded-lg border flex-shrink-0 tabular-nums ${budgetToneClass}`}>
                            {isGreek ? "Όριο" : "Limit"}:{" "}
                            {formatNotificationAmount(budgetDetails.budgetLimit, budgetDetails.currency)}
                        </span>
                    ) : null}

                    {showProgress && (
                        <span className={`text-[11px] font-extrabold px-2 py-0.5 rounded-lg border flex-shrink-0 tabular-nums ${budgetToneClass}`}>
                            {budgetDetails.percentage}%
                        </span>
                    )}

                    {budgetDetails.categoryLabel && (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-md
                                         bg-white dark:bg-white/[0.08]
                                         text-gray-600 dark:text-gray-300 border border-gray-200/70 dark:border-white/10 flex items-center gap-1.5">
                            {budgetDetails.category && (
                                <CategoryIcon
                                    category={budgetDetails.category}
                                    size={12}
                                    className="shrink-0"
                                />
                            )}
                            <span>{budgetDetails.categoryLabel}</span>
                        </span>
                    )}
                </div>
            )}
        </>
    );
};

const NotificationItem = ({ notif, idx, isOpen, onOpen, onClose, onDelete, t, isGreek }) => {
    const controls = useAnimationControls();
    const x = useMotionValue(0);
    const iconScale = useTransform(x, [-76, -30, 0], [1, 0.85, 0.6]);
    const iconOpacity = useTransform(x, [-76, -20, 0], [1, 0.9, 0]);
    const trayOpacity = useTransform(x, [-76, -10, 0], [1, 0.5, 0]);
    const rightRadius = useTransform(x, [-36, 0], [0, 16]);
    const isDraggingRef = useRef(false);
    const hasMountedRef = useRef(false);

    useEffect(() => {
        if (!hasMountedRef.current) {
            hasMountedRef.current = true;
            return;
        }
        if (isOpen) {
            controls.start({
                x: -76,
                transition: { type: "spring", stiffness: 400, damping: 32, mass: 0.8 },
            });
        } else {
            controls.start({
                x: 0,
                transition: { type: "spring", stiffness: 400, damping: 32, mass: 0.8 },
            });
        }
    }, [isOpen, controls]);

    const handleDragStart = () => {
        isDraggingRef.current = true;
    };

    const handleDragEnd = (_event, info) => {
        setTimeout(() => {
            isDraggingRef.current = false;
        }, 80);

        const shouldOpen = info.offset.x < -28 || info.velocity.x < -180;
        const shouldClose = info.offset.x > 20 || info.velocity.x > 180;

        if (isOpen) {
            if (shouldClose) {
                onClose();
                controls.start({
                    x: 0,
                    transition: { type: "spring", stiffness: 400, damping: 32, mass: 0.8 },
                });
            } else {
                controls.start({
                    x: -76,
                    transition: { type: "spring", stiffness: 400, damping: 32, mass: 0.8 },
                });
            }
        } else if (shouldOpen) {
            onOpen();
            hapticImpactLight();
            controls.start({
                x: -76,
                transition: { type: "spring", stiffness: 400, damping: 32, mass: 0.8 },
            });
        } else {
            controls.start({
                x: 0,
                transition: { type: "spring", stiffness: 400, damping: 32, mass: 0.8 },
            });
        }
    };

    const handleCardClick = (e) => {
        if (isDraggingRef.current) return;
        if (isOpen) {
            e.stopPropagation();
            onClose();
            controls.start({
                x: 0,
                transition: { type: "spring", stiffness: 400, damping: 32, mass: 0.8 },
            });
        }
    };

    const meta = notif.metadata || {};
    const isBudget = isBudgetNotification(notif);
    const budgetDetails = isBudget
        ? parseBudgetDetails(notif, { t, isGreek, getCategoryTranslation })
        : null;

    const hasAmount = !isBudget && meta.amount !== undefined && meta.amount !== null;
    const isExpense = meta.txType === "expense";
    const amountSign = isExpense ? "-" : "+";
    const amountBadgeClass = isExpense
        ? "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20"
        : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20";

    const channel = resolveNotificationChannel(notif);
    const ChannelIconComp = getChannelIcon(channel);
    const timeDisplay = formatNotificationTime(notif.timestamp, isGreek);
    const systemBadgeLabel = getSystemPushBadgeLabel(meta.pushType, meta.source, isGreek);

    // Non-budget title & body resolution with backward compatibility for tests
    const key = REVERSE_TITLE_MAP[notif.message] || notif.message;
    const translated = t(key);
    const isCloudLiteral = meta.source === "push" || meta.source === "broadcast";
    const displayTitle = isBudget
        ? budgetDetails.title
        : (isCloudLiteral
            ? notif.message
            : (translated !== key ? translated : notif.message));

    let bodyText = "";
    if (!isBudget) {
        bodyText = notif.body || meta.body || "";
        if (!bodyText) {
            if (meta.note) {
                bodyText = `"${meta.note}"`;
            } else if (notif.type === "add") {
                bodyText = isGreek
                    ? (isExpense ? "Καταγράφηκε νέο έξοδο στο λογαριασμό σας" : "Προστέθηκε νέο έσοδο στο υπόλοιπό σας")
                    : (isExpense ? "New expense logged in your account" : "New income added to your balance");
            } else if (notif.type === "edit") {
                bodyText = isGreek
                    ? "Οι λεπτομέρειες της συναλλαγής ενημερώθηκαν"
                    : "Transaction details were updated";
            } else if (notif.type === "delete") {
                bodyText = isGreek
                    ? "Η συναλλαγή αφαιρέθηκε από το ιστορικό σας"
                    : "Transaction was removed from your history";
            }
        }
        if (bodyText === displayTitle) {
            bodyText = "";
        }
    }

    return (
        <motion.div
            layout
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{
                opacity: 0,
                height: 0,
                marginBottom: 0,
                scale: 0.95,
                transition: { duration: 0.2, ease: "easeInOut" },
            }}
            transition={{ delay: idx * 0.02 }}
            className="relative overflow-hidden rounded-2xl mb-2.5 select-none bg-transparent"
        >
            {/* Background Delete Action Tray (Revealed on Swipe Left) */}
            <motion.div
                style={{ opacity: trayOpacity }}
                className={`absolute inset-y-0 right-0 w-[84px] bg-rose-600 dark:bg-rose-600 flex items-center justify-center z-0 rounded-r-2xl overflow-hidden ${
                    isOpen ? "pointer-events-auto" : "pointer-events-none"
                }`}
            >
                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        onDelete(notif.id);
                    }}
                    className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-white active:scale-95 transition-transform cursor-pointer"
                    aria-label={t("delete") || "Διαγραφή"}
                    title={t("delete") || "Διαγραφή"}
                >
                    <motion.div
                        style={{ scale: iconScale, opacity: iconOpacity }}
                        className="flex flex-col items-center justify-center gap-1 text-white"
                    >
                        <Trash2 size={20} className="text-white stroke-[2.3]" />
                        <span className="text-[11px] font-extrabold text-white tracking-tight">
                            {t("delete") || "Διαγραφή"}
                        </span>
                    </motion.div>
                </button>
            </motion.div>

            {/* Foreground Swipeable Card (Klarna Inbox Standard) */}
            <motion.div
                style={{
                    x,
                    borderTopRightRadius: rightRadius,
                    borderBottomRightRadius: rightRadius,
                }}
                drag="x"
                dragDirectionLock
                dragConstraints={{ left: -76, right: 0 }}
                dragElastic={{ left: 0.25, right: 0 }}
                animate={controls}
                onDragStart={handleDragStart}
                onDragEnd={handleDragEnd}
                onClick={handleCardClick}
                className={`relative z-10 w-full flex items-start gap-3.5 p-3.5 sm:p-4 rounded-2xl
                            touch-pan-y cursor-grab active:cursor-grabbing
                            border transition-colors duration-150
                            ${!notif.read
                                ? "bg-white dark:bg-surface-dark3 border-gray-200 dark:border-white/10 shadow-xs"
                                : "bg-gray-100 dark:bg-surface-dark2 border-gray-200/50 dark:border-white/5 hover:bg-gray-200/60 dark:hover:bg-white/[0.04]"
                            }`}
            >
                {/* Spendlore Brand Mark Badge (Klarna Circular Icon standard) */}
                <div className="w-10 h-10 rounded-full bg-violet-100 dark:bg-violet-900/30 border border-violet-200/50 dark:border-violet-500/20 flex items-center justify-center shrink-0 p-1.5 overflow-hidden shadow-xs">
                    <img
                        src="/spendlore-mark.png"
                        alt="Spendlore"
                        className="w-full h-full object-contain"
                        onError={(e) => {
                            e.currentTarget.style.display = "none";
                            if (e.currentTarget.nextSibling) {
                                e.currentTarget.nextSibling.style.display = "flex";
                            }
                        }}
                    />
                    <span className="hidden w-full h-full items-center justify-center text-xs font-black text-violet-700 dark:text-violet-300">
                        S
                    </span>
                </div>

                {/* Card Content */}
                <div className="flex-1 min-w-0">
                    {/* Top Row: Title + Channel Badge + Timestamp + Unread Dot */}
                    <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                            <span className="text-[13px] sm:text-sm font-bold text-gray-900 dark:text-white leading-snug">
                                {displayTitle}
                            </span>
                            <span
                                className="w-4 h-4 rounded-full bg-gray-900 text-white dark:bg-white dark:text-gray-950 flex items-center justify-center shrink-0 shadow-xs"
                                title={channel}
                            >
                                <ChannelIconComp size={9} strokeWidth={2.4} />
                            </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 ml-auto pt-0.5">
                            {timeDisplay && (
                                <span className="text-xs text-gray-400 dark:text-gray-500 font-medium tabular-nums">
                                    {timeDisplay}
                                </span>
                            )}
                            {!notif.read && (
                                <span className="w-2 h-2 rounded-full bg-blue-600 dark:bg-blue-400 shrink-0" />
                            )}
                        </div>
                    </div>

                    {isBudget ? (
                        <BudgetNotificationBody budgetDetails={budgetDetails} isGreek={isGreek} />
                    ) : (
                        <>
                            {bodyText && (
                                <p className="text-xs sm:text-[13px] text-gray-600 dark:text-gray-300 font-normal leading-relaxed mt-1">
                                    {bodyText}
                                </p>
                            )}

                            {(meta.category || hasAmount || Boolean(systemBadgeLabel) || (meta.note && bodyText !== `"${meta.note}"`)) && (
                                <div className="flex flex-wrap items-center gap-2 mt-2 pt-1.5 border-t border-gray-200/50 dark:border-white/5">
                                    {hasAmount && (
                                        <span className={`text-[12px] font-bold px-2 py-0.5 rounded-lg border flex-shrink-0 tabular-nums ${amountBadgeClass}`}>
                                            {amountSign}
                                            {formatNotificationAmount(meta.amount, meta.currency || "€")}
                                        </span>
                                    )}
                                    {systemBadgeLabel && (
                                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-md
                                                         bg-white dark:bg-white/[0.08]
                                                         text-gray-600 dark:text-gray-300 border border-gray-200/70 dark:border-white/10 flex items-center gap-1.5">
                                            <ChannelIconComp size={11} className="shrink-0 text-gray-500 dark:text-gray-400" />
                                            <span>{systemBadgeLabel}</span>
                                        </span>
                                    )}
                                    {meta.category && (
                                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-md
                                                         bg-white dark:bg-white/[0.08]
                                                         text-gray-600 dark:text-gray-300 border border-gray-200/70 dark:border-white/10 flex items-center gap-1.5">
                                            <CategoryIcon category={meta.category} size={12} className="shrink-0" />
                                            <span>{getCategoryTranslation(meta.category, t)}</span>
                                        </span>
                                    )}
                                </div>
                            )}
                        </>
                    )}
                </div>
            </motion.div>
        </motion.div>
    );
};

const NotificationPanel = ({ isOpen, onClose }) => {
    const { notifications, markAllRead, clearAll, deleteNotification, unreadCount, refetchNotifications } = useNotifications();
    const { t, language } = useSettings();

    const [swipedId, setSwipedId] = useState(null);
    const [notifToDelete, setNotifToDelete] = useState(null);
    const [showClearAllConfirm, setShowClearAllConfirm] = useState(false);

    const [channelFilter, setChannelFilter] = useState("all"); // 'all' | 'transactions' | 'alerts' | 'system'
    const [dateSort, setDateSort] = useState("newest"); // 'newest' | 'oldest' | 'unread'
    const [showChannelDropdown, setShowChannelDropdown] = useState(false);
    const [showDateDropdown, setShowDateDropdown] = useState(false);
    const [showMoreMenu, setShowMoreMenu] = useState(false);

    const channelDropdownRef = useRef(null);
    const dateDropdownRef = useRef(null);
    const moreMenuRef = useRef(null);

    const isGreek = language
        ? language === "el"
        : (typeof navigator !== "undefined" &&
            (navigator.language?.startsWith("el") ||
                t("language") === "Γλώσσα" ||
                t("notifications_inbox") === "Εισερχόμενα"));

    useEffect(() => {
        if (isOpen) {
            if (refetchNotifications) {
                refetchNotifications();
            }
            markAllRead();
        } else {
            setSwipedId(null);
            setShowChannelDropdown(false);
            setShowDateDropdown(false);
            setShowMoreMenu(false);
        }
    }, [isOpen]);

    // Body scroll lock & Escape handler while modal is open
    useEffect(() => {
        if (!isOpen || typeof document === "undefined") return undefined;

        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";

        const handleKeyDown = (e) => {
            if (e.key === "Escape" && !notifToDelete && !showClearAllConfirm) {
                onClose?.();
            }
        };

        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.body.style.overflow = prevOverflow;
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [isOpen, notifToDelete, showClearAllConfirm, onClose]);

    // Close dropdowns on outside click
    useEffect(() => {
        const handleClickOutside = (e) => {
            if (channelDropdownRef.current && !channelDropdownRef.current.contains(e.target)) {
                setShowChannelDropdown(false);
            }
            if (dateDropdownRef.current && !dateDropdownRef.current.contains(e.target)) {
                setShowDateDropdown(false);
            }
            if (moreMenuRef.current && !moreMenuRef.current.contains(e.target)) {
                setShowMoreMenu(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const handleDelete = (id) => {
        setSwipedId((prev) => (prev === id ? null : prev));
        deleteNotification(id);
    };

    // Filter and Sort Notifications
    const filteredNotifications = useMemo(() => {
        let list = [...notifications];

        if (channelFilter !== "all") {
            list = list.filter((n) => resolveNotificationChannel(n) === channelFilter);
        }

        if (dateSort === "unread") {
            list = list.filter((n) => !n.read);
        } else if (dateSort === "oldest") {
            list.sort((a, b) => new Date(a.timestamp || 0).getTime() - new Date(b.timestamp || 0).getTime());
        } else {
            list.sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());
        }

        return list;
    }, [notifications, channelFilter, dateSort]);

    // Date Grouping (Klarna Standard: "Σήμερα", "Χθες", "9 Νοεμβρίου", etc.)
    const dateGroups = useMemo(() => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);

        const groups = [];
        const map = new Map();

        filteredNotifications.forEach((item) => {
            const d = new Date(item.timestamp || Date.now());
            const dDay = new Date(d);
            dDay.setHours(0, 0, 0, 0);

            let key;
            let title;
            if (dDay.getTime() === today.getTime()) {
                key = "today";
                title = t("date_today") || (isGreek ? "Σήμερα" : "Today");
            } else if (dDay.getTime() === yesterday.getTime()) {
                key = "yesterday";
                title = t("date_yesterday") || (isGreek ? "Χθες" : "Yesterday");
            } else {
                key = dDay.toISOString().split("T")[0];
                title = d.toLocaleDateString(isGreek ? "el-GR" : "en-US", {
                    day: "numeric",
                    month: "long",
                });
            }

            if (!map.has(key)) {
                const groupObj = { key, title, items: [] };
                map.set(key, groupObj);
                groups.push(groupObj);
            }
            map.get(key).items.push(item);
        });

        return groups;
    }, [filteredNotifications, isGreek, t]);

    const getChannelLabel = () => {
        switch (channelFilter) {
            case "transactions":
                return t("filter_transactions") || (isGreek ? "Συναλλαγές" : "Transactions");
            case "alerts":
                return t("filter_alerts") || (isGreek ? "Ειδοποιήσεις" : "Alerts");
            case "system":
                return t("filter_system") || (isGreek ? "Σύστημα" : "System");
            default:
                return t("sent_as") || (isGreek ? "Στάλθηκε ως" : "Sent as");
        }
    };

    const getDateLabel = () => {
        switch (dateSort) {
            case "oldest":
                return t("sort_oldest") || (isGreek ? "Παλαιότερες" : "Oldest");
            case "unread":
                return t("sort_unread") || (isGreek ? "Μη αναγνωσμένα" : "Unread");
            default:
                return t("filter_date") || (isGreek ? "Ημερομηνία" : "Date");
        }
    };

    const headerTitle =
        t("notifications_inbox") && t("notifications_inbox") !== "t_notifications_inbox"
            ? t("notifications_inbox")
            : (t("notifications") || (isGreek ? "Εισερχόμενα" : "Inbox"));

    const modalOverlay = (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    key="notif-modal-wrapper"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-4 lg:p-0 lg:block pointer-events-none"
                >
                    {/* Backdrop */}
                    <div
                        className="fixed inset-0 bg-black/50 backdrop-blur-sm pointer-events-auto"
                        onClick={onClose}
                    />

                    {/* Klarna-Style Notification Inbox Panel */}
                    <motion.div
                        key="notif-panel"
                        role="dialog"
                        aria-modal="true"
                        aria-label={headerTitle}
                        tabIndex={-1}
                        initial={{ opacity: 0, y: 14, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 14, scale: 0.98 }}
                        transition={{ type: "spring", damping: 25, stiffness: 300 }}
                        className="pointer-events-auto relative z-10 w-full max-w-lg max-h-[85dvh]
                                   lg:fixed lg:top-[74px] lg:right-6 lg:left-auto lg:z-[10] lg:w-[480px]
                                   bg-white dark:bg-surface-dark2
                                   rounded-3xl shadow-2xl
                                   border border-gray-200/80 dark:border-white/10
                                   overflow-hidden flex flex-col outline-none"
                    >
                        {/* Klarna Header */}
                        <div className="flex items-center justify-between px-5 pt-5 pb-3">
                            <div className="flex items-center gap-2.5">
                                <h3 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
                                    {headerTitle}
                                </h3>
                                {unreadCount > 0 && (
                                    <span className="bg-gray-950 text-white dark:bg-white dark:text-gray-950 text-xs font-bold px-2 py-0.5 rounded-full min-w-[20px] text-center tabular-nums">
                                        {unreadCount}
                                    </span>
                                )}
                            </div>

                            <div className="flex items-center gap-1">
                                {notifications.length > 0 && (
                                    <>
                                        <button
                                            type="button"
                                            onClick={() => setShowClearAllConfirm(true)}
                                            className="w-8 h-8 rounded-xl flex items-center justify-center text-gray-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-all duration-150"
                                            title={t("clear_all") || "Clear all"}
                                            aria-label={t("clear_all") || "Clear all"}
                                        >
                                            <Trash2 size={16} />
                                        </button>

                                        <div className="relative" ref={moreMenuRef}>
                                            <button
                                                type="button"
                                                onClick={() => setShowMoreMenu((prev) => !prev)}
                                                className="w-8 h-8 rounded-xl flex items-center justify-center text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/10 transition-colors"
                                                aria-label="More options"
                                            >
                                                <MoreHorizontal size={18} />
                                            </button>

                                            {showMoreMenu && (
                                                <div className="absolute right-0 mt-1.5 w-56 bg-white dark:bg-surface-dark border border-gray-200 dark:border-white/10 rounded-2xl shadow-xl py-1.5 z-30">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setShowMoreMenu(false);
                                                            markAllRead();
                                                        }}
                                                        className="w-full px-4 py-2.5 text-left text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/5 flex items-center gap-2.5"
                                                    >
                                                        <CheckCheck size={16} className="text-violet-600 dark:text-violet-400" />
                                                        {t("mark_all_read_full") || (isGreek ? "Επισήμανση όλων ως αναγνωσμένα" : "Mark all as read")}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setShowMoreMenu(false);
                                                            setShowClearAllConfirm(true);
                                                        }}
                                                        className="w-full px-4 py-2.5 text-left text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-2.5"
                                                    >
                                                        <Trash2 size={16} className="text-rose-600 dark:text-rose-400" />
                                                        {t("clear_all_full") || (isGreek ? "Εκκαθάριση όλων" : "Clear all")}
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </>
                                )}

                                {/* Close Button */}
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="w-8 h-8 rounded-xl flex items-center justify-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/10 transition-colors"
                                    aria-label="Close"
                                >
                                    <X size={18} />
                                </button>
                            </div>
                        </div>

                        {/* Klarna Filter Chips Row */}
                        {notifications.length > 0 && (
                            <div className="flex items-center gap-2 px-5 pb-3 pt-0.5 border-b border-gray-100 dark:border-white/5">
                                {/* Filter 1: Sent As / Channel */}
                                <div className="relative" ref={channelDropdownRef}>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowChannelDropdown((prev) => !prev);
                                            setShowDateDropdown(false);
                                        }}
                                        className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                                            channelFilter !== "all"
                                                ? "bg-gray-950 text-white dark:bg-white dark:text-gray-950 shadow-xs"
                                                : "bg-gray-100 hover:bg-gray-200 dark:bg-white/10 dark:hover:bg-white/15 text-gray-800 dark:text-gray-200 border border-gray-200/80 dark:border-white/10"
                                        }`}
                                    >
                                        <span>{getChannelLabel()}</span>
                                        <ChevronDown size={13} className={`transition-transform duration-150 ${showChannelDropdown ? "rotate-180" : ""}`} />
                                    </button>

                                    {showChannelDropdown && (
                                        <div className="absolute left-0 mt-1.5 w-48 bg-white dark:bg-surface-dark border border-gray-200 dark:border-white/10 rounded-2xl shadow-xl py-1 z-30">
                                            {[
                                                { id: "all", label: t("filter_all") || (isGreek ? "Όλα" : "All") },
                                                { id: "transactions", label: t("filter_transactions") || (isGreek ? "Συναλλαγές" : "Transactions") },
                                                { id: "alerts", label: t("filter_alerts") || (isGreek ? "Ειδοποιήσεις" : "Alerts") },
                                                { id: "system", label: t("filter_system") || (isGreek ? "Σύστημα" : "System") },
                                            ].map((opt) => (
                                                <button
                                                    key={opt.id}
                                                    type="button"
                                                    onClick={() => {
                                                        setChannelFilter(opt.id);
                                                        setShowChannelDropdown(false);
                                                    }}
                                                    className={`w-full px-3.5 py-2 text-left text-xs font-semibold flex items-center justify-between ${
                                                        channelFilter === opt.id
                                                            ? "text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-900/20"
                                                            : "text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-white/5"
                                                    }`}
                                                >
                                                    <span>{opt.label}</span>
                                                    {channelFilter === opt.id && <Check size={14} />}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {/* Filter 2: Date / Sort */}
                                <div className="relative" ref={dateDropdownRef}>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowDateDropdown((prev) => !prev);
                                            setShowChannelDropdown(false);
                                        }}
                                        className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                                            dateSort !== "newest"
                                                ? "bg-gray-950 text-white dark:bg-white dark:text-gray-950 shadow-xs"
                                                : "bg-gray-100 hover:bg-gray-200 dark:bg-white/10 dark:hover:bg-white/15 text-gray-800 dark:text-gray-200 border border-gray-200/80 dark:border-white/10"
                                        }`}
                                    >
                                        <span>{getDateLabel()}</span>
                                        <ChevronDown size={13} className={`transition-transform duration-150 ${showDateDropdown ? "rotate-180" : ""}`} />
                                    </button>

                                    {showDateDropdown && (
                                        <div className="absolute left-0 mt-1.5 w-48 bg-white dark:bg-surface-dark border border-gray-200 dark:border-white/10 rounded-2xl shadow-xl py-1 z-30">
                                            {[
                                                { id: "newest", label: t("sort_newest") || (isGreek ? "Νεότερες πρώτα" : "Newest first") },
                                                { id: "oldest", label: t("sort_oldest") || (isGreek ? "Παλαιότερες πρώτα" : "Oldest first") },
                                                { id: "unread", label: t("sort_unread") || (isGreek ? "Μόνο μη αναγνωσμένα" : "Unread only") },
                                            ].map((opt) => (
                                                <button
                                                    key={opt.id}
                                                    type="button"
                                                    onClick={() => {
                                                        setDateSort(opt.id);
                                                        setShowDateDropdown(false);
                                                    }}
                                                    className={`w-full px-3.5 py-2 text-left text-xs font-semibold flex items-center justify-between ${
                                                        dateSort === opt.id
                                                            ? "text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-900/20"
                                                            : "text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-white/5"
                                                    }`}
                                                >
                                                    <span>{opt.label}</span>
                                                    {dateSort === opt.id && <Check size={14} />}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* Notifications List Grouped By Date */}
                        <div
                            className="overflow-y-auto custom-scrollbar p-4 sm:p-5 max-h-[calc(85dvh-120px)]"
                            onClick={() => {
                                if (swipedId) setSwipedId(null);
                            }}
                        >
                            {filteredNotifications.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
                                    <Bell size={32} strokeWidth={1.5} className="text-gray-300 dark:text-gray-600 mb-3" />
                                    <p className="text-sm font-bold text-gray-800 dark:text-white/90 mb-1">
                                        {t("no_notifications") || "No notifications yet"}
                                    </p>
                                    <p className="text-xs text-gray-400 dark:text-gray-500 max-w-[220px] leading-relaxed">
                                        {t("notifications_empty_desc") || "Actions and updates will appear here"}
                                    </p>
                                </div>
                            ) : (
                                <div>
                                    {dateGroups.map((group) => (
                                        <div key={group.key} className="mb-4 last:mb-0">
                                            {/* Date Section Header */}
                                            <h4 className="text-sm font-bold text-gray-900 dark:text-white mb-2 px-1 tracking-tight">
                                                {group.title}
                                            </h4>

                                            {/* Grouped Notification Items */}
                                            <AnimatePresence initial={false}>
                                                {group.items.map((notif, idx) => (
                                                    <NotificationItem
                                                        key={notif.id || `notif-${idx}`}
                                                        notif={notif}
                                                        idx={idx}
                                                        isOpen={swipedId === notif.id}
                                                        onOpen={() => setSwipedId(notif.id)}
                                                        onClose={() => setSwipedId((prev) => (prev === notif.id ? null : prev))}
                                                        onDelete={(id) => setNotifToDelete(id)}
                                                        t={t}
                                                        isGreek={isGreek}
                                                    />
                                                ))}
                                            </AnimatePresence>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );

    return (
        <>
            {typeof document !== "undefined" ? createPortal(modalOverlay, document.body) : modalOverlay}

            {/* Delete Single Notification Confirmation Modal */}
            <ConfirmationModal
                isOpen={Boolean(notifToDelete)}
                onClose={() => setNotifToDelete(null)}
                onConfirm={() => {
                    if (notifToDelete) {
                        handleDelete(notifToDelete);
                        setNotifToDelete(null);
                    }
                }}
                title={t("delete_notification") || "Διαγραφή Ειδοποίησης"}
                message={t("delete_notification_confirm") || "Θέλεις σίγουρα να διαγράψεις αυτή την ειδοποίηση;"}
                confirmText={t("delete") || "Διαγραφή"}
                type="danger"
                zIndex="z-[100000]"
            />

            {/* Clear All Notifications Confirmation Modal */}
            <ConfirmationModal
                isOpen={showClearAllConfirm}
                onClose={() => setShowClearAllConfirm(false)}
                onConfirm={() => {
                    clearAll();
                    setShowClearAllConfirm(false);
                }}
                title={t("clear_all_notifications") || "Εκκαθάριση Ειδοποιήσεων"}
                message={t("clear_all_notifications_confirm") || "Θέλεις σίγουρα να διαγράψεις όλες τις ειδοποιήσεις;"}
                confirmText={t("clear_all") || "Εκκαθάριση"}
                type="danger"
                zIndex="z-[100000]"
            />
        </>
    );
};

export default NotificationPanel;
