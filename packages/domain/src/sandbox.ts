import type { Template } from './catalogue';
import { act, startDemo, type DemoClient, type DemoContext, type Trace } from './conversation';
import { deskRule, desks } from './desks';

/**
 * The sandbox a template's demo runs in, and the business-rule checks the tests suite runs there. Every kit template is a
 * conversation (D26), so a check plays a desk's actions on fictional sample data and reads the verdict from the final state.
 */
export type SandboxContext = { t: Template; client: DemoClient; caps: string[]; approval: boolean; rules?: Record<string, number> };

export const failedStep = (t?: Trace) => t?.steps.find(s => s.status === 'failed');

export type SandboxCheck = { id: string; name: string; expected: string; actual: string; passed: boolean; trace?: Trace };

/** Runs each of the template's rule checks against the configured rules. */
export function sandboxChecks(x: SandboxContext): SandboxCheck[] {
  const desk = desks[x.t.id];
  if (!desk) return [];
  const c: DemoContext = { ...x, assistantName: 'Assistant' };
  const rule = deskRule(c);
  return desk.checks.map(check => {
    let s = startDemo(c);
    for (const a of check.actions) s = a.startsWith('text:') ? act(c, s, { text: a.slice(5) }) : act(c, s, { action: a, label: desk.labels[a] ?? a });
    const [passed, actual] = check.verdict(s, rule);
    return { id: 'sandbox-' + check.id, name: check.name, expected: check.expected(rule), actual, passed, trace: s.traces.at(-1) };
  });
}
