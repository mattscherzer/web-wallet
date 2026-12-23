import { useEffect, useEffectEvent } from 'react';
import { safeStorage } from '../platform/storage';

export const IDLE_LOCK_MS = 30 * 60_000;

export const LAST_ACTIVITY_KEY = 'treasury.lastActivity';

export function rememberActivity(now = Date.now()) {
  safeStorage.setItem(LAST_ACTIVITY_KEY, String(now));
}

export function idleExpired(now = Date.now()): boolean {
  const last = Number(safeStorage.getItem(LAST_ACTIVITY_KEY));
  return last > 0 && now - last >= IDLE_LOCK_MS;
}

const LOCKED_KEY = 'treasury.locked';
export type LockReason = 'manual' | 'idle';

export function readLock(): LockReason | null {
  const v = safeStorage.getItem(LOCKED_KEY);
  return v === 'manual' || v === 'idle' ? v : null;
}

export function writeLock(reason: LockReason | null) {
  if (reason) safeStorage.setItem(LOCKED_KEY, reason);
  else safeStorage.removeItem(LOCKED_KEY);
}

const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'touchstart', 'scroll'] as const;

export function useIdleLock(active: boolean, onLock: () => void) {
  const lock = useEffectEvent(onLock);

  useEffect(() => {
    if (!active) return;
    let lastActivity = Date.now();
    let lastWrite = lastActivity;
    rememberActivity(lastActivity);
    let timer: ReturnType<typeof setTimeout>;

    const check = () => {
      const idle = Date.now() - lastActivity;
      if (idle >= IDLE_LOCK_MS) return lock();
      timer = setTimeout(check, IDLE_LOCK_MS - idle);
    };
    timer = setTimeout(check, IDLE_LOCK_MS);

    const touch = () => {
      lastActivity = Date.now();
      if (lastActivity - lastWrite <= 5_000) return;
      rememberActivity(lastActivity);
      lastWrite = lastActivity;
    };
    const onVisible = () => {
      if (document.visibilityState !== 'hidden' && Date.now() - lastActivity >= IDLE_LOCK_MS) lock();
    };
    for (const e of ACTIVITY_EVENTS) document.addEventListener(e, touch, { capture: true, passive: true });
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      clearTimeout(timer);
      for (const e of ACTIVITY_EVENTS) document.removeEventListener(e, touch, { capture: true });
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [active]);
}
