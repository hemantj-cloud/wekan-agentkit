import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Home as HomeIcon, LayoutGrid, LogOut, Receipt, Users } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { WorkspaceProvider, useWorkspace } from './WorkspaceContext';

const nav = [
  { to: '/home', label: 'Home', icon: HomeIcon, match: ['/home', '/account'] },
  { to: '/clients', label: 'Clients', icon: Users, match: ['/clients', '/solutions'] },
  { to: '/templates', label: 'Templates', icon: LayoutGrid, match: ['/templates'] },
  { to: '/billing', label: 'Billing', icon: Receipt, match: ['/billing'] },
] as const;

/** Signed-in area: sign-in guard, the workspace sidebar and the page. */
export function WorkspaceLayout({ sections, bare }: { sections: string[]; bare?: boolean }) {
  const { me, loading } = useAuth();
  if (loading) return <main className="page-loading" id="main" aria-busy="true">Loading…</main>;
  if (!me?.user) return <Navigate to="/" replace/>;
  if (!me.workspace) return <Navigate to="/start" replace/>;
  return <WorkspaceProvider>{bare ? <Outlet/> : <Frame sections={sections}/>}</WorkspaceProvider>;
}

function Frame({ sections }: { sections: string[] }) {
  const { me, logout } = useAuth();
  const navigate = useNavigate();
  const { data, error, reload } = useWorkspace();
  const { pathname } = useLocation();
  const name = data?.state.name ?? me?.workspace?.name ?? '';
  const owner = data?.owner ?? me?.workspace?.owner ?? '';
  const ready = (path: string) => sections.includes(path);
  const head = <span className="ws-avatar" aria-hidden="true">{name.charAt(0).toUpperCase()}</span>;
  const label = <span><strong>{name}</strong><small>{owner || me?.user?.email}</small></span>;
  return <div className="shell">
    <aside className="sidebar">
      {ready('/account') ? <NavLink className="ws-name" to="/account" title={name} aria-label={name + ' · account'}>{head}{label}</NavLink> : <div className="ws-name" title={name}>{head}{label}</div>}
      <nav aria-label="Workspace"><ul>{nav.filter(n => ready(n.to)).map(n => { const Icon = n.icon; const active = n.match.some(m => pathname.startsWith(m)); return <li key={n.to}>
        <NavLink to={n.to} aria-current={active ? 'page' : undefined}><Icon size={17} aria-hidden="true"/>{n.label}</NavLink></li>; })}</ul></nav>
      <button className="btn-link sm sidebar-signout" aria-label="Sign out" onClick={async () => { await logout(); navigate('/', { replace: true }); }}><LogOut size={14} aria-hidden="true"/><span>Sign out</span></button>
    </aside>
    <main className="content" id="main" tabIndex={-1}>
      {error ? <section className="page"><h1>We couldn’t load your workspace</h1><p className="lede">{error}</p><button className="btn-primary" onClick={reload}>Try again</button></section>
        : !data ? <section className="page" aria-busy="true"><p className="muted">Loading your workspace…</p></section>
        : <Outlet/>}
    </main>
  </div>;
}
