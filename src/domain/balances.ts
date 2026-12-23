import { MAIN_ACCOUNTS, RESERVE_ACCOUNTS, type Account, type AccountId } from './accounts';
import type { Transaction } from './transaction';

type Movement = Pick<Transaction, 'type' | 'account_id' | 'from_account_id'>;

/** `amount` may arrive from Postgres `numeric` columns as a string. */
export type BalanceInput = Movement & { amount: number | string; deleted?: boolean };

export function emptyBalances(): Record<AccountId, number> {
  return { cash: 0, paypal: 0, bank: 0, prudent_reserve: 0 };
}

/** What one entry adds to each account it touches, source first, in the unit of `amount`. */
export function accountChanges(tx: Movement, amount: number): [AccountId, number][] {
  if (tx.type === 'outflow') return [[tx.account_id, -amount]];
  const gained: [AccountId, number] = [tx.account_id, amount];
  return tx.type === 'transfer' && tx.from_account_id ? [[tx.from_account_id, -amount], gained] : [gained];
}

export function computeAccountBalances(transactions: Iterable<BalanceInput>): Record<AccountId, number> {
  const balances = emptyBalances();
  for (const t of transactions) {
    if (t.deleted) continue;
    for (const [account, change] of accountChanges(t, Number(t.amount))) balances[account] += change;
  }
  return balances;
}

export function availableByWallet(
  walletIds: string[],
  rows: (BalanceInput & { wallet_id: string })[],
): Record<string, number> {
  return Object.fromEntries(
    walletIds.map((id) => {
      const balances = computeAccountBalances(rows.filter((r) => r.wallet_id === id));
      return [id, Math.round(summarizeBalances(balances).spendableTotal * 100) / 100];
    }),
  );
}

const sumBalances = (accounts: { balance: number }[]) => accounts.reduce((sum, a) => sum + a.balance, 0);

export function summarizeBalances(balances: Record<AccountId, number>) {
  const withBalance = (account: Account) => ({ ...account, balance: balances[account.id] ?? 0 });
  const main = MAIN_ACCOUNTS.map(withBalance);
  const reserve = RESERVE_ACCOUNTS.map(withBalance);
  const spendableTotal = sumBalances(main);
  return { main, reserve, spendableTotal, grandTotal: spendableTotal + sumBalances(reserve) };
}
