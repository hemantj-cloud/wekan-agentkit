import { describe, expect, test } from 'vitest';
import { discover, legacyTemplateIds, templateIds, templates } from '@agentkit/domain';
import { allTasks, configurationTask, rankingTask, withCore } from '../src/ai/tasks';

/* M46 (D19): the AI tasks on the Agency Kit catalogue. Pure: no database, no model. */
const facts = { name: 'Northgate Traders (sample)', website: 'northgate.example', told: ['operations', 'quotes', 'database'], note: '' };

describe('AI tasks on the kit catalogue (M46)', () => {
  test('A1 ranking: candidates are evidence-backed kit templates only; a reordering passes, anything else is refused', () => {
    const ids = discover(facts).map(m => m.template.id);
    expect(ids.length).toBeGreaterThan(1);
    expect(ids.every(id => templateIds.includes(id))).toBe(true);
    const { user } = rankingTask.prompt({ facts });
    for (const old of Object.keys(legacyTemplateIds)) expect(user).not.toContain(`"${old}"`);
    expect(rankingTask.check([...ids].reverse(), { facts })).toBeUndefined();
    expect(rankingTask.check([...ids.slice(1), 'leads'], { facts })).toBeTruthy();
    expect(rankingTask.check([ids[0], ...ids.slice(0, -1)], { facts })).toBeTruthy();
    expect(rankingTask.check(ids.slice(1), { facts })).toBeTruthy();
    expect(rankingTask.fallback({ facts })).toEqual(ids);
  });

  test('A1 no evidence, no candidates', () => {
    expect(discover({ name: 'Blank', website: '', told: [], note: '' })).toEqual([]);
  });

  test('A2 configuration: only the template’s own ids pass, for every kit template; core stays on', () => {
    for (const t of templates) {
      const own = t.capabilities.map(c => c.id);
      expect(configurationTask.check(own.filter((_, i) => i % 2), { t, facts, kindCaps: [] }), t.id).toBeUndefined();
      expect(configurationTask.check([...own, 'consult'], { t, facts, kindCaps: [] }), t.id).toBeTruthy();
      expect(withCore(t, [])).toEqual(t.capabilities.filter(c => c.core).map(c => c.id));
    }
  });

  test('A3/A4 prompts name no retired template', () => {
    const site = { status: 'read' as const, url: 'https://northgate.example/', title: 'Northgate Traders', description: 'Wholesale supplies', headings: [], excerpt: 'Order by phone.', at: new Date().toISOString() };
    const text = allTasks.map(t => { try { return JSON.stringify((t.prompt as (i: unknown) => unknown)({ name: 'x', site, facts, request: 'Lower the price', t: templates[0], kindCaps: [], p: undefined })); } catch { return ''; } }).join(' ');
    for (const old of ['leads', 'shopify', 'reactivation', 'Lead desk', 'Shopify']) expect(text).not.toContain(old);
  });
});
