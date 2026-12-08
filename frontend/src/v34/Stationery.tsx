import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Pause, Play } from 'lucide-react';
import type { Template } from '@agentkit/domain';
import { reduceMotion } from './ui';

/* ---------- Shared looping: pauses off-screen, in a hidden tab, or when the person pauses it; still under reduced motion ---------- */

const pauseKey = 'wk-illustrations-paused';
const readPaused = () => { try { return localStorage.getItem(pauseKey) === '1'; } catch { return false; } };

/** Whether an illustration should be moving now. The pause choice is shared by every illustration and remembered. */
export function useLoop(ref: RefObject<Element>) {
  const [visible, setVisible] = useState(true);
  const [shown, setShown] = useState(() => typeof document === 'undefined' || !document.hidden);
  const [paused, setPausedState] = useState(readPaused);
  useEffect(() => {
    const el = ref.current;
    const io = el && typeof IntersectionObserver === 'function' ? new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.1 }) : undefined;
    if (el && io) io.observe(el);
    const vis = () => setShown(!document.hidden);
    const sync = () => setPausedState(readPaused());
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('wk-illustrations', sync);
    return () => { io?.disconnect(); document.removeEventListener('visibilitychange', vis); window.removeEventListener('wk-illustrations', sync); };
  }, []);
  const setPaused = (v: boolean) => { try { localStorage.setItem(pauseKey, v ? '1' : '0'); } catch { /* the choice still applies to this page */ } setPausedState(v); window.dispatchEvent(new Event('wk-illustrations')); };
  const still = reduceMotion();
  return { running: !still && !paused && visible && shown, paused, still, setPaused };
}

/** An illustration with a pause control (WCAG 2.2.2) that stays out of sight until it receives keyboard focus. There is none
 *  when motion is reduced, since nothing moves. */
function Looping({ className, label, children, extra }: { className: string; label: string; children: (running: boolean) => ReactNode; extra?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const loop = useLoop(ref);
  return <span ref={ref} className={'ill ' + className + (loop.running ? '' : ' halted') + (extra ? ' ' + extra : '')}>
    {children(loop.running)}
    {!loop.still && <button type="button" className="ill-toggle reveal-on-focus" aria-pressed={loop.paused} aria-label={(loop.paused ? 'Play ' : 'Pause ') + label} title={loop.paused ? 'Play animation' : 'Pause animation'} onClick={() => loop.setPaused(!loop.paused)}>{loop.paused ? <Play size={10}/> : <Pause size={10}/>}</button>}
  </span>;
}

/**
 * An enquiry becomes an opportunity: a conversation bubble with a typing indicator moves into a compact application,
 * which resolves into a customer profile with an appointment and a quiet confirmation. Plays once, then settles.
 */
export function EnquiryToOutcome({ settled }: { settled: boolean }) {
  return <Looping className="eo-wrap" label="enquiry illustration" extra={settled ? 'settled' : ''}>{() => <EnquiryArt/>}</Looping>;
}

/**
 * One loop tells the whole product: a customer types an enquiry, it travels to the assistant, the assistant reads it into
 * three fields, and an opportunity card assembles itself with a chosen time and a confirmation. The base styles are the
 * finished frame, so a settled or reduced-motion illustration shows the outcome, still.
 */
function EnquiryArt() {
  const id = useId();
  const u = (n: string) => 'url(#' + id + n + ')';
  return <svg className="eo eo2" viewBox="0 0 392 118" role="img" aria-label="A customer enquiry travels to an AI assistant, which turns it into an organised customer card with a confirmed appointment">
    <defs>
      <linearGradient id={id + 'bubble'} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#fff"/><stop offset="1" stopColor="#fff1e8"/></linearGradient>
      <linearGradient id={id + 'core'} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#ff9a62"/><stop offset=".45" stopColor="#f0603a"/><stop offset="1" stopColor="#e0384f"/></linearGradient>
      <radialGradient id={id + 'halo'}><stop stopColor="#ff9a76" stopOpacity=".45"/><stop offset="1" stopColor="#ff9a76" stopOpacity="0"/></radialGradient>
      <filter id={id + 'soft'} x="-30%" y="-30%" width="160%" height="180%"><feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#8a3a1c" floodOpacity=".14"/></filter>
    </defs>
    <ellipse cx="196" cy="113" rx="176" ry="3" fill="#8a4a2c" opacity=".08"/>
    <path className="eo2-path" d="M122 52C146 26 168 26 178 44" fill="none" stroke="#f1b79f" strokeWidth="1.6" strokeDasharray="2 5" strokeLinecap="round"/>
    <path className="eo2-path out" d="M222 58C236 72 244 72 254 66" fill="none" stroke="#f1b79f" strokeWidth="1.6" strokeDasharray="2 5" strokeLinecap="round"/>
    <g className="eo2-bubble" filter={u('soft')}>
      <path d="M32 24h70c9 0 16 7 16 16v22c0 9-7 16-16 16H58l-12 10.5c-1.4 1.2-3.6.2-3.6-1.6V78H32c-9 0-16-7-16-16V40c0-9 7-16 16-16Z" fill={u('bubble')} stroke="#f1d3c3"/>
      <circle className="eo2-dot d1" cx="49" cy="51" r="4.6" fill="#e8734d"/>
      <circle className="eo2-dot d2" cx="67" cy="51" r="4.6" fill="#ef8a62"/>
      <circle className="eo2-dot d3" cx="85" cy="51" r="4.6" fill="#f4a07c"/>
    </g>
    <g className="eo2-packet" aria-hidden="true"><rect x="60" y="45" width="16" height="12" rx="4" fill="#e8734d"/><path d="M63 51h10" stroke="#fff" strokeWidth="2" strokeLinecap="round"/></g>
    <g className="eo2-core">
      <circle className="eo2-halo" cx="200" cy="52" r="40" fill={u('halo')}/>
      <circle className="eo2-ring" cx="200" cy="52" r="31" fill="none" stroke="#f3a383" strokeWidth="1.6" strokeDasharray="3 6" strokeLinecap="round"/>
      <circle cx="200" cy="52" r="23" fill={u('core')} filter={u('soft')}/>
      <path className="eo2-spark" d="M200 39.5c1.3 6.2 4.4 9.3 10.6 10.6-6.2 1.3-9.3 4.4-10.6 10.6-1.3-6.2-4.4-9.3-10.6-10.6 6.2-1.3 9.3-4.4 10.6-10.6Z" fill="#fff"/>
      <circle cx="209.5" cy="42.5" r="2" fill="#fff" opacity=".85"/>
    </g>
    {[0, 1, 2].map(i => <rect key={i} className={'eo2-bit b' + i} x="194" y="49" width="12" height="6" rx="3" fill={['#e8734d', '#f2a07c', '#e0384f'][i]} aria-hidden="true"/>)}
    <g className="eo2-card" filter={u('soft')}>
      <rect x="254" y="12" width="124" height="92" rx="15" fill="#fff" stroke="#f0dcd0"/>
      <g className="eo2-person"><circle cx="275" cy="34" r="11" fill="#ffe4d6"/><circle cx="275" cy="31" r="4" fill="#e8734d"/><path d="M267.2 41.6c1.7-4.4 4.6-6.4 7.8-6.4s6.1 2 7.8 6.4" fill="#e8734d"/></g>
      <path className="eo2-line l1" d="M293 29h56" pathLength="1" stroke="#f0cdbb" strokeWidth="5" strokeLinecap="round"/>
      <path className="eo2-line l2" d="M293 40h36" pathLength="1" stroke="#f6e1d6" strokeWidth="5" strokeLinecap="round"/>
      <rect x="266" y="56" width="30" height="18" rx="6" fill="#fbf0e9"/>
      <rect className="eo2-slot" x="301" y="56" width="30" height="18" rx="6" fill="#ef6a3f"/>
      <path className="eo2-slot-mark" d="M310 65h12" stroke="#fff" strokeWidth="2.2" strokeLinecap="round"/>
      <rect x="336" y="56" width="30" height="18" rx="6" fill="#fbf0e9"/>
      <path d="M266 90h44" stroke="#f6e7de" strokeWidth="5" strokeLinecap="round"/>
    </g>
    <g className="eo2-done">
      <circle cx="376" cy="14" r="11" fill="#1f9a55" stroke="#fffaf6" strokeWidth="3"/>
      <path className="eo2-check" d="m371.4 14.2 3.2 3.2 5.8-6.2" pathLength="1" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
    </g>
  </svg>;
}

/**
 * The researcher: a professional in a tailored blazer, holding a tablet with the client's notes. One calm, seamless loop
 * with two expressions: she looks up, considering what she has read, then looks down to the tablet on her right and
 * smiles, as if the picture has come together. Decorative; it never holds the findings back. Still (the conclusion) under
 * reduced motion.
 */
export function Researcher() {
  return <Looping className="rs-wrap rz-wrap" label="researcher illustration">{() => <ResearcherArt/>}</Looping>;
}

function ResearcherArt() {
  const id = useId().replace(/:/g, '');
  const u = (n: string) => 'url(#' + id + n + ')';
  const eye = (cx: number, side: string) => <g className="rz-eye">
    <clipPath id={id + 'eye' + side}><path d={`M${cx - 7.6} 95Q${cx} 87.2 ${cx + 7.6} 95Q${cx} 101.2 ${cx - 7.6} 95Z`}/></clipPath>
    <path d={`M${cx - 7.2} 89.6Q${cx} 84.2 ${cx + 7.2} 89.6`} fill="none" stroke="#b97f66" strokeOpacity=".45" strokeWidth="1"/>
    <path d={`M${cx - 7.6} 95Q${cx} 87.2 ${cx + 7.6} 95Q${cx} 101.2 ${cx - 7.6} 95Z`} fill="#fbf7f3"/>
    <g clipPath={u('eye' + side)}>
      <g className="rz-iris">
        <circle cx={cx} cy="95" r="3.9" fill={u('iris')}/>
        <circle cx={cx} cy="95" r="1.8" fill="#170f10"/>
        <circle cx={cx + 1.3} cy="93.6" r=".95" fill="#fff"/>
      </g>
      <path className="rz-lid" d={`M${cx - 9} 80H${cx + 9}V95H${cx + 7.6}Q${cx} 87.2 ${cx - 7.6} 95H${cx - 9}Z`} fill={u('lid')}/>
    </g>
    <path className="rz-lid" d={`M${cx - 8.2} 95.2Q${cx} 86.6 ${cx + 8.2} 95.2`} fill="none" stroke="#2a1a18" strokeWidth="1.7" strokeLinecap="round"/>
    <path d={`M${cx - 6} 98.6Q${cx} 101 ${cx + 6} 98.6`} fill="none" stroke="#c28a72" strokeOpacity=".5" strokeWidth=".8" strokeLinecap="round"/>
  </g>;
  return <svg className="rs rz" viewBox="0 0 220 250" role="img" aria-label="A researcher in a blazer considers the findings, then looks at her tablet and smiles">
    <defs>
      <linearGradient id={id + 'fade'} gradientUnits="userSpaceOnUse" x1="0" y1="206" x2="0" y2="250"><stop stopColor="#fff"/><stop offset="1" stopColor="#000"/></linearGradient>
      <mask id={id + 'm'}><rect width="220" height="250" fill={u('fade')}/></mask>
      <radialGradient id={id + 'skin'} cx=".42" cy=".36" r=".72"><stop stopColor="#f6d8c4"/><stop offset=".62" stopColor="#edc3a8"/><stop offset="1" stopColor="#d9a588"/></radialGradient>
      <linearGradient id={id + 'lid'} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#efc8ae"/><stop offset="1" stopColor="#e4b497"/></linearGradient>
      <linearGradient id={id + 'neck'} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#d49c80"/><stop offset=".5" stopColor="#e9bea3"/><stop offset="1" stopColor="#edc6ad"/></linearGradient>
      <linearGradient id={id + 'hair'} x1="0" y1="0" x2=".4" y2="1"><stop stopColor="#4a3029"/><stop offset=".55" stopColor="#2f1d1a"/><stop offset="1" stopColor="#21141379"/></linearGradient>
      <linearGradient id={id + 'hairFront'} x1="0" y1="0" x2="1" y2=".6"><stop stopColor="#5b3a30"/><stop offset=".6" stopColor="#3a2420"/><stop offset="1" stopColor="#2a1917"/></linearGradient>
      <radialGradient id={id + 'iris'} cx=".4" cy=".35" r=".7"><stop stopColor="#8a5a3c"/><stop offset="1" stopColor="#3f2418"/></radialGradient>
      <linearGradient id={id + 'blazer'} x1="0" y1="0" x2=".2" y2="1"><stop stopColor="#46506a"/><stop offset=".55" stopColor="#343c52"/><stop offset="1" stopColor="#262c3d"/></linearGradient>
      <linearGradient id={id + 'lapel'} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#56617d"/><stop offset="1" stopColor="#3b435a"/></linearGradient>
      <linearGradient id={id + 'blouse'} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#fffaf4"/><stop offset="1" stopColor="#efe5da"/></linearGradient>
      <linearGradient id={id + 'screen'} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fffdfa"/><stop offset="1" stopColor="#f3ebe3"/></linearGradient>
      <radialGradient id={id + 'lip'} cx=".5" cy=".3" r=".8"><stop stopColor="#d4867a"/><stop offset="1" stopColor="#b2645b"/></radialGradient>
      <filter id={id + 'soft'} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.2"/></filter>
    </defs>
    <g mask={u('m')}>
      {/* Hair that falls behind the shoulders turns with the head */}
      <path className="rz-turn" d="M66 96C60 58 84 34 112 34s52 24 46 62c-2 22 2 42 10 58-12 7-28 6-38-3H90c-10 9-26 10-38 3 8-16 16-36 14-58Z" fill={u('hair')}/>
      {/* Blazer, blouse and lapels */}
      <path d="M26 252c0-48 12-74 40-86l26-9 18 22 18-22 26 9c28 12 40 38 40 86Z" fill={u('blazer')}/>
      <path d="M92 157 110 206 128 157c-5 6-11 9-18 9s-13-3-18-9Z" fill={u('blouse')}/>
      <path d="M92 157c4 6 10 9 18 9s14-3 18-9" fill="none" stroke="#e2d4c6" strokeWidth="1.2"/>
      <path d="M92 157 78 166l20 52 12-12Z" fill={u('lapel')}/>
      <path d="m128 157 14 9-20 52-12-12Z" fill={u('lapel')}/>
      <path d="M92 157 78 166l20 52M128 157l14 9-20 52" fill="none" stroke="#6c7896" strokeOpacity=".55" strokeWidth="1"/>
      <circle cx="104" cy="232" r="2" fill="#20253350"/>
      {/* Neck, with the shadow the jaw casts */}
      <path d="M98 124h24v30c0 7-5 12-12 14-7-2-12-7-12-14Z" fill={u('neck')}/>
      <ellipse cx="110" cy="132" rx="14" ry="7" fill="#b47a60" opacity=".38" filter={u('soft')}/>
      <path d="M96 158c4 5 9 7.6 14 7.6s10-2.6 14-7.6" fill="none" stroke="#d6b06a" strokeWidth="1.1"/>
      <circle cx="110" cy="166" r="1.8" fill="#e3bd70"/>
      {/* The arm and hand holding the tablet */}
      <path d="M60 186c6 26 22 38 50 38" fill="none" stroke={u('blazer')} strokeWidth="21" strokeLinecap="round"/>
      <path d="M60 186c6 26 22 38 50 38" fill="none" stroke="#5a6684" strokeOpacity=".35" strokeWidth="1" transform="translate(0 -10)"/>
      <g className="rz-tablet">
        <g transform="rotate(-10 140 206)">
          <rect x="112" y="186" width="58" height="40" rx="7" fill="#232733"/>
          <rect x="115.5" y="189.5" width="51" height="33" rx="4" fill={u('screen')}/>
          <rect className="rz-glow" x="115.5" y="189.5" width="51" height="33" rx="4" fill="#ffd9c4" opacity="0"/>
          <path d="M121 197h26M121 204h34M121 211h20" stroke="#e7d7ca" strokeWidth="3" strokeLinecap="round"/>
          <circle cx="158" cy="214" r="4.6" fill="#e9643f"/><path d="m155.8 214 1.6 1.6 3-3.2" fill="none" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
        </g>
        <path d="M104 214c4-6 10-8 15-6l6 2c2.4 1 2.6 4 .4 5.2l-4 2.4 5 .6c2.4.4 2.6 3.6.2 4.4l-9 2.6c-6 1.6-12-1-14.6-5.2-1-1.8-.6-4 1-6Z" fill={u('skin')} stroke="#d09c80" strokeWidth=".8"/>
      </g>
      {/* The head: face, features and front hair turn together */}
      <g className="rz-turn">
        <ellipse cx="74.5" cy="98" rx="5" ry="8" fill="#e2b093"/>
        <ellipse cx="145.5" cy="98" rx="5" ry="8" fill="#e2b093"/>
        <path d="M110 52c24 0 36.5 18 36.5 42 0 26-16 46-36.5 48-20.5-2-36.5-22-36.5-48 0-24 12.5-42 36.5-42Z" fill={u('skin')}/>
        <path d="M82 120c6 13 16 21 28 22 12-1 22-9 28-22-7 8-16 12.4-28 12.4S89 128 82 120Z" fill="#c98d70" opacity=".28"/>
        <circle cx="75.6" cy="108.5" r="2" fill="#e8c47a"/><circle cx="144.4" cy="108.5" r="2" fill="#e8c47a"/>
        <g className="rz-face">
          <ellipse className="rz-blush" cx="91" cy="110" rx="7" ry="4" fill="#e8907c" opacity=".2"/>
          <ellipse className="rz-blush" cx="129" cy="110" rx="7" ry="4" fill="#e8907c" opacity=".2"/>
          <g className="rz-brows" fill="none" stroke="#33211d" strokeWidth="2.3" strokeLinecap="round">
            <path d="M88 85.4c5-3.6 10.6-4 16-1.4"/><path d="M116 84c5.4-2.6 11-2.2 16 1.4"/>
          </g>
          {eye(96, 'l')}{eye(124, 'r')}
          <path d="M110 99c-.6 6-1.8 9.6-4 11.8 1.8 1.6 4.4 1.8 6.6.8" fill="none" stroke="#c48a70" strokeWidth="1.3" strokeLinecap="round" opacity=".8"/>
          <path d="M106.4 112.2c1.2.6 2.4.6 3.4.2M113.4 112.2c-.9.5-2 .6-3 .2" fill="none" stroke="#b7795f" strokeWidth=".9" strokeLinecap="round" opacity=".6"/>
          <g className="rz-mouth-a">
            <path d="M101.6 121.2c3-2.4 5.8-2.6 8.4-1.4 2.6-1.2 5.4-1 8.4 1.4-5.6 1.2-11.2 1.2-16.8 0Z" fill="#b5675d"/>
            <path d="M101.6 121.2c5.6 1.2 11.2 1.2 16.8 0-2.4 3.8-5.4 5.2-8.4 5.2s-6-1.4-8.4-5.2Z" fill={u('lip')}/>
            <path d="M104.8 124.2c3.2.9 6.4.9 9.6 0" stroke="#fff" strokeOpacity=".28" strokeWidth=".9" fill="none" strokeLinecap="round"/>
          </g>
          <g className="rz-mouth-b">
            <path d="M99.4 119.2c3.6-1 7-.6 10.6.6 3.6-1.2 7-1.6 10.6-.6-6.6 4.6-14.6 4.6-21.2 0Z" fill="#b5675d"/>
            <path d="M99.4 119.2c6.6 4.6 14.6 4.6 21.2 0-2.4 5.8-6.2 8.2-10.6 8.2s-8.2-2.4-10.6-8.2Z" fill={u('lip')}/>
            <path d="M102.6 121.4c4.6 2.4 10.2 2.4 14.8 0-1 1.6-3.8 2.8-7.4 2.8s-6.4-1.2-7.4-2.8Z" fill="#fffaf5" opacity=".92"/>
            <path d="M97.8 118.2c.5.8.6 1.8.2 2.6M122.2 118.2c-.5.8-.6 1.8-.2 2.6" fill="none" stroke="#c28468" strokeWidth=".9" strokeLinecap="round"/>
          </g>
        </g>
        <path d="M73 100c-6-36 12-58 39-58 26 0 43 20 37.6 52-3.6-15-12-26-24.6-31.6-9.6 9.2-27.6 14.6-44.6 15.6-3 6-5.4 13.6-7.4 22Z" fill={u('hairFront')}/>
        <path d="M125 62.6c10.4 6.4 18 16.6 22.6 30.4" fill="none" stroke="#7a5446" strokeWidth="1.6" strokeLinecap="round" opacity=".55"/>
        <path d="M118 50c-10 9-24 15-40 17" fill="none" stroke="#7a5446" strokeWidth="1.3" strokeLinecap="round" opacity=".45"/>
        <path d="M74.6 84c-3 16-1.6 34 6 48-6-3-10-12-11.4-24-.8-8 1.4-17 5.4-24Z" fill={u('hairFront')}/>
        <path d="M146 82c3.6 15 2.6 32-4 47 5.8-3.6 9.4-12.6 10.4-24 .6-8-2-16-6.4-23Z" fill={u('hairFront')}/>
      </g>
    </g>
  </svg>;
}

type Archetype = 'consult' | 'profile' | 'knowledge' | 'document' | 'briefing' | 'approval' | 'quote' | 'shop' | 'outreach';

export function archetypeOf(t: Template, caps: string[]): Archetype {
  if (t.id === 'leads') return caps.includes('book') || caps.includes('consult') ? 'consult' : 'profile';
  if (t.id === 'knowledge') return 'knowledge';
  if (t.id === 'shopify') return 'shop';
  if (t.id === 'reactivation') return 'outreach';
  if (t.id === 'briefing') return 'briefing';
  if (t.id === 'requests') return caps.includes('quote') ? 'quote' : 'approval';
  return 'document';
}

/**
 * A miniature product emblem for the prepared solution: one application silhouette whose contents say what it does, with one
 * finishing detail and the client's initial as the last, personal touch. Without a run, the finishing detail is a prepared
 * state, never a completed business action.
 */
export function ProductEmblem(props: { t: Template; caps: string[]; ran: boolean; client?: string; accent?: string }) {
  return <Looping className="pe-wrap" label="solution illustration">{() => <EmblemArt {...props}/>}</Looping>;
}

function EmblemArt({ t, caps, ran, client, accent }: { t: Template; caps: string[]; ran: boolean; client?: string; accent?: string }) {
  const id = useId();
  const kind = archetypeOf(t, caps);
  const ink = accent ?? '#3d3437';
  return <svg className={'pe kind-' + kind + (ran ? ' ran' : ' prepared')} viewBox="0 0 220 170" role="img"
    aria-label={(ran ? 'The prepared ' : 'A prepared preview of the ') + t.name + (client ? ' for ' + client : '') + (ran ? ', with the result of your session' : ', not run')}>
    <defs>
      <linearGradient id={id + 'face'} x1="0" y1="0" x2=".3" y2="1"><stop stopColor="#ffffff"/><stop offset="1" stopColor="#f9f2ea"/></linearGradient>
      <linearGradient id={id + 'edge'} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#efe2d5"/><stop offset="1" stopColor="#e3d2c2"/></linearGradient>
      <filter id={id + 'lift'} x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="10" stdDeviation="9" floodColor="#6b432d" floodOpacity=".14"/></filter>
    </defs>
    <ellipse cx="110" cy="160" rx="70" ry="4" fill="#6b432d" opacity=".08"/>
    <g className="pe-body" filter={'url(#' + id + 'lift)'}>
      <rect x="38" y="20" width="144" height="128" rx="24" fill={'url(#' + id + 'edge)'}/>
      <rect x="38" y="16" width="144" height="128" rx="24" fill={'url(#' + id + 'face)'} stroke="#eddccd"/>
      <path d="M38 44h144" stroke="#f2e6db"/>
      <path className="pe-title" d="M94 30.5h32" stroke="#efe0d4" strokeWidth="5" strokeLinecap="round"/>
      {kind !== 'profile' && <circle className="pe-status" cx="162.5" cy="30.5" r="3.6" fill={ran ? '#7fbf93' : '#e6cbbb'}/>}
      <g className="pe-content">{content(kind)}</g>
    </g>
    <g className="pe-finish">{finish(kind, ran)}</g>
    {client && <g className="pe-client">
      <rect x="50" y="23" width="15" height="15" rx="5" fill={ink}/>
      <text x="57.5" y="34" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#fff" aria-hidden="true">{client.trim().charAt(0).toUpperCase()}</text>
    </g>}
  </svg>;
}

const soft = '#f3e7dd', line = '#e8d6c9', warm = '#d98a6c', accentOrange = '#e9643f';

function content(kind: Archetype) {
  switch (kind) {
    case 'consult': case 'profile': return <>
      <circle cx="66" cy="68" r="12" fill="#fbe6dc"/><circle cx="66" cy="64.5" r="4.4" fill={warm}/><path d="M57.6 76.6c1.8-5 5-7.4 8.4-7.4s6.6 2.4 8.4 7.4" fill={warm}/>
      <path d="M86 62.5h50M86 72.5h34" stroke={line} strokeWidth="5" strokeLinecap="round"/>
      {kind === 'consult' ? [0, 1, 2, 3, 4].map(i => <rect key={i} x={54 + i * 23} y="96" width="18" height="28" rx="6" fill={i === 2 ? 'none' : soft}/>) : <path d="M54 100h112M54 112h84M54 124h96" stroke={soft} strokeWidth="6" strokeLinecap="round"/>}
    </>;
    case 'knowledge': return <>
      <path d="M58 56h62c4.4 0 8 3.6 8 8v6c0 4.4-3.6 8-8 8H76l-7 6v-6h-11c-4.4 0-8-3.6-8-8v-6c0-4.4 3.6-8 8-8Z" fill="#fbe6dc"/>
      <path d="M62 66.5h44" stroke={warm} strokeWidth="4" strokeLinecap="round" opacity=".7"/>
      <path d="M100 96h56M100 108h40M100 120h48" stroke={line} strokeWidth="5" strokeLinecap="round"/>
      <path d="M56 94c6-3 13-3 19 0v32c-6-3-13-3-19 0Zm19 0c6-3 13-3 19 0v32c-6-3-13-3-19 0Z" fill={soft} stroke={line} strokeLinejoin="round"/>
    </>;
    case 'document': return <>
      <path d="M62 54h40l14 14v62c0 3.3-2.7 6-6 6H62c-3.3 0-6-2.7-6-6V60c0-3.3 2.7-6 6-6Z" fill="#fffaf5" stroke={line}/>
      <path d="M102 54v10c0 2.2 1.8 4 4 4h10" fill="none" stroke={line}/>
      <path d="M66 80h32M66 92h40M66 104h26M66 116h36" stroke={soft} strokeWidth="5" strokeLinecap="round"/>
      <path d="M132 80h28M132 98h22M132 116h26" stroke={line} strokeWidth="5" strokeLinecap="round"/>
    </>;
    case 'briefing': return <>
      {[30, 44, 36, 58, 50, 70].map((h, i) => <rect key={i} x={58 + i * 18} y={132 - h} width="11" height={h} rx="4" fill={i === 5 ? 'none' : soft}/>)}
      <path d="M58 64h40M58 74h26" stroke={line} strokeWidth="5" strokeLinecap="round"/>
    </>;
    case 'approval': return <>
      <rect x="54" y="56" width="112" height="40" rx="10" fill="#fffaf5" stroke={line}/>
      <circle cx="72" cy="76" r="8" fill="#fbe6dc"/><path d="M88 70h52M88 82h34" stroke={line} strokeWidth="5" strokeLinecap="round"/>
      <path d="M58 112h10M58 126h10" stroke={soft} strokeWidth="6" strokeLinecap="round"/><path d="M76 112h50M76 126h36" stroke={soft} strokeWidth="5" strokeLinecap="round"/>
    </>;
    case 'quote': return <>
      {[0, 1, 2].map(i => <g key={i}><path d={`M56 ${62 + i * 16}h56`} stroke={line} strokeWidth="5" strokeLinecap="round"/><path d={`M130 ${62 + i * 16}h30`} stroke={soft} strokeWidth="5" strokeLinecap="round"/></g>)}
      <path d="M54 108h112" stroke={line}/><path d="M56 124h40" stroke={line} strokeWidth="5" strokeLinecap="round"/>
    </>;
    case 'shop': return <>
      <rect x="54" y="56" width="50" height="46" rx="10" fill={soft}/><rect x="116" y="56" width="50" height="46" rx="10" fill={soft}/>
      <path d="M66 74c4-6 12-8 18-4m48 4c4-6 12-8 18-4" stroke={warm} strokeWidth="3" fill="none" strokeLinecap="round" opacity=".6"/>
      <path d="M56 116h34M118 116h30M56 128h22M118 128h22" stroke={line} strokeWidth="5" strokeLinecap="round"/>
    </>;
    case 'outreach': return <>
      <path d="M58 58h50c3.3 0 6 2.7 6 6v10c0 3.3-2.7 6-6 6H70l-6 5v-5h-6c-3.3 0-6-2.7-6-6V64c0-3.3 2.7-6 6-6Z" fill="#fbe6dc"/>
      <path d="M112 90h50c3.3 0 6 2.7 6 6v10c0 3.3-2.7 6-6 6h-6v5l-6-5h-38c-3.3 0-6-2.7-6-6V96c0-3.3 2.7-6 6-6Z" fill={soft}/>
      <path d="M60 128h80" stroke={line} strokeWidth="2" strokeDasharray="2 5" strokeLinecap="round"/>
      {[60, 100, 140].map((x, i) => <circle key={x} cx={x} cy="128" r="4.2" fill={i === 2 ? 'none' : line}/>)}
    </>;
  }
}

/** The one detail that completes the emblem: an appointment, a citation, a validated field, a new high, a decision, a total, a pick or a sent step. */
function finish(kind: Archetype, ran: boolean) {
  const on = ran ? accentOrange : '#e6cbbb';
  const tick = (x: number, y: number) => ran && <path className="pe-tick" d={`m${x - 3.6} ${y} 2.6 2.6 4.8-5`} pathLength="1" fill="none" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"/>;
  switch (kind) {
    case 'consult': return <><rect x="100" y="96" width="18" height="28" rx="6" fill={on}/>{ran ? tick(109, 109.5) : <path d="M104.5 110h9" stroke="#fff" strokeWidth="2" strokeLinecap="round"/>}</>;
    case 'profile': return <><circle cx="164" cy="30" r="9" fill={on}/>{tick(164, 30)}</>;
    case 'knowledge': return <><rect x="137" y="56" width="22" height="16" rx="6" fill={on}/><path d="M144 64h8" stroke="#fff" strokeWidth="2.2" strokeLinecap="round"/></>;
    case 'document': return <><circle cx="116" cy="124" r="10" fill={on}/>{ran ? tick(116, 124) : <path d="M111.5 124h9" stroke="#fff" strokeWidth="2" strokeLinecap="round"/>}</>;
    case 'briefing': return <><rect x="148" y="62" width="11" height="70" rx="4" fill={on}/><path d="M60 98l30-14 24 8 36-26" fill="none" stroke={ran ? '#b9533a' : '#d9bba9'} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" opacity=".7"/></>;
    case 'approval': return <><rect x="132" y="104" width="34" height="28" rx="8" fill={on}/>{ran ? tick(149, 118) : <path d="M143.5 118h11" stroke="#fff" strokeWidth="2" strokeLinecap="round"/>}</>;
    case 'quote': return <><rect x="118" y="116" width="48" height="16" rx="6" fill={on}/><path d="M128 124h28" stroke="#fff" strokeWidth="2.2" strokeLinecap="round"/></>;
    case 'shop': return <><circle cx="160" cy="58" r="10" fill={on}/><path d="M155.5 56.5h9l-1 6h-7Zm2 0c0-2.4 1-3.6 2.5-3.6s2.5 1.2 2.5 3.6" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round"/></>;
    case 'outreach': return <><circle cx="140" cy="128" r="6.5" fill={on}/>{ran && <path className="pe-tick" d="m137.4 128 1.8 1.8 3.4-3.6" pathLength="1" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>}</>;
  }
}
