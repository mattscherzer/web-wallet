import type { ButtonHTMLAttributes } from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface PasswordToggleProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  shown: boolean;
  size: number;
}

export default function PasswordToggle({ shown, size, ...rest }: PasswordToggleProps) {
  const Icon = shown ? EyeOff : Eye;
  return (
    <button {...rest} type="button" aria-label={shown ? 'Hide password' : 'Show password'}>
      <Icon size={size} aria-hidden="true" />
    </button>
  );
}
