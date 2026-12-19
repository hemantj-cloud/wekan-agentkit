import { describe, expect, it } from 'vitest';
import * as k from '../src';
import { insurerClient, insurerRead } from './fixtures';

const caps = (t: k.Template) => k.defaultCapabilities(t);

describe('the idea page (v39 §4.3)', () => {
  it('every template has a paragraph of at most 60 words, three counted rows, a boundary and chapters', () => {
    for (const t of k.templates) {
      const p = k.sceneParagraph(t, caps(t));
      expect(k.wordCount(p), t.id).toBeLessThanOrEqual(60);
      expect(p.startsWith(k.framingFor(t, caps(t)).problem.slice(0, 20)), t.id).toBe(true);
      const rows = k.flowRows(t, caps(t));
      expect(rows.map(r => r.label)).toEqual(['Who does the work', 'Steps done by hand', 'Hand-offs between steps']);
      const n = k.storyFor(t, caps(t)).before.length;
      expect(rows[1].today.startsWith(n + ': ')).toBe(true);
      expect(rows[2].today).toBe(String(n - 1));
      expect(k.neverLine(t), t.id).toBeTruthy();
      const chapters = k.chaptersFor(t.id, caps(t));
      expect(chapters.length, t.id).toBeGreaterThan(1);
      for (const c of chapters) expect(c.title.replace('…', '').split(/\s+/).length).toBeLessThanOrEqual(6);
    }
  });

  it('the boundary line prefers a “never” limitation', () => {
    const t = k.templateById('servicing-desk')!;
    expect(k.neverLine(t)).toBe('Never binds cover, gives advice, handles claims or takes payments.');
  });

  it('the volume is the template’s illustrative usage until the agency sets one, and says so', () => {
    const t = k.templateById('servicing-desk')!;
    const base = k.volumeLine(t);
    expect(base.text).toBe('Sized for about 1,200 servicing requests a month');
    expect(base.basis).toMatch(/illustrative/i);
    const set = k.volumeLine(t, { volume: 400 });
    expect(set.text).toBe('Sized for about 400 servicing requests a month');
    expect(set.basis).toMatch(/you set/);
    expect(k.volumeLine(t, { volume: 1200 }).basis).toMatch(/illustrative/i);
  });

  it('why this idea points at its strongest evidence, preferring what the owner said', () => {
    const c: k.Client = { ...k.blankClient(), ...insurerClient, site: insurerRead() };
    const top = k.optionsFor(c).options[0].template.id;
    const site = k.whyLine(c, top)!;
    expect(site.told).toBe(false);
    expect(site.text.startsWith('Their site: ')).toBe(true);
    expect(k.whyLine({ ...k.blankClient(), name: 'X', website: 'x.example' }, 'quote-desk')).toBeUndefined();
  });
});

describe('what an addition changes (v39 §4.2)', () => {
  const before: k.Client = { ...k.blankClient(), ...insurerClient, site: insurerRead() };

  it('quotes the owner’s words when the idea stays', () => {
    const after = { ...before, note: 'Their staff re-key endorsements every day' };
    expect(k.changeEffect(before, after).kind).toBe('kept');
    expect(k.contextChange(before, after, { text: after.note })).toBe('Added. The idea now accounts for “Their staff re-key endorsements every day”.');
    expect(k.ideaShift(before, after, after.note)).toBeUndefined();
  });

  it('names the replaced idea and why when the leading idea moves', () => {
    const start: k.Client = { ...k.blankClient(), name: 'Northfield Supplies', website: 'northfield.example', note: 'Staff wait for someone to run a query on our own database to answer questions about work orders.' };
    const fact = 'Salespeople rebuild every quote by hand from the price list and discount approvals stall in email.';
    const after = { ...start, note: start.note + ' ' + fact };
    expect(k.changeEffect(start, after)).toEqual({ kind: 'moved', from: 'database-connector', to: 'quote-desk' });
    expect(k.contextChange(start, after, { text: fact })).toBe('Added. Quote and Proposal Desk now fits better than Database Connector.');
    expect(k.ideaShift(start, after, fact)!.text).toBe('Because you added “Salespeople rebuild every quote by hand from the price list…”, Quote and Proposal Desk now fits better than Database Connector.');
  });

  it('long additions are cut on a word', () => {
    expect(k.changeWhat({ text: 'a '.repeat(80) }).endsWith('…')).toBe(true);
    expect(k.changeWhat({ link: 'https://www.example.org/pricing' })).toBe('example.org/pricing');
  });
});
