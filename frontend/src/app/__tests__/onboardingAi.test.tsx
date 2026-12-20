// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useState } from 'react';
import { blankDraft, ideaCopyFor, ideaFor, optionsFor, templateById, type Draft } from '@agentkit/domain';

/* D32 (AI_MODE=full) on the idea page: the model reorders the evidence-backed ideas and rewrites the leading idea's copy,
 * both labelled. Off, or on a fallback, the page is the rule-based one. */
const ai = vi.hoisted(() => ({ getAiMode: vi.fn(), projectAi: vi.fn() }));
vi.mock('../../api/ai', () => ai);

const { Onboarding } = await import('../../v34/Onboarding');
const { resetAi } = await import('../../v34/Ai');

const ALL = ['findings', 'understanding', 'idea', 'ranking', 'requirements', 'configuration', 'scope-wording', 'brief-intro', 'revision-analysis'];

function draft(): Draft {
  const d = blankDraft();
  const client = { ...d.client, name: 'Corner Salon', website: 'salon.example', note: 'Customers ask for quotes by email every day.', told: ['operations', 'quotes'] };
  return { ...d, stage: 'opportunities', client };
}

function show(draftAi?: ReturnType<typeof vi.fn>, signedIn = false) {
  const box = { current: draft() };
  function Host() {
    const [d, setD] = useState(box.current);
    box.current = d;
    return <MemoryRouter><Onboarding draft={d} agency={{}} stage="opportunities" setDraft={fn => setD(x => fn(x))} go={vi.fn()} save={vi.fn()} sync="saved"
      readSite={vi.fn()} replace={vi.fn()} ai={draftAi as never} account={{ signedIn, logIn: vi.fn() } as never}/></MemoryRouter>;
  }
  render(<Host/>);
  return { get: () => box.current };
}

const evidenceOrder = () => optionsFor(draft().client).options.map(m => m.template.id);
const headline = () => screen.getByRole('heading', { level: 1 }).textContent;

beforeEach(() => {
  vi.clearAllMocks();
  resetAi();
  window.scrollTo = vi.fn() as never;
  window.IntersectionObserver ??= class { observe() {} disconnect() {} unobserve() {} } as never;
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
  document.body.insertAdjacentHTML('afterbegin', '<div id="topbar-slot"></div>');
});
afterEach(() => { cleanup(); document.getElementById('topbar-slot')?.remove(); });

describe('the idea page in AI_MODE=full', () => {
  test('the evidence gives more than one idea (precondition)', () => { expect(evidenceOrder().length).toBeGreaterThan(1); });

  test('AI order and AI copy: both labelled; the first idea in the AI order is shown in the AI’s words and kept on the client', async () => {
    ai.getAiMode.mockResolvedValue({ mode: 'full', model: true, tasks: ALL });
    const reversed = [...evidenceOrder()].reverse();
    const written = (id: string) => ({ ...ideaCopyFor(templateById(id)!, 'Corner Salon'), headline: 'An ' + ideaCopyFor(templateById(id)!, 'Corner Salon').aiType + ' that keeps quotes moving.' });
    const v = show(vi.fn(async (feature: string, body?: { templateId: string }) => feature === 'ranking'
      ? { feature, source: 'model', order: reversed }
      : { feature, source: 'model', templateId: body!.templateId, key: ideaFor(templateById(body!.templateId)!, v.get().client, v.get().contextFindings).key, copy: written(body!.templateId) }));
    expect(await screen.findByText('Ordered by AI from the evidence')).toBeTruthy();
    await waitFor(() => expect(v.get().templateId).toBe(reversed[0]));
    await waitFor(() => expect(headline()).toBe(written(reversed[0]).headline));
    expect(screen.getByText(/^Written by AI from Corner Salon’s website/)).toBeTruthy();
    expect(v.get().client.ideas?.[reversed[0]]?.by).toBe('ai');
  });

  test('signed out, See other ideas is locked and opens the sign-up; signed in, it lists the others in the AI order', async () => {
    ai.getAiMode.mockResolvedValue({ mode: 'full', model: true, tasks: ALL });
    const reversed = [...evidenceOrder()].reverse();
    const draftAi = vi.fn(async (feature: string) => ({ feature, source: feature === 'ranking' ? 'model' : 'fallback', order: reversed }));
    show(draftAi);
    await screen.findByText('Ordered by AI from the evidence');
    fireEvent.click(screen.getByRole('button', { name: 'See other ideas' }));
    expect(await screen.findByRole('dialog', { name: 'Your first AI solution is ready' })).toBeTruthy();
    cleanup();
    resetAi();
    show(draftAi, true);
    await screen.findByText('Ordered by AI from the evidence');
    await waitFor(() => expect(headline()).toBe(ideaCopyFor(templateById(reversed[0])!, 'Corner Salon').headline));
    fireEvent.click(screen.getByRole('button', { name: 'See other ideas' }));
    expect(screen.getAllByRole('menuitem').map(m => m.textContent)).toEqual(reversed.slice(1).map(id => templateById(id)!.name + templateById(id)!.tagline));
  });

  test('partial mode without the idea tasks: no AI call, the evidence order, the rule-based copy', async () => {
    ai.getAiMode.mockResolvedValue({ mode: 'partial', model: true, tasks: ['findings'] });
    const draftAi = vi.fn();
    show(draftAi);
    await waitFor(() => expect(ai.getAiMode).toHaveBeenCalled());
    await new Promise(r => setTimeout(r, 20));
    expect(draftAi).not.toHaveBeenCalled();
    expect(screen.queryByText('Ordered by AI from the evidence')).toBeNull();
    expect(screen.queryByText(/^Written by AI/)).toBeNull();
    expect(headline()).toBe(ideaCopyFor(templateById(evidenceOrder()[0])!, 'Corner Salon').headline);
  });

  test('a fallback answer (anonymous AI off, capped, invalid) shows the rule-based page', async () => {
    ai.getAiMode.mockResolvedValue({ mode: 'full', model: true, tasks: ALL });
    const draftAi = vi.fn(async (feature: string) => ({ feature, source: 'fallback', reason: 'anonymous', order: [], templateId: '', key: '', copy: undefined }));
    const v = show(draftAi);
    await waitFor(() => expect(draftAi).toHaveBeenCalledWith('ranking', undefined));
    await new Promise(r => setTimeout(r, 20));
    expect(screen.queryByText('Ordered by AI from the evidence')).toBeNull();
    expect(screen.queryByText(/^Written by AI/)).toBeNull();
    expect(v.get().templateId).toBe(evidenceOrder()[0]);
    expect(headline()).toBe(ideaCopyFor(templateById(evidenceOrder()[0])!, 'Corner Salon').headline);
  });
});
