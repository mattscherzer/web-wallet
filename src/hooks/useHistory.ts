import { useMemo } from 'react';
import { matchesSearch, type Transaction } from '../domain/transaction';
import { fetchTransactions } from '../db/queries';
import { useWalletQuery } from './useWalletQuery';

const NO_ENTRIES: Transaction[] = [];

export function useFilteredTransactionsState(
  filter: 'all' | 'inflow' | 'outflow' | 'transfer',
  searchQuery: string,
  includeRemoved = false,
) {
  const { data: fetched, ...query } = useWalletQuery<Transaction[]>(
    (walletId) =>
      fetchTransactions(walletId, {
        type: filter === 'all' ? undefined : filter,
        removed: includeRemoved ? 'include' : 'exclude',
      }),
    [filter, includeRemoved],
    NO_ENTRIES,
    'transactions',
  );
  const transactions = useMemo(() => fetched.filter((t) => matchesSearch(t, searchQuery)), [fetched, searchQuery]);
  return { transactions, ...query };
}

export function useRecentTransactions(limit = 5) {
  return useWalletQuery<Transaction[]>(
    (walletId) => fetchTransactions(walletId, { limit }),
    [limit],
    [],
    'transactions',
  );
}
