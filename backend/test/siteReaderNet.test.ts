import dns from 'node:dns';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MockAgent } from 'undici';
import { guardedLookup, readContextPage, readSite, MAX_PAGE } from '../src/services/siteReader';

/* Network behaviour of the homepage reader: undici's MockAgent stands in for the sites, a stub stands in for DNS. */
const records: Record<string, string> = { 'salon-site.com': '93.184.216.34', 'internal-site.com': '10.0.0.5', 'meta-site.com': '169.254.169.254', 'mixed-site.com': '93.184.216.34,127.0.0.1' };
const addresses = (host: string) => (records[host] ?? '').split(',').filter(Boolean).map(address => ({ address, family: 4 }));
const html = (body: string) => '<html><head><title>A salon</title></head><body><h1>Book an appointment</h1>' + body + '</body></html>';

let mock: MockAgent;
beforeEach(() => {
  vi.spyOn(dns.promises, 'lookup').mockImplementation((async (host: string) => {
    const list = addresses(host);
    if (!list.length) throw Object.assign(new Error('getaddrinfo ENOTFOUND ' + host), { code: 'ENOTFOUND' });
    return list;
  }) as never);
  mock = new MockAgent();
  mock.disableNetConnect();
});
afterEach(async () => { vi.restoreAllMocks(); await mock.close(); });

describe('site reader over the network (stubbed)', () => {
  it('reads the specified context page and retains text beyond the website summary', async () => {
    mock.get('https://salon-site.com').intercept({ path: '/services?area=west' }).reply(200,
      html('Appointments. '.repeat(500) + 'Staff approve exceptions.'), { headers: { 'content-type': 'text/html' } });
    const text = await readContextPage('https://salon-site.com/services?area=west', { dispatcher: mock });
    expect(text).toContain('Staff approve exceptions.');
  });

  it('rejects a non-page response instead of adding an empty reference', async () => {
    mock.get('https://salon-site.com').intercept({ path: '/image' }).reply(200, 'picture', { headers: { 'content-type': 'image/png' } });
    await expect(readContextPage('https://salon-site.com/image', { dispatcher: mock })).rejects.toThrow();
  });

  it('reads a public homepage', async () => {
    mock.get('https://salon-site.com').intercept({ path: '/' }).reply(200, html('Walk-ins welcome.'), { headers: { 'content-type': 'text/html' } });
    const site = await readSite('salon-site.com', { dispatcher: mock });
    expect(site.status).toBe('read');
    expect(site.title).toBe('A salon');
  });

  it('refuses a redirect to a host that resolves to a private address', async () => {
    mock.get('https://salon-site.com').intercept({ path: '/' }).reply(302, '', { headers: { location: 'https://internal-site.com/admin' } });
    const site = await readSite('salon-site.com', { dispatcher: mock });
    expect(site).toMatchObject({ status: 'failed', error: 'That address isn’t a public website.' });
  });

  it('refuses a redirect to the cloud metadata address, an IP literal, a port or credentials', async () => {
    for (const location of ['https://meta-site.com/latest', 'http://169.254.169.254/', 'https://salon-site.com:8080/', 'https://a:b@salon-site.com/', 'file:///etc/passwd']) {
      const pool = mock.get('https://salon-site.com');
      pool.intercept({ path: '/' }).reply(302, '', { headers: { location } });
      const site = await readSite('salon-site.com', { dispatcher: mock });
      expect(site, location).toMatchObject({ status: 'failed', error: 'That address isn’t a public website.' });
    }
  });

  it('refuses a host where any resolved address is private', async () => {
    const site = await readSite('mixed-site.com', { dispatcher: mock });
    expect(site).toMatchObject({ status: 'failed', error: 'That address isn’t a public website.' });
  });

  it('gives up after the timeout', async () => {
    mock.get('https://salon-site.com').intercept({ path: '/' }).reply(200, html('slow'), { headers: { 'content-type': 'text/html' } }).delay(1500);
    const t = Date.now();
    const site = await readSite('salon-site.com', { dispatcher: mock, timeoutMs: 200 });
    expect(site).toMatchObject({ status: 'failed', error: 'The website took too long to respond.' });
    expect(Date.now() - t).toBeLessThan(1400);
  });

  it('gives up when the DNS lookup itself stalls (the timeout covers the pre-check too)', async () => {
    // A resolver that never answers (seen on a flaky network on 2026-12-07: reads hung past 30 s).
    vi.spyOn(dns.promises, 'lookup').mockImplementation((() => new Promise(() => {})) as never);
    const t = Date.now();
    const site = await readSite('salon-site.com', { dispatcher: mock, timeoutMs: 200 });
    expect(site).toMatchObject({ status: 'failed', error: 'The website took too long to respond.' });
    expect(Date.now() - t).toBeLessThan(1400);
  });

  it('stops reading at the size cap', async () => {
    const huge = html('<p>' + 'x'.repeat(MAX_PAGE * 2) + '</p><h2>Past the cap</h2>');
    mock.get('https://salon-site.com').intercept({ path: '/' }).reply(200, huge, { headers: { 'content-type': 'text/html' } });
    const site = await readSite('salon-site.com', { dispatcher: mock });
    expect(site.status).toBe('read');
    expect(site.headings).toContain('Book an appointment');
    expect(site.headings).not.toContain('Past the cap');
  });

  it('stops after too many redirects', async () => {
    const pool = mock.get('https://salon-site.com');
    for (let i = 0; i < 6; i++) pool.intercept({ path: '/' }).reply(302, '', { headers: { location: 'https://salon-site.com/' } });
    const site = await readSite('salon-site.com', { dispatcher: mock });
    expect(site).toMatchObject({ status: 'failed', error: 'The website redirected too many times.' });
  });

  it('the connect-time lookup refuses private addresses even if DNS changed after the first check', async () => {
    vi.spyOn(dns, 'lookup').mockImplementation(((_h: string, _o: unknown, cb: (e: null, a: { address: string; family: number }[]) => void) => cb(null, [{ address: '127.0.0.1', family: 4 }])) as never);
    const err = await new Promise(resolve => guardedLookup('salon-site.com', {}, e => resolve(e)));
    expect(err).toMatchObject({ code: 'EPRIVATE' });
  });
});
