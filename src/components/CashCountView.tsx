import type { ChangeEvent, Dispatch, KeyboardEvent, Ref } from 'react';
import { ArrowLeft, RotateCcw } from 'lucide-react';
import {
  DENOMINATIONS,
  parseCount,
  pieceSummary,
  totalCents,
  type CountAction,
  type CountState,
  type Denomination,
  type Mode,
} from '../domain/cashCount';
import { formatCurrency } from '../utils/formatCurrency';

interface CashCountViewProps {
  state: CountState;
  dispatch: Dispatch<CountAction>;
  onApply: (total: number) => void;
  onClose: () => void;
  locale?: string;
  screenRef?: Ref<HTMLDivElement>;
}

const MODES: { id: Mode; label: string }[] = [
  { id: 'add', label: 'Add' },
  { id: 'remove', label: 'Remove' },
  { id: 'type', label: 'Type' },
];

const HINTS: Record<Mode, string> = {
  add: 'Tap a note or coin to add one.',
  remove: 'Removing: tap a note or coin to take one away.',
  type: 'Type how many of each you counted.',
};

export function CashCountView({ state, dispatch, onApply, onClose, locale, screenRef }: CashCountViewProps) {
  const { counts, history, mode } = state;
  const cents = totalCents(counts);
  const money = (amountCents: number) => formatCurrency(amountCents / 100, locale);

  const renderEntry = (d: Denomination, index: number) => (
    <div className="count-entry" key={d.label}>
      <span className="count-entry__label">{d.label}</span>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        className="count-entry__input"
        aria-label={`Number of ${d.label} ${d.kind}`}
        placeholder="0"
        value={counts[index] || ''}
        onChange={(e: ChangeEvent<HTMLInputElement>) =>
          dispatch({ type: 'set', index, value: parseCount(e.currentTarget.value), typing: true })
        }
        onBlur={() => dispatch({ type: 'set', index, value: counts[index] })}
        onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
          if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
          const body = e.currentTarget.closest('.count-body');
          const fields = [...(body?.querySelectorAll<HTMLInputElement>('.count-entry__input') ?? [])];
          const next = fields[fields.indexOf(e.currentTarget) + 1];
          if (next) next.focus();
          else e.currentTarget.blur();
        }}
      />
    </div>
  );

  const renderTile = (d: Denomination, index: number) => {
    const n = counts[index];
    const on = n > 0;
    const action = mode === 'remove' ? 'remove' : 'add';
    const look = `count-tile--${d.kind === 'coins' ? 'coin' : 'note'}${on ? ' count-tile--on' : ''}`;
    return (
      <button
        key={d.label}
        type="button"
        className={`count-tile ${look}${on && action === 'remove' ? ' count-tile--remove' : ''}`}
        aria-label={`${d.label} ${d.kind}: ${n}. Tap to ${action} one`}
        onClick={() => dispatch({ type: action, index })}
      >
        <span className="count-tile__face">{d.label}</span>
        <span className="count-tile__sub">{on ? money(n * d.cents) : '—'}</span>
        <span className="count-tile__badge" aria-hidden="true">
          {n}
        </span>
      </button>
    );
  };

  const renderPiece = mode === 'type' ? renderEntry : renderTile;
  const section = (title: string, kind: Denomination['kind']) => (
    <section className="count-section" aria-labelledby={`count-${kind}`}>
      <h2 className="count-section__title" id={`count-${kind}`}>
        {title}
      </h2>
      <div className="count-grid">{DENOMINATIONS.map((d, i) => d.kind === kind && renderPiece(d, i))}</div>
    </section>
  );

  return (
    <div ref={screenRef} className="count-screen" role="dialog" aria-modal="true" aria-labelledby="count-title">
      <header className="count-header">
        <button type="button" className="count-icon-btn" aria-label="Back to the form" onClick={onClose}>
          <ArrowLeft size={24} aria-hidden="true" />
        </button>
        <h1 className="count-header__title" id="count-title">
          Count cash
        </h1>
        <button type="button" className="count-clear" onClick={() => dispatch({ type: 'clear' })}>
          Clear
        </button>
      </header>

      <div className="count-body">
        <section className="count-total">
          <span className="count-total__label">Counted</span>
          <span className="count-total__amount" aria-live="polite">
            {money(cents)}
          </span>
          <span className="count-total__pieces">{pieceSummary(counts)}</span>
        </section>

        {section('Notes', 'notes')}
        {section('Coins', 'coins')}

        <p className="count-hint">{HINTS[mode]}</p>
      </div>

      <footer className="count-footer">
        <button type="button" className="count-apply" disabled={cents === 0} onClick={() => onApply(cents / 100)}>
          {`Use ${money(cents)} as amount`}
        </button>
        <div className="count-toolbar" role="toolbar" aria-label="Counting tools">
          <div className="count-modes" role="group" aria-label="What a tap does">
            {MODES.map((m) => {
              const on = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  className={`count-mode${on ? ' count-mode--on' : ''}${on && m.id === 'remove' ? ' count-mode--remove' : ''}`}
                  aria-pressed={on}
                  onClick={() => dispatch({ type: 'setMode', mode: m.id })}
                >
                  {on ? `✓ ${m.label}` : m.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="count-icon-btn count-undo"
            aria-label="Undo last tap"
            disabled={history.length === 0}
            onClick={() => dispatch({ type: 'undo' })}
          >
            <RotateCcw size={24} aria-hidden="true" />
          </button>
        </div>
      </footer>
    </div>
  );
}
