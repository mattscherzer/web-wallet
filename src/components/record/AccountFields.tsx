import type { ReactNode } from 'react';
import { ACCOUNTS } from '../../domain/accounts';
import { CATEGORIES, type RecordForm } from '../../domain/recordForm';
import ChoiceGroup from '../ChoiceGroup';

const ACCOUNT_OPTIONS = ACCOUNTS.map(({ id, name }) => ({ id, label: name }));

interface AccountFieldsProps {
  form: RecordForm;
  set: (patch: Partial<RecordForm>) => void;
  /** Id and message for the To account, the only choice that can be wrong. */
  toId?: string;
  toError?: ReactNode;
}

export default function AccountFields({ form, set, toId, toError }: AccountFieldsProps) {
  const account = {
    options: ACCOUNT_OPTIONS,
    value: form.accountId,
    onPick: (accountId: RecordForm['accountId']) => set({ accountId }),
  };
  if (form.type === 'transfer') {
    return (
      <>
        <ChoiceGroup
          {...account}
          label="From account"
          value={form.fromAccountId}
          onPick={(fromAccountId) => set({ fromAccountId })}
        />
        <ChoiceGroup {...account} label="To account" invalidId={toId} error={toError} />
      </>
    );
  }
  return (
    <>
      <ChoiceGroup {...account} label={form.type === 'inflow' ? 'Into account' : 'From account'} />
      <ChoiceGroup
        label="Category"
        options={CATEGORIES[form.type]}
        value={form.category}
        onPick={(category) => set({ category })}
      />
    </>
  );
}
