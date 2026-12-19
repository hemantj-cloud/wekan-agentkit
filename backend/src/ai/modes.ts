import { allTasks } from './tasks';

/**
 * AI modes (D32, M42). `AI_MODE` in the API's env decides which AI tasks may call the model; everything else gets its
 * rule-based fallback without a provider call. The rules (D19) are the same in every mode.
 * - `rules`: no task calls the model.
 * - `partial` (default): website findings and the onboarding landing's copy (what we understand, the idea page).
 * - `full`: every task.
 */
export type AiMode = 'rules' | 'partial' | 'full';
export const AI_MODES = ['rules', 'partial', 'full'] as const;
export const PARTIAL_TASKS = ['findings', 'understanding', 'idea'];

export function enabledTasks(mode: AiMode): string[] {
  if (mode === 'rules') return [];
  if (mode === 'partial') return PARTIAL_TASKS;
  return allTasks.map(t => t.id);
}
