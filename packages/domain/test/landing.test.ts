import { describe, expect, it } from 'vitest';
import { blankDraft, DraftSchema, pointsFor, topics, BANNED_WORDS, aiTypeOf, copyProblem, findingsKey, ideaCopyFor, ideaCopyIds, ideaFor, ideaProblem, optionsFor, pointOf, pointProblem, possessive, statFor, templateIds, templateById, type SiteFinding } from '../src';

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

  it('counts only actions in the example', () => {
    for (const id of templateIds) for (const r of ideaCopyFor(templateById(id)!, 'Quill').beforeAfter) {
      expect(r.before + r.after, `${id}: ${r.label}`).toMatch(/\d/);
    }
  });

  it('refuses banned words, marketing claims and long lines', () => {
    for (const w of BANNED_WORDS) expect(copyProblem(`It is ${w} today.`, { maxWords: 20 })).toMatch(/banned/);
    expect(copyProblem('The leading firm in town.', { maxWords: 20 })).toMatch(/marketing/);
    expect(copyProblem('one two three four', { maxWords: 3 })).toMatch(/more than 3 words/);
    expect(copyProblem('Star Health sells cover to families.', { maxWords: 5, name: 'Star Health' })).toMatch(/words/);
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

  it('ties each number and bold phrase to its finding', () => {
    const p = pointOf({ ...rules, url: 'https://quill.example', text: 'We supply 120 beds to clinics.' }, 'Quill');
    expect(pointProblem(p, 'Quill')).toBeUndefined();
    expect(pointProblem({ ...p, bold: '' }, 'Quill')).toMatch(/bold/);
    expect(pointProblem({ ...p, subtext: 'We supply 12 beds to clinics.' }, 'Quill')).toMatch(/number/);
  });

  it('keeps the agency’s words as written', () => {
    expect(pointOf(edited, 'Quill')).toMatchObject({ headline: 'Beds', subtext: 'They rent beds too.', by: 'edited' });
  });

  it('never sells on the understanding page', () => {
    expect(pointProblem({ icon: 'business', bold: 'Calls', headline: 'Quill has a gap in support.', subtext: 'Calls wait.' }, 'Quill')).toMatch(/doesn’t mention/);
    expect(pointProblem({ icon: 'business', bold: 'Calls', headline: 'Quill could use AI.', subtext: 'Calls wait.' }, 'Quill')).toMatch(/doesn’t mention/);
  });

  it('keys findings so points are rewritten only when they change', () => {
    expect(findingsKey([ai], 'Quill')).toBe(findingsKey([{ ...ai }], 'Quill'));
    expect(findingsKey([ai], 'Quill')).not.toBe(findingsKey([edited], 'Quill'));
    expect(findingsKey([ai], 'Quill').length).toBeLessThan(20);
  });
});

describe('landing evidence contract', () => {
  it('discards obsolete generated copy without losing a saved client or correction', () => {
    const draft = blankDraft();
    const client = { ...draft.client, name: 'Quill', website: 'quill.example', note: 'Private context',
      findings: [{ by: 'edited', title: 'Our offer', text: 'We rent beds.', icon: 'business', source: 'Owner' }],
      points: { key: 'old', by: 'ai', items: [{ icon: 'business', headline: 'Old', subtext: '' }] } };
    const restored = DraftSchema.parse({ ...draft, client }).client;
    expect(restored.points).toBeUndefined();
    expect(restored.note).toBe(client.note);
    expect(restored.findings).toEqual(client.findings);
    restored.site = { status: 'read', at: '', excerpt: 'We sell beds. We serve local clinics. Clinics can check stock levels.' };
    expect(pointsFor(restored).items.map(p => p.topic)).toEqual(topics.slice(0, 3));
    restored.linkPages = [{ url: 'https://quill.example/orders', text: 'Clinics can order by phone.' }];
    const items = pointsFor(restored).items;
    expect(items.map(p => p.topic)).toEqual(topics);
    expect(items[3].evidence.url).toEqual(restored.linkPages[0].url);
  });

  it('rejects a changed measure, an empty subtext and a label', () => {
    const p = pointOf({ icon: 'business', source: 'Site', url: 'https://quill.example', text: 'We supply 120 beds to clinics.' }, 'Quill');
    expect(pointProblem({ ...p, headline: 'Quill supplies 120 clinics.' }, 'Quill')).toMatch(/unit/);
    expect(pointProblem({ ...p, subtext: '' }, 'Quill')).toMatch(/empty/);
    expect(pointProblem({ ...p, headline: 'Products: hospital beds.' }, 'Quill')).toMatch(/labels/);
    expect(pointProblem({ ...p, headline: 'QUILL supplies beds.', subtext: 'Quill supplies beds!' }, 'Quill')).toMatch(/headline/);
  });

  it('rejects missing boundaries, repeated categories and unsupported counts', () => {
    const c = ideaCopyFor(templateById('legal-intake')!, 'Quill');
    expect(ideaProblem({ ...c, whatIf: c.whatIf.slice(1) }, '')).toBeTruthy();
    expect(ideaProblem({ ...c, whatIf: c.whatIf.map(() => c.whatIf[0]) }, '')).toBeTruthy();
    expect(ideaProblem({ ...c, beforeAfter: c.beforeAfter.map(r => ({ ...r, after: '15' })) }, '')).toBeTruthy();
  });
});

describe('business evidence after crawling', () => {
  it('completes onboarding for an installment storefront with public order support', () => {
    const url = 'https://snapmint.com/';
    const faq = url + 'faq';
    const client = {
      ...blankDraft().client, name: 'Snapmint', website: url,
      site: {
        status: 'read' as const, at: '', url,
        title: 'Snapmint: Easy EMI Shopping without Credit Card | Debit Card EMIs',
        description: 'Easy EMI Shopping Online without Credit Card from Snapmint. Shop on No Cost EMI using Debit Card or UPI.',
        excerpt: 'Credit Card Not Required Login & Know Your Credit Limit\nTop 100 Deals',
        pages: [{ url: faq, text: 'Orders from Partner Merchants\nOrder Tracking\nRefund Related' }],
      },
    };
    const items = pointsFor(client).items;
    expect(items.map(p => p.topic)).toEqual(topics);
    expect(items.every(p => p.evidence.url === url && !pointProblem(p, client.name))).toBe(true);
    const { options, strong } = optionsFor(client);
    expect(strong).toBe(true);
    expect(options[0].template.id).toBe('operations-desk');
    const { copy } = ideaFor(options[0].template, client);
    expect(copy.headline).toContain('checks order status');
    expect(copy.evidence).toEqual({ url: faq, excerpt: 'Order Tracking' });
    expect(ideaProblem(copy, client.name)).toBeUndefined();
    expect(optionsFor({ ...client, site: { ...client.site, pages: [] } }).strong).toBe(false);
  });

  const noise = [
    'Uncertainty is for hurricane forecasts, not your insurance.',
    'Does switching insurance companies raise your rate?',
    'We don’t write the policy and we don’t pay the claim.',
    'The insurer will pay the claim.',
  ];
  const facts = [
    'HoneyQuote is a licensed independent insurance agency.',
    'We cover coastal residents.',
    'Compare quotes from 20+ carriers.',
    'Buy online or bring in a human',
  ];
  function read(lines: string[]) {
    return { ...blankDraft().client, name: 'HoneyQuote', website: 'www.honeyquote.com',
      site: { status: 'read' as const, at: '', excerpt: lines.join('\n') } };
  }

  it('leaves unsupported topics missing instead of converting questions or disclaimers into claims', () => {
    expect(pointsFor(read([...noise, facts[2]])).items.map(p => p.topic)).toEqual(['experience']);
  });

  it('prioritises direct evidence within the model budget and explains it without quoting the page', () => {
    const client = read([...noise, ...Array.from({ length: 25 }, (_, i) => `Learn about policy option ${i}.`), ...facts]);
    const { items } = pointsFor(client);
    expect(items.map(p => p.topic)).toEqual(topics);
    expect(items.map(p => p.evidence.excerpt)).toEqual(facts);
    expect(items.every(p => p.finding < 20 && !pointProblem(p, client.name))).toBe(true);
    expect(items.map(p => p.headline)).toEqual([
      'HoneyQuote is a licensed independent insurance agency.', 'HoneyQuote serves coastal residents.',
      'Customers can compare quotes.', 'Customers can buy online.',
    ]);
    expect(items[2].subtext).toContain('20+ carriers');
    expect(items[3].subtext).toContain('person');
    expect(items.map(p => p.subtext).join(' ')).not.toContain('The website says');
  });

  it('summarises an outbound agency using its offer, industries, tracking and consultation', () => {
    const url = 'https://theglobalassociates.com/';
    const industries = { url: url + 'who-we-serve/', text: 'The business delivers outbound campaigns helping SaaS, manufacturing, education, and professional services companies connect with qualified conversations, not just contact lists.' };
    const client = { ...blankDraft().client, name: 'The Global Associates', website: url,
      site: { status: 'read' as const, at: '', url, pages: [industries],
        description: 'The Global Associates offer Premium B2B Lead Generation Services that boost your sales by delivering high-quality, business-specific leads.',
        excerpt: [
          'No hard sell – just a diagnostic conversation.',
          'This guide breaks down 12 practical PQL Tricks that help SaaS teams identify genuine',
          'The TGA Outreach Engine personalizes at scale — targeting the right accounts and personas with outreach you can track from first touch to meeting booked.',
          'Schedule a 15-min intro',
          'They buy the peace of mind that someone will show up.',
        ].join('\n') } };
    const { items } = pointsFor(client);
    expect(items.map(p => p.topic)).toEqual(topics);
    expect(items.map(p => p.subtext)).toEqual([
      expect.stringContaining('tailored'), expect.stringContaining('professional services'),
      expect.stringContaining('booked meeting'), expect.stringContaining('15-minute'),
    ]);
    expect(items[1].evidence.url).toBe(industries.url);
    expect(items.every(p => !p.subtext.startsWith(p.headline.slice(0, -1)) && !pointProblem(p, client.name))).toBe(true);
  });
});
