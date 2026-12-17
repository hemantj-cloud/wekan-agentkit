import { expect, test } from 'vitest';
import { baseFacts, blankClient, findingsFor, withRetry, type SiteRead } from '../src';

test('only complete website facts become rules, with no filler from ranking', () => {
  const client = blankClient();
  client.site = { status: 'read', at: '', excerpt: 'Home insurance\nProducts\nContact' };
  expect(findingsFor(baseFacts(client))).toEqual([]);
  client.site.excerpt += '\nWe provide home insurance for coastal residents.';
  expect(findingsFor(baseFacts(client))).toMatchObject([{ by: 'rules', text: 'We provide home insurance for coastal residents.' }]);
});

test('a successful retry keeps edits and excludes deleted evidence, and a failed retry changes neither', () => {
  const client = blankClient();
  client.site = { status: 'read', at: '', excerpt: 'We provide cleaning services. Customers book online. Call our support team.' };
  const [first, second, third] = findingsFor(baseFacts(client));
  client.findings = [{ ...first, text: 'My correction', by: 'edited' }, third];
  const fresh: SiteRead = { ...client.site, summary: 'ai', findings: [first, second, third].map(f => ({ ...f, by: 'ai', text: 'Summary of ' + f.text })) };
  expect(withRetry(client, fresh).findings?.map(f => f.text)).toEqual(['My correction', 'Summary of ' + third.text]);
  expect(withRetry(client, { ...client.site, summary: 'rules' }).findings).toEqual(client.findings);
});
