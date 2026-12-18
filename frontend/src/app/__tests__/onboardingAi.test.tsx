// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useState } from 'react';
import { blankDraft, optionsFor, templateById, type Draft } from '@agentkit/domain';

/* D32 (AI_MODE=full) in onboarding: the model reorders the evidence-backed opportunities (labelled) and suggests capabilities
 * the agency adds one at a time. Off, or on a fallback, the screen is the rule-based one. */
const ai = vi.hoisted(() => ({ getAiMode: vi.fn(), projectAi: vi.fn() }));
vi.mock('../../api/ai', () => ai);

const { Onboarding } = await import('../../v34/Onboarding');
const { resetAi } = await import('../../v34/Ai');

const ALL = ['findings', 'ranking', 'requirements', 'configuration', 'scope-wording', 'brief-intro', 'revision-analysis'];

function draft(): Draft {
  const d = blankDraft();
  const client = { ...d.client, name: 'Corner Salon', website: 'salon.example', note: 'Customers ask for quotes by email every day.', told: ['operations', 'quotes'] };
  // Only the core capabilities on, so the optional ones can be suggested.
  const caps = Object.fromEntries(optionsFor(client).options.map(m => [m.template.id, m.template.capabilities.filter(c => c.core).map(c => c.id)]));
  return { ...d, stage: 'opportunities', client, caps };
}

function show(draftAi?: ReturnType<typeof vi.fn>, initial = draft(), variant: 'onboarding' | 'workspace' = 'onboarding') {
  const box = { current: initial };
  function Host() {
    const [d, setD] = useState(box.current);
    box.current = d;
    return <MemoryRouter><Onboarding variant={variant} draft={d} agency={{}} stage="opportunities" setDraft={fn => setD(x => fn(x))} go={vi.fn()} save={vi.fn()}
      readSite={vi.fn()} replace={vi.fn()} ai={draftAi as never}/></MemoryRouter>;
  }
  render(<Host/>);
  return { get: () => box.current };
}

const evidenceOrder = () => optionsFor(draft().client).options.map(m => m.template.id);
const pickerNames = () => within(screen.getByRole('radiogroup', { name: 'Opportunities' })).getAllByRole('radio').map(b => b.textContent);

beforeEach(() => {
  vi.clearAllMocks();
  ai.getAiMode.mockResolvedValue({ mode: 'rules', model: false, tasks: [] });
  resetAi();
  window.scrollTo = vi.fn() as never;
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
});
afterEach(cleanup);

test('signed-in intake describes the selected opportunity using client evidence', () => {
  const initial = draft();
  show(undefined, {
    ...initial,
    templateId: 'quote-desk',
    client: { ...initial.client, note: 'Customers ask for bulk pricing by email every day.' },
  }, 'workspace');

  expect(screen.getByText(/^For Corner Salon, salespeople can build a volume quote/)).toBeTruthy();
});

describe('onboarding in AI_MODE=full', () => {
  test('the evidence gives more than one option (precondition)', () => { expect(evidenceOrder().length).toBeGreaterThan(1); });

  test('AI order: labelled, reorders the picker and shows its first option; capabilities are added one at a time', async () => {
    ai.getAiMode.mockResolvedValue({ mode: 'full', model: true, tasks: ALL });
    const reversed = [...evidenceOrder()].reverse();
    const draftAi = vi.fn(async (feature: string, body: { templateId?: string }) => feature === 'ranking'
      ? { feature, source: 'model', order: reversed }
      : { feature, source: 'model', templateId: body.templateId, capabilities: templateById(body.templateId!)!.capabilities.map(c => c.id) });
    const v = show(draftAi);
    expect(await screen.findByText('Ordered by AI from the evidence')).toBeTruthy();
    await waitFor(() => expect(v.get().templateId).toBe(reversed[0]));
    expect(screen.queryByRole('radiogroup')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show more opportunities', expanded: false }));
    expect(pickerNames()[0]).toBe(screen.getByRole('radio', { checked: true }).textContent);
    expect(draftAi).toHaveBeenCalledWith('ranking', undefined);

    const block = await screen.findByRole('region', { name: 'Worth adding for Corner Salon' });
    expect(within(block).getByText('AI suggestion')).toBeTruthy();
    const add = within(block).getAllByRole('button', { name: /^Add: / })[0];
    const name = add.getAttribute('aria-label')!.replace('Add: ', '');
    fireEvent.click(add);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Add: ' + name })).toBeNull());
    expect((v.get().caps[reversed[0]] ?? []).length).toBeGreaterThan(0);
  });

  test('revealing alternatives and collapsing the picker keeps the chosen opportunity', () => {
    const v = show();
    expect(v.get().templateId).toBe(evidenceOrder()[0]);
    expect(screen.queryByRole('radiogroup')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show more opportunities' }));
    expect(pickerNames()).toHaveLength(evidenceOrder().length);
    const original = screen.getByText(/^For Corner Salon,/).textContent;
    fireEvent.click(screen.getAllByRole('radio')[1]);
    fireEvent.click(screen.getByRole('button', { name: 'Show fewer opportunities', expanded: true }));
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(v.get().templateId).toBe(evidenceOrder()[1]);
    expect(screen.getByText(/^For Corner Salon,/).textContent).not.toBe(original);
  });

  test('partial mode: no AI call, the evidence order, no suggestions', async () => {
    ai.getAiMode.mockResolvedValue({ mode: 'partial', model: true, tasks: ['findings'] });
    const draftAi = vi.fn();
    show(draftAi);
    await waitFor(() => expect(ai.getAiMode).toHaveBeenCalled());
    await new Promise(r => setTimeout(r, 20));
    expect(draftAi).not.toHaveBeenCalled();
    expect(screen.queryByText('Ordered by AI from the evidence')).toBeNull();
    expect(screen.queryByRole('region', { name: /Worth adding/ })).toBeNull();
  });

  test('a fallback answer (anonymous AI off, capped, invalid) shows the rule-based screen', async () => {
    ai.getAiMode.mockResolvedValue({ mode: 'full', model: true, tasks: ALL });
    const draftAi = vi.fn(async (feature: string) => ({ feature, source: 'fallback', reason: 'anonymous', order: [], templateId: '', capabilities: [] }));
    const v = show(draftAi);
    await waitFor(() => expect(draftAi).toHaveBeenCalledWith('ranking', undefined));
    await new Promise(r => setTimeout(r, 20));
    expect(screen.queryByText('Ordered by AI from the evidence')).toBeNull();
    expect(v.get().templateId).toBe(evidenceOrder()[0]);
  });
});
