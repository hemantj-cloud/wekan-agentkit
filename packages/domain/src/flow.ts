import { framingFor, templateById, type Template } from './catalogue';
import { guideFor, exampleDemoClient } from './conversation';
import { sourceLabel, type Evidence } from './discovery';
import { rankedFor, type Client } from './model';
import type { Estimate } from './pricing';
import { storyFor, valueFor } from './story';

/**
 * The idea page (v39 §4.3): what a client could repeat, countable rows, the boundary and an estimate with its basis.
 * Everything comes from the template's own story, limitations, usage and guided tour; nothing here is invented per client.
 */

export const wordCount = (x: string) => x.trim().split(/\s+/).filter(Boolean).length;

/** Sentences added in order while the paragraph stays within `max` words. The first is always kept. */
function within(sentences: string[], max: number) {
  const out: string[] = [];
  for (const s of sentences.map(x => x.trim()).filter(Boolean)) {
    if (out.length && wordCount([...out, s].join(' ')) > max) break;
    out.push(s);
  }
  return out.join(' ');
}

const sentence = (x: string) => { const s = x.trim(); return /[.!?]$/.test(s) ? s : s + '.'; };
const lowerFirst = (x: string) => x.charAt(0).toLowerCase() + x.slice(1);

/** One paragraph a client could repeat: today's problem, what changes and who still decides. At most 60 words. */
export function sceneParagraph(t: Template, caps: string[]) {
  const f = framingFor(t, caps);
  return within([sentence(f.problem), sentence(f.outcome), sentence(storyFor(t, caps).human)], 60);
}

export type FlowRow = { label: string; today: string; with: string };

/** Today against with the solution, in rows that are counted from the template's own steps. Illustrative, not measured. */
export function flowRows(t: Template, caps: string[]): FlowRow[] {
  const s = storyFor(t, caps), v = valueFor(t, caps), noun = framingFor(t, caps).noun;
  const n = s.before.length;
  return [
    { label: 'Who does the work', today: s.actor, with: 'The ' + noun + ' prepares it. ' + v.person },
    { label: 'Steps done by hand', today: n + ': ' + s.before.join(', ').toLowerCase(), with: '1 flow: ' + s.after.join(' to ').toLowerCase() },
    { label: 'Hand-offs between steps', today: String(n - 1), with: 'None until a person decides' },
  ];
}

/** The line that says what the solution never does, from the template's limitations. */
export const neverLine = (t: Template) => t.limitations.find(x => /\bnever\b/i.test(x)) ?? t.limitations[0] ?? '';

/** The volume the idea is sized for: the estimate's when one was set, else the template's illustrative usage. Always an estimate. */
export function volumeLine(t: Template, estimate?: Pick<Estimate, 'volume'>) {
  const set = typeof estimate?.volume === 'number' && estimate.volume !== t.usage.volume;
  const volume = set ? estimate!.volume : t.usage.volume;
  return {
    volume, unit: t.usage.unit,
    text: 'Sized for about ' + volume.toLocaleString('en-US') + ' ' + t.usage.unit + ' a month',
    basis: set ? 'Based on the volume you set. You can change it at Price.' : 'An illustrative volume for a business like this. You can change it at Price.',
  };
}

/** Why this idea, in one line that points at its strongest evidence and where it came from. */
export function whyLine(client: Client, templateId: string): { text: string; source: string; told: boolean } | undefined {
  const match = rankedFor(client).all.find(m => m.template.id === templateId);
  const e: Evidence | undefined = [...(match?.reasons ?? [])].sort((a, b) => Number(b.source !== 'site') - Number(a.source !== 'site') || b.weight - a.weight)[0];
  if (!e) return undefined;
  const told = e.source !== 'site';
  return { text: (told ? 'You told us: ' : 'Their site: ') + lowerFirst(e.label), source: sourceLabel(e, client.site), told };
}

/** The walkthrough's chapters: the template's guided tour, each with a short plain title and its caption. */
export function chaptersFor(templateId: string, caps: string[] = []) {
  const t = templateById(templateId);
  if (!t) return [];
  return guideFor({ t, client: exampleDemoClient(t.id), caps, assistantName: 'Assistant', approval: true })
    .map(s => ({ action: s.action, label: s.label, caption: s.caption, title: chapterTitle(s.caption) }));
}

/** The caption's first clause, kept short enough for a chapter segment. */
export function chapterTitle(caption: string) {
  const first = caption.split(/[;:]|, so |, and | before | without /)[0].replace(/[.,]$/, '').trim();
  const words = first.split(/\s+/);
  return words.length <= 6 ? first : words.slice(0, 6).join(' ') + '…';
}
