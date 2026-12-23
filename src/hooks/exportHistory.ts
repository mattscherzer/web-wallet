import { fetchTransactions } from '../db/queries';
import { buildHistoryCsv } from '../domain/historyCsv';
import { exportCsv } from './exportCsv';

export const exportHistory = (walletId: string, walletName: string) =>
  exportCsv(
    'export',
    () => fetchTransactions(walletId, { ascending: true }),
    (entries) => ({ filename: 'treasury_report.csv', csv: buildHistoryCsv(entries, walletName) }),
  );
