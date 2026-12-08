import { afterEach, expect, test } from 'vitest';
import { env, resetEnvForTests } from '../src/config/env';
import { isPreview } from '../src/ai/service';
import { testEnv } from './helpers';

const saved = { ...process.env };
afterEach(() => { process.env = { ...saved }; resetEnvForTests(); });
const base = { DATABASE_URL: 'postgres://u:p@h/agentkit_test', SESSION_SECRET: 'x'.repeat(40), GOOGLE_CLIENT_ID: 'a', GOOGLE_CLIENT_SECRET: 'b', GOOGLE_REDIRECT_URI: 'http://localhost/cb', PUBLIC_APP_URL: 'http://localhost' };

test('production refuses the model before sign-in until the evaluation has passed (Q-V3, D24)', () => {
  process.env = { ...base, NODE_ENV: 'production', VERCEL_ENV: 'production', AI_ANON_ENABLED: '1' } as NodeJS.ProcessEnv;
  resetEnvForTests();
  expect(() => env()).toThrow(/AI_EVAL_PASSED/);
  process.env.AI_EVAL_PASSED = '1'; resetEnvForTests();
  expect(env().AI_ANON_ENABLED).toBe('1');
  // A preview deployment may switch it on for the CEO preview.
  process.env = { ...base, NODE_ENV: 'production', VERCEL_ENV: 'preview', AI_ANON_ENABLED: '1' } as NodeJS.ProcessEnv; resetEnvForTests();
  expect(env().AI_ANON_ENABLED).toBe('1');
});

test('preview mode only for listed accounts; unset means nobody', () => {
  expect(isPreview(testEnv(), 'pablo@wekan.dev')).toBe(false);
  expect(isPreview({ ...testEnv(), PREVIEW_EMAILS: 'Pablo@wekan.dev' }, 'pablo@WEKAN.dev')).toBe(true);
  expect(isPreview({ ...testEnv(), PREVIEW_EMAILS: 'pablo@wekan.dev' }, 'other@wekan.dev')).toBe(false);
  expect(isPreview({ ...testEnv(), PREVIEW_EMAILS: 'pablo@wekan.dev' }, undefined)).toBe(false);
});
