import { describe, expect, it } from 'vitest';
import { ideaCopyFor, templateById, type IdeaCopy, type SiteFinding } from '@agentkit/domain';
import { ideaTask, understandingTask } from '../src/ai/landing';
import { enabledTasks } from '../src/ai/modes';

const findings: SiteFinding[] = ['Quill supplies hospital beds.', 'Quill serves local clinics.', 'Clinics can check stock.', 'Clinics can order by phone.']
  .map(text => ({ text, quote: text, source: 'Homepage', url: 'https://quill.example', by: 'rules', icon: 'business' }));
const input = { name: 'Quill', findings };

it('requires four supported business topics in order', () => {
  const points = understandingTask.fallback(input);
  const parse = (raw: unknown) => understandingTask.repair!(understandingTask.schema.parse(raw), input);
  expect(understandingTask.check(parse({ points }), input)).toBeUndefined();
  expect(() => parse({ points: points.slice(1) })).toThrow();
  expect(understandingTask.check(parse({ points: [...points].reverse() }), input)).toBeTruthy();
  expect(understandingTask.check(parse({ points: points.map(p => ({ ...p, finding: 2 })) }), input)).toBeTruthy();
  expect(understandingTask.check(parse({ points: points.map(p => ({ ...p, bold: 'unknown' })) }), input)).toBeTruthy();
});

it('accepts only sourced prose and preserves the reviewed scene and comparisons', () => {
  const t = templateById('quote-desk')!;
  const base = ideaCopyFor(t, 'Quill');
  const context = { name: 'Quill', solution: t.name, base, points: [{ headline: 'Quill prepares quotes.', subtext: 'Customers can request quotes.' }] };
  const answer = (finding: number, headline = base.problem.headline) => ideaTask.repair!(ideaTask.schema.parse({
    problem: { ...base.problem, finding, headline }, solution: base.solution, beforeAfter: [],
  }), context);
  expect(ideaTask.check(answer(0), context)).toBeUndefined();
  expect(answer(0).beforeAfter).toEqual(base.beforeAfter);
  expect(ideaTask.check(answer(9), context)).toBeTruthy();
  expect(ideaTask.check(answer(0, 'Customers lose 300 quotes.'), context)).toBeTruthy();
  expect(ideaTask.fallback(context)).toBe(base);
});

describe('modes', () => {
  it('runs the landing copy in partial mode and never in rules mode', () => {
    expect(enabledTasks('partial')).toEqual(expect.arrayContaining(['findings', 'understanding', 'idea']));
    expect(enabledTasks('rules')).toEqual([]);
  });
});
