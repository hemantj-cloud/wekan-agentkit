// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { blankDraft, blankClient, type Client, type Draft, type SiteFinding, type SiteRead } from '@agentkit/domain';

/* M41 A1: a finding the model wrote (`by: 'ai'`) says so next to its source; a rule-based one doesn't; an edit drops the label. API mocked. */
const api = vi.hoisted(() => ({ ai: vi.fn(), getDraft: vi.fn(), putDraft: vi.fn(), restartDraft: vi.fn(), whenSaved: vi.fn(), readSite: vi.fn(), saveOnboarding: vi.fn() }));
vi.mock('../../api/onboarding', () => ({ onboardingApi: api, ...api }));
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ me: { user: null, workspace: null, openDraft: null }, loading: false, refresh: vi.fn(), signIn: vi.fn(), logout: vi.fn() }) }));
vi.mock('../WorkspaceContext', () => ({ useWorkspace: () => ({ accept: vi.fn(), flush: vi.fn(async () => {}) }) }));
vi.mock('../../api/clients', () => ({ readClientSite: vi.fn(() => new Promise(() => {})) }));

const { OnboardingRoute } = await import('../OnboardingRoute');
const { StatusProvider } = await import('../status');
const { Discover } = await import('../../v34/Discover');

const LABEL = 'Summarised by AI';
const ai: SiteFinding = { title: 'What Acme Dental does', text: 'Family dental care in two clinics.', quote: 'Family dental care in two clinics', icon: 'business', source: 'Homepage', by: 'ai' };
const ai2: SiteFinding = { title: 'Bookings', text: 'Patients book by phone.', quote: 'Call us to book', icon: 'booking', source: 'Homepage', by: 'ai' };
const rule: SiteFinding = { title: 'Online booking', text: '“Book your visit online”', icon: 'booking', source: 'Homepage', url: 'https://acme.example/' };
const site = (findings: SiteFinding[]): SiteRead => ({ status: 'read', url: 'https://acme.example/', title: 'Acme Dental', at: new Date(0).toISOString(), findings });
const client = (findings: SiteFinding[]): Client => ({ ...blankClient(), id: 'c1', name: 'Acme Dental', website: 'acme.example', site: site(findings) });

beforeEach(() => {
  vi.clearAllMocks();
  api.ai.mockReset().mockRejectedValue(new Error('unavailable'));
  api.whenSaved.mockResolvedValue(undefined);
  api.putDraft.mockImplementation(async (d: Draft) => d);
  window.scrollTo = vi.fn() as never;
  /* jsdom has <dialog> but not its modal methods. */
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
});
afterEach(cleanup);

function onboarding(findings: SiteFinding[]) {
  const d = blankDraft();
  api.getDraft.mockResolvedValue({ ...d, stage: 'extra', updatedAt: new Date(0).toISOString(), client: { ...d.client, ...client(findings), id: '' } });
  return render(<MemoryRouter initialEntries={['/start/extra']}><StatusProvider><Routes><Route path="/start/:step" element={<OnboardingRoute/>}/></Routes></StatusProvider></MemoryRouter>);
}
const editor = async () => { fireEvent.click(await screen.findByRole('button', { name: /Edit or add information/ })); return within(await screen.findByRole('dialog')); };

describe('onboarding: what we found', () => {
  test('save requires a real change, resets on reopen and falls back to a note excerpt', async () => {
    onboarding([ai]);
    const ed = await editor();
    const save = ed.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.click(ed.getByRole('button', { name: 'Edit finding 1' }));
    const title = ed.getByLabelText('Finding 1 title');
    fireEvent.change(title, { target: { value: 'Revised' } });
    expect(save.disabled).toBe(false);
    fireEvent.change(title, { target: { value: ai.title } });
    expect(save.disabled).toBe(true);
    fireEvent.click(ed.getByRole('tab', { name: 'Add information' }));
    fireEvent.change(ed.getByRole('textbox', { name: 'Notes about Acme Dental' }), { target: { value: 'We manage inventory.' } });
    fireEvent.click(ed.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Added by you')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(/Updating the business/)).toBeNull());
    expect(screen.queryByText(/including what you added|interesting opportunity here/i)).toBeNull();
    expect(screen.getByRole('button', { name: 'See what you can sell' })).toBeTruthy();
    const again = await editor();
    const saveAgain = again.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement;
    expect(saveAgain.disabled).toBe(true);
    fireEvent.click(again.getByRole('tab', { name: 'Add information' }));
    const notes = again.getByLabelText(/Notes about/);
    fireEvent.change(notes, { target: { value: 'New' } });
    expect(saveAgain.disabled).toBe(false);
    fireEvent.change(notes, { target: { value: 'We manage inventory.' } });
    expect(saveAgain.disabled).toBe(true);
    fireEvent.change(notes, { target: { value: '' } });
    fireEvent.click(saveAgain);
    expect(screen.queryByText('Added by you')).toBeNull();
    expect(api.ai).toHaveBeenCalledTimes(1);
  });

  test('saves the context before requesting a summary and preserves a manual correction', async () => {
    api.ai.mockImplementation(async () => {
      expect(api.putDraft.mock.calls.at(-1)?.[0].client.note).toBe('We manage inventory.');
      return { source: 'model', findings: [{ ...ai, title: 'Inventory', source: 'Your notes', text: 'We manage inventory.' }] };
    });
    onboarding([ai, ai2]);
    const ed = await editor();
    fireEvent.click(ed.getByRole('button', { name: 'Edit finding 1' }));
    fireEvent.change(ed.getByLabelText('Finding 1 title'), { target: { value: 'Corrected' } });
    fireEvent.click(ed.getByRole('tab', { name: 'Add information' }));
    fireEvent.change(ed.getByLabelText(/Notes about/), { target: { value: 'We manage inventory.' } });
    fireEvent.click(ed.getByText('Save changes'));
    expect(await screen.findByText('Your notes · Summarised by AI')).toBeTruthy();
    const again = await editor();
    expect(again.getAllByRole('listitem').map(li => li.querySelector('strong')?.textContent)).toEqual(['Corrected', 'Inventory', 'Bookings']);
    expect(api.putDraft.mock.calls.at(-1)?.[0].contextFindings[0].title).toBe('Inventory');
  });

  test('AI findings carry the AI label, on the summary and next to their source in the editor', async () => {
    onboarding([ai, ai2]);
    expect(await screen.findByText(/Read live from website · Summarised by AI/)).toBeTruthy();
    const ed = await editor();
    expect(ed.getAllByText(`${LABEL} · shown`)).toHaveLength(2);
  });

  test('rule-based findings have no AI label', async () => {
    onboarding([rule]);
    expect(await screen.findByText('Read live from website · Rule-based summary')).toBeTruthy();
    const ed = await editor();
    fireEvent.click(ed.getByText('View source'));
    expect(ed.getByRole('link', { name: 'Homepage' })).toBeTruthy();
    expect(screen.queryByText(new RegExp(LABEL, 'i'))).toBeNull();
  });

  test('an edited AI finding says "Edited by you" and loses the AI label', async () => {
    onboarding([ai, rule]);
    const ed = await editor();
    expect(ed.getByText(`${LABEL} · shown`)).toBeTruthy();
    fireEvent.click(ed.getByRole('button', { name: 'Edit finding 1' }));
    fireEvent.change(ed.getByRole('textbox', { name: 'Finding 1' }), { target: { value: 'Family dental care in three clinics.' } });
    fireEvent.click(ed.getByRole('button', { name: 'Done' }));
    expect(ed.getByText('Edited by you · shown')).toBeTruthy();
    expect(ed.queryByText(new RegExp(LABEL))).toBeNull();
  });
});

function discover(findings: SiteFinding[], editClient = vi.fn()) {
  const c = client(findings);
  const props = {
    step: 'understanding', client: c, works: [], questions: [], query: new URLSearchParams(), editClient, editP: vi.fn(), go: vi.fn(),
    p: { id: 'p1', clientId: 'c1', name: 'Acme Dental', componentIds: [] }, state: { clients: [c], work: [], projects: [] },
  };
  render(<MemoryRouter><Discover {...(props as unknown as Parameters<typeof Discover>[0])}/></MemoryRouter>);
  return editClient;
}

describe('Discovery: understanding', () => {
  test('all-AI findings share one source: the stamp still carries the AI label', () => {
    discover([ai, ai2]);
    expect(screen.getByText(new RegExp(`Read live from website · ${LABEL}`))).toBeTruthy();
  });

  test('mixed findings: only the AI one is labelled', () => {
    discover([ai, rule]);
    const sources = document.querySelectorAll('.p27-src');
    expect([...sources].map(s => s.textContent)).toEqual([LABEL, 'Website · Rule-based']);
  });

  test('rule-based findings have no AI label', () => {
    discover([rule]);
    expect(screen.queryByText(new RegExp(LABEL))).toBeNull();
  });

  test('a corrected AI finding is saved as "Corrected by you", no longer marked as AI', () => {
    const editClient = discover([ai, rule]);
    fireEvent.click(screen.getByRole('button', { name: 'Correct: What Acme Dental does' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'What we found' }), { target: { value: 'Family dental care in three clinics.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    const saved = editClient.mock.calls[0][0].findings as SiteFinding[];
    expect(saved[0]).toMatchObject({ source: 'Corrected by you', text: 'Family dental care in three clinics.' });
    expect(saved[0].by).toBe('edited');
  });
});

test('retry leaves the rules visible on failure and replaces them on success', async () => {
  const d = blankDraft();
  const c = client([rule]);
  c.site = { ...c.site!, retryable: true, summary: 'rules' };
  api.getDraft.mockResolvedValue({ ...d, stage: 'extra', client: { ...c, id: '' } });
  api.readSite.mockResolvedValueOnce(c.site).mockResolvedValueOnce({ ...site([ai]), summary: 'ai', retryable: false });
  render(<MemoryRouter initialEntries={['/start/extra']}><StatusProvider><Routes><Route path="/start/:step" element={<OnboardingRoute/>}/></Routes></StatusProvider></MemoryRouter>);
  const retry = await screen.findByRole('button', { name: 'Retry AI summary' });
  fireEvent.click(retry);
  expect(await screen.findByText(/Your findings are unchanged/)).toBeTruthy();
  expect(screen.getByText(/Rule-based summary/)).toBeTruthy();
  await waitFor(() => expect((retry as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(retry);
  expect(await screen.findByText(/Read live from website · Summarised by AI/)).toBeTruthy();
  expect(api.readSite).toHaveBeenCalledWith(c.website, undefined, true);
  expect(screen.queryByRole('button', { name: 'Retry AI summary' })).toBeNull();
});
