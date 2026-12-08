/**
 * A template's sandbox ("playground") as data: the saved conversation, a fresh start, the runs it holds and its main result.
 * Moved out of v34's `Playground.tsx` (M32), so the screens only render it. Every kit template's playground is a
 * conversation (D26).
 */
import { ruleValues, type Template } from './catalogue';
import { startDemo, type DemoClient, type DemoState, type Trace } from './conversation';
import type { Sandbox } from './model';
import type { SandboxContext } from './sandbox';

export type ChatData = { kind: 'chat'; chat: DemoState };
export type PlaygroundData = ChatData;

export const configKey = (t: Template, client: DemoClient, caps: string[], approval: boolean, assistantName: string, rules?: Record<string, number>) =>
  [t.id, client.name, client.kind, [...caps].sort().join(','), approval, assistantName.trim(), JSON.stringify(ruleValues(t, caps, rules))].join('|');

export const fresh = (x: SandboxContext, assistantName: string): PlaygroundData => ({ kind: 'chat', chat: startDemo({ ...x, assistantName: assistantName.trim() || 'Assistant' }) });

/** Every run in a playground's saved work, oldest first. */
export const tracesOf = (d?: PlaygroundData): Trace[] => d?.kind === 'chat' ? d.chat.traces : [];
export const savedTraces = (s?: Sandbox) => tracesOf(s?.data as PlaygroundData | undefined);

/** The run that produced the playground's main result, if it has one: what to acknowledge and which traces made it. */
export function heroOf(d?: PlaygroundData): { label: string; traces: Trace[] } | undefined {
  if (d?.kind !== 'chat') return undefined;
  const last = d.chat.traces.at(-1);
  return last && !last.failed && last.steps.some(s => s.status === 'ok' && s.kind !== 'model') ? { label: last.response || 'Answer ready', traces: [last] } : undefined;
}
/** True once the person has run something themselves in this playground. */
export const hasRun = (s?: Sandbox) => savedTraces(s).some(t => !t.failed);

/** Saved work from an older sandbox kind (before D26) can't be resumed; the playground starts fresh. */
export const isPlayground = (d: unknown): d is PlaygroundData => typeof d === 'object' && d !== null && (d as { kind?: unknown }).kind === 'chat' && Array.isArray((d as ChatData).chat?.messages);
