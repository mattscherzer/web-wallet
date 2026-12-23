import { expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import CashCalculator from './CashCalculator';

it('renders the Count cash screen as a modal dialog', () => {
  const html = renderToStaticMarkup(<CashCalculator onClose={vi.fn()} onApply={vi.fn()} />);
  expect(html).toContain('Count cash');
  expect(html).toMatch(/role="dialog"/);
  expect(html).toMatch(/aria-modal="true"/);
  expect(html).not.toContain('Cash Calculator');
  expect(html).toContain('Tap a note or coin to add one.');
});
