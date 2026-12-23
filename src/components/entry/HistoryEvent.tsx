import { entryChanges } from '../../domain/entryEdit';
import { AUDIT_TITLES, type AuditEntry } from '../../domain/transaction';

const exactTime = (iso: string) => new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'medium' });

export default function HistoryEvent({ entry, author }: { entry: AuditEntry; author: string }) {
  return (
    <li className="history-log__event">
      <p className="history-log__title">{AUDIT_TITLES[entry.action]}</p>
      <time className="history-log__time" dateTime={entry.timestamp}>
        {exactTime(entry.timestamp)}
      </time>
      <p className="history-log__reason">By {author}</p>
      {entry.action === 'update' && (
        <ul className="history-log__changes">
          {entryChanges(entry.previous_data ?? {}, entry.new_data ?? {}).map(({ label, from, to }) => (
            <li key={label}>
              {label}: <span className="sr-only">from </span>
              <span className="num">{from}</span>
              <span aria-hidden="true"> → </span>
              <span className="sr-only"> to </span>
              <span className="num">{to}</span>
            </li>
          ))}
        </ul>
      )}
      {entry.reason && <p className="history-log__reason">Reason: {entry.reason}</p>}
      {entry.action === 'delete' && <p className="history-log__reason">No reason recorded</p>}
      {entry.note && <p className="history-log__reason">Note: {entry.note}</p>}
    </li>
  );
}
