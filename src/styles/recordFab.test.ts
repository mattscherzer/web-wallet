/// <reference types="node" />
import { cssBlocks as blocks, readCss, withoutComments } from '../test/readCss';
import { describe, expect, it } from 'vitest';

const css = withoutComments(readCss());

const top = blocks(css);
const motionOk = blocks(
  top
    .filter(([h]) => h === '@media (prefers-reduced-motion: no-preference)')
    .map(([, b]) => b)
    .join('\n'),
);
const outsideMedia = top.filter(([h]) => !h.startsWith('@media'));
const baseRule = (sel: string) => outsideMedia.find(([h]) => h === sel)?.[1] ?? '';
const zIndex = (sel: string) => Number(baseRule(sel).match(/z-index:\s*(\d+)/)?.[1] ?? NaN);

describe('record menu motion and layering', () => {
  it('items are visible by default and only animate when motion is allowed', () => {
    const base = baseRule('.record-menu__item');
    expect(base, '.record-menu__item base rule must exist').not.toBe('');
    expect(base).not.toMatch(/animation/);
    expect(base).not.toMatch(/opacity:\s*0/);
    const animated = motionOk.find(([h]) => h === '.record-menu__item')?.[1] ?? '';
    expect(animated).toMatch(/animation:/);
    expect(animated).toMatch(/animation-delay:[^;]*var\(--i\)[^;]*40ms/);
    expect(css).toMatch(/@keyframes\s+record-menu-in/);
  });

  it('stacks the scrim over the nav bar, and the menu and FAB over the scrim', () => {
    const scrim = zIndex('.record-scrim');
    expect(scrim).toBeGreaterThan(zIndex('.bottom-nav'));
    expect(scrim).toBeGreaterThan(0);
    expect(zIndex('.record-menu')).toBeGreaterThan(scrim);
    expect(zIndex('.record-fab')).toBeGreaterThan(scrim);
  });

  it('keeps the global reduced-motion rule that disables animations', () => {
    const reduce = top.find(([h]) => h === '@media (prefers-reduced-motion: reduce)')?.[1] ?? '';
    expect(reduce).toMatch(/animation:\s*none\s*!important/);
  });
});
