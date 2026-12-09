// Test-only fixtures: fictional homepages used to exercise the ranking rules. Never shipped in the app.
import type { SiteRead } from '../src';

export const fictionalSites: Record<string, Omit<SiteRead, 'status' | 'at'> & { name: string }> = {
  'mapleandmain.example': {
    name: 'Maple & Main Insurance', title: 'Maple & Main Insurance — Independent insurance agency',
    description: 'An independent insurance agency for auto, home and business insurance. We work with over 12 carriers to find the right cover.',
    headings: ['Auto insurance', 'Home insurance', 'Business insurance', 'Request a certificate of insurance'],
    excerpt: 'Need a policy change, an ID card or a certificate? Our servicing team handles endorsements and renewals for personal lines and commercial lines.',
  },
  'fernwood.example': {
    name: 'Fernwood Planner', title: 'Fernwood Planner — The content calendar for small teams',
    description: 'Plan, schedule and publish posts from one content calendar. Start your free trial.',
    headings: ['Content calendar', 'Campaigns', 'Pricing plans', 'API docs'],
    excerpt: 'Schedule posts across channels, track every campaign and invite your team. Pricing per seat. Log in to your account or read the public API reference.',
  },
  'harbor.example': {
    name: 'Harbor Works', title: 'Harbor Works — Regional logistics and warehousing',
    description: 'Warehousing, fleet and last-mile logistics with 240 employees across four depots.',
    headings: ['Warehousing', 'Fleet services', 'Track your shipment', 'Careers'],
    excerpt: 'Customers track shipments in our customer portal. Our dispatch system has an API for integrations with customer systems.',
  },
  'fieldnote.example': {
    name: 'Fieldnote Legal', title: 'Fieldnote Legal — Commercial and employment law firm',
    description: 'A law firm for businesses: commercial leases, contracts and employment law. Tell us about your case.',
    headings: ['Practice areas', 'Our lawyers', 'Tell us about your case'],
    excerpt: 'Most new client enquiries arrive through the website form. Our lawyers reply within two working days.',
  },
  'lark.example': {
    name: 'Lark Field Services', title: 'Lark Field Services — HVAC maintenance and repairs',
    description: 'Planned maintenance and repairs for commercial buildings, with 40 field engineers.',
    headings: ['Planned maintenance', 'Emergency repairs', 'For facilities managers'],
    excerpt: 'Every visit is a work order in our job management system. Managers review weekly reports on open service tickets and overdue jobs.',
  },
  'juniperdental.example': {
    name: 'Juniper Supply Co.', title: 'Juniper Supply Co. — Wholesale dental and clinic supplies',
    description: 'A wholesale distributor of dental and clinic supplies for practices across the region, with next-day delivery.',
    headings: ['Product catalogue', 'Trade accounts', 'Request a quote'],
    excerpt: 'Trade customers order by phone and email; account managers check stock levels and order status for them. Volume pricing on request.',
  },
  'northwind.example': {
    name: 'Northgate Traders', title: 'Northgate Traders — Valves, gauges and fittings for industry',
    description: 'A B2B distributor of valves, gauges and fittings. Request a quote for bulk orders.',
    headings: ['Product range', 'Request a quote', 'Delivery and returns'],
    excerpt: 'Our sales team prepares quotes for trade customers from our price lists, with tiered pricing for bulk orders.',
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
  const shop = templateById('saas-app')!;
  const fw = startWork(state, add('fernwood.example').id, shop);
  fw.estimate.setupPrice = 4800; fw.estimate.monthlyPrice = 450;
  ready(fw, shop); recordTests(fw, shop);
  const r = beginDeploy(fw)!;
  for (let i = 0; i < deploySteps.length; i++) advanceDeploy(fw, r.version, false);
  verifyRelease(fw, shop, r);
  const legal = templateById('legal-intake')!;
  startWork(state, add('fieldnote.example').id, legal);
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

/** A fictional insurance brokerage on a reserved domain. */
export const insurerClient = { name: 'Harbourline Insurance Brokers', website: 'harbourline.example' };
export function insurerRead(): Read {
  return {
    status: 'read', siteName: 'Harbourline Insurance Brokers', url: 'https://harbourline.example/', at: new Date().toISOString(),
    title: 'Harbourline Insurance Brokers — Business and personal insurance',
    description: 'An independent insurance brokerage for business insurance, commercial auto and homeowners insurance, working with leading carriers.',
    headings: ['Business insurance', 'Commercial auto', 'Homeowners insurance', 'Policy service', 'Certificates of insurance'],
    links: ['Request a certificate', 'Make a policy change', 'Renewals', 'Contact your account manager'],
    excerpt: 'Our servicing team handles policy changes, ID cards, certificates of insurance and renewals. We compare quotes from over 20 carriers.',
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

/** Sample prompts that drive each desk's scripted demo (the desks' own suggestions). */
export const sampleMessagesFor = (templateId: string, _caps: string[] = [], _kind?: Kind) => k.starterMessagesFor(templateId);
export const sampleAdvisorQuestions = ['What can I change?', 'What does it need access to?', 'What are the alternatives?', 'How long would it take to build?', 'What could go wrong?'];
export const sampleQuestionsFor = (caps: string[]) => caps.includes('discount') ? ['What happens above a rep’s discount limit?', 'What if they don’t have a price book?', 'What could go wrong?'] : sampleAdvisorQuestions;

/** Test stand-in for v34's `applySampleSetup`: every integration on the sandbox, an escalation address, data access approved. */
export function sandboxSetup(w: Work, t: Template, client: Client) {
  for (const i of t.integrations) w.config.connections[i.id] = 'sandbox';
  w.config.assistantName = client.name + ' assistant';
  if (!w.config.contact.trim()) w.config.contact = 'ops@' + (k.hostOf(client.website).endsWith('.example') ? k.hostOf(client.website) : 'client.example');
  w.config.dataAccess = true;
}

/** A fictional project whose proposal v1 was shared and awaits the client's decision (stand-in for v34's seeded sample project). */
export function awaitingProject(): { s: WS; p: k.Project } {
  const s = k.emptyWorkspace();
  const c = k.upsertClient(s, { ...k.blankClient(), name: fictionalSites['juniperdental.example'].name, website: 'juniperdental.example', site: fixtureRead('juniperdental.example') });
  const p = k.createProject(s, c.id, ['operations-desk']);
  const w = k.components(s, p)[0];
  w.estimate.setupPrice = 3900; w.estimate.monthlyPrice = 350;
  p.clientConfirmed = p.problemConfirmed = p.solutionsConfirmed = '2026-11-24T09:00:00.000Z';
  p.designed = { at: '2026-11-24T09:00:00.000Z', scope: k.scopeFingerprint(s, p) };
  k.generateProposal(s, p);
  k.shareProposal(p);
  return { s, p };
}
