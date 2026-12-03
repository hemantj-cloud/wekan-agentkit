import { templates, type Template } from './catalogue';

export type Product = { title: string; price: string; image?: string; url?: string; available?: boolean; detail?: string };
export type Tech = { name: string; kind: 'platform' | 'booking' | 'chat' | 'crm' | 'email'; evidence: string };
export type SiteRead = {
  status: 'read' | 'failed' | 'unavailable';
  url?: string; title?: string; description?: string; siteName?: string; headings?: string[]; links?: string[]; excerpt?: string;
  tech?: Tech[]; products?: Product[]; productSource?: string; error?: string; at: string;
};
export type Evidence = { templateId: string; label: string; quote: string; source: 'site' | 'told' | 'note' | 'answer' | 'file'; weight: number };
export type Kind = 'supplier' | 'beauty' | 'health' | 'home' | 'professional' | 'retail' | 'organization' | 'general';

export type ClientFacts = { name: string; website: string; site?: SiteRead; told: string[]; note: string; files?: { name: string; text?: string }[]; extra?: Evidence[] };

type Signal = { template: string; label: string; pattern: RegExp; weight: number };

const signals: Signal[] = [
  { template: 'leads', label: 'Takes bookings or appointments', pattern: /\b(book (now|online|an? appointment|a (call|consultation|visit|table))|appointments?|reservations?|schedule (a|your) (call|visit|consultation))\b/i, weight: 3 },
  { template: 'leads', label: 'Asks visitors to enquire or request a quote', pattern: /\b(get a (free )?quote|request a (quote|call ?back|demo|consultation)|free consultation|enquire now|make an enquiry|contact (us|our team) (today|now)|talk to (sales|an expert))\b/i, weight: 3 },
  { template: 'leads', label: 'Mentions inbound leads or missed enquiries', pattern: /\b(inbound (leads?|enquir\w+|inquir\w+)|missed (calls?|enquir\w+|leads?)|lead qualification|qualif\w+ leads?)\b/i, weight: 3 },
  { template: 'shopify', label: 'Runs an online store', pattern: /\b(add to (cart|bag|basket)|shop (now|all|the collection)|free shipping|checkout)\b/i, weight: 1 },
  { template: 'shopify', label: 'Mentions Shopify', pattern: /\bshopify\b|\.myshopify\.com/i, weight: 4 },
  { template: 'reactivation', label: 'Has past customers, members or a mailing list', pattern: /\b(past customers?|previous customers?|returning customers?|loyalty|rewards? (club|program)|members?hip|newsletter|subscribe)\b/i, weight: 2 },
  { template: 'reactivation', label: 'Mentions dormant or stale leads', pattern: /\b(stale|dormant|inactive|old|cold) (leads?|customers?|contacts?|database|list)\b|\breactivat\w+|\bwin[- ]?back\b/i, weight: 3 },
  { template: 'onboarding', label: 'Onboards new customers, staff or vendors', pattern: /\b(onboard\w*|new (client|patient|customer|starter|hire|vendor|supplier) (forms?|onboarding|packs?)|apply now|application form|enrol\w*|enroll\w*|registration|client portal|upload (your )?documents?|kyc)\b/i, weight: 3 },
  { template: 'knowledge', label: 'Has a sizable team or several offices', pattern: /\b(\d{3,}\+? (employees|staff|people|team members|colleagues)|offices (in|across)|our (people|teams?) across|careers|join our team|we'?re hiring)\b/i, weight: 2 },
  { template: 'knowledge', label: 'Relies on internal knowledge or policies', pattern: /\b(knowledge base|internal (knowledge|wiki|documentation)|intranet|staff handbook|policies and procedures|help (center|centre)|documentation)\b/i, weight: 2 },
  { template: 'knowledge', label: 'Runs a large product catalogue with inventory', pattern: /\b(product catalog(ue)?s?|inventory|stock levels?|distribution (centers?|centres?|network)|product (data|specifications|spec sheets))\b/i, weight: 3 },
  { template: 'requests', label: 'Prices through quotes, contracts or price lists', pattern: /\b(contract pricing|price (books?|lists?)|quot(es|ations?) for (customers|accounts|health systems)|volume pricing|tiered pricing|bulk pricing)\b/i, weight: 3 },
  { template: 'briefing', label: 'Runs several locations or reports on performance', pattern: /\b(\d+ (locations|stores|branches|sites|clinics)|multi[- ]location|franchis\w+|kpis?|weekly reports?|management reports?|dashboards?|reporting)\b/i, weight: 2 },
  { template: 'requests', label: 'Handles internal requests and approvals', pattern: /\b(approvals?|purchase (orders?|requests?)|procurement|access requests?|service desk|it requests?|leave requests?|expense (claims?|approvals?)|facilities requests?)\b/i, weight: 2 },
  { template: 'requests', label: 'Operates logistics, field or facilities teams', pattern: /\b(logistics|warehous\w+|fleet|field (teams?|service)|facilities management|depots?)\b/i, weight: 1 },
];

export const needs = [
  { id: 'bookings', template: 'leads', label: 'Takes bookings or enquiries' },
  { id: 'store', template: 'shopify', label: 'Sells on Shopify' },
  { id: 'past', template: 'reactivation', label: 'Has lots of past customers or old leads' },
  { id: 'onboard', template: 'onboarding', label: 'Onboards customers, staff or vendors' },
  { id: 'team', template: 'knowledge', label: 'Has 100+ staff and internal documents' },
  { id: 'reports', template: 'briefing', label: 'Leaders want regular performance reports' },
  { id: 'approvals', template: 'requests', label: 'Processes internal requests and approvals' },
] as const;

const bookingTech = /calendly|acuity|fresha|vagaro|booksy|setmore|simplybook|square appointments|mindbody|zocdoc|opentable|resy|cal\.com|hubspot meetings/i;

function quoteAround(text: string, match: RegExpExecArray) {
  const start = Math.max(0, match.index - 60);
  const end = Math.min(text.length, match.index + match[0].length + 60);
  let raw = text.slice(start, end);
  if (start > 0) raw = raw.replace(/^\S*\s+/, '');
  if (end < text.length) raw = raw.replace(/\s+\S*$/, '');
  return (start > 0 ? '…' : '') + raw.replace(/\s+/g, ' ').trim() + (end < text.length ? '…' : '');
}

const negated = /\b(no|not|never|don'?t|doesn'?t|do not|does not|without|already (have|handled))\b/i;

export function siteText(site?: SiteRead) {
  if (!site || site.status !== 'read') return '';
  return [site.title, site.description, ...(site.headings ?? []), ...(site.links ?? []), site.excerpt].filter(Boolean).join(' · ');
}

export function evidenceFor(facts: ClientFacts): Evidence[] {
  const found: Evidence[] = [];
  const text = siteText(facts.site);
  for (const s of signals) {
    const match = s.pattern.exec(text);
    if (match) found.push({ templateId: s.template, label: s.label, quote: quoteAround(text, match), source: 'site', weight: s.weight });
  }
  for (const tech of facts.site?.tech ?? []) {
    if (tech.name === 'Shopify') found.push({ templateId: 'shopify', label: 'Store runs on Shopify', quote: tech.evidence, source: 'site', weight: 6 });
    if (tech.kind === 'booking' || bookingTech.test(tech.name)) found.push({ templateId: 'leads', label: 'Uses an online booking tool', quote: tech.evidence, source: 'site', weight: 3 });
    if (tech.kind === 'email') found.push({ templateId: 'reactivation', label: 'Collects emails for marketing', quote: tech.evidence, source: 'site', weight: 2 });
    if (tech.kind === 'crm') found.push({ templateId: 'leads', label: 'Captures leads into a CRM', quote: tech.evidence, source: 'site', weight: 2 });
  }
  if (facts.website.trim().toLowerCase().endsWith('.myshopify.com')) {
    found.push({ templateId: 'shopify', label: 'Store runs on Shopify', quote: 'Website address ends in myshopify.com', source: 'site', weight: 6 });
  }
  for (const id of facts.told) {
    const need = needs.find(n => n.id === id);
    if (need) found.push({ templateId: need.template, label: need.label, quote: 'You told us', source: 'told', weight: 5 });
  }
  found.push(...textEvidence(facts.note, 'note'));
  for (const f of facts.files ?? []) if (f.text) found.push(...textEvidence(f.text, 'file').map(e => ({ ...e, quote: e.quote + ' · ' + f.name })));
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
    if (match) out.push({ templateId: s.template, label: s.label, quote: '“' + quoteAround(clean, match).replace(/^…|…$/g, '') + '”', source, weight: s.weight + 2 });
  }
  return out;
}

export type Match = { template: Template; score: number; reasons: Evidence[]; confidence: 'strong' | 'possible' };

/** Every template with its score, strongest first. Negative evidence lowers a score but is never shown as a reason. */
export function rank(facts: ClientFacts): Match[] {
  const evidence = evidenceFor(facts);
  const shopifyConfirmed = evidence.some(e => e.templateId === 'shopify' && e.weight >= 4);
  return templates.map(template => {
    const mine = evidence.filter(e => e.templateId === template.id)
      .filter((e, i, all) => all.findIndex(x => x.label === e.label && x.source === e.source) === i);
    let score = mine.reduce((sum, e) => sum + e.weight, 0);
    if (template.id === 'shopify' && !shopifyConfirmed) score = Math.min(score, 1);
    return { template, score, reasons: mine.filter(e => e.weight > 0), confidence: score >= 5 ? 'strong' as const : 'possible' as const };
  }).sort((a, b) => b.score - a.score || templates.indexOf(a.template) - templates.indexOf(b.template));
}

export const discover = (facts: ClientFacts): Match[] => rank(facts).filter(m => m.score >= 3);

const kinds: [Kind, RegExp][] = [
  ['supplier', /\b(medical[- ]surgical|medical (supplies|products)|wholesale|distributors?|manufactur\w+ and distribut\w+|supply chain solutions)\b/i],
  ['beauty', /\b(salon|hair|barber|beauty|spa|nails?|lash|brow|stylist|massage)\b/i],
  ['health', /\b(dental|dentist|clinic|physio\w*|chiropract\w*|medical|health|therapy|patients?|vet(erinary)?|optometr\w+)\b/i],
  ['home', /\b(plumb\w+|electric\w+|roof\w*|hvac|landscap\w+|cleaning|renovat\w+|builder|repairs?|install\w*)\b/i],
  ['retail', /\b(shop|store|products?|collection|apparel|outdoor|gear|cart)\b/i],
  ['organization', /\b(\d{3,} (employees|staff|people)|logistics|enterprise|offices|headquarters|group)\b/i],
  ['professional', /\b(law|legal|accounting|accountants?|architect\w*|consult\w*|agency|studio|advisors?|firm|software|b2b|recruit\w*|staffing)\b/i],
];

export function kindOf(facts: ClientFacts): Kind {
  const text = [facts.name, siteText(facts.site), facts.note].join(' ');
  return kinds.find(([, pattern]) => pattern.test(text))?.[0] ?? 'general';
}

export const kindLabel: Record<Kind, string> = {
  supplier: 'Supplier or distributor', beauty: 'Salon or beauty business', health: 'Health practice', home: 'Home services', professional: 'Professional services',
  retail: 'Retail or e-commerce', organization: 'Mid-sized organization', general: 'Business',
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
  e.source === 'told' ? 'You told us' : e.source === 'answer' ? 'Your answer' : e.source === 'note' ? 'From your note' : e.source === 'file' ? 'From your file'
  : siteSource(site);

/** Where a site read came from, in plain words. */
export const siteSource = (_site?: SiteRead) => 'Read from their homepage';

export const isObserved = (e: Evidence) => e.source === 'site';
