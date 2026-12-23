import { useState } from 'react';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import BottomSheet from '../BottomSheet';
import FormError from '../FormError';
import ToggleButton from '../ToggleButton';
import {
  daysLabel,
  isSamePeriod,
  periodDays,
  periodLabel,
  presetPeriod,
  QUICK_PICKS,
  validatePeriod,
  type Period,
  type PeriodUnit,
  type Report,
} from '../../domain/reports';
import { euros } from './money';

type Tab = PeriodUnit | 'custom';

const TABS: { id: Tab; label: string }[] = [
  { id: 'month', label: 'Month' },
  { id: 'quarter', label: 'Quarter' },
  { id: 'year', label: 'Year' },
  { id: 'custom', label: 'Custom' },
];

const DATES = [
  ['From', 'start'],
  ['To', 'end'],
] as const;

const CUSTOM: { tab: Tab; offset: number } = { tab: 'custom', offset: 0 };

function positionOf(period: Period, today: string): typeof CUSTOM {
  const quick = QUICK_PICKS.find((pick) => isSamePeriod(period, pick.period(today)));
  return quick ? { tab: quick.unit, offset: quick.offset } : CUSTOM;
}

interface PeriodSheetProps {
  initial: Period;
  today: string;
  reportFor: (period: Period) => Report | null;
  onApply: (period: Period) => void;
  onClose: () => void;
}

export default function PeriodSheet({ initial, today, reportFor, onApply, onClose }: PeriodSheetProps) {
  const [draft, setDraft] = useState(initial);
  const [{ tab, offset }, setPosition] = useState(() => positionOf(initial, today));
  const problem = validatePeriod(draft);
  const preview = problem ? null : reportFor(draft);

  const pick = (period: Period) => {
    setDraft(period);
    setPosition(positionOf(period, today));
  };
  const step = (unit: PeriodUnit, to: number) => {
    setPosition({ tab: unit, offset: to });
    setDraft(presetPeriod(unit, to, today));
  };
  const edit = (change: Partial<Period>) => {
    setDraft({ ...draft, ...change });
    setPosition(CUSTOM);
  };

  return (
    <BottomSheet title="Report period" showClose onClose={onClose} className="report-sheet">
      <div role="group" aria-label="Period type" className="period-tabs period-tabs--four">
        {TABS.map(({ id, label }) => (
          <ToggleButton
            key={id}
            className="period-tab"
            pressed={tab === id}
            onClick={() => (id === 'custom' ? setPosition(CUSTOM) : step(id, 0))}
          >
            {label}
          </ToggleButton>
        ))}
      </div>

      {tab !== 'custom' && (
        <div className="report-stepper">
          <button
            type="button"
            className="icon-btn"
            aria-label={`Previous ${tab}`}
            onClick={() => step(tab, offset - 1)}
          >
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <span className="num report-stepper__label">{periodLabel(draft)}</span>
          <button
            type="button"
            className="icon-btn"
            aria-label={`Next ${tab}`}
            disabled={offset === 0}
            onClick={() => step(tab, offset + 1)}
          >
            <ChevronRight size={20} aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="report-dates">
        {DATES.map(([label, edge]) => (
          <label key={edge} className="report-date">
            <span className="report-date__label">{label}</span>
            <input type="date" value={draft[edge]} onChange={(e) => edit({ [edge]: e.target.value })} />
          </label>
        ))}
      </div>

      <fieldset className="report-picks">
        <legend>Quick picks</legend>
        <div className="report-picks__list">
          {QUICK_PICKS.map((quick) => {
            const period = quick.period(today);
            return (
              <ToggleButton
                key={quick.label}
                className="filter-pill"
                pressed={isSamePeriod(draft, period)}
                onClick={() => pick(period)}
              >
                {quick.label}
              </ToggleButton>
            );
          })}
        </div>
      </fieldset>

      {problem && <FormError>{problem}</FormError>}
      {preview && (
        <p className="report-live num">
          {daysLabel(periodDays(draft))} · {preview.entryCount} {preview.entryCount === 1 ? 'entry' : 'entries'} ·
          Opening Available {euros(preview.openingAvailable)}
        </p>
      )}

      <div className="report-sheet__actions">
        <button type="button" className="btn btn--outline" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn btn--primary" disabled={problem !== null} onClick={() => onApply(draft)}>
          <Check size={20} aria-hidden="true" />
          Apply period
        </button>
      </div>
    </BottomSheet>
  );
}
