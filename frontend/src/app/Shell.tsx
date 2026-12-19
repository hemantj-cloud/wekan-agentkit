import { useSyncExternalStore, type MouseEvent, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Brand, WeKanMark } from '../screens/Brand';
import { PRODUCT_NAME } from '../brand';
import { useAuth } from '../auth/AuthProvider';

function useOnline() {
  return useSyncExternalStore(fn => { addEventListener('online', fn); addEventListener('offline', fn); return () => { removeEventListener('online', fn); removeEventListener('offline', fn); }; }, () => navigator.onLine);
}

/** Focuses the page's <main>, including loading and error states that don't set tabIndex themselves. */
function skipToMain(e: MouseEvent) {
  e.preventDefault();
  const main = document.getElementById('main');
  if (!main) return;
  if (!main.hasAttribute('tabindex')) main.tabIndex = -1;
  main.focus();
}

/** A project page, where the project bar takes the top bar's place. */
export const inProject = (pathname: string) => /^\/projects\/(?!new(\/|$))[^/]+/.test(pathname);

/** Top bar shared by every page except projects, which have their own bar. Flows render their progress into #topbar-slot. */
export function Shell({ children, publicPage }: { children: ReactNode; publicPage?: boolean }) {
  const online = useOnline();
  const { me } = useAuth();
  const { pathname } = useLocation();
  const draftOpen = Boolean(me?.workspace && me.openDraft && !me.openDraft.empty);
  const home = me?.workspace ? '/home' : '/';
  return <>
    <a className="skip" href="#main" onClick={skipToMain}>Skip to content</a>
    {!(!publicPage && inProject(pathname)) && <header className="topbar">
      <Link className="wordmark" to={publicPage ? '/' : home} aria-label={PRODUCT_NAME}><WeKanMark/><Brand height={30}/></Link>
      <div className="topbar-slot" id="topbar-slot"/>
      <span className="spacer"/>
      {!publicPage && draftOpen && !pathname.startsWith('/start') && pathname !== '/' && <Link className="btn-link sm" to="/start">Resume onboarding</Link>}
    </header>}
    {!online && <p className="banner offline" role="status">You’re offline. Changes will save when you reconnect; reading homepages needs a connection.</p>}
    {children}
  </>;
}
