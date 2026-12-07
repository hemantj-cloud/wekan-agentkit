// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { useEffect } from 'react';

vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ me: { user: null, workspace: null, openDraft: null } }) }));
const { Shell } = await import('../Shell');
const { StatusProvider, useStatus, STATUS_MS } = await import('../status');
const { RouteErrorBoundary } = await import('../ErrorBoundary');

afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('app shell (M00 audit)', () => {
  test('offline banner appears on the offline event and goes on reconnect', () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    render(<MemoryRouter><Shell><main id="main">page</main></Shell></MemoryRouter>);
    expect(screen.queryByText(/You’re offline/)).toBeNull();
    online.mockReturnValue(false);
    act(() => { window.dispatchEvent(new Event('offline')); });
    expect(screen.getByRole('status').textContent).toMatch(/You’re offline/);
    online.mockReturnValue(true);
    act(() => { window.dispatchEvent(new Event('online')); });
    expect(screen.queryByText(/You’re offline/)).toBeNull();
  });

  test('skip link focuses <main> even when the page did not make it focusable', () => {
    render(<MemoryRouter><Shell><main id="main" aria-busy="true">Loading…</main></Shell></MemoryRouter>);
    fireEvent.click(screen.getByText('Skip to content'));
    expect(document.activeElement?.id).toBe('main');
  });

  function Say({ text }: { text: string }) { const status = useStatus(); useEffect(() => status(text), [status, text]); return null; }

  test('status banner hides itself after 7 s', () => {
    vi.useFakeTimers();
    render(<StatusProvider><Say text="Client saved."/></StatusProvider>);
    expect(screen.getByRole('status').textContent).toContain('Client saved.');
    act(() => { vi.advanceTimersByTime(STATUS_MS - 10); });
    expect(screen.queryByRole('status')).not.toBeNull();
    act(() => { vi.advanceTimersByTime(20); });
    expect(screen.queryByRole('status')).toBeNull();
  });

  test('status banner stays while hovered or focused and restarts the countdown after', () => {
    vi.useFakeTimers();
    render(<StatusProvider><Say text="Client saved."/></StatusProvider>);
    const banner = screen.getByRole('status');
    fireEvent.mouseEnter(banner);
    act(() => { vi.advanceTimersByTime(STATUS_MS * 3); });
    expect(screen.queryByRole('status')).not.toBeNull();
    fireEvent.focus(screen.getByRole('button', { name: 'Dismiss' }));
    fireEvent.mouseLeave(banner);
    act(() => { vi.advanceTimersByTime(STATUS_MS * 2); });
    expect(screen.queryByRole('status')).not.toBeNull();
    fireEvent.blur(screen.getByRole('button', { name: 'Dismiss' }));
    act(() => { vi.advanceTimersByTime(STATUS_MS + 10); });
    expect(screen.queryByRole('status')).toBeNull();
  });

  test('status banner can be dismissed', () => {
    render(<StatusProvider><Say text="Done."/></StatusProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('status')).toBeNull();
  });

  test('error boundary shows a recovery page and clears when the route changes', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    function Broken(): JSX.Element { throw new Error('boom'); }
    render(<MemoryRouter initialEntries={['/broken']}><Link to="/fine">elsewhere</Link><RouteErrorBoundary><Routes>
      <Route path="/broken" element={<Broken/>}/>
      <Route path="/fine" element={<main id="main"><h1>Fine page</h1></main>}/>
    </Routes></RouteErrorBoundary></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'Something went wrong on this page' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reload' })).toBeTruthy();
    fireEvent.click(screen.getByText('elsewhere'));
    expect(screen.getByRole('heading', { name: 'Fine page' })).toBeTruthy();
    quiet.mockRestore();
  });
});
