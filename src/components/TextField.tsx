import { useId, useState, type InputHTMLAttributes } from 'react';
import PasswordToggle from './PasswordToggle';

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
  password?: boolean;
  type?: string;
  hint?: string;
}

export default function TextField({
  label,
  password = false,
  type = 'text',
  id,
  className = '',
  hint,
  ...rest
}: TextFieldProps) {
  const auto = useId();
  const inputId = id ?? auto;
  const [shown, setShown] = useState(false);
  return (
    <div className="text-field">
      <label className="form-label" htmlFor={inputId}>
        {label}
      </label>
      <div className="text-field__control">
        <input
          {...rest}
          id={inputId}
          aria-describedby={hint ? `${inputId}-hint` : undefined}
          type={password ? (shown ? 'text' : 'password') : type}
          className={`form-input ${className}`.trim()}
        />
        {password && (
          <PasswordToggle
            shown={shown}
            size={20}
            className="text-field__toggle icon-btn"
            onClick={() => setShown((v) => !v)}
          />
        )}
      </div>
      {hint && (
        <span id={`${inputId}-hint`} className="text-field__hint">
          {hint}
        </span>
      )}
    </div>
  );
}
