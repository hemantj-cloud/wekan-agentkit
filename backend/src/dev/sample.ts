import type { FastifyInstance } from 'fastify';
import { blankClient, blankDraft, type Draft, type SiteRead } from '@agentkit/domain';
import type { Db } from '../db/client';
import { onboardingDrafts } from '../db/schema';
import { ensureSession } from '../auth/session';
import { getOrCreateDraft, sessionScope } from '../services/onboarding';

/*
 * Local development only: the labelled sample business behind onboarding's “Try a sample client”. Registered by src/index.ts
 * when NODE_ENV=development, never by the Vercel entry, so production has neither the route nor this data. Fictional, on the
 * reserved `.example` domain, and never saved as a client (saveOnboarding opens New project for a sample draft instead).
 */
export const SAMPLE_HOST = 'sample-business.example';
export const SAMPLE_NAME = 'Sample business';
const source = 'Illustrative summary';

export const sampleRead = (): SiteRead => ({
  status: 'read', url: 'https://' + SAMPLE_HOST + '/', at: new Date().toISOString(),
  prepared: 'Illustrative sample business, prepared for local development. Not a real company and not a live read.',
  siteName: SAMPLE_NAME, title: 'Sample business: medical-surgical supplies for care providers',
  description: 'Medical supplies, clinical programs and supply chain services for hospitals, health systems, physician offices and post-acute care.',
  headings: ['Shop medical-surgical products', 'Supply chain services', 'Contract pricing for health systems', 'Product catalogue and spec sheets', 'Careers'],
  excerpt: 'We supply medical products. We serve hospitals and clinics. Hospitals can order by phone. Browse the product catalogue by category, check stock levels and download product specifications. Account teams build quotes for health systems from their contract price lists. Purchase orders and approvals are managed through each customer account.',
  findings: [
    { icon: 'business', title: 'What the business does', text: 'Medical supplies, clinical programs and supply chain services for hospitals, health systems, physician offices and post-acute care.', source },
    { icon: 'catalogue', title: 'A large catalogue with stock to check', text: 'Customers browse products by category, check stock levels and download product specifications.', source },
    { icon: 'quote', title: 'Prices come from contracts', text: 'Account teams build quotes for health systems from their contract price lists.', source },
  ],
});

/** Replaces the session's open onboarding draft with the sample business, already read, at What we found. */
export async function startSample(db: Db, scope: ReturnType<typeof sessionScope>): Promise<Draft> {
  const current = await getOrCreateDraft(db, scope);
  const draft: Draft = { ...blankDraft(), startedAt: current.startedAt, activeMs: current.activeMs, stage: 'extra',
    client: { ...blankClient(), name: SAMPLE_NAME, website: SAMPLE_HOST, sample: true, site: sampleRead() } };
  await db.update(onboardingDrafts).set({ stage: draft.stage, data: draft, updatedAt: new Date() }).where(scope.where);
  return draft;
}

export function sampleRoutes(app: FastifyInstance, db: Db) {
  app.post('/api/onboarding/sample', async (req, reply) => {
    const session = await ensureSession(db, req, reply, false);
    return { draft: await startSample(db, sessionScope(session)) };
  });
}
