import { expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import ReportsPage from './ReportsPage';

vi.mock('../db/supabase', () => ({ supabase: {} }));

it('Reports renders a heading', () => {
  const html = renderToStaticMarkup(
    <MemoryRouter>
      <ReportsPage />
    </MemoryRouter>,
  );
  expect(html).toMatch(/<h1[^>]*>Reports<\/h1>/);
});

it('App declares the reports and more routes', () => {
  const app = readFileSync(new URL('../app/App.tsx', import.meta.url), 'utf8');
  expect(app).toMatch(/path="reports"/);
  expect(app).toMatch(/path="more"/);
});
