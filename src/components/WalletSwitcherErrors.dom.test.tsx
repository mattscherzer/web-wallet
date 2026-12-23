// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createFakeSupabase, ref, twoWalletRows } from '../test/fakeSupabase';
import { walletApp } from '../test/walletTestKit';
import AppBar from './AppBar';

vi.mock('../db/supabase', () => import('../test/fakeSupabase'));

beforeEach(() => {
  ref.fake = createFakeSupabase(twoWalletRows());
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('wallet switcher when balances cannot be loaded', () => {
  it('says so, offers Retry, and shows the balances once it works', async () => {
    render(walletApp(<AppBar />, { current: 'wa' }));
    fireEvent.click(await screen.findByRole('button', { name: /Thursday SLAA Meeting/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Wallets' });
    ref.fake.failNext('entry_totals:select', { message: 'offline' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    fireEvent.click(await screen.findByRole('button', { name: /Thursday SLAA Meeting/ }));
    const again = await screen.findByRole('dialog', { name: 'Wallets' });

    expect((await within(again).findByRole('alert')).textContent).toMatch(/couldn.t load the balances/i);
    expect(within(again).getAllByText('Balance unavailable').length).toBeGreaterThan(0);

    fireEvent.click(within(again).getByRole('button', { name: 'Retry' }));
    expect(await within(again).findByText(/949\.80/)).toBeTruthy();
    expect(within(again).queryByRole('alert')).toBeNull();
  });
});
