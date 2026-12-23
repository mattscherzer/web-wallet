import { useState, type InputHTMLAttributes } from 'react';
import { editProblem, editUpdates, toForm } from '../../domain/entryEdit';
import { descriptionLabel, type RecordForm } from '../../domain/recordForm';
import { EDIT_REASONS, type Transaction } from '../../domain/transaction';
import ReasonSheet from '../ReasonSheet';
import AccountFields from '../record/AccountFields';

interface EditEntrySheetProps {
  tx: Transaction;
  error: string | null;
  onCancel: () => void;
  onSave: (updates: ReturnType<typeof editUpdates>, reason: string, note: string) => void;
}

export default function EditEntrySheet({ tx, error, onCancel, onSave }: EditEntrySheetProps) {
  const [form, setForm] = useState(() => toForm(tx));
  const set = (patch: Partial<RecordForm>) => setForm((f) => ({ ...f, ...patch }));
  const field = (
    key: 'amount' | 'description' | 'date',
    label: string,
    input?: InputHTMLAttributes<HTMLInputElement>,
  ) => (
    <div className="form-section">
      <label className="form-label" htmlFor={`edit-${key}`}>
        {label}
      </label>
      <input
        id={`edit-${key}`}
        type="text"
        className="form-input num"
        value={form[key]}
        onChange={(e) => set({ [key]: e.target.value })}
        {...input}
      />
    </div>
  );
  return (
    <ReasonSheet
      title="Edit entry"
      reasons={EDIT_REASONS}
      reasonLabel="Reason for change"
      confirmLabel="Save changes"
      error={error}
      onCancel={onCancel}
      validate={() => editProblem(tx, form)}
      onConfirm={(reason, note) => onSave(editUpdates(tx, form), reason, note)}
    >
      {field('amount', 'Amount', { inputMode: 'decimal' })}
      <AccountFields form={form} set={set} />
      {field('description', descriptionLabel(form))}
      {field('date', 'Date', { type: 'date' })}
    </ReasonSheet>
  );
}
