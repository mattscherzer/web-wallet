import { describe, expect, it } from 'vitest';
import type { AccountId } from './accounts';
import {
  descriptionLabel,
  initialRecordForm,
  parseAmount,
  recordActionLabel,
  recordPreview,
  switchRecordType,
  validateRecord,
  type RecordForm,
} from './recordForm';

const base = (over: Partial<RecordForm> = {}): RecordForm => ({
  type: 'inflow',
  amount: '145,50',
  accountId: 'cash',
  fromAccountId: 'bank',
  category: '7th-tradition',
  description: '',
  date: '2026-10-07',
  ...over,
});

const fieldsOf = (over: Partial<RecordForm>) => validateRecord(base(over)).map((e) => e.field);

const BALANCES: Record<AccountId, number> = { cash: 100, paypal: 0, bank: 802.5, prudent_reserve: 500 };

describe('validateRecord', () => {
  it('rejects a zero, negative or missing amount and accepts a comma decimal', () => {
    for (const amount of ['', '0', '0,00', '-5', 'abc']) {
      expect(fieldsOf({ amount }), amount).toContain('amount');
    }
    expect(fieldsOf({ amount: '12,50' })).toEqual([]);
    expect(parseAmount('12,50')).toBe(12.5);
    expect(parseAmount('12.5')).toBe(12.5);
    expect(parseAmount('abc')).toBeNaN();
    expect(validateRecord(base({ amount: '0' }))[0].message).toMatch(/amount/i);
  });

  it('rejects a transfer from and to the same account', () => {
    expect(fieldsOf({ type: 'transfer', accountId: 'bank', fromAccountId: 'bank' })).toEqual(['accountId']);
    expect(fieldsOf({ type: 'transfer', accountId: 'bank', fromAccountId: 'cash' })).toEqual([]);
  });

  it('requires a description for Other and for every money out', () => {
    expect(fieldsOf({ type: 'outflow', category: 'rent' })).toEqual(['description']);
    expect(fieldsOf({ type: 'outflow', category: 'rent', description: 'Hall rent' })).toEqual([]);
    expect(fieldsOf({ category: 'other', description: '  ' })).toEqual(['description']);
    expect(fieldsOf({ category: 'literature' })).toEqual([]);
  });
});

describe('record preview and action', () => {
  it('previews balances after and says what the button will do', () => {
    const out = base({ type: 'outflow', amount: '60', accountId: 'bank' });
    const p = recordPreview(out, BALANCES);
    expect(p.lines).toEqual([{ accountId: 'bank', after: 742.5 }]);
    expect(p.availableAfter).toBeCloseTo(842.5);
    expect(recordActionLabel(out, 'en')).toBe('Record −€60.00 from Bank Account');

    expect(recordActionLabel(base(), 'en')).toBe('Record +€145.50 into Cash Balance');
    expect(recordPreview(base(), BALANCES).availableAfter).toBeCloseTo(1048);

    const toReserve = base({ type: 'transfer', amount: '50', accountId: 'prudent_reserve' });
    expect(recordActionLabel(toReserve, 'en')).toBe('Record €50.00 from Bank Account to Prudent Reserve');
    const r = recordPreview(toReserve, BALANCES);
    expect(r.lines).toEqual([
      { accountId: 'bank', after: 752.5 },
      { accountId: 'prudent_reserve', after: 550 },
    ]);
    expect(r.availableAfter).toBeCloseTo(852.5);
  });

  it.each<[string, Partial<RecordForm>, number]>([
    ['a transfer to the reserve', { type: 'transfer', amount: '50', accountId: 'prudent_reserve' }, -50],
    [
      'a transfer between available accounts',
      { type: 'transfer', amount: '150', fromAccountId: 'cash', accountId: 'bank' },
      0,
    ],
    ['money in', { amount: '10' }, 10],
    ['money out', { type: 'outflow', amount: '10' }, -10],
  ])('changes what is available after %s', (_what, over, change) => {
    expect(recordPreview(base(over), BALANCES).availableAfter).toBe(902.5 + change);
  });
});

describe('initialRecordForm and switchRecordType', () => {
  it('starts money in on cash and a transfer on the bank with no category', () => {
    expect(initialRecordForm('inflow', '2026-10-07')).toMatchObject({
      accountId: 'cash',
      category: '7th-tradition',
      date: '2026-10-07',
      amount: '',
    });
    expect(initialRecordForm('transfer', '2026-10-07')).toMatchObject({ accountId: 'bank', category: '' });
  });

  it('resets the category and moves a transfer destination off its source, keeping what was typed', () => {
    const typed = base({ type: 'outflow', category: 'rent', amount: '5', accountId: 'paypal' });
    expect(switchRecordType(typed, 'inflow')).toMatchObject({
      category: '7th-tradition',
      amount: '5',
      accountId: 'paypal',
    });
    expect(switchRecordType({ ...typed, fromAccountId: 'cash' }, 'transfer')).toMatchObject({
      category: '',
      accountId: 'bank',
    });
    expect(switchRecordType({ ...typed, fromAccountId: 'bank' }, 'transfer').accountId).toBe('cash');
  });
});

describe('descriptionLabel', () => {
  it('asks what money out was for, what Other money in was for, and otherwise offers notes', () => {
    expect(descriptionLabel(base({ type: 'outflow' }))).toBe('Paid to or what for');
    expect(descriptionLabel(base({ category: 'other' }))).toBe('What was it for?');
    expect(descriptionLabel(base())).toBe('Notes (optional)');
    expect(descriptionLabel(base({ type: 'transfer', category: '' }))).toBe('Notes (optional)');
  });
});
