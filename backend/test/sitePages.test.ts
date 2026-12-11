import { describe, expect, test } from 'vitest';
import { readText, siteText, type SiteRead } from '@agentkit/domain';
import { parsePage, pickPages } from '../src/services/siteReader';
import { findingsTask } from '../src/ai/tasks';

/* M53: the other pages of a website, read for the AI findings. */
const html = `<nav><a href="/about-us">About us</a><a href="/services">Services</a><a href="/services/boilers">Boiler services</a></nav>
  <a href="https://other.example/pricing">Pricing</a><a href="/brochure.pdf">Our products</a><a href="mailto:a@b.example">Contact</a><a href="/get-in-touch">Contact us</a>`;

describe('website pages (M53)', () => {
  test('one page per kind, from the same website only', () => {
    expect(pickPages(html, 'https://www.acme.example/')).toEqual(['https://www.acme.example/about-us', 'https://www.acme.example/services', 'https://www.acme.example/get-in-touch']);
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
