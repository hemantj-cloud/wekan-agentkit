import { templates, type Template } from './catalogue';

export type Product = { title: string; price: string; image?: string; url?: string; available?: boolean; detail?: string };
export type Tech = { name: string; kind: 'platform' | 'booking' | 'chat' | 'crm' | 'email'; evidence: string };
export type SiteRead = {
  status: 'read' | 'failed' | 'unavailable';
  url?: string; title?: string; description?: string; siteName?: string; headings?: string[]; links?: string[]; excerpt?: string;
  tech?: Tech[]; products?: Product[]; productSource?: string; error?: string; at: string;
  /** Other public pages of the same website (about, services, pricing, contact), read for business summaries. */
  pages?: { url: string; title?: string; text: string }[];
  /** The homepage's declared `theme-color` (a hex colour), the only source of client branding (clientBrand.ts). */
  themeColor?: string;
  /** Set when the page text was prepared for the demo instead of read live. Shown wherever the read is cited. */
  prepared?: string;
  /** Pages a prepared summary was written from, shown with its findings. */
  sources?: { label: string; url: string }[];
  /** Findings written from those pages for a prepared summary. */
  findings?: SiteFinding[];
  summary?: 'ai' | 'rules';
  retryable?: boolean;
};
export type FindingIcon = 'business' | 'service' | 'quote' | 'catalogue' | 'booking' | 'team' | 'note';
/** One thing learned about the client. `title` is the short bold line; `text` the supporting sentence. */
/** `quote` is verbatim homepage text; `by: 'ai'` marks a finding an AI wrote, whose quote was checked against the page (M34). */
export type SiteFinding = { title?: string; text: string; source: string; url?: string; icon: FindingIcon; quote?: string; by?: 'ai' | 'rules' | 'manual' | 'edited' | 'excerpt' };
export type Evidence = { sourceName?: string; url?: string; templateId: string; label: string; quote: string; source: 'site' | 'told' | 'note' | 'answer' | 'file'; weight: number };
export type Kind = 'insurance' | 'legal' | 'saas' | 'supplier' | 'professional' | 'organization' | 'general';

export type ClientFacts = { name: string; website: string; site?: SiteRead; told: string[]; note: string; files?: { name: string; text?: string }[]; extra?: Evidence[] };

type Signal = { template: string; label: string; pattern: RegExp; weight: number };

const signals: Signal[] = [
  { template: 'database-connector', label: 'Keeps jobs, orders, invoices or tickets in its own database', pattern: /\b(our (own )?database|sql server|postgres(ql)?|mysql|mongodb|in-house system|job management|work orders?|service tickets?|invoic(es|ing) (system|portal))\b/i, weight: 3 },
  { template: 'database-connector', label: 'Staff pull reports and look-ups from internal data', pattern: /\b(reporting|reports? (on|from)|dashboards?|kpis?|look ?ups?|data team|business intelligence|spreadsheets?)\b/i, weight: 2 },
  { template: 'api-connector', label: 'Runs a platform or portal with an API', pattern: /\b(api|rest api|developer (docs|portal)|integrations? (with|via)|customer portal|tracking (portal|numbers?)|track (your|a) (shipment|order))\b/i, weight: 3 },
  { template: 'api-connector', label: 'Operates logistics, field service or facilities', pattern: /\b(logistics|shipments?|freight|field (service|teams?|engineers?)|facilities management|fleet|depots?|warehous\w+)\b/i, weight: 2 },
  { template: 'approved-actions', label: 'Handles changes that need sign-off', pattern: /\b(approvals?|sign-?off|change requests?|purchase (orders?|requests?)|authori[sz]ation|audit trail|compliance)\b/i, weight: 2 },
  { template: 'saas-app', label: 'Sells a software product with customer accounts', pattern: /\b(saas|software as a service|start (your )?free trial|sign up free|pricing plans?|per (user|seat)|log ?in to your account|our app|integrations marketplace)\b/i, weight: 3 },
  { template: 'saas-app', label: 'Publishes an API or OAuth for its product', pattern: /\b(oauth|developer (api|platform)|public api|api (docs|reference|keys?)|webhooks)\b/i, weight: 3 },
  { template: 'saas-readonly', label: 'Customers check schedules, calendars or status in the product', pattern: /\b(content calendar|schedul(e|ing) (posts?|content)|publishing calendar|status page|project (timeline|status)|campaigns?)\b/i, weight: 3 },
  { template: 'servicing-desk', label: 'An insurance agency or broker with a servicing team', pattern: /\b(insurance (agency|agencies|broker(s|age)?)|independent agen(t|cy)|brokerage|mga|policy (service|servicing|changes?)|certificates? of insurance|id cards?|endorsements?|renewals?)\b/i, weight: 4 },
  { template: 'servicing-desk', label: 'Offers personal or commercial lines', pattern: /\b(auto insurance|home(owners)? insurance|commercial (lines|insurance)|personal lines|business insurance|general liability|workers'? comp)\b/i, weight: 3 },
  { template: 'carrier-pack', label: 'Works with several insurance carriers', pattern: /\b(carriers?|we (work|partner) with (\d+|over|many|leading) (insurance )?(carriers|companies|insurers)|compare (quotes|rates) from|a[- ]rated (carriers|insurers))\b/i, weight: 3 },
  { template: 'operations-desk', label: 'Distributes products to business customers', pattern: /\b(distribut(or|ion)|wholesale|b2b|trade (customers|accounts)|bulk orders?|product (catalog(ue)?|range)|stock levels?|inventory)\b/i, weight: 3 },
  { template: 'operations-desk', label: 'Serves accounts across orders, deliveries and invoices', pattern: /\b(account (managers?|teams?)|order (status|tracking|history)|deliver(y|ies)|customer service team|purchase orders?)\b/i, weight: 2 },
  { template: 'quote-desk', label: 'Prepares quotes and proposals for customers', pattern: /\b(request a (quote|quotation)|get a (free )?quote|price (books?|lists?)|quot(es|ations?) for|volume pricing|tiered pricing|contract pricing|bulk pricing|proposals?)\b/i, weight: 4 },
  { template: 'legal-intake', label: 'A law firm taking on new matters', pattern: /\b(law firm|attorneys?|lawyers?|abogados?|solicitors?|legal (services|advice|team)|practice areas?|free (case )?(evaluation|consultation)|personal injury|immigration|family law|employment law|bufete)\b/i, weight: 4 },
  { template: 'legal-intake', label: 'Asks prospective clients to describe their case', pattern: /\b(tell us about your case|case (evaluation|review)|new client (intake|enquir\w+|inquir\w+)|contact (our|a) (lawyer|attorney)|consulta)\b/i, weight: 3 },
];

export const needs = [
  { id: 'database', template: 'database-connector', label: 'Staff need answers from their own database' },
  { id: 'api', template: 'api-connector', label: 'A key system has an API but no assistant connector' },
  { id: 'changes', template: 'approved-actions', label: 'Staff make changes that need approval' },
  { id: 'saas', template: 'saas-app', label: 'Sells a SaaS product with an API' },
  { id: 'insurance', template: 'servicing-desk', label: 'An insurance agency with a servicing team' },
  { id: 'operations', template: 'operations-desk', label: 'Answers customer, order and stock questions across systems' },
  { id: 'quotes', template: 'quote-desk', label: 'Builds quotes from a price book' },
  { id: 'legal', template: 'legal-intake', label: 'A law firm with new-client enquiries' },
] as const;

const bookingTech = /calendly|acuity|fresha|vagaro|booksy|setmore|simplybook|square appointments|mindbody|zocdoc|opentable|resy|cal\.com|hubspot meetings/i;

const quoteMax = 140;
const sep = ' · ';

/** Pieces of `s` split after the boundary pattern, with their offsets. */
function pieces(s: string, boundary: RegExp) {
  const out: { at: number; text: string }[] = [];
  let at = 0;
  for (const m of s.matchAll(boundary)) { const end = (m.index ?? 0) + m[0].length; out.push({ at, text: s.slice(at, end) }); at = end; }
  out.push({ at, text: s.slice(at) });
  return out.filter(p => p.text.trim());
}

/**
 * The evidence around a match: the whole sentence it sits in, taken from the one page segment that contains it (a heading,
 * a link or a sentence of copy), never a run of navigation labels. A long sentence is cut at clause boundaries, and only a
 * single overlong clause is cut at word boundaries. Every cut is marked with an ellipsis.
 */
function quoteAround(text: string, match: RegExpExecArray) {
  const at = match.index, end = at + match[0].length;
  const before = text.lastIndexOf(sep, at);
  const s0 = before < 0 ? 0 : before + sep.length;
  const after = text.indexOf(sep, end);
  const seg = text.slice(s0, after < 0 ? text.length : after);
  const m0 = at - s0, m1 = end - s0;
  const sentence = pieces(seg, /[.!?]+(?=\s|$)/g).find(p => m0 < p.at + p.text.length) ?? { at: 0, text: seg };
  const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();
  if (tidy(sentence.text).length <= quoteMax) return tidy(sentence.text);
  const clauses = pieces(sentence.text, /[,;:–—](?=\s)/g);
  const local0 = m0 - sentence.at, local1 = m1 - sentence.at;
  let lo = clauses.findIndex(c => local0 < c.at + c.text.length);
  let hi = clauses.findIndex(c => local1 <= c.at + c.text.length);
  if (lo < 0) lo = 0; if (hi < lo) hi = lo;
  const span = (a: number, b: number) => tidy(clauses.slice(a, b + 1).map(c => c.text).join(''));
  if (span(lo, hi).length > quoteMax) {
    const s = sentence.text, from = Math.max(0, local0 - 50), to = Math.min(s.length, local1 + 50);
    let raw = s.slice(from, to);
    if (from > 0) raw = raw.replace(/^\S*\s+/, '');
    if (to < s.length) raw = raw.replace(/\s+\S*$/, '');
    return (from > 0 ? '…' : '') + tidy(raw).replace(/[,;:–—]$/, '') + (to < s.length ? '…' : '');
  }
  while (true) {
    if (hi + 1 < clauses.length && span(lo, hi + 1).length <= quoteMax) hi++;
    else if (lo > 0 && span(lo - 1, hi).length <= quoteMax) lo--;
    else break;
  }
  return (lo > 0 ? '…' : '') + span(lo, hi).replace(/[,;:–—]$/, '') + (hi < clauses.length - 1 ? '…' : '');
}

const negated = /\b(no|not|never|don'?t|doesn'?t|do not|does not|without|already (have|handled))\b/i;

export function siteText(site?: SiteRead) {
  if (!site || site.status !== 'read') return '';
  return [site.title, site.description, ...(site.headings ?? []), ...(site.links ?? []), site.excerpt].filter(Boolean).join(' · ');
}

/** Everything read from the website. The AI findings may quote any of it; the keyword rules (`siteText`) stay on the homepage. */
export const readText = (site?: SiteRead) => [siteText(site), ...(site?.status === 'read' ? (site.pages ?? []).map(p => p.text) : [])].filter(Boolean).join(' · ');

export function evidenceFor(facts: ClientFacts): Evidence[] {
  const found: Evidence[] = [];
  const text = siteText(facts.site);
  for (const s of signals) {
    const match = s.pattern.exec(text);
    if (match) found.push({ templateId: s.template, label: s.label, quote: quoteAround(text, match), source: 'site', weight: s.weight });
  }
  if (facts.site?.status === 'read') {
    for (const page of facts.site.pages ?? []) {
      const quote = page.text.split('\n').find(line => /^(?:order (?:tracking|status)|track (?:your|an) order)[.!]?$/i.test(line.trim()));
      if (!quote) continue;
      found.push({ templateId: 'operations-desk', label: 'Helps customers track their orders', quote: quote.trim(), url: page.url, source: 'site', weight: 2 });
      break;
    }
  }
  for (const tech of facts.site?.tech ?? []) {
    // A CRM on the site means customer records the Operations Desk can read; online ordering means orders and stock.
    if (tech.kind === 'crm') found.push({ templateId: 'operations-desk', label: 'Keeps customers in a CRM', quote: tech.evidence, source: 'site', weight: 2 });
    if (tech.kind === 'platform') found.push({ templateId: 'operations-desk', label: 'Takes orders online', quote: tech.evidence, source: 'site', weight: 1 });
    if (tech.kind === 'booking' || bookingTech.test(tech.name)) found.push({ templateId: 'database-connector', label: 'Runs bookings in a system staff look up', quote: tech.evidence, source: 'site', weight: 1 });
  }
  for (const id of facts.told) {
    const need = needs.find(n => n.id === id);
    if (need) found.push({ templateId: need.template, label: need.label, quote: 'You told us', source: 'told', weight: 5 });
  }
  found.push(...textEvidence(facts.note, 'note'));
  for (const f of facts.files ?? []) if (f.text) found.push(...textEvidence(f.text, 'file').map(e => ({ ...e, sourceName: f.name, quote: e.quote + ' · ' + f.name })));
  found.push(...(facts.extra ?? []));
  return found;
}

/** Signals in text the agency wrote or uploaded. Negated clauses are ignored. */
export function textEvidence(text: string, source: 'note' | 'answer' | 'file'): Evidence[] {
  const clauses = text.split(/[.?!;\n]+/).filter(c => c.trim() && !negated.test(c));
  const clean = clauses.join('. ');
  const out: Evidence[] = [];
  for (const s of signals) {
    const match = s.pattern.exec(clean);
    if (match) out.push({ templateId: s.template, label: s.label, quote: '“' + quoteAround(clean, match) + '”', source, weight: s.weight + 2 });
  }
  return out;
}

export type Match = { template: Template; score: number; reasons: Evidence[]; confidence: 'strong' | 'possible' };

/** Every template with its score, strongest first. Negative evidence lowers a score but is never shown as a reason. */
export function rank(facts: ClientFacts): Match[] {
  const evidence = evidenceFor(facts);
  return templates.map(template => {
    const mine = evidence.filter(e => e.templateId === template.id)
      .filter((e, i, all) => all.findIndex(x => x.label === e.label && x.source === e.source) === i);
    const score = mine.reduce((sum, e) => sum + e.weight, 0);
    return { template, score, reasons: mine.filter(e => e.weight > 0), confidence: score >= 5 ? 'strong' as const : 'possible' as const };
  }).sort((a, b) => b.score - a.score || templates.indexOf(a.template) - templates.indexOf(b.template));
}

export const discover = (facts: ClientFacts): Match[] => rank(facts).filter(m => m.score >= 3);

const kinds: [Kind, RegExp][] = [
  ['insurance', /\b(insurance (agency|agencies|broker\w*|company|provider|polic(y|ies)|plans?)|insurers?|brokerage|policyholders?|independent agen(t|cy)|mga)\b/i],
  ['legal', /\b(law firm|attorneys?|lawyers?|abogados?|solicitors?|legal services|bufete|practice areas?)\b/i],
  ['saas', /\b(saas|software as a service|free trial|per (user|seat)|api (docs|reference)|oauth|our app)\b/i],
  ['supplier', /\b(wholesale|distribut(or|ors|ion)|b2b|supplies|supply chain|manufactur\w+|trade (customers|accounts)|industrial)\b/i],
  ['organization', /\b(\d{3,} (employees|staff|people)|logistics|enterprise|offices|headquarters|group)\b/i],
  ['professional', /\b(accounting|accountants?|architect\w*|consult\w*|agency|studio|advisors?|firm|recruit\w*|staffing|engineering)\b/i],
];

export function kindOf(facts: ClientFacts): Kind {
  const text = [facts.name, siteText(facts.site), facts.note].join(' ');
  return kinds.find(([, pattern]) => pattern.test(text))?.[0] ?? 'general';
}

export const kindLabel: Record<Kind, string> = {
  insurance: 'Insurance agency or broker', legal: 'Law firm', saas: 'SaaS company', supplier: 'Distributor or supplier',
  professional: 'Professional services', organization: 'Mid-sized organization', general: 'Business',
};

export function hostOf(raw: string) {
  try {
    const url = new URL(raw.includes('://') ? raw.trim() : 'https://' + raw.trim());
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return '';
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    return /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(host) ? host : '';
  } catch { return ''; }
}

export const sourceLabel = (e: Evidence, site?: SiteRead) =>
  e.source === 'told' ? 'You told us' : e.source === 'answer' ? 'Your answer' : e.source === 'note' ? 'From your note' : e.source === 'file' ? (e.sourceName ?? 'From your file')
  : siteSource(site);

/** Where a read came from, for the label beside it. A prepared summary (the labelled sample client, M35) says so; there are no fictional reads in production. */
export const siteSource = (site?: SiteRead) => site?.prepared ? 'Illustrative sample, prepared for this demo' : 'Read from their website';

export const isObserved = (e: Evidence) => e.source === 'site';

/** What the homepage read says about the business: its own description first, then the strongest signals. */
export function siteFindings(facts: ClientFacts): string[] {
  const s = facts.site;
  if (!s || s.status !== 'read') return [];
  const about = s.description?.split(/(?<=\.)\s/)[0]?.trim() || s.title?.split(/\s[—–|-]\s/)[1]?.trim();
  const signals = new Map<string, number>();
  for (const m of rank(facts)) for (const r of m.reasons) if (r.source === 'site') signals.set(r.label, Math.max(r.weight, signals.get(r.label) ?? 0));
  return [...(about ? [about] : []), ...[...signals].sort((a, b) => b[1] - a[1]).map(([label]) => label)];
}

/** The client's name from what the read found: the site name, then the title segment that matches the domain, then the domain itself. */
export function inferName(site: SiteRead | undefined, website: string) {
  const host = hostOf(website);
  const labels = host.split('.');
  const suffix = labels.length > 2 && /^[a-z]{2}$/.test(labels.at(-1)!) && /^(co|com|org|net|ac|gov|edu|ltd|plc|nic|gen|firm|ind)$/.test(labels.at(-2)!) ? 2 : 1;
  const stem = labels.slice(0, -suffix).pop() ?? host;
  const squash = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, '');
  const ok = (x?: string) => x && x.trim().length > 1 && x.trim().length <= 60 ? x.trim() : '';
  if (ok(site?.siteName)) return ok(site?.siteName);
  const parts = (site?.title ?? '').split(/\s+[|–—-]\s+|\s*[|–—]\s*/).map(p => p.trim()).filter(Boolean);
  const match = parts.find(p => squash(p) === squash(stem)) ?? parts.find(p => squash(p).startsWith(squash(stem)) && p.length <= 40);
  if (match) return match;
  return stem ? stem.split(/[-_]/).map(w => w.length <= 3 && /^[a-z]+$/.test(w) && stem.length <= 4 ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)).join(' ') : '';
}

/** Fallback wording is taken directly from the site. Ranking signals are never display copy. */
export function findingsFor(facts: ClientFacts): SiteFinding[] {
  const site = facts.site;
  if (site?.status !== 'read') return [];
  if (site.findings?.length) return site.findings;
  const pages = [{ url: site.url, title: site.prepared ? 'Prepared summary' : 'Homepage', text: [site.description, site.excerpt].filter(Boolean).join('\n') }, ...site.pages ?? []];
  const candidates = pages.flatMap(page => page.text.split(/\n|(?<=[.!?])\s+/)
    .map(text => text.trim())
    .filter(text => text.length >= 18 && text.length <= 300 && /\.$/.test(text)
      && !/\b(?:cookies?|rights reserved|subscribe|sign up|terms of use|privacy policy|read more|click here|best ever|guaranteed|zero spam|every step of the way|cheapest|no spam|testimonials?)\b/i.test(text))
    .map(text => ({ text, url: page.url, source: page.title?.slice(0, 120) || 'Website' })));
  const topics: [RegExp, RegExp, string, FindingIcon][] = [
    [/\b(?:we (?:are|offer|provide|make|sell|compare)|offers?|provides?|speciali[sz]es?|helps?|is an?)\b/i, /\b(?:buy|sell|provide|offers?|makes?|services?)\b/i, 'What the business does', 'business'],
    [/\b(?:steps?|start|book|enter|submit|compare|quotes?|order|apply)\b/i, /\b(?:once|first|then|side by side|submit|book)\b/i, 'How customers get started', 'quote'],
    [/\b(?:team|staff|agents?|specialists?)\b/i, /\b(?:help|answer|explain|handle|review)\w*\b/i, 'How the team helps', 'team'],
    [/\b(?:manage|monitor|renew|payments?|updates?|changes?)\b/i, /\b(?:manage|monitor|renew)\b/i, 'Ongoing service', 'service'],
    [/\b(?:contact|call|email|reach|support team)\b/i, /\b(?:questions?|support|department|office)\b/i, 'Customer support', 'booking'],
  ];
  const results: SiteFinding[] = [];
  const fresh = (f: typeof candidates[number]) => !results.some(r => evidenceOverlaps(r.text, f.text));
  for (const [pattern, prefer, title, icon] of topics) {
    const matches = candidates.filter(f => pattern.test(f.text) && fresh(f));
    const match = matches.find(f => prefer.test(f.text)) ?? matches[0];
    if (!match) continue;
    const sentence = match.text.replace(/\s+([,.])/g, '$1');
    const text = /\b(?:insurance|policy|quotes?)\b/i.test(sentence) ? sentence.replace(/\b(?:insurance )?carriers\b/gi, 'insurance companies') : sentence;
    results.push({ ...match, text, title, icon, quote: match.text, by: 'rules' });
  }
  const first = candidates[0];
  if (!results.length && first && /\b(?:we|our|your|customers?|clients?|business|company|service|products?)\b/i.test(first.text)) {
    results.push({ ...first, icon: 'business', quote: first.text, by: 'rules' });
  }
  return results;
}

/** Shared evidence lets a correction or deletion survive a differently worded retry. */
export function evidenceOverlaps(a: string, b: string) {
  const words = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []);
  const x = words(a), y = words(b);
  return a === b || [...x].filter(w => y.has(w)).length > Math.min(x.size, y.size) * 0.65;
}
