import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { templateById, stageLabel, type Workspace } from '@agentkit/domain';
import { api } from '../api/client';
import { useAuth } from '../auth/AuthProvider';

type WorkspaceDTO = Workspace & { id: string; owner: string };

/** Minimal signed-in landing until the full workspace screens are ported: what was saved, from the database. */
export function Landing() {
  const { me, loading, logout } = useAuth();
  const navigate = useNavigate();
  const [ws, setWs] = useState<WorkspaceDTO>();
  const [error, setError] = useState('');
  useEffect(() => {
    if (!me?.workspace) return;
    api<{ workspace: WorkspaceDTO }>('/workspace').then(r => setWs(r.workspace)).catch(e => setError((e as Error).message));
  }, [me?.workspace?.id]);
  if (loading) return <main className="page-loading" id="main">Loading…</main>;
  if (!me?.user) return <Navigate to="/" replace/>;
  if (!me.workspace) return <Navigate to="/start" replace/>;
  return <main className="page" id="main" tabIndex={-1}>
    <p className="eyebrow">{me.workspace.name}</p>
    <h1>Your workspace is saved</h1>
    <p className="lede">Signed in as {me.user.email}. Everything below is stored in your account.</p>
    {error && <p className="field-error" role="alert">{error}</p>}
    {!ws && !error && <p className="muted" aria-busy="true">Loading your clients…</p>}
    {ws && ws.work.length > 0 && <><h2 className="section-title">Solutions</h2><ul className="landing-list">{ws.work.map(w => {
      const t = templateById(w.templateId);
      const c = ws.clients.find(x => x.id === w.clientId);
      return <li key={w.id}><span><strong>{c?.name}</strong> · {t?.name}</span><span className="muted">{stageLabel[w.stage]}</span></li>;
    })}</ul></>}
    {ws && ws.clients.length > 0 && ws.work.length === 0 && <ul className="landing-list">{ws.clients.map(c => <li key={c.id}><strong>{c.name}</strong><span className="muted">{c.website}</span></li>)}</ul>}
    <div className="actions">
      <Link className="btn-primary" to="/?new">Add another client <ArrowRight size={16}/></Link>
      <button className="btn-ghost" onClick={async () => { await logout(); navigate('/'); }}>Sign out</button>
    </div>
  </main>;
}
