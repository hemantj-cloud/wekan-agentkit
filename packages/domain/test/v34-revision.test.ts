// @ts-nocheck
/**
 * v34's revision suite (wekan-ai-studios tests/revision.test.mjs at 4a03724), ported in M32. The only change: the
 * client is a fictional business on a reserved domain instead of Medline.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import * as k from '../src';

/** A project whose proposal v1 was shared and the client asked for changes. */
const asked = (ids = ['servicing-desk'], name = 'Lakeshore') => {
  const s = k.emptyWorkspace();
  const c = k.upsertClient(s, { ...k.blankClient(), name, website: name.toLowerCase().replace(/[^a-z0-9]+/g, '') + '.example' });
  const p = k.createProject(s, c.id, ids);
  p.clientConfirmed = p.problemConfirmed = p.solutionsConfirmed = '2026-01-01T00:00:00.000Z';
  p.designed = { at: '2026-01-01T00:00:00.000Z', scope: k.scopeFingerprint(s, p) };
  k.generateProposal(s, p);
  k.shareProposal(p);
  k.recordDecision(s, p, 'changes');
  return { s, p, w: k.components(s, p)[0] };
};
const describe = (p, text, extra = {}) => Object.assign(k.startRevision(p), { request: text, ...extra });

test('revision analysis matches the request against real capabilities, systems, approval and prices, and says what it can’t do', () => {
  const { s, p } = asked();
  const d = describe(p, 'They want signature requests added. Stop the renewal review. Use Zywave for the agency management system. Lower the setup fee to $3,000. Also make it speak Klingon poetry.');
  const a = k.analyseRevision(s, p, d);
  const text = a.found.map(f => f.text).join(' | ');
  assert.match(text, /Add Signature requests/);
  assert.match(text, /Remove Renewal review/);
  assert.match(text, /Agency management system: Zywave \(needs a custom connector\)/);
  assert.match(text, /Price: \$3,000/);
  assert.ok(a.unsupported.some(u => /Klingon/.test(u.clause)), 'something no template supports is called out, not invented');
  const caps = a.questions.find(q => q.id === 'caps');
  assert.ok(caps.value.some(v => v.endsWith(':signature')) && !caps.value.some(v => v.endsWith(':renewals')), 'the matched changes are pre-ticked from the request');
  assert.equal(a.questions.find(q => q.kind === 'prices').value.setup, 3000);
  const help = a.questions.find(q => q.area === 'assistance');
  assert.ok(help, 'a grown scope asks about implementation help');
  assert.deepEqual(help.value, [], 'implementation help is never preselected');
  assert.ok(!a.questions.some(q => q.area === 'delivery' || q.area === 'volume'), 'nothing unrelated is asked');
});

test('questions already settled in the project are not asked', () => {
  const { s, p, w } = asked();
  assert.equal(w.config.approval, true);
  const a = k.analyseRevision(s, p, describe(p, 'A person must approve before anything is changed. Keep the customer replies.'));
  assert.ok(!a.questions.some(q => q.area === 'approval'), 'approval is already on');
  assert.ok(a.settled.some(x => /already/.test(x)));
});

test('the plan recomputes economics with the pricing logic and lists the proposal assets to regenerate', () => {
  const { s, p, w } = asked();
  const before = k.projectTotals(s, p);
  const d = describe(p, 'Add signature requests.');
  const plan = k.planRevision(s, p, d);
  assert.equal(JSON.stringify(k.projectTotals(s, p)), JSON.stringify(before), 'planning never touches the workspace');
  const nw = plan.next.work.find(x => x.id === w.id);
  const t = k.templateById('servicing-desk');
  const r = k.economics(t, nw.config.capabilities, nw.estimate);
  assert.equal(Math.round(plan.after.setup), Math.round(r.setupPrice), 'the review uses the same economics as Proposal · Economics');
  assert.ok(plan.after.setup > before.setup, 'more scope, higher suggested setup');
  const areas = plan.rows.map(x => x.area);
  for (const a of ['Solution', 'Scope', 'Implementation', 'Economics', 'Proposal']) assert.ok(areas.includes(a), a + ' is reviewed');
  assert.ok(plan.assets.includes('demo') && plan.assets.includes('estimate') && plan.assets.includes('brief'));
  assert.equal(plan.nextVersion, 2);
});

/** Walks the review the agency does after Confirm changes: solution, scope, economics, then the proposal. */
const review = (s, p) => {
  const at = () => new Date(Date.now() + 1000).toISOString();
  for (let i = 0; i < 4; i++) {
    const rv = k.reviewOf(s, p);
    if (!rv?.next) break;
    if (rv.next === 'solutions') p.solutionsConfirmed = at();
    if (rv.next === 'scope') p.designed = { at: at(), scope: k.scopeFingerprint(s, p) };
    if (rv.next === 'economics') { k.generateProposal(s, p); p.revisionReview.priced = at(); }
    if (rv.next === 'proposal') { k.generateProposal(s, p); k.shareProposal(p); k.latestProposal(p).sharedAt = at(); }
  }
};

test('confirming applies the changes at once, then the agency reviews solution → scope → economics → proposal before v2 exists', () => {
  const { s, p, w } = asked();
  describe(p, 'Add signature requests. Lower the setup fee to $3,000.');
  const { next, version, phase, step } = k.applyRevision(s, p.id);
  const np = next.projects.find(x => x.id === p.id);
  const nw = next.work.find(x => x.id === w.id);
  assert.equal(version, 2);
  assert.deepEqual([phase, step], ['discover', 'solutions'], 'the agency lands on the revised solution, not on pricing');
  assert.ok(nw.config.capabilities.includes('signature'), 'the solution configuration changed, so the preview reflects it');
  assert.equal(k.projectTotals(next, np).setup, 3000, 'prices changed in the same write');
  assert.equal(np.proposals.length, 1, 'no proposal is generated before the solution and scope are reviewed');
  assert.ok(!k.proposalCurrent(next, np), 'v1 is marked out of date');
  assert.notEqual(np.designed.scope, k.scopeFingerprint(next, np), 'the scope confirmation needs review');
  assert.deepEqual(np.revisionReview.steps, ['solutions', 'scope', 'economics', 'proposal']);
  assert.equal(np.revision, undefined); assert.equal(np.revisions.length, 1);
  assert.equal(k.projectNext(next, np).label, 'Review the revised solution');
  assert.equal(k.reviewBlocks(next, np, 'economics'), 'solutions', 'economics waits for the solution and scope');
  assert.equal(k.reviewBlocks(next, np, 'scope'), 'solutions', 'the scope waits for the solution');
  // Confirming the scope before the solution doesn't count: steps complete in order.
  np.designed = { at: new Date(Date.now() + 1000).toISOString(), scope: k.scopeFingerprint(next, np) };
  assert.equal(k.reviewOf(next, np).next, 'solutions');
  assert.equal(k.implementationLocked(next, np), true, 'no implementation before the revised proposal is approved');
  review(next, np);
  assert.equal(k.reviewOf(next, np).next, undefined, 'the review is finished once v2 is shared');
  assert.equal(np.proposals.length, 2, 'v1 is kept');
  assert.equal(k.decisionOf(np.proposals[0]), 'changes', 'v1 keeps the request for changes');
  assert.equal(np.proposals[1].setup, 3000);
  assert.ok(k.proposalCurrent(next, np), 'scope, prices and proposal agree');
  assert.equal(k.approved(next, np), false);
  assert.equal(k.implementationLocked(next, np), true);
  assert.equal(next.projects.length, 1, 'no duplicate project');
  k.recordDecision(next, np, 'approved');
  assert.equal(np.agreement.proposal, 2);
  assert.equal(k.implementationLocked(next, np), false, 'approval of the revision reopens implementation');
});

test('each kind of requested change reaches the right sections, in order', () => {
  const kinds = (ids, text, tweak) => { const { s, p, w } = asked(ids); if (tweak) tweak(w); describe(p, text); return k.planRevision(s, p, p.revision); };
  // New software integration: a supported system named anywhere in the sentence, enabling the capability that needs it.
  let plan = kinds(['servicing-desk'], 'They want documents signed through DocuSign.');
  assert.deepEqual(plan.kinds, ['New software integration']);
  assert.ok(plan.next.work[0].config.capabilities.includes('signature'), 'configuration: the e-signature capability is added');
  assert.equal(plan.next.work[0].config.systems.esign, 'DocuSign');
  assert.ok(plan.rows.find(r => r.area === 'Requirements').items.some(i => /access/i.test(i.text)), 'access requirements');
  assert.ok(plan.rows.some(r => r.area === 'Scope') && plan.rows.some(r => r.area === 'Economics'), 'scope and costs');
  assert.deepEqual(plan.steps, ['solutions', 'scope', 'economics', 'proposal']);
  assert.equal(plan.analysis.unsupported.length, 0, 'a supported e-signature service is never a custom requirement');
  // New data source
  plan = kinds(['database-connector'], 'Use PostgreSQL for the client database.');
  assert.deepEqual(plan.kinds, ['New data source']);
  assert.deepEqual(plan.steps, ['solutions', 'scope', 'economics', 'proposal']);
  // New and modified functionality
  plan = kinds(['legal-intake'], 'Add the fee suggestion.', w => { w.config.capabilities = w.config.capabilities.filter(c => c !== 'fees'); });
  assert.ok(plan.kinds.includes('New functionality'));
  plan = kinds(['servicing-desk'], 'Stop the renewal review.');
  assert.deepEqual(plan.kinds, ['Modified functionality']);
  // Additional deliverable: scope of work and economics, not the solution
  plan = kinds(['servicing-desk'], 'Add a weekly summary report for the sales team as a deliverable.');
  assert.deepEqual(plan.kinds, ['Additional deliverable']);
  assert.deepEqual(plan.steps, ['scope', 'economics', 'proposal']);
  assert.ok(plan.analysis.questions.some(q => q.kind === 'prices'), 'the agency can price the deliverable');
  // Implementation assistance: delivery and its cost
  plan = kinds(['servicing-desk'], 'We want implementation assistance from your engineers.');
  assert.deepEqual(plan.kinds, ['Implementation assistance']);
  assert.deepEqual(plan.steps, ['economics', 'proposal']);
  assert.ok(plan.after.setup > plan.before.setup);
  // Commercial-only: economics and the proposal, nothing else
  plan = kinds(['servicing-desk'], 'Lower the setup fee to $3,000.');
  assert.deepEqual(plan.kinds, ['Commercial-only revision']);
  assert.deepEqual(plan.steps, ['economics', 'proposal']);
  assert.ok(plan.rows.every(r => r.area === 'Economics' || r.area === 'Proposal'));
  // Unsupported: explained and recorded with the quote pending, never built or priced
  plan = kinds(['servicing-desk'], 'Add WhatsApp as a channel.');
  assert.deepEqual(plan.kinds, ['Custom requirement (quote pending)']);
  assert.match(plan.analysis.unsupported[0].reason, /Not something this solution supports/);
});

test('a commercial-only revision skips solution and scope and keeps their confirmations', () => {
  const { s, p } = asked();
  const confirmed = p.designed.at;
  describe(p, 'Lower the setup fee to $3,000.');
  const { next, phase, step } = k.applyRevision(s, p.id);
  const np = next.projects.find(x => x.id === p.id);
  assert.deepEqual([phase, step], ['sell', 'economics']);
  assert.equal(np.designed.at, confirmed, 'the scope confirmation is untouched');
  assert.ok(k.phaseDone(next, np).discover, 'discovery stays done');
  review(next, np);
  assert.equal(np.proposals.length, 2);
  assert.equal(np.proposals[1].setup, 3000);
});

test('a failed revision changes nothing, and an empty one cannot be confirmed', () => {
  const { s, p } = asked();
  describe(p, 'Add signature requests.');
  const before = JSON.stringify(s);
  assert.throws(() => k.applyRevision(s, p.id, { fail: true }), /couldn’t be applied/);
  assert.equal(JSON.stringify(s), before, 'the workspace is untouched on failure');
  const { s: s2, p: p2 } = asked();
  describe(p2, 'Please make it nicer');
  assert.throws(() => k.applyRevision(s2, p2.id), /Nothing in the revision/);
});

test('unsupported requests are recorded as custom requirements with the quote pending, never silently supported', () => {
  const { s, p } = asked();
  describe(p, 'Add signature requests. It must also translate sign language from webcam video.');
  const { next } = k.applyRevision(s, p.id);
  const np = next.projects.find(x => x.id === p.id);
  const req = np.requirements.find(r => /sign language/.test(r.text));
  assert.ok(req, 'recorded');
  assert.equal(k.assessRequirement(req.text, k.components(next, np)).status, 'custom', 'Economics shows it as custom with the quote pending');
});

test('rules and other areas: a business rule number is picked up and applied within its limits', () => {
  const { s, p, w } = asked(['approved-actions']);
  const d = describe(p, 'A second person should approve anything above $2,000.');
  const a = k.analyseRevision(s, p, d);
  const q = a.questions.find(x => x.id === 'rule:' + w.id + ':secondAbove');
  assert.equal(q.value, 2000);
  const { next } = k.applyRevision(s, p.id);
  assert.equal(next.work.find(x => x.id === w.id).config.rules.secondAbove, 2000);
});

test('deleting a rejected project removes only that project; the client and its other projects stay', () => {
  const { s, p } = asked();
  const other = k.createProject(s, p.clientId, ['legal-intake']);
  const works = s.work.length;
  assert.equal(k.deleteProject(s, p.id), true);
  assert.ok(!s.projects.some(x => x.id === p.id));
  assert.ok(s.projects.some(x => x.id === other.id), 'the client’s other project is unaffected');
  assert.ok(s.clients.some(c => c.id === p.clientId), 'the client stays');
  assert.equal(s.work.length, works - 1);
});
