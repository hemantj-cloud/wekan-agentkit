import { useEffect, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, CirclePause, CirclePlay, Pause, X } from 'lucide-react';
import { framingFor, templateById } from '@agentkit/domain';
import { tourFor, type Trace } from '@agentkit/domain';
import type { Sandbox } from '@agentkit/domain';
import { savedTraces } from './Playground';
import { reduceMotion } from './ui';

export type Frame = { templateId: string; name: string; hue: string; request: string; steps: { tool: string; business: string; status: Trace['steps'][number]['status'] }[]; value: string; at: number };

/** Frames from what was actually run in each playground, in the order it happened. */
export function framesFrom(items: { templateId: string; caps: string[]; saved?: Sandbox }[]): Frame[] {
  const out: Frame[] = [];
  for (const { templateId, caps, saved } of items) {
    const t = templateById(templateId);
    if (!t) continue;
    const name = framingFor(t, caps).name;
    for (const tr of savedTraces(saved)) out.push({ templateId, name, hue: t.hue, request: tr.request, value: tr.failed ? 'A simulated failure was handled: nothing was changed.' : tr.value, at: tr.id, steps: tr.steps.filter(s => s.status !== 'skipped').map(s => ({ tool: s.tool, business: s.business, status: s.status })) });
  }
  return out.sort((a, b) => a.at - b.at).slice(-12);
}

/** The template's guided walkthrough, used when nothing was run. Shown as an example, never as the person's session. */
export function guidedFrames(templateId: string, caps: string[]): Frame[] {
  const t = templateById(templateId);
  if (!t) return [];
  const name = framingFor(t, caps).name;
  return tourFor(t.id).filter(s => !s.action.startsWith('confirm:')).map((s, i) => ({ templateId, name, hue: t.hue, request: s.label, value: s.caption, at: i, steps: [] }));
}

/** A playable walkthrough of the session. */
export function Replay({ frames, guided }: { frames: Frame[]; guided?: boolean }) {
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(!reduceMotion());
  useEffect(() => {
    if (!playing || frames.length < 2) return;
    const id = window.setTimeout(() => { if (at >= frames.length - 1) setPlaying(false); else setAt(at + 1); }, 2600);
    return () => clearTimeout(id);
  }, [playing, at, frames.length]);
  const f = frames[at];
  if (!f) return null;
  return <figure className="rp" style={{ ['--hue' as string]: f.hue }} aria-label={guided ? 'Guided example walkthrough' : 'Replay of your session'}>
    <div className="rp-screen" aria-live="polite">
      <div className="rp-frame" key={at}>
        <span className="rp-name">{f.name}</span>
        <p className="rp-request">{f.request}</p>
        {f.steps.length > 0 && <ol className="rp-steps">{f.steps.slice(0, 6).map((s, i) => <li key={i} className={'s-' + s.status} style={{ ['--i' as string]: i }}>
          <span aria-hidden="true">{s.status === 'ok' ? <Check size={11}/> : s.status === 'failed' ? <X size={11}/> : s.status === 'held' ? <Pause size={11}/> : null}</span>{s.business}</li>)}</ol>}
        <p className="rp-value">{f.value}</p>
      </div>
    </div>
    <figcaption className="rp-bar">
      <button type="button" className="icon-btn" aria-label={playing ? 'Pause' : 'Play'} onClick={() => { if (!playing && at >= frames.length - 1) setAt(0); setPlaying(!playing); }}>{playing ? <CirclePause size={18}/> : <CirclePlay size={18}/>}</button>
      <button type="button" className="icon-btn" aria-label="Previous" disabled={at === 0} onClick={() => { setPlaying(false); setAt(at - 1); }}><ChevronLeft size={16}/></button>
      <span className="rp-dots" aria-hidden="true">{frames.map((_, i) => <i key={i} className={i === at ? 'on' : i < at ? 'done' : ''}/>)}</span>
      <button type="button" className="icon-btn" aria-label="Next" disabled={at >= frames.length - 1} onClick={() => { setPlaying(false); setAt(at + 1); }}><ChevronRight size={16}/></button>
      <small>{guided ? 'Guided example · you didn’t run anything yet' : `Your session · ${at + 1} of ${frames.length}`}</small>
    </figcaption>
  </figure>;
}

/**
 * Records the walkthrough as a WebM video in the browser, drawing each frame on a canvas.
 * Resolves to undefined where the browser can't record a canvas.
 */
export async function recordVideo(frames: Frame[], title: string, perFrameMs = 2200): Promise<Blob | undefined> {
  if (typeof MediaRecorder === 'undefined' || !frames.length) return undefined;
  const canvas = document.createElement('canvas');
  canvas.width = 1280; canvas.height = 720;
  const g = canvas.getContext('2d');
  if (!g || !('captureStream' in canvas)) return undefined;
  const type = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(x => MediaRecorder.isTypeSupported(x));
  if (!type) return undefined;
  const stream = canvas.captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: type });
  const chunks: Blob[] = [];
  rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  const done = new Promise<void>(r => { rec.onstop = () => r(); });
  const wrap = (text: string, x: number, y: number, max: number, lh: number) => {
    const words = text.split(' '); let line = '';
    for (const w of words) { const next = line ? line + ' ' + w : w; if (g.measureText(next).width > max && line) { g.fillText(line, x, y); y += lh; line = w; } else line = next; }
    if (line) g.fillText(line, x, y);
    return y + lh;
  };
  const draw = (f: Frame | undefined, i: number) => {
    g.fillStyle = '#faf8f5'; g.fillRect(0, 0, 1280, 720);
    g.fillStyle = '#1d1b19'; g.font = '600 26px system-ui, sans-serif'; g.fillText(title, 64, 72);
    g.fillStyle = '#8a837b'; g.font = '18px system-ui, sans-serif'; g.fillText('Simulated with sample data · WeKan AI Studios', 64, 104);
    if (!f) return;
    g.fillStyle = f.hue; g.fillRect(64, 140, 6, 480);
    g.fillStyle = '#1d1b19'; g.font = '600 20px system-ui, sans-serif'; g.fillText(f.name, 96, 168);
    g.font = '500 34px system-ui, sans-serif'; let y = wrap('“' + f.request + '”', 96, 226, 1080, 44);
    g.font = '22px system-ui, sans-serif';
    for (const s of f.steps.slice(0, 6)) { g.fillStyle = s.status === 'failed' ? '#b3261e' : s.status === 'ok' ? '#1f7a4d' : '#8a837b'; g.fillText((s.status === 'ok' ? '✓ ' : s.status === 'failed' ? '✕ ' : '• ') + s.business, 96, y + 10); y += 36; }
    g.fillStyle = '#3d3934'; g.font = 'italic 22px system-ui, sans-serif'; wrap(f.value, 96, y + 30, 1080, 32);
    g.fillStyle = '#c9c2b9'; g.fillRect(64, 668, 1152, 4); g.fillStyle = '#cf3f14'; g.fillRect(64, 668, 1152 * (i + 1) / frames.length, 4);
  };
  rec.start();
  for (let i = 0; i < frames.length; i++) { draw(frames[i], i); await new Promise(r => setTimeout(r, perFrameMs)); }
  rec.stop();
  await done;
  return new Blob(chunks, { type: 'video/webm' });
}
