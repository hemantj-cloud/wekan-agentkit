import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link2, PenLine, Upload, X } from 'lucide-react';
import { intakeLimits, clientDocuments, type Client, type ClientFile } from '@agentkit/domain';
import { api } from '../api/client';
import { DocumentError, formats, readDocument } from './readDocument';

export const sensitive = /\b(?:password|passwd|api[ _-]?key|secret|token|ssn)\s*[:=]\s*\S+|\b(?:sk-[a-z0-9_-]{12,}|bearer\s+\S{8,}|-----BEGIN .*PRIVATE KEY-----)|\b\d{3}-\d{2}-\d{4}\b/i;
export const warning = 'This may contain private information. Remove passwords, keys and personal identifiers before adding it.';
export const total = (c: Client) => clientDocuments(c).reduce((n, f) => n + (f.text?.length ?? 0), 0);
export const contextKey = (c: Client) => JSON.stringify([c.name, c.site?.at, c.note, clientDocuments(c), c.answers, c.told]);

type Props = {
  client: Client; update: (patch: Partial<Client>) => void; initial?: 'note' | ''; editor?: boolean;
  onBusy: (busy: boolean) => void;
};

/** Onboarding stages changes until Save. Discovery persists each successful update. */
export function ContextInput({ client: c, update, initial = '', editor, onBusy }: Props) {
  const { files = [], links = [], linkPages = [] } = c;
  const [open, setOpen] = useState<'' | 'note' | 'link'>(initial);
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const [reading, setReading] = useState('');
  const [privateNote, setPrivateNote] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const active = useRef(true);
  const locked = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  const busy = Boolean(reading);
  function start(name: string) {
    if (locked.current || privateNote !== undefined) return false;
    locked.current = true;
    setError('');
    setReading(name);
    onBusy(true);
    return true;
  }
  function finish() {
    locked.current = false;
    if (active.current) { setReading(''); onBusy(false); }
  }
  async function add(list: FileList | null) {
    if (!list?.length || !start('files')) return;
    const batch = Array.from(list);
    const names = new Set(batch.map(f => f.name));
    const errors: string[] = [];
    try {
      if (names.size !== batch.length) return setError('Choose files with different names.');
      if (new Set([...files.map(f => f.name), ...names]).size > intakeLimits.files) return setError('Keep up to 10 files. Remove a file or choose a smaller batch.');
      let next = [...files];
      for (const f of batch) {
        setReading(f.name);
        try {
          const item: ClientFile = await readDocument(f);
          if (!active.current) return;
          if (sensitive.test(item.text ?? '')) throw new DocumentError(warning);
          const candidate = [...next.filter(x => x.name !== f.name), item];
          if (total({ ...c, files: candidate }) > intakeLimits.characters) throw new DocumentError('Files and pages together exceed 200,000 characters.');
          next = candidate;
        } catch (err) {
          if (!active.current) return;
          const reason = err instanceof DocumentError
            ? err.message : 'Could not read this file. Try an unlocked copy or paste the text.';
          errors.push(f.name + ' — ' + reason);
        }
      }
      if (active.current) {
        if (next.some(f => !files.includes(f))) update({ files: next });
        setError(errors.join(' '));
      }
    } finally { finish(); }
  }
  async function readPage(address: string) {
    if (!start('public page')) return;
    try {
      const parsed = new URL(/^https?:\/\//i.test(address) ? address : 'https://' + address);
      parsed.hash = '';
      // Re-reading a legacy address should replace the reference even if URL adds a trailing slash.
      const url = links.includes(address) ? address : parsed.href;
      if (parsed.username || parsed.password || sensitive.test(decodeURIComponent(url)) || url.length > 300) return setError('Use a public page address without private details.');
      const next = [...new Set([...links, url])];
      if (next.length > intakeLimits.links && !links.includes(url)) return setError('Keep up to five links.');
      const { text } = await api<{ text: string }>('/context/page', { method: 'POST', body: { url }, signal: AbortSignal.timeout(20_000) });
      if (!active.current) return;
      if (sensitive.test(text)) return setError(warning);
      const pages = [...linkPages.filter(p => p.url !== url), { url, text }];
      if (total({ ...c, links: next, linkPages: pages }) > intakeLimits.characters) return setError('Files and pages together exceed 200,000 characters.');
      update({ links: next, linkPages: pages });
      setLink(''); setOpen(initial);
    } catch {
      if (active.current) setError('Could not read this public page. Paste its text or attach a document instead.');
    } finally { finish(); }
  }
  function addLink(e: FormEvent) {
    e.preventDefault();
    if (link.trim()) void readPage(link.trim());
  }
  function note(value: string) {
    const blocked = sensitive.test(value);
    setPrivateNote(blocked ? value : undefined);
    onBusy(blocked || busy);
    if (!blocked) update({ note: value });
  }
  const disabled = busy || privateNote !== undefined;
  const field = <textarea disabled={busy} rows={editor ? 5 : 3} maxLength={2000} value={privateNote ?? c.note}
    aria-label={'Notes about ' + (c.name || 'the client')} onChange={e => note(e.target.value)}
    placeholder="How does the team work today? What should change?"/>;
  const sources = [
    ...files.map(f => ({ name: f.name, text: f.text, page: false })),
    ...links.map(url => ({ name: url, text: linkPages.find(p => p.url === url)?.text, page: true })),
  ];
  return <div className="context-input" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); void add(e.dataTransfer.files); }}>
    <p className="fine intake-hint">Keep private details out. Original files stay on this device. We save notes, filenames, extracted text and public links with the client. AI may use this information for suggestions.</p>
    <div className={editor ? 'ed2-composer' : undefined}>
      {editor && field}
      <div className={editor ? 'ed-tools' : 'methods'} role="group" aria-label="Context">
        {!editor && <button type="button" className={'method' + (open === 'note' ? ' on' : '')} disabled={disabled} aria-expanded={open === 'note'} onClick={() => setOpen(open === 'note' ? '' : 'note')}><PenLine size={18}/><span>Add information</span></button>}
        <button type="button" className={editor ? 'tool-text' : 'method'} disabled={disabled} onClick={() => input.current?.click()} aria-label={editor ? 'Attach a document' : undefined}><Upload size={16}/><span>{editor ? 'Attach' : 'Upload a file'}</span></button>
        <button type="button" className={editor ? 'tool-text' : 'method'} disabled={disabled} aria-expanded={open === 'link'} aria-label={editor ? 'Include a link' : undefined} onClick={() => setOpen(open === 'link' ? initial : 'link')}><Link2 size={16}/><span>{editor ? 'Link' : 'Add a link'}</span></button>
        <input ref={input} type="file" multiple hidden accept={formats} aria-label="Choose files" disabled={disabled} onChange={e => { void add(e.target.files); e.target.value = ''; }}/>
      </div>
    </div>
    {!editor && open === 'note' && <label className="big-note">{field}</label>}
    {open === 'link' && <form className={editor ? 'ed-link' : 'link-box'} onSubmit={addLink} noValidate>
      <input autoFocus value={link} maxLength={300} disabled={busy} inputMode="url" placeholder="example.com/services" aria-label="Public page address" onChange={e => setLink(e.target.value)}/>
      <button type="submit" className="btn-ghost sm" disabled={!link.trim() || disabled}>Read page</button>
    </form>}
    <p className="fine intake-hint">PDF, DOCX, XLSX, TXT, Markdown, CSV, JSON, PNG, JPG or WebP. Up to 10 files of 5 MB each and 5 public pages, 200,000 characters total. Check English scans for recognition errors.</p>
    {busy && <p role="status" className="fine">Reading {reading}…</p>}
    {(error || privateNote !== undefined) && <p className="field-error" role="alert">{privateNote !== undefined ? warning : error}</p>}
    {sources.map(({ name, text, page }) => <div className="intake-source" key={(page ? 'page' : 'file') + name}>
      <details><summary>{name} · {text ? 'Ready · ' + text.length.toLocaleString('en') + ' characters' : 'No text · ' + (page ? 'read page again' : 'attach again')}</summary>
        {text && <pre tabIndex={0}>{text}</pre>}
        {page && <button type="button" className="btn-link" disabled={disabled} onClick={() => readPage(name)}>Read page again</button>}
      </details>
      <button type="button" className="icon-btn" disabled={disabled} aria-label={'Remove ' + name} onClick={() => {
        setError('');
        update(page ? { links: links.filter(l => l !== name), linkPages: linkPages.filter(p => p.url !== name) } : { files: files.filter(f => f.name !== name) });
      }}><X size={14}/></button>
    </div>)}
  </div>;
}
