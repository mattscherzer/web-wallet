import type { AccountId } from '../domain/accounts';
import { emptyBalances, summarizeBalances } from '../domain/balances';
import { fetchAccountBalances } from '../db/queries';
import { useWalletQuery } from './useWalletQuery';

function useBalancesQuery() {
  return useWalletQuery<Record<AccountId, number> | null>(fetchAccountBalances, [], null, 'transactions');
}

export function useLoadedAccountBalances() {
  return useBalancesQuery().data;
}

export function useBalanceSummary() {
  const { data, ...state } = useBalancesQuery();
  return { ...summarizeBalances(data ?? emptyBalances()), ...state };
}
