interface ChoiceGroupProps<T extends string> {
  label: string;
  name?: string;
  className?: string;
  options: readonly { id: T; label: string }[];
  value: string;
  onPick: (id: T) => void;
  invalidId?: string;
}

export default function ChoiceGroup<T extends string>({
  label,
  name = label,
  className = 'choice-group',
  options,
  value,
  onPick,
  invalidId,
}: ChoiceGroupProps<T>) {
  return (
    <div className={className} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <label key={o.id} className={`choice${value === o.id ? ' choice--on' : ''}`}>
          <input
            type="radio"
            name={name}
            value={o.id}
            checked={value === o.id}
            onChange={() => onPick(o.id)}
            id={o.id === value ? invalidId : undefined}
          />
          <span>{o.label}</span>
        </label>
      ))}
    </div>
  );
}
