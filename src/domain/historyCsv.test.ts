import { describe, expect, it } from 'vitest';
import { txFactory } from '../test/txFactory';
import { buildHistoryCsv, buildHistoryCsvRows, HISTORY_CSV_HEADER } from './historyCsv';

const { inflow, outflow, transfer } = txFactory('2026-03-01');

const columns = (rows: string[][], ...wanted: number[]) => rows.slice(1).map((r) => wanted.map((i) => r[i]));
const balances = (rows: string[][]) => columns(rows, 4, 5);

describe('buildHistoryCsvRows', () => {
  it('starts with the header row', () => {
    expect(buildHistoryCsvRows([])).toEqual([HISTORY_CSV_HEADER]);
    expect(HISTORY_CSV_HEADER).toEqual(['Date', 'In', 'Out', 'What', 'Balance', 'Prudent Reserve', 'Created by']);
  });

  it('tracks main and reserve running balances over a known sequence', () => {
    const rows = buildHistoryCsvRows([
      inflow('bank', 1000, { date: '2026-01-05' }),
      inflow('cash', 50.5, { date: '2026-01-06' }),
      outflow('cash', 20.25, { date: '2026-01-07' }),
      transfer('bank', 'prudent_reserve', 300, { date: '2026-01-08' }),
      transfer('prudent_reserve', 'paypal', 75, { date: '2026-01-09' }),
      inflow('prudent_reserve', 10, { date: '2026-01-10' }),
      outflow('prudent_reserve', 5, { date: '2026-01-11' }),
    ]);

    expect(balances(rows)).toEqual([
      ['1000.00', '+0.00'],
      ['1050.50', '+0.00'],
      ['1030.25', '+0.00'],
      ['730.25', '+300.00'],
      ['805.25', '+225.00'],
      ['805.25', '+235.00'],
      ['805.25', '+230.00'],
    ]);
  });

  it('shows in/out from the point of view of the main balance', () => {
    const rows = buildHistoryCsvRows([
      inflow('cash', 100),
      outflow('cash', 40),
      transfer('cash', 'prudent_reserve', 30),
      transfer('prudent_reserve', 'cash', 10),
      inflow('prudent_reserve', 7),
      outflow('prudent_reserve', 3),
    ]);

    expect(columns(rows, 1, 2)).toEqual([
      ['100.00', ''],
      ['', '40.00'],
      ['', '30.00'],
      ['10.00', ''],
      ['7.00', ''],
      ['', '3.00'],
    ]);
  });

  it('omits transfers between two main accounts', () => {
    const rows = buildHistoryCsvRows([inflow('bank', 200), transfer('bank', 'cash', 80), outflow('cash', 20)]);

    expect(rows).toHaveLength(3);
    expect(balances(rows)).toEqual([
      ['200.00', '+0.00'],
      ['180.00', '+0.00'],
    ]);
  });

  it('keeps a transfer with a null source as a row without moving any balance', () => {
    // SEE(#12): current behaviour, pinned so any change is deliberate.
    const rows = buildHistoryCsvRows([inflow('cash', 50), transfer(null, 'cash', 25, { notes: 'Legacy' })]);

    expect(rows[2]).toEqual(['01.03.26', '', '', '"Legacy"', '50.00', '+0.00', '"Unknown / N/A"']);
  });

  it('skips soft-deleted transactions', () => {
    const rows = buildHistoryCsvRows([inflow('cash', 50), inflow('cash', 999, { deleted: true })]);

    expect(balances(rows)).toEqual([['50.00', '+0.00']]);
  });

  it('rounds fractional running balances to cents', () => {
    expect(balances(buildHistoryCsvRows([inflow('cash', 0.1), inflow('cash', 0.2)]))).toEqual([
      ['0.10', '+0.00'],
      ['0.30', '+0.00'],
    ]);
  });

  it('stops a note that starts with = from running as a spreadsheet formula', () => {
    const rows = buildHistoryCsvRows([inflow('cash', 5, { notes: '=HYPERLINK("x")' })]);
    expect(rows[1][3]).toBe('"\'=HYPERLINK(""x"")"');
  });

  it('formats the date as DD.MM.YY', () => {
    expect(columns(buildHistoryCsvRows([inflow('cash', 1, { date: '2026-12-31' })]), 0)).toEqual([['31.12.26']]);
  });

  it('builds the What column from category and notes, quoting and escaping it', () => {
    const rows = buildHistoryCsvRows([
      outflow('cash', 1, { category: 'office-supplies' }),
      outflow('cash', 1, { category: 'rent', notes: 'March' }),
      outflow('cash', 1, { category: 'other', notes: 'Misc "stuff"' }),
      outflow('cash', 1, { category: '' }),
    ]);

    expect(columns(rows, 3).flat()).toEqual([
      '"Office supplies"',
      '"Rent - March"',
      '"Misc ""stuff"""',
      '"Transaction"',
    ]);
  });
});

describe('buildHistoryCsv', () => {
  it('joins rows with commas and newlines', () => {
    expect(buildHistoryCsv([inflow('bank', 12.5, { category: 'donation', date: '2026-02-03' })])).toBe(
      'Date,In,Out,What,Balance,Prudent Reserve,Created by\n03.02.26,12.50,,"Donation",12.50,+0.00,"Unknown / N/A"',
    );
  });
});
