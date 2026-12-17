/** Only generated prose is screened. Source quotations and structured ids keep their original spelling. */
const sentences = new Intl.Segmenter('en', { granularity: 'sentence' });
const internal = /\b(?:prompts?|developer message|language model|the model|LLM|OpenRouter|NitroStack|NitroCloud|app ?answer|soFar|specification|as an AI|provided (?:context|inputs?|data)|JSON schema)\b/i;
const hype = /\b(?:guarantee\w*|promis(?:e[sd]?|ing)|revolutioni[sz]\w*|game[ -]chang\w*|cutting[ -]edge|world[ -]class|best[ -]in[ -]class|seamless\w*|effortlessly|supercharge\w*|risk[ -]free|perfect solution|great question|absolutely|act now|never miss|without fail)\b/i;

export function proseProblem(text: string, maxSentences: number) {
  if (!text.trim() || /[!！\r\n]|\p{Extended_Pictographic}|\*\*|^\s*[-#*] /u.test(text)) return 'invalid prose format';
  if (internal.test(text) || hype.test(text)) return 'internal or promotional language';
  if (Array.from(sentences.segment(text)).length > maxSentences) return 'too many sentences';
}

const numbers = (s: string) => s.match(/[+-]?\p{N}+(?:[.,:]\p{N}+)*(?:\s*%)?/gu) ?? [];
const units = /^(?:days?|weeks?|months?|years?|hours?|minutes?|seconds?|people|customers?|locations?|orders?|requests?|times?)\b/i;
const quantities = (s: string) => Array.from(s.matchAll(/\p{N}+(?:[.,:]\p{N}+)*(?:\s*%)?|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|dozen|hundred|thousand|million)\b/giu), m => {
  const unit = s.slice(m.index! + m[0].length).trimStart().match(units)?.[0] ?? '';
  return (m[0] + ' ' + unit).toLowerCase().trim();
});

// Require a content word from the cited passage in the title and each sentence. This catches unrelated
// summaries, not every possible misinterpretation of a source.
function topics(text: string) {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter(w => w.length >= 3 && !/^(?:the|and|are|for|our|they|can|with|from|this|that|their|have|has|its|your|you|who|while|when|then|does|also)$/.test(w))
    .map(w => w.replace(/(?:ing|ed|s)$/, ''));
}

export function findingClaimProblem(title: string, text: string, quote: string) {
  const anchors = new Set(topics(quote));
  const parts = Array.from(sentences.segment(text), part => part.segment);
  if ([title, ...parts].some(field => !topics(field).some(word => anchors.has(word)))) return 'finding unrelated to the quote';
  // A repeated subject alone cannot support a new action or benefit in an explanation.
  if (parts.length === 2) {
    const supported = new Set(topics(wording(quote)));
    const extra = topics(wording(parts[1])).some(word => !supported.has(word));
    if (extra) return 'unsupported detail in the explanation';
  }
  const evidence = quantities(quote);
  const claim = title + ' ' + text;
  const negative = /\b(?:not|never|without|no|cannot|unavailable)\b|n['’]t\b/i;
  if (negative.test(quote) !== negative.test(text)) return 'finding changes a negative statement';
  if ([...quantities(title), ...quantities(text)].some(q => !evidence.includes(q))) return 'a quantity is missing from the quote';
  if (/\b(?:will|guaranteed|could save|would save)\b/i.test(claim)) return 'a prediction is not a finding';
  return proseProblem(title, 1) ?? proseProblem(text, 2);
}

/** Compare ordered wording after a narrow set of plain-English edits. Unknown paraphrases fall back to the original.
 * Keep actors, conditions, units, operators and negation in place, even for lines with no digits. */
function wording(s: string) {
  return s.trim().toLowerCase().replace(/[’]/g, "'").replace(/\.$/, '')
    .replace(/\s+/g, ' ')
    .replace(/\b(?:in order to|so as to)\b/g, 'to')
    .replace(/\bprior to\b/g, 'before').replace(/\bsubsequent to\b/g, 'after')
    .replace(/\b(?:is required to|has to|needs to)\b/g, 'must')
    .replace(/\bmustn't\b/g, 'must not').replace(/\bcan't\b/g, 'cannot')
    .replace(/\b(?:utilize|utilise)\b/g, 'use')
    .replace(/\bin the event that\b/g, 'if')
    .replace(/\bat least\b/g, 'no less than')
    .replace(/\bat most\b/g, 'no more than')
    .replace(/\b(?:respond|reply) to\b/g, 'answer')
    .replace(/\bduring opening hours\b/g, 'in opening hours');
}

export function wordingProblem(source: string, proposed: string) {
  if (numbers(source).join('|') !== numbers(proposed).join('|')) return 'changed a number';
  if (wording(source) !== wording(proposed)) return 'changed the wording beyond verified edits';
  return proseProblem(proposed, 1);
}

const price = /[\p{N}\p{Sc}%]|\b(?:USD|INR|EUR|GBP|dollars?|rupees?|pounds?)\b/iu;
const outcome = /\b(?:will|shall|always|never|save[sd]?|savings?|cut costs?|lower costs?|improve\w*|outperform\w*|instant(?:ly)?|faster|increase[sd]?|reduce[sd]?|double[sd]?|triple[sd]?|boost\w*|eliminate\w*)\b/i;
const status = /\b(?:already|currently|live|deployed|operational|up and running|in production|confirmed|approved|launch\w*|in place)\b/i;
const timeline = /\b(?:today|tomorrow|next (?:week|month|year)|within|(?:mon|tues|wednes|thurs|fri|satur|sun)day|january|february|march|april|june|july|august|september|october|november|december)\b/i;
const proposal = /\b(?:propose[sd]?|aims? to|would|could|designed to|suggests?|plan to)\b/i;

export function introProblem(text: string) {
  if (price.test(text) || quantities(text).length) return 'the paragraph contains a number or price';
  if (outcome.test(text) || status.test(text) || timeline.test(text)) return 'unsupported outcome, timeline or status';
  const parts = Array.from(sentences.segment(text));
  if (parts.length < 2 || parts.some(({ segment }) => !proposal.test(segment))) return 'proposal status unclear';
  return proseProblem(text, 3);
}
