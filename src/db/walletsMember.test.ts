import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeSupabase, FAKE_USERS, ref, twoWalletRows } from '../test/fakeSupabase';
import { createWallet } from './wallets';

vi.mock('./supabase', () => import('../test/fakeSupabase'));

beforeEach(() => {
  ref.fake = createFakeSupabase({ ...twoWalletRows(), wallet_members: [] }, { users: FAKE_USERS });
});

describe('createWallet', () => {
  it('T15 creates the wallet and its owner in one database step, so nothing is left half-made and the owner can use it right away', async () => {
    ref.fake.signIn('u-owner');
    const wallet = await createWallet('Autumn Retreat');
    expect(ref.fake.rpcCalls).toEqual([{ name: 'create_wallet', args: { name: 'Autumn Retreat' } }]);
    expect(wallet.name).toBe('Autumn Retreat');
    expect(ref.fake.tables.wallet_members).toEqual([{ user_id: 'u-owner', wallet_id: wallet.id, role: 'owner' }]);
    expect(ref.fake.queries.filter((q) => q.op === 'insert')).toEqual([]);
  });
});
