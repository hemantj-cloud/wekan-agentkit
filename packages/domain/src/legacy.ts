/**
 * Moving records made with a retired template id (the seven pre-D26 templates) onto the kit catalogue (M47). Pure: the
 * backfill script (`backend/scripts/backfill-templates.ts`) reads, maps and writes. Shared proposal versions are never
 * passed through here; they keep the ids they were shared with.
 */
import { defaultCapabilities, isTemplateId, legacyTemplateIds, templateById, type Template } from './catalogue';
import type { Draft, Work } from './model';
import { defaultEstimate, type Estimate } from './pricing';

/** The kit template a retired id maps to. `requests` with its quote capability on became a quote desk. */
export function replacementFor(id: string, caps: string[] = []): string | undefined {
  if (isTemplateId(id)) return undefined;
  if (id === 'requests' && caps.includes('quote')) return 'quote-desk';
  return legacyTemplateIds[id];
}

/** The agency's own prices and rates stay; usage, tokens, upkeep and value come from the new template. */
export function mapEstimate(e: Estimate, t: Template): Estimate {
  const d = defaultEstimate(t, e.builder);
  return { ...e, volume: d.volume, inputTokens: d.inputTokens, outputTokens: d.outputTokens, maintenanceHours: d.maintenanceHours, value: d.value };
}

export type WorkMapping = { from: string; to: string; work: Work };

/**
 * A solution on a retired template moves to its replacement: the new template's default capabilities, connections and
 * systems kept only where the new template has that integration, rules reset, and test results and the build cleared
 * (they were bound to the old configuration). Releases are history and are kept as they were. A log line records it.
 */
export function mapLegacyWork(w: Work, at: string): WorkMapping | undefined {
  const to = replacementFor(w.templateId, w.config.capabilities);
  const t = templateById(to);
  if (!to || !t) return undefined;
  const keep = new Set(t.integrations.map(i => i.id));
  const pick = <V>(r: Record<string, V> | undefined) => r ? Object.fromEntries(Object.entries(r).filter(([k]) => keep.has(k))) : r;
  const { tests: _tests, build: _build, previewed: _previewed, ...rest } = w;
  const work: Work = {
    ...rest, templateId: to, updatedAt: at,
    config: { ...w.config, capabilities: defaultCapabilities(t), rules: undefined, connections: pick(w.config.connections) ?? {}, systems: pick(w.config.systems) },
    estimate: mapEstimate(w.estimate, t),
    log: [...(w.log ?? []), { at, text: `Template replaced: ${w.templateId} → ${to} (Phase 2b)` }],
  };
  if (work.config.rules === undefined) delete work.config.rules;
  if (work.config.systems === undefined) delete work.config.systems;
  return { from: w.templateId, to, work };
}

/**
 * An onboarding draft's per-template keys move to the replacements. Two retired ids can map to one kit id; the first
 * one's entries win. Playground work from the old conversations is dropped (it can't be resumed).
 */
export function mapLegacyDraft(d: Draft): { draft: Draft; changed: boolean } {
  const ids = new Set([d.templateId, ...(d.selected ?? []), ...Object.keys(d.estimates), ...Object.keys(d.caps), ...Object.keys(d.progress), ...Object.keys(d.problems ?? {}), ...Object.keys(d.playground ?? {})]);
  const map = new Map<string, string>();
  for (const id of ids) { const to = replacementFor(id, d.caps[id]); if (to) map.set(id, to); }
  if (!map.size) return { draft: d, changed: false };
  const id = (x: string) => map.get(x) ?? x;
  const rekey = <V>(r: Record<string, V> | undefined, value?: (v: V, from: string, to: string) => V) => {
    if (!r) return r;
    const out: Record<string, V> = {};
    for (const [k, v] of Object.entries(r)) { const to = id(k); if (!(to in out)) out[to] = value ? value(v, k, to) : v; }
    return out;
  };
  const draft: Draft = {
    ...d,
    templateId: id(d.templateId),
    selected: d.selected ? [...new Set(d.selected.map(id))] : d.selected,
    estimates: rekey(d.estimates, (e, from, to) => from === to ? e : mapEstimate(e, templateById(to)!))!,
    caps: rekey(d.caps, (c, from, to) => from === to ? c : defaultCapabilities(templateById(to)!))!,
    progress: rekey(d.progress)!,
    problems: rekey(d.problems),
    playground: d.playground ? Object.fromEntries(Object.entries(d.playground).filter(([k]) => !map.has(k))) : d.playground,
  };
  if (draft.selected === undefined) delete draft.selected;
  if (draft.problems === undefined) delete draft.problems;
  if (draft.playground === undefined) delete draft.playground;
  return { draft, changed: true };
}
