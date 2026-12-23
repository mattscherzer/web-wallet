import type { ReactNode } from 'react';

interface ChoiceGroupProps<T extends string> {
  label: string;
  options: readonly { id: T; label: string }[];
  value: string | null;
  onPick: (id: T) => void;
  invalidId?: string;
  error?: ReactNode;
}

export default function ChoiceGroup<T extends string>({
  label,
  options,
  value,
  onPick,
  invalidId,
  error,
}: ChoiceGroupProps<T>) {
  return (
    <div className="form-section">
      <span className="form-label">{label}</span>
      <div className="choice-group" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <label key={o.id} className={`choice${value === o.id ? ' choice--on' : ''}`}>
            <input
              type="radio"
              name={label}
              value={o.id}
              checked={value === o.id}
              onChange={() => onPick(o.id)}
              id={o.id === value ? invalidId : undefined}
            />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
      {error}
    </div>
  );
}
