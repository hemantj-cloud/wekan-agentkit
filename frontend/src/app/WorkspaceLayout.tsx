import { Suspense, useEffect, useRef } from 'react';
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { FolderKanban, Home as HomeIcon, LayoutGrid, LifeBuoy, LogOut, PanelLeftClose, PanelLeftOpen, Plus, Receipt, Settings as SettingsIcon, Users } from 'lucide-react';
import { useMedia, useUiPref } from '../v34/ui';
import { useAuth } from '../auth/AuthProvider';
import { WorkspaceProvider, useWorkspace } from './WorkspaceContext';

const nav = [
  { to: '/home', label: 'Home', icon: HomeIcon, match: ['/home'] },
  { to: '/clients', label: 'Clients', icon: Users, match: ['/clients'] },
  { to: '/projects', label: 'Projects', icon: FolderKanban, match: ['/projects', '/solutions'] },
  { to: '/templates', label: 'Templates', icon: LayoutGrid, match: ['/templates'] },
  { to: '/billing', label: 'Billing', icon: Receipt, match: ['/billing'] },
] as const;
/** v34's footer links (M39). */
const foot = [
  { to: '/settings', label: 'Settings', icon: SettingsIcon, match: ['/settings', '/account'] },
  { to: '/help', label: 'Help & support', icon: LifeBuoy, match: ['/help'] },
] as const;

/** Signed-in area: sign-in guard, the workspace sidebar and the page. */
export function WorkspaceLayout({ sections, bare }: { sections: string[]; bare?: boolean }) {
  const { me, loading } = useAuth();
  if (loading) return <main className="page-loading" id="main" aria-busy="true">Loading…</main>;
  if (!me?.user) return <Navigate to="/" replace/>;
  if (!me.workspace) return <Navigate to="/start" replace/>;
  return <WorkspaceProvider>{bare ? <Suspense fallback={<main className="page-loading" id="main" aria-busy="true">Loading…</main>}><Outlet/></Suspense> : <Frame sections={sections}/>}</WorkspaceProvider>;
}

function Frame({ sections }: { sections: string[] }) {
  const { me, logout } = useAuth();
  const navigate = useNavigate();
  const { data, error, reload } = useWorkspace();
  const { pathname } = useLocation();
  useRouteFocus(pathname);
  const name = data?.state.name ?? me?.workspace?.name ?? '';
  const owner = data?.owner ?? me?.workspace?.owner ?? '';
  const ready = (path: string) => sections.includes(path);
  // v34 (M39): the sidebar collapses to an icon rail; the choice is remembered separately inside projects and elsewhere.
  const inProject = /^\/projects\/(?!new)[^/]+/.test(pathname);
  const phone = useMedia('(max-width: 880px)');
  const tablet = useMedia('(max-width: 1100px)');
  const [projectPref, setProjectPref] = useUiPref<'rail' | 'full'>('nav-in-project');
  const [elsewherePref, setElsewherePref] = useUiPref<'rail' | 'full'>('nav');
  const chosen = inProject ? projectPref : elsewherePref;
  const rail = !phone && (chosen ? chosen === 'rail' : inProject || tablet);
  const toggleRail = () => (inProject ? setProjectPref : setElsewherePref)(rail ? 'full' : 'rail');
  const tip = (text: string) => rail ? { 'aria-label': text, title: text } : {};
  const item = (n: typeof nav[number] | typeof foot[number]) => { const Icon = n.icon; const active = n.match.some(m => pathname.startsWith(m)); return <li key={n.to}>
    <NavLink to={n.to} aria-current={active ? 'page' : undefined} {...tip(n.label)}><Icon size={17} aria-hidden="true"/><span className="side-label">{n.label}</span></NavLink></li>; };
  return <div className={'shell' + (rail ? ' rail' : '')}>
    <aside className="sidebar" id="workspace-nav">
      {ready('/projects') && <NavLink className="btn-primary side-new" to="/projects/new" end {...tip('New project')}><Plus size={16} aria-hidden="true"/><span className="side-label">New project</span></NavLink>}
      <nav aria-label="Workspace"><ul>{nav.filter(n => ready(n.to)).map(item)}</ul></nav>
      <div className="side-foot">
        <nav aria-label="Settings and help"><ul>{foot.filter(n => ready(n.to)).map(item)}</ul></nav>
        {ready('/settings') ? <NavLink className="ws-name" to="/settings/profile" {...tip(name + ' · settings')} title={rail ? name + ' · settings' : name}><span className="ws-avatar" aria-hidden="true">{name.charAt(0).toUpperCase()}</span><span className="side-label"><strong>{name}</strong><small>{owner || me?.user?.email}</small></span>{!rail && <span className="sr-only"> · settings</span>}</NavLink>
          : <div className="ws-name" title={name}><span className="ws-avatar" aria-hidden="true">{name.charAt(0).toUpperCase()}</span><span className="side-label"><strong>{name}</strong><small>{owner || me?.user?.email}</small></span></div>}
        <button className="btn-link sm sidebar-signout" aria-label="Sign out" title={rail ? 'Sign out' : undefined} onClick={async () => { await logout(); navigate('/', { replace: true }); }}><LogOut size={14} aria-hidden="true"/><span className="side-label">Sign out</span></button>
        {!phone && <button type="button" className="rail-toggle" aria-controls="workspace-nav" aria-expanded={!rail} onClick={toggleRail} aria-label={rail ? 'Expand navigation' : 'Collapse navigation'} title={rail ? 'Expand navigation' : 'Collapse navigation'}>
          {rail ? <PanelLeftOpen size={17} aria-hidden="true"/> : <PanelLeftClose size={17} aria-hidden="true"/>}<span className="side-label">Collapse</span></button>}
      </div>
    </aside>
    <main className="content" id="main" tabIndex={-1}>
      {error ? <section className="page"><h1>We couldn’t load your workspace</h1><p className="lede">{error}</p><button className="btn-primary" onClick={reload}>Try again</button></section>
        : !data ? <section className="page" aria-busy="true"><p className="muted">Loading your workspace…</p></section>
        : <Suspense fallback={<section className="page" aria-busy="true"><p className="muted">Loading…</p></section>}><Outlet/></Suspense>}
    </main>
  </div>;
}

/**
 * After in-app navigation, moves focus to the new page's heading (the stage heading inside a solution) so screen-reader
 * and keyboard users start at the content, not at the link they clicked. Not on first load.
 */
function useRouteFocus(pathname: string) {
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    // Pages that load data render their heading late (seconds on a slow connection), so keep looking for up to 5 s.
    // If the user moves focus themselves in the meantime, leave it where they put it.
    // The previous page's heading can still be in the DOM (hidden by Suspense) on the first frames, where focus() silently
    // fails, so keep going until focus really sits on a connected heading and the page has stopped loading.
    const until = performance.now() + 5000;
    const start = document.activeElement;
    let placed: HTMLElement | null = null;
    let frame = 0;
    const go = () => {
      const active = document.activeElement;
      if (active !== start && active !== document.body && !(placed && placed.contains(active))) return;
      const target = document.querySelector<HTMLElement>('.sol-main h2') ?? document.querySelector<HTMLElement>('main h1');
      if (target && !target.contains(active)) {
        if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
        target.focus({ preventScroll: true });
      }
      if (target && target.contains(document.activeElement)) placed = target;
      const settled = placed?.isConnected && placed.contains(document.activeElement) && !document.querySelector('main [aria-busy="true"]');
      if (!settled && performance.now() < until) frame = requestAnimationFrame(go);
    };
    frame = requestAnimationFrame(go);
    return () => cancelAnimationFrame(frame);
  }, [pathname]);
}
