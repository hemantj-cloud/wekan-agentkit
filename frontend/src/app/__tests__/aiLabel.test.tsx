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
/** Opens the page's edit mode (once) and one point's in-place editor. */
const editCard = async (label: string) => {
  const off = await screen.findByRole('button', { name: /^Something’s off\?/ }).catch(() => undefined);
  if (off) fireEvent.click(off);
  fireEvent.click(await screen.findByRole('button', { name: 'Edit: ' + label }));
  return within(document.querySelector<HTMLElement>('.lp-point.editing')!);
};
const cardTitles = () => [...document.querySelectorAll('.lp-point h2')].map(s => s.textContent);
const addNote = (text: string) => {
  fireEvent.change(screen.getByRole('textbox', { name: 'Know something the website doesn’t say?' }), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: 'Add' }));
};

describe('onboarding: what we understand', () => {
  test('a card saves only a real change, Cancel restores it, and an addition can be removed again', async () => {
    onboarding([ai]);
    const card = await editCard(ai.title!);
    const save = card.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    const title = card.getByRole('textbox', { name: 'Headline' });
    fireEvent.change(title, { target: { value: 'Revised' } });
    expect(save.disabled).toBe(false);
    fireEvent.change(title, { target: { value: ai.title } });
    expect(save.disabled).toBe(true);
    fireEvent.change(title, { target: { value: 'Revised' } });
    fireEvent.click(card.getByRole('button', { name: 'Cancel' }));
    expect(cardTitles()).toEqual([ai.title]);

    expect((screen.getByRole('button', { name: 'Add' }) as HTMLButtonElement).disabled).toBe(true);
    addNote('We manage inventory.');
    expect(await screen.findByText('Added by you')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(/Updating what we understood/)).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Remove: We manage inventory.' }));
    await waitFor(() => expect(screen.queryByText('Added by you')).toBeNull());
    expect(api.ai).toHaveBeenCalledTimes(1);
  });

  test('saves the context before requesting a summary and keeps a manual correction', async () => {
    api.ai.mockImplementation(async () => {
      expect(api.putDraft.mock.calls.at(-1)?.[0].client.note).toBe('We manage inventory.');
      return { source: 'model', findings: [{ ...ai, title: 'Inventory', source: 'Your notes', text: 'We manage inventory.' }] };
    });
    onboarding([ai, ai2]);
    const card = await editCard(ai.title!);
    fireEvent.change(card.getByRole('textbox', { name: 'Headline' }), { target: { value: 'Corrected' } });
    fireEvent.click(card.getByRole('button', { name: 'Save' }));
    addNote('We manage inventory.');
    await waitFor(() => expect(cardTitles()).toContain('Inventory'));
    expect(cardTitles()).toEqual(expect.arrayContaining(['Corrected', 'Inventory', 'Bookings']));
    expect(screen.getByText('Edited by you')).toBeTruthy();
    expect(api.putDraft.mock.calls.at(-1)?.[0].contextFindings[0].title).toBe('Inventory');
  });

  test('AI findings carry the AI label on the summary', async () => {
    onboarding([ai, ai2]);
    expect(await screen.findByText(/Read live from website · Summarised by AI/)).toBeTruthy();
  });

  test('rule-based findings have no AI label', async () => {
    onboarding([rule]);
    expect(await screen.findByText('Read live from website · Rule-based summary')).toBeTruthy();
    expect(screen.queryByText(new RegExp(LABEL, 'i'))).toBeNull();
  });

  test('an edited AI finding says "Edited by you" and loses the AI label', async () => {
    onboarding([ai, ai2]);
    expect(await screen.findByText(new RegExp(LABEL))).toBeTruthy();
    const card = await editCard(ai.title!);
    fireEvent.change(card.getByRole('textbox', { name: 'What it means' }), { target: { value: 'Family dental care in three clinics.' } });
    fireEvent.click(card.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Edited by you')).toBeTruthy();
    // The stamp no longer covers both points, so the one still in the model's words carries the label itself.
    const points = [...document.querySelectorAll<HTMLElement>('.lp-point')];
    const edited = points.find(p => p.textContent!.includes('Edited by you'))!, still = points.find(p => p !== edited)!;
    expect(within(edited).queryByText(LABEL)).toBeNull();
    expect(within(still).getByText(LABEL)).toBeTruthy();
    expect(screen.queryByText(/Read live from website · Summarised by AI/)).toBeNull();
    const saved = api.putDraft.mock.calls.at(-1)?.[0].client.findings as SiteFinding[];
    expect(saved[0]).toMatchObject({ text: 'Family dental care in three clinics.', by: 'edited' });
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
  fireEvent.click(await screen.findByRole('button', { name: /^Something’s off\?/ }));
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
