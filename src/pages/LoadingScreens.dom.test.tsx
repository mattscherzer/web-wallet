// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AuthProvider } from '../auth/AuthProvider';
import { OwnerConfirmProvider } from '../auth/OwnerConfirm';
import { fakeWithUsers, ref } from '../test/fakeSupabase';
import { transactionRows } from '../test/transactionsTestKit';
import { walletApp } from '../test/walletTestKit';
import DashboardPage from './DashboardPage';
import HistoryPage from './HistoryPage';

vi.mock('../db/supabase', () => import('../test/fakeSupabase'));

beforeEach(() => {
  ref.fake = fakeWithUsers(transactionRows());
});
afterEach(cleanup);

function show(node: React.ReactNode) {
  ref.fake.signIn('u-anna');
  render(
    <AuthProvider>
      <OwnerConfirmProvider>{walletApp(node, { current: 'wa' })}</OwnerConfirmProvider>
    </AuthProvider>,
  );
}

const OVERVIEW_READS = ['entry_totals:select', 'transactions:select'];

describe('loading screens follow the LoadingOverview and LoadingHistory designs', () => {
  it.each(OVERVIEW_READS)('Overview shows its skeleton, never €0.00, until %s arrives', async (read) => {
    const release = ref.fake.holdNext(read);
    show(<DashboardPage />);
    expect(await screen.findByRole('status', { name: 'Loading' })).toBeTruthy();
    expect(screen.queryByText('Available to spend')).toBeNull();
    expect(screen.queryByText('€0.00')).toBeNull();

    release();
    expect(await screen.findByText('Available to spend')).toBeTruthy();
    expect(screen.queryByRole('status', { name: 'Loading' })).toBeNull();
  });

  it('History shows its skeleton, not "No entries yet", until the entries arrive', async () => {
    const release = ref.fake.holdNext('transactions:select');
    show(<HistoryPage />);
    expect(await screen.findByRole('heading', { name: 'History' })).toBeTruthy();
    expect(screen.getByRole('status', { name: 'Loading' })).toBeTruthy();
    expect(screen.queryByText('No entries yet')).toBeNull();
    expect(screen.queryByRole('searchbox', { name: 'Search history' })).toBeNull();

    release();
    expect(await screen.findByRole('searchbox', { name: 'Search history' })).toBeTruthy();
    expect(screen.queryByRole('status', { name: 'Loading' })).toBeNull();
  });

  it.each(OVERVIEW_READS)('Overview says its first load of %s failed and loads again on Try again', async (read) => {
    ref.fake.failNext(read, { message: 'network down' });
    show(<DashboardPage />);
    expect((await screen.findByRole('alert')).textContent).toContain('Couldn’t load your balances');
    expect(screen.queryByRole('status', { name: 'Loading' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Available to spend')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('History says its first load failed and loads again on Try again', async () => {
    ref.fake.failNext('transactions:select', { message: 'network down' });
    show(<HistoryPage />);
    expect((await screen.findByRole('alert')).textContent).toContain('Couldn’t load the history');
    expect(screen.queryByRole('status', { name: 'Loading' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('searchbox', { name: 'Search history' })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
