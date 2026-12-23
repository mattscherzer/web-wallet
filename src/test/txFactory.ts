import type { AccountId } from '../domain/accounts';
import type { Transaction } from '../domain/transaction';

/** Builders for numbered entries that all fall on `date` unless told otherwise. */
export function txFactory(date: string) {
  let seq = 0;
  const entry = (fields: Pick<Transaction, 'type' | 'amount' | 'account_id'> & Partial<Transaction>): Transaction => ({
    id: `tx-${String(++seq).padStart(4, '0')}`,
    wallet_id: 'w1',
    date,
    from_account_id: null,
    category: 'other',
    notes: '',
    reason: null,
    created_at: `${date}T10:00:00Z`,
    updated_at: `${date}T10:00:00Z`,
    deleted: false,
    ...fields,
  });
  type More = Partial<Transaction>;
  return {
    inflow: (account_id: AccountId, amount: number, more?: More) =>
      entry({ type: 'inflow', account_id, amount, ...more }),
    outflow: (account_id: AccountId, amount: number, more?: More) =>
      entry({ type: 'outflow', account_id, amount, ...more }),
    transfer: (from_account_id: AccountId | null, account_id: AccountId, amount: number, more?: More) =>
      entry({ type: 'transfer', category: 'transfer', from_account_id, account_id, amount, ...more }),
  };
}
