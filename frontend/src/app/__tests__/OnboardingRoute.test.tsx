// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { blankDraft, type Draft } from '@agentkit/domain';
import { ApiError } from '../../api/client';

/* The onboarding API is mocked: each test decides what getDraft/putDraft return. */
const api = vi.hoisted(() => ({ getDraft: vi.fn(), putDraft: vi.fn(), restartDraft: vi.fn(), startSample: vi.fn(), whenSaved: vi.fn(), readSite: vi.fn(), saveOnboarding: vi.fn() }));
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
    mount('/start/save');
    await waitFor(() => expect(path()).toBe('/'));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/Sell AI solutions to your clients/);
  });

  test('with a name and website but no homepage read, opportunities falls back to the saved stage', async () => {
    api.getDraft.mockResolvedValue(draft({ stage: 'reading' }, { name: 'Acme Dental', website: 'acme.example' }));
    api.readSite.mockReturnValue(new Promise(() => {}));
    mount('/start/opportunities');
    await waitFor(() => expect(path()).toBe('/start/reading'));
  });

  test('the reveal needs a chosen opportunity', async () => {
    const site = { status: 'failed' as const, error: 'unreachable', at: new Date(0).toISOString() };
    api.getDraft.mockResolvedValue(draft({ stage: 'opportunities' }, { name: 'Acme', website: 'acme.example', site }));
    mount('/start/save');
    await waitFor(() => expect(path()).toBe('/start/opportunities'));
  });

  test('a v18 step link (questions, economics) lands on the draft’s own stage', async () => {
    api.getDraft.mockResolvedValue(draft());
    mount('/start/questions');
    await waitFor(() => expect(path()).toBe('/'));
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
    expect(await screen.findByRole('heading', { name: /Sell AI solutions to your clients/ })).toBeTruthy();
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
      if (d.client.website === 'acmedental.com' && !failed++) throw new ApiError(500, 'HTTP_500', 'Something went wrong.');
      return d;
    });
    mount('/');
    const name = await screen.findByLabelText(/client’s website/i, { selector: 'input' });
    fireEvent.change(name, { target: { value: 'acmedental.com' } });
    expect(await screen.findByText(/Couldn’t save/, {}, { timeout: 2000 })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Saved')).toBeTruthy();
    const sent = api.putDraft.mock.calls.map(c => (c[0] as Draft).client.website).filter(n => n === 'acmedental.com');
    expect(sent).toHaveLength(2);
  });

  test('a save refused by the stage guard reloads the server draft', async () => {
    api.getDraft.mockResolvedValue(draft());
    api.putDraft.mockImplementation(async (d: Draft) => { if (d.client.website === 'acme.com') throw new ApiError(409, 'STAGE_NOT_ALLOWED', 'Not yet.'); return d; });
    mount('/');
    const name = await screen.findByLabelText(/client’s website/i, { selector: 'input' });
    fireEvent.change(name, { target: { value: 'acme.com' } });
    await waitFor(() => expect(api.getDraft).toHaveBeenCalledTimes(2), { timeout: 2000 });
  });
});
