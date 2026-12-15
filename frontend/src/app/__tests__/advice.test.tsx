// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { blankClient, templateById } from '@agentkit/domain';
import { Ask } from '../../v34/Opportunity';

const demoAi = vi.hoisted(() => vi.fn());
vi.mock('../../api/ai', () => ({ demoAi }));
vi.mock('../../v34/Ai', () => ({ useAiFeature: () => true }));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

function ask(question: string) {
  HTMLElement.prototype.scrollIntoView = vi.fn();
  render(<Ask client={blankClient()} t={templateById('quote-desk')!} caps={[]} toggleCap={vi.fn()}
    alternatives={[]} value="" onAsked={vi.fn()} onEconomics={vi.fn()}/>);
  fireEvent.change(screen.getByLabelText('Ask about this solution'), { target: { value: question } });
  fireEvent.click(screen.getByRole('button', { name: 'Ask' }));
}

test('the draft response and its figures stay in the browser', async () => {
  demoAi.mockResolvedValue({ source: 'model', answer: 'Confirm this with the client.' });
  const question = 'Does it work offline?';
  ask(question);
  expect(demoAi).toHaveBeenCalledWith('ask', { question, templateId: 'quote-desk', caps: [] });
  expect(await screen.findByText('Confirm this with the client.')).toBeTruthy();
});

test('keeps the domain explanation and economics link together', () => {
  ask('How much does it cost?');
  expect(screen.getByRole('button', { name: /Open the economics/ })).toBeTruthy();
  expect(demoAi).not.toHaveBeenCalled();
});
