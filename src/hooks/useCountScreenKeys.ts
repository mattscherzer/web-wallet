import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { trapTab } from './trapTab';

export function useCountScreenKeys(onClose: () => void) {
  const screenRef = useRef<HTMLDivElement>(null);
  // The overlay is also rendered on the server in tests, where there is no document.
  const [opener] = useState(() =>
    typeof document !== 'undefined' && document.activeElement instanceof HTMLElement ? document.activeElement : null,
  );

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const field = document.activeElement;
    if (e.key === 'Escape' && !e.isComposing) {
      if (field instanceof HTMLInputElement) field.blur();
      else onClose();
    }
    if (e.key !== 'Tab' || !screenRef.current) return;
    const focusable = [...screenRef.current.querySelectorAll<HTMLElement>('button:not(:disabled), input')];
    trapTab(e, focusable, !focusable.some((el) => el === field));
  });

  useEffect(() => {
    screenRef.current?.querySelector<HTMLElement>('.count-icon-btn')?.focus();
    const listener = (e: KeyboardEvent) => onKey(e);
    document.addEventListener('keydown', listener);
    return () => {
      document.removeEventListener('keydown', listener);
      opener?.focus?.();
    };
  }, [opener]);

  return screenRef;
}
