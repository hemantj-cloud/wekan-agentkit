import type { SiteFinding } from '@agentkit/domain';

/** Honesty label for a finding an AI wrote from the homepage (M34-5, M41 A1). Its quote was checked against the page. */
export const AI_LABEL = 'Summarised by AI from the homepage';
/** The same label mid-sentence, after a `·`. */
export const AI_LABEL_INLINE = 'summarised by AI from the homepage';

/** True for a finding the model wrote and nobody has edited since: an edit drops `by`, so the finding then reads "Edited by you". */
export const byAI = (f: SiteFinding) => f.by === 'ai';

/** A finding after the agency edits it: no longer the model's words. */
export const editedBy = (f: SiteFinding, patch: Partial<SiteFinding>): SiteFinding => ({ ...f, ...patch, by: undefined });
