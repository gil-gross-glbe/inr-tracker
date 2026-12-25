// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { INRQuickCard } from '../components/INRQuickCard';
import { INRLogModal } from '../components/INRLogModal';
import { INRResult, TargetRange } from '../types';

afterEach(() => {
  cleanup();
});

const range: TargetRange = { min: 2.0, max: 3.0 };

const results: INRResult[] = [
  {
    id: 'old',
    date: '2026-11-01',
    value: 1.8,
    weeklyDoseMg: 4,
    weeklyDoseOverridden: false,
    notes: 'Felt tired',
    createdAt: Date.parse('2026-11-01T09:15:00'),
  },
  {
    id: 'mid',
    date: '2026-12-01',
    value: 2.5,
    weeklyDoseMg: 3.5,
    weeklyDoseOverridden: false,
    createdAt: Date.parse('2026-12-01T10:00:00'),
  },
  {
    id: 'new',
    date: '2026-12-20',
    value: 3.2,
    weeklyDoseMg: 3.5,
    weeklyDoseOverridden: true,
    notes: 'Dose adjusted',
    createdAt: Date.parse('2026-12-20T08:30:00'),
  },
  {
    id: 'older-2',
    date: '2026-10-15',
    value: 2.2,
    weeklyDoseMg: 4,
    weeklyDoseOverridden: false,
    createdAt: Date.parse('2026-10-15T11:00:00'),
  },
  {
    id: 'older-3',
    date: '2026-09-10',
    value: 2.0,
    weeklyDoseMg: 4,
    weeklyDoseOverridden: false,
    createdAt: Date.parse('2026-09-10T11:00:00'),
  },
];

describe('INR history display', () => {
  it('shows every saved INR result newest first with value, date, and notes', () => {
    render(
      <INRQuickCard
        inrResults={results}
        targetRange={range}
        onLogINR={() => undefined}
        onEditINR={() => undefined}
      />
    );

    expect(screen.getByText('History')).toBeTruthy();
    expect(screen.getAllByText('3.2').length).toBeGreaterThan(0);
    expect(screen.getByText('2.5')).toBeTruthy();
    expect(screen.getByText('1.8')).toBeTruthy();
    expect(screen.getByText('2.2')).toBeTruthy();
    expect(screen.getByText('2.0')).toBeTruthy();
    expect(screen.getAllByText('Dose adjusted').length).toBeGreaterThan(0);
    expect(screen.getByText('Felt tired')).toBeTruthy();

    const history = screen.getByTestId('inr-history');
    const values = Array.from(history.querySelectorAll('[data-testid="inr-history-value"]')).map(
      (node) => node.textContent
    );
    expect(values).toEqual(['3.2', '2.5', '1.8', '2.2', '2.0']);
  });

  it('shows an empty history message when no INR results are saved', () => {
    render(
      <INRQuickCard
        inrResults={[]}
        targetRange={range}
        onLogINR={() => undefined}
        onEditINR={() => undefined}
      />
    );

    expect(screen.getByText(/No INR test results recorded yet/i)).toBeTruthy();
  });
});

describe('INR log modal save feedback', () => {
  it('keeps the modal open and shows an error when saving fails', async () => {
    const onSave = vi.fn(async () => {
      throw new Error('save failed');
    });
    const onClose = vi.fn();

    render(
      <INRLogModal
        targetRange={range}
        onSave={onSave}
        onClose={onClose}
      />
    );

    fireEvent.change(screen.getByPlaceholderText('e.g. 2.5'), { target: { value: '2.6' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Result' }));

    await waitFor(() => {
      expect(screen.getByText(/could not save/i)).toBeTruthy();
    });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('saves a result without undefined notes', async () => {
    let saved: INRResult | undefined;
    const onSave = async (result: INRResult) => {
      saved = result;
    };
    const onClose = vi.fn();

    render(
      <INRLogModal
        targetRange={range}
        onSave={onSave}
        onClose={onClose}
      />
    );

    fireEvent.change(screen.getByPlaceholderText('e.g. 2.5'), { target: { value: '2.6' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Result' }));

    await waitFor(() => expect(saved).toBeDefined());
    expect(saved?.value).toBe(2.6);
    expect(saved?.notes).toBeUndefined();
    expect(Object.values(saved ?? {}).every((value) => value !== undefined)).toBe(true);
  });
});
