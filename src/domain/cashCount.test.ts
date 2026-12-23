import { describe, expect, it } from 'vitest';
import {
  countReducer,
  DENOMINATIONS,
  HISTORY_LIMIT,
  initialCountState,
  MAX_COUNT,
  parseCount,
  pieceSummary,
  totalCents,
  type CountAction,
  type CountState,
} from './cashCount';

const run = (actions: CountAction[], from = initialCountState()) => actions.reduce(countReducer, from);

const pieces = (patch: Record<number, number>) => DENOMINATIONS.map((_, i) => patch[i] ?? 0);
const holding = (patch: Record<number, number>): CountState => ({ ...initialCountState(), counts: pieces(patch) });

const add = (index: number): CountAction => ({ type: 'add', index });
const remove = (index: number): CountAction => ({ type: 'remove', index });
const undo: CountAction = { type: 'undo' };
const type = (index: number, value: number): CountAction => ({ type: 'set', index, value, typing: true });

describe('denominations', () => {
  it('lists 4 notes then 8 coins, largest first, in integer cents', () => {
    expect(DENOMINATIONS.map((d) => [d.label, d.cents, d.kind])).toEqual([
      ['€50', 5000, 'notes'],
      ['€20', 2000, 'notes'],
      ['€10', 1000, 'notes'],
      ['€5', 500, 'notes'],
      ['€2', 200, 'coins'],
      ['€1', 100, 'coins'],
      ['50c', 50, 'coins'],
      ['20c', 20, 'coins'],
      ['10c', 10, 'coins'],
      ['5c', 5, 'coins'],
      ['2c', 2, 'coins'],
      ['1c', 1, 'coins'],
    ]);
  });

  it('starts at zero counts, Add mode, empty history', () => {
    expect(initialCountState()).toEqual({ counts: new Array(12).fill(0), mode: 'add', history: [] });
  });
});

describe('add, remove and set', () => {
  it('increments only the tapped denomination', () => {
    expect(run([add(0), add(0), add(7)]).counts).toEqual(pieces({ 0: 2, 7: 1 }));
  });

  it('decrements and floors at zero', () => {
    const one = run([remove(3)], holding({ 3: 2 }));
    expect(one.counts[3]).toBe(1);
    expect(run([remove(3), remove(3)], one).counts[3]).toBe(0);
  });

  it.each([
    [12, 12],
    [10000, MAX_COUNT],
    [-4, 0],
    [Number.NaN, 0],
    [2.9, 2],
  ])('sets %s as %s', (value, expected) => {
    expect(run([{ type: 'set', index: 1, value }]).counts[1]).toBe(expected);
  });
});

it.each([
  ['12', 12],
  ['1a2', 12],
  ['', 0],
  ['abc', 0],
  ['0009', 9],
  ['99999', MAX_COUNT],
  [' 7 ', 7],
  ['-5', 5],
  ['１２', 12],
])('parseCount reads "%s" as %s', (text, expected) => {
  expect(parseCount(text)).toBe(expected);
});

describe('modes', () => {
  it('switching mode keeps counts and undo history untouched', () => {
    const before = run([add(0), add(5)]);
    const after = run(
      [
        { type: 'setMode', mode: 'remove' },
        { type: 'setMode', mode: 'type' },
        { type: 'setMode', mode: 'add' },
      ],
      before,
    );
    expect(after.counts).toEqual(before.counts);
    expect(after.history).toEqual(before.history);
    expect(run([{ type: 'setMode', mode: 'remove' }], before).mode).toBe('remove');
  });
});

describe('undo and clear', () => {
  it('undo reverts exactly one step', () => {
    const s = run([add(0), add(0), undo]);
    expect(s.counts[0]).toBe(1);
    expect(s.history).toHaveLength(1);
  });

  it('clear zeroes everything and can be undone', () => {
    const counted = run([add(0), add(9)]);
    const cleared = run([{ type: 'clear' }], counted);
    expect(cleared.counts).toEqual(pieces({}));
    expect(run([undo], cleared).counts).toEqual(counted.counts);
  });

  it('undo with empty history is a no-op', () => {
    expect(run([undo])).toEqual(initialCountState());
  });

  it('caps history at 100 steps', () => {
    const s = run(new Array(150).fill(add(0)));
    expect(s.counts[0]).toBe(150);
    expect(s.history).toHaveLength(HISTORY_LIMIT);
    const undone = run(new Array(200).fill(undo), s);
    expect(undone.counts[0]).toBe(50);
    expect(undone.history).toHaveLength(0);
  });
});

it.each<[string, CountAction, CountState]>([
  ['adding above the maximum', add(0), holding({ 0: MAX_COUNT })],
  ['removing from zero', remove(1), holding({ 0: MAX_COUNT })],
  ['setting the same value', { type: 'set', index: 0, value: MAX_COUNT }, holding({ 0: MAX_COUNT })],
  ['clearing an empty count', { type: 'clear' }, holding({})],
])('%s adds no undo step', (_what, action, from) => {
  expect(run([action], from).history).toHaveLength(0);
});

it('totalCents is exact in integer cents', () => {
  expect(totalCents(pieces({ 8: 3, 9: 1, 11: 2 }))).toBe(37);
  expect(totalCents(new Array(12).fill(MAX_COUNT))).toBe(88_871_112);
});

it.each([
  [{ 0: 1, 4: 1 }, '1 note · 1 coin'],
  [{ 5: 1, 6: 1 }, '0 notes · 2 coins'],
  [{}, '0 notes · 0 coins'],
])('pieceSummary of %j is "%s"', (patch, expected) => {
  expect(pieceSummary(pieces(patch))).toBe(expected);
});

describe('typing bursts', () => {
  it('typing 123 in one field is a single undo step', () => {
    const s = run([type(0, 1), type(0, 12), type(0, 123)]);
    expect(s.counts[0]).toBe(123);
    expect(s.history).toHaveLength(1);
    expect(run([undo], s).counts[0]).toBe(0);
  });

  it('typing in another field starts a new undo step', () => {
    const s = run([type(0, 1), type(0, 12), type(1, 3)]);
    expect(s.history).toHaveLength(2);
    expect(run([undo], s).counts).toEqual(pieces({ 0: 12 }));
  });

  it('leaving the field ends the burst', () => {
    const s = run([type(0, 1), { type: 'set', index: 0, value: 1 }, type(0, 12)]);
    expect(s.counts[0]).toBe(12);
    expect(s.history).toHaveLength(2);
  });

  it('any other action ends the burst', () => {
    expect(run([type(0, 1), { type: 'setMode', mode: 'type' }, type(0, 12)]).history).toHaveLength(2);
    expect(run([type(0, 1), add(1), type(0, 12)]).history).toHaveLength(3);
  });

  it('typing a digit and deleting it again leaves no undo step', () => {
    const s = run([type(0, 5), type(0, 0)]);
    expect(s.counts[0]).toBe(0);
    expect(s.history).toHaveLength(0);
    const again = run([type(0, 7)], s);
    expect(again.history).toHaveLength(1);
    expect(run([undo], again).counts[0]).toBe(0);
  });

  it('typing the value already there adds nothing', () => {
    expect(run([type(0, 1), type(0, 1)]).history).toHaveLength(1);
    expect(run([type(0, 0)]).history).toHaveLength(0);
  });
});
