import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { FileText, Link2, PenLine, Upload, X } from 'lucide-react';
import { hostOf, kindOf } from '@agentkit/domain';
import { baseFacts, type Client, type ClientFile } from '@agentkit/domain';

const readable = /^(text\/|application\/(json|csv))/;
const normalLink = (s: string) => { const v = s.trim(); return /^https?:\/\//i.test(v) ? v : 'https://' + v; };

/** Notes, files and links about a client. Files are read in the browser; links are kept as references and never opened. */
export function ContextInput({ client: c, update, initial = '', autoFocus, onAdded }: { client: Client; update: (p: Partial<Client>) => void; initial?: '' | 'note' | 'link'; autoFocus?: boolean; onAdded?: () => void }) {
  const files = c.files ?? [];
  const links = c.links ?? [];
  const [open, setOpen] = useState<'' | 'note' | 'link'>(initial);
  const [drag, setDrag] = useState(false);
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  async function add(list: FileList | null) {
    if (!list) return;
    setError('');
    const out: ClientFile[] = [];
    for (const f of [...list].slice(0, 5)) {
      if (f.size > 5_000_000) { setError(f.name + ' is larger than 5 MB.'); continue; }
      const text = readable.test(f.type) || /\.(txt|md|csv)$/i.test(f.name) ? (await f.text()).slice(0, 8000) : undefined;
      out.push({ name: f.name, size: f.size, type: f.type || 'file', text });
    }
    update({ files: [...files.filter(x => !out.some(o => o.name === x.name)), ...out] });
    onAdded?.();
  }
  function addLink(e?: FormEvent) {
    e?.preventDefault();
    if (!link.trim()) return;
    if (!hostOf(link)) return setError('That link doesn’t look right. Try something like docs.example.com/pricing.');
    const url = normalLink(link);
    update({ links: [...links.filter(l => l !== url), url].slice(0, 5) });
    setLink(''); setError(''); setOpen('');
    onAdded?.();
  }
  return <div className="context-input" onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={e => { if (e.currentTarget === e.target) setDrag(false); }} onDrop={e => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}>
    <div className={'methods' + (drag ? ' over' : '')} role="group" aria-label="Context">
      <button type="button" className={'method' + (open === 'note' ? ' on' : '')} aria-expanded={open === 'note'} onClick={() => setOpen(open === 'note' ? '' : 'note')}><PenLine size={18}/><span>Add information</span></button>
      <button type="button" className="method" onClick={() => input.current?.click()}><Upload size={18}/><span>Upload a file</span></button>
      <button type="button" className={'method' + (open === 'link' ? ' on' : '')} aria-expanded={open === 'link'} onClick={() => setOpen(open === 'link' ? '' : 'link')}><Link2 size={18}/><span>Add a link</span></button>
      <input ref={input} type="file" multiple hidden aria-label="Choose files" onChange={(e: ChangeEvent<HTMLInputElement>) => { add(e.target.files); e.target.value = ''; }}/>
    </div>
    {open === 'note' && <label className="big-note"><span className="sr-only">Notes about {c.name}</span><textarea autoFocus={autoFocus} rows={3} maxLength={2000} value={c.note} onChange={e => update({ note: e.target.value })} placeholder={`For example, ${c.name}’s reps wait on another team for answers`}/></label>}
    {open === 'link' && <form className="link-box" onSubmit={addLink} noValidate>
      <input autoFocus value={link} maxLength={300} inputMode="url" placeholder="docs.example.com/pricing" aria-label="Add a link" onChange={e => { setLink(e.target.value); setError(''); }}/>
      <button type="submit" className="btn-ghost sm" disabled={!link.trim()}>Add</button>
    </form>}
    {error && <p className="field-error" role="alert">{error}</p>}
    {(files.length > 0 || links.length > 0) && <ul className="attached">
      {files.map(f => <li key={f.name} title={f.text ? 'Read in your browser' : 'Name only'}><FileText size={14}/><span>{f.name}</span><button type="button" className="icon-btn" aria-label={'Remove ' + f.name} onClick={() => update({ files: files.filter(x => x.name !== f.name) })}><X size={13}/></button></li>)}
      {links.map(l => <li key={l} title="Kept as a reference, not opened"><Link2 size={14}/><span>{l.replace(/^https?:\/\//, '')}</span><button type="button" className="icon-btn" aria-label={'Remove ' + l} onClick={() => update({ links: links.filter(x => x !== l) })}><X size={13}/></button></li>)}
    </ul>}
    <div className="q-actions"><span className="hint">Files are read in your browser and never uploaded. Links aren’t opened.</span></div>
  </div>;
}
