import { useState } from 'react';
import { baseFacts, kindOf, type Draft, type DraftStage, type Kind } from '@agentkit/domain';
import { api } from '../api/client';
import { whenSaved } from '../api/onboarding';

/*
 * Local development only (v39 §3): “Fill demo data” and “Try a sample client” in the onboarding top bar. Onboarding loads this
 * module behind `import.meta.env.DEV`, so production builds contain neither the buttons nor this sample text. Everything here
 * is fictional; the sample client is the server's labelled sample business (backend/src/dev/sample.ts), which saves nothing.
 */
const notes: Record<Kind, string> = {
  insurance: 'Sample data: enquiries arrive through callbacks, and advisors ask the same qualifying questions on every call.',
  legal: 'Sample data: most new enquiries arrive through the website form, and a lawyer reads each one before anyone replies.',
  saas: 'Sample data: customers ask support where to find things in the product, and the same answers go out every day.',
  supplier: 'Sample data: account reps wait on the supply team to confirm stock before they can answer a customer, and quotes are built by hand from price lists.',
  professional: 'Sample data: the team spends mornings answering the same client questions by email before the real work starts.',
  organization: 'Sample data: staff answer the same questions from members by phone and email, and requests wait in a shared inbox.',
  general: 'Sample data: the owner says enquiries pile up in the inbox, and the same questions get answered by hand every day.',
};
const sampleAgency = 'Alder Studio';

export type SampleFill = { note?: string; agency?: string; n: number };

export default function SampleTools({ draft, stage, replace, go, fill }: { draft: Draft; stage: DraftStage; replace: (d: Draft) => void; go: (s: DraftStage, o?: { replace?: boolean }) => void; fill: (f: Omit<SampleFill, 'n'>) => void }) {
  const [error, setError] = useState('');
  const canFill = stage === 'extra' || stage === 'save';
  async function trySample() {
    setError('');
    try {
      await whenSaved();
      const { draft: sample } = await api<{ draft: Draft }>('/onboarding/sample', { method: 'POST' });
      replace(sample);
      go('extra', { replace: true });
    } catch { setError('Sample client unavailable'); }
  }
  return <div className="ob-dev" role="group" aria-label="Local development: sample data">
    <button type="button" className="btn-link sm" disabled={!canFill}
      onClick={() => fill(stage === 'save' ? { agency: sampleAgency } : { note: notes[kindOf(baseFacts(draft.client))] })}>Fill demo data</button>
    <button type="button" className="btn-link sm" onClick={trySample}>Try a sample client</button>
    {error && <span className="field-error" role="alert">{error}</span>}
  </div>;
}
