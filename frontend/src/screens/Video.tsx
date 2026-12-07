import { useRef, useState } from 'react';
import { Play, RotateCcw } from 'lucide-react';
import { enabledCapabilities, type Template } from '@agentkit/domain';
import { walkthroughs } from '@agentkit/domain';

/** The recording to show: an extension's own clip when one was recorded, otherwise the template's. */
export function clipFor(t: Template, caps: string[] = []) {
  const ext = enabledCapabilities(t, caps).find(c => c.framing && walkthroughs[t.id + '-' + c.id]);
  return ext ? t.id + '-' + ext.id : t.id;
}

export const posterFor = (t: Template, caps?: string[]) => '/walkthroughs/' + clipFor(t, caps) + '.jpg';

/** A recording of the guided walkthrough, captured from the simulated demo. */
export function WalkthroughVideo({ t, caps, label }: { t: Template; caps?: string[]; label?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<'idle' | 'playing' | 'paused' | 'ended'>('idle');
  const id = clipFor(t, caps);
  const clip = walkthroughs[id];
  function play() {
    const v = ref.current;
    if (!v || !clip) return;
    if (state !== 'paused') v.currentTime = clip.start;
    v.play().catch(() => setState('idle'));
  }
  return <div className={'video ' + state}>
    <video ref={ref} key={id} src={'/walkthroughs/' + id + '.webm'} poster={'/walkthroughs/' + id + '.jpg'} muted playsInline preload="none"
      aria-label={'Walkthrough of ' + (label ?? t.name)} controls={state === 'playing' || state === 'paused'}
      onPlay={() => setState('playing')} onPause={e => { if (!e.currentTarget.ended) setState('paused'); }} onEnded={() => setState('ended')}/>
    {state !== 'playing' && state !== 'paused' && <button type="button" className="video-play" onClick={play} aria-label={(state === 'ended' ? 'Replay walkthrough: ' : 'Play walkthrough: ') + (label ?? t.name) + (clip ? ', ' + clip.length + 's' : '')}>
      <span className="play-disc" aria-hidden="true">{state === 'ended' ? <RotateCcw size={22}/> : <Play size={24} fill="currentColor"/>}</span>
      {clip && <span className="video-len">{clip.length}s</span>}
    </button>}
    <span className="video-tag">Recorded simulation · sample data</span>
  </div>;
}
