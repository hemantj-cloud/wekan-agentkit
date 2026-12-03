import { templateById } from './catalogue';
import { hostOf } from './discovery';
import type { Draft, DraftStage } from './model';

/** Whether a draft has what a stage needs. Enforced by the server and used by the client to redirect. */
export function allowedStage(d: Draft, stage: DraftStage): boolean {
  if (stage === 'client') return true;
  if (!d.client.name.trim() || !hostOf(d.client.website)) return false;
  if (stage === 'reading') return true;
  if (!d.client.site) return false;
  if (stage === 'preview' || stage === 'economics') return Boolean(templateById(d.templateId));
  return true;
}
