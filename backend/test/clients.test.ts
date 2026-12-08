import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { as, savedWorkspace, setup } from './helpers';

let ctx: Awaited<ReturnType<typeof setup>>;
let A: Awaited<ReturnType<typeof savedWorkspace>>, B: Awaited<ReturnType<typeof savedWorkspace>>;
let a: ReturnType<typeof as>, b: ReturnType<typeof as>;
beforeAll(async () => {
  ctx = await setup();
  A = await savedWorkspace(ctx, 'a@test.dev');
  B = await savedWorkspace(ctx, 'b@test.dev');
  a = as(ctx, A.cookie); b = as(ctx, B.cookie);
});
afterAll(async () => { await ctx.close(); });

describe('clients', () => {
  test('add by name and website; the same website and name is refused, bad websites too', async () => {
    const r = await a('POST', '/api/clients', { name: 'Harbor Dental', website: 'harbordental.com' });
    expect(r.status).toBe(200);
    expect(r.body.redirect).toBe('/clients/' + r.body.clientId);
    expect(r.body.workspace.clients.map((c: { name: string }) => c.name)).toContain('Harbor Dental');
    const dup = await a('POST', '/api/clients', { name: ' harbor DENTAL ', website: 'https://www.harbordental.com/' });
    expect(dup.status).toBe(409);
    expect(dup.body.error).toMatchObject({ code: 'DUPLICATE', clientId: r.body.clientId });
    expect((await a('POST', '/api/clients', { name: 'X', website: 'not a site' })).status).toBe(400);
    expect((await a('POST', '/api/clients', { name: '  ' })).status).toBe(400);
  });

  test('a branch on the same website is a separate client and the existing one keeps its name (D15)', async () => {
    const us = await a('POST', '/api/clients', { name: '7-Eleven US', website: '7eleven.com' });
    const jp = await a('POST', '/api/clients', { name: '7-Eleven Japan', website: 'https://www.7eleven.com/' });
    expect(jp.status).toBe(200);
    expect(jp.body.clientId).not.toBe(us.body.clientId);
    const both = jp.body.workspace.clients.filter((c: { website: string }) => /7eleven\.com/.test(c.website));
    expect(both.map((c: { id: string; name: string }) => [c.id, c.name])).toEqual([[us.body.clientId, '7-Eleven US'], [jp.body.clientId, '7-Eleven Japan']]);
    // Renaming one branch onto the other's name on the same website is the only edit refused.
    expect((await a('PATCH', '/api/clients/' + jp.body.clientId, { name: '7-eleven us' })).status).toBe(409);
    expect((await a('PATCH', '/api/clients/' + jp.body.clientId, { name: '7-Eleven Japan Stores' })).status).toBe(200);
  });

  test('add with a template starts Build with nothing pre-filled', async () => {
    const r = await a('POST', '/api/clients', { name: 'Oak Books', website: 'oakbooks.com', templateId: 'knowledge' });
    const w = r.body.workspace.work.find((x: { id: string }) => x.id === r.body.workId);
    expect(r.body.redirect).toBe('/solutions/' + r.body.workId + '/build');
    expect(w).toMatchObject({ stage: 'build', templateId: 'knowledge', releases: [] });
    expect(w.config.connections).toEqual({});
    expect(w.config.dataAccess).toBe(false);
    expect(w.config.contact).toBe('');
  });

  test('another workspace’s client is not found, for every verb', async () => {
    expect((await b('GET', '/api/clients/' + A.clientId)).status).toBe(404);
    expect((await b('PATCH', '/api/clients/' + A.clientId, { note: 'x' })).status).toBe(404);
    expect((await b('DELETE', '/api/clients/' + A.clientId)).status).toBe(404);
    expect((await b('POST', '/api/clients/' + A.clientId + '/site-read')).status).toBe(404);
    expect((await b('POST', '/api/work', { clientId: A.clientId, templateId: 'leads' })).status).toBe(404);
    expect((await b('GET', '/api/clients')).body.clients.map((c: { id: string }) => c.id)).not.toContain(A.clientId);
    expect((await a('GET', '/api/clients/' + A.clientId)).status).toBe(200);
  });

  test('edit note and needs; becoming another client (same website and name) is refused', async () => {
    const r = await a('PATCH', '/api/clients/' + A.clientId, { note: 'Misses calls after six.', told: ['bookings'] });
    const c = r.body.workspace.clients.find((x: { id: string }) => x.id === A.clientId);
    expect(c).toMatchObject({ note: 'Misses calls after six.', told: ['bookings'] });
    expect(c.site.title).toBe('A salon');
    expect((await a('PATCH', '/api/clients/' + A.clientId, { told: ['nope'] })).status).toBe(400);
    expect((await a('PATCH', '/api/clients/' + A.clientId, { name: 'Harbor Dental', website: 'harbordental.com' })).status).toBe(409);
  });

  test('re-read a client’s homepage', async () => {
    const r = await a('POST', '/api/clients/' + A.clientId + '/site-read');
    expect(r.status).toBe(200);
    expect(r.body.workspace.clients.find((x: { id: string }) => x.id === A.clientId).site.status).toBe('read');
  });

  test('import: preview counts duplicates (same website and name), hints at branches, then adds only new clients', async () => {
    const rows = [['Name', 'Website', 'Notes'], ['corner salon', 'salon.com', ''], ['Pine Gym', 'pinegym.com', 'Busy mornings'], ['', 'x.com', ''], ['Pine Gym', 'www.pinegym.com', ''], ['Pine Gym Downtown', 'pinegym.com', ''], ['Corner Salon North', 'salon.com', ''], ['Lake Cafe', '', '']];
    const dry = await a('POST', '/api/clients/import', { rows, dryRun: true });
    expect(dry.status).toBe(200);
    expect(dry.body).toMatchObject({ skipped: 1, duplicates: 2, added: 0, error: '' });
    expect(dry.body.clients.map((c: { duplicateOf: string | null }) => Boolean(c.duplicateOf))).toEqual([true, false, true, false, false, false]);
    expect(dry.body.clients.map((c: { sameSite: string[] }) => c.sameSite)).toEqual([[], [], [], ['Pine Gym'], ['Corner Salon'], []]);
    const before = (await a('GET', '/api/clients')).body.clients.length;
    const real = await a('POST', '/api/clients/import', { rows });
    expect(real.body).toMatchObject({ added: 4, duplicates: 2, skipped: 1 });
    const after = (await a('GET', '/api/clients')).body.clients;
    expect(after.length).toBe(before + 4);
    expect(after.find((c: { name: string }) => c.name === 'Corner Salon')?.id).toBe(A.clientId);
    expect(after.find((c: { name: string }) => c.name === 'Pine Gym')).toMatchObject({ origin: 'imported', note: 'Busy mornings' });
    expect((await a('POST', '/api/clients/import', { rows: [['', '']] })).body.error).toMatch(/empty|No client/);
  });

  test('export CSV neutralises formulas', async () => {
    await a('PATCH', '/api/clients/' + A.clientId, { note: '=HYPERLINK("x")' });
    const r = await ctx.app.inject({ method: 'GET', url: '/api/clients/export.csv', headers: { cookie: A.cookie } });
    expect(r.headers['content-type']).toMatch(/text\/csv/);
    expect(r.headers['content-disposition']).toMatch(/north-studio-clients\.csv/);
    expect(r.body.split('\r\n')[0]).toBe('name,website,needs,notes,solutions');
    expect(r.body).toContain('"\'=HYPERLINK(""x"")"');
    expect(r.body).not.toContain('Corner Salon,salon.com,bookings,=');
  });

  test('intake: the onboarding journey inside the workspace, saved without sign-in', async () => {
    const d0 = (await a('GET', '/api/clients/intake')).body.draft;
    expect(d0.stage).toBe('client');
    const named = { ...d0, stage: 'reading', client: { ...d0.client, name: 'River Spa', website: 'riverspa.com' } };
    expect((await a('PUT', '/api/clients/intake', { draft: { ...named, stage: 'save' } })).status).toBe(409);
    expect((await a('PUT', '/api/clients/intake', { draft: named })).status).toBe(200);
    expect((await a('POST', '/api/clients/intake/site-read', { url: 'riverspa.com' })).body.site.status).toBe('read');
    const withSite = (await a('GET', '/api/clients/intake')).body.draft;
    expect(withSite.client.site.title).toBe('A salon');
    expect((await a('PUT', '/api/clients/intake', { draft: { ...withSite, templateId: 'leads', stage: 'save' } })).status).toBe(200);
    // B can't see A's intake.
    expect((await b('GET', '/api/clients/intake')).body.draft.client.name).toBe('');
    const saved = await a('POST', '/api/clients/intake/save');
    expect(saved.status).toBe(200);
    expect(saved.body.redirect).toBe('/projects/' + saved.body.projectId + '/discover/client?welcome');
    expect(saved.body.workspace.projects.find((p: { id: string }) => p.id === saved.body.projectId).origin).toBe('workspace');
    expect(saved.body.workspace.clients.some((c: { name: string }) => c.name === 'River Spa')).toBe(true);
    expect((await a('GET', '/api/clients/intake')).body.draft.client.name).toBe('');
    expect((await a('POST', '/api/clients/intake/save')).status).toBe(409);
  });

  test('start a solution from the opportunity page with the founder’s choices', async () => {
    const add = await a('POST', '/api/clients', { name: 'Elm Clinic', website: 'elmclinic.com' });
    const r = await a('POST', '/api/work', { clientId: add.body.clientId, templateId: 'leads', capabilities: ['nope'] });
    expect(r.status).toBe(400);
    const ok = await a('POST', '/api/work', { clientId: add.body.clientId, templateId: 'leads', problem: 'Calls go unanswered.' });
    const w = ok.body.workspace.work.find((x: { id: string }) => x.id === ok.body.workId);
    expect(w).toMatchObject({ stage: 'build', problem: 'Calls go unanswered.' });
    const again = await a('POST', '/api/work', { clientId: add.body.clientId, templateId: 'leads' });
    expect(again.body.workId).toBe(ok.body.workId);
  });

  test('delete a client removes its solutions', async () => {
    const add = await a('POST', '/api/clients', { name: 'Gone Co', website: 'goneco.com', templateId: 'leads' });
    const r = await a('DELETE', '/api/clients/' + add.body.clientId);
    expect(r.status).toBe(200);
    expect(r.body.workspace.clients.some((c: { id: string }) => c.id === add.body.clientId)).toBe(false);
    expect(r.body.workspace.work.some((w: { id: string }) => w.id === add.body.workId)).toBe(false);
  });
});
