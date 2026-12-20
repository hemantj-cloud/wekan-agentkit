import { pointsFor } from './landing';
import { hostOf } from './discovery';
import { rankedFor, keptTemplates, type Draft, type DraftStage } from './model';

/**
 * Whether a draft has what a stage needs (v34). Enforced by the server and used by the client to redirect. The client's name
 * is inferred from the read, so only the website is needed to start reading; the founder confirms or edits the name before saving.
 */
export function allowedStage(d: Draft, stage: DraftStage): boolean {
  if (stage === 'client') return true;
  if (!hostOf(d.client.website)) return false;
  if (stage === 'reading') return true;
  if (!d.client.site || !d.client.name.trim()) return false;
  if (stage === 'extra') return true;
  const supported = rankedFor(d.client).recommended.map(m => m.template.id);
  if (!supported.length || pointsFor(d.client).items.length !== 4) return false;
  if (stage === 'save') return keptTemplates(d).length === 1 && supported.includes(keptTemplates(d)[0]);
  return true;
}
