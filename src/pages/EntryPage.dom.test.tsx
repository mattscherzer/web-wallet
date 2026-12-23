// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { ref } from '../test/fakeSupabase';
import { walletApp } from '../test/walletTestKit';
import { seedEntries } from '../test/transactionsTestKit';
import EntryPage from './EntryPage';

vi.mock('../db/supabase', () => import('../test/fakeSupabase'));

beforeEach(seedEntries);
afterEach(cleanup);

function app(path: string) {
  render(
    walletApp(
      <Routes>
        <Route path="/history/:id" element={<EntryPage />} />
      </Routes>,
      { path, current: 'wa' },
    ),
  );
}

describe('Entry page', () => {
  it('removes with a reason, shows it in the change history, and restores', async () => {
    app('/history/t1');
    expect(await screen.findByRole('heading', { name: /\+€1,000\.00|1,000\.00/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));

    const sheet = await screen.findByRole('dialog', { name: /Remove this entry/ });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Remove entry' }));
    expect(await within(sheet).findByText(/Choose a reason/)).toBeTruthy();
    expect(ref.fake.tables.transactions.find((t) => t.id === 't1')!.deleted).toBe(false);

    fireEvent.click(within(sheet).getByRole('radio', { name: 'Duplicate' }));
    fireEvent.click(within(sheet).getByRole('button', { name: 'Remove entry' }));

    const history = await screen.findByRole('list', { name: 'Change history' });
    expect(await within(history).findByText('Removed')).toBeTruthy();
    expect(within(history).getByText(/Reason: Duplicate/)).toBeTruthy();
    expect(screen.getByText('Removed', { selector: '[data-status="removed"]' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Restore' }));
    expect(await within(history).findByText('Restored')).toBeTruthy();
    expect(screen.queryByText(/Anna/)).toBeNull();
    expect(screen.queryByText('Removed', { selector: '[data-status="removed"]' })).toBeNull();
    expect(ref.fake.tables.transactions.find((t) => t.id === 't1')!.deleted).toBe(false);
  });

  it('says not found for an entry of another wallet', async () => {
    app('/history/t4');
    expect(await screen.findByText(/Entry not found/)).toBeTruthy();
  });

  it('edits with a reason, and shows before and after in the change history', async () => {
    app('/history/t1');
    await screen.findByRole('button', { name: 'Edit' });
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));

    const sheet = await screen.findByRole('dialog', { name: /Edit entry/ });
    fireEvent.change(within(sheet).getByRole('textbox', { name: 'Amount' }), { target: { value: '1200' } });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save changes' }));
    expect(await within(sheet).findByText(/Choose a reason/)).toBeTruthy();

    fireEvent.click(within(sheet).getByRole('radio', { name: 'Wrong amount' }));
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save changes' }));
    const row = () => ref.fake.tables.transactions.find((t) => t.id === 't1')!;
    expect(row().amount).toBe(1000);

    const history = await screen.findByRole('list', { name: 'Change history' });
    expect(await within(history).findByText('Edited')).toBeTruthy();
    expect(within(history).getByText(/Reason: Wrong amount/)).toBeTruthy();
    expect(within(history).getByText(/1,000\.00/)).toBeTruthy();
    expect(within(history).getByText(/1,200\.00/)).toBeTruthy();
    expect(row().amount).toBe(1200);
  });

  it('moves an entry to another account, and asks for a note when the reason is Other', async () => {
    app('/history/t1');
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const sheet = await screen.findByRole('dialog', { name: /Edit entry/ });
    const save = () => fireEvent.click(within(sheet).getByRole('button', { name: 'Save changes' }));
    const reasons = within(sheet).getByRole('radiogroup', { name: 'Reason for change' });
    fireEvent.click(within(sheet).getByRole('radio', { name: 'PayPal Balance' }));
    fireEvent.click(within(reasons).getByRole('radio', { name: 'Other' }));
    save();
    expect(await within(sheet).findByText('Add a note to say why')).toBeTruthy();

    fireEvent.change(within(sheet).getByRole('textbox', { name: /^More about the reason/ }), {
      target: { value: 'Paid online' },
    });
    save();
    const history = await screen.findByRole('list', { name: 'Change history' });
    expect(await within(history).findByText('Note: Paid online')).toBeTruthy();
    expect(within(history).getByText('PayPal Balance')).toBeTruthy();
    expect(ref.fake.tables.transactions.find((t) => t.id === 't1')!.account_id).toBe('paypal');
  });
});
