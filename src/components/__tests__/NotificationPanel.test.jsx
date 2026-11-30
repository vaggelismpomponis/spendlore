import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import NotificationPanel from '../NotificationPanel';
import { useNotifications } from '../../contexts/NotificationContext';
import { useSettings } from '../../contexts/SettingsContext';

vi.mock('../../contexts/NotificationContext', () => ({
  useNotifications: vi.fn(),
}));

vi.mock('../../contexts/SettingsContext', () => ({
  useSettings: vi.fn(),
}));

vi.mock('../../utils/categoryTranslations', () => ({
  getCategoryTranslation: vi.fn((cat) => cat),
}));

describe('NotificationPanel', () => {
  const mockOnClose = vi.fn();
  const mockClearAll = vi.fn();
  const mockDeleteNotification = vi.fn();
  const mockMarkAllRead = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    useSettings.mockReturnValue({
      t: (key) => `t_${key}`,
    });
    useNotifications.mockReturnValue({
      notifications: [],
      unreadCount: 0,
      clearAll: mockClearAll,
      deleteNotification: mockDeleteNotification,
      markAllRead: mockMarkAllRead,
    });
  });

  it('does not render when isOpen is false', () => {
    const { container } = render(<NotificationPanel isOpen={false} onClose={mockOnClose} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders centered modal wrapper when isOpen is true', () => {
    render(<NotificationPanel isOpen={true} onClose={mockOnClose} />);

    expect(screen.getByText('t_notifications')).toBeInTheDocument();
    expect(screen.getByText('t_no_notifications')).toBeInTheDocument();

    const closeBtn = screen.getByRole('button');
    fireEvent.click(closeBtn);
    expect(mockOnClose).toHaveBeenCalledTimes(1);
    expect(mockMarkAllRead).toHaveBeenCalledTimes(1);
  });

  it('renders notification items and opens confirmation modal on delete action', () => {
    const mockNotifications = [
      {
        id: 'n1',
        type: 'add',
        message: 'New expense recorded',
        read: true,
        timestamp: new Date().toISOString(),
        metadata: {
          amount: 7.94,
          txType: 'expense',
          category: 'Food',
          note: 'Dinner',
        },
      },
    ];

    useNotifications.mockReturnValue({
      notifications: mockNotifications,
      unreadCount: 0,
      clearAll: mockClearAll,
      deleteNotification: mockDeleteNotification,
      markAllRead: mockMarkAllRead,
    });

    render(<NotificationPanel isOpen={true} onClose={mockOnClose} />);

    expect(screen.getByText('t_notification_added_expense')).toBeInTheDocument();
    expect(screen.getByText('-7,94 €')).toBeInTheDocument();
    expect(screen.getByText('"Dinner"')).toBeInTheDocument();

    // The delete button is rendered in the DOM for swiping
    const deleteBtn = screen.getByRole('button', { name: 't_delete' });
    expect(deleteBtn).toBeInTheDocument();

    // Clicking delete opens the confirmation modal
    fireEvent.click(deleteBtn);
    expect(screen.getByText('t_delete_notification')).toBeInTheDocument();
    expect(screen.getByText('t_delete_notification_confirm')).toBeInTheDocument();

    // Confirming deletion calls deleteNotification
    const confirmBtn = screen.getAllByRole('button', { name: 't_delete' })[1];
    fireEvent.click(confirmBtn);
    expect(mockDeleteNotification).toHaveBeenCalledWith('n1');
  });

  it('opens confirmation modal when clear all button is clicked', () => {
    const mockNotifications = [
      {
        id: 'n1',
        type: 'info',
        message: 'Test notification',
        read: true,
        timestamp: new Date().toISOString(),
      },
    ];

    useNotifications.mockReturnValue({
      notifications: mockNotifications,
      unreadCount: 0,
      clearAll: mockClearAll,
      deleteNotification: mockDeleteNotification,
      markAllRead: mockMarkAllRead,
    });

    render(<NotificationPanel isOpen={true} onClose={mockOnClose} />);

    const clearAllBtn = screen.getByTitle('t_clear_all');
    fireEvent.click(clearAllBtn);

    expect(screen.getByText('t_clear_all_notifications')).toBeInTheDocument();
    expect(screen.getByText('t_clear_all_notifications_confirm')).toBeInTheDocument();

    const confirmClearBtn = screen.getAllByRole('button', { name: 't_clear_all' })[1];
    fireEvent.click(confirmClearBtn);
    expect(mockClearAll).toHaveBeenCalledTimes(1);
  });

  it('groups notifications by date (Today and Yesterday)', () => {
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);

    const mockNotifications = [
      {
        id: 'n-today',
        type: 'add',
        message: 'New expense recorded',
        read: false,
        timestamp: today.toISOString(),
      },
      {
        id: 'n-yesterday',
        type: 'info',
        message: 'System alert',
        read: true,
        timestamp: yesterday.toISOString(),
      },
    ];

    useNotifications.mockReturnValue({
      notifications: mockNotifications,
      unreadCount: 1,
      clearAll: mockClearAll,
      deleteNotification: mockDeleteNotification,
      markAllRead: mockMarkAllRead,
    });

    render(<NotificationPanel isOpen={true} onClose={mockOnClose} />);

    // Date group headers
    expect(screen.getByText('t_date_today')).toBeInTheDocument();
    expect(screen.getByText('t_date_yesterday')).toBeInTheDocument();

    // Filter chips
    expect(screen.getByText('t_sent_as')).toBeInTheDocument();
    expect(screen.getByText('t_filter_date')).toBeInTheDocument();
  });

  it('allows marking all as read via the 3-dots actions menu', () => {
    const mockNotifications = [
      {
        id: 'n1',
        type: 'add',
        message: 'New expense recorded',
        read: false,
        timestamp: new Date().toISOString(),
      },
    ];

    useNotifications.mockReturnValue({
      notifications: mockNotifications,
      unreadCount: 1,
      clearAll: mockClearAll,
      deleteNotification: mockDeleteNotification,
      markAllRead: mockMarkAllRead,
    });

    render(<NotificationPanel isOpen={true} onClose={mockOnClose} />);

    // Open more menu
    const moreBtn = screen.getByRole('button', { name: 'More options' });
    fireEvent.click(moreBtn);

    // Click mark all as read
    const markAllReadBtn = screen.getByText('t_mark_all_read_full');
    expect(markAllReadBtn).toBeInTheDocument();
    fireEvent.click(markAllReadBtn);

    expect(mockMarkAllRead).toHaveBeenCalled();
  });

  it('renders legacy Greek budget notification properly under alerts without green +income chip', () => {
    const legacyBudgetNotif = {
      id: 'budget-legacy',
      type: 'info',
      message: 'Προϋπολογισμός «Διασκέδαση»: Έχετε φτάσει στο 80% του μηνιαίου σας ορίου (120.60€ από 150.00€).',
      read: false,
      timestamp: '2026-11-28T21:26:00.000Z',
      metadata: {
        category: 'Διασκέδαση',
        amount: 150,
        percentage: 80,
      },
    };

    useNotifications.mockReturnValue({
      notifications: [legacyBudgetNotif],
      unreadCount: 1,
      clearAll: mockClearAll,
      deleteNotification: mockDeleteNotification,
      markAllRead: mockMarkAllRead,
    });

    render(<NotificationPanel isOpen={true} onClose={mockOnClose} />);

    expect(screen.getByText('Budget Alert')).toBeInTheDocument();
    expect(screen.getByText('You reached 80% of your monthly limit for "Διασκέδαση".')).toBeInTheDocument();
    expect(screen.getByText('120,60 €')).toBeInTheDocument();
    expect(screen.getByText(/150,00 €/)).toBeInTheDocument();
    expect(screen.getByText('80%')).toBeInTheDocument();
    expect(screen.queryByText('+150,00 €')).not.toBeInTheDocument();

    const progress = screen.getByRole('progressbar');
    expect(progress).toHaveAttribute('aria-valuenow', '80');

    // Open channel filter dropdown -> filter by Transactions: legacy budget should NOT appear
    fireEvent.click(screen.getByText('t_sent_as'));
    fireEvent.click(screen.getByText('t_filter_transactions'));
    expect(screen.getByText('t_no_notifications')).toBeInTheDocument();

    // Filter by Alerts: legacy budget DOES appear
    fireEvent.click(screen.getByText('t_filter_transactions'));
    fireEvent.click(screen.getByText('t_filter_alerts'));
    expect(screen.getByText('Budget Alert')).toBeInTheDocument();
  });

  it('renders structured exceeded type="budget" notification (105%) with progress bar capped at 100%', () => {
    useSettings.mockReturnValue({
      language: 'el',
      t: (key) => `t_${key}`,
    });

    const exceededNotif = {
      id: 'budget-exceeded',
      type: 'budget',
      message: 'Υπέρβαση Προϋπολογισμού',
      read: false,
      timestamp: new Date().toISOString(),
      metadata: {
        category: 'Διασκέδαση',
        budgetLimit: 150,
        spent: 157.5,
        percentage: 105,
        isExceeded: true,
        currency: '€',
      },
    };

    useNotifications.mockReturnValue({
      notifications: [exceededNotif],
      unreadCount: 1,
      clearAll: mockClearAll,
      deleteNotification: mockDeleteNotification,
      markAllRead: mockMarkAllRead,
    });

    render(<NotificationPanel isOpen={true} onClose={mockOnClose} />);

    expect(screen.getByText('Υπέρβαση Προϋπολογισμού')).toBeInTheDocument();
    expect(screen.getByText('Υπερβήκατε το μηνιαίο όριο για «Διασκέδαση» (105%).')).toBeInTheDocument();
    expect(screen.getByText('157,50 €')).toBeInTheDocument();
    expect(screen.getByText('105%')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
  });

  it('uses accessible dialog portal attributes and closes on Escape', () => {
    render(<NotificationPanel isOpen={true} onClose={mockOnClose} />);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(document.body.style.overflow).toBe('hidden');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  it('displays push & broadcast notifications under System filter with localized source badges', () => {
    useSettings.mockReturnValue({
      language: 'el',
      t: (key) => `t_${key}`,
    });

    const systemNotifs = [
      {
        id: 'push_1',
        type: 'system',
        message: 'Νέα Ανακοίνωση',
        body: 'Ενεργοποιήστε τις ειδοποιήσεις για τα έξοδά σας.',
        read: false,
        timestamp: '2026-11-30T09:00:00.000Z',
        metadata: {
          source: 'push',
          pushType: 'admin_broadcast',
        },
      },
      {
        id: 'push_2',
        type: 'system',
        message: 'Βραδινή υπενθύμιση',
        body: 'Δεν έχετε καταχωρίσει έξοδα σήμερα.',
        read: true,
        timestamp: '2026-11-29T19:00:00.000Z',
        metadata: {
          source: 'push',
          pushType: 'evening_reminder',
        },
      },
    ];

    useNotifications.mockReturnValue({
      notifications: systemNotifs,
      unreadCount: 1,
      clearAll: mockClearAll,
      deleteNotification: mockDeleteNotification,
      markAllRead: mockMarkAllRead,
    });

    render(<NotificationPanel isOpen={true} onClose={mockOnClose} />);

    // Filter to System
    fireEvent.click(screen.getByText('t_sent_as'));
    fireEvent.click(screen.getByText('t_filter_system'));

    expect(screen.getByText('Νέα Ανακοίνωση')).toBeInTheDocument();
    expect(screen.getByText('Ανακοίνωση')).toBeInTheDocument();
    expect(screen.getByText('Δεν έχετε καταχωρίσει έξοδα σήμερα.')).toBeInTheDocument();
    expect(screen.getAllByText('Βραδινή υπενθύμιση').length).toBeGreaterThanOrEqual(2);

    // Not shown under Transactions or Alerts
    fireEvent.click(screen.getByText('t_filter_system'));
    fireEvent.click(screen.getByText('t_filter_transactions'));
    expect(screen.getByText('t_no_notifications')).toBeInTheDocument();

    fireEvent.click(screen.getByText('t_filter_transactions'));
    fireEvent.click(screen.getByText('t_filter_alerts'));
    expect(screen.getByText('t_no_notifications')).toBeInTheDocument();
  });
});
