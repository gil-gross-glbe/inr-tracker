// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, waitFor, act, cleanup } from '@testing-library/react';
import React from 'react';
import { INRResult } from '../types';
import { loadINRResults } from '../utils/localStorage';

const firestoreMocks = vi.hoisted(() => ({
  batchSet: vi.fn(),
  batchDelete: vi.fn(),
  batchCommit: vi.fn(async () => undefined),
  deleteDoc: vi.fn(async () => undefined),
}));

vi.mock('../config/firebase', () => ({
  db: {},
  auth: {},
  app: {},
}));

vi.mock('firebase/firestore', () => ({
  doc: vi.fn((_db: unknown, path: string, id?: string) => ({ path, id })),
  collection: vi.fn((_db: unknown, path: string) => ({ path })),
  setDoc: vi.fn(async () => undefined),
  writeBatch: vi.fn(() => ({
    set: firestoreMocks.batchSet,
    delete: firestoreMocks.batchDelete,
    commit: firestoreMocks.batchCommit,
  })),
  onSnapshot: vi.fn(() => () => undefined),
  query: vi.fn((col: unknown) => col),
  where: vi.fn(),
  deleteDoc: firestoreMocks.deleteDoc,
}));

const authState = vi.hoisted(() => ({
  user: { uid: 'guest_user' } as { uid: string } | null,
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ user: authState.user }),
}));

import { DataProvider, useDataContext } from '../contexts/DataContext';

const sampleResult = (overrides: Partial<INRResult> = {}): INRResult => ({
  id: 'inr-100',
  date: '2026-12-25',
  value: 2.4,
  weeklyDoseMg: 3.5,
  weeklyDoseOverridden: false,
  createdAt: 1_735_084_800_000,
  ...overrides,
});

function Harness({
  onReady,
}: {
  onReady: (ctx: ReturnType<typeof useDataContext>) => void;
}) {
  const ctx = useDataContext();
  React.useEffect(() => {
    onReady(ctx);
  }, [ctx, onReady]);
  return <div data-testid="count">{ctx.inrResults.length}</div>;
}

describe('DataContext INR persistence', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    localStorage.clear();
    authState.user = { uid: 'guest_user' };
    firestoreMocks.batchSet.mockClear();
    firestoreMocks.batchDelete.mockClear();
    firestoreMocks.batchCommit.mockClear();
    firestoreMocks.deleteDoc.mockClear();
  });

  it('saves a guest INR result to localStorage even when save runs after an await', async () => {
    let ctx: ReturnType<typeof useDataContext> | undefined;
    render(
      <DataProvider>
        <Harness onReady={(value) => { ctx = value; }} />
      </DataProvider>
    );

    await waitFor(() => expect(ctx?.isLoading).toBe(false));

    await act(async () => {
      await Promise.resolve();
      await ctx!.saveINRResults([sampleResult()]);
    });

    expect(loadINRResults()).toEqual([
      expect.objectContaining({ id: 'inr-100', value: 2.4, date: '2026-12-25' }),
    ]);
  });

  it('restores previously saved guest INR results after remount', async () => {
    localStorage.setItem(
      'inr_results',
      JSON.stringify([sampleResult({ id: 'persisted', value: 2.9 })])
    );

    let ctx: ReturnType<typeof useDataContext> | undefined;
    const { unmount } = render(
      <DataProvider>
        <Harness onReady={(value) => { ctx = value; }} />
      </DataProvider>
    );

    await waitFor(() => expect(ctx?.inrResults).toHaveLength(1));
    expect(ctx?.inrResults[0].value).toBe(2.9);
    unmount();

    ctx = undefined;
    render(
      <DataProvider>
        <Harness onReady={(value) => { ctx = value; }} />
      </DataProvider>
    );

    await waitFor(() => expect(ctx?.inrResults[0]?.id).toBe('persisted'));
  });

  it('writes authenticated INR results without undefined fields', async () => {
    authState.user = { uid: 'user-123' };
    firestoreMocks.batchCommit.mockResolvedValue(undefined);

    let ctx: ReturnType<typeof useDataContext> | undefined;
    render(
      <DataProvider>
        <Harness onReady={(value) => { ctx = value; }} />
      </DataProvider>
    );

    await waitFor(() => expect(ctx).toBeDefined());

    await act(async () => {
      await ctx!.saveINRResults([sampleResult({ notes: undefined })]);
    });

    expect(firestoreMocks.batchSet).toHaveBeenCalled();
    const payload = firestoreMocks.batchSet.mock.calls[0][1] as Record<string, unknown>;
    expect(payload).not.toHaveProperty('notes');
    expect(Object.values(payload).every((value) => value !== undefined)).toBe(true);
  });

  it('throws when an authenticated INR save fails so the UI can show an error', async () => {
    authState.user = { uid: 'user-123' };
    firestoreMocks.batchCommit.mockRejectedValue(new Error('permission-denied'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    let ctx: ReturnType<typeof useDataContext> | undefined;
    render(
      <DataProvider>
        <Harness onReady={(value) => { ctx = value; }} />
      </DataProvider>
    );

    await waitFor(() => expect(ctx).toBeDefined());

    await expect(
      act(async () => {
        await ctx!.saveINRResults([sampleResult({ notes: 'lab' })]);
      })
    ).rejects.toThrow('permission-denied');
    vi.restoreAllMocks();
  });
});
