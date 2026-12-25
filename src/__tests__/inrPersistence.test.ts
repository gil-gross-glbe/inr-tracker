// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { INRResult } from '../types';
import {
  mergeINRResults,
  removeINRResult,
  toFirestoreINRPayload,
  persistGuestINRResults,
  sortINRResultsNewestFirst,
} from '../utils/inrPersistence';
import { loadINRResults } from '../utils/localStorage';

const makeResult = (overrides: Partial<INRResult> = {}): INRResult => ({
  id: 'inr-1',
  date: '2026-12-25',
  value: 2.4,
  weeklyDoseMg: 0,
  weeklyDoseOverridden: false,
  createdAt: 100,
  ...overrides,
});

describe('INR persistence helpers', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('mergeINRResults keeps existing results and upserts by id', () => {
    const existing = [
      makeResult({ id: 'a', createdAt: 1, value: 2.1 }),
      makeResult({ id: 'b', createdAt: 2, value: 2.2 }),
    ];
    const incoming = [makeResult({ id: 'c', createdAt: 3, value: 2.5 })];

    const merged = mergeINRResults(existing, incoming);

    expect(merged.map((r) => r.id)).toEqual(['a', 'b', 'c']);
  });

  it('mergeINRResults replaces an existing result with the same id', () => {
    const existing = [makeResult({ id: 'a', value: 2.1, notes: 'old' })];
    const incoming = [makeResult({ id: 'a', value: 2.8, notes: 'updated' })];

    const merged = mergeINRResults(existing, incoming);

    expect(merged).toHaveLength(1);
    expect(merged[0].value).toBe(2.8);
    expect(merged[0].notes).toBe('updated');
  });

  it('removeINRResult deletes only the matching id', () => {
    const existing = [
      makeResult({ id: 'a', createdAt: 1 }),
      makeResult({ id: 'b', createdAt: 2 }),
    ];

    expect(removeINRResult(existing, 'a').map((r) => r.id)).toEqual(['b']);
  });

  it('toFirestoreINRPayload omits undefined notes so Firestore accepts the write', () => {
    const payload = toFirestoreINRPayload(makeResult({ notes: undefined }));

    expect(payload).not.toHaveProperty('notes');
    expect(Object.values(payload).every((value) => value !== undefined)).toBe(true);
  });

  it('toFirestoreINRPayload keeps notes when they are present', () => {
    const payload = toFirestoreINRPayload(makeResult({ notes: 'Dose unchanged' }));
    expect(payload.notes).toBe('Dose unchanged');
  });

  it('persistGuestINRResults writes the full list so a reload can restore history', () => {
    const results = [
      makeResult({ id: 'a', createdAt: 1, value: 2.1 }),
      makeResult({ id: 'b', createdAt: 2, value: 2.6 }),
    ];

    persistGuestINRResults(results);

    expect(loadINRResults()).toEqual(results);
  });

  it('sortINRResultsNewestFirst orders by test date then createdAt', () => {
    const results = [
      makeResult({ id: 'old', date: '2026-12-01', createdAt: 1 }),
      makeResult({ id: 'newer-same-day', date: '2026-12-20', createdAt: 3 }),
      makeResult({ id: 'older-same-day', date: '2026-12-20', createdAt: 2 }),
    ];

    expect(sortINRResultsNewestFirst(results).map((r) => r.id)).toEqual([
      'newer-same-day',
      'older-same-day',
      'old',
    ]);
  });
});

describe('guest INR save timing', () => {
  it('does not persist an empty list when save runs after an awaited state update', async () => {
    const { persistGuestINRResults: persist } = await import('../utils/inrPersistence');
    const existing: INRResult[] = [];
    const incoming = [makeResult({ id: 'saved', value: 2.7 })];

    // Mirrors the modal submit path: a state update happens, then save continues after await.
    await Promise.resolve();
    const merged = mergeINRResults(existing, incoming);
    persist(merged);

    expect(loadINRResults()).toEqual(merged);
    expect(loadINRResults()).toHaveLength(1);
  });
});
