import { getAccountLabel, fromAccountLabel } from '../../domain/accounts';
import { categoryLabel } from '../../domain/recordForm';
import type { Transaction } from '../../domain/transaction';
import { formatDate } from '../../utils/dateHelpers';
import DetailList from '../DetailList';

export default function EntryDetails({ tx }: { tx: Transaction }) {
  const isTransfer = tx.type === 'transfer';
  return (
    <DetailList
      rows={[
        ['Date', formatDate(tx.date)],
        ['Account', getAccountLabel(tx.account_id)],
        ['From account', isTransfer && !!tx.from_account_id && fromAccountLabel(tx)],
        ['Category', !isTransfer && categoryLabel(tx.category)],
        ['Notes', tx.notes || false],
      ]}
    />
  );
}
