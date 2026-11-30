import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import TermsOfServiceView from '../TermsOfServiceView';
import { useSettings } from '../../contexts/SettingsContext';

vi.mock('../../contexts/SettingsContext', () => ({
  useSettings: vi.fn(),
}));

describe('TermsOfServiceView', () => {
  it('renders terms of service headings in Greek', () => {
    useSettings.mockReturnValue({ language: 'el' });
    const mockOnBack = vi.fn();

    render(<TermsOfServiceView onBack={mockOnBack} hideHeader={false} />);

    expect(screen.getByText('Όροι Παροχής Υπηρεσιών')).toBeInTheDocument();
    expect(screen.getByText('1. Αποδοχή των Όρων')).toBeInTheDocument();
    expect(screen.getByText('7. Εφαρμοστέο Δίκαιο & Επικοινωνία')).toBeInTheDocument();
  });

  it('does not render back button when hideBack is true', () => {
    useSettings.mockReturnValue({ language: 'el' });
    render(<TermsOfServiceView hideBack={true} hideHeader={true} />);

    expect(screen.queryByText('Επιστροφή')).not.toBeInTheDocument();
  });

  it('renders back breadcrumb when hideHeader is true and onBack is provided', () => {
    useSettings.mockReturnValue({ language: 'el' });
    const mockOnBack = vi.fn();
    render(<TermsOfServiceView onBack={mockOnBack} hideHeader={true} />);

    const backBtn = screen.getByText('Επιστροφή');
    expect(backBtn).toBeInTheDocument();
    fireEvent.click(backBtn);
    expect(mockOnBack).toHaveBeenCalledTimes(1);
  });

  it('renders 4-level Settings breadcrumb trail when onNavigate and hideHeader={true} are passed', () => {
    useSettings.mockReturnValue({ language: 'el' });
    const mockOnBack = vi.fn();
    const mockOnNavigate = vi.fn();

    render(
      <TermsOfServiceView
        onBack={mockOnBack}
        onNavigate={mockOnNavigate}
        hideHeader={true}
      />
    );

    const nav = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(nav).toHaveTextContent('Αρχική');
    expect(nav).toHaveTextContent('Ρυθμίσεις');
    expect(nav).toHaveTextContent('Γενικές Ρυθμίσεις');
    expect(nav).toHaveTextContent('Όροι Χρήσης');

    fireEvent.click(screen.getByRole('button', { name: 'Αρχική' }));
    expect(mockOnNavigate).toHaveBeenCalledWith('home');

    fireEvent.click(screen.getByRole('button', { name: 'Ρυθμίσεις' }));
    expect(mockOnNavigate).toHaveBeenCalledWith('profile');

    fireEvent.click(screen.getByRole('button', { name: 'Γενικές Ρυθμίσεις' }));
    expect(mockOnBack).toHaveBeenCalledTimes(1);
  });
});

