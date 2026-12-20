import { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { act, chaptersFor, startDemo, type DemoClient, type DemoContext, type DemoState, type Template } from '@agentkit/domain';
import { ConversationFrame, walkthroughAssistant } from './Experience';
import { reduceMotion } from './ui';

const STEP_MS = 5000;
const clock = (ms: number) => { const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

/**
 * The template's guided tour, played as the conversation it produces in the sandbox engine: a poster with the first frame,
 * then about five seconds per step. Chapters jump; elapsed time is measured while it plays. Nothing accepts input.
 * Under reduced motion every step is shown at once.
 */
export function Walkthrough({ t, client, clientName, caps }: { t: Template; client: DemoClient; clientName: string; caps: string[] }) {
  const chapters = useMemo(() => chaptersFor(t.id, caps), [t.id, caps.join(',')]);
  const states = useMemo(() => {
    const ctx: DemoContext = { t, client, caps, assistantName: walkthroughAssistant(clientName), approval: true };
    let s: DemoState = startDemo(ctx);
    const out = [s];
    for (const c of chapters) { s = act(ctx, s, { action: c.action, label: c.label }); out.push(s); }
    return out;
  }, [chapters, client.name, clientName]);
  const still = reduceMotion();
  const total = chapters.length * STEP_MS;
  const [elapsed, setElapsed] = useState(still ? total : 0);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(still);
  const last = useRef(0);
  useEffect(() => {
    if (!playing) return;
    last.current = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now(), dt = now - last.current;
      last.current = now;
      setElapsed(e => { const next = Math.min(total, e + dt); if (next >= total) setPlaying(false); return next; });
    }, 200);
    return () => clearInterval(id);
  }, [playing, total]);
  const at = started ? Math.min(chapters.length, Math.floor(elapsed / STEP_MS) + 1) : 0;
  const ended = started && elapsed >= total;
  const play = () => { if (ended) setElapsed(0); setStarted(true); setPlaying(true); };
  const jump = (i: number) => { setStarted(true); setElapsed(i * STEP_MS); };
  const current = chapters[Math.max(0, at - 1)];
  return <figure className="wt" aria-label={'Walkthrough of ' + t.name}>
    <div className="wt-screen">
      <ConversationFrame t={t} client={client} clientName={clientName} caps={caps} chat={states[at]} play={!still}/>
      {!started && <button type="button" className="wt-poster" onClick={play} aria-label={'Play the walkthrough, ' + chapters.length + ' steps'}>
        <span className="play-disc" aria-hidden="true"><Play size={24} fill="currentColor"/></span>
      </button>}
    </div>
    <figcaption className="wt-bar">
      {!still && <button type="button" className="icon-btn wt-toggle" aria-label={playing ? 'Pause' : ended ? 'Replay' : 'Play'} onClick={() => playing ? setPlaying(false) : play()}>
        {playing ? <Pause size={16}/> : ended ? <RotateCcw size={16}/> : <Play size={16}/>}</button>}
      <ol className="wt-chapters" aria-label="Chapters">{chapters.map((c, i) => {
        const fill = !started ? 0 : Math.min(1, Math.max(0, (elapsed - i * STEP_MS) / STEP_MS));
        return <li key={c.action + i}><button type="button" aria-current={started && at === i + 1 ? 'step' : undefined} aria-label={'Chapter ' + (i + 1) + ': ' + c.caption} title={c.caption} onClick={() => jump(i)}>
          <span className="wt-track" aria-hidden="true"><i style={{ transform: `scaleX(${still ? 1 : fill})` }}/></span><span className="wt-title">{c.title}</span></button></li>; })}</ol>
      {!still && <span className="wt-time">{clock(elapsed)} / {clock(total)}</span>}
    </figcaption>
    <p className="wt-caption" aria-live="polite">
      <svg className="lp-guide" viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="24" r="24" fill="var(--mark-soft)"/>
        <path d="M8 42Q24 19 40 42Q24 54 8 42M10 27V18A14 14 0 0 1 38 18V27Z" fill="var(--text)"/>
        <ellipse cx="24" cy="21" rx="11" ry="13" fill="var(--surface)"/>
        <path d="M12 20Q20 18 24 12Q27 17 36 18Q32 1 19 8Z" fill="var(--text)"/>
        <path d="M20 21v2m8-2v2m-7 4q3 3 6 0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none"/>
      </svg>{started && current ? current.caption : 'Play to watch ' + chapters.length + ' steps of the conversation.'}</p>
  </figure>;
}
