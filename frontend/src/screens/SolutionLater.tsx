import type { ReactNode } from 'react';
import type { Stage } from '@agentkit/domain';
import type { StageProps } from './Solution';

/** Preview, Deploy, Verify and Maintain (M13). */
export const laterStages: Partial<Record<Stage, (p: StageProps) => ReactNode>> = {};
