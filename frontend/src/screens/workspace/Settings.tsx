import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { LogOut, Trash2 } from 'lucide-react';
import { illustrative, type AgencyFocus, type Developers, type Settings as SettingsT } from '@agentkit/domain';
import { useAuth } from '../../auth/AuthProvider';
import { useWorkspace } from '../../app/WorkspaceContext';
import { deleteWorkspace, patchWorkspace } from '../../api/workspace';
import { Dialog, Flash, useFlash } from '../ui';
import { PRODUCT_NAME } from '../../brand';

/**
 * v34 Settings (M39). Five tabs: Team waits for members and roles (Q-V6) and Notifications isn't at launch (D29).
 * Everything saves to the server (`PATCH /api/workspace`); nothing here sends email or invitations.
 */
const tabs = [
  { id: 'profile', label: 'Profile' }, { id: 'agency', label: 'Agency' }, { id: 'branding', label: 'Branding' },
  { id: 'commercial', label: 'Commercial defaults' }, { id: 'security', label: 'Security' },
] as const;

const focusLabel: Record<AgencyFocus, string> = { web: 'Websites', marketing: 'Marketing', ecommerce: 'E-commerce', software: 'Software', automation: 'Automation' };
const devLabel: Record<Developers, string> = { yes: 'Yes, we build ourselves', some: 'Some, with guidance', no: 'No developers' };

export function Settings() {
  const { tab } = useParams();
  const { data, accept } = useWorkspace();
  const { refresh } = useAuth();
  const [flash, setFlash] = useFlash();
  const [error, setError] = useState('');
  if (!tabs.some(x => x.id === tab)) return <Navigate to="/settings/profile" replace/>;
  const ws = data!;
  const save = async (body: Parameters<typeof patchWorkspace>[0]) => {
    try { accept(await patchWorkspace(body)); refresh(); setError(''); setFlash('Saved.'); return true; }
    catch (e) { setError((e as Error).message); return false; }
  };
  const settings = ws.state.settings ?? {};
  const setS = (patch: Partial<SettingsT>) => save({ settings: { ...strip(settings), ...patch } });
  return <section className="page settings">
    <div className="page-head"><div><h1>Settings</h1></div></div>
    <div className="settings-body">
      <nav className="settings-nav" aria-label="Settings"><ul>{tabs.map(x => <li key={x.id}><Link to={'/settings/' + x.id} aria-current={tab === x.id ? 'page' : undefined}>{x.label}</Link></li>)}</ul></nav>
      <div className="settings-main">
        <Flash message={flash}/>
        {error && <p className="field-error" role="alert">{error}</p>}
        {tab === 'profile' && <Profile save={save}/>}
        {tab === 'agency' && <Agency save={save}/>}
        {tab === 'branding' && <>
          <h2>Branding</h2>
          <TextField label="Name on proposals" value={settings.logoText} placeholder={ws.state.name} max={60} onSave={v => setS({ logoText: v })}/>
          <label className="mini-field"><span>Brand colour</span><input type="color" value={settings.brandColor ?? '#e8542f'} onChange={e => setS({ brandColor: e.target.value })}/></label>
          <p className="fine">The name appears on the solution brief and the interactive-experience page (D28). Client demos keep the client’s own branding. The colour is saved for agency-branded assets; nothing uses it yet.</p>
        </>}
        {tab === 'commercial' && <>
          <h2>Commercial defaults</h2>
          <p className="muted">New estimates start from these. Existing projects keep their own figures.</p>
          <NumField label="Your hourly rate" prefix="$" value={settings.rate} placeholder={String(illustrative.rate)} onSave={n => setS({ rate: n })}/>
          <NumField label="Target setup margin" suffix="%" value={settings.setupMargin} placeholder={String(illustrative.setupMargin)} max={95} onSave={n => setS({ setupMargin: n })}/>
          <NumField label="Target monthly margin" suffix="%" value={settings.monthlyMargin} placeholder={String(illustrative.monthlyMargin)} max={95} onSave={n => setS({ monthlyMargin: n })}/>
          <NumField label="Proposals valid for" suffix="days" value={settings.validDays} placeholder="30" min={1} max={365} onSave={n => setS({ validDays: n })}/>
          <p className="fine">Blank fields use the illustrative defaults. Hosting and AI usage are billed by {PRODUCT_NAME} at its own rates, which aren’t editable here.</p>
        </>}
        {tab === 'security' && <>
          <h2>Security</h2>
          <dl className="facts">
            <div><dt>Sign-in</dt><dd>Google sign-in. {PRODUCT_NAME} never sees your Google password.</dd></div>
            <div><dt>Sessions</dt><dd>Kept on the server in an HTTP-only cookie; signing out ends the session.</dd></div>
            <div><dt>Client credentials</dt><dd>Never stored here. Clients authorize each system through its own sign-in; connections are simulated until live hosting is connected.</dd></div>
            <div><dt>Your data</dt><dd>Stored by {PRODUCT_NAME} and visible only to your Google account. One owner per workspace; team members come later.</dd></div>
          </dl>
        </>}
      </div>
    </div>
  </section>;
}

/** Settings with blanks removed, so saving one field doesn't send empty strings for the others. */
const strip = (s: SettingsT): SettingsT => {
  const { notify: _n, team: _t, ...rest } = s;
  return Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined && v !== '')) as SettingsT;
};

function TextField({ label, value, placeholder, max, onSave }: { label: string; value?: string; placeholder: string; max: number; onSave: (v: string | undefined) => void }) {
  return <label className="mini-field"><span>{label}</span>
    <input defaultValue={value ?? ''} maxLength={max} placeholder={placeholder} onBlur={e => { const v = e.target.value.trim(); if (v !== (value ?? '')) onSave(v || undefined); }}/></label>;
}

function NumField({ label, value, placeholder, prefix, suffix, min = 0, max = 100000, onSave }: { label: string; value?: number; placeholder: string; prefix?: string; suffix?: string; min?: number; max?: number; onSave: (n: number | undefined) => void }) {
  return <label className="mini-field num"><span>{label}</span><span className="num-input">{prefix && <span className="affix">{prefix}</span>}
    <input inputMode="decimal" defaultValue={value ?? ''} placeholder={placeholder} onBlur={e => {
      const v = e.target.value.trim();
      if (v !== '' && !Number.isFinite(Number(v))) { e.target.value = String(value ?? ''); return; }
      const n = v === '' ? undefined : Math.min(max, Math.max(min, Math.round(Number(v))));
      if (n !== undefined) e.target.value = String(n);
      if (n !== value) onSave(n);
    }}/>
    {suffix && <span className="affix">{suffix}</span>}</span></label>;
}

type Save = (body: Parameters<typeof patchWorkspace>[0]) => Promise<boolean>;

function Profile({ save }: { save: Save }) {
  const { me, logout, refresh } = useAuth();
  const { data } = useWorkspace();
  const navigate = useNavigate();
  const ws = data!;
  const [owner, setOwner] = useState(ws.owner);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [busy, setBusy] = useState(false);
  const user = me?.user;
  async function remove() {
    setBusy(true);
    try { await deleteWorkspace(confirm); await refresh(); navigate('/', { replace: true }); }
    catch (err) { setDeleteError((err as Error).message); setBusy(false); }
  }
  return <>
    <h2>Profile</h2>
    <form className="account-form" onSubmit={(e: FormEvent) => { e.preventDefault(); save({ owner: owner.trim() }); }} noValidate>
      <label className="mini-field"><span>Your name</span><input value={owner} maxLength={120} onChange={e => setOwner(e.target.value)}/></label>
      <div className="actions"><button className="btn-primary">Save</button></div>
    </form>
    {user && <div className="account-user">
      {user.picture ? <img src={user.picture} alt="" width={40} height={40} referrerPolicy="no-referrer"/> : <span className="ws-avatar" aria-hidden="true">{(user.name || user.email)[0]?.toUpperCase()}</span>}
      <dl className="facts"><div><dt>Google account</dt><dd>{user.name ? user.name + ' · ' : ''}{user.email}</dd></div></dl>
      <button className="btn-ghost sm" onClick={async () => { await logout(); navigate('/', { replace: true }); }}><LogOut size={14}/> Sign out</button>
    </div>}
    <h3 className="section-title">Data</h3>
    <p className="muted">Your workspace is stored by {PRODUCT_NAME} and is only visible to your Google account. <Link className="btn-link sm" to="/clients">Import or export clients</Link></p>
    <h3 className="section-title danger-title">Delete workspace</h3>
    <p className="muted">Removes {ws.state.name}, its {ws.state.clients.length} client{ws.state.clients.length === 1 ? '' : 's'}, projects, releases and expenses. Your Google sign-in stays, so you can start again. This can’t be undone.</p>
    <button className="btn-danger" onClick={() => { setConfirm(''); setDeleteError(''); setConfirmOpen(true); }}><Trash2 size={14}/> Delete workspace</button>
    <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)} title={'Delete ' + ws.state.name + '?'}>
      <p className="muted">Everything in this workspace is deleted. Type <strong>{ws.state.name}</strong> to confirm.</p>
      <label className="mini-field"><span>Workspace name</span><input value={confirm} onChange={e => { setConfirm(e.target.value); setDeleteError(''); }} autoComplete="off"/></label>
      {deleteError && <p className="field-error" role="alert">{deleteError}</p>}
      <div className="actions"><button className="btn-danger" disabled={busy || confirm.trim() !== ws.state.name.trim()} onClick={remove}>Delete everything</button><button className="btn-ghost" autoFocus onClick={() => setConfirmOpen(false)}>Keep it</button></div>
    </Dialog>
  </>;
}

function Agency({ save }: { save: Save }) {
  const { data } = useWorkspace();
  const ws = data!;
  const [name, setName] = useState(ws.state.name);
  const [site, setSite] = useState(ws.state.settings?.website ?? '');
  const [focus, setFocus] = useState<AgencyFocus | ''>(ws.state.agency.focus ?? '');
  const [developers, setDevelopers] = useState<Developers | ''>(ws.state.agency.developers ?? '');
  const field = (label: ReactNode, input: ReactNode) => <label className="mini-field"><span>{label}</span>{input}</label>;
  return <>
    <h2>Agency</h2>
    <form className="account-form" noValidate onSubmit={(e: FormEvent) => {
      e.preventDefault();
      if (!name.trim()) return;
      save({ name: name.trim(), agency: { ...(focus ? { focus } : {}), ...(developers ? { developers } : {}) }, settings: { ...strip(ws.state.settings ?? {}), website: site.trim() || undefined } });
    }}>
      {field('Agency name', <input value={name} maxLength={120} onChange={e => setName(e.target.value)}/>)}
      {field(<>Website <small>Optional</small></>, <input value={site} maxLength={200} inputMode="url" onChange={e => setSite(e.target.value)}/>)}
      {field(<>What the agency mostly does <small>Optional</small></>, <select value={focus} onChange={e => setFocus(e.target.value as AgencyFocus | '')}><option value="">Not set</option>{(Object.keys(focusLabel) as AgencyFocus[]).map(k => <option key={k} value={k}>{focusLabel[k]}</option>)}</select>)}
      {field(<>Developers on the team <small>Sets the recommended way to build in Economics</small></>, <select value={developers} onChange={e => setDevelopers(e.target.value as Developers | '')}><option value="">Not set</option>{(Object.keys(devLabel) as Developers[]).map(k => <option key={k} value={k}>{devLabel[k]}</option>)}</select>)}
      <div className="actions"><button className="btn-primary" disabled={!name.trim()}>Save</button></div>
    </form>
  </>;
}
