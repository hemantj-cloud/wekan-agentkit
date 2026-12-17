import { selectPassages } from './passages';
import dns from 'node:dns';
import net from 'node:net';
import { Agent, fetch as ufetch } from 'undici';
import type { SiteRead } from '@agentkit/domain';

/*
 * Reads one public homepage. Merges the prototype's site-reader guards with persona-ai's ssrf.ts:
 * public http(s) only, no ports or credentials, every resolved address must be public, the address is checked
 * again at connect time (no DNS rebinding), at most 4 redirects each re-checked, 6 s timeout, 800 KB cap.
 */

const blockedV4: [string, number][] = [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]];
const toInt = (ip: string) => ip.split('.').reduce((a, o) => ((a << 8) + Number(o)) >>> 0, 0);

export function isPrivateAddress(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const n = toInt(ip);
    return blockedV4.some(([base, bits]) => (n >>> (32 - bits)) === (toInt(base) >>> (32 - bits)));
  }
  const words = ipv6Words(ip);
  if (!words) return true; // unparseable: refuse
  const embedded = () => [words[6] >> 8, words[6] & 255, words[7] >> 8, words[7] & 255].join('.');
  // IPv4-mapped (::ffff:a.b.c.d, in dotted or hex form): judge the IPv4 address.
  if (words.slice(0, 5).every(w => w === 0) && words[5] === 0xffff) return isPrivateAddress(embedded());
  // NAT64 well-known prefix 64:ff9b::/96 (RFC 6052). IPv6-only and mobile networks (DNS64) return these for every
  // public site; the embedded IPv4 decides, so 64:ff9b::7f00:1 (127.0.0.1) is still refused.
  if (words[0] === 0x64 && words[1] === 0xff9b && words.slice(2, 6).every(w => w === 0)) return isPrivateAddress(embedded());
  const v6 = words.map(w => w.toString(16).padStart(4, '0')).join(':');
  return words.every(w => w === 0) || (words.slice(0, 7).every(w => w === 0) && words[7] === 1)
    // Unique local, link-local, multicast, documentation, NAT64 local-use 64:ff9b:1::/48 and anything else under 64:ff9b.
    || /^(fc|fd|fe[89ab]|ff|2001:0db8|0064:ff9b)/.test(v6);
}

/** The eight 16-bit words of an IPv6 address (accepts :: and a trailing dotted IPv4), or undefined if it isn't one. */
function ipv6Words(ip: string): number[] | undefined {
  let s = ip.toLowerCase().replace(/^\[|\]$/g, '').replace(/%.*$/, '');
  if (!net.isIPv6(s)) return undefined;
  const dotted = s.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted) { const n = toInt(dotted[1]); s = s.slice(0, -dotted[1].length) + ((n >>> 16).toString(16)) + ':' + ((n & 0xffff).toString(16)); }
  const [head, tail] = s.split('::');
  const part = (x?: string) => (x ? x.split(':').filter(Boolean).map(h => parseInt(h, 16)) : []);
  const h = part(head), t = s.includes('::') ? part(tail) : [];
  const words = s.includes('::') ? [...h, ...Array(8 - h.length - t.length).fill(0), ...t] : h;
  return words.length === 8 ? words : undefined;
}

export function normalizeHost(raw: string): string {
  try {
    const s = String(raw).trim();
    const url = new URL(s.includes('://') ? s : 'https://' + s);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.port) return '';
    const host = url.hostname.toLowerCase();
    if (net.isIP(host.replace(/^\[|\]$/g, '')) || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(host) || /\.(local|localhost|internal|lan|home|example|test|invalid|onion)$/.test(host)) return '';
    return host;
  } catch { return ''; }
}

type LookupCb = (err: NodeJS.ErrnoException | null, address?: string | dns.LookupAddress[], family?: number) => void;
/** Connect-time lookup: refuses private addresses even if DNS changed since the first check. */
export function guardedLookup(hostname: string, options: dns.LookupOptions, callback: LookupCb) {
  dns.lookup(hostname, { all: true }, (err, addresses) => {
    if (err) return callback(err);
    if (!addresses.length || addresses.some(a => isPrivateAddress(a.address))) return callback(Object.assign(new Error('private'), { code: 'EPRIVATE' }));
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
}
export const MAX_PAGE = 800_000;
const agent = new Agent({ connect: { lookup: guardedLookup as never, timeout: 6000 }, headersTimeout: 6000, bodyTimeout: 6000 });

/** The pre-check shares the read's time limit: a stalled resolver must not leave the founder on “Reading…”. */
async function assertPublic(host: string, timeoutMs: number) {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(Object.assign(new Error('DNS lookup timeout'), { name: 'TimeoutError' })), timeoutMs); });
  try {
    const addresses = await Promise.race([dns.promises.lookup(host, { all: true }), timeout]);
    if (!addresses.length || addresses.some(a => isPrivateAddress(a.address))) throw new Error('private');
  } finally { clearTimeout(timer); }
}

/** Test seams only: production uses the guarded agent and a 6 s timeout. */
export type ReadOptions = { dispatcher?: Agent | import('undici').Dispatcher; timeoutMs?: number };

async function fetchPublic(start: string, limit: number, accept: string, opts: ReadOptions = {}, sameHost?: string) {
  let url = new URL(start);
  for (let hop = 0; hop < 5; hop++) {
    if ((sameHost && bare(url.hostname) !== sameHost) || !normalizeHost(url.href)) throw new Error('blocked');
    await assertPublic(url.hostname, opts.timeoutMs ?? 6000);
    const response = await ufetch(url, {
      redirect: 'manual', signal: AbortSignal.timeout(opts.timeoutMs ?? 6000), dispatcher: opts.dispatcher ?? agent,
      headers: { 'User-Agent': 'WeKanAIStudios/1.0 (reads a few public pages of one website on request)', Accept: accept },
    });
    const location = response.headers.get('location');
    if (response.status >= 300 && response.status < 400 && location) {
      await response.body?.cancel().catch(() => {});
      url = new URL(location, url);
      continue;
    }
    if (!response.ok || !response.body) throw new Error('status ' + response.status);
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      while (size < limit) {
        const part = await reader.read();
        if (part.done) break;
        chunks.push(part.value);
        size += part.value.length;
      }
    } finally { reader.cancel().catch(() => {}); }
    return { url: url.href, headers: response.headers, atLimit: size >= limit, text: new TextDecoder().decode(Buffer.concat(chunks).subarray(0, limit)) };
  }
  throw new Error('redirects');
}

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…' };
const decode = (s: string) => s.replace(/&(#x?[\da-f]+|[a-z]+);/gi, (_m, e: string) => e[0] === '#' ? String.fromCodePoint(parseInt(e.slice(1).replace(/^x/i, ''), /^#x/i.test(e) ? 16 : 10) || 32) : entities[e.toLowerCase()] ?? ' ');
const clean = (s: string) => decode(s.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

function attributes(tag: string) {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([a-zA-Z:_-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) out[m[1].toLowerCase()] = decode(m[3] ?? m[4] ?? '');
  return out;
}

type TechKind = 'platform' | 'booking' | 'chat' | 'crm' | 'email';
const techRules: [string, TechKind, RegExp, string][] = [
  ['Shopify', 'platform', /cdn\.shopify\.com|Shopify\.theme|\.myshopify\.com/i, 'Page loads Shopify storefront assets'],
  ['WooCommerce', 'platform', /woocommerce/i, 'Page references WooCommerce'],
  ['Wix', 'platform', /static\.wixstatic\.com|wix-bolt/i, 'Page loads Wix assets'],
  ['Squarespace', 'platform', /static1\.squarespace\.com|squarespace-cdn/i, 'Page loads Squarespace assets'],
  ['Webflow', 'platform', /webflow\.(js|com)|data-wf-page/i, 'Page loads Webflow assets'],
  ['WordPress', 'platform', /wp-content\//i, 'Page loads WordPress assets'],
  ['Calendly', 'booking', /calendly\.com/i, 'Page embeds Calendly'],
  ['Acuity Scheduling', 'booking', /acuityscheduling\.com/i, 'Page links to Acuity Scheduling'],
  ['Fresha', 'booking', /fresha\.com/i, 'Page links to Fresha'],
  ['Vagaro', 'booking', /vagaro\.com/i, 'Page links to Vagaro'],
  ['Booksy', 'booking', /booksy\.com/i, 'Page links to Booksy'],
  ['Setmore', 'booking', /setmore\.com/i, 'Page links to Setmore'],
  ['SimplyBook.me', 'booking', /simplybook\.(me|it)/i, 'Page links to SimplyBook.me'],
  ['Square Appointments', 'booking', /squareup\.com\/appointments|square\.site\/book/i, 'Page links to Square Appointments'],
  ['Mindbody', 'booking', /mindbodyonline\.com|mindbody\.io/i, 'Page links to Mindbody'],
  ['OpenTable', 'booking', /opentable\.com/i, 'Page links to OpenTable'],
  ['Cal.com', 'booking', /cal\.com\//i, 'Page links to Cal.com'],
  ['HubSpot', 'crm', /js\.hs-scripts\.com|hsforms|meetings\.hubspot\.com/i, 'Page loads HubSpot scripts'],
  ['Intercom', 'chat', /widget\.intercom\.io|intercomcdn/i, 'Page loads an Intercom chat widget'],
  ['Zendesk', 'chat', /static\.zdassets\.com/i, 'Page loads a Zendesk widget'],
  ['Tidio', 'chat', /tidio\.co/i, 'Page loads a Tidio chat widget'],
  ['Klaviyo', 'email', /klaviyo\.com/i, 'Page loads Klaviyo sign-up forms'],
  ['Mailchimp', 'email', /chimpstatic\.com|list-manage\.com/i, 'Page loads Mailchimp sign-up forms'],
];

/** A declared `theme-color` as #rrggbb, or undefined. Only plain hex colours are taken; names, rgb() and media variants are ignored. */
export function themeColorOf(value?: string) {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value?.trim() ?? '');
  if (!m) return undefined;
  return ('#' + (m[1].length === 3 ? m[1].split('').map(c => c + c).join('') : m[1])).toLowerCase();
}

const visible = (html: string) => html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|noscript|svg|template|head)\b[\s\S]*?<\/\1\s*>/gi, ' ');
/** Menus and footers repeat on every page and say little about the business. */
const withoutMenus = (body: string) => body.replace(/<(nav|footer|aside)\b[\s\S]*?<\/\1\s*>/gi, ' ');

function bodyText(body: string, budget: number) {
  const lines = withoutMenus(body)
    .replace(/<(div|section|ul|header)\b[^>]*(?:class|id|role)=["'][^"']*(?:cookie-banner|cookie-notice|navigation|nav-menu|navbar|footer|w-nav-menu)[^"']*["'][^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .split(/<\/?(?:div|h[1-6]|p|li|section|br|article|label|form|tr)\b[^>]*>/i)
    .map(clean).filter(line => !/\b(?:accept all|manage cookies|cookie preferences|we use cookies|all rights reserved)\b/i.test(line))
    .flatMap(line => line.length > 600 ? line.split(/(?<=[.!?])\s+/) : [line]);
  return selectPassages(lines, budget);
}

const pageKinds = [
  /\b(how[- ](?:it|we|this)[- ]works?|our[- ]process|getting[- ]started|how[- ]to[- ](?:apply|order|book))\b/i,
  /\b(services?|products?|solutions?|what[- ]we[- ]do|coverage|insurance)\b/i,
  /\b(about([- ]us)?|who[- ]we[- ]are|our[- ](story|company|team)|company$)\b/i,
  /\b(faqs?|frequently[- ]asked|questions)\b/i,
  /\b(support|help|customer[- ]service)\b/i,
  /\b(contact([- ]us)?|book(ing)?|appointments?|enquir(?:y|ies)|get[- ]in[- ]touch)\b/i,
  /\b(pricing|prices|plans|quotes?)\b/i,
];
const bare = (host: string) => host.replace(/^www\./, '');
/** Up to seven pages of the same website, one per kind, the shortest address first. */
export function pickPages(html: string, base: string) {
  const home = new URL(base);
  const links = [...visible(html).matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].flatMap(m => {
    const href = attributes(m[1]).href;
    if (!href || /^(mailto|tel|javascript):|^#/i.test(href)) return [];
    let url: URL;
    try { url = new URL(href, home); } catch { return []; }
    if (url.username || url.password || url.port || url.href.length > 2000 || !/^https?:$/.test(url.protocol) || bare(url.hostname) !== bare(home.hostname) || url.pathname === home.pathname || /\.(pdf|jpe?g|png|zip|docx?)$/i.test(url.pathname)) return [];
    url.hash = ''; url.search = ''; url.protocol = 'https:';
    return [{ url: url.href, path: url.pathname, label: clean(m[2]) }];
  }).sort((a, b) => a.path.length - b.path.length);
  const picked: string[] = [];
  for (const kind of pageKinds) {
    const hit = links.find(l => !picked.includes(l.url) && (kind.test(l.path) || (l.label.length < 40 && kind.test(l.label))));
    if (hit) picked.push(hit.url);
  }
  return picked;
}

/** One further page: its title and its text without menus and footers. */
export function parsePage(html: string) {
  return {
    title: clean(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '').slice(0, 300) || undefined,
    text: bodyText(visible(html), 6000),
  };
}

/** Reads the picked pages side by side. A page that fails, leaves the website or says nothing is left out. */
async function readPages(urls: string[], home: string, opts: ReadOptions, excerpt: string) {
  const read = await Promise.all(urls.map(async url => {
    try {
      const page = await fetchPublic(url, MAX_PAGE, 'text/html,application/xhtml+xml', { ...opts, timeoutMs: opts.timeoutMs ?? 4000 }, bare(new URL(home).hostname));
      if (!/html/i.test(page.headers.get('content-type') ?? '') || bare(new URL(page.url).hostname) !== bare(new URL(home).hostname)) return undefined;
      const parsed = parsePage(page.text);
      return parsed.text.length >= 100 ? { url: page.url, ...parsed } : undefined;
    } catch { return undefined; }
  }));
  const seen = new Set(excerpt.toLowerCase().split('\n'));
  return read.flatMap(p => {
    if (!p || p.url === home || p.url.length > 2000) return [];
    const text = selectPassages(p.text.split('\n'), 6000, seen);
    return text.length >= 100 ? [{ ...p, text }] : [];
  });
}

export function parseHomepage(html: string, headers?: { get(name: string): string | null }) {
  const metas = [...html.matchAll(/<meta\b[^>]*>/gi)].map(m => attributes(m[0]));
  const meta = (key: string) => metas.find(m => (m.name ?? m.property ?? '').toLowerCase() === key)?.content?.trim();
  const body = visible(html);
  const unique = (list: string[]) => [...new Set(list.filter(s => s && s.length > 1 && s.length < 140))];
  const headings = unique([...body.matchAll(/<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/gi)].map(m => clean(m[1]).slice(0, 300))).slice(0, 12);
  const links = unique([...body.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)].map(m => clean(m[1])).filter(s => s.length < 40)).slice(0, 40);
  const tech = techRules.filter(([, , pattern]) => pattern.test(html)).map(([name, kind, , evidence]) => ({ name, kind, evidence }));
  if (headers?.get('x-shopid') || /shopify/i.test(headers?.get('powered-by') ?? '')) {
    if (!tech.some(t => t.name === 'Shopify')) tech.unshift({ name: 'Shopify', kind: 'platform', evidence: 'Server responds with Shopify headers' });
  }
  const currency = html.match(/Shopify\.currency\s*=\s*\{"active":"([A-Z]{3})"/)?.[1];
  return {
    title: (clean(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '') || meta('og:title'))?.slice(0, 500),
    description: (meta('description') || meta('og:description'))?.slice(0, 2000),
    siteName: meta('og:site_name')?.slice(0, 300),
    themeColor: themeColorOf(meta('theme-color')),
    headings, links, tech, currency,
    excerpt: bodyText(body, 12000),
  };
}

type FeedProduct = { title?: unknown; product_type?: string; vendor?: string; images?: { src?: unknown }[]; variants?: { price?: string; available?: boolean }[] };
export function parseProducts(json: unknown, currency?: string) {
  const products = Array.isArray((json as { products?: unknown })?.products) ? (json as { products: FeedProduct[] }).products : [];
  return products.slice(0, 8).map(p => {
    const variant = Array.isArray(p.variants) ? p.variants[0] : undefined;
    const price = variant?.price ? (currency ? currency + ' ' : '') + variant.price : '';
    return {
      title: String(p.title ?? '').slice(0, 120), price,
      image: typeof p.images?.[0]?.src === 'string' && /^https:\/\//.test(p.images[0].src) ? p.images[0].src : undefined,
      available: Array.isArray(p.variants) ? p.variants.some(v => v.available !== false) : undefined,
      detail: [p.product_type, p.vendor].filter(Boolean).join(' · ').slice(0, 80) || undefined,
    };
  }).filter(p => p.title);
}

/** Reads a homepage and a few more pages of the same website. Never throws: failures come back as a `failed` SiteRead with a plain-language reason. */
export async function readSite(raw: string, opts: ReadOptions = {}): Promise<SiteRead> {
  const at = new Date().toISOString();
  const host = normalizeHost(raw);
  if (!host) return { status: 'failed', error: 'Enter a public website address, such as example.com.', at };
  try {
    const page = await fetchPublic('https://' + host + '/', MAX_PAGE, 'text/html,application/xhtml+xml', opts);
    const type = page.headers.get('content-type') ?? '';
    if (!/html|text\/plain/i.test(type)) return { status: 'failed', error: 'The homepage didn’t return a readable page.', at };
    const { currency, ...parsed } = parseHomepage(page.text, page.headers);
    const result: SiteRead = { status: 'read', url: page.url, ...parsed, at };
    if (parsed.tech.some(t => t.name === 'Shopify')) {
      try {
        const feed = await fetchPublic(new URL('/products.json?limit=8', page.url).href, 600_000, 'application/json', opts);
        const products = parseProducts(JSON.parse(feed.text), currency);
        if (products.length) Object.assign(result, { products, productSource: 'Public product feed on ' + host });
      } catch { /* The product feed is optional; stores may disable it. */ }
    }
    if (!result.title && !result.description && (result.excerpt ?? '').length < 40) return { status: 'failed', error: 'The homepage had no readable text. It may rely on JavaScript to render.', at };
    const pages = await readPages(pickPages(page.text, page.url), page.url, opts, parsed.excerpt);
    if (pages.length) result.pages = pages;
    return result;
  } catch (error) {
    const e = error as NodeJS.ErrnoException & { cause?: NodeJS.ErrnoException };
    const message = String(e?.message ?? '') + ' ' + String(e?.cause?.message ?? '') + ' ' + String(e?.cause?.code ?? e?.code ?? '');
    return {
      status: 'failed', at,
      error: /private|blocked|EPRIVATE/.test(message) ? 'That address isn’t a public website.'
        : /ENOTFOUND|EAI_AGAIN/.test(message) ? 'That website address couldn’t be found.'
        : /timeout|abort|Timeout/i.test(String(e?.name) + message) ? 'The website took too long to respond.'
        : /status 40[13]/.test(message) ? 'The website blocked automated reading.'
        : /redirects/.test(message) ? 'The website redirected too many times.'
        : 'The website couldn’t be read.',
    };
  }
}


/** Read only the public page explicitly requested by the agency. Keep the path and query. */
export async function readContextPage(url: string, opts: ReadOptions = {}) {
  const page = await fetchPublic(url, MAX_PAGE, 'text/html,application/xhtml+xml,text/plain', opts);
  const type = page.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (page.atLimit || !type || !['text/html', 'application/xhtml+xml', 'text/plain'].includes(type)) throw new Error('Unreadable page');
  const text = type === 'text/plain' ? page.text.trim() : clean(withoutMenus(visible(page.text)));
  if (!text || text.length > 200_000 || text.includes('\0')) throw new Error('No usable page text');
  return text;
}
