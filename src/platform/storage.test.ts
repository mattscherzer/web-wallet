import { afterEach, expect, it, vi } from 'vitest';
import { safeStorage } from './storage';

afterEach(() => vi.unstubAllGlobals());

it('keeps the app working when the browser blocks storage', () => {
  const localStorage = new Proxy({}, { get: () => () => expect.fail('denied') });
  vi.stubGlobal('window', { localStorage });
  expect(() => window.localStorage.getItem('k')).toThrow();
  expect(safeStorage.getItem('k')).toBeNull();
  expect(() => safeStorage.setItem('k', 'v')).not.toThrow();
  expect(() => safeStorage.removeItem('k')).not.toThrow();
});
