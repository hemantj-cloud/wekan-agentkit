import { expect, test } from 'vitest';
import { blankClient, blankDraft, DraftSchema, intakeExcerpts, intakeSummary, rankedFor, sourceLabel, SyncProjectRequest } from '../src/index';

const file = { name: 'Orders.docx', size: 60, type: 'application/octet-stream', text: 'We manage inventory.' };
const url = 'https://client.example/quotes';
const client = { ...blankClient(), files: [file], links: [url], linkPages: [{ url, text: 'We use price lists.' }] };

test('recommendations identify files and public pages, and removing a link removes its evidence', () => {
  const sources = rankedFor(client).recommended.flatMap(m => m.reasons.map(r => sourceLabel(r)));
  expect(sources).toEqual(expect.arrayContaining([file.name, url]));
  expect(rankedFor({ ...client, links: [] }).recommended.map(m => m.template.id)).not.toContain('quote-desk');
});

test('the draft and Discovery share a combined document limit', () => {
  const oversized = { ...client, files: [{ ...file, text: 'a'.repeat(200_000) }] };
  expect(DraftSchema.safeParse({ ...blankDraft(), client: oversized }).success).toBe(false);
  expect(SyncProjectRequest.safeParse({ client: oversized }).success).toBe(false);
  expect(SyncProjectRequest.parse({ client }).client?.linkPages).toEqual(client.linkPages);
});

test('intake summaries preserve manual corrections, mark sources and exclude removed pages', () => {
  const added = intakeExcerpts({ ...client, note: 'We review orders. Next sentence.' });
  expect(added.map(f => f.source)).toEqual(['Your notes', file.name, url]);
  expect(added[0].quote).toBe('We review orders.');
  expect(intakeExcerpts({ ...client, links: [] })).toEqual([added[1]]);
  const correction = { ...added[0], source: 'Edited by you · Homepage', text: 'We review returns.' };
  const website = { ...added[0], source: 'Homepage', text: 'We sell furniture.' };
  expect(intakeSummary([website, correction], added)).toEqual([correction, ...added, website]);
  expect(DraftSchema.parse({ ...blankDraft(), client, contextFindings: added }).contextFindings).toEqual(added);
});
