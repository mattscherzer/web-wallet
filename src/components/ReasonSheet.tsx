import { useState, type ReactNode } from 'react';
import BottomSheet from './BottomSheet';
import ChoiceGroup from './ChoiceGroup';
import FormError from './FormError';

interface ReasonSheetProps {
  title: string;
  reasons: readonly string[];
  reasonLabel: string;
  confirmLabel: string;
  children?: ReactNode;
  validate?: () => string | null;
  onConfirm: (reason: string, note: string) => void;
  onCancel: () => void;
  error?: string | null;
}

export default function ReasonSheet({
  title,
  reasons,
  reasonLabel,
  confirmLabel,
  children,
  validate,
  onConfirm,
  onCancel,
  error,
}: ReasonSheetProps) {
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const needsNote = reason === 'Other';

  const submit = () => {
    const missing = !reason ? 'Choose a reason' : needsNote && !note.trim() ? 'Add a note to say why' : null;
    const message = validate?.() ?? missing;
    setProblem(message);
    if (!message) onConfirm(reason, note);
  };

  return (
    <BottomSheet title={title} onClose={onCancel}>
      {children}
      <ChoiceGroup
        label={reasonLabel}
        options={reasons.map((r) => ({ id: r, label: r }))}
        value={reason}
        onPick={setReason}
      />
      <div className="form-section">
        <label className="form-label" htmlFor="reason-note">
          More about the reason {needsNote ? '(required)' : '(optional)'}
        </label>
        <textarea
          id="reason-note"
          className="form-textarea"
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
      {(problem || error) && <FormError>{problem ?? error}</FormError>}
      <button type="button" className="btn btn--primary" onClick={submit}>
        {confirmLabel}
      </button>
      <button type="button" className="link-btn" onClick={onCancel}>
        Cancel
      </button>
    </BottomSheet>
  );
}
