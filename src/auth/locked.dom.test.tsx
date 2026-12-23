// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { fakeWithUsers, ref, twoWalletRows } from '../test/fakeSupabase';
import {
  acceptOnlyAnnasPin,
  findSheet,
  lockApp,
  noSheet,
  pass,
  pressPin,
  refused,
  rememberStaff,
  shell,
  sheet,
} from '../test/lockTestKit';
import { LAST_STAFF_KEY } from './lastStaff';

vi.mock('../db/supabase', () => import('../test/fakeSupabase'));
const check = vi.hoisted(() => vi.fn(async (_email: string, password: string) => password === 'owner-pw'));
vi.mock('../db/ownerPassword', () => ({ checkOwnerPassword: check }));

beforeEach(() => {
  localStorage.clear();
  check.mockReset();
  check.mockImplementation(async (_e: string, p: string) => p === 'owner-pw');
  ref.fake = fakeWithUsers(twoWalletRows());
  acceptOnlyAnnasPin({ userId: 'u-anna' });
});
afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

async function lockedAs(user: 'u-anna' | 'u-owner') {
  ref.fake.signIn(user);
  shell();
  fireEvent.click(await screen.findByRole('button', { name: 'Lock' }));
  fireEvent.click(await screen.findByRole('button', { name: /Locked, view only/ }));
  await findSheet();
}
const lockedAsStaff = () => {
  rememberStaff();
  return lockedAs('u-anna');
};
const staffLoginCalls = () => ref.fake.invocations.filter((i) => i.name === 'staff-login');

describe('unlocking as staff', () => {
  it('T8 the right PIN unlocks: staff-login is asked with the remembered username, and the lock opens', async () => {
    await lockedAsStaff();
    expect(within(sheet()).getByText(/Hi, anna/)).toBeTruthy();
    pressPin('123456');
    await waitFor(() => expect(noSheet()).toBeNull());
    expect(staffLoginCalls()).toEqual([
      { name: 'staff-login', body: { username: 'anna', pin: '123456', verifyOnly: true } },
    ]);
    expect(screen.getByRole('button', { name: 'Lock' })).toBeTruthy();
    expect(ref.fake.signOutScopes).toEqual([]);
  });

  it('T9 a wrong PIN says "Wrong PIN", clears the dots and stays locked', async () => {
    await lockedAsStaff();
    pressPin('000000');
    expect(await within(sheet()).findByText('Wrong PIN')).toBeTruthy();
    expect(within(sheet()).getByRole('img', { name: '0 of 6 digits entered' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Locked, view only/ })).toBeTruthy();
  });

  it('T10 PIN digits show as filled dots and the delete key removes the last one', async () => {
    await lockedAsStaff();
    pressPin('123');
    expect(within(sheet()).getByRole('img', { name: '3 of 6 digits entered' })).toBeTruthy();
    fireEvent.click(within(sheet()).getByRole('button', { name: 'Delete last digit' }));
    expect(within(sheet()).getByRole('img', { name: '2 of 6 digits entered' })).toBeTruthy();
    expect(staffLoginCalls()).toEqual([]);
  });

  it('T11 after too many wrong tries the sheet shows "Unlock for “anna” is paused" with a counting timer', async () => {
    ref.fake.answerFunction('staff-login', () => refused(429, { error: 'locked', retryAfter: 120 }));
    await lockedAsStaff();
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date'] });
    pressPin('000000');
    await pass(50);
    expect(within(sheet()).getByText('Unlock for “anna” is paused')).toBeTruthy();
    const timer = within(sheet()).getByRole('timer');
    expect(timer.getAttribute('aria-label')).toBe('Try again in 2 minutes');
    expect(timer.textContent).toBe('2:00');
    await pass(30_000);
    expect(within(sheet()).getByRole('timer').textContent).toBe('1:30');
    fireEvent.click(within(sheet()).getByRole('button', { name: 'Back to viewing' }));
    expect(noSheet()).toBeNull();
  });

  it('T12 a network failure says it could not check, not "Wrong PIN"', async () => {
    ref.fake.answerFunction('staff-login', () => ({ error: { message: 'Failed to fetch' } }));
    await lockedAsStaff();
    pressPin('123456');
    expect(await within(sheet()).findByText(/Couldn’t check/)).toBeTruthy();
    expect(within(sheet()).queryByText('Wrong PIN')).toBeNull();
    expect(screen.getByRole('button', { name: /Locked, view only/ })).toBeTruthy();
  });

  it('T13 a PIN that belongs to someone else is not accepted for the signed-in person', async () => {
    ref.fake.answerFunction('staff-login', () => ({ data: { userId: 'u-owner' } }));
    await lockedAsStaff();
    pressPin('123456');
    expect(await within(sheet()).findByText('Wrong PIN')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Locked, view only/ })).toBeTruthy();
  });

  it('T14 "Not anna? Sign out" in the sheet ends the session; Close keeps viewing', async () => {
    await lockedAsStaff();
    fireEvent.click(within(sheet()).getByRole('button', { name: 'Close, keep viewing' }));
    expect(noSheet()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Locked, view only/ }));
    fireEvent.click(within(await findSheet()).getByRole('button', { name: /Sign out/ }));
    await waitFor(() => expect(ref.fake.signOutScopes).toEqual(['local']));
    expect(await screen.findByLabelText('Username')).toBeTruthy();
  });
});

describe('unlocking as owner', () => {
  const unlockWith = (password: string) => {
    fireEvent.change(within(sheet()).getByLabelText('Password'), { target: { value: password } });
    fireEvent.click(within(sheet()).getByRole('button', { name: 'Unlock' }));
  };

  it('T15 the owner types the password: a wrong one is refused, the right one unlocks', async () => {
    await lockedAs('u-owner');
    expect(within(sheet()).getByText(/Hi, Olga\. Enter your password/)).toBeTruthy();
    expect(within(sheet()).getByText('Locks again after 30 minutes without use.')).toBeTruthy();
    unlockWith('nope');
    expect(await within(sheet()).findByText('Wrong password')).toBeTruthy();
    unlockWith('owner-pw');
    await waitFor(() => expect(noSheet()).toBeNull());
    expect(check).toHaveBeenLastCalledWith('olga@x.org', 'owner-pw');
    expect(screen.getByRole('button', { name: 'Lock' })).toBeTruthy();
  });

  it('T16 a failing password check (network) says it could not check, not "Wrong password"', async () => {
    check.mockRejectedValue(new Error('network'));
    await lockedAs('u-owner');
    unlockWith('owner-pw');
    expect(await within(sheet()).findByText(/Couldn’t check/)).toBeTruthy();
    expect(within(sheet()).queryByText('Wrong password')).toBeNull();
  });

  it('T17 locking forgets the 15-minute owner confirmation: the next owner action asks for the password again', async () => {
    ref.fake.signIn('u-owner');
    ref.fake.answerFunction('staff-admin', () => ({ data: { staff: [] } }));
    shell(null, '/wallets/new');
    fireEvent.change(await screen.findByLabelText('Wallet name'), { target: { value: 'One' } });
    fireEvent.click(screen.getByRole('button', { name: /create wallet/i }));
    fireEvent.change(await screen.findByLabelText('Password'), { target: { value: 'owner-pw' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(ref.fake.rpcCalls).toHaveLength(1));

    await lockApp();
    fireEvent.click(screen.getByRole('link', { name: 'More' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Unlock' }));
    await findSheet();
    unlockWith('owner-pw');
    await waitFor(() => expect(noSheet()).toBeNull());

    fireEvent.click(await screen.findByRole('link', { name: /Wallets and staff/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Add staff' }));
    const add = await screen.findByRole('dialog', { name: 'Add staff' });
    fireEvent.change(within(add).getByLabelText('Name shown in the history'), { target: { value: 'Bo' } });
    fireEvent.change(within(add).getByLabelText('Username'), { target: { value: 'bo' } });
    fireEvent.change(within(add).getByLabelText('PIN'), { target: { value: '123456' } });
    fireEvent.click(within(add).getByRole('button', { name: 'Add staff' }));
    expect(await screen.findByRole('dialog', { name: 'Confirm your password' })).toBeTruthy();
    expect(ref.fake.rpcCalls).toHaveLength(1);
  });
});

describe('the idle lock banner', () => {
  const idleText = () => screen.queryByText('Locked after 30 minutes without use');
  async function openAsStaff() {
    vi.useFakeTimers();
    rememberStaff();
    ref.fake.signIn('u-anna');
    shell();
    await pass(100);
  }

  it('T18 after an idle lock a bar says "Locked after 30 minutes without use" with Unlock; a manual lock shows no bar', async () => {
    await openAsStaff();
    fireEvent.click(screen.getByRole('button', { name: 'Lock' }));
    await pass(10);
    expect(idleText()).toBeNull();
    cleanup();

    localStorage.clear();
    await openAsStaff();
    await pass(31 * 60_000);
    const bar = idleText()!.closest<HTMLElement>('[role="status"]')!;
    expect(bar).toBeTruthy();
    fireEvent.click(within(bar).getByRole('button', { name: 'Unlock' }));
    expect(sheet()).toBeTruthy();
  });

  it('the bar dismisses itself after a few seconds', async () => {
    await openAsStaff();
    await pass(31 * 60_000);
    expect(idleText()).toBeTruthy();
    await pass(10_000);
    expect(idleText()).toBeNull();
  });
});

describe('unlock sheet edge cases', () => {
  it('T66 staff whose phone forgot the username get a way out instead of a pad that never works', async () => {
    rememberStaff();
    ref.fake.signIn('u-anna');
    shell();
    fireEvent.click(await screen.findByRole('button', { name: 'Lock' }));
    localStorage.removeItem(LAST_STAFF_KEY);
    fireEvent.click(await screen.findByRole('button', { name: /Locked, view only/ }));
    await findSheet();
    expect(within(sheet()).getByText(/Sign out and sign in again/)).toBeTruthy();
    expect(within(sheet()).queryByRole('button', { name: '1' })).toBeNull();
    fireEvent.click(within(sheet()).getByRole('button', { name: /Sign out/ }));
    await waitFor(() => expect(ref.fake.signOutScopes).toEqual(['local']));
  });

  it('T67 Tab inside the open sheet stays inside it', async () => {
    await lockedAsStaff();
    const buttons = within(sheet())
      .getAllByRole('button')
      .filter((b) => !(b as HTMLButtonElement).disabled);
    buttons[buttons.length - 1].focus();
    fireEvent.keyDown(document.activeElement!, { key: 'Tab' });
    expect(document.activeElement).toBe(buttons[0]);
    fireEvent.keyDown(document.activeElement!, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(buttons[buttons.length - 1]);
  });
});
