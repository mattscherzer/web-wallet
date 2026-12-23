// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ref } from '../test/fakeSupabase';
import { walletApp } from '../test/walletTestKit';
import { seedEntries } from '../test/transactionsTestKit';
import HistoryPage from './HistoryPage';

vi.mock('../db/supabase', () => import('../test/fakeSupabase'));

beforeEach(seedEntries);
afterEach(cleanup);

describe('History page', () => {
  it('filters by type, searches, and reveals removed entries on request', async () => {
    render(walletApp(<HistoryPage />, { current: 'wa', path: '/history' }));
    expect(await screen.findByText(/a1/)).toBeTruthy();
    expect(screen.getByText(/a2/)).toBeTruthy();
    expect(screen.queryByText(/a5 dup/)).toBeNull();

    expect(screen.getByText(/a1/).closest('a')?.getAttribute('href')).toBe('/history/t1');

    fireEvent.click(screen.getByRole('button', { name: 'Money out' }));
    expect(await screen.findByText(/a2/)).toBeTruthy();
    expect(screen.queryByText(/a1/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search history' }), { target: { value: 'a3' } });
    expect(await screen.findByText(/a3/)).toBeTruthy();
    expect(screen.queryByText(/a1/)).toBeNull();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search history' }), { target: { value: '' } });

    const toggle = await screen.findByRole('button', { name: /Removed/ });
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(toggle);
    expect(await screen.findByText(/a5 dup/)).toBeTruthy();
    expect(screen.getByText('Removed', { selector: '[data-status="removed"]' })).toBeTruthy();
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
  });

  it('says nothing matches, not that the wallet is empty, when a type has no entries', async () => {
    ref.fake.tables.transactions = ref.fake.tables.transactions.filter((t) => t.type !== 'transfer');
    render(walletApp(<HistoryPage />, { current: 'wa', path: '/history' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Transfer' }));
    expect(await screen.findByText('No matching entries')).toBeTruthy();
    expect(screen.queryByText('No entries yet')).toBeNull();
  });
});
