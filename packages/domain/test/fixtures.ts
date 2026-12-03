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
