import { useEffect, useState } from 'react';
import type { Msg } from '@agentkit/domain';
import { reduceMotion } from './ui';

const STEP_MS = 600;

/**
 * Shows a conversation at the pace of a chat: what the person typed appears at once, then each reply after a pause that
 * grows with its length and with the steps that ran. `step` is the step to name while waiting. The conversation itself
 * is already complete; only what's on screen waits.
 */
export function usePaced(msgs: Msg[], instant: boolean) {
  const [shown, setShown] = useState(msgs.length);
  const [step, setStep] = useState<string>();
  const at = Math.min(shown, msgs.length);
  const next = msgs[at];
  useEffect(() => {
    setStep(undefined);
    if (!next) { if (shown !== msgs.length) setShown(msgs.length); return; }
    if (instant || reduceMotion() || next.from === 'user') { setShown(at + 1); return; }
    // The turn's trace sits on its last reply; the steps are named before the first one.
    const first = msgs[at - 1]?.from === 'user';
    const steps = first ? msgs.slice(at).find(m => m.trace)?.trace?.steps.map(s => s.business) ?? [] : [];
    const wait = Math.min(2400, Math.max(500 + Math.min(900, next.text.length * 8), steps.length * STEP_MS));
    const timers = steps.slice(0, Math.ceil(wait / STEP_MS)).map((s, i) => window.setTimeout(() => setStep(s), i * STEP_MS));
    timers.push(window.setTimeout(() => setShown(at + 1), wait));
    return () => timers.forEach(clearTimeout);
  }, [at, msgs.length, next?.id]);
  return { visible: msgs.slice(0, at), typing: at < msgs.length, step };
}
