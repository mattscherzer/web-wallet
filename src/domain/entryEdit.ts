import { fromAccountLabel, getAccountLabel } from './accounts';
import { categoryLabel, toTransactionInput, validateRecord, type RecordForm } from './recordForm';
import type { Transaction } from './transaction';
import { formatDate } from '../utils/dateHelpers';
import { formatCurrency } from '../utils/formatCurrency';

type EntryInput = ReturnType<typeof toTransactionInput>;

export const toForm = (tx: Transaction): RecordForm => ({
  type: tx.type,
  amount: String(Number(tx.amount)),
  accountId: tx.account_id,
  fromAccountId: tx.from_account_id ?? null,
  category: tx.category,
  description: tx.notes,
  date: tx.date,
});

/** Compared form to form, so values an old row stores differently are not taken for edits. */
export function editUpdates(tx: Transaction, form: RecordForm): Partial<EntryInput> {
  const before: Record<string, unknown> = toTransactionInput(toForm(tx), tx.wallet_id);
  const after = toTransactionInput(form, tx.wallet_id);
  return Object.fromEntries(Object.entries(after).filter(([key, value]) => value !== before[key]));
}

/** A problem the entry already had, such as missing notes, does not block fixing something else. */
export function editProblem(tx: Transaction, form: RecordForm): string | null {
  const known = validateRecord(toForm(tx)).map((e) => e.message);
  const found = validateRecord(form).find((e) => !known.includes(e.message));
  if (found) return found.message;
  return Object.keys(editUpdates(tx, form)).length === 0 ? 'Change something first' : null;
}

const FIELDS: { key: keyof Transaction; label: string; show: (row: Partial<Transaction>) => string }[] = [
  { key: 'amount', label: 'Amount', show: (row) => formatCurrency(Number(row.amount)) },
  { key: 'from_account_id', label: 'From account', show: fromAccountLabel },
  { key: 'account_id', label: 'Account', show: (row) => (row.account_id ? getAccountLabel(row.account_id) : '') },
  { key: 'category', label: 'Category', show: (row) => categoryLabel(row.category ?? '') },
  { key: 'date', label: 'Date', show: (row) => formatDate(row.date ?? '') },
  { key: 'notes', label: 'Notes', show: (row) => `“${row.notes}”` },
];

export function entryChanges(before: Partial<Transaction>, after: Partial<Transaction>) {
  return FIELDS.filter(({ key }) => before[key] !== undefined && after[key] !== undefined)
    .map(({ label, show }) => ({ label, from: show(before), to: show(after) }))
    .filter(({ from, to }) => from !== to);
}
