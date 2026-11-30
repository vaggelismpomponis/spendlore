import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import AdminSentryErrors from '../admin/AdminSentryErrors';

describe('AdminSentryErrors Component', () => {
    const mockErrors = [
        {
            id: 'err-1',
            message: 'TypeError: Cannot read properties of undefined (reading count)',
            level: 'error',
            context: 'BudgetView',
            timestamp: '2026-11-06T00:10:00Z',
            url: '/budgets',
            userEmail: 'admin@spendlore.gr',
            stack: 'TypeError: Cannot read properties\n    at BudgetView (BudgetView.jsx:120)'
        },
        {
            id: 'err-2',
            message: 'Network request timeout while fetching exchange rates',
            level: 'warning',
            context: 'RatesService',
            timestamp: '2026-11-06T00:12:00Z',
            url: '/transactions',
            userEmail: 'user@spendlore.gr',
            stack: 'Error: Timeout\n    at fetchRates (rates.js:45)'
        },
        {
            id: 'err-3',
            message: 'ReferenceError: Fatal crash in router',
            level: 'fatal',
            context: 'ErrorBoundary',
            timestamp: '2026-11-06T00:08:00Z',
            url: '/',
            userEmail: 'user2@spendlore.gr',
            stack: 'ReferenceError: Fatal crash'
        }
    ];

    it('renders empty state when error list is empty', () => {
        render(
            <AdminSentryErrors
                errors={[]}
                onClear={vi.fn()}
                onRefresh={vi.fn()}
                onTriggerTest={vi.fn()}
            />
        );

        expect(screen.getByText('No Sentry errors recorded')).toBeInTheDocument();
        expect(screen.getByText(/All systems operational/i)).toBeInTheDocument();
    });

    it('renders error list with status chips and telemetry metadata', () => {
        render(
            <AdminSentryErrors
                errors={mockErrors}
                onClear={vi.fn()}
                onRefresh={vi.fn()}
                onTriggerTest={vi.fn()}
            />
        );

        expect(screen.getByText('Sentry Telemetry & Error Logging')).toBeInTheDocument();
        expect(screen.getByText('TypeError: Cannot read properties of undefined (reading count)')).toBeInTheDocument();
        expect(screen.getByText('Network request timeout while fetching exchange rates')).toBeInTheDocument();
        expect(screen.getByText('[BudgetView]')).toBeInTheDocument();
        expect(screen.getByText('[RatesService]')).toBeInTheDocument();
    });

    it('sorts errors chronologically newest first by default and toggles to oldest first', () => {
        render(
            <AdminSentryErrors
                errors={[mockErrors[2], mockErrors[0], mockErrors[1]]}
                onClear={vi.fn()}
                onRefresh={vi.fn()}
                onTriggerTest={vi.fn()}
            />
        );

        const getOrderedMessages = () =>
            screen.getAllByText(/Network request timeout|Cannot read properties|Fatal crash in router/)
                .map(el => el.textContent);

        expect(getOrderedMessages()).toEqual([
            'Network request timeout while fetching exchange rates',
            'TypeError: Cannot read properties of undefined (reading count)',
            'ReferenceError: Fatal crash in router',
        ]);

        fireEvent.click(screen.getByRole('button', { name: /Newest first/i }));

        expect(getOrderedMessages()).toEqual([
            'ReferenceError: Fatal crash in router',
            'TypeError: Cannot read properties of undefined (reading count)',
            'Network request timeout while fetching exchange rates',
        ]);
    });

    it('filters error list by search query', () => {
        render(
            <AdminSentryErrors
                errors={mockErrors}
                onClear={vi.fn()}
                onRefresh={vi.fn()}
                onTriggerTest={vi.fn()}
            />
        );

        const searchInput = screen.getByPlaceholderText(/Search errors by message/i);
        fireEvent.change(searchInput, { target: { value: 'exchange rates' } });

        expect(screen.queryByText(/TypeError: Cannot read properties/i)).not.toBeInTheDocument();
        expect(screen.getByText(/Network request timeout/i)).toBeInTheDocument();
    });

    it('filters error list by level filter button including fatal under Errors', () => {
        render(
            <AdminSentryErrors
                errors={mockErrors}
                onClear={vi.fn()}
                onRefresh={vi.fn()}
                onTriggerTest={vi.fn()}
            />
        );

        fireEvent.click(screen.getByRole('button', { name: 'Warnings' }));
        expect(screen.queryByText(/TypeError: Cannot read properties/i)).not.toBeInTheDocument();
        expect(screen.getByText(/Network request timeout/i)).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Errors' }));
        expect(screen.queryByText(/Network request timeout/i)).not.toBeInTheDocument();
        expect(screen.getByText(/TypeError: Cannot read properties/i)).toBeInTheDocument();
        expect(screen.getByText(/Fatal crash in router/i)).toBeInTheDocument();
    });

    it('paginates client-side errors in standalone mode', () => {
        const manyErrors = Array.from({ length: 25 }, (_, idx) => ({
            id: `err-${idx + 1}`,
            message: `Error number ${idx + 1}`,
            level: 'error',
            context: 'App',
            timestamp: new Date(Date.UTC(2026, 10, 30, 10, 0, idx)).toISOString(),
            stack: `at line ${idx + 1}`,
        }));

        render(
            <AdminSentryErrors
                errors={manyErrors}
                onClear={vi.fn()}
                onRefresh={vi.fn()}
                onTriggerTest={vi.fn()}
            />
        );

        // Newest first (25 down to 6) on page 1
        expect(screen.getByText('Error number 25')).toBeInTheDocument();
        expect(screen.queryByText('Error number 5')).not.toBeInTheDocument();
        expect(screen.getByText('Showing 1–20 of 25')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Next page' }));

        expect(screen.getByText('Error number 5')).toBeInTheDocument();
        expect(screen.queryByText('Error number 25')).not.toBeInTheDocument();
        expect(screen.getByText('Showing 21–25 of 25')).toBeInTheDocument();
    });

    it('emits server query changes in full-stack pagination mode', () => {
        const onQueryChange = vi.fn();

        render(
            <AdminSentryErrors
                errors={[mockErrors[1], mockErrors[0]]}
                pagination={{
                    page: 1,
                    pageSize: 20,
                    totalCount: 168,
                    totalPages: 9,
                    counts: { total: 168, errors: 160, warnings: 8 },
                }}
                query={{ page: 1, pageSize: 20, level: 'all', search: '', sortOrder: 'desc' }}
                onQueryChange={onQueryChange}
                onClear={vi.fn()}
                onRefresh={vi.fn()}
                onTriggerTest={vi.fn()}
            />
        );

        expect(screen.getByText('168')).toBeInTheDocument();
        expect(screen.getByText('160')).toBeInTheDocument();
        expect(screen.getByText('Showing 1–20 of 168')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
        expect(onQueryChange).toHaveBeenCalledWith({ page: 2 });

        fireEvent.change(screen.getByLabelText('per page'), { target: { value: '50' } });
        expect(onQueryChange).toHaveBeenCalledWith({ pageSize: 50, page: 1 });

        fireEvent.click(screen.getByRole('button', { name: /Newest first/i }));
        expect(onQueryChange).toHaveBeenCalledWith({ sortOrder: 'asc', page: 1 });
    });

    it('triggers onTriggerTest when test error button is clicked', () => {
        const onTriggerTest = vi.fn();
        render(
            <AdminSentryErrors
                errors={mockErrors}
                onClear={vi.fn()}
                onRefresh={vi.fn()}
                onTriggerTest={onTriggerTest}
            />
        );

        fireEvent.click(screen.getByRole('button', { name: /Test Error/i }));
        expect(onTriggerTest).toHaveBeenCalledTimes(1);
    });

    it('expands error card to reveal stack trace and drawer details', () => {
        render(
            <AdminSentryErrors
                errors={mockErrors}
                onClear={vi.fn()}
                onRefresh={vi.fn()}
                onTriggerTest={vi.fn()}
            />
        );

        fireEvent.click(screen.getByText('TypeError: Cannot read properties of undefined (reading count)'));
        expect(screen.getByText(/at BudgetView \(BudgetView\.jsx:120\)/i)).toBeInTheDocument();
        expect(screen.getByText('Copy Stack')).toBeInTheDocument();
    });

    it('links to the configured Sentry production dashboard', () => {
        render(
            <AdminSentryErrors
                errors={mockErrors}
                onClear={vi.fn()}
                onRefresh={vi.fn()}
                onTriggerTest={vi.fn()}
            />
        );

        const dashboardLink = screen.getByRole('link', { name: /Sentry Dashboard/i });
        expect(dashboardLink).toHaveAttribute('href', 'https://spendwise-mz.sentry.io/issues/?environment=production&project=4511308038013008&statsPeriod=14d');
        expect(dashboardLink).toHaveAttribute('target', '_blank');
        expect(dashboardLink).toHaveAttribute('rel', 'noopener noreferrer');
    });
});
