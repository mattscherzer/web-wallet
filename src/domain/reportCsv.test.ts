import { describe, expect, it } from 'vitest';
import { buildReportCsv, REPORT_CSV_HEADER, reportFilename, slugify } from './reportCsv';
import { buildReport } from './reports';
import type { Transaction } from './transaction';
import { txFactory } from '../test/txFactory';

const { inflow, outflow, transfer } = txFactory('2026-09-10');

const SEPTEMBER = { start: '2026-09-01', end: '2026-09-24' };

const sample = () => [
  inflow('bank', 100, { date: '2026-08-20' }),
  inflow('cash', 20, { date: '2026-09-03', category: 'sales', notes: 'Market' }),
  transfer('bank', 'prudent_reserve', 5, { date: '2026-09-05' }),
  outflow('cash', 12.5, { date: '2026-09-06', created_by_name: 'Ana', created_by_role: 'staff' }),
];

const csvLines = (entries: Transaction[], wallet = 'W', withRemoved?: boolean) =>
  buildReportCsv(buildReport(SEPTEMBER, entries), wallet, withRemoved).split('\n');

describe('buildReportCsv', () => {
  it('writes wallet, period, header, opening row, entries and totals', () => {
    const csv = csvLines(sample(), 'Corner Shop');
    expect(csv[2]).toBe(REPORT_CSV_HEADER.join(','));
    expect(csv).toEqual([
      'Wallet,"Corner Shop"',
      'Period,2026-09-01 to 2026-09-24',
      'Date,Description,Money in,Money out,Moved to reserve,Available balance,Reserve balance,Created by',
      '2026-09-01,"Opening balance",,,,100.00,0.00,',
      '2026-09-03,"Sales - Market",20.00,,,120.00,0.00,"Unknown / N/A"',
      '2026-09-05,"Transfer",,,5.00,115.00,5.00,"Unknown / N/A"',
      '2026-09-06,"Other",,12.50,,102.50,5.00,"Ana (staff)"',
      ',"Totals",20.00,12.50,5.00,102.50,5.00,',
    ]);
  });

  it('writes an empty period as opening and totals rows only', () => {
    expect(csvLines([]).slice(3)).toEqual([
      '2026-09-01,"Opening balance",,,,0.00,0.00,',
      ',"Totals",0.00,0.00,0.00,0.00,0.00,',
    ]);
  });

  it('leaves removed entries out unless asked, then marks them and keeps balances and totals', () => {
    const entries = [...sample(), outflow('cash', 99, { date: '2026-09-04', deleted: true, notes: 'Oops' })];
    expect(csvLines(entries).join('\n')).not.toContain('Oops');

    const csv = csvLines(entries, 'W', true);
    expect(csv[5]).toBe('2026-09-04,"Removed: Oops",,99.00,,120.00,0.00,"Unknown / N/A"');
    expect(csv.at(-1)).toBe(',"Totals",20.00,12.50,5.00,102.50,5.00,');
  });

  it('shows a move out of the reserve as a negative move and a direct reserve entry only in the balance', () => {
    const csv = csvLines([
      inflow('prudent_reserve', 50, { date: '2026-08-01' }),
      transfer('prudent_reserve', 'cash', 20),
      inflow('prudent_reserve', 3, { date: '2026-09-11' }),
    ]);
    expect(csv[4]).toBe('2026-09-10,"Transfer",,,-20.00,20.00,30.00,"Unknown / N/A"');
    expect(csv[5]).toBe('2026-09-11,"Other",,,,20.00,33.00,"Unknown / N/A"');
  });

  it('keeps a transfer within Available as an entry with no money columns', () => {
    expect(csvLines([transfer('cash', 'bank', 9)])[4]).toBe('2026-09-10,"Transfer",,,,0.00,0.00,"Unknown / N/A"');
  });

  it('defuses spreadsheet formulas in the wallet name, notes and author', () => {
    const csv = csvLines([inflow('cash', 1, { notes: '=HYPERLINK("http://evil")', created_by_name: '@bob' })], '+cmd');
    expect(csv[0]).toBe(`Wallet,"'+cmd"`);
    expect(csv[4]).toContain(`"'=HYPERLINK(""http://evil"")"`);
    expect(csv[4]).toContain(`"'@bob"`);
  });

  it('reconciles in the totals row: opening + in - out - moved = closing', () => {
    const csv = csvLines(sample());
    const [, , inn, out, moved, closing] = csv.at(-1)!.split(',').map(Number);
    const opening = Number(csv[3].split(',')[5]);
    expect(opening + inn - out - moved).toBeCloseTo(closing, 2);
  });
});

describe('reportFilename', () => {
  it('slugs the wallet name and appends the month', () => {
    expect(reportFilename('Café Müller & Sons!', { period: SEPTEMBER })).toBe('cafe-muller-sons_2026-09.csv');
  });

  it('spells out a period that spans months', () => {
    expect(reportFilename('Shop', { period: { start: '2026-07-01', end: '2026-09-24' } })).toBe(
      'shop_2026-07-01_2026-09-24.csv',
    );
  });

  it('caps a very long wallet name so the filename stays usable', () => {
    const slug = slugify('ab '.repeat(40));
    expect(slug.length).toBeLessThanOrEqual(40);
    expect(slug).not.toMatch(/-$/);
  });

  it('falls back to "wallet" when the name has no letters or digits', () => {
    expect(slugify('***')).toBe('wallet');
    expect(slugify('')).toBe('wallet');
  });
});
