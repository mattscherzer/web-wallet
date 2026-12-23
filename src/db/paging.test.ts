import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeSupabase, ref } from '../test/fakeSupabase';
import { fetchAccountBalances, fetchTransactions } from './queries';
import { fetchWalletAvailableBalances } from './wallets';

vi.mock('./supabase', () => import('../test/fakeSupabase'));

beforeEach(() => {
  const rows = Array.from({ length: 2300 }, (_, i) => ({
    id: `t${String(i).padStart(5, '0')}`,
    wallet_id: i % 2 === 0 ? 'wa' : 'wb',
    type: 'inflow',
    amount: 1,
    account_id: 'bank',
    from_account_id: null,
    deleted: false,
  }));
  ref.fake = createFakeSupabase({ transactions: rows });
});

describe('more than 1000 entries', () => {
  it('still lists every entry of a wallet once', async () => {
    const ids = (await fetchTransactions('wa')).map((t) => t.id);
    expect(ids).toHaveLength(1150);
    expect(new Set(ids).size).toBe(1150);
  });

  it('still adds up every entry of a wallet', async () => {
    expect((await fetchAccountBalances('wa')).bank).toBe(1150);
  });

  it('still adds up every entry in the switcher balances', async () => {
    expect(await fetchWalletAvailableBalances(['wa', 'wb'])).toEqual({ wa: 1150, wb: 1150 });
  });
});
