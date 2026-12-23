// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router';
import { RecordFab } from './RecordFab';

afterEach(cleanup);

function Nav() {
  const navigate = useNavigate();
  return (
    <>
      <button onClick={() => navigate('/reports')}>go-reports</button>
      <button onClick={() => navigate(-1)}>go-back</button>
    </>
  );
}

function setup(path = '/') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Nav />
      <RecordFab />
    </MemoryRouter>,
  );
}

function setupOpen() {
  setup();
  fireEvent.click(screen.getByRole('button', { name: 'Record' }));
}

const fab = () => document.getElementById('record-fab');
const scrim = () => document.querySelector('.record-scrim');

describe('RecordFab', () => {
  it.each(['/', '/history', '/history/'])('shows a closed Record button on %s', (path) => {
    setup(path);
    const button = screen.getByRole('button', { name: 'Record' });
    expect(button.getAttribute('aria-haspopup')).toBe('menu');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(scrim()).toBeNull();
  });

  it.each(['/add', '/withdraw', '/transfer', '/reports', '/more', '/history/x'])('stays hidden on %s', (path) => {
    setup(path);
    expect(fab()).toBeNull();
  });

  it('opens a menu to each kind of entry and focuses the first item', () => {
    setupOpen();
    expect(screen.getByRole('menu', { name: 'Record' })).toBeTruthy();
    const items = screen.getAllByRole('menuitem');
    expect(items.map((item) => [item.textContent, item.getAttribute('href')])).toEqual([
      ['Money in', '/record?type=in'],
      ['Money out', '/record?type=out'],
      ['Transfer', '/record?type=transfer'],
    ]);
    expect(document.activeElement).toBe(items[0]);
  });

  it('says it is open and covers the page while the menu shows', () => {
    setupOpen();
    expect(fab()?.getAttribute('aria-expanded')).toBe('true');
    expect(scrim()).not.toBeNull();
  });

  it.each([
    ['the close button', () => fireEvent.click(screen.getByRole('button', { name: 'Close record menu' }))],
    ['the scrim', () => fireEvent.click(scrim()!)],
    ['Escape', () => fireEvent.keyDown(document, { key: 'Escape' })],
  ])('closes from %s and returns focus to the button', (_how, dismiss) => {
    setupOpen();
    dismiss();
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(fab());
    expect(fab()?.getAttribute('aria-label')).toBe('Record');
  });

  it('stays closed after leaving the page and coming back', () => {
    setupOpen();
    fireEvent.click(screen.getByText('go-reports'));
    expect(screen.queryByRole('button', { name: 'Record' })).toBeNull();
    fireEvent.click(screen.getByText('go-back'));
    expect(screen.getByRole('button', { name: 'Record' })).toBeTruthy();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('closes when focus leaves the menu', () => {
    setupOpen();
    act(() => screen.getByText('go-back').focus());
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('choosing an item leaves the menu closed', () => {
    setupOpen();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Money out' }));
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
