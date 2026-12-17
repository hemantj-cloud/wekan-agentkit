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
  const plain = (s: string) => wording(s)
    .replace(/\b(?:insurance compan(?:y|ies)|insurers?|carriers?)\b/g, 'insurer')
    .replace(/\b(?:prices?|rates?|quotes?)\b/g, 'quote')
    .replace(/\b(?:phone|calls?)\b/g, 'call')
    .replace(/\b(?:information|details)\b/g, 'detail')
    .replace(/\b(?:customers?|clients?|people|you|your)\b/g, 'customer')
    .replace(/\b(?:contact|reach|email)\b/g, 'support')
    .replace(/\b(?:assist|helps?)\b/g, 'help');
  const anchors = new Set(topics(plain(quote)));
  if (/\b(?:buy|sell|purchase)\b/i.test(quote)) anchors.add('offer');
  const parts = Array.from(sentences.segment(text), part => part.segment);
  const sensitive = /^(?:mortgage|condo|flood|renters?|auto|online|paperwork|email|approv|approve|pay|paid|cancel|refund|sign|manag|manage|sell|sold|buy|licensed|licens|monitor|charg|charge|free|save|sav|reminder|automat\w*|instant\w*|always|only|guarantee|require|must|unlimited|reject|deliver|increase|reduce)$/;
  for (const field of [title, ...parts]) {
    const words = topics(plain(field));
    if (!words.some(word => anchors.has(word))) return 'finding unrelated to the quote';
    const extra = words.filter(word => !anchors.has(word));
    if (extra.some(word => sensitive.test(word))) return 'unsupported action or limitation';
    if (field !== title && extra.length > Math.max(2, words.length * 0.55)) return 'unsupported details';
    if (/\b(?:personal lines|commercial lines)\b/i.test(field) && /insurance|policy|quotes?/i.test(quote)) return 'unexplained industry term';
    for (const [, actor, action] of plain(field).matchAll(/\b(customer|agents?|staff|team|insurer|manager) (?:can |must )?(approv\w*|pay\w*|cancel\w*|sign\w*|review\w*|submit\w*)/g)) {
      const relation = new RegExp('\\b' + actor.replace(/s$/, '') + 's? (?:can |must |will )?' + action.replace(/s$/, '') + 's?\\b');
      if (!relation.test(plain(quote))) return 'unsupported responsibility';
    }
  }
  for (const condition of [/\bonly if\b/i, /\bunless\b/i, /\bsubject to\b/i, /\bafter approval\b/i, /\bif\b/i, /\bmust\b/i]) {
    if (condition.test(plain(quote)) && !condition.test(plain(text))) return 'missing condition';
  }
  const addresses = (value: string): string[] => value.toLowerCase().match(/[\w.+-]+@[\w.-]+\.\w+/g) ?? [];
  if (addresses(title + ' ' + text).some(address => !addresses(quote).includes(address))) return 'unknown contact address';
  const evidence = quantities(quote);
  const claim = title + ' ' + text;
  const negative = /\b(?:not|never|without|no|cannot|unavailable)\b|n['’]t\b/i;
  if (negative.test(quote) !== negative.test(text) || (negative.test(title) && !negative.test(quote))) return 'finding changes a negative statement';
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
