import { describe, expect, test } from 'vitest';
import { blankClient, defaultConfig, defaultEstimate, templateById, type Work, type Workspace } from '@agentkit/domain';
import { homeLists } from './homeLists';

const t = templateById('leads')!;
const client = (id: string, name: string) => ({ ...blankClient(), id, name });
const work = (id: string, clientId: string, stage: Work['stage']): Work => ({ id, clientId, templateId: 'leads', stage, createdAt: '', updatedAt: '', config: defaultConfig(t), estimate: defaultEstimate(t), releases: [] });

describe('homeLists', () => {
  test('orders work by the domain priority and lists untapped clients from server matches', () => {
    const state: Workspace = { version: 1, name: 'Studio', agency: {}, clients: [client('a', 'A'), client('b', 'B'), client('c', 'C')], work: [work('w1', 'a', 'build'), work('w2', 'b', 'test')] };
    const { actions, running, untapped } = homeLists(state, { c: { templateId: 'leads', reason: 'Books appointments' }, a: { templateId: 'leads', reason: 'ignored: has work' } });
    expect(actions.map(w => w.id)).toEqual(['w2', 'w1']);
    expect(running).toEqual([]);
    expect(untapped.map(x => [x.c.id, x.reason])).toEqual([['c', 'Books appointments']]);
  });
  test('an empty workspace has nothing to list', () => {
    expect(homeLists({ version: 1, name: 'S', agency: {}, clients: [], work: [] }, {})).toEqual({ actions: [], running: [], untapped: [] });
  });
});
