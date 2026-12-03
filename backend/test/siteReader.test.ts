import { describe, expect, test } from 'vitest';
import { isPrivateAddress, normalizeHost, parseHomepage, readSite } from '../src/services/siteReader';

describe('site reader guards', () => {
  test('private, loopback, link-local and reserved addresses are blocked', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1']) expect(isPrivateAddress(ip), ip).toBe(true);
    for (const ip of ['8.8.8.8', '151.101.1.69', '2606:4700::6810:84e5']) expect(isPrivateAddress(ip), ip).toBe(false);
  });
  test('only plain public hostnames are accepted', () => {
    expect(normalizeHost('Example.COM')).toBe('example.com');
    expect(normalizeHost('https://shop.example.co.uk/path')).toBe('shop.example.co.uk');
    for (const bad of ['localhost', 'http://127.0.0.1', 'https://a:b@site.com', 'site.com:8080', 'file:///etc/passwd', 'ftp://site.com', 'intranet.local', 'thing.internal', 'x.example', '[::1]'])
      expect(normalizeHost(bad), bad).toBe('');
  });
  test('names that resolve to private addresses are refused before fetching', async () => {
    const r = await readSite('localtest.me');
    expect(r.status).toBe('failed');
  });
  test('reader extracts only what the page says, without scripts or styles', () => {
    const html = '<html><head><title>Corner Salon</title><meta name="description" content="Book online"><script>secret()</script></head><body><h1>Cuts &amp; colour</h1><style>.x{}</style><a href="/b">Book now</a><p>Walk-ins welcome</p><script src="https://cdn.shopify.com/x.js"></script></body></html>';
    const p = parseHomepage(html);
    expect(p.title).toBe('Corner Salon');
    expect(p.description).toBe('Book online');
    expect(p.headings).toEqual(['Cuts & colour']);
    expect(p.excerpt).not.toContain('secret');
    expect(p.tech.map(t => t.name)).toContain('Shopify');
  });
});
