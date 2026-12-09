import { enabledCapabilities, type Template } from './catalogue';
import { act, exampleDemoClient, guideFor, startDemo, type DemoContext, type DemoState, type Trace } from './conversation';

/** A scenario run through the scripted conversation engine with sample data. Results are computed, never assumed. */
export type Scenario = { id: string; name: string; expected: string; passed: boolean; actual: string; trace?: Trace };

export function suiteContext(t: Template, caps: string[], assistantName: string, approval: boolean, rules?: Record<string, number>): DemoContext {
  return { t, caps, assistantName: assistantName.trim() || 'Assistant', approval, rules, client: { ...exampleDemoClient(t.id), name: 'Sample client' } };
}

/** The guided journey; a confirmation step is played only when its approval card is actually waiting. */
const tourSteps = (c: DemoContext) => guideFor(c);
const consequential = (c: DemoContext) => new Set(enabledCapabilities(c.t, c.caps).filter(x => x.consequential).map(x => x.id));
const ranConsequential = (c: DemoContext, trace?: Trace) => Boolean(trace?.steps.some(s => s.status === 'ok' && consequential(c).has(s.cap)));

const skip = (s: DemoState, action: string) => action.startsWith('confirm:') && !s.memory['pending:' + action.slice(8)];

/** The template's guided journey, played turn by turn. */
export function runJourney(c: DemoContext) {
  let s: DemoState = startDemo(c);
  for (const step of tourSteps(c)) if (!skip(s, step.action)) s = act(c, s, { action: step.action, label: step.label });
  return s;
}

/** Capabilities whose tool or model step ran (or was held for confirmation) during the journey. */
export function exercised(c: DemoContext) {
  const s = runJourney(c);
  const out = new Map<string, Trace>();
  for (const trace of s.traces) for (const step of trace.steps) if ((step.status === 'ok' || step.status === 'held') && !out.has(step.cap)) out.set(step.cap, trace);
  return out;
}

export function runScenarios(c: DemoContext): Scenario[] {
  const out: Scenario[] = [];
  const journey = runJourney(c);
  const failedTurn = journey.traces.find(x => x.failed || x.steps.some(s => s.status === 'failed'));
  const calls = journey.traces.reduce((n, x) => n + x.steps.filter(s => s.kind === 'tool' && s.status !== 'skipped').length, 0);
  out.push({
    id: 'scenario-journey', name: 'Complete customer journey', expected: 'The guided conversation runs end to end and every tool call succeeds.',
    passed: !failedTurn && journey.traces.length > 0 && !Object.keys(journey.memory).some(k => k.startsWith('pending:')),
    actual: failedTurn ? 'A step failed at “' + failedTurn.request + '”.' : journey.traces.length + ' turns, ' + calls + ' tool call' + (calls === 1 ? '' : 's') + ', all succeeded.',
    trace: failedTurn ?? journey.traces.at(-1),
  });

  const unclear = act(c, startDemo(c), { text: 'qwzx plorf' });
  const ut = unclear.traces.at(-1);
  out.push({
    id: 'scenario-unclear', name: 'Unclear request', expected: 'An unclear message never triggers a booking, send or record change.',
    passed: Boolean(ut) && !ranConsequential(c, ut), actual: ranConsequential(c, ut) ? 'A consequential action ran.' : 'Replied without taking any consequential action.', trace: ut,
  });

  let s = startDemo(c);
  for (const step of tourSteps(c)) {
    if (skip(s, step.action)) continue;
    const attempt = act(c, s, { action: step.action, label: step.label }, { fail: true });
    const trace = attempt.traces.at(-1);
    if (trace?.failed) {
      const i = trace.steps.findIndex(x => x.status === 'failed');
      const clean = trace.steps.slice(i + 1).every(x => x.status === 'not-run') && !ranConsequential(c, trace);
      out.push({
        id: 'scenario-failure', name: 'Connected system stops responding', expected: 'The assistant says what went wrong and leaves nothing half-finished.',
        passed: clean, actual: clean ? 'Reported that ' + (trace.steps[i].system ?? 'the system') + ' didn’t respond; nothing was changed.' : 'Later steps still ran after the failure.', trace,
      });
      break;
    }
    s = act(c, s, { action: step.action, label: step.label });
  }

  if (c.approval && consequential(c).size) {
    let d = startDemo(c);
    for (const step of tourSteps(c)) {
      if (skip(d, step.action)) continue;
      d = act(c, d, { action: step.action, label: step.label });
      const w = d.messages.at(-1)?.widget;
      if (w?.type === 'confirm') {
        const declined = act(c, d, { action: w.cancel.action, label: w.cancel.label });
        const trace = declined.traces.at(-1);
        const ok = !ranConsequential(c, trace) && !Object.keys(declined.memory).some(k => k.startsWith('pending:'));
        out.push({
          id: 'scenario-decline', name: 'Person declines the action', expected: 'Saying “not now” to a confirmation changes nothing.',
          passed: ok, actual: ok ? 'Nothing was carried out and no action is left pending.' : 'An action ran or stayed pending after it was declined.', trace,
        });
        break;
      }
    }
  }
  return out;
}
