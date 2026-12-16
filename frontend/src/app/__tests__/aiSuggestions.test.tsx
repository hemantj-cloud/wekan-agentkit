// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { blankClient, createProject, emptyWorkspace, templateById, upsertClient, type Project, type Workspace } from '@agentkit/domain';

/* M42 (D32): AI suggestions on Discovery → scope. Only in AI_MODE=full with a model; accepted one at a time; a fallback shows nothing. */
const ws = vi.hoisted(() => ({ flush: vi.fn(async () => {}) }));
const ai = vi.hoisted(() => ({ getAiMode: vi.fn(), projectAi: vi.fn() }));
vi.mock('../../api/ai', () => ai);
vi.mock('../WorkspaceContext', () => ({ useWorkspace: () => ({ accept: vi.fn(), flush: ws.flush }) }));
vi.mock('../../api/clients', () => ({ readClientSite: vi.fn(() => new Promise(() => {})) }));

const { Discover } = await import('../../v34/Discover');
const { resetAi } = await import('../../v34/Ai');

const NOTE = 'Bookings must only be made during opening hours.';
const ALL = ['findings', 'ranking', 'requirements', 'configuration', 'scope-wording', 'brief-intro', 'revision-analysis'];
const model = {
  requirements: { source: 'model', requirements: [{ text: 'Book only during opening hours.', kind: 'constraint', quote: 'Bookings must only be made during opening hours' }] },
  configuration: (workId: string) => ({ source: 'model', workId, capabilities: ['lookup', 'endorse', 'documents', 'messages', 'tickets', 'renewals', 'signature'] }),
  'scope-wording': { source: 'model', lines: [{ id: 'r1', text: 'Reply fast', suggested: 'Answers every policy question within two minutes.' }] },
};

let currentWork = '';
function workspace() {
  const s: Workspace = emptyWorkspace();
  const c = upsertClient(s, { ...blankClient(), name: 'Acme Dental', website: 'acme.example', note: NOTE });
  const p = createProject(s, c.id, ['servicing-desk']);
  p.requirements = [{ id: 'r1', text: 'Reply fast', kind: 'requirement', source: 'agency', confirmed: false }];
  return { s, c, p, w: s.work.find(x => x.projectId === p.id)! };
}

function scope() {
  const { s, c, p, w } = workspace();
  currentWork = w.id;
  const editP = vi.fn();
  const changeScope = vi.fn(() => '');
  const props = {
    step: 'scope', state: s, p, client: c, works: [w], w, t: templateById('servicing-desk')!, query: new URLSearchParams(), questions: [],
    edit: vi.fn(), editP, editClient: vi.fn(), go: vi.fn(), href: () => '#', link: () => '#', changeScope, mode: 'project', phase: 'discover',
  };
  render(<MemoryRouter><Discover {...(props as unknown as Parameters<typeof Discover>[0])}/></MemoryRouter>);
  return { p, w, editP, changeScope };
}
/** Runs an editP callback on a copy of the project, as the page would. */
const applied = (editP: ReturnType<typeof vi.fn>, p: Project) => { const copy = structuredClone(p); editP.mock.calls.at(-1)![0](copy, {} as Workspace); return copy; };

beforeEach(() => {
  vi.clearAllMocks();
  resetAi();
  window.scrollTo = vi.fn() as never;
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
});
afterEach(cleanup);

describe('AI suggestions on the scope (AI_MODE=full)', () => {
  beforeEach(() => {
    ws.flush.mockImplementation(async () => {});
    ai.getAiMode.mockResolvedValue({ mode: 'full', model: true, tasks: ALL });
    ai.projectAi.mockImplementation(async (_id: string, feature: string) => feature === 'configuration' ? model.configuration(currentWork) : (model as Record<string, unknown>)[feature] ?? { source: 'fallback', reason: 'mode' });
  });

  test('waits for pending workspace sync flush before calling projectAi', async () => {
    let release!: () => void;
    const gate = new Promise<void>(r => { release = r; });
    ws.flush.mockImplementation(() => gate);
    scope();
    await waitFor(() => expect(ws.flush).toHaveBeenCalled());
    await new Promise(r => setTimeout(r, 15));
    expect(ai.projectAi).not.toHaveBeenCalled();
    release();
    await screen.findByRole('region', { name: 'From your notes' });
    expect(ai.projectAi).toHaveBeenCalled();
  });

  test('requirements from the notes: labelled with their quote; Accept adds one from the notes, Dismiss hides it', async () => {
    const { p, editP } = scope();
    const block = await screen.findByRole('region', { name: 'From your notes' });
    expect(within(block).getByText('AI suggestion')).toBeTruthy();
    expect(within(block).getByText(/“Bookings must only be made during opening hours”/)).toBeTruthy();
    fireEvent.click(within(block).getByRole('button', { name: 'Accept: Book only during opening hours.' }));
    expect(applied(editP, p).requirements?.at(-1)).toMatchObject({ text: 'Book only during opening hours.', kind: 'constraint', source: 'note', confirmed: false, by: 'ai' });
    fireEvent.click(within(block).getByRole('button', { name: 'Dismiss: Book only during opening hours.' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'From your notes' })).toBeNull());
  });

  test('a failed first section can be retried and accepted with its document source', async () => {
    let tries = 0;
    ai.projectAi.mockImplementation(async (_id: string, feature: string) => {
      if (feature === 'configuration') return model.configuration(currentWork);
      if (feature !== 'requirements') return model['scope-wording'];
      if (!tries++) throw new Error('offline');
      return { source: 'model', requirements: [{ ...model.requirements.requirements[0], source: 'file', sourceName: 'Hours.pdf' }] };
    });
    const { p, editP } = scope();
    fireEvent.click(await screen.findByRole('button', { name: 'Check again' }));
    expect(await screen.findByText(/Hours.pdf/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Accept: Book only during opening hours.' }));
    expect(applied(editP, p).requirements?.at(-1)).toMatchObject({ source: 'file', sourceName: 'Hours.pdf' });
    expect(tries).toBe(2);
  });

  test('clearer wording: Accept replaces that requirement’s text only', async () => {
    const { p, editP } = scope();
    const block = await screen.findByRole('region', { name: 'Clearer wording for the client' });
    expect(within(block).getByText('Now: Reply fast')).toBeTruthy();
    fireEvent.click(within(block).getByRole('button', { name: 'Use this wording: Answers every policy question within two minutes.' }));
    expect(applied(editP, p).requirements).toEqual([{ id: 'r1', text: 'Answers every policy question within two minutes.', kind: 'requirement', source: 'agency', confirmed: false, by: 'ai' }]);
  });

  test('capabilities: only optional ones that are off are suggested; Add turns it on through the normal scope change', async () => {
    const { changeScope } = scope();
    const block = await screen.findByRole('region', { name: 'Worth adding for Acme Dental' });
    const items = within(block).getAllByRole('listitem').map(li => li.querySelector('.grow')!.firstChild!.textContent);
    expect(items).toEqual([templateById('servicing-desk')!.capabilities.find(c => c.id === 'signature')!.name]);
    fireEvent.click(within(block).getAllByRole('button', { name: /^Add: / })[0]);
    expect(changeScope).toHaveBeenCalledTimes(1);
  });

  test('each feature is asked once per page and input, never per render', async () => {
    scope();
    await screen.findByRole('region', { name: 'From your notes' });
    const asked = ai.projectAi.mock.calls.map(c => c[1]).sort();
    expect(asked).toEqual(['configuration', 'requirements', 'scope-wording']);
  });
});

describe('AI off or unavailable', () => {
  test('partial mode: no project AI request and no suggestion block', async () => {
    ai.getAiMode.mockResolvedValue({ mode: 'partial', model: true, tasks: ['findings'] });
    scope();
    await waitFor(() => expect(ai.getAiMode).toHaveBeenCalled());
    await new Promise(r => setTimeout(r, 20));
    expect(ai.projectAi).not.toHaveBeenCalled();
    expect(screen.queryByText('AI suggestion')).toBeNull();
  });

  test('full mode but the model fell back: the rule-based scope shows, no suggestion block', async () => {
    ai.getAiMode.mockResolvedValue({ mode: 'full', model: true, tasks: ALL });
    ai.projectAi.mockResolvedValue({ source: 'fallback', reason: 'capped', requirements: [], lines: [], capabilities: [], workId: '' });
    scope();
    await waitFor(() => expect(ai.projectAi).toHaveBeenCalled());
    await new Promise(r => setTimeout(r, 20));
    expect(screen.queryByText('AI suggestion')).toBeNull();
    expect(screen.getByText('Reply fast')).toBeTruthy();
  });
});
