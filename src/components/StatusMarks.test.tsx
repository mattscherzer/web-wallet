import { expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import StatusChip from './StatusChip';

it.each([
  ['edited', '>Edited<'],
  ['removed', '>Removed<'],
] as const)('labels the %s state with a word and its own class', (variant, label) => {
  const html = renderToStaticMarkup(<StatusChip variant={variant} />);
  expect(html).toContain(label);
  expect(html).toContain(`status-chip--${variant}`);
});
