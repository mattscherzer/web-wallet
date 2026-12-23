const localDay = (dateStr: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${dateStr}T00:00:00`).toLocaleDateString('en-US', options);

export const formatDate = (dateStr: string) => localDay(dateStr, { month: 'long', day: 'numeric', year: 'numeric' });

export function getDateGroupLabel(dateStr: string): string {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (dateStr === getTodayString()) return 'TODAY';
  if (dateStr === toISODateString(yesterday)) return 'YESTERDAY';
  return localDay(dateStr, { weekday: 'long', month: 'short', day: 'numeric' }).toUpperCase();
}

export const getTodayString = () => toISODateString(new Date());

export function toISODateString(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export const formatTime = (isoDatetime: string) =>
  new Date(isoDatetime).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

export function groupByDate<T extends { date: string }>(items: T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = groups.get(item.date);
    if (group) group.push(item);
    else groups.set(item.date, [item]);
  }
  return groups;
}
