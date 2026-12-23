import { useCallback, useEffect, useState } from 'react';
import { createStaff, listStaff, resetStaffPin, setStaffDisabled } from '../db/admin';
import { type StaffMember } from '../domain/staff';
import { fetchWallets } from '../db/wallets';
import { type Wallet } from '../domain/wallet';

const NONE: ReadonlySet<string> = new Set();

export function useStaffAdmin() {
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [problem, setProblem] = useState<'wallets' | ReadonlySet<string> | null>(null);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    try {
      const found = await fetchWallets();
      const lists = await Promise.all(found.map(({ id }) => listStaff(id).catch(() => null)));
      const unknown = new Set(found.filter((_, i) => !lists[i]).map(({ id }) => id));
      setWallets(found);
      setStaff([...new Map(lists.flatMap((list) => list ?? []).map((s) => [s.user_id, s])).values()]);
      setProblem(unknown.size > 0 ? unknown : null);
    } catch (err) {
      console.error('Failed to load wallets and staff:', err);
      setProblem('wallets');
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load
    void reload();
  }, [reload]);

  return {
    wallets,
    staff,
    staffUnknown: problem instanceof Set ? problem : NONE,
    loadError: problem !== null,
    loaded,
    reload,
    createStaff,
    resetStaffPin,
    setStaffDisabled,
  };
}

export type StaffAdmin = ReturnType<typeof useStaffAdmin>;
