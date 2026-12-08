import { describe, expect, test } from 'vitest';
import { discardUpdate, fingerprint, liveRelease, templateById } from '../src';
import { testWorkspace } from './fixtures';

describe('Update solution (M39)', () => {
  test('discarding an update restores the live configuration and leaves the live release untouched', () => {
    const s = testWorkspace();
    const w = s.work.find(x => liveRelease(x))!;
    const live = structuredClone(liveRelease(w)!);
    w.updating = { at: new Date().toISOString(), from: live.version };
    const t = templateById(w.templateId)!;
    const optional = t.capabilities.find(c => !c.core)!.id;
    w.config.capabilities = w.config.capabilities.includes(optional) ? w.config.capabilities.filter(x => x !== optional) : [...w.config.capabilities, optional];
    w.config.assistantName = 'Changed';
    expect(fingerprint(w)).not.toBe(live.fingerprint);
    expect(discardUpdate(w)).toBe(true);
    expect(w.updating).toBeUndefined();
    expect(fingerprint(w)).toBe(live.fingerprint);
    expect(liveRelease(w)).toEqual(live);
  });

  test('nothing live: nothing to discard', () => {
    const s = testWorkspace();
    const w = s.work.find(x => !liveRelease(x))!;
    expect(discardUpdate(w)).toBe(false);
  });
});
