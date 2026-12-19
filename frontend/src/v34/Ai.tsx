import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import { useWorkspace } from '../app/WorkspaceContext';
import type { DraftAi, DraftAiAnswer, DraftAiFeature } from '../api/drafts';
import { getAiMode, projectAi, type AiAnswer, type AiFeature, type AiModeDTO, type AiPayloads } from '../api/ai';

/** The task id behind each project feature (backend `ai/tasks.ts`), to read `GET /api/ai/mode`. */
const taskOf: Record<AiFeature | 'chat-intent' | 'advice' | 'understanding' | 'idea', string> = { 'chat-intent': 'chat-intent', advice: 'advice', understanding: 'understanding', idea: 'idea', ranking: 'ranking', requirements: 'requirements', configuration: 'configuration', 'scope-wording': 'scope-wording', intro: 'brief-intro', revision: 'revision-analysis' };

let modeOnce: Promise<AiModeDTO> | undefined;
/** For tests: forget the cached mode and answers. */
export const resetAi = () => { modeOnce = undefined; answers.clear(); };

type Feature = AiFeature | DraftAiFeature | 'chat-intent' | 'advice';
export const aiFeatureOn = (feature: Feature) =>
  (modeOnce ??= getAiMode().catch(() => ({ mode: 'rules', model: false, tasks: [] }) as AiModeDTO)).then(m => m.tasks.includes(taskOf[feature as keyof typeof taskOf]));

/** Whether a project AI feature is on (AI_MODE=full and a model configured). Off until the server says otherwise. */
export function useAiFeature(feature: Feature) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    aiFeatureOn(feature).then(on => { if (live) setOn(on); });
    return () => { live = false; };
  }, [feature]);
  return on;
}

const answers = new Map<string, Promise<AiAnswer<unknown>>>();
/**
 * One AI answer per project, feature and input key (the key changes when what the server reads changes), asked once per
 * page and cached for the session. Returns nothing while the feature is off, loading, or when the model fell back.
 */
export function useProjectAi<F extends AiFeature>(projectId: string, feature: F, key: string, opts: { body?: unknown; when?: boolean } = {}) {
  const on = useAiFeature(feature);
  const { flush } = useWorkspace();
  const flushRef = useRef(flush);
  flushRef.current = flush;
  const [answer, setAnswer] = useState<AiAnswer<AiPayloads[F]> | undefined>();
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const id = [projectId, feature, key].join('|');
  function retry() {
    answers.delete(id);
    setAttempt(n => n + 1);
  }
  const want = on && opts.when !== false;
  useEffect(() => {
    setAnswer(undefined);
    setFailed(false);
    if (!want) { setLoading(false); return; }
    let live = true;
    if (!answers.has(id)) {
      const p = (async () => {
        await flushRef.current().catch(() => {});
        const res = await projectAi(projectId, feature, opts.body);
        if (res.source !== 'model' && (res.reason === 'nothing-to-word' || res.reason === 'error')) answers.delete(id);
        return res;
      })().catch(e => { answers.delete(id); throw e; });
      answers.set(id, p as Promise<AiAnswer<unknown>>);
    }
    setLoading(true);
    answers.get(id)!.then(a => {
      if (live) setAnswer(a as AiAnswer<AiPayloads[F]>);
    }, () => { if (live) setFailed(true); }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [want, id, attempt]);
  return { on, loading, retry, incomplete: feature === 'requirements' && (failed || (answer?.source === 'fallback' && answer.reason !== 'no-notes')), answer: answer?.source === 'model' ? answer : undefined };
}

/**
 * The onboarding draft's AI (D32): one answer per draft feature and input key, asked once per page. Returns nothing while
 * the feature is off, there is no `ai` (tests, older callers), or the model fell back (anonymous off, capped, invalid).
 */
/** One request per draft feature and key, shared by every screen that asks (a failed one is asked again next time). */
export function askDraftAi<F extends DraftAiFeature>(ai: DraftAi, feature: F, key: string, body?: unknown) {
  const id = ['draft', feature, key].join('|');
  if (!answers.has(id)) answers.set(id, ai(feature, body).catch(e => { answers.delete(id); throw e; }) as Promise<AiAnswer<unknown>>);
  return answers.get(id)! as unknown as Promise<DraftAiAnswer<F>>;
}

export function useDraftAi<F extends DraftAiFeature>(ai: DraftAi | undefined, feature: F, key: string, opts: { body?: unknown; when?: boolean } = {}) {
  const on = useAiFeature(feature) && Boolean(ai);
  const [answer, setAnswer] = useState<DraftAiAnswer<F> | undefined>();
  const want = on && opts.when !== false;
  useEffect(() => {
    setAnswer(undefined);
    if (!want || !ai) return;
    let live = true;
    askDraftAi(ai, feature, key, opts.body).then(a => { if (live) setAnswer(a); }, () => { if (live) setAnswer(undefined); });
    return () => { live = false; };
  }, [want, feature, key]);
  return answer?.source === 'model' ? answer : undefined;
}

export const AI_SUGGESTION = 'AI suggestion';
export const AI_ORDERED = 'Ordered by AI from the evidence';

/**
 * A group of AI suggestions the agency accepts or dismisses one at a time (D32). Nothing here is saved until accepted.
 * Reserves no space while empty so the page doesn't jump when the answer arrives.
 */
export function AiSuggestions({ title, children, note }: { title: string; children: ReactNode; note?: ReactNode }) {
  return <section className="ai-sugg" aria-label={title}>
    <header><span className="st-stamp"><Sparkles size={13} aria-hidden="true"/> {AI_SUGGESTION}</span><strong>{title}</strong></header>
    <ul>{children}</ul>
    {note && <p className="fine">{note}</p>}
  </section>;
}

/** One suggestion: its text, where it came from, Accept and Dismiss. */
export function AiItem({ children, detail, onAccept, onDismiss, acceptLabel = 'Accept', label }: { children: ReactNode; detail?: ReactNode; onAccept: () => void; onDismiss: () => void; acceptLabel?: string; label: string }) {
  return <li>
    <span className="grow">{children}{detail && <small>{detail}</small>}</span>
    <span className="ai-acts">
      <button type="button" className="btn-ghost sm" aria-label={acceptLabel + ': ' + label} onClick={onAccept}><Check size={13} aria-hidden="true"/> {acceptLabel}</button>
      <button type="button" className="icon-btn" aria-label={'Dismiss: ' + label} title="Dismiss" onClick={onDismiss}><X size={13}/></button>
    </span>
  </li>;
}

/** Local dismissals: a dismissed suggestion stays hidden for this visit. */
export function useDismissed() {
  const [gone, setGone] = useState<Set<string>>(new Set());
  return { has: (k: string) => gone.has(k), add: (k: string) => setGone(s => new Set(s).add(k)) };
}
