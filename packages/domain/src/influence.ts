import { framingFor, templateById } from './catalogue';
import { optionsFor, type Client } from './model';

/**
 * What an addition on What we found changed (v39 §4.2, §4.3): one line for the composer, and whether the leading idea
 * moved. Rule-based and quoted from what the owner wrote; nothing is inferred about the client.
 */

const excerpt = (x: string, max = 60) => {
  const s = x.trim().replace(/\s+/g, ' ').replace(/^["“']|["”']$/g, '');
  return s.length <= max ? s : s.slice(0, max).replace(/\s+\S*$/, '') + '…';
};

const nameOf = (id: string) => { const t = templateById(id); return t ? framingFor(t, []).name : id; };
const lead = (c: Client) => optionsFor(c).options[0]?.template.id;

/** What changed: the fact the owner added, in their words. */
export function changeWhat(added: { text?: string; link?: string; file?: string }) {
  if (added.text?.trim()) return excerpt(added.text);
  if (added.link) return excerpt(added.link.replace(/^https?:\/\/(www\.)?/, ''), 48);
  if (added.file) return excerpt(added.file, 48);
  return '';
}

/** Its effect on the ideas: the leading idea moved, or the same idea now accounts for it. */
export function changeEffect(before: Client, after: Client): { kind: 'moved'; from: string; to: string } | { kind: 'kept'; id?: string } {
  const from = lead(before), to = lead(after);
  return from && to && from !== to ? { kind: 'moved', from, to } : { kind: 'kept', id: to };
}

/** The one line shown in the composer for about four seconds after Add. */
export function contextChange(before: Client, after: Client, added: { text?: string; link?: string; file?: string }) {
  const what = changeWhat(added), effect = changeEffect(before, after);
  if (effect.kind === 'moved') return `Added. ${nameOf(effect.to)} now fits better than ${nameOf(effect.from)}.`;
  return what ? `Added. The idea now accounts for “${what}”.` : 'Added. The idea now accounts for it.';
}

/** The changed-idea banner: the fact, the replaced idea and why, in one sentence. */
export function ideaShift(before: Client, after: Client, fact: string) {
  const effect = changeEffect(before, after);
  if (effect.kind !== 'moved') return undefined;
  return { from: effect.from, to: effect.to, text: `Because you added “${excerpt(fact)}”, ${nameOf(effect.to)} now fits better than ${nameOf(effect.from)}.` };
}
