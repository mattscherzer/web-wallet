import { type ReactNode } from 'react';
import { vi } from 'vitest';
import { Route, Routes } from 'react-router';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { AuthProvider } from '../auth/AuthProvider';
import { AuthGate } from '../app/AuthGate';
import { OwnerConfirmProvider } from '../auth/OwnerConfirm';
import { LAST_STAFF_KEY } from '../auth/lastStaff';
import AppBar from '../components/AppBar';
import Layout from '../components/Layout';
import NewWalletPage from '../pages/NewWalletPage';
import AdminPage from '../pages/AdminPage';
import EntryPage from '../pages/EntryPage';
import MorePage from '../pages/MorePage';
import RecordedPage from '../pages/RecordedPage';
import RecordPage from '../pages/RecordPage';
import { HarnessLock } from './HarnessLock';
import { ref } from './fakeSupabase';
import { walletApp } from './walletTestKit';

export const lockApp = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Harness: lock' }));
  await screen.findByRole('button', { name: 'Harness: locked' });
};

export function shell(extra: ReactNode = null, path = '/') {
  return render(
    <AuthProvider>
      <AuthGate>
        <OwnerConfirmProvider>
          {walletApp(
            <>
              <HarnessLock />
              <Routes>
                <Route element={<Layout />}>
                  <Route
                    index
                    element={
                      <>
                        <AppBar />
                        <p>the books</p>
                      </>
                    }
                  />
                  <Route path="more" element={<MorePage />} />
                  <Route path="record" element={<RecordPage />} />
                  <Route path="recorded/:id" element={<RecordedPage />} />
                  <Route path="admin" element={<AdminPage />} />
                  <Route path="wallets/new" element={<NewWalletPage />} />
                  <Route path="history/:id" element={<EntryPage />} />
                </Route>
              </Routes>
            </>,
            { current: 'wa', path },
          )}
          {extra}
        </OwnerConfirmProvider>
      </AuthGate>
    </AuthProvider>,
  );
}

export function rememberStaff(username = 'anna') {
  localStorage.setItem(LAST_STAFF_KEY, username);
}

export const sheet = () => screen.getByRole('dialog', { name: 'Unlock to make changes' });
export const findSheet = () => screen.findByRole('dialog', { name: 'Unlock to make changes' });
export const noSheet = () => screen.queryByRole('dialog', { name: 'Unlock to make changes' });

export function pressPin(digits: string) {
  const pad = within(sheet());
  for (const d of digits) fireEvent.click(pad.getByRole('button', { name: d }));
}

export const pass = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

export function refused(status: number, body: unknown, message = 'Edge Function returned a non-2xx status code') {
  return { error: { message, context: new Response(JSON.stringify(body), { status }) } as { message: string } };
}

export const acceptOnlyAnnasPin = (data: unknown) =>
  ref.fake.answerFunction('staff-login', (body) => {
    const { username, pin } = body as { username: string; pin: string };
    return username === 'anna' && pin === '123456' ? { data } : refused(401, { error: 'Wrong username or PIN' });
  });
