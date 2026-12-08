import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, Trash2 } from 'lucide-react';
import type { AgencyFocus, Developers } from '@agentkit/domain';
import { useAuth } from '../../auth/AuthProvider';
import { useWorkspace } from '../../app/WorkspaceContext';
import { deleteWorkspace, patchWorkspace } from '../../api/workspace';
import { Dialog, Flash, useFlash } from '../ui';
import { PRODUCT_NAME } from '../../brand';

const focusLabel: Record<AgencyFocus, string> = { web: 'Websites', marketing: 'Marketing', ecommerce: 'E-commerce', software: 'Software', automation: 'Automation' };
const devLabel: Record<Developers, string> = { yes: 'Yes, we build ourselves', some: 'Some, with guidance', no: 'No developers' };

export function Account() {
  const { me, logout, refresh } = useAuth();
  const { data, accept } = useWorkspace();
  const navigate = useNavigate();
  const ws = data!;
  const [name, setName] = useState(ws.state.name);
  const [owner, setOwner] = useState(ws.owner);
  const [focus, setFocus] = useState<AgencyFocus | ''>(ws.state.agency.focus ?? '');
  const [developers, setDevelopers] = useState<Developers | ''>(ws.state.agency.developers ?? '');
  const [flash, setFlash] = useFlash();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const user = me?.user;
  async function save(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError('Enter the agency name.');
    setBusy(true);
    try {
      const r = await patchWorkspace({ name: name.trim(), owner: owner.trim(), agency: { ...(focus ? { focus } : {}), ...(developers ? { developers } : {}) } });
      accept(r); refresh(); setError(''); setFlash('Saved.');
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  async function remove() {
    setBusy(true);
    try { await deleteWorkspace(confirm); await refresh(); navigate('/', { replace: true }); }
    catch (err) { setDeleteError((err as Error).message); setBusy(false); }
  }
  return <section className="page narrow account">
    <h1>Workspace</h1>
    <form className="account-form" onSubmit={save} noValidate>
      <label className="mini-field"><span>Agency name</span><input value={name} maxLength={120} onChange={e => { setName(e.target.value); setError(''); }}/></label>
      <label className="mini-field"><span>Owner’s name</span><input value={owner} maxLength={120} onChange={e => setOwner(e.target.value)}/></label>
      <label className="mini-field"><span>What the agency mostly does <small>Optional</small></span><select value={focus} onChange={e => setFocus(e.target.value as AgencyFocus | '')}><option value="">Not set</option>{(Object.keys(focusLabel) as AgencyFocus[]).map(k => <option key={k} value={k}>{focusLabel[k]}</option>)}</select></label>
      <label className="mini-field"><span>Developers on the team <small>Sets the recommended way to build in Economics</small></span><select value={developers} onChange={e => setDevelopers(e.target.value as Developers | '')}><option value="">Not set</option>{(Object.keys(devLabel) as Developers[]).map(k => <option key={k} value={k}>{devLabel[k]}</option>)}</select></label>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="actions"><button className="btn-primary" disabled={busy || !name.trim()}>Save</button></div>
    </form>
    <Flash message={flash}/>
    <h2 className="section-title">Sign-in</h2>
    {user && <div className="account-user">
      {user.picture ? <img src={user.picture} alt="" width={40} height={40} referrerPolicy="no-referrer"/> : <span className="ws-avatar" aria-hidden="true">{(user.name || user.email)[0]?.toUpperCase()}</span>}
      <dl className="facts"><div><dt>Google account</dt><dd>{user.name ? user.name + ' · ' : ''}{user.email}</dd></div></dl>
      <button className="btn-ghost sm" onClick={async () => { await logout(); navigate('/', { replace: true }); }}><LogOut size={14}/> Sign out</button>
    </div>}
    <h2 className="section-title">Data</h2>
    <p className="muted">Your workspace is stored by {PRODUCT_NAME} and is only visible to your Google account. <Link className="btn-link sm" to="/clients">Import or export clients</Link></p>
    <h2 className="section-title danger-title">Delete workspace</h2>
    <p className="muted">Removes {ws.state.name}, its {ws.state.clients.length} client{ws.state.clients.length === 1 ? '' : 's'}, solutions, releases and expenses. Your Google sign-in stays, so you can start again. This can’t be undone.</p>
    <button className="btn-danger" onClick={() => { setConfirm(''); setDeleteError(''); setConfirmOpen(true); }}><Trash2 size={14}/> Delete workspace</button>
    <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)} title={'Delete ' + ws.state.name + '?'}>
      <p className="muted">Everything in this workspace is deleted. Type <strong>{ws.state.name}</strong> to confirm.</p>
      <label className="mini-field"><span>Workspace name</span><input value={confirm} onChange={e => { setConfirm(e.target.value); setDeleteError(''); }} autoComplete="off"/></label>
      {deleteError && <p className="field-error" role="alert">{deleteError}</p>}
      <div className="actions"><button className="btn-danger" disabled={busy || confirm.trim() !== ws.state.name.trim()} onClick={remove}>Delete everything</button><button className="btn-ghost" autoFocus onClick={() => setConfirmOpen(false)}>Keep it</button></div>
    </Dialog>
  </section>;
}
