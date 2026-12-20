import { describe, expect, test } from 'vitest';
import { allowedStage, blankDraft, DraftSchema, PutDraftRequest } from '../src';

describe('allowedStage', () => {
  test('client is always allowed; reading needs only a valid website (v34: the name is inferred)', () => {
    const d = blankDraft();
    expect(allowedStage(d, 'client')).toBe(true);
    expect(allowedStage(d, 'reading')).toBe(false);
    d.client.website = 'acme.com';
    expect(allowedStage(d, 'reading')).toBe(true);
    expect(allowedStage(d, 'extra')).toBe(false);
  });
  test('understanding needs a read and a name; save needs a kept opportunity', () => {
    const d = blankDraft();
    d.client.website = 'acme.com';
    d.client.site = { status: 'failed', at: new Date().toISOString() };
    expect(allowedStage(d, 'extra')).toBe(false);
    d.client.name = 'Acme';
    expect(allowedStage(d, 'opportunities')).toBe(false);
    expect(allowedStage(d, 'save')).toBe(false);
    d.templateId = 'operations-desk';
    d.client.site = { status: 'read', at: '', excerpt: 'We sell tools. We serve clinics. Clinics can check stock levels. Clinics order by phone.' };
    expect(allowedStage(d, 'save')).toBe(true);
  });
});

describe('schemas', () => {
  test('a blank draft is valid', () => {
    expect(DraftSchema.safeParse(blankDraft()).success).toBe(true);
  });
  test('oversized fields and bad stages are rejected', () => {
    const d = blankDraft();
    expect(DraftSchema.safeParse({ ...d, client: { ...d.client, name: 'x'.repeat(121) } }).success).toBe(false);
    expect(DraftSchema.safeParse({ ...d, stage: 'admin' }).success).toBe(false);
    // A tab still on a v18 stage is mapped forward, not refused.
    expect(DraftSchema.parse({ ...d, stage: 'economics' }).stage).toBe('save');
    expect(PutDraftRequest.safeParse({ draft: d, activeMsDelta: 120_000 }).success).toBe(false);
  });
});
