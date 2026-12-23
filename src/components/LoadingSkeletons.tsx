import type { CSSProperties, ReactNode } from 'react';
import { matchPath, useLocation } from 'react-router';
import { HISTORY_PATH, NAV_ITEMS } from './navItems';
import { useHoldLockNotice } from '../auth/unlockContext';

const STAGGER_STEPS = 8;

type DrawBone = (width: number | string, height: number, radius: number, className?: string) => ReactNode;

/** Each bone a screen draws starts its shimmer one step after the one before. */
function boneDrawer(): DrawBone {
  let count = 0;
  return (width, height, borderRadius, className = '') => (
    <span
      className={`skeleton skeleton-bone ${className}`}
      style={{ width, height, borderRadius, '--i': count++ % STAGGER_STEPS } as CSSProperties}
    />
  );
}

function RowGroup({ rows, tall, bone }: { rows: number; tall?: boolean; bone: DrawBone }) {
  return (
    <div className="segmented-list" aria-hidden="true">
      {Array.from({ length: rows }, (_, n) => (
        <div className={`account-card skeleton-row${tall ? ' skeleton-row--tall' : ''}`} key={n}>
          {bone(40, 40, 20)}
          {tall ? (
            <div className="skeleton-row__text">
              {bone(120, 16, 8)}
              {bone(150, 12, 6)}
            </div>
          ) : (
            bone(110, 16, 8)
          )}
          <span className="skeleton-row__gap" />
          {bone(64, 16, 8)}
        </div>
      ))}
    </div>
  );
}

export function OverviewSkeleton() {
  useHoldLockNotice();
  const bone = boneDrawer();
  return (
    <div role="status" aria-busy="true" aria-label="Loading">
      <div className="balance-hero skeleton-hero" aria-hidden="true">
        {bone(120, 12, 6, 'skeleton-bone--on-hero')}
        {bone(200, 40, 12, 'skeleton-bone--on-hero')}
        {bone(240, 12, 6, 'skeleton-bone--on-hero')}
      </div>
      <div className="skeleton-title" aria-hidden="true">
        {bone(70, 14, 8)}
      </div>
      <RowGroup rows={3} bone={bone} />
      <div className="account-card account-card--reserve skeleton-reserve" aria-hidden="true">
        {bone(40, 40, 20, 'skeleton-bone--on-surface')}
        <div className="skeleton-row__text">
          {bone(120, 16, 8, 'skeleton-bone--on-surface')}
          {bone(180, 12, 6, 'skeleton-bone--on-surface')}
        </div>
      </div>
      <div className="skeleton-title skeleton-title--section" aria-hidden="true">
        {bone(110, 14, 8)}
      </div>
      <RowGroup rows={2} tall bone={bone} />
    </div>
  );
}

export function HistorySkeleton() {
  useHoldLockNotice();
  const bone = boneDrawer();
  return (
    <div role="status" aria-busy="true" aria-label="Loading" className="skeleton-history">
      <div aria-hidden="true">{bone('100%', 56, 28)}</div>
      <div className="skeleton-pills" aria-hidden="true">
        {bone(84, 32, 8)}
        {bone(96, 32, 8)}
        {bone(72, 32, 8)}
      </div>
      <div aria-hidden="true">{bone(150, 14, 8)}</div>
      <RowGroup rows={6} tall bone={bone} />
    </div>
  );
}

export function RouteSkeleton() {
  const { pathname } = useLocation();
  return matchPath(HISTORY_PATH, pathname) ? <HistorySkeleton /> : <OverviewSkeleton />;
}

export function AppShellSkeleton() {
  const bone = boneDrawer();
  return (
    <div className="app-layout">
      <main className="page-container">
        <header className="app-bar skeleton-app-bar" aria-hidden="true">
          {bone(36, 36, 18)}
          <div className="skeleton-row__text">
            {bone(170, 18, 8)}
            {bone(110, 12, 6)}
          </div>
          <span className="skeleton-row__gap" />
          {bone(48, 48, 24)}
        </header>
        <OverviewSkeleton />
      </main>
      <div className="bottom-nav" aria-hidden="true">
        {NAV_ITEMS.map(({ to }) => (
          <span className="bottom-nav__item" key={to}>
            {bone(56, 32, 16)}
          </span>
        ))}
      </div>
    </div>
  );
}
