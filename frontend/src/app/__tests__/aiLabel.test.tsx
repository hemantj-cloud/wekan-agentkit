// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { blankDraft, blankClient, type Client, type Draft, type SiteFinding, type SiteRead } from '@agentkit/domain';

/* M41 A1: a finding the model wrote (`by: 'ai'`) says so next to its source; a rule-based one doesn't; an edit drops the label. API mocked. */
const api = vi.hoisted(() => ({ getDraft: vi.fn(), putDraft: vi.fn(), restartDraft: vi.fn(), startSample: vi.fn(), whenSaved: vi.fn(), readSite: vi.fn(), saveOnboarding: vi.fn() }));
vi.mock('../../api/onboarding', () => ({ onboardingApi: api, ...api }));
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ me: { user: null, workspace: null, openDraft: null }, loading: false, refresh: vi.fn(), signIn: vi.fn(), logout: vi.fn() }) }));
vi.mock('../WorkspaceContext', () => ({ useWorkspace: () => ({ accept: vi.fn(), flush: vi.fn(async () => {}) }) }));
vi.mock('../../api/clients', () => ({ readClientSite: vi.fn(() => new Promise(() => {})) }));

const { OnboardingRoute } = await import('../OnboardingRoute');
const { StatusProvider } = await import('../status');
const { Discover } = await import('../../v34/Discover');

const LABEL = 'Summarised by AI from the homepage';
const ai: SiteFinding = { title: 'What Acme Dental does', text: 'Family dental care in two clinics.', quote: 'Family dental care in two clinics', icon: 'business', source: 'Homepage', by: 'ai' };
const ai2: SiteFinding = { title: 'Bookings', text: 'Patients book by phone.', quote: 'Call us to book', icon: 'booking', source: 'Homepage', by: 'ai' };
const rule: SiteFinding = { title: 'Online booking', text: '“Book your visit online”', icon: 'booking', source: 'Homepage', url: 'https://acme.example/' };
const site = (findings: SiteFinding[]): SiteRead => ({ status: 'read', url: 'https://acme.example/', title: 'Acme Dental', at: new Date(0).toISOString(), findings });
const client = (findings: SiteFinding[]): Client => ({ ...blankClient(), id: 'c1', name: 'Acme Dental', website: 'acme.example', site: site(findings) });

beforeEach(() => {
  vi.clearAllMocks();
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
  test('AI findings carry the AI label, on the summary and next to their source in the editor', async () => {
    onboarding([ai, ai2]);
    expect(await screen.findByText(/Read live from acme\.example · summarised by AI from the homepage/)).toBeTruthy();
    const ed = await editor();
    expect(ed.getAllByText(`Homepage · ${LABEL} · shown`)).toHaveLength(2);
  });

  test('rule-based findings have no AI label', async () => {
    onboarding([rule]);
    expect(await screen.findByText('Read live from acme.example')).toBeTruthy();
    const ed = await editor();
    expect(ed.getByRole('link', { name: 'Homepage' })).toBeTruthy();
    expect(screen.queryByText(new RegExp(LABEL, 'i'))).toBeNull();
  });

  test('an edited AI finding says "Edited by you" and loses the AI label', async () => {
    onboarding([ai, rule]);
    const ed = await editor();
    expect(ed.getByText(`Homepage · ${LABEL} · shown`)).toBeTruthy();
    fireEvent.click(ed.getByRole('button', { name: 'Edit finding 1' }));
    fireEvent.change(ed.getByRole('textbox', { name: 'Finding 1' }), { target: { value: 'Family dental care in three clinics.' } });
    fireEvent.click(ed.getByRole('button', { name: 'Done' }));
    expect(ed.getByText('Edited by you · Homepage · shown')).toBeTruthy();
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
    expect(screen.getByText(new RegExp(`Homepage · ${LABEL} · verified from the source`))).toBeTruthy();
  });

  test('mixed findings: only the AI one is labelled', () => {
    discover([ai, rule]);
    const sources = document.querySelectorAll('.p27-src');
    expect([...sources].map(s => s.textContent)).toEqual([`Homepage · ${LABEL} · verified from the source`, 'Homepage · verified from the source']);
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
    expect(saved[0].by).toBeUndefined();
  });
});
