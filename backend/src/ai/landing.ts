import { z } from 'zod';
import { ideaProblem, pointOf, pointProblem, type IdeaCopy, type Point, type SiteFinding } from '@agentkit/domain';
import { systemPrompt as sys } from './voice';
import type { Task } from './tasks';

/**
 * The onboarding landing's two writing tasks. Both rewrite facts already checked elsewhere (website findings with verbatim
 * quotes, the template's own copy) into the landing's copy rules; neither may add a number the facts don't contain.
 */

const json = (o: unknown) => JSON.stringify(o, null, 1);
const numbers = (text: string) => text.match(/\d+(?:[.,]\d+)?/g) ?? [];
/** A number in the output that none of the facts contain. */
const newNumber = (out: string, facts: string) => numbers(out).find(n => !facts.includes(n));

const copyRules = `Each item is one headline and one subtext. The headline is one plain sentence that sets up the story, with the business or its customer as the subject. Reading only the headlines must tell the whole story.
The subtext answers "what does that mean?" with a concrete example of who does what, and explains every new term from the headline.
Bold exactly one phrase per subtext: copy it character for character from the subtext into "bold". It is the phrase that carries the point.
No fragments, no "Label: value" lines, no lists of nouns. One idea per item. Words a 10-year-old knows, short sentences, active voice, present tense.
Never state customer behaviour as fact: use "can" or "may". No marketing claims (largest, leading, best, No. 1, trusted, award-winning, world-class, first).
Never use these words: free, full, all, seamless, leverage, empower, revolutionise, cutting-edge, game-changer, robust, streamline, effortless, magic.`;

/* ---------- What we understand about the client ---------- */

export type UnderstandingInput = { name: string; findings: Pick<SiteFinding, 'title' | 'text' | 'quote' | 'icon' | 'source' | 'by'>[] };
const PointOut = z.object({ finding: z.number().int().nonnegative(), headline: z.string().trim().min(3).max(200), subtext: z.string().trim().min(3).max(400), bold: z.string().trim().max(300).optional() });
const PointsOut = z.object({ points: z.array(z.unknown()).max(8) }).transform(o => o.points.flatMap(p => { const r = PointOut.safeParse(p); return r.success ? [r.data] : []; }));
type RawPoint = z.infer<typeof PointOut>;

export const understandingTask: Task<UnderstandingInput, Point[]> = {
  id: 'understanding', feature: 'website-interpretation', private: false, maxTokens: 1200,
  prompt: ({ name, findings }) => ({
    system: sys('understanding', `Rewrite verified facts about a business as one to five points for its owner's agency. Use only the facts given; skip a point the facts don't clearly answer.
Answer these questions in this order, one point each: 1. What do they sell? 2. Who buys it? Name each kind of buyer and what it means for them. 3. What happens when a customer uses it? 4. How do people buy it? 5. What keeps customers coming back (renewals, repeat orders, support)?
Headline: at most 12 words. Subtext: one or two sentences, at most 35 words.
This page sells nothing: never mention AI, gaps, problems, opportunities, history, awards or size.
${copyRules}`, true),
    user: json({ business: name, facts: findings.map((f, i) => ({ id: i, title: f.title, text: f.text, quote: f.quote })) })
      + '\nShape: {"points":[{"finding":0,"headline":"","subtext":"","bold":""}]}. "finding" is the id of the fact the point is written from.',
  }),
  schema: PointsOut as unknown as z.ZodType<Point[]>,
  repair: (out, { name, findings }) => (out as unknown as RawPoint[]).flatMap(p => {
    const f = findings[p.finding];
    if (!f) return [];
    const point: Point = { icon: f.icon, headline: p.headline, subtext: p.subtext, bold: p.bold || undefined, source: f.source, by: 'ai', finding: p.finding };
    if (pointProblem(point, name) || newNumber(p.headline + ' ' + p.subtext, [f.title, f.text, f.quote, name].join(' '))) return [];
    return [point];
  }).slice(0, 5),
  check: out => out.length ? undefined : 'No point passed the copy rules. Keep headlines to 12 words, subtexts to 35 words, and copy the bold phrase from the subtext.',
  fallback: ({ name, findings }) => findings.map((f, i) => ({ ...pointOf(f as SiteFinding, name), finding: i })),
};

/* ---------- The idea page ---------- */

export type IdeaInput = { name: string; solution: string; base: IdeaCopy; points: Pick<Point, 'headline' | 'subtext'>[] };
const Para = z.object({ headline: z.string().trim().max(200), subtext: z.string().trim().max(600), bold: z.string().trim().max(300).optional() });
const IdeaOut = z.object({
  headline: z.string().trim().max(200), description: z.string().trim().max(600), problem: Para, solution: Para,
  steps: z.array(z.object({ actor: z.string().trim().max(40), kind: z.enum(['customer', 'ai', 'staff']), text: z.string().trim().max(300) })).max(6),
  beforeAfter: z.array(z.object({ label: z.string().trim().max(80), before: z.string().trim().max(80), after: z.string().trim().max(40) })).max(5),
  does: z.array(z.string().trim().max(120)).max(4), doesnt: z.array(z.string().trim().max(120)).max(4),
});

export const ideaTask: Task<IdeaInput, IdeaCopy> = {
  id: 'idea', feature: 'idea-copy', private: false, maxTokens: 1800,
  prompt: ({ name, solution, base, points }) => ({
    system: sys('idea', `Write the landing page for one AI solution an agency could sell to a client business. The solution is fixed: keep what it does, who uses it, its approvals and its limits exactly as in "solution". Use the client's facts to make the problem and the scene concrete for this client, but never invent a fact about them.
Hero headline: "${'An ' + base.aiType + ' that'}" then the result, at most 10 words. Description: two or three short sentences.
Problem: what goes wrong today and why it costs the client, from the customer's side where the facts allow. Solution: what changes, using the same words as the problem; add one sentence on a limit only if it matters. Problem and solution subtexts: up to 3 sentences, at most 50 words.
Steps: 4 or 5, each naming who acts (actor, at most 3 words; kind customer, ai or staff) in one real scene.
Before and after: 3 or 4 rows; each "after" is 3 words or fewer. Only numbers that appear in the solution or the facts.
Does and doesn't: exactly 3 each. "Doesn't" must cover advice, prices or money, and replacing people.
${copyRules}`, true),
    user: json({ client: name, solution: { name: solution, ...base, problem: { ...base.problem, stat: undefined } }, facts: points })
      + '\nShape: {"headline":"","description":"","problem":{"headline":"","subtext":"","bold":""},"solution":{"headline":"","subtext":"","bold":""},"steps":[{"actor":"","kind":"staff","text":""}],"beforeAfter":[{"label":"","before":"","after":""}],"does":["","",""],"doesnt":["","",""]}',
  }),
  schema: IdeaOut as unknown as z.ZodType<IdeaCopy>,
  repair: (out, { base }) => {
    const counted = (r: { label: string; before: string; after: string }) => base.beforeAfter.some(b => !b.isEstimate && b.before === r.before && b.after === r.after);
    return {
      ...out, aiType: base.aiType,
      problem: { ...out.problem, bold: out.problem.bold || undefined, ...(base.problem.stat ? { stat: base.problem.stat } : {}) },
      solution: { ...out.solution, bold: out.solution.bold || undefined },
      beforeAfter: out.beforeAfter.map(r => ({ label: r.label, before: r.before, after: r.after, isEstimate: !counted(r) })),
    };
  },
  check: (out, { name, base, points }) => {
    const problem = ideaProblem(out, name);
    if (problem) return problem;
    const { stat: _stat, ...rest } = out.problem;
    const facts = JSON.stringify({ ...base, problem: { ...base.problem, stat: undefined } }) + JSON.stringify(points) + name;
    const n = newNumber(JSON.stringify({ ...out, problem: rest }), facts);
    if (n) return `the number ${n} isn’t in the facts`;
  },
  fallback: ({ base }) => base,
};
