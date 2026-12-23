import { csvMoney, csvText, quoted, whatText } from './csvCells';
import { authorLabel } from './authorLabel';
import { entryEffect, periodKey, type Report, type ReportEntry } from './reports';

export const REPORT_CSV_HEADER = [
  'Date',
  'Description',
  'Money in',
  'Money out',
  'Moved to reserve',
  'Available balance',
  'Reserve balance',
  'Created by',
];

function entryRow(row: ReportEntry): string[] {
  const { moneyIn, moneyOut, movedToReserve } = entryEffect(row.entry);
  const description = whatText(row.entry);
  return [
    row.entry.date,
    csvText(row.removed ? `Removed: ${description}` : description),
    ...[moneyIn, moneyOut, movedToReserve].map((cents) => (cents === 0 ? '' : csvMoney(cents))),
    csvMoney(row.available),
    csvMoney(row.reserve),
    csvText(authorLabel(row.entry)),
  ];
}

/** Totals are the report's own, so Available opening + in - out - moved = closing. */
export function buildReportCsv(report: Report, walletName: string, includeRemoved = false): string {
  const shown = includeRemoved
    ? [...report.entries, ...report.removedEntries].sort((a, b) => a.order - b.order)
    : report.entries;

  const lines = [
    ['Wallet', csvText(walletName)],
    ['Period', `${report.period.start} to ${report.period.end}`],
    REPORT_CSV_HEADER,
    [
      report.period.start,
      quoted('Opening balance'),
      '',
      '',
      '',
      ...[report.openingAvailable, report.openingReserve].map(csvMoney),
      '',
    ],
    ...shown.map(entryRow),
    [
      '',
      quoted('Totals'),
      csvMoney(report.moneyIn),
      csvMoney(report.moneyOut),
      csvMoney(report.movedToReserve),
      csvMoney(report.closingAvailable),
      csvMoney(report.closingReserve),
      '',
    ],
  ];
  return lines.map((cells) => cells.join(',')).join('\n');
}

const MAX_SLUG = 40;

export function slugify(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG)
    .replace(/-+$/g, '');
  return slug || 'wallet';
}

export const reportFilename = (walletName: string, report: Pick<Report, 'period'>) =>
  `${slugify(walletName)}_${periodKey(report.period)}.csv`;
