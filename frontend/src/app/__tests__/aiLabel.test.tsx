// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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

const complete = (by: 'rules' | 'ai'): SiteRead => ({
  ...site(['We offer dental care.', 'We serve local families.', 'Patients can check stock levels.', 'Patients book by phone.']
    .map(text => ({ text, quote: text, icon: 'business', source: 'Homepage', by }))), excerpt: 'Patients can check stock levels.',
});

function onboarding(read: SiteRead) {
  api.getDraft.mockResolvedValue({ ...blankDraft(), stage: 'extra', client: { ...client([]), site: read } });
  return render(<MemoryRouter initialEntries={['/start/extra']}><StatusProvider><Routes><Route path="/start/:step" element={<OnboardingRoute/>}/></Routes></StatusProvider></MemoryRouter>);
}

describe('onboarding: what we understand', () => {
  test('shows four points and keeps AI attribution in the source disclosure', async () => {
    onboarding(complete('ai'));
    expect(await screen.findByText('Sources · Summarised by AI')).toBeTruthy();
    expect(screen.getByText('How their business works, in four points.')).toBeTruthy();
    expect(document.querySelectorAll('.lp-point strong')).toHaveLength(4);
    expect(document.querySelector('.lp-point small')).toBeNull();
  });

  test('validates edits and keeps their website evidence separate from private notes', async () => {
    onboarding(complete('rules'));
    fireEvent.click(await screen.findByRole('button', { name: /^Something’s off/ }));
    expect(screen.queryByText(new RegExp(LABEL))).toBeNull();
    const edit = () => fireEvent.click(screen.getAllByRole('button', { name: /^Edit: / })[0]);
    edit();
    const title = () => screen.getByRole('textbox', { name: /^Headline/ });
    const change = (value: string) => fireEvent.change(title(), { target: { value } });
    const save = () => screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    expect(save().disabled).toBe(true);
    change('Revised');
    expect(save().disabled).toBe(true);
    change('Acme offers dental care.');
    expect(save().disabled).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    edit();
    expect(save().disabled).toBe(true);
    change('Acme offers dental care.');
    fireEvent.click(save());
    await waitFor(() => expect(api.putDraft.mock.calls.at(-1)?.[0].client.points.items[0]).toMatchObject({
      by: 'edited', headline: 'Acme offers dental care.', evidence: { excerpt: 'We offer dental care.' },
    }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Know something the website doesn’t say?' }), { target: { value: 'We manage inventory.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(api.ai).toHaveBeenCalledWith('summary'));
    expect(document.querySelector('.lp-points')?.textContent).not.toContain('inventory');
    expect(screen.getByText('Acme offers dental care.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove: We manage inventory.' }));
    await waitFor(() => expect(screen.queryByText('Added by you')).toBeNull());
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

test('incomplete evidence stays in completion until retry supports four topics', async () => {
  const partial = { ...site([rule]), retryable: true, summary: 'rules' as const };
  onboarding(partial);
  api.readSite.mockResolvedValueOnce(partial).mockResolvedValueOnce(complete('ai'));
  const retry = await screen.findByRole('button', { name: 'Retry website read' });
  fireEvent.click(retry);
  await waitFor(() => expect((retry as HTMLButtonElement).disabled).toBe(false));
  expect(document.querySelector('.lp-points')).toBeNull();
  fireEvent.click(retry);
  expect(await screen.findByText(/Sources · Summarised by AI/)).toBeTruthy();
  expect(api.readSite).toHaveBeenCalledWith('acme.example', undefined, false, true);
});
