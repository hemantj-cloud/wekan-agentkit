// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { blankDraft, type Draft } from '@agentkit/domain';
import { ApiError } from '../../api/client';

/* The onboarding API is mocked: each test decides what getDraft/putDraft return. */
const api = vi.hoisted(() => ({ getDraft: vi.fn(), putDraft: vi.fn(), restartDraft: vi.fn(), whenSaved: vi.fn(), readSite: vi.fn(), saveOnboarding: vi.fn() }));
vi.mock('../../api/onboarding', () => ({ onboardingApi: api, ...api }));
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ me: { user: null, workspace: null, openDraft: null }, loading: false, refresh: vi.fn(), signIn: vi.fn(), logout: vi.fn() }) }));

const { OnboardingRoute } = await import('../OnboardingRoute');
const { StatusProvider } = await import('../status');

function Where() { return <output data-testid="path">{useLocation().pathname}</output>; }
function mount(path: string) {
  return render(<MemoryRouter initialEntries={[path]}><StatusProvider><Routes>
    <Route path="/" element={<OnboardingRoute/>}/>
    <Route path="/start/:step" element={<OnboardingRoute/>}/>
  </Routes><Where/></StatusProvider></MemoryRouter>);
}
const path = () => screen.getByTestId('path').textContent;
const draft = (patch: Partial<Draft> = {}, client: Partial<Draft['client']> = {}): Draft => {
  const d = blankDraft();
  return { ...d, updatedAt: new Date(0).toISOString(), ...patch, client: { ...d.client, ...client } };
};

beforeEach(() => {
  vi.clearAllMocks();
  api.whenSaved.mockResolvedValue(undefined);
  api.putDraft.mockImplementation(async (d: Draft) => d);
  window.scrollTo = vi.fn() as never;
});
afterEach(cleanup);

describe('onboarding step guard', () => {
  test('a blank draft cannot open a later step: it lands on the client step', async () => {
    api.getDraft.mockResolvedValue(draft());
    mount('/start/economics');
    await waitFor(() => expect(path()).toBe('/'));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/Start selling AI solutions/);
  });

  test('with a name and website but no homepage read, opportunities falls back to the saved stage', async () => {
    api.getDraft.mockResolvedValue(draft({ stage: 'reading' }, { name: 'Acme Dental', website: 'acme.example' }));
    api.readSite.mockReturnValue(new Promise(() => {}));
    mount('/start/opportunities');
    await waitFor(() => expect(path()).toBe('/start/reading'));
  });

  test('preview needs a chosen template', async () => {
    const site = { status: 'failed' as const, error: 'unreachable', at: new Date(0).toISOString() };
    api.getDraft.mockResolvedValue(draft({ stage: 'opportunities' }, { name: 'Acme', website: 'acme.example', site }));
    mount('/start/preview');
    await waitFor(() => expect(path()).toBe('/start/opportunities'));
  });

  test('an unknown step redirects to the draft’s own stage', async () => {
    api.getDraft.mockResolvedValue(draft());
    mount('/start/nonsense');
    await waitFor(() => expect(path()).toBe('/'));
  });
});

describe('load and sync error states', () => {
  test('a failed load shows the error with a retry that reloads the draft', async () => {
    api.getDraft.mockRejectedValueOnce(new ApiError(0, 'NETWORK', 'Couldn’t reach the server. Check your connection and try again.'));
    mount('/');
    expect(await screen.findByRole('heading', { name: /couldn’t load your onboarding/i })).toBeTruthy();
    expect(screen.getByText(/Couldn’t reach the server/)).toBeTruthy();
    api.getDraft.mockResolvedValueOnce(draft());
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: /Start selling AI solutions/ })).toBeTruthy();
    expect(api.getDraft).toHaveBeenCalledTimes(2);
  });

  test('shows a loading state until the draft arrives', async () => {
    let resolve!: (d: Draft) => void;
    api.getDraft.mockReturnValue(new Promise(r => { resolve = r; }));
    mount('/');
    expect(screen.getByText('Loading…').getAttribute('aria-busy')).toBe('true');
    await act(async () => resolve(draft()));
    expect(await screen.findByRole('heading', { level: 1 })).toBeTruthy();
  });

  test('a failed save shows “Couldn’t save” with a retry that sends the draft again', async () => {
    api.getDraft.mockResolvedValue(draft());
    let failed = 0;
    api.putDraft.mockImplementation(async (d: Draft) => {
      if (d.client.name === 'Acme Dental' && !failed++) throw new ApiError(500, 'HTTP_500', 'Something went wrong.');
      return d;
    });
    mount('/');
    const name = await screen.findByLabelText(/client.*name|name/i, { selector: 'input' });
    fireEvent.change(name, { target: { value: 'Acme Dental' } });
    expect(await screen.findByText(/Couldn’t save/, {}, { timeout: 2000 })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Saved')).toBeTruthy();
    const sent = api.putDraft.mock.calls.map(c => (c[0] as Draft).client.name).filter(n => n === 'Acme Dental');
    expect(sent).toHaveLength(2);
  });

  test('a save refused by the stage guard reloads the server draft', async () => {
    api.getDraft.mockResolvedValue(draft());
    api.putDraft.mockImplementation(async (d: Draft) => { if (d.client.name === 'Acme') throw new ApiError(409, 'STAGE_NOT_ALLOWED', 'Not yet.'); return d; });
    mount('/');
    const name = await screen.findByLabelText(/client.*name|name/i, { selector: 'input' });
    fireEvent.change(name, { target: { value: 'Acme' } });
    await waitFor(() => expect(api.getDraft).toHaveBeenCalledTimes(2), { timeout: 2000 });
  });
});

describe('questions step keyboard behaviour', () => {
  test('tabbing through “Your own answer” keeps the chosen option, so Continue stays reachable', async () => {
    const site = { status: 'failed' as const, error: 'unreachable', at: new Date(0).toISOString() };
    api.getDraft.mockResolvedValue(draft({ stage: 'questions' }, { name: 'Acme', website: 'acme.example', site }));
    mount('/start/questions');
    fireEvent.click(await screen.findByRole('radio', { name: /Not sure/ }));
    const cont = screen.getByRole('button', { name: /Continue/ }) as HTMLButtonElement;
    expect(cont.disabled).toBe(false);
    const own = screen.getByLabelText('Your own answer');
    fireEvent.focus(own);
    expect(cont.disabled).toBe(false);
    expect(screen.getByRole('radio', { name: /Not sure/ }).getAttribute('aria-checked')).toBe('true');
    // Typing an own answer does switch to it.
    fireEvent.change(own, { target: { value: 'Invoices' } });
    expect(screen.getByRole('radio', { name: /Not sure/ }).getAttribute('aria-checked')).toBe('false');
    expect(cont.disabled).toBe(false);
  });
});

