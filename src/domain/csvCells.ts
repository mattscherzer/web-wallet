import { sentenceCase } from './recordForm';
import type { Transaction } from './transaction';

export function whatText(tx: Transaction): string {
  if (tx.notes && ['', 'other', 'transfer'].includes(tx.category)) return tx.notes;
  const what = sentenceCase(tx.category) || 'Transaction';
  return tx.notes ? `${what} - ${tx.notes}` : what;
}

export const csvMoney = (cents: number) => (cents / 100).toFixed(2);

export const quoted = (text: string) => `"${text.replace(/"/g, '""')}"`;

const FORMULA_START = /^[=+\-@\t\r]/;

/** Spreadsheets run text starting with these characters as formulas. */
export const csvText = (text: string) => quoted(FORMULA_START.test(text) ? `'${text}` : text);
