import { RESERVE_ACCOUNTS } from './accounts';
import { accountChanges } from './balances';
import { entryTitle, type Transaction } from './transaction';

export interface Period {
  start: string;
  end: string;
}

export type PeriodUnit = 'month' | 'quarter' | 'year';

const DAY_MS = 86_400_000;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const pad = (n: number, width = 2) => String(n).padStart(width, '0');
const ymd = (d: Date) => `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

export function parseDate(date: string): Date | null {
  const m = DATE_PATTERN.exec(date);
  if (!m) return null;
  // Date.UTC maps years 0-99 to 1900-1999.
  const d = new Date(0);
  d.setUTCFullYear(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return ymd(d) === date ? d : null;
}

function requireDate(date: string): Date {
  const d = parseDate(date);
  if (!d) throw new Error(`Not a date: ${date}`);
  return d;
}

const UNIT_MONTHS: Record<PeriodUnit, number> = { month: 1, quarter: 3, year: 12 };

/** Offset 0 runs from the unit's first day to `today`; other offsets are whole units. */
export function presetPeriod(unit: PeriodUnit, offset: number, today: string): Period {
  const now = requireDate(today);
  const length = UNIT_MONTHS[unit];
  const month = now.getUTCMonth();
  const firstMonth = month - (month % length) + offset * length;
  const monthStart = (at: number, day: number) => ymd(new Date(Date.UTC(now.getUTCFullYear(), at, day)));
  return { start: monthStart(firstMonth, 1), end: offset === 0 ? today : monthStart(firstMonth + length, 0) };
}

export const QUICK_PICKS = (['month', 'quarter', 'year'] as const).flatMap((unit) =>
  [0, -1].map((offset) => ({
    unit,
    offset,
    label: `${offset === 0 ? 'This' : 'Last'} ${unit}`,
    period: (today: string) => presetPeriod(unit, offset, today),
  })),
);

export function validatePeriod(period: Period): string | null {
  const start = parseDate(period.start);
  const end = parseDate(period.end);
  if (!start || !end) return 'Pick a start and an end date';
  if (start > end) return 'The start date must be on or before the end date';
  return null;
}

export const isSamePeriod = (a: Period, b: Period) => a.start === b.start && a.end === b.end;

export function periodDays(period: Period): number {
  return Math.round((requireDate(period.end).getTime() - requireDate(period.start).getTime()) / DAY_MS) + 1;
}

export const daysLabel = (days: number) => `${days} ${days === 1 ? 'day' : 'days'}`;

const MONTH_NAME = new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' });

export const periodMonthName = (period: Period) => MONTH_NAME.format(requireDate(period.start));

export const monthYearLabel = (period: Period) =>
  `${periodMonthName(period)} ${requireDate(period.start).getUTCFullYear()}`;

export function periodLabel(period: Period): string {
  const start = requireDate(period.start);
  const end = requireDate(period.end);
  const sameYear = start.getUTCFullYear() === end.getUTCFullYear();
  const last = `${end.getUTCDate()} ${MONTH_NAME.format(end)} ${end.getUTCFullYear()}`;
  if (period.start === period.end) return last;
  if (sameYear && start.getUTCMonth() === end.getUTCMonth()) return `${start.getUTCDate()}–${last}`;
  return `${start.getUTCDate()} ${sameYear ? periodMonthName(period) : monthYearLabel(period)} – ${last}`;
}

export function periodKey(period: Period): string {
  const month = period.start.slice(0, 7);
  return month === period.end.slice(0, 7) ? month : `${period.start}_${period.end}`;
}

export const previousMonth = (period: Period) => presetPeriod('month', -1, period.start);

export function shortDate(date: string): string {
  const d = requireDate(date);
  return `${d.getUTCDate()} ${MONTH_NAME.format(d).slice(0, 3)}`;
}

export function entryEffect(tx: Transaction) {
  const changes = accountChanges(tx, Math.round(Number(tx.amount) * 100));
  const sumOf = (inReserve: boolean) =>
    changes.reduce(
      (sum, [id, cents]) => (RESERVE_ACCOUNTS.some((a) => a.id === id) === inReserve ? sum + cents : sum),
      0,
    );
  const availableChange = sumOf(false);
  const crossesReserve = changes.length > 1 && availableChange !== 0;
  const external = crossesReserve ? 0 : availableChange;
  return {
    availableChange,
    reserveChange: sumOf(true),
    moneyIn: Math.max(external, 0),
    moneyOut: Math.max(-external, 0),
    movedToReserve: crossesReserve ? -availableChange : 0,
  };
}

export interface ReportEntry {
  entry: Transaction;
  title: string;
  removed: boolean;
  order: number;
  availableChange: number;
  reserveChange: number;
  /** Balances after this entry; removed entries leave them as they were. */
  available: number;
  reserve: number;
}

const byChronology = (a: Transaction, b: Transaction) =>
  a.date.localeCompare(b.date) || a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id);

/** All amounts are integer cents. */
export function buildReport(period: Period, transactions: Transaction[]) {
  const day = (tx: Transaction) => tx.date.slice(0, 10);
  const sorted = [...transactions].sort(byChronology);
  const balance = { available: 0, reserve: 0 };
  const totals = { moneyIn: 0, moneyOut: 0, movedToReserve: 0 };
  const apply = (tx: Transaction) => {
    const effect = entryEffect(tx);
    if (!tx.deleted) {
      balance.available += effect.availableChange;
      balance.reserve += effect.reserveChange;
    }
    return effect;
  };

  sorted.filter((tx) => day(tx) < period.start).forEach(apply);
  const opening = { ...balance };

  const rows = sorted
    .filter((tx) => day(tx) >= period.start && day(tx) <= period.end)
    .map((tx, order): ReportEntry => {
      const { availableChange, reserveChange, ...flows } = apply(tx);
      if (!tx.deleted) {
        totals.moneyIn += flows.moneyIn;
        totals.moneyOut += flows.moneyOut;
        totals.movedToReserve += flows.movedToReserve;
      }
      const title = entryTitle(tx, 'Transaction');
      return { entry: tx, title, removed: tx.deleted, order, availableChange, reserveChange, ...balance };
    });
  const entries = rows.filter((row) => !row.removed);

  return {
    period,
    openingAvailable: opening.available,
    openingReserve: opening.reserve,
    closingAvailable: balance.available,
    closingReserve: balance.reserve,
    ...totals,
    entryCount: entries.length,
    entries,
    removedEntries: rows.filter((row) => row.removed),
  };
}

export type Report = ReturnType<typeof buildReport>;
