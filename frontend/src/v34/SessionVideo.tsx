import { useEffect, useRef, useState } from 'react';
import { Download, RotateCcw } from 'lucide-react';
import { Replay, type Frame } from './Replay';

const W = 1280, H = 720;
const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
const stepGap = 420;
const shown = (f: Frame) => f.steps.slice(0, 4);
const outcomeAt = (f: Frame) => 800 + shown(f).length * stepGap;
const lengthOf = (f: Frame) => outcomeAt(f) + 2400;
export const videoLength = (frames: Frame[]) => frames.reduce((s, f) => s + lengthOf(f), 0);

function lines(g: CanvasRenderingContext2D, text: string, max: number, limit = 3) {
  const out: string[] = [];
  let line = '';
  for (const w of text.split(/\s+/)) {
    const next = line ? line + ' ' + w : w;
    if (g.measureText(next).width > max && line) { out.push(line); line = w; } else line = next;
  }
  if (line) out.push(line);
  if (out.length > limit) { out.length = limit; out[limit - 1] = out[limit - 1].replace(/\s*\S*$/, '…'); }
  return out;
}

function box(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

const tint = (hex: string, a: number) => {
  const n = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

/** One moment of the session, drawn as the chat it happened in: the request arrives, each tool call resolves, then the outcome. */
function draw(g: CanvasRenderingContext2D, frames: Frame[], title: string, ms: number) {
  let t = ms, i = 0;
  while (i < frames.length - 1 && t >= lengthOf(frames[i])) { t -= lengthOf(frames[i]); i++; }
  const f = frames[i];
  const font = (w: number, s: number) => { g.font = `${w} ${s}px ui-sans-serif, system-ui, -apple-system, sans-serif`; };
  g.globalAlpha = 1;
  g.fillStyle = '#f6f3ee'; g.fillRect(0, 0, W, H);
  g.fillStyle = tint(f.hue, .10); g.beginPath(); g.arc(1120, 80, 360, 0, Math.PI * 2); g.fill();

  font(650, 24); g.fillStyle = '#1d1b19'; g.fillText(title, 96, 70);
  font(450, 17); g.fillStyle = '#8a837b'; g.fillText('Recorded from the sandbox · sample data, simulated tools', 96, 98);

  const x = 96, y = 130, w = W - 192, h = 520;
  g.save(); g.shadowColor = 'rgba(29,27,25,.12)'; g.shadowBlur = 40; g.shadowOffsetY = 12;
  box(g, x, y, w, h, 24); g.fillStyle = '#fff'; g.fill(); g.restore();
  g.fillStyle = f.hue; g.beginPath(); g.arc(x + 40, y + 38, 9, 0, Math.PI * 2); g.fill();
  font(650, 19); g.fillStyle = '#1d1b19'; g.fillText(f.name, x + 62, y + 45);
  g.fillStyle = '#ece7e0'; g.fillRect(x, y + 74, w, 1);

  const a = ease(t / 380);
  font(500, 24);
  const req = lines(g, f.request, 620, 2);
  const bw = Math.min(680, Math.max(...req.map(l => g.measureText(l).width)) + 56), bh = req.length * 34 + 30;
  const bx = x + w - 40 - bw + (1 - a) * 40, by = y + 104;
  g.globalAlpha = a; box(g, bx, by, bw, bh, 20); g.fillStyle = '#1d1b19'; g.fill();
  g.fillStyle = '#fff'; req.forEach((l, k) => g.fillText(l, bx + 28, by + 44 + k * 34));

  let sy = by + bh + 40;
  font(450, 20);
  shown(f).forEach((s, k) => {
    const p = ease((t - 700 - k * stepGap) / 260);
    if (p <= 0) return;
    g.globalAlpha = p;
    const cx = x + 56, cy = sy + 12;
    g.fillStyle = s.status === 'ok' ? '#1f7a4d' : s.status === 'failed' ? '#b3261e' : '#b7aea4';
    g.beginPath(); g.arc(cx, cy - 6, 11, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath();
    if (s.status === 'ok') { g.moveTo(cx - 5, cy - 6); g.lineTo(cx - 1, cy - 2); g.lineTo(cx + 5, cy - 10); }
    else if (s.status === 'failed') { g.moveTo(cx - 4, cy - 10); g.lineTo(cx + 4, cy - 2); g.moveTo(cx + 4, cy - 10); g.lineTo(cx - 4, cy - 2); }
    else { g.moveTo(cx - 3, cy - 10); g.lineTo(cx - 3, cy - 2); g.moveTo(cx + 3, cy - 10); g.lineTo(cx + 3, cy - 2); }
    g.stroke();
    g.fillStyle = '#3d3934'; g.fillText(lines(g, s.business, w - 200, 1)[0], cx + 26, cy);
    font(450, 15); g.fillStyle = '#a39b92'; g.fillText(s.tool, cx + 26, cy + 21); font(450, 20);
    sy += 50;
  });

  const o = ease((t - outcomeAt(f)) / 320);
  if (o > 0) {
    g.globalAlpha = o;
    font(500, 22);
    const val = lines(g, f.value, w - 160, 2);
    const oh = val.length * 32 + 32, oy = Math.min(sy + 12, y + h - oh - 24) + (1 - o) * 14;
    box(g, x + 40, oy, w - 80, oh, 18); g.fillStyle = tint(f.hue, .1); g.fill();
    g.fillStyle = '#1d1b19'; val.forEach((l, k) => g.fillText(l, x + 68, oy + 42 + k * 32));
  }

  g.globalAlpha = 1;
  const total = videoLength(frames);
  g.fillStyle = '#e3ddd5'; box(g, 96, 682, W - 192, 6, 3); g.fill();
  g.fillStyle = '#cf3f14'; box(g, 96, 682, Math.max(6, (W - 192) * Math.min(1, ms / total)), 6, 3); g.fill();
  font(500, 15); g.fillStyle = '#8a837b'; g.fillText(`${i + 1} of ${frames.length}`, W - 150, 112);
}

type Status = { state: 'making' | 'ready' | 'failed'; url?: string; progress: number };

/**
 * A WebM video generated in the browser from the playground runs: each frame is drawn on a canvas and recorded with MediaRecorder.
 * Recording runs in real time, so the canvas is shown while it records. Where the browser can't record, a labelled step-by-step replay is shown instead.
 */
export function SessionVideo({ frames, title, guided, file }: { frames: Frame[]; title: string; guided?: boolean; file: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<Status>({ state: 'making', progress: 0 });
  const [round, setRound] = useState(0);
  const key = JSON.stringify(frames.map(f => f.at + f.request)) + title;

  useEffect(() => {
    const c = canvas.current;
    const g = c?.getContext('2d');
    const type = typeof MediaRecorder === 'undefined' ? undefined : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(x => MediaRecorder.isTypeSupported(x));
    if (!c || !g || !frames.length || !type || !('captureStream' in c)) { setStatus({ state: 'failed', progress: 0 }); return; }
    setStatus({ state: 'making', progress: 0 });
    let stopped = false, url = '';
    const rec = new MediaRecorder(c.captureStream(30), { mimeType: type });
    const chunks: Blob[] = [];
    rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      if (stopped) return;
      url = URL.createObjectURL(new Blob(chunks, { type: 'video/webm' }));
      setStatus({ state: 'ready', url, progress: 1 });
    };
    const total = videoLength(frames);
    const start = performance.now();
    draw(g, frames, title, 0);
    rec.start(500);
    const tick = window.setInterval(() => {
      const ms = performance.now() - start;
      draw(g, frames, title, Math.min(ms, total));
      setStatus(s => s.state === 'making' ? { ...s, progress: Math.min(1, ms / total) } : s);
      if (ms >= total + 300) { clearInterval(tick); rec.stop(); }
    }, 33);
    return () => { stopped = true; clearInterval(tick); if (rec.state !== 'inactive') rec.stop(); if (url) URL.revokeObjectURL(url); };
  }, [key, round]);

  if (status.state === 'failed') return <div className="sv">
    <Replay frames={frames} guided={guided}/>
    <p className="fine">This browser can’t record video, so this is a step-by-step replay of the same runs.</p>
  </div>;
  return <figure className="sv">
    <div className="sv-screen">
      <canvas ref={canvas} width={W} height={H} hidden={status.state === 'ready'} aria-label={'Making a video of ' + title}/>
      {status.state === 'ready' && <video src={status.url} controls playsInline aria-label={title} onLoadedMetadata={e => { const v = e.currentTarget; if (v.duration === Infinity) { v.currentTime = 1e9; v.addEventListener('timeupdate', () => { v.currentTime = 0; }, { once: true }); } }}/>}
      {status.state === 'making' && <span className="sv-making" role="status">Making the video · {Math.round(status.progress * 100)}%</span>}
    </div>
    <figcaption className="sv-bar">
      <small>{guided ? 'Guided example, recorded from the sandbox' : 'Recorded from your sandbox runs'} · sample data</small>
      {status.state === 'ready' && <><a className="btn-link sm" href={status.url} download={file + '.webm'}><Download size={14}/> Download</a>
        <button type="button" className="btn-link sm" onClick={() => setRound(r => r + 1)}><RotateCcw size={14}/> Record again</button></>}
    </figcaption>
  </figure>;
}
