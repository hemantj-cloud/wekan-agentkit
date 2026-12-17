import type { SiteFinding } from '@agentkit/domain';

/** Honesty label for a finding an AI wrote from the website (M34-5, M41 A1, M53). Its quote was checked against the page. */
export const AI_LABEL = 'Summarised by AI from the website';
export const byAI = (f: SiteFinding) => f.by === 'ai';

/** A finding after the agency edits it: no longer the model's words. */
export const editedBy = (f: SiteFinding, patch: Partial<SiteFinding>): SiteFinding => ({ ...f, ...patch, by: 'edited' });
