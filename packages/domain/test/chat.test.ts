import { describe, expect, it } from 'vitest';
import { act, exampleDemoClient, startDemo, templateById, typedActions, type DemoContext } from '../src';

const t = templateById('quote-desk')!;
const ctx: DemoContext = { t, client: exampleDemoClient(t.id), caps: t.capabilities.map(c => c.id), assistantName: 'Assistant', approval: true };
const say = (text: string, understood?: string) => act(ctx, startDemo(ctx), { text, understood });
const user = (s: ReturnType<typeof say>) => s.messages.find(m => m.from === 'user')!;

describe('a typed message read by a model', () => {
  const action = typedActions(t.id)[0].id;

  it('runs the picked action with the person’s own words, and is marked', () => {
    const picked = say('hmm, the usual thing please', action);
    expect(user(picked)).toMatchObject({ text: 'hmm, the usual thing please', read: 'ai' });
    expect(picked.traces.at(-1)!.steps.length).toBeGreaterThan(0);
  });

  it('gets the help reply when the model finds no action, whatever the keywords say', () => {
    expect(say('please do not quote anything', 'none').messages.at(-1)!.text).toContain('In this demo I can help');
  });

  it('can’t run an action this desk doesn’t have', () => {
    const made = say('make something up', 'delete-everything');
    expect(user(made).read).toBeUndefined();
    expect(made.messages.at(-1)!.text).toContain('In this demo I can help');
  });
});
