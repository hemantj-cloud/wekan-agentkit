/**
 * The business result a sandbox session produced, read from its validated state. Moved out of v34's `Artifacts.tsx` (M32):
 * the screen draws the artifact; these rules decide whether there is one.
 */
import type { Template } from './catalogue';
import type { DemoClient, Msg, Trace, Widget } from './conversation';
import type { PlaygroundData } from './playground';
import type { SandboxContext } from './sandbox';
import { scenarioOf } from './scenarios';

/** `label` confirms the completion in the product; `headline` introduces the result on the outcome scene. */
/** `impact` is set for journeys with their own value line; otherwise the template's value copy applies. */
export type Outcome = { key: string; label: string; headline: string; traces: Trace[]; impact?: [string, string] };

/** Widgets that show a desk's result: a completed change, a record, a result table, a chart, a quote or a draft. */
const results: Widget['type'][] = ['done', 'record', 'data', 'chart', 'quote', 'draft', 'table', 'sources'];

/** The bot message holding the session's latest result, never from a failed turn. */
export const resultMessage = (msgs: Msg[]) => [...msgs].reverse().find(m => m.from === 'bot' && m.widget && results.includes(m.widget.type) && !m.trace?.failed);

/**
 * The meaningful completion the person reached, derived from the sandbox state, or nothing. Only a reached finish line
 * counts (an approved change, or the read a read-only template exists for); one search on its own is still exploration
 * when the template's finish line is an approval.
 */
export function outcomeOf(t: Template, caps: string[], d?: PlaygroundData, client?: Pick<DemoClient, 'kind'>): Outcome | undefined {
  if (d?.kind !== 'chat') return undefined;
  const sc = scenarioOf({ t, caps, client }, d);
  if (!sc.complete || !sc.reached) return undefined;
  const msgs = d.chat.messages;
  const done = [...msgs].reverse().find(m => m.from === 'bot' && m.widget?.type === 'done' && !m.trace?.failed);
  const hit = sc.reached.id === 'answered' || sc.reached.id === 'report' || sc.reached.id === 'drafted' ? resultMessage(msgs) : done ?? resultMessage(msgs);
  const title = hit?.widget?.type === 'done' ? hit.widget.title : sc.reached.label;
  return { key: sc.reached.id + '-' + (hit?.id ?? ''), label: title, headline: title + '.', traces: hit?.trace ? [hit.trace] : d.chat.traces.slice(-1) };
}

export const lastWidget = <T extends Widget['type']>(msgs: Msg[], type: T) => [...msgs].reverse().find(m => m.widget?.type === type)?.widget as Extract<Widget, { type: T }> | undefined;

/** Whether the session produced the template's artifact, or the screen should draw it empty and labelled "Prepared preview · not run". */
export function artifactRan(x: Pick<SandboxContext, 't' | 'caps'>, d?: PlaygroundData): boolean {
  return d?.kind === 'chat' && Boolean(resultMessage(d.chat.messages));
}
