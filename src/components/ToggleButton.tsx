import type { ReactNode } from 'react';

interface ToggleButtonProps {
  className: 'filter-pill' | 'period-tab';
  pressed: boolean;
  onClick: () => void;
  id?: string;
  children: ReactNode;
}

export default function ToggleButton({ className, pressed, onClick, id, children }: ToggleButtonProps) {
  return (
    <button
      type="button"
      className={`${className}${pressed ? ` ${className}--active` : ''}`}
      aria-pressed={pressed}
      onClick={onClick}
      id={id}
    >
      {children}
    </button>
  );
}
