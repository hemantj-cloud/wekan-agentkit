import { expect, test } from 'vitest';
import { blankClient, capabilitiesFor, opportunityDescription, optionsFor } from '../src';

function servicing(note: string, disabled: string[] = []) {
  const client = { ...blankClient(), name: 'Example Agency', note };
  const match = optionsFor(client).options[0];
  expect(match.template.id).toBe('servicing-desk');
  const caps = capabilitiesFor(match.template, client).filter(id => !disabled.includes(id));
  return opportunityDescription(client.name, match.template, caps, match.reasons);
}

test('the same desk describes different work based on the client evidence', () => {
  const renewal = servicing('Review home insurance renewals for private account 123.');
  expect(renewal).toContain('For Example Agency,');
  expect(renewal).toContain('home insurance policy');
  expect(renewal).toContain('premium increase at renewal');
  expect(renewal).not.toContain('123');
  const change = servicing('Auto insurance policy changes');
  expect(change).toContain('auto insurance policy');
  expect(change).toContain('prepare the endorsement and draft a reply');
  expect(change).toContain('A licensed agent must approve');
});

test('disabled features stay out of the opportunity description', () => {
  const description = servicing('Insurance agency handling renewals', ['messages', 'renewals']);
  expect(description).not.toMatch(/reply|renewal/);
  expect(description).toContain('prepare the endorsement');
});
