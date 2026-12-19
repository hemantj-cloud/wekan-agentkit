import { test } from 'vitest';
import assert from 'node:assert/strict';
import * as k from '../src';

function project() {
  const s = k.emptyWorkspace();
  const c = k.upsertClient(s, { ...k.blankClient(), name: 'Maple Advisors', website: 'maple.example' });
  const p = k.createProject(s, c.id, ['database-connector']);
  return { s, p };
}

test('each stage is reached when the one before it is done, and shows done once its condition is met', () => {
  const { s, p } = project();
  const reached = () => k.stageIds.filter(id => k.stageStatus(s, p)[id].reached);
  const done = () => k.stageIds.filter(id => k.stageStatus(s, p)[id].done);
  assert.deepEqual(reached(), ['idea'], 'later tabs are greyed until reached');
  k.finalizeIdea(p);
  assert.deepEqual(done(), ['idea']);
  assert.deepEqual(reached(), ['idea', 'scope']);
  p.designed = { at: new Date().toISOString(), scope: k.scopeFingerprint(s, p) };
  assert.deepEqual(reached(), ['idea', 'scope', 'price']);
  k.generateProposal(s, p);
  assert.deepEqual(done(), ['idea', 'scope', 'price']);
  assert.deepEqual(reached(), ['idea', 'scope', 'price', 'pitch']);
  k.shareProposal(p);
  k.recordDecision(s, p, 'approved');
  assert.deepEqual(done(), ['idea', 'scope', 'price', 'pitch']);
  assert.deepEqual(reached(), ['idea', 'scope', 'price', 'pitch', 'build']);
  const w = s.work[0];
  w.config.capabilities = w.config.capabilities.filter(x => x !== 'reports');
  assert.ok(!k.stageStatus(s, p).scope.done, 'a scope change after approval makes Scope stale');
  assert.ok(k.stageStatus(s, p).build.reached, 'but a stage once reached stays readable');
});

test('a project reopens on the last page visited, or on its idea; old and unknown routes are mapped or ignored', () => {
  const { s, p } = project();
  assert.equal(k.resumeRoute(p), 'idea/idea', 'nothing stored: the idea, never Discovery or Scope');
  k.rememberRoute(p, 'sell', 'economics', '2026-12-17T10:00:00.000Z');
  assert.equal(p.lastRoute, 'sell/economics');
  assert.deepEqual([p.phase, p.step], ['sell', 'economics']);
  assert.equal(k.resumeRoute(p), 'sell/economics', 'closing the tab on Price and coming back lands on Price');
  p.lastRoute = 'deliver/test';
  assert.equal(k.resumeRoute(p), 'deliver/build', 'an old route stored before the six stages maps forward');
  p.lastRoute = 'discover/understanding';
  assert.equal(k.resumeRoute(p), 'idea/idea');
  p.lastRoute = 'nowhere/at-all';
  assert.equal(k.resumeRoute(p), 'idea/idea');
  p.lastRoute = 'live/nonsense';
  assert.equal(k.resumeRoute(p), 'live/overview');
  assert.equal(p.starting, undefined, 'remembering the route writes no status');
  assert.equal(p.designed, undefined);
});

test('the workspace root opens the project visited last, skipping archived ones', () => {
  const { s, p } = project();
  const c = s.clients[0];
  const q = k.createProject(s, c.id, ['operations-desk']);
  assert.equal(k.lastProject(s), undefined, 'no visit yet');
  k.rememberRoute(p, 'sell', 'proposal', '2026-12-17T10:00:00.000Z');
  k.rememberRoute(q, 'discover', 'scope', '2026-12-17T11:00:00.000Z');
  assert.equal(k.lastProject(s)?.id, q.id);
  q.archived = '2026-12-17T12:00:00.000Z';
  assert.equal(k.lastProject(s)?.id, p.id);
});

test('saving a draft again reopens the existing project where it was left', () => {
  const s = k.emptyWorkspace();
  const d = { ...k.blankDraft(), client: { ...k.blankClient(), name: 'Maple', website: 'maple.example' }, templateId: 'database-connector' };
  const first = k.saveDraft(s, d);
  assert.match(first, /\/idea\/idea\?welcome$/);
  const p = s.projects![0];
  k.rememberRoute(p, 'sell', 'economics');
  const again = k.saveDraft(s, d);
  assert.equal(again, 'projects/' + p.id + '?resumed', 'the bare project path resumes at lastRoute');
  assert.equal(k.resumeRoute(p), 'sell/economics');
});
