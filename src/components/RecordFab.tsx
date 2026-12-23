import { useCallback, useRef, useState } from 'react';
import { useMenuDismiss } from '../hooks/useMenuDismiss';
import { Link, matchPath, useLocation } from 'react-router';
import { ArrowLeftRight, HandCoins, Lock, Plus, ReceiptEuro, X } from 'lucide-react';
import { indexStyle } from './indexStyle';
import { HISTORY_PATH } from './navItems';
import { useUnlock } from '../auth/unlockContext';

const RECORD_ACTIONS = [
  { to: '/record?type=in', label: 'Money in', icon: HandCoins },
  { to: '/record?type=out', label: 'Money out', icon: ReceiptEuro },
  { to: '/record?type=transfer', label: 'Transfer', icon: ArrowLeftRight },
];

export function RecordFab() {
  const { pathname } = useLocation();
  const { locked, openUnlock } = useUnlock();
  const [openFor, setOpenFor] = useState<string | null>(null);
  const open = openFor === pathname;
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpenFor(null);
  }
  const fabRef = useRef<HTMLButtonElement>(null);
  const firstItemRef = useRef<HTMLAnchorElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const close = useCallback(() => setOpenFor(null), []);
  useMenuDismiss(open, close, { trigger: fabRef, menu: menuRef, firstItem: firstItemRef });

  const dismiss = () => {
    close();
    fabRef.current?.focus();
  };

  if (!['/', HISTORY_PATH].some((path) => matchPath(path, pathname))) return null;

  if (locked) {
    return (
      <button
        type="button"
        ref={fabRef}
        className="record-fab record-fab--locked"
        id="record-fab"
        aria-label="Record. Locked: unlock to record"
        onClick={openUnlock}
      >
        <Plus size={28} aria-hidden="true" />
        <span className="record-fab__lock" aria-hidden="true">
          <Lock size={16} />
        </span>
      </button>
    );
  }
  return (
    <>
      {open && <button type="button" className="record-scrim" tabIndex={-1} aria-hidden="true" onClick={dismiss} />}
      {open && (
        <div ref={menuRef} className="record-menu" role="menu" aria-label="Record" id="record-menu">
          {RECORD_ACTIONS.map(({ to, label, icon: Icon }, i) => (
            <Link
              key={to}
              to={to}
              role="menuitem"
              className="record-menu__item"
              style={indexStyle(i)}
              ref={i === 0 ? firstItemRef : undefined}
              onClick={close}
            >
              <Icon size={24} aria-hidden="true" />
              {label}
            </Link>
          ))}
        </div>
      )}
      <button
        type="button"
        ref={fabRef}
        className={`record-fab${open ? ' record-fab--open' : ''}`}
        id="record-fab"
        aria-label={open ? 'Close record menu' : 'Record'}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? 'record-menu' : undefined}
        onClick={open ? dismiss : () => setOpenFor(pathname)}
      >
        {open ? <X size={24} aria-hidden="true" /> : <Plus size={28} aria-hidden="true" />}
      </button>
    </>
  );
}
