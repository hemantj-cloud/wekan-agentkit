import { describe, expect, test } from 'vitest';
import { findingsTask, quoted } from '../src/ai/tasks';
import { fakeSite } from './helpers';

/* Website findings: what a model answer may contain and still be shown (the rule: nothing that isn't on the page). */
const input = { name: 'A salon', site: { ...fakeSite(), links: ['Haircuts', 'Colour', 'Open 7 days'] } };
const parse = (findings: unknown[]) => {
  const p = findingsTask.schema.safeParse({ findings });
  if (!p.success) throw p.error;
  const fixed = findingsTask.repair!(p.data, input);
  return { fixed, why: findingsTask.check(fixed, input) };
};
const good = { title: 'Calls go unanswered', text: 'Calls go to voicemail while stylists work.', quote: 'Calls go to voicemail while stylists are with clients', icon: 'booking' };

describe('findings rules', () => {
  test('a list quote counts when every item is on the page, even with items left out', () => {
    const text = 'A salon · Book an appointment · Haircuts · Colour · Open 7 days';
    expect(quoted('Haircuts · Open 7 days', text)).toBe(true);
    expect(quoted('Haircuts · Nail art', text)).toBe(false);
  });

  test('one finding that breaks a rule is dropped; the others are shown', () => {
    const { fixed, why } = parse([good, { ...good, title: 'Big chain', quote: 'We run 40 salons across the country' }]);
    expect(why).toBeUndefined();
    expect(fixed.map(f => f.title)).toEqual(['Calls go unanswered']);
  });

  test('nothing supported by the page is refused (the model is asked again, then the rules apply)', () => {
    expect(parse([{ ...good, quote: 'We run 40 salons across the country' }]).why).toBeTruthy();
  });

  test('numbers must be supported by the cited passage, not just somewhere on the page', () => {
    const hours = { ...good, title: 'Opening days', text: 'The salon is open 7 days a week.', quote: 'Open 7 days' };
    expect(parse([hours]).why).toBeUndefined();
    expect(parse([{ ...hours, quote: 'Haircuts · Colour' }]).why).toBeTruthy();
    expect(parse([{ ...good, text: 'Calls go to voicemail 30 times a day.' }]).why).toBeTruthy();
  });

  test('an unknown icon becomes "note"; long titles and quotes are cut, still on the page', () => {
    const { fixed, why } = parse([{ ...good, icon: 'customer', title: 'Calls '.repeat(30), quote: 'Calls go to voicemail while stylists are with clients. Join our loyalty club.'.padEnd(400, ' ') + ' tail' }]);
    expect(why).toBeUndefined();
    expect(fixed[0].icon).toBe('note');
    expect(fixed[0].title!.length).toBeLessThanOrEqual(80);
  });
});
