import { isSamePeriod, presetPeriod, type Period } from '../../domain/reports';
import ToggleButton from '../ToggleButton';

interface PeriodTabsProps {
  period: Period;
  today: string;
  onSelect: (period: Period) => void;
  onCustom: () => void;
}

export default function PeriodTabs({ period, today, onSelect, onCustom }: PeriodTabsProps) {
  const thisMonth = presetPeriod('month', 0, today);
  const lastMonth = presetPeriod('month', -1, today);
  const isThis = isSamePeriod(period, thisMonth);
  const isLast = isSamePeriod(period, lastMonth);
  const tabs = [
    { label: 'This month', pressed: isThis, onClick: () => onSelect(thisMonth) },
    { label: 'Last month', pressed: isLast, onClick: () => onSelect(lastMonth) },
    { label: 'Custom', pressed: !isThis && !isLast, onClick: onCustom },
  ];
  return (
    <div role="group" aria-label="Period" className="period-tabs">
      {tabs.map((tab) => (
        <ToggleButton key={tab.label} className="period-tab" pressed={tab.pressed} onClick={tab.onClick}>
          {tab.label}
        </ToggleButton>
      ))}
    </div>
  );
}
