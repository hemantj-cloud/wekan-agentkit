import { describe, expect, test } from 'vitest';
import { allowedStage, blankDraft, DraftSchema, PutDraftRequest } from '../src';

describe('allowedStage', () => {
  test('client is always allowed; reading needs a name and a valid website', () => {
    const d = blankDraft();
    expect(allowedStage(d, 'client')).toBe(true);
    expect(allowedStage(d, 'reading')).toBe(false);
    d.client.name = 'Acme'; d.client.website = 'acme.com';
    expect(allowedStage(d, 'reading')).toBe(true);
    expect(allowedStage(d, 'questions')).toBe(false);
  });
  test('preview and economics need a chosen template after a site read', () => {
    const d = blankDraft();
    d.client.name = 'Acme'; d.client.website = 'acme.com';
    d.client.site = { status: 'failed', at: new Date().toISOString() };
    expect(allowedStage(d, 'opportunities')).toBe(true);
    expect(allowedStage(d, 'preview')).toBe(false);
    d.templateId = 'leads';
    expect(allowedStage(d, 'economics')).toBe(true);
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
    expect(PutDraftRequest.safeParse({ draft: d, activeMsDelta: 120_000 }).success).toBe(false);
  });
});
