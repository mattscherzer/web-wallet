import type { Transaction } from './transaction';
import { authorLabel } from './authorLabel';
import { csvMoney, csvText, whatText } from './csvCells';
import { entryEffect } from './reports';

export const HISTORY_CSV_HEADER = ['Date', 'In', 'Out', 'What', 'Balance', 'Prudent Reserve', 'Created by'];

/** In cents. Null for a transfer that stays within the available accounts or within the reserve. */
function moneyEffect(tx: Transaction) {
  const { availableChange: main, reserveChange: reserve } = entryEffect(tx);
  if (tx.type !== 'transfer') return { shown: main || reserve, main, reserve };
  if (!tx.from_account_id) return { shown: 0, main: 0, reserve: 0 };
  return main === 0 ? null : { shown: main, main, reserve };
}

function shortDate(date: string): string {
  const [year, month, day] = date.slice(0, 10).split('-');
  return `${day}.${month}.${year.slice(2)}`;
}

/** Expects transactions in chronological order. */
export function buildHistoryCsvRows(transactions: Transaction[]): string[][] {
  let mainBalance = 0;
  let reserveBalance = 0;

  const rows = [HISTORY_CSV_HEADER];

  for (const tx of transactions) {
    if (tx.deleted) continue;
    const effect = moneyEffect(tx);
    if (!effect) continue;

    mainBalance += effect.main;
    reserveBalance += effect.reserve;

    rows.push([
      shortDate(tx.date),
      effect.shown > 0 ? csvMoney(effect.shown) : '',
      effect.shown < 0 ? csvMoney(-effect.shown) : '',
      csvText(whatText(tx)),
      csvMoney(mainBalance),
      `+${csvMoney(reserveBalance)}`,
      csvText(authorLabel(tx)),
    ]);
  }

  return rows;
}

export function buildHistoryCsv(transactions: Transaction[], walletName?: string): string {
  const lines = buildHistoryCsvRows(transactions).map((e) => e.join(','));
  if (walletName) lines.unshift(`Wallet,${csvText(walletName)}`);
  return lines.join('\n');
}
