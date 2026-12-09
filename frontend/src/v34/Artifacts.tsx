import { FileText } from 'lucide-react';
import { outcomeOf, resultMessage, storyFor, type Outcome, type PlaygroundData, type SandboxContext } from '@agentkit/domain';
import { Card, Quote } from './Demo';

/**
 * The business object each desk produces, drawn as the thing itself: the approved change, the record, the quote, the
 * result table or the draft. Everything shown comes from the sandbox run; the rules for whether there is a result live in
 * the domain (`artifacts.ts`). Without a run, the object is drawn empty and labelled as not run.
 */
export { outcomeOf, type Outcome };

/** `outcome`: the view in the outcome scene; the full conversation stays in the product. */
export function ArtifactView({ x, d, compact }: { x: SandboxContext; d?: PlaygroundData; compact?: boolean; outcome?: boolean }) {
  const { ran, node } = artifactOf(x, d);
  return <figure className={'af-wrap' + (ran ? ' ran' : ' prepared') + (compact ? ' compact' : '')} style={{ ['--hue' as string]: x.t.hue }}>
    <figcaption className="af-label">{ran ? 'Result from your session · sample data' : 'Prepared preview · not run'}</figcaption>
    {node}
  </figure>;
}

export function artifactOf(x: SandboxContext, d?: PlaygroundData): { ran: boolean; node: JSX.Element } {
  const hit = d?.kind === 'chat' ? resultMessage(d.chat.messages) : undefined;
  if (hit?.widget) {
    const w = hit.widget;
    return { ran: true, node: <div className="af af-desk">
      {hit.text && <p className="af-a">{hit.text}</p>}
      {w.type === 'quote' ? <Quote w={w}/> : <Card w={w} spent run={() => undefined}/>}
    </div> };
  }
  const story = storyFor(x.t, x.caps);
  return { ran: false, node: <div className="af af-empty"><header className="af-head"><FileText size={16} aria-hidden="true"/><strong>{story.artifact}</strong></header><p>{story.action}, and the {story.artifact.toLowerCase()} appears here.</p></div> };
}
