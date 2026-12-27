import type { Template } from './catalogue';
import { evidenceFor, findingsFor, type FindingIcon, type SiteFinding } from './discovery';
import { baseFacts, intakeExcerpts, intakeSummary, type Client } from './model';

/**
 * The onboarding landing (client website → what we understand → the idea → sign-up). Content types, the copy rules every
 * generated line must pass, and the rule-based copy each kit template falls back to when no model writes it.
 */

export type AiType = 'AI assistant' | 'AI agent' | 'AI workflow';
/** One thing we understood about the client: a headline sentence, then what it means, with one phrase in bold. */
export const copyVersion = 'v4';
export const topics = ['offer', 'buyers', 'experience', 'purchase'] as const;
export type Topic = typeof topics[number];
export type CopyEvidence = { url: string; excerpt: string };
export type Point = Para & { topic: Topic; evidence: CopyEvidence; icon: FindingIcon; source?: string; by?: SiteFinding['by']; finding: number };
export const cases = ['restricted', 'unavailable', 'human'] as const;
export type WhatIf = { category: typeof cases[number]; question: string; answer: string; bold: string };
export type ActorKind = 'customer' | 'ai' | 'staff';
export type IdeaStep = { actor: string; kind: ActorKind; text: string };
export type BeforeAfterRow = { label: string; before: string; after: string; count: ActorKind };
/** A published figure with its source and year. Only from `stats` below, never from a model. */
export type Stat = { value: string; text: string; source: string };
export type Para = { headline: string; subtext: string; bold: string };
export type IdeaCopy = {
  aiType: AiType; headline: string; description: string;
  problem: Para & { stat?: Stat }; solution: Para;
  evidence?: CopyEvidence; whatIf: WhatIf[]; steps: IdeaStep[]; beforeAfter: BeforeAfterRow[]; does: string[]; doesnt: string[];
};

export const BANNED_WORDS = ['free', 'full', 'all', 'seamless', 'seamlessly', 'leverage', 'empower', 'revolutionise', 'revolutionize', 'cutting-edge', 'game-changer', 'robust', 'streamline', 'effortless', 'effortlessly', 'magic'];
const MARKETING = /\b(largest|leading|best|no\.\s?1|number one|trusted|award-winning|world-class|first-ever|the first|our first)\b/i;
const BANNED = new RegExp('\\b(' + BANNED_WORDS.map(w => w.replace(/-/g, '\\-')).join('|') + ')\\b', 'i');
/** Words the understanding page never uses: it describes the business and sells nothing. */
const SELLING = /\b(AI|gaps?|problems?|opportunit(y|ies)|awards?|history|founded|since \d{4}|largest|biggest|size|employees|years of|established|million|thousands|nationwide)\b/i;

export const wordsIn = (text: string, _name?: string) => text.match(/[\p{L}\p{N}]+(?:[’'.-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
export const sentencesIn = (text: string) => text.trim().split(/[.!?][”"]?\s+/).length;

/** Why a line breaks the copy rules, or nothing. */
export function copyProblem(text: string, opts: { maxWords: number; maxSentences?: number; name?: string; selling?: boolean }) {
  const t = text.trim();
  if (!t) return 'empty line';
  const banned = t.match(BANNED);
  if (banned) return `banned word "${banned[0]}"`;
  const claim = t.match(MARKETING);
  if (claim) return `marketing claim "${claim[0]}"`;
  if (opts.selling) { const s = t.match(SELLING); if (s) return `the understanding page doesn’t mention "${s[0]}"`; }
  if (wordsIn(t, opts.name) > opts.maxWords) return `more than ${opts.maxWords} words: "${t.slice(0, 60)}"`;
  if (/:(?!\d\d)|[*_]|[.!?]{2,}/.test(t)) return 'Use plain sentences without labels.';
  if (opts.maxSentences && (!/[.!?][”"]?$/.test(t) || wordsIn(t) < 3)) return 'Write a complete sentence with end punctuation.';
  if (opts.maxSentences && sentencesIn(t) > opts.maxSentences) return `more than ${opts.maxSentences} sentences`;
}

/** A bold phrase must be one phrase from the subtext, not the whole of it. */
export function boldProblem(p: Pick<Para, 'subtext' | 'bold'>) {
  const b = p.bold?.trim();
  if (!b || !wordsIn(b) || /^(?:the|a|an|and|is|it|to|of)$/i.test(b) || b !== p.bold || p.subtext.split(b).length !== 2 ||
    b === p.subtext.replace(/[.!?]$/, '') || b === p.subtext || /[.!?]\s/.test(b)) return 'Choose one unique bold phrase within the sentence.';
  const at = p.subtext.indexOf(b);
  if (/[\p{L}\d]/u.test(p.subtext[at - 1] ?? '') || /[\p{L}\d]/u.test(p.subtext[at + b.length] ?? '')) return 'Choose whole words for the bold phrase.';
}

// Bind each figure to its unit as well as its cited passage.
const figures = (text: string): string[] => text.match(/[$£€₹]?\d+(?:[.,]\d+)*(?:%|×|[km]\b)?/gi) ?? [];
export function evidenceProblem(text: string, evidence?: CopyEvidence) {
  if (!evidence?.excerpt.trim() || !/^https?:\/\/[^\s/]+/i.test(evidence.url)) return 'Missing website evidence.';
  for (const n of figures(text)) {
    if (!figures(evidence.excerpt).includes(n)) return 'A number is missing from this source.';
    const unit = text.split(n)[1]?.match(/^\s+([\p{L}]+)/u)?.[1];
    if (unit && !evidence.excerpt.toLowerCase().includes(n.toLowerCase() + ' ' + unit.toLowerCase())) return 'The number and its unit must match the source.';
  }
}
export function pointProblem(p: Para & Partial<Point>, name: string) {
  const normalize = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu)?.join(' ');
  const headline = normalize(p.headline);
  if (p.by !== 'edited' && headline && headline === normalize(p.subtext)) return 'Add a detail that the headline does not already state.';
  if (/\?|\bthe website says\b|\bdescribes what it offers\b|\bexplains (?:who it serves|how to get started)\b/i.test(p.headline + ' ' + p.subtext)) return 'State a concrete business fact.';
  return copyProblem(p.headline, { maxWords: 12, maxSentences: 1, name, selling: true })
    ?? copyProblem(p.subtext, { maxWords: 35, maxSentences: 2, name, selling: true })
    ?? boldProblem(p)
    ?? evidenceProblem(p.headline + ' ' + p.subtext, p.evidence);
}

const advice = /\b(advi[cs]e|decid|negotiat)/i, money = /\b(price|prices|money|pay|payments?|fees?|billing|credit|premiums?|refunds?|costs?)\b/i, people = /\breplac/i;

export function ideaProblem(c: IdeaCopy, name: string) {
  if (!c.headline.startsWith('An ' + c.aiType + ' that ')) return 'the headline must start with “An ' + c.aiType + ' that”';
  if (!advice.test(c.doesnt[0]) || !money.test(c.doesnt[1]) || !people.test(c.doesnt[2])) return 'Cover advice, prices and replacing people separately.';
  if (c.whatIf?.length !== 3 || cases.some((k, i) => c.whatIf[i].category !== k)) return 'Missing what-if category.';
  for (const item of c.whatIf) {
    const issue = copyProblem(item.question, { maxWords: 12, maxSentences: 1 }) ?? copyProblem(item.answer, { maxWords: 35, maxSentences: 1 }) ?? boldProblem({ subtext: item.answer, bold: item.bold });
    if (issue || !item.question.endsWith('?')) return issue ?? 'Ask a question.';
  }
  if (!c.steps.some(s => /\d{1,2}:\d\d/.test(s.text)) || !c.steps.some(s => s.text.includes('?')) ||
    c.steps.some(s => !s.actor || !s.text.toLowerCase().includes(s.actor.toLowerCase()))) return 'Name each actor and include a timed question.';
  const counts = countScene(c.steps);
  if (c.beforeAfter.length !== counts.length || counts.some((r, i) => {
    const row = c.beforeAfter[i];
    return row.label !== r.label || row.count !== r.count || row.before !== r.before || row.after !== r.after;
  })) return 'Count actions in the example.';
  if (c.problem.stat && !Object.values(stats).some(stat => stat.source === c.problem.stat?.source && stat.text === c.problem.stat.text && stat.value === c.problem.stat.value)) return 'Unknown statistic.';
  const lines: [string, number, number?][] = [
    [c.headline, 10, 1], [c.description, 18, 2], [c.problem.headline, 12, 1], [c.problem.subtext, 50, 3], [c.solution.headline, 12, 1], [c.solution.subtext, 50, 3],
    ...c.steps.flatMap(s => [[s.text, Infinity, 1], [s.actor, 3]] as [string, number, number?][]),
    ...c.beforeAfter.flatMap(r => [[r.label, 6], [r.before, 6], [r.after, 3]] as [string, number][]),
    ...[...c.does, ...c.doesnt].map(x => [x, 22, 1] as [string, number, number]),
  ];
  for (const [text, maxWords, maxSentences] of lines) { const p = copyProblem(text, { maxWords, maxSentences, name }); if (p) return p; }
  const bold = boldProblem(c.problem) ?? boldProblem(c.solution);
  if (bold) return bold;
  if (c.steps.length < 4 || c.steps.length > 5) return 'how it works needs 4 or 5 steps';
  if (c.does.length !== 3 || c.doesnt.length !== 3) return 'does and doesn’t need exactly three lines each';
  if (figures([...lines.filter(([, , n]) => n).map(([text]) => text), ...c.whatIf.flatMap(q => [q.question, q.answer])].join(' ').replace(/\b\d{1,2}:\d\d\b/g, '')).length) return 'Use only reviewed statistics.';
}

const signals: Record<Topic, RegExp> = {
  offer: /\b(?:sell[s]?|suppl(?:y|ies)|offer[s]?|provide[s]?|make[s]?|services|products|insurance|speciali[sz]es)\b/i,
  buyers: /\b(?:serve[s]? (?:[\w-]+ ){0,2}[\w-]+s|patients|families|businesses|hospitals|clinics|teams|students|residents|homeowners|retailers|manufacturers|schools|parents|children|doctors|companies|shoppers|developers|employers|agencies|contractors|individuals|seniors|restaurants|insurers)\b/i,
  experience: /\b(?:use|receive|access|compare|track|manage|check|browse|download|view|monitor|visit|deliver|delivery|get|attend|watch|learn|schedule)\w*\b/i,
  purchase: /\b(?:order(?:s|ing)?(?! (?:status|tracking|history))|book(?:s|ing)?|buy|purchase|apply|pay|shop|subscribe|enrol|(?:get|request|ask for) (?:a )?quote|checkout|sign up)\b/i,
};
const editorial = /\b(?:this (?:guide|article|post)|in this (?:guide|article|post)|read (?:more|our|the)|(?:latest|related) (?:articles|posts)|case studies)\b/i;
const leadGeneration = /\b(?:offer(?:s)?|provide(?:s)?) (?:premium )?(B2B lead generation services)\b.*\b(?:business-specific|targeted) leads\b/i;
const outreachIndustries = /\bhelping (SaaS, manufacturing, education, and professional services) companies\b.*\bqualified conversations\b/i;
const manufacturing = /\blead generation partner for (B2B manufacturing companies)\b/i;
const outreachTracking = /\boutreach you can track from first touch to meeting booked\b/i;
const introBooking = /^(?:schedule|book) (?:a |an )?(?:(\d+)[ -]min(?:ute)?[ -])?(?:intro(?:ductory call)?|consultation)$/i;
const installmentSignals: Record<Topic, RegExp> = {
  offer: /\bEMI shopping\b.*\b(?:without (?:a )?credit cards?|debit card EMIs?)\b/i,
  buyers: /\bshopping online without (?:a )?credit cards?\b/i,
  experience: /^(?:credit card not required\s+)?log\s*in (?:and|&) (?:know|check|see) your credit limit[.!]?$/i,
  purchase: /\b(?:shop|pay) (?:on|with|in)\b.*\bEMIs?\b.*\busing (?:a )?debit card or UPI\b/i,
};
export function supportsTopic(topic: Topic, text: string) {
  if (topic === 'experience' && installmentSignals.experience.test(text.trim())) return true;
  if (editorial.test(text) || /^["“]|\?|\b(?:not(?! just\b)|never|cannot|\w+n['’]t|no spam|no hard sell|cookies?)\b/i.test(text)) return false;
  if (installmentSignals[topic].test(text)) return true;
  if (topic === 'purchase' && introBooking.test(text.trim().replace(/\.$/, ''))) return true;
  if (topic === 'buyers' && (outreachIndustries.test(text) || manufacturing.test(text))) return true;
  if (!signals[topic].test(text)) return false;
  if (topic === 'offer') return /\b(?:sell[s]?|suppl(?:y|ies)|offer[s]?|provide[s]?|make[s]?|speciali[sz]es|compare[s]?|help[s]?|is an?|are an?|our (?:products|services))\b/i.test(text);
  if (topic === 'buyers') return /\b(?:serve[s]?|help[s]?|cover[s]?|for|to|can|may|use|buy|order|book|support[s]?)\b/i.test(text);
  if (topic === 'purchase' && /\b(?:pay (?:a |the |your )?claims?|buy (?:the )?peace of mind)\b/i.test(text)) return false;
  return true;
}

// Prefer explicit statements of role, audience and customer actions over incidental mentions.
const direct: Record<Topic, RegExp> = {
  offer: /\b(?:is an?|are an?) (?:licensed |independent )*insurance agency\b|\b(?:sell[s]?|suppl(?:y|ies)|offer[s]?|provide[s]?)\b/i,
  buyers: /\b(?:serve[s]?|help[s]?|cover[s]?|designed for|built for)\b/i,
  experience: /^(?:compare|check|track|browse|view) |\bcan (?:compare|check|track|browse|view|manage|use)\b/i,
  purchase: /^(?:buy online|book |order |apply |request )|\b(?:book|order|buy|pay|apply) (?:online|by|via|at|through)\b/i,
};
function relevance(topic: Topic, text: string) {
  if (installmentSignals[topic].test(text)) return 3;
  if (topic === 'buyers' && outreachIndustries.test(text)) return 4;
  if ((topic === 'offer' && leadGeneration.test(text)) ||
    (topic === 'buyers' && manufacturing.test(text)) ||
    (topic === 'experience' && outreachTracking.test(text)) ||
    (topic === 'purchase' && introBooking.test(text.trim().replace(/\.$/, '')))) return 3;
  return direct[topic].test(text) ? 2 : 1;
}

export function pointOf(f: SiteFinding, name: string, topic: Topic = 'offer', finding = 0): Point {
  const excerpt = (f.quote || f.text).trim();
  const action = excerpt.replace(/[.!?]$/, '');
  const subject = action.replace(/^We (sell|supply|offer|provide|serve|make)\b/i, (_, verb: string) =>
    name + ' ' + (verb === 'supply' ? 'supplies' : verb + 's'));
  const imperative = /^(Book|Order|Buy|Shop|Apply|Request|Check|Browse|Compare|Download|View|Track)\b/.test(action);
  const lower = action.charAt(0).toLowerCase() + action.slice(1);
  const statement = imperative ? `Customers can ${lower}` : subject.replace(/^(Customers|Patients|Clinics|Families) (book|order|buy|check|browse|compare|receive|use)\b/, '$1 can $2');
  const summary = statement.split(/, | and | for | by | through /)[0];
  let headline = summary + '.';
  let subtext = statement + '.';
  let bold = statement.split(/\s+/).slice(-2).join(' ');
  // Explain common actions without inferring delivery times, availability or internal procedures.
  if (f.by !== 'edited') {
    const sale = action.match(/^(.+?) (sells?|suppl(?:y|ies)|offers?|provides?) ([\w -]{3,60})$/i);
    const service = action.match(/^(.+?) serves? ([\w -]{3,50}s)$/i);
    const companySubject = (subject?: string) => subject && ['we', name.toLowerCase()].includes(subject.toLowerCase());
    const sold = companySubject(sale?.[1]) ? sale?.[3] : undefined;
    const buyers = companySubject(service?.[1]) ? service?.[2] : undefined;
    const comparison = action.match(/^Compare (.+?s) from (\d+\+?) (carriers|insurers|providers|suppliers)$/i);
    const audience = action.match(/^We cover (?:everything )?([\w-]+ residents)\b/i)?.[1];
    const agency = action.match(/^(.+?) (?:is|are) (an? (?:licensed |independent )*insurance agency)$/i);
    const intro = action.match(introBooking);
    const business = name.trim() || 'The business';
    if (installmentSignals[topic].test(action)) {
      [headline, subtext, bold] = installmentCopy[topic];
    } else if (topic === 'offer' && leadGeneration.test(action)) {
      headline = `${business} provides B2B lead generation services.`;
      subtext = 'Its service finds leads tailored to each client’s business.';
      bold = 'leads tailored to each client’s business';
    } else if (topic === 'buyers' && outreachIndustries.test(action)) {
      headline = `${business} works with clients across several industries.`;
      subtext = 'It helps SaaS, manufacturing, education, and professional services companies connect with qualified prospects.';
      bold = 'connect with qualified prospects';
    } else if (topic === 'buyers' && manufacturing.test(action)) {
      headline = `${business} works with B2B manufacturers.`;
      subtext = 'These clients use its lead generation services.';
      bold = 'lead generation services';
    } else if (topic === 'experience' && outreachTracking.test(action)) {
      headline = 'Customers can track their outreach campaigns.';
      subtext = 'They can follow progress from initial contact to a booked meeting.';
      bold = 'from initial contact to a booked meeting';
    } else if (topic === 'purchase' && intro) {
      headline = 'Prospective clients can book an introductory call.';
      subtext = intro[1] ? `The website offers a ${intro[1]}-minute slot for that first conversation.` : 'They can schedule it before choosing a service.';
      bold = intro[1] ? `${intro[1]}-minute slot` : 'before choosing a service';
    } else if (topic === 'offer' && agency && companySubject(agency[1])) {
      headline = `${business} is ${agency[2]}.`;
      subtext = 'It helps customers find insurance coverage.';
      bold = 'find insurance coverage';
    } else if (topic === 'buyers' && audience) {
      headline = `${business} serves ${audience}.`;
      subtext = /what it covers, what it costs/i.test(action)
        ? 'They can find out what each policy covers and how much it costs.'
        : `The business provides coverage for ${audience}.`;
      bold = subtext.includes('policy') ? 'what each policy covers' : audience;
    } else if (topic === 'experience' && comparison) {
      const [, product, count, providers] = comparison;
      headline = 'Customers can compare ' + product + '.';
      bold = count + ' ' + providers;
      subtext = `The ${product} come from ${bold}.`;
    } else if (topic === 'purchase' && /^buy online(?: or .+)?$/i.test(action)) {
      headline = 'Customers can buy online.';
      if (/\bor .*(?:human|agent|person)\b/i.test(action)) {
        subtext = 'They can also ask a person for help.';
        bold = 'ask a person';
      } else if (/^buy online$/i.test(action)) {
        subtext = 'They can complete the purchase on the website.';
        bold = 'on the website';
      }
    } else if (topic === 'offer' && sale && sold) {
      if (/\bto\b/i.test(sold)) {
        headline = statement.split(/ to /i)[0] + '.';
      } else if (!/\b(for|in|from|by)\b/i.test(sold)) {
        subtext = /^(sell|suppl)/i.test(sale[2]) ? `Customers can buy ${sold} from ${business}.` : `Customers can get ${sold} from ${business}.`;
        bold = sold;
      }
    } else if (topic === 'buyers' && buyers) {
      subtext = `Its customers include ${buyers}.`;
      bold = buyers;
    } else if (topic === 'experience' && /^(?:[\w-]+ can )?check stock(?: levels)?$/i.test(action)) {
      subtext = 'Customers can see how much of a product is available.';
      bold = 'how much of a product';
    } else if (topic === 'purchase' && /^book an appointment online$/i.test(action)) {
      subtext = 'Customers can use the website to arrange a visit.';
      bold = 'arrange a visit';
    }
  }
  return { topic, finding, icon: f.icon, source: f.source, by: f.by, evidence: { url: f.url ?? '', excerpt },
    headline: f.by === 'edited' && f.title ? f.title : headline,
    subtext: f.by === 'edited' ? f.text : subtext, bold: f.by === 'edited' ? f.text.replace(/[.!?]$/, '').split(/\s+/).slice(-2).join(' ') : bold };
}

const installmentCopy: Record<Topic, [headline: string, subtext: string, bold: string]> = {
  offer: ['The business offers installment payments for shopping.', 'Shoppers can split purchases into monthly payments.', 'monthly payments'],
  buyers: ['Online shoppers can use it without a credit card.', 'It serves people who want to shop online without using a credit card.', 'shop online'],
  experience: ['Customers can check their credit limit.', 'They can sign in to see their limit.', 'sign in'],
  purchase: ['Customers can pay in monthly installments.', 'The payment options include debit cards and UPI.', 'debit cards and UPI'],
};

/** A stable key for a set of findings: points are written again only when the findings change. */
export function findingsKey(findings: SiteFinding[], name = '') {
  let h = 0x811c9dc5;
  for (const ch of copyVersion + name + JSON.stringify(findings.map(f => [f.text, f.title, f.quote, f.url, f.source, f.by, f.icon]))) h = Math.imul(h ^ ch.codePointAt(0)!, 0x01000193) >>> 0;
  return copyVersion + '-' + findings.length + '-' + h.toString(36);
}

/** The findings “What we understand” is written from: the agency's corrections and additions, then the website's. */
export function understoodFindings(c: Client, contextFindings?: SiteFinding[]) {
  const base = c.findings ?? findingsFor(baseFacts(c));
  return intakeSummary(base, contextFindings ?? intakeExcerpts(c));
}
/** Only the website's own findings go to the model; the agency's words are shown as written (and stay private). */
export const fromWebsite = (f: SiteFinding) => f.by === 'ai' || f.by === 'rules';
export function websiteFacts(c: Client): SiteFinding[] {
  const site = c.site;
  const url = site?.url || (/^https?:/.test(c.website) ? c.website : 'https://' + c.website);
  const facts = findingsFor(baseFacts(c)).map(f => ({ ...f, url: f.url || url, by: f.by ?? 'rules' as const }));
  const pages = [{ url, text: [site?.title, site?.description, site?.excerpt].join('\n') }, ...site?.pages ?? [], ...c.linkPages ?? []];
  for (const page of pages) {
    for (const text of page.text.split(/\n|(?<=[.!?])\s+/).map(x => x.trim())) {
      if (!text || text.length > 400 || facts.some(f => (f.quote || f.text) === text)) continue;
      if (topics.some(k => supportsTopic(k, text))) facts.push({ text, quote: text, url: page.url, source: 'Website', by: 'rules', icon: 'business' });
      if (facts.length >= 80) break;
    }
  }
  const eligible = facts.filter(f => fromWebsite(f) && /^https?:\/\//i.test(f.url));
  // Keep every supported topic in the first 20 facts sent to the model.
  const ranked = topics.map(topic => eligible.filter(f => supportsTopic(topic, f.quote || f.text))
    .sort((a, b) => relevance(topic, b.quote || b.text) - relevance(topic, a.quote || a.text)));
  return [...new Set(ranked.flatMap(list => list.slice(0, 5)).concat(...ranked))];
}

export function rulePoints(site: SiteFinding[], name: string) {
  const used = new Set<string>();
  return topics.flatMap(topic => {
    const choices = site.flatMap((f, i) => {
      if (!supportsTopic(topic, f.quote || f.text)) return [];
      const point = pointOf(f, name, topic, i);
      return pointProblem(point, name) ? [] : [point];
    });
    choices.sort((a, b) => {
      const overlaps = (p: Point) => topics.filter(k => supportsTopic(k, p.evidence.excerpt)).length;
      return relevance(topic, b.evidence.excerpt) - relevance(topic, a.evidence.excerpt) || overlaps(a) - overlaps(b);
    });
    const best = choices.find(p => !used.has(p.evidence.excerpt));
    if (!best) return [];
    used.add(best.evidence.excerpt);
    return [best];
  });
}

export function pointsFor(c: Client, _context?: SiteFinding[]) {
  const site = websiteFacts(c);
  const key = findingsKey(site, c.name + '|' + JSON.stringify([c.site?.title, c.site?.headings, c.site?.excerpt, c.site?.description]));
  const saved = c.points;
  const previous = c.findings?.filter(f => f.by === 'edited' && f.quote) ?? [];
  const valid = (p: Point) => {
    const f = site[p.finding];
    return f && topics.includes(p.topic) && supportsTopic(p.topic, f.quote || f.text) && !pointProblem(p, c.name) && p.evidence.url === f.url && p.evidence.excerpt === (f.quote || f.text).trim();
  };
  const ai = saved?.key === key && saved.by === 'ai' && saved.items.length === 4 && saved.items.every((p, i) => p.topic === topics[i] && valid(p));
  const base = ai ? saved.items : rulePoints(site, c.name);
  const items = topics.flatMap(topic => {
    const original = base.find(p => p.topic === topic);
    const edit = saved?.items.find(p => p.by === 'edited' && p.topic === topic);
    if (edit?.evidence) {
      const finding = site.findIndex(f => f.url === edit.evidence.url && (f.quote || f.text).trim() === edit.evidence.excerpt);
      const rebound = { ...edit, finding };
      if (valid(rebound)) return rebound;
    }
    if (!original) return [];
    const legacy = previous.find(f => f.quote === original.evidence.excerpt);
    if (legacy) {
      const candidate = pointOf({ ...legacy, url: original.evidence.url }, c.name, topic, original.finding);
      if (valid(candidate)) return candidate;
    }
    return original;
  });
  return { key, by: ai ? 'ai' as const : 'rules' as const, items, from: items.map(p => site[p.finding]) };
}

export function ideaFor(t: Template, c: Client, contextFindings?: SiteFinding[]) {
  const shown = pointsFor(c, contextFindings);
  const reasons = evidenceFor({ name: c.name, website: c.website, site: c.site, told: [], note: '' });
  const tracking = reasons.find(r => r.templateId === t.id && r.url);
  const key = findingsKey(shown.items.map(p => ({ icon: p.icon, text: JSON.stringify([p.topic, p.headline, p.subtext, p.bold, p.by, p.finding]), source: shown.key })), c.name + '|' + t.id + (tracking ? '|' + tracking.url + '|' + tracking.quote : ''));
  const saved = c.ideas?.[t.id];
  const copy = ideaCopyFor(t, c.name, shown.items, Boolean(tracking));
  const reason = tracking ?? reasons.find(r => r.templateId === t.id && r.weight > 0);
  const reasonUrl = reason?.url ?? c.site?.url;
  if (reason && reasonUrl) copy.evidence = { url: reasonUrl, excerpt: reason.quote };

  if (saved?.key === key && saved.copy.aiType === copy.aiType && !ideaProblem(saved.copy, c.name)) {
    const evidence = shown.items.find(p => p.evidence.url === saved.copy.evidence?.url && p.evidence.excerpt === saved.copy.evidence?.excerpt)?.evidence;
    return { copy: { ...saved.copy, evidence: evidence ?? copy.evidence }, base: copy, by: saved.by, key };
  }
  return { copy, base: copy, by: 'rules' as const, key };
}

/* ---------- the idea copy ---------- */

export const possessive = (name: string) => name.trim() + (/s$/i.test(name.trim()) ? '’' : '’s');

const aiTypes: Record<string, AiType> = {
  'database-connector': 'AI assistant', 'api-connector': 'AI assistant', 'saas-app': 'AI assistant', 'saas-readonly': 'AI assistant',
  'approved-actions': 'AI agent', 'servicing-desk': 'AI agent', 'operations-desk': 'AI agent', 'quote-desk': 'AI agent', 'legal-intake': 'AI agent',
  'carrier-pack': 'AI workflow',
};
/** An assistant talks with people; an agent does a task across tools; a workflow runs steps in the background. */
export const aiTypeOf = (t: Pick<Template, 'id'>): AiType => aiTypes[t.id] ?? 'AI assistant';

/** Published figures, each with its source and year. A template without one shows no stat. */
const leadResponse: Stat = {
  value: '7×',
  text: 'Businesses that replied to an enquiry within an hour were nearly 7× as likely to reach a real conversation as those that replied an hour later or more.',
  source: 'Harvard Business Review, “The Short Life of Online Sales Leads”, 2011',
};
const stats: Record<string, Stat> = { 'quote-desk': leadResponse };
export const statFor = (templateId: string): Stat | undefined => stats[templateId];

const capabilities: Record<string, string[]> = {
  'database-connector': ['Answer questions from approved records', 'Show tables, record cards and charts', 'Hide fields a role may not see'],
  'api-connector': ['Look up records through chosen tools', 'Handle long lists page by page', 'Say plainly when the system is down'],
  'approved-actions': ['Preview each change before it is made', 'Wait for a person to approve', 'Log the request, approval and change'],
  'saas-app': ['Answer from the customer’s own workspace', 'Create tasks after the customer confirms', 'Show results as cards in the chat'],
  'saas-readonly': ['Read the customer’s own schedule', 'Show one item as a card', 'Log requests it can’t do'],
  'servicing-desk': ['Find the customer and their policies', 'Prepare changes and draft replies', 'Wait for a licensed agent to approve'],
  'carrier-pack': ['Read policies, documents and billing', 'Send changes after approval', 'Say when an insurer can’t do something'],
  'operations-desk': ['Find the customer across systems', 'Show orders and stock together', 'Propose order changes for approval'],
  'quote-desk': ['Price each line from the price book', 'Work out totals in code', 'Send larger discounts for approval'],
  'legal-intake': ['Suggest the practice area with reasons', 'List missing facts and conflict hits', 'Draft the matter and fee proposal'],
};

type Scene = [topic: string, result: string, description: string, question: string, action: string, review: string];
const scenes: Record<string, Scene> = {
  'database-connector': ['order records', 'finds orders in company records', 'Staff get order tables in chat.', 'Which orders are open?', 'checks the records staff may read', 'checks the open orders before replying'],
  'api-connector': ['delivery details', 'finds delivery details for staff', 'Staff see delivery updates in chat.', 'Where is my delivery?', 'looks up the delivery in the connected system', 'checks the delivery record before replying'],
  'approved-actions': ['account changes', 'prepares changes for approval', 'Staff get a preview in chat.', 'Can you change my address?', 'shows the old and new addresses together', 'approves the change before it takes effect'],
  'saas-app': ['team tasks', 'creates tasks after confirmation', 'Customers get task previews in ChatGPT.', 'Can you add a call to my tasks?', 'previews the task in the customer’s workspace', 'asks the customer to confirm before creating the task'],
  'saas-readonly': ['appointments', 'shows upcoming appointments', 'Customers see appointments in ChatGPT.', 'When is my next appointment?', 'reads the customer’s schedule', 'checks the appointment card with the customer'],
  'servicing-desk': ['policy changes', 'prepares policy changes for review', 'Agents get draft replies at their desk.', 'Can I change my policy address?', 'finds the policy and drafts a reply', 'gets a licensed agent’s approval before any change'],
  'carrier-pack': ['policy documents', 'gathers policy documents from insurers', 'Staff see policies in one inbox.', 'Can I see my policy documents?', 'collects the available documents from insurers', 'checks the policy documents before replying'],
  'operations-desk': ['stock levels', 'checks stock across systems', 'Staff see stock and orders in chat.', 'Is my order in stock?', 'checks stock against the order', 'reviews stock and requests approval for any change'],
  'quote-desk': ['quotes', 'prepares quotes from listed prices', 'Sales staff get item totals in chat.', 'What would these items cost?', 'adds up the listed prices for the items', 'requests approval for a larger discount before sending'],
  'legal-intake': ['legal fees', 'drafts fee proposals for lawyers', 'Lawyers get drafts at their desk.', 'What would a lawyer charge?', 'flags possible conflicts and drafts a fee proposal', 'gets a lawyer to check conflicts and approve the proposal'],
};
export const ideaCopyIds = Object.keys(scenes);

function countScene(steps: IdeaStep[]): BeforeAfterRow[] {
  return (['customer', 'ai', 'staff'] as const).map(count => ({
    count, label: count === 'customer' ? 'Customer requests' : count === 'ai' ? 'AI actions' : 'Staff actions',
    before: '0', after: String(steps.filter(step => step.kind === count).length),
  }));
}

const orderTrackingScene: Scene = ['order status', 'checks order status for staff', 'Staff get order updates in chat.', 'Where is my order?', 'looks up the order in the connected system', 'checks the order status before replying'];

export function ideaCopyFor(t: Template, _name: string, points: Point[] = [], orderTracking = false): IdeaCopy {
  const aiType = aiTypeOf(t);
  const [topic, result, description, question, action, review] = orderTracking ? orderTrackingScene : scenes[t.id];
  const evidence = points.find(p => p.evidence.excerpt.toLowerCase().includes(topic.split(' ')[0]))?.evidence;
  const steps: IdeaStep[] = [
    { actor: 'customer', kind: 'customer', text: `At 10:30 a customer asks, “${question}”` },
    { actor: 'team member', kind: 'staff', text: 'A team member opens the request.' },
    { actor: aiType, kind: 'ai', text: `The ${aiType} ${action}.` },
    { actor: 'team member', kind: 'staff', text: `The team member ${review}.` },
  ];
  const outcome = result.replace(/^([a-z]+)s /, '$1 ');
  const cost = t.id === 'quote-desk' ? 'lose a sale' : t.id === 'legal-intake' ? 'lose a potential client' : 'lose the enquiry';
  return {
    aiType, evidence, headline: `An ${aiType} that ${result}.`, description,
    problem: { stat: statFor(t.id), headline: `Customers may need help with ${topic}.`, subtext: `A customer may ask, “${question}” Without a clear answer, the business may ${cost}.`, bold: cost },
    solution: { headline: `Staff can help customers with ${topic}.`, subtext: `The ${aiType} can ${outcome}. ${description}`, bold: outcome },
    whatIf: [
      { category: 'restricted', question: `Can it give advice about ${topic}?`, answer: 'It leaves advice to a qualified person on the team.', bold: 'a qualified person' },
      { category: 'unavailable', question: `What if it cannot help with ${topic}?`, answer: 'Staff can check the request directly and follow up with the customer.', bold: 'follow up' },
      { category: 'human', question: `Can someone discuss ${topic} with me now?`, answer: 'You can contact the team directly and ask to speak to a staff member.', bold: 'contact the team directly' },
    ],
    steps, beforeAfter: countScene(steps),
    does: capabilities[t.id].map(x => 'It can ' + x[0].toLowerCase() + x.slice(1) + '.'),
    doesnt: ['It cannot give professional advice.', 'It cannot set its own prices or collect payments.', 'It cannot replace the people responsible for decisions.'],
  };
}
