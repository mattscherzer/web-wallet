import { fetchReportTransactions } from '../db/queries';
import { buildReport, type Period } from '../domain/reports';
import { buildReportCsv, reportFilename } from '../domain/reportCsv';
import { exportCsv } from './exportCsv';

export const exportReport = (walletId: string, walletName: string, period: Period, includeRemoved: boolean) =>
  exportCsv(
    'the report export',
    () => fetchReportTransactions(walletId),
    (entries) => {
      const report = buildReport(period, entries);
      return { filename: reportFilename(walletName, report), csv: buildReportCsv(report, walletName, includeRemoved) };
    },
  );
