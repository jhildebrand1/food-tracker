import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { AccountSnapshot, QueuedSyncOperation } from './storage/db';
import type { SyncOperation } from './types/models';

const memorySnapshots = new Map<string, AccountSnapshot>();
const memoryQueue = new Map<string, QueuedSyncOperation[]>();

vi.mock('./storage/db', async () => {
  const actual = await vi.importActual<typeof import('./storage/db')>('./storage/db');
  return {
    ...actual,
    loadSnapshot: async (id: string) => memorySnapshots.get(id),
    saveSnapshot: async (snap: AccountSnapshot) => {
      memorySnapshots.set(snap.accountId, snap);
    },
    clearAccountData: async (id: string) => {
      memorySnapshots.delete(id);
      memoryQueue.delete(id);
    },
    enqueueSyncOp: async (id: string, op: SyncOperation) => {
      const list = memoryQueue.get(id) ?? [];
      list.push({ ...op, accountId: id });
      memoryQueue.set(id, list);
    },
    getSyncQueue: async (id: string) => memoryQueue.get(id) ?? [],
    removeSyncOp: async () => undefined,
  };
});

import App from './App';

describe('MacroLedger App end-to-end UI flow', () => {
  beforeEach(() => {
    memorySnapshots.clear();
    memoryQueue.clear();
    localStorage.clear();
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });
  });

  it('launches Demo Mode onto Today check-in, logs food, enforces Not Today guard, and updates Settings', async () => {
    render(<App />);

    // 1. Welcome screen
    const demoBtn = await screen.findByRole('button', {
      name: /Try Local Demo Mode/i,
    });
    fireEvent.click(demoBtn);

    // 2. Smart Launch opens Today dashboard with morning weight prompt because Today has no food yet
    expect(
      await screen.findByText(/Good morning, Demo User/i),
    ).toBeInTheDocument();

    // 3. Switch to Add Data -> Quick Add 400 kcal meal
    fireEvent.click(screen.getAllByRole('button', { name: /Add Data/i })[0]);
    fireEvent.click(screen.getByRole('tab', { name: /Quick/i }));

    fireEvent.change(screen.getByLabelText(/Label/i), {
      target: { value: 'Turkey Wrap' },
    });
    fireEvent.change(screen.getByLabelText(/Calories/i), {
      target: { value: '450' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Quick Log Calories/i }));

    await waitFor(() => {
      expect(screen.getByText('Turkey Wrap')).toBeInTheDocument();
      expect(screen.getByText(/1550 kcal left/i)).toBeInTheDocument();
    });

    // 4. Switch to yesterday -> shows "Not Today" banner and prompts confirmation on save
    fireEvent.click(screen.getByRole('button', { name: /Previous day/i }));
    expect(screen.getByText(/not Today/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Calories/i), {
      target: { value: '200' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Quick Log Calories/i }));

    expect(
      await screen.findByText(/Are you sure\? Not Today/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));

    // 5. Trends view renders charts
    fireEvent.click(screen.getAllByRole('button', { name: /Trends/i })[0]);
    expect(await screen.findByText(/Weight Trend/i)).toBeInTheDocument();

    // 6. Settings lets user change display name
    fireEvent.click(screen.getAllByRole('button', { name: /Settings/i })[0]);
    const nameInput = await screen.findByLabelText(/Display Name/i);
    fireEvent.change(nameInput, { target: { value: 'Jordan' } });
    fireEvent.click(
      screen.getByRole('button', { name: /Save Profile & Limits/i }),
    );
    expect(await screen.findByText(/Profile & limits saved/i)).toBeInTheDocument();
  });
});
