import { fromAccountLabel, getAccountLabel, type AccountId } from './accounts';
import { accountChanges, summarizeBalances } from './balances';
import { formatSignedCurrency } from '../utils/formatCurrency';

export type RecordType = 'inflow' | 'outflow' | 'transfer';

export const TYPE_PARAMS: Record<string, RecordType> = {
  in: 'inflow',
  out: 'outflow',
  transfer: 'transfer',
};

export function typeParam(type: RecordType): string {
  return type === 'inflow' ? 'in' : type === 'outflow' ? 'out' : 'transfer';
}

export interface Category {
  id: string;
  label: string;
}

export const CATEGORIES: Record<'inflow' | 'outflow', Category[]> = {
  inflow: [
    { id: '7th-tradition', label: '7th Tradition' },
    { id: 'literature', label: 'Literature sales' },
    { id: 'other', label: 'Other' },
  ],
  outflow: [
    { id: 'rent', label: 'Rent' },
    { id: 'literature', label: 'Literature purchases' },
    { id: 'donation', label: 'Donation to service' },
    { id: 'other', label: 'Other' },
  ],
};

export const sentenceCase = (id: string) => id.charAt(0).toUpperCase() + id.slice(1).replace(/-/g, ' ');

export const categoryLabel = (id: string) =>
  [...CATEGORIES.inflow, ...CATEGORIES.outflow].find((c) => c.id === id)?.label ?? sentenceCase(id);

export interface RecordForm {
  type: RecordType;
  amount: string;
  accountId: AccountId;
  /** Null only for an old transfer saved without its source account. */
  fromAccountId: AccountId | null;
  category: string;
  description: string;
  date: string;
}

export function initialRecordForm(type: RecordType, today: string): RecordForm {
  return {
    type,
    amount: '',
    accountId: type === 'transfer' ? 'bank' : 'cash',
    fromAccountId: 'cash',
    category: type === 'transfer' ? '' : CATEGORIES[type][0].id,
    description: '',
    date: today,
  };
}

export function switchRecordType(form: RecordForm, type: RecordType): RecordForm {
  return {
    ...form,
    type,
    category: type === 'transfer' ? '' : CATEGORIES[type][0].id,
    accountId: type === 'transfer' ? (form.fromAccountId === 'bank' ? 'cash' : 'bank') : form.accountId,
  };
}

export interface FieldError {
  field: 'amount' | 'accountId' | 'description' | 'date';
  message: string;
}

export function parseAmount(text: string): number {
  const t = text.trim().replace(/\s/g, '');
  if (!/^\d+([.,]\d{1,2})?$/.test(t)) return NaN;
  return Number(t.replace(',', '.'));
}

export function validateRecord(form: RecordForm): FieldError[] {
  const errors: FieldError[] = [];
  const amount = parseAmount(form.amount);
  if (!(amount > 0)) errors.push({ field: 'amount', message: 'Enter an amount above zero, with up to two decimals' });
  if (form.type === 'transfer' && form.accountId === form.fromAccountId) {
    errors.push({ field: 'accountId', message: 'Choose two different accounts' });
  }
  if (!form.description.trim()) {
    if (form.type === 'outflow') {
      errors.push({ field: 'description', message: 'Say who was paid or what it was for' });
    } else if (form.type === 'inflow' && form.category === 'other') {
      errors.push({ field: 'description', message: 'Say what this was for' });
    }
  }
  if (!form.date) errors.push({ field: 'date', message: 'Choose a date' });
  return errors;
}

export function descriptionLabel(form: Pick<RecordForm, 'type' | 'category'>): string {
  if (form.type === 'outflow') return 'Paid to or what for';
  if (form.type === 'inflow' && form.category === 'other') return 'What was it for?';
  return 'Notes (optional)';
}

export function recordPreview(form: RecordForm, balances: Record<AccountId, number>) {
  const movement = { type: form.type, account_id: form.accountId, from_account_id: form.fromAccountId };
  const changes = accountChanges(movement, parseAmount(form.amount) || 0);
  const after = { ...balances };
  for (const [id, change] of changes) after[id] += change;
  return {
    lines: changes.map(([accountId, change]) => ({ accountId, after: balances[accountId] + change })),
    availableAfter: summarizeBalances(after).spendableTotal,
  };
}

export function recordActionLabel(form: RecordForm, locale?: string): string {
  const amount = parseAmount(form.amount);
  if (!(amount > 0)) return 'Record';
  const money = formatSignedCurrency(amount, form.type, locale);
  const to = getAccountLabel(form.accountId);
  if (form.type === 'inflow') return `Record ${money} into ${to}`;
  if (form.type === 'outflow') return `Record ${money} from ${to}`;
  return `Record ${money} from ${fromAccountLabel({ from_account_id: form.fromAccountId })} to ${to}`;
}

export function toTransactionInput(form: RecordForm, walletId: string) {
  const description = form.description.trim();
  const base = {
    wallet_id: walletId,
    amount: parseAmount(form.amount),
    date: form.date,
    account_id: form.accountId,
    notes: description,
  };
  const { type, category } = form;
  if (type === 'transfer') {
    return { ...base, type, from_account_id: form.fromAccountId, category: 'transfer', reason: null };
  }
  return { ...base, type, from_account_id: null, category, reason: category === 'other' ? description : null };
}
