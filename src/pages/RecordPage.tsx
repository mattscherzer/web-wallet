import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useFocusOnRound } from '../hooks/useFocusOnRound';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Calculator, X } from 'lucide-react';
import { ACCOUNTS, getAccountLabel, type AccountId } from '../domain/accounts';
import { useLoadedAccountBalances } from '../hooks/useBalances';
import { useTransactionCommands } from '../hooks/useTransactionCommands';
import { getTodayString } from '../utils/dateHelpers';
import { formatCurrency } from '../utils/formatCurrency';
import { wouldOverdraw } from '../domain/overdraw';
import {
  CATEGORIES,
  TYPE_PARAMS,
  descriptionLabel,
  initialRecordForm,
  switchRecordType,
  parseAmount,
  recordActionLabel,
  validateRecord,
  type FieldError,
  type RecordForm,
  type RecordType,
} from '../domain/recordForm';
import ErrorSummary from '../components/ErrorSummary';
import FormError from '../components/FormError';
import CashCalculator from '../components/CashCalculator';
import ChoiceGroup from '../components/ChoiceGroup';
import BalancePreview from '../components/record/BalancePreview';
import { useUnlock } from '../auth/unlockContext';

const TYPES: { id: RecordType; label: string }[] = [
  { id: 'inflow', label: 'Money in' },
  { id: 'outflow', label: 'Money out' },
  { id: 'transfer', label: 'Transfer' },
];

const ACCOUNT_OPTIONS = ACCOUNTS.map(({ id, name }) => ({ id, label: name }));

const FIELD_IDS: Record<FieldError['field'], string> = {
  amount: 'record-amount',
  accountId: 'record-account',
  description: 'record-description',
  date: 'record-date',
};

const SAVE_FAILED = "Couldn't record this entry. Nothing was saved. Try again.";

export default function RecordPage() {
  const navigate = useNavigate();
  const { create } = useTransactionCommands();
  const { requireUnlocked } = useUnlock();
  const [params] = useSearchParams();
  const loadedBalances = useLoadedAccountBalances();

  const [form, setForm] = useState<RecordForm>(() =>
    initialRecordForm(TYPE_PARAMS[params.get('type') ?? ''] ?? 'inflow', getTodayString()),
  );
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [errorRound, setErrorRound] = useState(0);
  const [showCount, setShowCount] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const summaryRef = useRef<HTMLDivElement>(null);

  useFocusOnRound(summaryRef, errorRound);

  const set = (patch: Partial<RecordForm>) => setForm((f) => ({ ...f, ...patch }));
  const setType = (type: RecordType) => {
    setErrors([]);
    setForm((f) => switchRecordType(f, type));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving || !requireUnlocked()) return;
    setSaveError(null);
    const found = validateRecord(form);
    setErrors(found);
    if (found.length > 0) return setErrorRound((n) => n + 1);
    setSaving(true);
    try {
      navigate(`/recorded/${await create(form)}`);
    } catch {
      setSaveError(SAVE_FAILED);
      setSaving(false);
    }
  };

  const message = (field: FieldError['field']) => {
    const error = errors.find((e) => e.field === field);
    return (
      error && (
        <p id={`${FIELD_IDS[field]}-error`} className="field-error">
          {error.message}
        </p>
      )
    );
  };
  const input = (field: 'amount' | 'description' | 'date', className = 'form-input') => {
    const invalid = errors.some((e) => e.field === field);
    return {
      id: FIELD_IDS[field],
      'aria-invalid': invalid || undefined,
      'aria-describedby': invalid ? `${FIELD_IDS[field]}-error` : undefined,
      className,
      value: form[field],
      onChange: (e: { target: { value: string } }) => set({ [field]: e.target.value }),
    };
  };
  const field = (id: 'amount' | 'description' | 'date', label: string, control: ReactNode) => (
    <div className="form-section">
      <label className="form-label" htmlFor={FIELD_IDS[id]}>
        {label}
      </label>
      {control}
      {message(id)}
      {id === 'amount' && form.type === 'inflow' && (
        <button type="button" className="btn--cash-calc" onClick={() => setShowCount(true)}>
          <Calculator size={18} aria-hidden="true" />
          Count cash
        </button>
      )}
    </div>
  );
  const accounts = (label: string, key: 'accountId' | 'fromAccountId', invalidId?: string) => (
    <div className="form-section">
      <span className="form-label">{label}</span>
      <ChoiceGroup
        label={label}
        options={ACCOUNT_OPTIONS}
        value={form[key]}
        onPick={(id: AccountId) => set({ [key]: id })}
        invalidId={invalidId}
      />
      {invalidId && message('accountId')}
    </div>
  );

  const overdraws =
    form.type === 'outflow' && wouldOverdraw(loadedBalances?.[form.accountId] ?? null, parseAmount(form.amount));

  return (
    <div className="record">
      <div className="record__bar">
        <h1 className="record__title">Record</h1>
        <Link to="/" className="icon-btn" aria-label="Cancel and close">
          <X size={24} aria-hidden="true" />
        </Link>
      </div>

      {errors.length > 0 && <ErrorSummary ref={summaryRef} errors={errors} fieldIds={FIELD_IDS} />}
      {saveError && <FormError>{saveError}</FormError>}

      <form onSubmit={submit} noValidate>
        <div className="type-group" role="radiogroup" aria-label="Type of entry">
          {TYPES.map((t) => (
            <label key={t.id} className={`type-group__item${form.type === t.id ? ' type-group__item--on' : ''}`}>
              <input
                type="radio"
                name="type"
                value={t.id}
                checked={form.type === t.id}
                onChange={() => setType(t.id)}
              />
              <span>{t.label}</span>
            </label>
          ))}
        </div>

        {field(
          'amount',
          'Amount',
          <div className="amount-field">
            <span className="amount-field__sign" aria-hidden="true">
              {form.type === 'outflow' ? '−€' : '€'}
            </span>
            <input
              {...input('amount', 'amount-field__value num')}
              type="text"
              inputMode="decimal"
              placeholder="0.00"
              autoComplete="off"
            />
          </div>,
        )}

        {form.type === 'transfer' ? (
          <>
            {accounts('From account', 'fromAccountId')}
            {accounts('To account', 'accountId', FIELD_IDS.accountId)}
          </>
        ) : (
          <>
            {accounts(form.type === 'inflow' ? 'Into account' : 'From account', 'accountId')}
            <div className="form-section">
              <span className="form-label">Category</span>
              <ChoiceGroup
                label="Category"
                options={CATEGORIES[form.type]}
                value={form.category}
                onPick={(id) => set({ category: id })}
              />
            </div>
          </>
        )}

        {field('description', descriptionLabel(form), <input {...input('description')} type="text" />)}
        {field('date', 'Date', <input {...input('date')} type="date" />)}

        <BalancePreview form={form} balances={loadedBalances} />

        {overdraws && (
          <p className="form-warning" role="status">
            This takes {getAccountLabel(form.accountId)} below {formatCurrency(0)}.
          </p>
        )}

        <button type="submit" className="btn btn--primary" disabled={saving}>
          {recordActionLabel(form)}
        </button>
      </form>

      {showCount && (
        <CashCalculator onClose={() => setShowCount(false)} onApply={(total) => set({ amount: total.toFixed(2) })} />
      )}
    </div>
  );
}
