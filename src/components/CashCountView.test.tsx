// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { DENOMINATIONS, type CountState, type Mode } from '../domain/cashCount';
import { CashCountView } from './CashCountView';

afterEach(cleanup);

function show(patch: Record<number, number> = {}, mode: Mode = 'add', history: CountState['history'] = []) {
  const counts = DENOMINATIONS.map((_, i) => patch[i] ?? 0);
  const on = { dispatch: vi.fn(), onApply: vi.fn(), onClose: vi.fn() };
  render(<CashCountView state={{ counts, mode, history }} {...on} locale="en" />);
  return on;
}

const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
const field = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name });
const pressed = (name: string) => button(name).getAttribute('aria-pressed');

describe('CashCountView layout', () => {
  it('has the header, the Counted card, both sections and the toolbar', () => {
    show();
    expect(screen.getByRole('dialog', { name: 'Count cash' })).toBeTruthy();
    expect(button('Back to the form')).toBeTruthy();
    expect(button('Clear')).toBeTruthy();
    expect(screen.getByText('Counted')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Notes' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Coins' })).toBeTruthy();
    expect(screen.getByText('0 notes · 0 coins')).toBeTruthy();
    const tools = within(screen.getByRole('toolbar'));
    expect(tools.getAllByRole('button').map((b) => b.textContent)).toEqual(['✓ Add', 'Remove', 'Type', '']);
    expect(screen.getAllByText('€0.00').some((e) => e.getAttribute('aria-live') === 'polite')).toBe(true);
    expect(screen.getAllByText('—')).toHaveLength(12);
  });

  it('lists the twelve denominations in order, coins as round faces and notes as plain labels', () => {
    show();
    const tiles = screen.getAllByRole('button', { name: /Tap to add one/ });
    expect(tiles.map((t) => t.firstChild?.textContent)).toEqual(DENOMINATIONS.map((d) => d.label));
    expect(tiles.map((t) => t.className)).toEqual([
      ...new Array(4).fill('count-tile count-tile--note'),
      ...new Array(8).fill('count-tile count-tile--coin'),
    ]);
  });

  it('uses the rotate-counter-clockwise icon from the design for Undo', () => {
    show();
    expect(button('Undo last tap').querySelector('.lucide-rotate-ccw')).toBeTruthy();
  });

  it('shows badge, subtotal, total and piece summary', () => {
    show({ 0: 2, 8: 3, 11: 1 });
    for (const text of ['€100.00', '€0.30', '€100.31', '2 notes · 4 coins'])
      expect(screen.getByText(text)).toBeTruthy();
    expect(within(button(/^€50 notes: 2/)).getByText('2').className).toBe('count-tile__badge');
    expect(button('Use €100.31 as amount')).toBeTruthy();
  });
});

describe('CashCountView modes', () => {
  it.each([
    ['add', '✓ Add', 'Remove', 'Tap a note or coin to add one.'],
    ['remove', '✓ Remove', 'Add', 'Removing: tap a note or coin to take one away.'],
    ['type', '✓ Type', 'Add', 'Type how many of each you counted.'],
  ] as const)('%s mode presses its segment, red only for Remove, and explains itself', (mode, on, off, hint) => {
    show({}, mode);
    expect(pressed(on)).toBe('true');
    expect(pressed(off)).toBe('false');
    expect(screen.getByText(hint)).toBeTruthy();
    expect(button(on).classList.contains('count-mode--remove')).toBe(mode === 'remove');
  });

  it.each([
    ['add', false],
    ['remove', true],
  ] as const)('tapping a tile in %s mode dispatches that action; counted tiles are dashed: %s', (mode, dashed) => {
    const { dispatch } = show({ 0: 2 }, mode);
    const counted = button(`€50 notes: 2. Tap to ${mode} one`);
    const empty = button(`1c coins: 0. Tap to ${mode} one`);
    expect(counted.classList.contains('count-tile--remove')).toBe(dashed);
    expect(empty.classList.contains('count-tile--remove')).toBe(false);
    fireEvent.click(counted);
    fireEvent.click(empty);
    expect(dispatch.mock.calls).toEqual([[{ type: mode, index: 0 }], [{ type: mode, index: 11 }]]);
  });

  it('Type mode replaces the tiles with numeric fields, empty at zero so typing 1 gives 1', () => {
    show({ 0: 2 }, 'type');
    expect(screen.queryByRole('button', { name: /Tap to add one/ })).toBeNull();
    expect(field('Number of €50 notes').inputMode).toBe('numeric');
    expect(field('Number of €50 notes').value).toBe('2');
    expect(field('Number of €20 notes').value).toBe('');
    expect(field('Number of €20 notes').placeholder).toBe('0');
    expect(field('Number of 1c coins')).toBeTruthy();
  });

  it('typing a count dispatches every keystroke as a typing change, and leaving the field ends the burst', () => {
    const { dispatch } = show({ 0: 2, 1: 3 }, 'type');
    fireEvent.change(field('Number of €50 notes'), { target: { value: '1a2' } });
    fireEvent.change(field('Number of €20 notes'), { target: { value: '' } });
    fireEvent.blur(field('Number of €50 notes'));
    expect(dispatch.mock.calls).toEqual([
      [{ type: 'set', index: 0, value: 12, typing: true }],
      [{ type: 'set', index: 1, value: 0, typing: true }],
      [{ type: 'set', index: 0, value: 2 }],
    ]);
  });
});

describe('CashCountView actions', () => {
  it('disables Undo without history and applying at a zero total', () => {
    show();
    expect(button('Undo last tap').disabled).toBe(true);
    expect(button('Use €0.00 as amount').disabled).toBe(true);
    cleanup();
    show({ 0: 1 }, 'add', [new Array(12).fill(0)]);
    expect(button('Undo last tap').disabled).toBe(false);
    expect(button('Use €50.00 as amount').disabled).toBe(false);
  });

  it('hands the form the total in euros, not cents, when applying', () => {
    const { onApply, onClose } = show({ 8: 3, 9: 1, 11: 2 });
    fireEvent.click(button('Use €0.37 as amount'));
    expect(onApply.mock.calls).toEqual([[0.37]]);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('Back closes without applying', () => {
    const { onApply, onClose } = show({ 0: 2 });
    fireEvent.click(button('Back to the form'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onApply).not.toHaveBeenCalled();
  });

  it('Undo, Clear and the mode segments dispatch their actions', () => {
    const { dispatch } = show({ 0: 1 }, 'add', [new Array(12).fill(0)]);
    for (const name of ['Undo last tap', 'Clear', 'Remove', 'Type']) fireEvent.click(button(name));
    expect(dispatch.mock.calls).toEqual([
      [{ type: 'undo' }],
      [{ type: 'clear' }],
      [{ type: 'setMode', mode: 'remove' }],
      [{ type: 'setMode', mode: 'type' }],
    ]);
  });
});
