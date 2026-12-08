import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { reduceMotion } from './ui';

/* v34 · Shared crafted primitives: the success mark, the inline highlight, a once-only typing sequence, the read-to-the-end
   gate, and the scene illustration for the experience's opening dialog. Styles live in v34.css. */

/**
 * The success mark: a rich green tile with depth, a soft sheen and a crisp white check. It pops in once when it first
 * appears (a spring, then the check draws); under reduced motion it is simply there.
 */
export function SuccessMark({ size = 20, className = '', label }: { size?: number; className?: string; label?: string }) {
  const id = useId().replace(/:/g, '');
  const u = (n: string) => `url(#${id}${n})`;
  return <svg className={'sm34 ' + className} width={size} height={size} viewBox="0 0 48 48" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} focusable="false">
    <defs>
      <linearGradient id={id + 'f'} x1="0" y1="0" x2=".25" y2="1"><stop stopColor="#6ee07c"/><stop offset=".48" stopColor="#25b350"/><stop offset="1" stopColor="#148a3b"/></linearGradient>
      <linearGradient id={id + 'r'} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#10803a"/><stop offset="1" stopColor="#0a5c27"/></linearGradient>
      <radialGradient id={id + 's'} cx=".3" cy=".16" r=".75"><stop stopColor="#fff" stopOpacity=".62"/><stop offset=".5" stopColor="#fff" stopOpacity=".08"/><stop offset="1" stopColor="#fff" stopOpacity="0"/></radialGradient>
      <linearGradient id={id + 't'} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#ffffff"/><stop offset="1" stopColor="#e6f6ea"/></linearGradient>
    </defs>
    <g className="sm34-body">
      <ellipse cx="24" cy="45" rx="15" ry="2.4" fill="#0b4d22" opacity=".18"/>
      <rect x="4" y="6.5" width="40" height="37" rx="12.5" fill={u('r')}/>
      <rect x="4" y="3.5" width="40" height="37" rx="12.5" fill={u('f')}/>
      <rect x="4" y="3.5" width="40" height="37" rx="12.5" fill={u('s')}/>
      <rect x="5" y="4.5" width="38" height="35" rx="11.5" fill="none" stroke="#fff" strokeOpacity=".32"/>
    </g>
    <path className="sm34-shadow" d="m14.6 23.6 6.4 6.3 12.6-13.4" fill="none" stroke="#0b6a2b" strokeOpacity=".42" strokeWidth="5.4" strokeLinecap="round" strokeLinejoin="round" transform="translate(0 1.6)"/>
    <path className="sm34-tick" d="m14.6 23.6 6.4 6.3 12.6-13.4" pathLength={1} fill="none" stroke={u('t')} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>;
}

/** The emphasis used sparingly: dark ember behind white text, fitted to the phrase, with a slightly hand-cut edge. */
export function Hl({ children }: { children: ReactNode }) {
  return <mark className="hl34">{children}</mark>;
}

const typedKey = 'wk-typed:';
const typedNow = new Set<string>();
const wasTyped = (key: string) => { if (typedNow.has(key)) return true; try { return sessionStorage.getItem(typedKey + key) === '1'; } catch { return false; } };
const rememberTyped = (key: string) => { typedNow.add(key); try { sessionStorage.setItem(typedKey + key, '1'); } catch { /* remembered for this page */ } };

/**
 * Types a sequence of text segments once, fast, in reading order. Each segment has its own speed (ms per character)
 * and a pause before it. Once a sequence has been typed in this browser session it renders whole, so re-renders and
 * routine navigation never replay it. Reduced motion renders it whole.
 */
export function useTyping(key: string, segments: { text: string; speed: number; pause: number }[]) {
  const total = segments.reduce((n, s) => n + s.text.length, 0);
  const instant = !key || !total || reduceMotion() || wasTyped(key);
  const [elapsed, setElapsed] = useState(instant ? Infinity : 0);
  const starts = useRef<number[]>([]);
  // Schedule: when each segment starts typing, in ms from the start.
  let t = 0;
  starts.current = segments.map(s => { t += s.pause; const at = t; t += s.text.length * s.speed; return at; });
  const end = t;
  useEffect(() => {
    if (instant) { setElapsed(Infinity); return; }
    setElapsed(0);
    let raf = 0;
    const t0 = performance.now();
    const tick = () => {
      const e = performance.now() - t0;
      setElapsed(e);
      if (e < end) raf = requestAnimationFrame(tick);
      else rememberTyped(key);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [key]);
  const shown = (i: number) => {
    const s = segments[i];
    if (!s) return 0;
    if (elapsed === Infinity) return s.text.length;
    return Math.max(0, Math.min(s.text.length, Math.floor((elapsed - starts.current[i]) / s.speed)));
  };
  const active = elapsed === Infinity ? -1 : segments.findIndex((s, i) => shown(i) < s.text.length);
  return { shown, active, done: active === -1, started: (i: number) => elapsed === Infinity || elapsed >= starts.current[i] };
}

/** One typed segment. The whole text is in the layout from the start (the untyped rest is transparent), so nothing moves
 *  while it types; assistive technology reads the whole text once. */
export function Typed({ text, n, caret }: { text: string; n: number; caret?: boolean }) {
  if (n >= text.length && !caret) return <>{text}</>;
  return <span className="ty34"><span className="sr-only">{text}</span><span aria-hidden="true">{text.slice(0, n)}{caret && <i className="ty34-caret"/>}<span className="ty34-rest">{text.slice(n)}</span></span></span>;
}

function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const s = getComputedStyle(p);
    if (/(auto|scroll|overlay)/.test(s.overflowY) && p.scrollHeight > p.clientHeight + 1) return p;
  }
  return null;
}

/**
 * Whether the end of a long, required review has been brought into view, in its own scroll container. Reaching the end
 * says the content was presented, not understood. Content that fits without scrolling counts at once. The state starts
 * again whenever `key` changes (the reviewed content changed).
 */
export function useReadToEnd(key: string) {
  const ref = useRef<HTMLSpanElement>(null);
  const [reached, setReached] = useState(false);
  useLayoutEffect(() => {
    setReached(false);
    const el = ref.current;
    if (!el || typeof IntersectionObserver !== 'function') { setReached(true); return; }
    const root = scrollParent(el);
    // The fixed Dock covers the bottom of the page, so the end must clear it to count as shown.
    const dock = root ? 0 : (document.querySelector('.step-dock')?.getBoundingClientRect().height ?? 0);
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setReached(true); io.disconnect(); } },
      { root, rootMargin: `0px 0px -${Math.round(dock)}px 0px`, threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, [key]);
  return { end: <span ref={ref} className="rte34" aria-hidden="true"/>, reached };
}

/* ---------- The experience's opening scene ---------- */

export type SceneKind = 'family' | 'customer' | 'question' | 'shopper' | 'list' | 'documents' | 'data' | 'request';
export type SceneCore = 'shield' | 'spark';
export type SceneResult = 'advisor' | 'appointment' | 'answer' | 'cart' | 'messages' | 'checklist' | 'briefing' | 'decision' | 'quote';

/**
 * Who arrives, what the solution does in the middle, and what they leave with, as one compact loop: a small signal travels
 * from the people to the solution and on to the result, which completes. Drawn per scenario from the template, so any
 * client gets a fitting picture (an insurer's is a family, health cover and the right advisor). Still under reduced motion.
 */
export function SceneArt({ who, core, result, label, accent }: { who: SceneKind; core: SceneCore; result: SceneResult; label: string; accent?: string }) {
  const id = useId().replace(/:/g, '');
  const u = (n: string) => `url(#${id}${n})`;
  const ink = accent ?? '#2f3a8f';
  return <svg className="sc34" viewBox="0 0 360 104" role="img" aria-label={label}>
    <defs>
      <linearGradient id={id + 'pink'} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#fff1ef"/><stop offset="1" stopColor="#fde0dc"/></linearGradient>
      <linearGradient id={id + 'lav'} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#f3efff"/><stop offset="1" stopColor="#e4dcff"/></linearGradient>
      <linearGradient id={id + 'mint'} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#eefbf2"/><stop offset="1" stopColor="#d5f3df"/></linearGradient>
      <linearGradient id={id + 'core'} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#8b7bff"/><stop offset="1" stopColor="#5b45e0"/></linearGradient>
      <linearGradient id={id + 'shield'} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#ff9a76"/><stop offset=".55" stopColor="#f0603a"/><stop offset="1" stopColor="#d8432b"/></linearGradient>
      <filter id={id + 'lift'} x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="3" stdDeviation="3.2" floodColor="#5b3a2a" floodOpacity=".13"/></filter>
    </defs>
    <path className="sc34-path a" d="M92 52h68" stroke="#e8b6a8" strokeWidth="1.6" strokeDasharray="2 5" strokeLinecap="round" fill="none"/>
    <path className="sc34-path b" d="M200 52h68" stroke="#b7ddc4" strokeWidth="1.6" strokeDasharray="2 5" strokeLinecap="round" fill="none"/>
    <circle className="sc34-dot a" cx="92" cy="52" r="3.6" fill="#f0603a"/>
    <circle className="sc34-dot b" cx="200" cy="52" r="3.6" fill="#2aa457"/>
    <g className="sc34-who" filter={u('lift')}><rect x="14" y="14" width="78" height="76" rx="20" fill={u('pink')} stroke="#f6cfc8"/>{whoArt(who)}</g>
    <g className="sc34-core" filter={u('lift')}>
      <rect x="150" y="16" width="60" height="72" rx="20" fill={u('lav')} stroke="#dcd2ff"/>
      <circle className="sc34-halo" cx="180" cy="52" r="24" fill="#8b7bff" opacity=".14"/>
      {core === 'shield' ? <g className="sc34-glyph">
        <path d="M180 34.5c5.6 3.4 11 4.6 15.6 4.8v10.2c0 9.6-6.4 16.4-15.6 20.6-9.2-4.2-15.6-11-15.6-20.6V39.3c4.6-.2 10-1.4 15.6-4.8Z" fill={u('shield')}/>
        <path d="M180 38.2c4.8 2.8 9.4 3.9 12.6 4.1v7.2c0 7.6-5 13.2-12.6 16.9Z" fill="#fff" opacity=".16"/>
        <path d="M180 60.5s-8.2-4.9-8.2-10.6c0-2.7 2-4.7 4.5-4.7 1.6 0 2.9.8 3.7 2.1.8-1.3 2.1-2.1 3.7-2.1 2.5 0 4.5 2 4.5 4.7 0 5.7-8.2 10.6-8.2 10.6Z" fill="#fff"/>
      </g> : <g className="sc34-glyph">
        <circle cx="180" cy="52" r="17" fill={u('core')}/>
        <path d="M180 41c1.2 5.6 4 8.4 9.6 9.6-5.6 1.2-8.4 4-9.6 9.6-1.2-5.6-4-8.4-9.6-9.6 5.6-1.2 8.4-4 9.6-9.6Z" fill="#fff"/>
      </g>}
    </g>
    <g className="sc34-result" filter={u('lift')}><rect x="268" y="14" width="78" height="76" rx="20" fill={u('mint')} stroke="#c3ebd0"/>{resultArt(result, ink)}</g>
    <g className="sc34-done">
      <circle cx="340" cy="20" r="9.5" fill="#22a24c" stroke="#fffaf6" strokeWidth="2.6"/>
      <path className="sc34-check" d="m335.8 20.2 2.9 2.9 5.4-5.8" pathLength={1} fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
    </g>
  </svg>;
}

/** A person, drawn simply: head, hair and shoulders, in warm skin and cloth tones. */
function person(x: number, y: number, s: number, skin: string, hair: string, cloth: string, key: string) {
  return <g key={key} transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-13 22c0-9 5.8-14 13-14s13 5 13 14Z" fill={cloth}/>
    <circle cx="0" cy="0" r="7.4" fill={skin}/>
    <path d="M-7.6 -.6c-.4-5.4 3-8.6 7.6-8.6s8 3.2 7.6 8.6c-2.2-2.8-5-4.2-8.6-4.4-1.8 2-4 3.6-6.6 4.4Z" fill={hair}/>
  </g>;
}

function whoArt(who: SceneKind) {
  switch (who) {
    case 'family': return <>
      {person(38, 44, 1.02, '#f1c9ad', '#3d2b24', '#e8734d', 'a')}
      {person(68, 42, 1.08, '#d9a585', '#2a211d', '#3c5a99', 'b')}
      {person(53, 58, .78, '#f6d3bb', '#5a3a2a', '#f2b33d', 'c')}
    </>;
    case 'customer': return <>{person(53, 46, 1.25, '#f1c9ad', '#3d2b24', '#e8734d', 'a')}</>;
    case 'question': return <>
      {person(44, 50, 1.15, '#e6b796', '#2a211d', '#3c5a99', 'a')}
      <path d="M58 26h20c3 0 5.4 2.4 5.4 5.4v8.2c0 3-2.4 5.4-5.4 5.4h-9l-5 4v-4H58c-3 0-5.4-2.4-5.4-5.4v-8.2C52.6 28.4 55 26 58 26Z" fill="#fff" stroke="#f2c7bc"/>
      <path d="M65.6 32.8c.4-2 2-3 3.8-3 2 0 3.6 1.3 3.6 3.1 0 2.6-3.4 2.6-3.4 5" fill="none" stroke="#e8734d" strokeWidth="2" strokeLinecap="round"/><circle cx="69.6" cy="41.2" r="1.2" fill="#e8734d"/>
    </>;
    case 'shopper': return <>
      {person(44, 46, 1.15, '#f1c9ad', '#5a3a2a', '#e8734d', 'a')}
      <path d="M62 50h18l-2 18H64Z" fill="#f2b33d"/><path d="M66 50v-3a5 5 0 0 1 10 0v3" fill="none" stroke="#c98a1c" strokeWidth="2"/>
    </>;
    case 'list': return <>{[0, 1, 2].map(i => <g key={i}><circle cx="34" cy={34 + i * 18} r="5.6" fill={['#e8734d', '#3c5a99', '#f2b33d'][i]}/><path d={`M45 ${34 + i * 18}h32`} stroke="#f0c2b6" strokeWidth="5" strokeLinecap="round"/></g>)}</>;
    case 'documents': return <>
      <rect x="30" y="30" width="34" height="44" rx="5" fill="#fff" stroke="#f0c2b6" transform="rotate(-8 47 52)"/>
      <rect x="40" y="27" width="34" height="44" rx="5" fill="#fff" stroke="#f0c2b6"/>
      <path d="M47 38h20M47 46h16M47 54h20M47 62h12" stroke="#f3cfc5" strokeWidth="3.4" strokeLinecap="round"/>
    </>;
    case 'data': return <>{[22, 34, 28, 44].map((h, i) => <rect key={i} x={30 + i * 13} y={74 - h} width="9" height={h} rx="3" fill={i === 3 ? '#e8734d' : '#f3c4b6'}/>)}</>;
    case 'request': return <>
      <rect x="28" y="28" width="50" height="48" rx="8" fill="#fff" stroke="#f0c2b6"/>
      <circle cx="40" cy="41" r="5.4" fill="#e8734d"/><path d="M50 39h20M50 45h12M36 58h34M36 66h24" stroke="#f3cfc5" strokeWidth="3.4" strokeLinecap="round"/>
    </>;
  }
}

function resultArt(result: SceneResult, ink: string) {
  switch (result) {
    case 'advisor': return <>
      {person(296, 44, 1.12, '#d9a585', '#2a211d', ink, 'adv')}
      <path d="M285.4 41.6a10.6 10.6 0 0 1 21.2 0" fill="none" stroke="#2a211d" strokeWidth="1.8"/><rect x="283.4" y="40" width="3.6" height="6" rx="1.6" fill="#2a211d"/>
      <rect x="306" y="56" width="30" height="24" rx="6" fill="#fff" stroke="#bfe5cb"/><rect x="306" y="56" width="30" height="7.6" rx="3.8" fill="#2aa457"/>
      <path d="M313 71.4h16" stroke="#cbe9d5" strokeWidth="3.4" strokeLinecap="round"/>
    </>;
    case 'appointment': return <>
      <rect x="284" y="30" width="46" height="46" rx="10" fill="#fff" stroke="#bfe5cb"/><rect x="284" y="30" width="46" height="12" rx="6" fill="#2aa457"/>
      {[0, 1, 2].map(i => <rect key={i} x={291 + i * 12} y="50" width="8" height="8" rx="2.4" fill={i === 1 ? '#2aa457' : '#dff3e6'}/>)}<path d="M291 66h30" stroke="#dff3e6" strokeWidth="3.4" strokeLinecap="round"/>
    </>;
    case 'answer': return <>
      <path d="M284 30h40c3.3 0 6 2.7 6 6v20c0 3.3-2.7 6-6 6h-26l-8 6v-6h-6c-3.3 0-6-2.7-6-6V36c0-3.3 2.7-6 6-6Z" fill="#fff" stroke="#bfe5cb"/>
      <path d="M288 40h30M288 47h22" stroke="#cbe9d5" strokeWidth="3.4" strokeLinecap="round"/><rect x="288" y="52" width="20" height="6" rx="3" fill="#2aa457" opacity=".85"/>
    </>;
    case 'cart': return <>
      <path d="M282 36h7l6 26h26l5-18h-33" fill="none" stroke="#2aa457" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/>
      <rect x="296" y="42" width="10" height="10" rx="2.6" fill="#f2b33d"/><rect x="309" y="40" width="10" height="12" rx="2.6" fill="#e8734d"/>
      <circle cx="298" cy="70" r="3.2" fill="#2aa457"/><circle cx="318" cy="70" r="3.2" fill="#2aa457"/>
    </>;
    case 'messages': return <>{[0, 1].map(i => <g key={i}><rect x={282 + i * 8} y={32 + i * 20} width="38" height="16" rx="6" fill="#fff" stroke="#bfe5cb"/><path d={`M${288 + i * 8} ${40 + i * 20}h20`} stroke="#cbe9d5" strokeWidth="3" strokeLinecap="round"/></g>)}</>;
    case 'checklist': return <>{[0, 1, 2].map(i => <g key={i}><rect x="284" y={32 + i * 15} width="10" height="10" rx="3" fill={i < 2 ? '#2aa457' : '#fff'} stroke="#2aa457"/><path d={`M300 ${37 + i * 15}h26`} stroke="#cbe9d5" strokeWidth="3.4" strokeLinecap="round"/></g>)}</>;
    case 'briefing': return <>
      <rect x="284" y="28" width="44" height="50" rx="6" fill="#fff" stroke="#bfe5cb"/>
      <path d="M290 62l8-8 7 4 12-12" fill="none" stroke="#2aa457" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/><path d="M290 38h24" stroke="#cbe9d5" strokeWidth="3.4" strokeLinecap="round"/>
    </>;
    case 'decision': return <>
      <rect x="284" y="30" width="44" height="46" rx="8" fill="#fff" stroke="#bfe5cb"/><path d="M291 40h28M291 47h18" stroke="#cbe9d5" strokeWidth="3.4" strokeLinecap="round"/>
      <rect x="291" y="56" width="30" height="12" rx="6" fill="#2aa457"/><path d="M301 62h10" stroke="#fff" strokeWidth="2" strokeLinecap="round"/>
    </>;
    case 'quote': return <>
      <rect x="284" y="28" width="44" height="50" rx="6" fill="#fff" stroke="#bfe5cb"/>
      {[0, 1, 2].map(i => <path key={i} d={`M290 ${38 + i * 9}h18M314 ${38 + i * 9}h8`} stroke="#cbe9d5" strokeWidth="3" strokeLinecap="round"/>)}<rect x="300" y="64" width="22" height="8" rx="4" fill="#2aa457"/>
    </>;
  }
}

/**
 * The three understanding points, typed once in order: each title, then its detail. Returns the typed title and detail
 * for each point and whether it has started, so a list can show its icon as its point begins.
 */
export function useTypedFindings(memory: string, items: { title?: string; text: string }[]) {
  const map: { t: number; x: number }[] = [];
  const segs: { text: string; speed: number; pause: number }[] = [];
  items.forEach((f, i) => {
    const t = segs.push({ text: f.title ?? f.text, speed: 15, pause: i ? 240 : 160 }) - 1;
    const x = f.title ? segs.push({ text: f.text, speed: 5.5, pause: 90 }) - 1 : -1;
    map.push({ t, x });
  });
  const ty = useTyping(memory + '|' + items.map(f => (f.title ?? '') + f.text).join('|'), segs);
  return {
    started: (i: number) => ty.started(map[i]?.t ?? 0),
    title: (i: number) => <Typed text={segs[map[i].t].text} n={ty.shown(map[i].t)} caret={ty.active === map[i].t}/>,
    text: (i: number) => map[i].x < 0 ? null : <Typed text={segs[map[i].x].text} n={ty.shown(map[i].x)} caret={ty.active === map[i].x}/>,
  };
}

/* ---------- Purpose-built glyphs for explanatory containers ---------- */

export type GlyphKind = 'waiting' | 'assistant' | 'growth' | 'site' | 'infer' | 'trigger' | 'runs' | 'produces' | 'system';

/** Small layered illustrations that say what a container is about, in place of a line icon in a pastel square. */
export function Glyph({ kind, size = 40 }: { kind: GlyphKind; size?: number }) {
  const id = useId().replace(/:/g, '');
  const u = (n: string) => `url(#${id}${n})`;
  return <svg className={'gl34 gl34-' + kind} width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={id + 'e'} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#ffa070"/><stop offset=".5" stopColor="#ef6438"/><stop offset="1" stopColor="#c93a17"/></linearGradient>
      <linearGradient id={id + 'g'} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#5fd37a"/><stop offset="1" stopColor="#1a9446"/></linearGradient>
      <linearGradient id={id + 'p'} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#a395ff"/><stop offset="1" stopColor="#5b45e0"/></linearGradient>
      <linearGradient id={id + 'w'} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#ffffff"/><stop offset="1" stopColor="#f6eee7"/></linearGradient>
      <filter id={id + 'd'} x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="1.6" stdDeviation="1.4" floodColor="#5b3420" floodOpacity=".18"/></filter>
    </defs>
    <g filter={u('d')}>{glyph(kind, u)}</g>
  </svg>;
}

function glyph(kind: GlyphKind, u: (n: string) => string) {
  switch (kind) {
    case 'waiting': return <>
      <rect x="9" y="5" width="22" height="11" rx="5" fill="#efe4da"/>
      <rect x="6" y="10" width="24" height="12" rx="5.5" fill="#f6ede5" stroke="#e6d6c8" strokeWidth=".8"/>
      <rect x="3" y="16" width="26" height="13" rx="6" fill={u('w')} stroke="#e2d0c1" strokeWidth=".8"/>
      <path d="M8.5 22.5h12" stroke="#d9c6b6" strokeWidth="2.2" strokeLinecap="round"/>
      <circle cx="29" cy="28" r="8" fill="#f5a623"/><circle cx="29" cy="28" r="6" fill="#fff6e2"/>
      <path d="M29 24.6V28l2.4 1.6" fill="none" stroke="#b86e00" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
    </>;
    case 'assistant': return <>
      <ellipse cx="20" cy="20" rx="17" ry="7" fill="none" stroke="#f3b49b" strokeWidth="1.2" transform="rotate(-24 20 20)"/>
      <circle cx="20" cy="20" r="11" fill={u('e')}/>
      <path d="M20 12.6c.8 3.8 2.8 5.8 6.6 6.6-3.8.8-5.8 2.8-6.6 6.6-.8-3.8-2.8-5.8-6.6-6.6 3.8-.8 5.8-2.8 6.6-6.6Z" fill="#fff"/>
      <circle cx="34.6" cy="13.6" r="2.2" fill="#ef6438"/>
    </>;
    case 'growth': return <>
      <rect x="5" y="23" width="7" height="11" rx="2.4" fill="#cfeedb"/><rect x="15" y="17" width="7" height="17" rx="2.4" fill="#9edcb2"/><rect x="25" y="9" width="7" height="25" rx="2.4" fill={u('g')}/>
      <path d="M6 18 15 11l6 3 11-9" fill="none" stroke="#1a9446" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="m27.6 4.6 4.6.4-.4 4.6" fill="none" stroke="#1a9446" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </>;
    case 'site': return <>
      <rect x="3" y="6" width="34" height="28" rx="5" fill={u('w')} stroke="#e2d0c1"/>
      <path d="M3 13h34" stroke="#ecdfd4"/><circle cx="7.5" cy="9.6" r="1.3" fill="#f0a58a"/><circle cx="11.5" cy="9.6" r="1.3" fill="#f3c9a0"/>
      <rect x="8" y="17.5" width="16" height="4" rx="2" fill={u('e')}/><path d="M8 26h22M8 30h14" stroke="#e8d9cc" strokeWidth="2.2" strokeLinecap="round"/>
    </>;
    case 'infer': return <>
      <path d="M8 29 16 21M16 21l8 2M24 23l6-10" stroke="#e4c9b8" strokeWidth="1.8" strokeLinecap="round"/>
      <circle cx="8" cy="29" r="3.6" fill="#f3d2c2"/><circle cx="16" cy="21" r="3.6" fill="#f0b79c"/><circle cx="24" cy="23" r="3.6" fill="#ec9a78"/>
      <path d="M30 4.6c.7 3.4 2.4 5.1 5.8 5.8-3.4.7-5.1 2.4-5.8 5.8-.7-3.4-2.4-5.1-5.8-5.8 3.4-.7 5.1-2.4 5.8-5.8Z" fill={u('e')}/>
    </>;
    case 'trigger': return <>
      <path d="M8 7h20c3 0 5.4 2.4 5.4 5.4v9.2c0 3-2.4 5.4-5.4 5.4H17l-6 5v-5H8c-3 0-5.4-2.4-5.4-5.4v-9.2C2.6 9.4 5 7 8 7Z" fill={u('w')} stroke="#e2d0c1"/>
      <path d="M9 14h14M9 19.5h9" stroke="#e3d2c4" strokeWidth="2.2" strokeLinecap="round"/>
      <circle cx="31" cy="29" r="7" fill={u('e')}/><path d="M28 29h6m-2.4-2.6L34 29l-2.4 2.6" fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
    </>;
    case 'runs': return <>
      <path d="M17 4.5h6l.9 4a11.6 11.6 0 0 1 3.3 1.9l3.9-1.4 3 5.2-3.1 2.7a11.6 11.6 0 0 1 0 3.8l3.1 2.7-3 5.2-3.9-1.4a11.6 11.6 0 0 1-3.3 1.9l-.9 4h-6l-.9-4a11.6 11.6 0 0 1-3.3-1.9l-3.9 1.4-3-5.2 3.1-2.7a11.6 11.6 0 0 1 0-3.8L6.9 14.3l3-5.2 3.9 1.4a11.6 11.6 0 0 1 3.3-1.9Z" fill={u('p')}/>
      <circle cx="20" cy="18.2" r="6" fill="#fff"/>
      <path d="M20 14.4c.4 2 1.4 3 3.4 3.4-2 .4-3 1.4-3.4 3.4-.4-2-1.4-3-3.4-3.4 2-.4 3-1.4 3.4-3.4Z" fill="#ef6438"/>
    </>;
    case 'produces': return <>
      <path d="M8 3.5h16l7 7V33c0 1.9-1.6 3.5-3.5 3.5h-19C6.6 36.5 5 34.9 5 33V7c0-1.9 1.6-3.5 3-3.5Z" fill={u('w')} stroke="#e2d0c1"/>
      <path d="M24 3.5V9c0 1 .8 1.6 1.6 1.6H31" fill="none" stroke="#e2d0c1"/>
      <path d="M10 15h13M10 20h16M10 25h9" stroke="#e8d9cc" strokeWidth="2.2" strokeLinecap="round"/>
      <circle cx="29" cy="30" r="7.4" fill={u('g')}/><path d="m25.8 30 2.2 2.2 4.4-4.6" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </>;
    case 'system': return <>
      <path d="M7 11v18c0 2.8 5.8 5 13 5s13-2.2 13-5V11" fill="#f6ede5" stroke="#e2d0c1"/>
      <path d="M7 20c0 2.8 5.8 5 13 5s13-2.2 13-5" fill="none" stroke="#e2d0c1"/>
      <ellipse cx="20" cy="11" rx="13" ry="5" fill={u('e')}/><ellipse cx="20" cy="10.4" rx="8" ry="2.2" fill="#fff" opacity=".28"/>
    </>;
  }
}
