import { describe, expect, it } from 'vitest';
import { ideaCopyFor, templateById, type IdeaCopy, type SiteFinding } from '@agentkit/domain';
import { ideaTask, understandingTask } from '../src/ai/landing';
import { enabledTasks } from '../src/ai/modes';

const findings: SiteFinding[] = [
  { title: 'Hospital beds', text: 'Quill supplies hospital beds to clinics.', quote: 'We supply hospital beds to clinics across the region.', source: 'Homepage', icon: 'business', by: 'ai' },
  { title: 'Ordering', text: 'Clinics order through an account manager.', quote: 'Your account manager takes orders by phone.', source: 'Homepage', icon: 'quote', by: 'ai' },
];
const input = { name: 'Quill', findings };
const parse = (raw: unknown) => understandingTask.repair!(understandingTask.schema.parse(raw), input);

describe('understanding task', () => {
  it('keeps points that follow the copy rules, with the finding’s icon and source', () => {
    const out = parse({ points: [{ finding: 1, headline: 'Clinics buy through an account manager.', subtext: 'A clinic calls its account manager, who takes the order by phone.', bold: 'takes the order by phone' }] });
    expect(out).toEqual([{ icon: 'quote', headline: 'Clinics buy through an account manager.', subtext: 'A clinic calls its account manager, who takes the order by phone.', bold: 'takes the order by phone', source: 'Homepage', by: 'ai', finding: 1 }]);
    expect(understandingTask.check(out, input)).toBeUndefined();
  });

  it('drops points that sell, invent a number, break the bold rule or cite no finding', () => {
    expect(parse({ points: [
      { finding: 0, headline: 'Quill could use AI for orders.', subtext: 'Orders wait.' },
      { finding: 0, headline: 'Quill supplies 400 clinics.', subtext: 'Clinics get beds.' },
      { finding: 0, headline: 'Quill supplies hospital beds.', subtext: 'Clinics get beds.', bold: 'next day' },
      { finding: 9, headline: 'Quill supplies hospital beds.', subtext: 'Clinics get beds.' },
    ] })).toEqual([]);
    expect(understandingTask.check([], input)).toMatch(/No point/);
  });

  it('falls back to the findings as written', () => {
    expect(understandingTask.fallback(input).map(p => p.headline)).toEqual(['Hospital beds', 'Ordering']);
  });
});

describe('idea task', () => {
  const t = templateById('quote-desk')!;
  const base = ideaCopyFor(t, 'Quill');
  const ideaInput = { name: 'Quill', solution: t.name, base, points: [{ headline: 'Quill supplies hospital beds to clinics.', subtext: 'Clinics order through an account manager.' }] };
  const { aiType: _a, problem: { stat: _s, ...problem }, ...rest } = base;
  const answer = (patch: Partial<IdeaCopy> = {}) => ideaTask.repair!(ideaTask.schema.parse({ ...rest, problem, beforeAfter: base.beforeAfter.map(({ isEstimate: _e, ...r }) => r), ...patch }), ideaInput);

  it('accepts copy that follows the rules, keeps the published stat and labels estimates', () => {
    const out = answer();
    expect(ideaTask.check(out, ideaInput)).toBeUndefined();
    expect(out.aiType).toBe('AI agent');
    expect(out.problem.stat).toEqual(base.problem.stat);
    expect(out.beforeAfter.map(r => r.isEstimate)).toEqual(base.beforeAfter.map(r => r.isEstimate));
  });

  it('refuses a number that isn’t in the facts, and a headline without the type of AI', () => {
    expect(ideaTask.check(answer({ description: 'Quill sends 300 quotes a week. It prices them from the price book.' }), ideaInput)).toMatch(/number 300/);
    expect(ideaTask.check(answer({ headline: 'A quote helper for Quill' }), ideaInput)).toMatch(/must start/);
  });

  it('marks a changed row as an estimate', () => {
    const out = answer({ beforeAfter: [{ label: 'Steps done by hand', before: '4', after: '2', isEstimate: false }, ...base.beforeAfter.slice(1)] });
    expect(out.beforeAfter[0].isEstimate).toBe(true);
  });

  it('falls back to the template’s copy', () => {
    expect(ideaTask.fallback(ideaInput)).toBe(base);
  });
});

describe('modes', () => {
  it('runs the landing copy in partial mode and never in rules mode', () => {
    expect(enabledTasks('partial')).toEqual(expect.arrayContaining(['findings', 'understanding', 'idea']));
    expect(enabledTasks('rules')).toEqual([]);
  });
});
