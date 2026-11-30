import React, { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AdminBroadcast from '../admin/AdminBroadcast';
import { useSettings } from '../../contexts/SettingsContext';
import { ADMIN_BROADCAST_TEMPLATES } from '../../data/adminBroadcastTemplates';

vi.mock('../../contexts/SettingsContext', () => ({
    useSettings: vi.fn(),
}));

const Harness = ({ onSend = vi.fn() }) => {
    const [title, setTitle] = useState('');
    const [message, setMessage] = useState('');
    const [mode, setMode] = useState('both');
    const [audience, setAudience] = useState('all');
    const [action, setAction] = useState('open-home');

    return (
        <AdminBroadcast
            broadcastTitle={title}
            setBroadcastTitle={setTitle}
            broadcastMessage={message}
            setBroadcastMessage={setMessage}
            broadcastMode={mode}
            setBroadcastMode={setMode}
            pushTargetAudience={audience}
            setPushTargetAudience={setAudience}
            pushTapAction={action}
            setPushTapAction={setAction}
            onSend={onSend}
        />
    );
};

describe('AdminBroadcast', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        useSettings.mockReturnValue({ language: 'el' });
    });

    it('prefills title, message, mode, audience, and tapAction on template click without calling onSend', () => {
        const mockOnSend = vi.fn();
        render(<Harness onSend={mockOnSend} />);

        const dailyTpl = ADMIN_BROADCAST_TEMPLATES.find((t) => t.id === 'daily_reminder');
        fireEvent.click(screen.getByText(dailyTpl.label_el));

        expect(mockOnSend).not.toHaveBeenCalled();

        const titleInput = screen.getByPlaceholderText('e.g. Scheduled System Maintenance Notice');
        const bodyInput = screen.getByPlaceholderText('Type the full broadcast message here...');

        expect(titleInput).toHaveValue(dailyTpl.title_el);
        expect(bodyInput).toHaveValue(dailyTpl.body_el);

        const selects = screen.getAllByRole('combobox');
        expect(selects[0]).toHaveValue('all');
        expect(selects[1]).toHaveValue('add-expense');
    });

    it('prefills English template copy when template language is switched to EN', () => {
        const mockOnSend = vi.fn();
        render(<Harness onSend={mockOnSend} />);

        fireEvent.click(screen.getByRole('button', { name: 'EN' }));

        const updateTpl = ADMIN_BROADCAST_TEMPLATES.find((t) => t.id === 'release_update');
        fireEvent.click(screen.getByText(updateTpl.label_en));

        expect(mockOnSend).not.toHaveBeenCalled();
        expect(screen.getByPlaceholderText('e.g. Scheduled System Maintenance Notice')).toHaveValue(updateTpl.title_en);
        expect(screen.getByPlaceholderText('Type the full broadcast message here...')).toHaveValue(updateTpl.body_en);
    });

    it('sets targetAudience to android and mode to push when selecting Android Update template', () => {
        const mockOnSend = vi.fn();
        render(<Harness onSend={mockOnSend} />);

        const androidTpl = ADMIN_BROADCAST_TEMPLATES.find((t) => t.id === 'android_update');
        fireEvent.click(screen.getByText(androidTpl.label_el));

        expect(mockOnSend).not.toHaveBeenCalled();
        const selects = screen.getAllByRole('combobox');
        expect(selects[0]).toHaveValue('android');
        expect(selects[1]).toHaveValue('open-home');
    });

    it('clears title and message cleanly via the Clear button without calling onSend', () => {
        const mockOnSend = vi.fn();
        render(<Harness onSend={mockOnSend} />);

        const tpl = ADMIN_BROADCAST_TEMPLATES[0];
        fireEvent.click(screen.getByText(tpl.label_el));

        const clearBtn = screen.getByRole('button', { name: /Εκκαθάριση/i });
        fireEvent.click(clearBtn);

        expect(mockOnSend).not.toHaveBeenCalled();
        expect(screen.getByPlaceholderText('e.g. Scheduled System Maintenance Notice')).toHaveValue('');
        expect(screen.getByPlaceholderText('Type the full broadcast message here...')).toHaveValue('');
    });

    it('calls onSend once when user explicitly clicks Transmit Broadcast after prefilling', () => {
        const mockOnSend = vi.fn();
        render(<Harness onSend={mockOnSend} />);

        const tpl = ADMIN_BROADCAST_TEMPLATES[0];
        fireEvent.click(screen.getByText(tpl.label_el));
        expect(mockOnSend).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole('button', { name: /Transmit Broadcast/i }));
        expect(mockOnSend).toHaveBeenCalledTimes(1);
    });
});
