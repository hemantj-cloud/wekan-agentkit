import { describe, expect, test } from 'vitest';
import { readText, siteText, type SiteRead } from '@agentkit/domain';
import { parsePage, pickPages } from '../src/services/siteReader';
import { findingsTask } from '../src/ai/tasks';

/* M53: the other pages of a website, read for the AI findings. */
const html = `<nav><a href="/about-us">About us</a><a href="/services">Services</a><a href="/services/boilers">Boiler services</a></nav>
  <a href="https://other.example/pricing">Pricing</a><a href="/brochure.pdf">Our products</a><a href="mailto:a@b.example">Contact</a><a href="/get-in-touch">Contact us</a>`;

describe('website pages (M53)', () => {
  test('one page per kind, from the same website only', () => {
    expect(pickPages(html, 'https://www.acme.example/')).toEqual(['https://www.acme.example/services', 'https://www.acme.example/about-us', 'https://www.acme.example/get-in-touch']);
  });

  test('menus and footers are left out of a page’s text', () => {
    expect(parsePage('<head><title>About</title></head><nav>Menu words</nav><p>We repair boilers.</p><footer>Cookie words</footer>')).toEqual({ title: 'About', text: 'We repair boilers.' });
  });

  test('a finding quoted from another page says which page, and the rules still read the homepage only', () => {
    const site: SiteRead = { status: 'read', url: 'https://acme.example/', title: 'Acme Heating', excerpt: 'Heating for homes.', at: new Date().toISOString(),
      pages: [{ url: 'https://acme.example/get-in-touch', text: 'Call our office to book a boiler service.' }] };
    expect(siteText(site)).not.toContain('boiler');
    expect(readText(site)).toContain('boiler');
    const found = { title: 'Booked by phone', text: 'Customers book by phone.', quote: 'Call our office to book', icon: 'booking' as const, source: 'Homepage', by: 'ai' as const };
    const input = { name: 'Acme', site };
    expect(findingsTask.repair!([found], input)).toMatchObject([{ source: 'Get in touch page', url: 'https://acme.example/get-in-touch' }]);
    expect(findingsTask.repair!([{ ...found, quote: 'Not on any page here' }], input)).toEqual([]);
  });
});

test('prioritises the customer journey and keeps at most seven different same-site pages', () => {
  const paths = ['pricing', 'contact', 'help', 'faq', 'about', 'products', 'how-it-works'];
  const links = paths.map(path => '<a href="/' + path + '?ref=home">' + path + '</a>').join('');
  expect(pickPages(links + '<a href="https://other.example/process">How it works</a>', 'https://acme.example/'))
    .toEqual(paths.reverse().map(p => 'https://acme.example/' + p));
});

test('removes repeated text and retains complete process steps beyond the old cutoff', () => {
  const noise = Array.from({ length: 200 }, (_, i) => '<p>Read our company history from year ' + i + '.</p>').join('');
  const step = 'Step 3. A licensed agent explains the choices and handles the paperwork.';
  const page = parsePage(noise + '<li>' + step + '</li>' + '<p>' + step + '</p>');
  expect(page.text.split(step)).toHaveLength(2);
  expect(page.text.length).toBeLessThanOrEqual(6000);
});

test('keeps distinct supported findings, rejecting a wrong passage and a malformed sibling', () => {
  const lines = ['We deliver furniture.', 'We repair bicycles.', 'We wash windows.', 'We clean carpets.', 'We fit curtains.'];
  const input = { name: 'Shop', site: { status: 'read' as const, at: '', excerpt: lines.join('\n') } };
  const rows = lines.map(text => ({ passage: '0-0', title: text.slice(3), text, quote: text }));
  const raw = { findings: [null, { ...rows[0], passage: '1-0' }, ...rows, rows[0]] };
  expect(findingsTask.repair!(findingsTask.schema.parse(raw), input).map(f => f.text)).toEqual(lines);
  expect(findingsTask.repair!(findingsTask.schema.parse({ findings: [rows[0]] }), input)).toHaveLength(1);
});
