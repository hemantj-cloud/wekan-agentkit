// Test-only fixtures: fictional homepages used to exercise the ranking rules. Never shipped in the app.
import type { SiteRead } from '../src';

export const fictionalSites: Record<string, Omit<SiteRead, 'status' | 'at'> & { name: string }> = {
  'mapleandmain.example': {
    name: 'Maple & Main Salon', title: 'Maple & Main Salon — Haircuts, colour and styling',
    description: 'A neighbourhood hair salon with five stylists. Book an appointment online or call the front desk.',
    headings: ['Cuts, colour and blow-drys', 'Meet our stylists', 'Book an appointment'],
    excerpt: 'Walk-ins welcome when chairs are free. Calls go to voicemail while stylists are with clients. Join our loyalty club for 10% off your fifth visit.',
  },
  'fernwood.example': {
    name: 'Fernwood Outdoor', title: 'Fernwood Outdoor — Packs and gear for day hikes',
    description: 'Lightweight packs, bottles and layers for day hikes. Free shipping over $75.',
    headings: ['Shop packs', 'Shop the collection', 'Free shipping over $75'],
    excerpt: 'Add to cart and check out in seconds. Not sure which pack fits? Compare capacity, weight and pockets.',
    tech: [{ name: 'Shopify', kind: 'platform', evidence: 'Fictional storefront marked as a Shopify store' }],
    products: [
      { title: 'Trail 16 Daypack', price: '$69.00', available: true, detail: '16 L · 540 g · hip belt' },
      { title: 'Ridge 22 Daypack', price: '$95.00', available: true, detail: '22 L · 780 g · rain cover' },
      { title: 'Summit 30 Pack', price: '$139.00', available: false, detail: '30 L · 1.1 kg · frame sheet' },
      { title: 'Insulated Bottle 750 ml', price: '$32.00', available: true, detail: 'Keeps cold 24 h' },
    ],
    productSource: 'Fictional sample catalogue',
  },
  'harbor.example': {
    name: 'Harbor Works', title: 'Harbor Works — Regional logistics and warehousing',
    description: 'Warehousing, fleet and last-mile logistics with 240 employees across four depots.',
    headings: ['Warehousing', 'Fleet services', 'Careers'],
    excerpt: 'Our people across four depots handle purchase orders, access requests and safety approvals every day. Join our team.',
  },
  'fieldnote.example': {
    name: 'Fieldnote Studio', title: 'Fieldnote Studio — Residential architecture',
    description: 'Architects for homes and extensions. Request a consultation to discuss your project.',
    headings: ['Projects', 'Our process', 'Request a consultation'],
    excerpt: 'Most enquiries arrive through the website form. We reply within two working days.',
  },
  'lark.example': {
    name: 'Lark & Co.', title: 'Lark & Co. — Contract staffing',
    description: 'We place contract staff with logistics and hospitality employers.',
    headings: ['For employers', 'For contractors', 'Apply now'],
    excerpt: 'New contractors complete onboarding: right-to-work documents, bank details and a signed agreement before their first shift.',
  },
  'juniperdental.example': {
    name: 'Juniper Dental', title: 'Juniper Dental — Family dentistry',
    description: 'Check-ups, hygiene and cosmetic dentistry. New patients welcome — book online.',
    headings: ['New patients', 'Book an appointment', 'Treatments'],
    excerpt: 'Our front desk answers calls 8am–5pm. Download new patient forms before your visit.',
  },
  'northwind.example': {
    name: 'Northwind Supply', title: 'Northwind Supply — Wholesale food service supplies',
    description: 'Supplying restaurants across 6 locations with next-day delivery.',
    headings: ['Wholesale catalogue', 'Locations', 'Weekly reports for account holders'],
    excerpt: 'Owners review weekly reports from our ordering, inventory and accounting systems.',
  },
};

export function fixtureRead(host: string): SiteRead | undefined {
  const site = fictionalSites[host];
  if (!site) return undefined;
  const { name: _name, ...rest } = site;
  return { ...rest, status: 'read', url: 'https://' + host + '/', at: new Date().toISOString() };
}

import { advanceDeploy, beginDeploy, deploySteps, emptyWorkspace, recordTests, startWork, templateById, verifyRelease, type Client, type Template, type Work, type Workspace } from '../src';

/** A workspace with one verified live solution and one still in the pipeline, for billing tests. */
export function testWorkspace(): Workspace {
  const state = emptyWorkspace();
  const add = (host: string) => {
    const client: Client = { id: host.split('.')[0], name: fictionalSites[host].name, website: host, told: [], note: '', site: fixtureRead(host), createdAt: '2026-09-02T09:00:00.000Z' };
    state.clients.push(client);
    return client;
  };
  const ready = (w: Work, t: Template) => { w.config.contact = 'ops@test.example'; w.config.dataAccess = true; for (const i of t.integrations) w.config.connections[i.id] = 'sandbox'; };
  const shop = templateById('shopify')!;
  const fw = startWork(state, add('fernwood.example').id, shop);
  fw.estimate.setupPrice = 4800; fw.estimate.monthlyPrice = 450;
  ready(fw, shop); recordTests(fw, shop);
  const r = beginDeploy(fw)!;
  for (let i = 0; i < deploySteps.length; i++) advanceDeploy(fw, r.version, false);
  verifyRelease(fw, shop, r);
  const leads = templateById('leads')!;
  startWork(state, add('fieldnote.example').id, leads);
  add('juniperdental.example');
  return state;
}

import { answerEvidence, rank, type Answers, type ClientFacts, type Question } from '../src';
/** Test helper: answers a question the way the leading template would. */
export function demoAnswer(facts: ClientFacts, answers: Answers, q: Question) {
  const ranked = rank({ ...facts, extra: answerEvidence(facts, answers) });
  const leader = ranked[0].score >= 2 ? ranked[0].template.id : '';
  const positive = q.options.filter(o => !o.unsure && Object.values(o.boost ?? {}).some(w => w > 0));
  return (positive.find(o => leader && (o.boost?.[leader] ?? 0) > 0) ?? positive[0] ?? q.options[0]).id;
}

/* ---------- v34 suite (M32): fictional stand-ins for v34's prepared scenarios ---------- */
// v34's tests used Star Health (a real insurer) and Medline (a real supplier, illustrative in v34). Both stay out of
// agentkit (migration rules §2, v34 plan §3b); these fictional, test-only reads exercise the same rules.
import { joinAnswer, effortQuestion, type Kind, type SiteRead as Read, type Workspace as WS } from '../src';
import * as k from '../src';

/** A fictional health insurer on a reserved domain, standing in for v34's Star Health scenario. */
export const insurerClient = { name: 'Harbourline Health', website: 'harbourline.example' };
export function insurerRead(): Read {
  return {
    status: 'read', siteName: 'Harbourline Health', url: 'https://harbourline.example/', at: new Date().toISOString(),
    title: 'Harbourline Health Insurance - Buy Medical, Accident and Travel Insurance Policies',
    description: 'Harbourline Health Insurance offers flexible insurance policies for you and your family, with cashless hospitalisation at network hospitals, 24/7 customer service and wellness benefits.',
    headings: ['Hospitalisation Made Simpler', 'In-house Claims', '24x7 Support', 'Cashless Claims', 'Network hospitals to choose from', 'Featured plans', 'Insurance by profile', 'Coverage options'],
    links: ['Health Insurance Plans for Family', 'Health Insurance for Parents', 'Health Insurance for Senior Citizens', 'View all plans', 'Buy Policy', 'Renew Policy', 'Request a Callback', 'Locate Our Branch'],
    excerpt: 'Health insurance plans by profile: family, parents, senior citizens, women and individuals, with a range of coverage options. Travel and accident insurance. Policy support: Buy Policy and Renew Policy helplines, Request a Callback, Locate Our Branch. Free health consultation for policyholders. Instant policy access in the app.',
  };
}

/** A fictional medical-supplies distributor, standing in for v34's Medline sample client. */
export const supplierClient = { name: 'Lakeshore Medical Supply', website: 'lakeshore.example' };
export function supplierRead(): Read {
  return {
    status: 'read', siteName: 'Lakeshore Medical Supply', url: 'https://lakeshore.example/', at: new Date().toISOString(), prepared: 'Fictional page written for tests',
    title: 'Lakeshore Medical Supply — Medical-surgical products and supply chain solutions',
    description: 'Medical supplies, clinical programs and supply chain solutions for hospitals, health systems, physician offices and post-acute care.',
    headings: ['Shop medical-surgical products', 'Supply chain solutions', 'Contract pricing for health systems', 'Product catalogue and spec sheets', 'Careers'],
    excerpt: 'Browse the product catalogue by category, check stock levels and download product specifications. Account teams build quotes for health systems from their contract price lists. Purchase orders and approvals are managed through each customer account.',
  };
}
export const supplierFacts = () => ({ ...k.blankClient(), ...supplierClient, sample: true, site: supplierRead() });

/** Test copy of v34's discovery-call notes (samples.ts `sampleExtra`), for the supplier only. */
export function sampleExtra(_kind: Kind, clientName: string) {
  const text = `Discovery call notes: ${clientName} (fictional, for tests)\n\nSponsor: VP of sales operations.\nPilot idea: one regional sales team, read-only inventory first, then quoting.\nConcern: contract pricing must stay visible only to the right people.`;
  return { note: 'Account reps wait on the supply team to confirm stock across distribution centers before they can answer a customer. Quotes for health systems are built by hand from contract price lists, and discounts above a rep’s limit wait in email for approval.', file: { name: 'discovery-call-notes.txt', size: text.length, type: 'text/plain', text }, link: 'https://drive.example/' + clientName.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-pricing-process' };
}

/** Test copy of v34's `demoAnswers`: the onboarding options that support what the website suggests, at most two. */
export function demoAnswers(facts: k.ClientFacts) {
  const q = effortQuestion(facts);
  const ranked = k.rank({ ...facts, extra: [] }).filter(m => m.score >= 2).map(m => m.template.id);
  const real = q.options.filter(o => !o.unsure);
  const fits = real.filter(o => Object.keys(o.boost ?? {}).some(t => ranked.includes(t)));
  const seen = new Set<string>();
  const distinct = (fits.length ? fits : real).filter(o => { const t = Object.keys(o.boost ?? {})[0]; if (seen.has(t)) return false; seen.add(t); return true; });
  return distinct.slice(0, 2).map(o => o.id);
}
export { joinAnswer };

/** Test copies of v34's sample prompts (samples.ts), used to drive the scripted demos. */
export const sampleMessages: Record<string, string[]> = {
  leads: ['Can I book something for Saturday morning?', 'How much does it cost?', 'Can I speak to someone?'],
  shopify: ['Show me something light for a day hike', 'Compare the top two', 'Is anything sold out?'],
  knowledge: ['How much can I spend on meals when travelling?', 'I’m locked out of the VPN', 'How many days of leave do I get?'],
  reactivation: ['Who should we win back this month?', 'Draft the emails', 'How did the last batch do?'],
  onboarding: ['What do I still need to send?', 'Here is my document', 'I don’t have that document'],
  briefing: ['How did we do this week?', 'Anything unusual?', 'Why did it change?'],
  requests: ['I need a Figma licence', 'Raise a purchase order for $1,200', 'Where is my request?'],
};
export const sampleAdvisorQuestions = ['What can I change?', 'What if they don’t use a calendar?', 'What are the alternatives?', 'How long would it take to build?', 'What could go wrong?'];
const insuranceMessages: Record<string, string[]> = {
  leads: ['I want health cover for my family of four', 'Can someone call me this week?', 'What does it cost?'],
  knowledge: ['Is maternity covered on a family floater plan?', 'What’s the waiting period for an existing condition?', 'Compare two plans for a family of four'],
};
const furnishingMessages: Record<string, string[]> = {
  data: ['Do we have sit/stand desks available near Brooklyn?', 'What can we offer instead?', 'Show business pricing for Lumen Analytics'],
  quote: ['Quote 24 workstations with chairs and drawer units', 'Apply a 15% discount', 'Create the quote'],
};
const extensionMessages: Record<string, string[]> = {
  data: ['Do we have nitrile exam gloves in stock near Chicago?', 'What can we substitute if it’s backordered?', 'Show contract pricing for Lakeside Health'],
  quote: ['Quote 40 cases of nitrile gloves and 10 of isolation gowns for Lakeside Health', 'Apply the 15% contract discount', 'Create the quote'],
};
const extensionQuestions: Record<string, string[]> = {
  data: ['Remove ticket creation', 'What if they don’t share inventory data?', 'Who can see contract pricing?', 'What could go wrong?'],
  quote: ['Remove status tracking', 'What happens above a rep’s discount limit?', 'What if they don’t have a price book?', 'What could go wrong?'],
};
export const sampleMessagesFor = (templateId: string, caps: string[], kind?: Kind) => (kind === 'insurance' ? insuranceMessages[templateId] : undefined) ?? (kind === 'furnishing' ? furnishingMessages : extensionMessages)[caps.find(c => extensionMessages[c]) ?? ''] ?? sampleMessages[templateId] ?? [];
export const sampleQuestionsFor = (caps: string[]) => extensionQuestions[caps.find(c => extensionQuestions[c]) ?? ''] ?? sampleAdvisorQuestions;

/** Test stand-in for v34's `applySampleSetup`: every integration on the sandbox, an escalation address, data access approved. */
export function sandboxSetup(w: Work, t: Template, client: Client) {
  for (const i of t.integrations) w.config.connections[i.id] = 'sandbox';
  w.config.assistantName = client.name + ' assistant';
  if (!w.config.contact.trim()) w.config.contact = 'ops@' + (k.hostOf(client.website).endsWith('.example') ? k.hostOf(client.website) : 'client.example');
  w.config.dataAccess = true;
}

/** A fictional project whose proposal v1 was shared and awaits the client's decision (stand-in for v34's seeded Juniper Dental project). */
export function awaitingProject(): { s: WS; p: k.Project } {
  const s = k.emptyWorkspace();
  const c = k.upsertClient(s, { ...k.blankClient(), name: fictionalSites['juniperdental.example'].name, website: 'juniperdental.example', site: fixtureRead('juniperdental.example') });
  const p = k.createProject(s, c.id, ['reactivation']);
  const w = k.components(s, p)[0];
  w.estimate.setupPrice = 3900; w.estimate.monthlyPrice = 350;
  p.clientConfirmed = p.problemConfirmed = p.solutionsConfirmed = '2026-11-24T09:00:00.000Z';
  p.designed = { at: '2026-11-24T09:00:00.000Z', scope: k.scopeFingerprint(s, p) };
  k.generateProposal(s, p);
  k.shareProposal(p);
  return { s, p };
}
