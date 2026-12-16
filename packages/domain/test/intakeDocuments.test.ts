import { expect, test } from 'vitest';
import { blankClient, blankDraft, DraftSchema, rankedFor, sourceLabel, SyncProjectRequest } from '../src/index';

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
