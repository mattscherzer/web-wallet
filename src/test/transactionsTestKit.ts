import { createFakeSupabase, entryRow, ref, twoWalletRows } from './fakeSupabase';

export function transactionRows() {
  const rows = twoWalletRows();
  const removed = entryRow({
    id: 't5',
    type: 'outflow',
    amount: 80,
    date: '2026-03-05',
    account_id: 'cash',
    category: 'rent',
    notes: 'a5 dup',
    deleted: true,
    removed_reason: 'Duplicate',
    removed_by: 'Anna',
  });
  return { ...rows, transactions: [...rows.transactions, removed] };
}

export const seedEntries = () => void (ref.fake = createFakeSupabase(transactionRows()));
