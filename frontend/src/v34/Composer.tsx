import { useEffect, useRef, useState, type FormEvent } from 'react';
import { FileText, Link2, Paperclip, PenLine, X } from 'lucide-react';
import { intakeLimits, type Client, type ClientFile } from '@agentkit/domain';
import { api } from '../api/client';
import { DocumentError, formats, readDocument } from './readDocument';
import { sensitive, total, warning } from './Context';

export type Added = { text?: string; link?: string; file?: string };
type Item = { kind: 'note'; index: number; label: string } | { kind: 'file' | 'link'; label: string };

const looksLikeLink = (x: string) => /^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(x.trim());
const noteLines = (c: Client) => c.note.split('\n').map(x => x.trim()).filter(Boolean);
const FLASH_MS = 4000;

/**
 * What the owner knows that the website doesn't say (v39 §4.2): one box for a note, a file or a public link, and the things
 * already added as chips. `add` applies the change and returns the one line that says what it changed.
 */
export function Composer({ client: c, add, edit, disabled, id = 'composer', fill }: { client: Client; add: (patch: Partial<Client>, added: Added) => string; edit: (patch: Partial<Client>) => void; disabled?: boolean; id?: string; fill?: { text: string; n: number } }) {
  const [text, setText] = useState('');
  const [linkMode, setLinkMode] = useState(false);
  const [staged, setStaged] = useState<ClientFile>();
  const [reading, setReading] = useState('');
  const [error, setError] = useState('');
  const [flash, setFlash] = useState('');
  const [editing, setEditing] = useState<{ index: number; value: string }>();
  const fileInput = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const live = useRef(true);
  useEffect(() => () => { live.current = false; }, []);
  /** Local development's Fill demo data: the text goes in the box and waits for Add. */
  useEffect(() => { if (fill) { setLinkMode(false); setText(fill.text); setError(''); box.current?.focus(); } }, [fill?.n]);
  useEffect(() => {
    if (!flash) return;
    const t = window.setTimeout(() => setFlash(''), FLASH_MS);
    return () => clearTimeout(t);
  }, [flash]);
  const files = c.files ?? [], links = c.links ?? [], pages = c.linkPages ?? [];
  const items: Item[] = [...noteLines(c).map((label, index) => ({ kind: 'note' as const, index, label })), ...files.map(f => ({ kind: 'file' as const, label: f.name })), ...links.map(l => ({ kind: 'link' as const, label: l }))];
  const busy = Boolean(reading) || disabled;
  const ready = Boolean(text.trim() || staged);

  async function attach(list: FileList | null) {
    const f = list?.[0];
    if (!f) return;
    setError(''); setReading(f.name);
    try {
      if (files.length >= intakeLimits.files && !files.some(x => x.name === f.name)) throw new DocumentError('Keep up to 10 files. Remove one first.');
      const item = await readDocument(f);
      if (sensitive.test(item.text ?? '')) throw new DocumentError(warning);
      if (total({ ...c, files: [...files.filter(x => x.name !== item.name), item] }) > intakeLimits.characters) throw new DocumentError('Files and pages together exceed 200,000 characters.');
      if (live.current) setStaged(item);
    } catch (e) {
      if (live.current) setError(e instanceof DocumentError ? e.message : 'Could not read this file. Try an unlocked copy or paste the text.');
    } finally { if (live.current) setReading(''); }
  }

  async function readLink(address: string): Promise<Partial<Client> | undefined> {
    const parsed = new URL(/^https?:\/\//i.test(address) ? address : 'https://' + address);
    parsed.hash = '';
    const url = parsed.href;
    if (parsed.username || parsed.password || sensitive.test(decodeURIComponent(url)) || url.length > 300) { setError('Use a public page address without private details.'); return; }
    if (!links.includes(url) && links.length >= intakeLimits.links) { setError('Keep up to five links. Remove one first.'); return; }
    setReading(parsed.hostname);
    try {
      const { text: page } = await api<{ text: string }>('/context/page', { method: 'POST', body: { url }, signal: AbortSignal.timeout(20_000) });
      if (sensitive.test(page)) { setError(warning); return; }
      const next = { links: [...new Set([...links, url])], linkPages: [...pages.filter(p => p.url !== url), { url, text: page }] };
      if (total({ ...c, ...next }) > intakeLimits.characters) { setError('Files and pages together exceed 200,000 characters.'); return; }
      return next;
    } catch {
      setError('Could not read this public page. Paste its text or attach a document instead.');
    } finally { if (live.current) setReading(''); }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    setError('');
    const value = text.trim();
    if (value && sensitive.test(value)) return setError(warning);
    const patch: Partial<Client> = {}, added: Added = {};
    if (value && (linkMode || looksLikeLink(value))) {
      const read = await readLink(value);
      if (!read || !live.current) return;
      Object.assign(patch, read); added.link = value;
    } else if (value) {
      const note = [c.note.trim(), value].filter(Boolean).join('\n');
      if (note.length > 2000) return setError('Keep what you add under 2,000 characters in total.');
      patch.note = note; added.text = value;
    }
    if (staged) { patch.files = [...files.filter(x => x.name !== staged.name), staged]; added.file = staged.name; }
    setFlash(add(patch, added));
    setText(''); setStaged(undefined); setLinkMode(false);
  }

  function remove(item: Item) {
    if (item.kind === 'note') edit({ note: noteLines(c).filter((_, i) => i !== item.index).join('\n') });
    else if (item.kind === 'file') edit({ files: files.filter(f => f.name !== item.label) });
    else edit({ links: links.filter(l => l !== item.label), linkPages: pages.filter(p => p.url !== item.label) });
  }
  function saveEdit() {
    if (!editing) return;
    const value = editing.value.trim();
    if (sensitive.test(value)) return setError(warning);
    edit({ note: noteLines(c).map((x, i) => i === editing.index ? value : x).filter(Boolean).join('\n') });
    setEditing(undefined);
  }

  return <div className="cmp" id={id}>
    <form className={'cmp-box' + (flash ? ' flashing' : '')} onSubmit={submit} noValidate>
      <label htmlFor={id + '-text'} className="cmp-label">Know something the website doesn’t say?</label>
      {flash ? <p className="cmp-flash" role="status">{flash}</p> : <>
        <textarea ref={box} id={id + '-text'} rows={2} maxLength={2000} value={text} disabled={busy}
          placeholder={linkMode ? 'Paste a public page address' : 'e.g. ‘Their advisors are booked a week ahead’ or paste a link'}
          onChange={e => { setText(e.target.value); setError(''); }}
          onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}/>
        <div className="cmp-tools">
          {staged && <span className="cmp-staged"><FileText size={14} aria-hidden="true"/>{staged.name}<button type="button" className="icon-btn" aria-label={'Remove ' + staged.name} onClick={() => setStaged(undefined)}><X size={13}/></button></span>}
          {reading && <span className="cmp-reading" role="status">Reading {reading}…</span>}
          <button type="button" className="icon-btn" aria-label="Attach a file" title="Attach a file" disabled={busy} onClick={() => fileInput.current?.click()}><Paperclip size={17}/></button>
          <button type="button" className={'icon-btn' + (linkMode ? ' on' : '')} aria-label="Add a link" aria-pressed={linkMode} title="Add a link" disabled={busy} onClick={() => { setLinkMode(!linkMode); box.current?.focus(); }}><Link2 size={17}/></button>
          <input ref={fileInput} type="file" hidden accept={formats} aria-label="Choose a file" onChange={e => { void attach(e.target.files); e.target.value = ''; }}/>
          <button type="submit" className="btn-ghost sm cmp-add" disabled={!ready || busy}>Add</button>
        </div>
      </>}
    </form>
    <p className="cmp-note">Only you see what you add.</p>
    {error && <p className="field-error" role="alert">{error}</p>}
    {items.length > 0 && <div className="cmp-added">
      <p className="cmp-count">You added · {items.length}</p>
      <ul>{items.map(item => <li key={item.kind + item.label + ('index' in item ? item.index : '')}>
        {editing && item.kind === 'note' && editing.index === item.index
          ? <span className="cmp-edit"><input aria-label="Edit what you added" value={editing.value} maxLength={500} autoFocus onChange={e => setEditing({ ...editing, value: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') saveEdit(); if (e.key === 'Escape') setEditing(undefined); }}/>
            <button type="button" className="btn-link sm" disabled={editing.value.trim() === item.label} onClick={saveEdit}>Save</button><button type="button" className="btn-link sm" onClick={() => setEditing(undefined)}>Cancel</button></span>
          : <><span className="cmp-chip">{item.kind === 'file' ? <FileText size={13} aria-hidden="true"/> : item.kind === 'link' ? <Link2 size={13} aria-hidden="true"/> : null}{item.kind === 'link' ? item.label.replace(/^https?:\/\/(www\.)?/, '') : item.label}</span>
            {item.kind === 'note' && <button type="button" className="icon-btn" aria-label={'Edit what you added: ' + item.label} title="Edit" disabled={busy} onClick={() => setEditing({ index: item.index, value: item.label })}><PenLine size={13}/></button>}
            <button type="button" className="icon-btn" aria-label={'Remove: ' + item.label} title="Remove" disabled={busy} onClick={() => remove(item)}><X size={13}/></button></>}
      </li>)}</ul>
    </div>}
  </div>;
}
