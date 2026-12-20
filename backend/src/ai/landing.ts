import { z } from 'zod';
import { ideaProblem, rulePoints, supportsTopic, topics, pointProblem, type IdeaCopy, type Point, type SiteFinding } from '@agentkit/domain';
import { systemPrompt as sys } from './voice';
import type { Task } from './tasks';

/**
 * The onboarding landing's two writing tasks. Both rewrite facts already checked elsewhere (website findings with verbatim
 * quotes, the template's own copy) into the landing's copy rules; neither may add a number the facts don't contain.
 */

const json = (o: unknown) => JSON.stringify(o, null, 1);
const copyRules = `Each item is one headline and one subtext. The headline is one plain sentence that sets up the story, with the business or its customer as the subject. Reading only the headlines must tell the whole story.
The subtext answers "what does that mean?" with a concrete example of who does what, and explains every new term from the headline.
Bold exactly one phrase per subtext: copy it character for character from the subtext into "bold". It is the phrase that carries the point.
No fragments, no "Label: value" lines, no lists of nouns. One idea per item. Words a 10-year-old knows, short sentences, active voice, present tense.
Never state customer behaviour as fact: use "can" or "may". No marketing claims (largest, leading, best, No. 1, trusted, award-winning, world-class, first).
Never use these words: free, full, all, seamless, leverage, empower, revolutionise, cutting-edge, game-changer, robust, streamline, effortless, magic.`;

/* ---------- What we understand about the client ---------- */

export type UnderstandingInput = { name: string; findings: SiteFinding[] };
const Para = z.object({ headline: z.string().trim().max(200), subtext: z.string().trim().max(600), bold: z.string().trim().min(1).max(300) });
const PointOut = Para.extend({ topic: z.enum(topics), finding: z.number().int().nonnegative() });
const PointsOut = z.object({ points: z.array(PointOut).length(4) }).transform(o => o.points);

export const understandingTask: Task<UnderstandingInput, Point[]> = {
  id: 'understanding', feature: 'website-interpretation', private: false, maxTokens: 1200,
  prompt: ({ name, findings }) => ({
    system: sys('understanding', `Rewrite verified facts about a business as exactly four points for its owner's agency. Use only the facts given; return an empty array if a topic lacks support. End sentences with punctuation.
Answer these questions in this order, one point each: 1. What do they sell? 2. Who buys it? Name each kind of buyer and what it means for them. 3. What happens when a customer uses it? 4. How do people buy it? Use topics offer, buyers, experience, purchase in order.
State the facts directly. Skip slogans, questions, disclaimers and editorial excerpts. A blog's readers are not evidence of who buys the service. Distinguish buyers from suppliers and buying from paying a claim. For services, an explicit consultation or contact step can explain how a prospect gets started.
Headline: at most 12 words. Subtext: one or two sentences, at most 35 words. Add a concrete detail supported by the same fact. Avoid repeating or extending the headline verbatim.
This page sells nothing: never mention AI, gaps, problems, opportunities, history, awards or size.
${copyRules}`, true),
    user: json({ business: name, facts: findings.map((f, i) => ({ id: i, title: f.title, text: f.text, quote: f.quote })) })
      + '\nShape: {"points":[{"topic":"offer","finding":0,"headline":"","subtext":"","bold":""}]}. "finding" is the id of the fact the point is written from.',
  }),
  schema: PointsOut as unknown as z.ZodType<Point[]>,
  repair: (out, { findings }) => out.flatMap(p => {
    const f = findings[p.finding];
    return f?.url ? [{ ...p, by: 'ai' as const, icon: f.icon, source: f.source, evidence: { url: f.url, excerpt: (f.quote || f.text).trim() } }] : [];
  }),
  check: (out, { name }) => {
    if (out.length !== 4 || out.some((p, i) => p.topic !== topics[i] || !supportsTopic(p.topic, p.evidence.excerpt))) return 'Provide four ordered points with supporting facts.';
    return out.map(p => pointProblem(p, name)).find(Boolean);
  },
  fallback: ({ name, findings }) => rulePoints(findings, name),
};

// Keep the reviewed capabilities, approvals, scene, counts and boundaries fixed.
export type IdeaInput = { name: string; solution: string; base: IdeaCopy; points: Pick<Point, 'headline' | 'subtext'>[] };
const IdeaOut = z.object({ problem: Para.extend({ finding: z.number().int().nonnegative() }), solution: Para });
export const ideaTask: Task<IdeaInput, IdeaCopy> = {
  id: 'idea', feature: 'idea-copy', private: false, maxTokens: 900,
  prompt: ({ name, solution, base, points }) => ({
    system: sys('idea', `Write only the problem and solution for this proposed tool. Keep the tool's powers and limits unchanged.
Use one cited website fact to explain a customer's possible difficulty and bold the possible business cost. Use may or can. Never assume current operations or losses.
Use the same terms to explain the solution and bold the outcome. No numbers. Headlines up to 12 words, subtexts up to 50 words and 3 sentences. End sentences with punctuation.
${copyRules}`, true),
    user: json({ name, solution, base, facts: points.map((p, finding) => ({ finding, ...p })) })
      + '\nShape: {"problem":{"finding":0,"headline":"","subtext":"","bold":""},"solution":{"headline":"","subtext":"","bold":""}}',
  }),
  schema: IdeaOut as unknown as z.ZodType<IdeaCopy>,
  repair: (out, { base }) => ({ ...base, problem: { ...out.problem, stat: base.problem.stat }, solution: out.solution }),
  check: (out, { name, points }) => {
    const i = (out.problem as typeof out.problem & { finding: number }).finding;
    if (!points[i]) return 'Cite a website fact.';
    if (!/\b(can|may)\b/i.test(out.problem.subtext)) return 'Express the possible cost conditionally.';
    const terms = (s: string) => s.toLowerCase().match(/[a-z]{4,}/g)?.filter(w => !['that', 'with', 'from', 'this', 'their', 'they', 'customer', 'customers', 'business', 'have', 'staff', 'what', 'when', 'need', 'help'].includes(w)) ?? [];
    const problem = terms(out.problem.headline + ' ' + out.problem.subtext);
    const solution = terms(out.solution.headline + ' ' + out.solution.subtext);
    if (!problem.some(w => solution.includes(w))) return 'Use the same terms in the problem and solution.';
    const fact = terms(points[i].headline + ' ' + points[i].subtext);
    if (!problem.some(w => fact.includes(w))) return 'Connect the problem to the cited website fact.';
    return ideaProblem(out, name);
  },
  fallback: ({ base }) => base,
};
