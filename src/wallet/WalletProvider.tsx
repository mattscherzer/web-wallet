import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createWallet, fetchWallets } from '../db/wallets';
import { pickCurrentWallet, type Wallet } from '../domain/wallet';
import { WalletContext, type WalletValue } from './walletContext';
import { safeStorage } from '../platform/storage';
import { CURRENT_WALLET_KEY } from './walletStore';

type WalletStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function WalletProvider({ children, storage = safeStorage }: { children: ReactNode; storage?: WalletStorage }) {
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [status, setStatus] = useState<WalletValue['status']>('loading');
  const [storedId, setStoredId] = useState(() => storage.getItem(CURRENT_WALLET_KEY));

  const newest = useRef(0);
  const load = useCallback((onFail: () => void) => {
    const mine = ++newest.current;
    return fetchWallets().then(
      (list) => {
        if (mine !== newest.current) return;
        setWallets(list);
        setStatus('ready');
      },
      (err) => {
        console.error('Failed to load wallets:', err);
        if (mine === newest.current) onFail();
      },
    );
  }, []);
  const reload = useCallback(() => load(() => setStatus('error')), [load]);
  const refresh = useCallback(() => load(() => {}), [load]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const switchWallet = useCallback(
    (id: string) => {
      setStoredId(id);
      storage.setItem(CURRENT_WALLET_KEY, id);
    },
    [storage],
  );

  const addWallet = useCallback(
    async (name: string) => {
      const created = await createWallet(name);
      setWallets((list) => [...list, created]);
      switchWallet(created.id);
      return created;
    },
    [switchWallet],
  );

  const value = useMemo<WalletValue>(
    () => ({
      wallets,
      current: status === 'ready' ? pickCurrentWallet(wallets, storedId) : null,
      status,
      switchWallet,
      addWallet,
      reload,
      refresh,
    }),
    [wallets, status, storedId, switchWallet, addWallet, reload, refresh],
  );

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}
