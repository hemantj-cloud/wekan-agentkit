import { isOn, type Template } from './catalogue';
import type { DemoClient } from './conversation';
import { desks } from './desks';
import type { PlaygroundData } from './playground';
import { storyFor } from './story';

/**
 * Each template's success scenario: the business context it opens in, what it needs to know, the steps a person usually
 * takes, the alternatives it supports and the artifact it ends with. A scenario holds one or more journeys, each with its
 * own finish line read from the validated sandbox state: a confirmed booking, a cancelled appointment, a raised ticket, an
 * approved batch. The scenario is complete as soon as any finish line is reached, however few or many messages it took —
 * never from a message count, a single prompt or keywords. The steps are guidance only; they never gate completion.
 * Undoing a result (a booking that was never confirmed, an emptied cart, a new run) is reassessed on every change.
 */

export type Milestone = { id: string; label: string; done: boolean };
/** A journey's finish line: creating, completing or closing something in the sandbox. */
export type FinishLine = { id: string; label: string; reached: boolean };
export type JourneyScenario = {
  /** The situation the experience opens in. */
  context: string;
  /** The information the solution needs before it can finish. */
  requires: string[];
  /** Alternative paths and edge cases it handles without leaving the scenario. */
  alternatives: string[];
  /** The business artifact the scenario ends with. */
  artifact: string;
  /** The steps a person usually takes: guidance, never a gate. */
  steps: Milestone[];
  /** The journeys' finish lines; the first is the main one. */
  finish: FinishLine[];
  complete: boolean;
  /** The finish line reached, if any. */
  reached?: FinishLine;
  /** The first step not yet done, for a quiet hint. */
  next?: Milestone;
};

type Ctx = { t: Template; caps: string[]; client?: Pick<DemoClient, 'kind'> };

const finish = (s: Omit<JourneyScenario, 'complete' | 'next' | 'reached'>): JourneyScenario => {
  const reached = s.finish.find(f => f.reached);
  return { ...s, complete: Boolean(reached), reached, next: s.steps.find(m => !m.done) };
};

/** The steps a session has taken. Every kit playground is a conversation, whose own messages and memory are the record. */
export type SessionLog = { initial?: string; events: { kind: string; input?: string }[] };
/** Kept for the screens' state updates; a conversation needs no extra log. */
export const track = (_prev: PlaygroundData, next: PlaygroundData): PlaygroundData => next;

/**
 * A desk's finish lines are memory flags that only a successful turn sets: a confirmed approval card (the change patch), or a
 * read that returned its result. A failed turn commits nothing, a pending approval is not a finish, and a rejected one
 * leaves the flag unset.
 */
export function scenarioOf(x: Ctx, d?: PlaygroundData): JourneyScenario {
  const { t, caps } = x;
  const desk = desks[t.id];
  if (!desk || d?.kind !== 'chat') return finish({ context: '', requires: [], alternatives: [], artifact: '', steps: [], finish: [] });
  const mem = d.chat.memory;
  const on = (c: string) => isOn(t, caps, c);
  const story = storyFor(t, caps);
  const lines = desk.finish(on);
  return finish({
    context: story.trigger,
    requires: [story.action],
    alternatives: desk.checks.map(c => c.name),
    artifact: story.artifact,
    steps: desk.steps.map(s => ({ id: s.id, label: s.label, done: Boolean(mem[s.flag]) })),
    finish: lines.map(l => ({ id: l.id, label: l.label, reached: Boolean(mem[l.flag]) })),
  });
}
