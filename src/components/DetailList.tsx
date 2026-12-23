/** Rows whose value is false are left out. */
export default function DetailList({ rows }: { rows: [label: string, value: string | false][] }) {
  return (
    <dl className="detail-list">
      {rows.map(
        ([label, value]) =>
          value !== false && (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ),
      )}
    </dl>
  );
}
