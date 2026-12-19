import { describe, expect, it } from 'vitest';
import { BANNED_WORDS, aiTypeOf, copyProblem, findingsKey, ideaCopyFor, ideaCopyIds, ideaProblem, pointOf, pointProblem, possessive, statFor, templateIds, templateById, type SiteFinding } from '../src';

const names = ['Northwind Supply', 'Harbor Partners', 'Alder & Co', 'Quill'];

describe('idea copy', () => {
  it('exists for every kit template', () => {
    expect([...ideaCopyIds].sort()).toEqual([...templateIds].sort());
  });

  it.each(templateIds)('%s passes the copy rules for any client name', id => {
    for (const name of names) {
      const copy = ideaCopyFor(templateById(id)!, name);
      expect(ideaProblem(copy, name), name).toBeUndefined();
    }
  });

  it('starts every headline with the type of AI', () => {
    for (const id of templateIds) {
      const copy = ideaCopyFor(templateById(id)!, 'Quill');
      expect(copy.headline.startsWith('An ' + aiTypeOf(templateById(id)!) + ' that ')).toBe(true);
    }
  });

  it('shows a stat only where a published, dated source exists', () => {
    for (const id of templateIds) {
      const stat = statFor(id);
      if (!stat) continue;
      expect(stat.source).toMatch(/\b(19|20)\d{2}\b/);
      expect(ideaCopyFor(templateById(id)!, 'Quill').problem.stat).toEqual(stat);
    }
    expect(statFor('database-connector')).toBeUndefined();
  });

  it('labels every row that isn’t counted from the template’s own steps as an estimate', () => {
    for (const id of templateIds) for (const r of ideaCopyFor(templateById(id)!, 'Quill').beforeAfter) {
      if (!r.isEstimate) expect(r.before + r.after, `${id}: ${r.label}`).toMatch(/\d/);
    }
  });

  it('refuses banned words, marketing claims and long lines', () => {
    for (const w of BANNED_WORDS) expect(copyProblem(`It is ${w} today.`, { maxWords: 20 })).toMatch(/banned/);
    expect(copyProblem('The leading firm in town.', { maxWords: 20 })).toMatch(/marketing/);
    expect(copyProblem('one two three four', { maxWords: 3 })).toMatch(/more than 3 words/);
    expect(copyProblem('Star Health sells cover to families.', { maxWords: 5, name: 'Star Health' })).toBeUndefined();
    expect(copyProblem('It answers calls. It books visits. It logs them.', { maxWords: 20, maxSentences: 2 })).toMatch(/sentences/);
  });

  it('needs the limits on advice, money and people in what it doesn’t do', () => {
    const copy = ideaCopyFor(templateById('quote-desk')!, 'Quill');
    expect(ideaProblem({ ...copy, doesnt: ['Sing', 'Dance', 'Juggle'] }, 'Quill')).toMatch(/advice/);
    expect(ideaProblem({ ...copy, headline: 'A tool that helps' }, 'Quill')).toMatch(/must start/);
    expect(ideaProblem({ ...copy, solution: { ...copy.solution, bold: 'not in the text' } }, 'Quill')).toMatch(/bold/);
  });

  it('writes possessives for names ending in s', () => {
    expect(possessive('Harbor Partners')).toBe('Harbor Partners’');
    expect(possessive('Quill')).toBe('Quill’s');
  });
});

describe('points from findings', () => {
  const rules: SiteFinding = { title: 'What the business does', text: 'We supply hospital beds to clinics.', source: 'Homepage', icon: 'business', by: 'rules' };
  const ai: SiteFinding = { title: 'Hospital beds', text: 'Quill supplies hospital beds to clinics. Clinics order online and get delivery in a week.', source: 'Homepage', icon: 'business', by: 'ai' };
  const edited: SiteFinding = { title: 'Beds', text: 'They rent beds too.', source: 'Edited by you · Homepage', icon: 'business', by: 'edited' };

  it('quotes the website for a rule-based finding', () => {
    const p = pointOf(rules, 'Quill');
    expect(p.headline).toBe('Here’s how Quill describes what it offers.');
    expect(p.subtext).toBe('Their website says: “We supply hospital beds to clinics.”');
    expect(pointProblem(p, 'Quill')).toBeUndefined();
  });

  it('turns a two-sentence finding into a headline and its meaning', () => {
    const p = pointOf(ai, 'Quill');
    expect(p.headline).toBe('Quill supplies hospital beds to clinics.');
    expect(p.subtext).toBe('Clinics order online and get delivery in a week.');
  });

  it('keeps the agency’s words as written', () => {
    expect(pointOf(edited, 'Quill')).toMatchObject({ headline: 'Beds', subtext: 'They rent beds too.', by: 'edited' });
  });

  it('never sells on the understanding page', () => {
    expect(pointProblem({ icon: 'business', headline: 'Quill has a gap in support.', subtext: 'Calls wait.' }, 'Quill')).toMatch(/doesn’t mention/);
    expect(pointProblem({ icon: 'business', headline: 'Quill could use AI.', subtext: 'Calls wait.' }, 'Quill')).toMatch(/doesn’t mention/);
  });

  it('keys findings so points are rewritten only when they change', () => {
    expect(findingsKey([ai], 'Quill')).toBe(findingsKey([{ ...ai }], 'Quill'));
    expect(findingsKey([ai], 'Quill')).not.toBe(findingsKey([edited], 'Quill'));
    expect(findingsKey([ai], 'Quill').length).toBeLessThan(20);
  });
});
