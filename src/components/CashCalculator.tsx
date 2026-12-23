import { useReducer } from 'react';
import { useCountScreenKeys } from '../hooks/useCountScreenKeys';
import { CashCountView } from './CashCountView';
import { countReducer, initialCountState } from '../domain/cashCount';

interface CashCalculatorProps {
  onClose: () => void;
  onApply: (total: number) => void;
}

export default function CashCalculator({ onClose, onApply }: CashCalculatorProps) {
  const [state, dispatch] = useReducer(countReducer, undefined, initialCountState);
  const screenRef = useCountScreenKeys(onClose);
  const applyAndClose = (total: number) => {
    onApply(total);
    onClose();
  };
  return (
    <CashCountView screenRef={screenRef} state={state} dispatch={dispatch} onClose={onClose} onApply={applyAndClose} />
  );
}
