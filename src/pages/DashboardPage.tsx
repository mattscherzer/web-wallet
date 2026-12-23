import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { CreditCard, ChevronDown, ChevronUp, Coins, QrCode, PiggyBank } from 'lucide-react';
import { OverviewSkeleton } from '../components/LoadingSkeletons';
import NotLoaded from '../components/NotLoaded';
import { useBalanceSummary } from '../hooks/useBalances';
import { useRecentTransactions } from '../hooks/useHistory';
import AppBar from '../components/AppBar';
import Amount from '../components/Amount';
import TransactionIcon from '../components/TransactionIcon';
import { formatCurrency } from '../utils/formatCurrency';
import { getAccountLabel, type Account, type AccountId } from '../domain/accounts';
import { entryTitle, type Transaction } from '../domain/transaction';

const ACCOUNT_ICONS: Record<AccountId, [ReactNode, string]> = {
  cash: [<Coins size={22} />, 'cash'],
  paypal: [<QrCode size={22} />, 'paypal'],
  bank: [<CreditCard size={22} />, 'bank'],
  prudent_reserve: [<PiggyBank size={22} />, 'reserve'],
};

export default function DashboardPage() {
  const balances = useBalanceSummary();
  const recent = useRecentTransactions(5);

  if (!balances.loaded || !recent.loaded) {
    return (
      <>
        <AppBar />
        <NotLoaded
          failed={balances.failed || recent.failed}
          what="your balances"
          onRetry={() => {
            void balances.refresh();
            void recent.refresh();
          }}
          skeleton={<OverviewSkeleton />}
        />
      </>
    );
  }

  return (
    <>
      <AppBar />
      <div className="balance-hero" id="total-balance-card">
        <p className="balance-hero__label">Available to spend</p>
        <p className="balance-hero__amount">{formatCurrency(balances.spendableTotal)}</p>
        <p className="balance-hero__total">Available in total: {formatCurrency(balances.grandTotal)}</p>
      </div>

      <p className="section-title">Accounts</p>
      <div className="segmented-list">
        {balances.main.map((account) => (
          <AccountCard key={account.id} account={account} />
        ))}
      </div>
      {balances.reserve.map((account) => (
        <AccountCard key={account.id} account={account} />
      ))}

      <div className="section-header">
        <p className="section-title">Recent Activity</p>
        {recent.data.length > 0 && (
          <div className="see-all-link">
            <Link to="/history" id="see-all-link">
              See all
            </Link>
          </div>
        )}
      </div>

      {recent.data.length === 0 && (
        <div className="empty-state">
          <p className="empty-state__text">No transactions yet</p>
        </div>
      )}

      <div className="segmented-list">
        {recent.data.map((tx) => (
          <DashboardTransactionItem key={tx.id} transaction={tx} />
        ))}
      </div>
    </>
  );
}

function AccountCard({ account }: { account: Account & { balance: number } }) {
  const { id, name, balance, isReserve } = account;
  const label = <p className="account-card__label">{name}</p>;
  const [icon, tint] = ACCOUNT_ICONS[id];
  return (
    <div className={`account-card${isReserve ? ' account-card--reserve' : ''}`} id={`account-${id}`}>
      <div className={`account-card__icon account-card__icon--${tint}`}>{icon}</div>
      <div className="account-card__info">
        {isReserve ? (
          <div>
            {label}
            <p className="account-card__note">Not available for spending</p>
          </div>
        ) : (
          label
        )}
        <p className="account-card__balance">{formatCurrency(balance)}</p>
      </div>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="transaction-item__detail-row">
      <p className="transaction-item__detail-label">{label}</p>
      <p className="transaction-item__detail-value">{value}</p>
    </div>
  );
}

function DashboardTransactionItem({ transaction: tx }: { transaction: Transaction }) {
  const [expanded, setExpanded] = useState(false);
  const isTransfer = tx.type === 'transfer';

  return (
    <div className="transaction-item">
      <button
        type="button"
        className="transaction-item__header"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        <TransactionIcon type={tx.type} coins />
        <span className="transaction-item__info">
          <span className="transaction-item__name">{entryTitle(tx, tx.notes || 'Transaction')}</span>
        </span>
        <span className="transaction-item__amount">
          <Amount type={tx.type} amount={tx.amount} />
        </span>
        <span className={`transaction-item__chevron${expanded ? ' transaction-item__chevron--open' : ''}`}>
          {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </span>
      </button>

      {expanded && (
        <div className="transaction-item__details">
          <DetailRow label={isTransfer ? 'Destination' : 'Payment Method'} value={getAccountLabel(tx.account_id)} />
          {isTransfer && tx.from_account_id && <DetailRow label="Source" value={getAccountLabel(tx.from_account_id)} />}
          {tx.notes && <DetailRow label="Notes" value={tx.notes} />}
        </div>
      )}
    </div>
  );
}
