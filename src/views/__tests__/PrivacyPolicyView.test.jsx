import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import PrivacyPolicyView from '../PrivacyPolicyView';
import { useSettings } from '../../contexts/SettingsContext';

vi.mock('../../contexts/SettingsContext', () => ({
  useSettings: vi.fn(),
}));

describe('PrivacyPolicyView', () => {
  it('renders privacy policy content and does not contain third-party infrastructure section', () => {
    useSettings.mockReturnValue({ language: 'el' });
    const mockOnBack = vi.fn();

    render(<PrivacyPolicyView onBack={mockOnBack} />);

    // Renders header and core sections
    expect(screen.getByText('Πολιτική Απορρήτου')).toBeInTheDocument();
    expect(screen.getByText('Τι δεδομένα συλλέγουμε')).toBeInTheDocument();
    expect(screen.getByText('Ασφάλεια Δεδομένων & Κρυπτογράφηση')).toBeInTheDocument();
    expect(screen.getByText('Τα Δικαιώματά σας & Κυριαρχία Δεδομένων')).toBeInTheDocument();

    // Verify third-party infrastructure section is removed
    expect(screen.queryByText('Υπηρεσίες & Υποδομές Τρίτων')).not.toBeInTheDocument();
    expect(screen.queryByText(/Η εφαρμογή (SpendWise|Spendlore) βασίζεται στις εξής αξιόπιστες υπηρεσίες/i)).not.toBeInTheDocument();

    // Verify onBack navigation
    const backBtn = screen.getByText('Επιστροφή');
    fireEvent.click(backBtn);
    expect(mockOnBack).toHaveBeenCalledTimes(1);
  });

  it('renders English content properly when language is en without third-party services', () => {
    useSettings.mockReturnValue({ language: 'en' });
    const mockOnBack = vi.fn();

    render(<PrivacyPolicyView onBack={mockOnBack} />);

    expect(screen.getByText('Privacy Policy')).toBeInTheDocument();
    expect(screen.getByText('What Data We Collect')).toBeInTheDocument();
    expect(screen.queryByText('Third-Party Services')).not.toBeInTheDocument();
  });

  it('does not render back button when hideBack is true', () => {
    useSettings.mockReturnValue({ language: 'el' });
    render(<PrivacyPolicyView hideBack={true} hideHeader={true} />);

    expect(screen.queryByText('Επιστροφή')).not.toBeInTheDocument();
    expect(screen.queryByText('Επιστροφή στις Ρυθμίσεις')).not.toBeInTheDocument();
  });

  it('renders 4-level Settings breadcrumb trail when onNavigate and hideHeader={true} are passed', () => {
    useSettings.mockReturnValue({ language: 'el' });
    const mockOnBack = vi.fn();
    const mockOnNavigate = vi.fn();

    render(
      <PrivacyPolicyView
        onBack={mockOnBack}
        onNavigate={mockOnNavigate}
        hideHeader={true}
      />
    );

    const nav = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(nav).toHaveTextContent('Αρχική');
    expect(nav).toHaveTextContent('Ρυθμίσεις');
    expect(nav).toHaveTextContent('Γενικές Ρυθμίσεις');
    expect(nav).toHaveTextContent('Πολιτική Απορρήτου');

    fireEvent.click(screen.getByRole('button', { name: 'Αρχική' }));
    expect(mockOnNavigate).toHaveBeenCalledWith('home');

    fireEvent.click(screen.getByRole('button', { name: 'Ρυθμίσεις' }));
    expect(mockOnNavigate).toHaveBeenCalledWith('profile');

    fireEvent.click(screen.getByRole('button', { name: 'Γενικές Ρυθμίσεις' }));
    expect(mockOnBack).toHaveBeenCalledTimes(1);
  });
});
