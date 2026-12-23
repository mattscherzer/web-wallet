import { describe, expect, it } from 'vitest';
import { editProblem, editUpdates, entryChanges, toForm } from './entryEdit';
import { txFactory } from '../test/txFactory';

const { inflow, outflow, transfer } = txFactory('2026-10-07');
const rent = outflow('cash', 10, { category: 'rent', notes: 'Hall' });

describe('editUpdates', () => {
  it('sends only the fields that changed', () => {
    const form = { ...toForm(rent), accountId: 'bank' as const, date: '2026-10-08' };
    expect(editUpdates(rent, form)).toEqual({ account_id: 'bank', date: '2026-10-08' });
  });

  it('keeps the reason of an Other entry in step with its notes and category', () => {
    const other = inflow('cash', 5, { category: 'other', notes: 'Raffle', reason: 'Raffle' });
    expect(editUpdates(other, { ...toForm(other), description: 'Tombola' })).toEqual({
      notes: 'Tombola',
      reason: 'Tombola',
    });
    expect(editUpdates(other, { ...toForm(other), category: 'literature' })).toEqual({
      category: 'literature',
      reason: null,
    });
  });

  it.each([
    ['an Other entry without a stored reason', inflow('cash', 5, { category: 'other', notes: 'Raffle' })],
    ['a transfer with an old category', transfer('cash', 'bank', 5, { category: '' })],
    ['a transfer without a source account', transfer(null, 'bank', 5)],
    ['notes with spaces around them', outflow('cash', 5, { category: 'rent', notes: ' Hall ' })],
  ])('sees no change in %s that was only opened', (_, tx) => {
    expect(editUpdates(tx, toForm(tx))).toEqual({});
  });
});

describe('editProblem', () => {
  it('asks for a valid amount, then for an actual change', () => {
    expect(editProblem(rent, { ...toForm(rent), amount: '0' })).toMatch(/above zero/);
    expect(editProblem(rent, { ...toForm(rent), description: ' Hall ' })).toMatch(/Change something/);
    expect(editProblem(rent, { ...toForm(rent), amount: '12,5' })).toBeNull();
    expect(editProblem(rent, { ...toForm(rent), description: 'Hall 2' })).toBeNull();
  });

  it('refuses a transfer to the same account and a money-out entry whose notes are cleared', () => {
    const move = transfer('cash', 'bank', 5);
    expect(editProblem(move, { ...toForm(move), accountId: 'cash' })).toMatch(/two different accounts/);
    expect(editProblem(rent, { ...toForm(rent), description: '' })).toMatch(/who was paid/);
  });

  it('lets an old money-out entry without notes have its amount fixed', () => {
    const old = outflow('cash', 5, { category: 'rent' });
    expect(editProblem(old, { ...toForm(old), amount: '6' })).toBeNull();
  });
});

describe('entryChanges', () => {
  it('lists every changed field as it reads on screen', () => {
    const after = { ...rent, amount: 12, account_id: 'bank' as const, category: 'donation', notes: 'Fund' };
    expect(entryChanges(rent, { ...after, date: '2026-10-08' })).toEqual([
      { label: 'Amount', from: '€10.00', to: '€12.00' },
      { label: 'Account', from: 'Cash Balance', to: 'Bank Account' },
      { label: 'Category', from: 'Rent', to: 'Donation to service' },
      { label: 'Date', from: 'October 7, 2026', to: 'October 8, 2026' },
      { label: 'Notes', from: '“Hall”', to: '“Fund”' },
    ]);
  });

  it('leaves out fields an old history row does not have', () => {
    expect(entryChanges({ amount: 5 }, { amount: 6, notes: 'x' }).map((c) => c.label)).toEqual(['Amount']);
  });
});
