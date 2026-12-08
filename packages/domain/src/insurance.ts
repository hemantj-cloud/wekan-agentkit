import type { Chip, DemoContext, DemoState, Msg, Widget } from './conversation';

type Memory = DemoState['memory'];
type Reply = Omit<Msg, 'id' | 'from'>;
type Call = { cap: string; input: Record<string, string | number>; output: string; business: string; tool?: string };
type Tracer = { call: (cap: string, input: Call['input'], output: string, business: string, tool?: string) => void; value: (text: string) => void };
type Source = { title: string; url: string; excerpt: string; checked: string };
const reply = (text: string, widget?: Widget, chips?: Chip[]): Reply => ({ text, widget, chips });
const chip = (label: string, action: string): Chip => ({ label, action: 'ins:' + action });
const available = (c: DemoContext, cap: string) => c.t.capabilities.some(v => v.id === cap && (v.core || c.caps.includes(cap)));

/**
 * Guidance passages from a fictional sample insurer, sandbox data for the insurance desk. They paraphrase general
 * health-insurance concepts; none is a real insurer's page or a policy term (Star Health stays out: v34 plan §3b, Q-V4).
 */
const sample = (slug: string) => 'sandbox://sample-insurer/guides/' + slug;
const sampleLabel = 'Sample data';
export const insuranceSources = {
  family: { title: 'Sample insurer guide · Family floater', url: sample('family-floater'), excerpt: 'Eligible family members share one sum insured. Membership and benefits depend on the policy.', checked: sampleLabel },
  individual: { title: 'Sample insurer guide · Individual cover', url: sample('individual'), excerpt: 'Individual cover gives each insured person a separate sum insured. Review the applicable plan terms.', checked: sampleLabel },
  parents: { title: 'Sample insurer guide · Cover for parents', url: sample('parents'), excerpt: 'Different plans offer different waiting periods, co-payments and coverage levels. Cover for pre-existing conditions is subject to underwriting review and may involve additional requirements, loadings or exclusions.', checked: sampleLabel },
  conditions: { title: 'Sample insurer guide · Inclusions and exclusions', url: sample('inclusions-exclusions'), excerpt: 'Inclusions and exclusions vary by plan; coverage should not be assumed from general descriptions. Benefits may be affected by exclusions, sub-limits, co-payments and waiting periods.', checked: sampleLabel },
  waiting: { title: 'Sample insurer guide · Waiting periods', url: sample('waiting-periods'), excerpt: 'Waiting periods include initial, pre-existing illness, specific disease, maternity and newborn periods. Some plans offer an initial waiting period of 30 days; durations range from 30 days to 3 years depending on the policy. Newly added members have their own waiting periods.', checked: sampleLabel },
} satisfies Record<string, Source>;

const parse = (arg: string): Record<string, string> => Object.fromEntries(arg.split(';').map(p => p.split('=')).filter(p => p.length === 2));
const encode = (v: Record<string, string>) => Object.entries(v).map(([k, val]) => k + '=' + val.replace(/[;=]/g, '')).join(';');
const coverLabels: Record<string, string> = { self: 'Myself', family: 'Me and my family', parents: 'My parents', senior: 'A senior citizen' };
const needLabels: Record<string, string> = { cashless: 'Cashless hospital nearby', maternity: 'Maternity', existing: 'An existing condition', premium: 'Lower premium' };
const interestLabels: Record<string, string> = { floater: 'Family floater', individual: 'Individual cover', senior: 'Cover for parents or seniors' };
const needs = (f: Record<string, string>) => (f.needs || '').split(',').filter(Boolean).map(v => needLabels[v] || v).join(', ') || 'Not specified';
/** How the assistant refers to who needs cover, in its own voice. */
const coverYou: Record<string, string> = { self: 'you', family: 'your family', parents: 'your parents', senior: 'a senior citizen' };
const withParents = (f: Record<string, string>) => f.parents === 'yes' || f.cover === 'parents' || f.cover === 'senior';

/** The customer's stated requirements, as the advisor will see them. Preferences only, never health details. */
export function insuranceProfile(f: Record<string, string>): [string, string][] {
  return [
    ['Cover', (coverLabels[f.cover] || 'Not specified') + (['family', 'parents'].includes(f.cover) && f.members ? ` · ${f.members} people` : '')],
    ...(f.parents === 'yes' && f.cover === 'family' ? [['Includes', 'Your parents'] as [string, string]] : []),
    ['Cover amount', f.sum ? '₹' + f.sum : 'Not specified'], ['Priorities', needs(f)], ['City', f.city || 'Not specified'],
    ...(f.interest ? [['Interested in', interestLabels[f.interest] ?? f.interest] as [string, string]] : []),
  ];
}
export const parseEnquiryValues = parse;
const profile = insuranceProfile;
const advisorFor = (f: Record<string, string>) => withParents(f) ? { name: 'Arjun Mehta', role: 'senior citizen plans advisor' } : { name: 'Priya Raman', role: 'family health advisor' };

function readSource(c: DemoContext, tr: Tracer, key: keyof typeof insuranceSources): Source {
  const src = insuranceSources[key];
  tr.call(c.t.id === 'knowledge' ? 'policy' : 'respond', { uri: src.url }, src.excerpt, 'Read the sample insurer’s guidance (sandbox)', 'read_guidance');
  return src;
}
function prepare(m: Memory, tr: Tracer, key: string, title: string, lines: [string, string][], done: Reply, calls: Call[], patch: Memory) {
  for (const old of Object.keys(m)) if (old.startsWith('pending:')) delete m[old];
  m['pending:' + key] = JSON.stringify({ done, calls, patch });
  for (const call of calls) tr.call(call.cap, call.input, 'Waiting for confirmation', 'Prepared a sandbox action for review', call.tool);
  return [reply('Review the details before confirming. This changes only the sandbox.', { type: 'confirm', title, lines, confirm: { label: 'Confirm', action: 'confirm:' + key }, cancel: { label: 'Not now', action: 'cancel:' + key } })];
}
const seenOf = (m: Memory) => new Set(String(m.seen || '').split(',').filter(Boolean));
function mark(m: Memory, topic: string) { const s = seenOf(m); s.add(topic); m.seen = [...s].join(','); }
function clearPending(m: Memory) { for (const key of Object.keys(m)) if (key.startsWith('pending:')) delete m[key]; delete m.offeredSlots; }

/** Cover categories as cards. Which ones relate to the customer comes from what they said, never from eligibility. */
function options(c: DemoContext, tr: Tracer, f: Record<string, string>, note?: string): Reply[] {
  const sources = [readSource(c, tr, 'family'), readSource(c, tr, 'individual'), ...(withParents(f) ? [readSource(c, tr, 'parents')] : [])];
  const cards = [
    { id: 'floater', art: 'family', title: 'Family floater', points: ['One sum insured shared by the family', 'Who can be included depends on the plan', 'Compare waiting periods and co-payments'], fit: f.cover === 'family' ? (f.parents === 'yes' ? 'Some family plans can include parents' : 'Relates to your family enquiry') : undefined },
    { id: 'individual', art: 'individual', title: 'Individual cover', points: ['A separate sum insured for each person', 'One person’s claims don’t use another’s limit', 'Each person’s terms are assessed separately'], fit: f.cover === 'self' ? 'Relates to cover for yourself' : undefined },
    { id: 'senior', art: 'senior', title: 'Cover for parents', points: ['Plans designed for people aged 60 and above are listed', 'Waiting periods, co-payments and coverage differ by plan', 'Pre-existing conditions are subject to underwriting review'], fit: withParents(f) ? 'Worth comparing for your parents' : undefined },
  ].sort((a, b) => Number(Boolean(b.fit)) - Number(Boolean(a.fit)));
  tr.value('Cover categories are compared without asserting suitability or eligibility.');
  return [reply(note ?? `${f.cover ? `For ${coverYou[f.cover] ?? 'your requirements'}${f.parents === 'yes' && f.cover === 'family' ? ' and your parents' : ''}, these` : 'These'} are the categories to discuss with an advisor. They’re not a plan recommendation.`, {
    type: 'options', title: 'Cover categories', chosen: f.interest, note: 'General guidance from the sample insurer’s pages. The plan wording and policy schedule set the actual cover.',
    options: cards.map(k => ({ ...k, action: { label: 'I’m interested in this', action: 'ins:prefer:' + k.id } })), sources,
  })];
}

/** How the cover types differ in general, side by side. Every cell paraphrases the sample guidance cited with the cards that follow. */
function comparison(f: Record<string, string>): Reply {
  const parents = withParents(f);
  const rows: [string, ...string[]][] = [
    ['Sum insured', 'One amount shared by everyone covered', 'A separate amount for each person', ...(parents ? ['Depends on the plan'] : [])],
    ['When one person claims', 'It uses the shared amount', 'Others’ amounts are unaffected', ...(parents ? ['Depends on the plan'] : [])],
    ['Who can be included', 'Depends on the plan', 'Each person is insured separately', ...(parents ? ['Plans for people aged 60 and above are listed'] : [])],
    ['Ask the advisor about', 'Waiting periods and co-payments', 'Each person’s terms', ...(parents ? ['Pre-existing conditions and underwriting'] : [])],
  ];
  return reply(`Here’s how they differ in general${parents ? ', with your parents in mind' : ''}. The plan wording sets the actual terms.`, { type: 'compare', columns: ['', 'Family floater', 'Individual cover', ...(parents ? ['Cover for parents'] : [])], rows });
}

/** Grounded policy information, with the points that relate to what the customer said marked as such. */
function policy(c: DemoContext, tr: Tracer, topic: 'waiting' | 'conditions' | 'maternity', f: Record<string, string>): Reply[] {
  const want = (f.needs || '').split(',');
  if (topic === 'waiting') {
    const sources = [readSource(c, tr, 'waiting'), ...(withParents(f) ? [readSource(c, tr, 'parents')] : [])];
    return [reply('Waiting periods differ by plan and by the type of condition. Here’s how they work in general. I can’t tell you your own waiting periods without the exact plan and policy schedule.', { type: 'policy', title: 'How waiting periods work', points: [
      { label: 'Initial waiting period', detail: 'Applies when a new policy starts. Some plans offer 30 days.', icon: 'clock' },
      { label: 'Pre-existing illness', detail: 'Covered after the plan’s waiting period, which can be up to three years. Some plans cover sooner.', icon: 'heart', you: want.includes('existing') || withParents(f) },
      { label: 'Specific diseases', detail: 'Conditions named in the policy can have their own waiting period.', icon: 'list' },
      { label: 'Maternity and newborn', detail: 'Separate waiting periods apply where a plan offers this cover.', icon: 'baby', you: want.includes('maternity') },
      ...(withParents(f) ? [{ label: 'Adding family members', detail: 'Newly added members have their own waiting periods under the policy.', icon: 'users', you: true }] : []),
      { label: 'Accidents', detail: 'Waiting periods don’t apply to accidental injuries needing more than 24 hours in hospital.', icon: 'shield' },
    ], caveat: 'General guidance only. Durations range from 30 days to 3 years depending on the policy; the policy schedule sets yours.', sources })];
  }
  if (topic === 'maternity') {
    const sources = [readSource(c, tr, 'conditions'), readSource(c, tr, 'waiting')];
    return [reply('Maternity isn’t included in every plan. Here’s what the sample guidance says. I can’t confirm maternity cover or its waiting period for you without the plan wording.', { type: 'policy', title: 'Maternity and newborn cover', points: [
      { label: 'Only in certain policies', detail: 'Delivery and newborn cover is provided only in certain policies.', icon: 'baby', you: want.includes('maternity') },
      { label: 'Its own waiting period', detail: 'Where offered, maternity has a separate waiting period.', icon: 'clock' },
      { label: 'Newborn inclusion', detail: 'Adding a newborn has its own conditions and waiting period.', icon: 'users' },
    ], caveat: 'Ask the advisor to confirm maternity benefits, limits and waiting periods in the exact plan wording.', sources })];
  }
  const sources = [readSource(c, tr, 'conditions')];
  return [reply('What a plan pays for depends on its wording. These are the benefits commonly included, and the things that can reduce what’s paid.', { type: 'policy', title: 'What’s commonly covered', points: [
    { label: 'In-patient hospitalisation', detail: 'Hospital stays of more than 24 hours.', icon: 'bed' },
    { label: 'Day care procedures', detail: 'Treatments that don’t need a 24-hour stay.', icon: 'clock' },
    { label: 'Before and after hospital', detail: 'Pre- and post-hospitalisation costs, within the plan’s limits.', icon: 'list' },
    { label: 'Delivery and newborn', detail: 'Only in certain policies.', icon: 'baby', you: want.includes('maternity') },
    { label: 'What can reduce a claim', detail: 'Exclusions, sub-limits, co-payments and waiting periods.', icon: 'shield', you: want.includes('existing') },
  ], caveat: 'Inclusions and exclusions vary by plan. Coverage should never be assumed from a general description.', sources })];
}

/** The one detail still missing from a started enquiry, asked as a question with quick answers. */
function missing(f: Record<string, string>, m: Memory): { question: string; chips: Chip[] } | undefined {
  if (!f.cover || m.bookingStatus === 'booked') return undefined;
  if (!f.sum) return { question: 'How much cover are you considering?', chips: ['5 lakh', '10 lakh', '25 lakh'].map(v => chip('₹' + v, 'set:sum=' + v)) };
  if (!f.city) return { question: 'Which city are you in? Advisors are matched by city.', chips: ['Chennai', 'Mumbai', 'Bengaluru'].map(v => chip(v, 'set:city=' + v)) };
  if (!f.needs && !seenOf(m).has('needs')) return { question: 'What matters most to you in a plan?', chips: [['cashless', 'Cashless hospital nearby'], ['maternity', 'Maternity'], ['existing', 'An existing condition']].map(([v, l]) => chip(l, 'set:needs=' + v)) };
  return undefined;
}

/** What to suggest next, from the conversation's state. Never repeats what’s done and never invents a new task. */
function suggest(c: DemoContext, f: Record<string, string>, m: Memory): Chip[] {
  const seen = seenOf(m), out: Chip[] = [];
  const add = (when: boolean, label: string, action: string) => { if (when && out.length < 3 && !out.some(x => x.action === 'ins:' + action)) out.push(chip(label, action)); };
  const desk = c.t.id === 'leads' && (available(c, 'consult') || available(c, 'book'));
  const want = (f.needs || '').split(',');
  if (m.bookingStatus === 'booked') { add(true, 'Change my appointment', 'reschedule'); add(true, 'Cancel my appointment', 'cancel-booking'); return out; }
  const ask = missing(f, m);
  if (ask) return ask.chips;
  if (m.bookingStatus === 'cancelled') { add(desk, 'Book another time', 'book'); add(!seen.has('compare'), 'Compare cover types', 'compare'); return out; }
  const started = Boolean(f.cover);
  add(desk && started, 'Talk to an advisor', 'book');
  add(started && withParents(f) && !seen.has('compare'), 'Compare options with my parents', 'compare');
  add(want.includes('existing') && !seen.has('waiting'), 'Waiting periods for existing conditions', 'waiting');
  add(want.includes('maternity') && !seen.has('maternity'), 'Is maternity covered?', 'maternity');
  add(!seen.has('compare'), 'Compare cover types', 'compare');
  add(!seen.has('parents') && !withParents(f) && f.cover !== 'self', 'Include my parents', 'add-parents');
  add(!seen.has('waiting'), 'How waiting periods work', 'waiting');
  add(!seen.has('conditions'), 'What’s commonly covered?', 'conditions');
  add(c.t.id === 'knowledge' && Boolean(m.lastTopic) && available(c, 'tickets') && !m.followupTopic, 'Prepare a follow-up', 'followup');
  return out;
}
/** Suggestions after a confirmed action, computed from the state the confirmation produced. */
export function insuranceFollowups(c: DemoContext, m: Memory): Chip[] | undefined {
  if (c.client.kind !== 'insurance' || !['leads', 'knowledge'].includes(c.t.id)) return undefined;
  return suggest(c, parse(String(m.enquiry || '')), m);
}

/** Bounded natural-language interpretation. No remote model, invented policy clauses or invisible real-world actions. */
export function insuranceReply(c: DemoContext, m: Memory, action: string, arg: string, text: string | undefined, tr: Tracer): Reply[] | undefined {
  if (c.client.kind !== 'insurance' || !['leads', 'knowledge'].includes(c.t.id)) return undefined;
  if (c.t.id === 'knowledge' && !available(c, 'policy')) return undefined;
  const replies = core(c, m, action, arg, text, tr);
  if (!replies) return undefined;
  const last = replies.at(-1)!;
  const waiting = last.widget && ['slots', 'confirm', 'enquiry'].includes(last.widget.type);
  replies[replies.length - 1] = { ...last, chips: waiting ? [] : suggest(c, parse(String(m.enquiry || '')), m) };
  return replies;
}

function core(c: DemoContext, m: Memory, action: string, arg: string, text: string | undefined, tr: Tracer): Reply[] | undefined {
  const raw = text?.trim() || '';
  const q = raw.toLowerCase();
  const f = parse(String(m.enquiry || ''));
  let command = action === 'ins' ? arg : ({ cover: 'maternity', waiting: 'waiting', plans: 'compare', services: 'categories', quote: 'premium', reschedule: 'reschedule', human: 'book', book: 'book', slots: 'book', followup: 'followup' } as Record<string, string>)[action] || '';
  if (action === 'slot') command = 'slot';
  if (action === 'enquiry') command = 'enquiry';
  let patched = false;
  if (raw) {
    if (/\b(don’t|don't|do not|never)\s+cancel/.test(q)) return [reply(m.bookingStatus === 'booked' ? 'Your appointment is unchanged.' : 'Nothing was changed.')];
    if (/^(hi|hello|hey|namaste|good (morning|afternoon|evening))\b[\s!.]*$/.test(q)) command = 'greet';
    else if (/^(thanks|thank you|thx|great|perfect|ok(ay)?|cool)\b[\s!.]*$/.test(q)) command = 'thanks';
    else if (/\b(cancel|delete)\b.*\b(appointment|booking|consultation|call|it)\b/.test(q) || q === 'cancel') command = 'cancel-booking';
    else if (/\b(reschedul\w*|move|change|another time|different time|later time)\b.*\b(appointment|booking|consultation|time|call|slot)\b/.test(q) || /^(reschedule|another time)\b/.test(q)) command = 'reschedule';
    else if (/\b(remove|without|exclude|drop|not)\b.*\bparents\b/.test(q)) command = 'remove-parents';
    else if (/\b(add|include|also|too|as well|plus|along with)\b.*\b(parents|mother|father|mum|dad)\b|\b(parents|mother|father|mum|dad)\b.*\b(too|as well|also)\b/.test(q)) command = 'add-parents';
    else if (/\b(buy|purchase|pay|payment|checkout|sign me up)\b/.test(q)) command = 'purchase';
    else if (/\b(who|which advisor|who will)\b.*\b(call|advisor|speak|talk)\b/.test(q)) command = 'advisor';
    else if (/\b(my requirements|my details|my profile|what.*told you|remember|summary)\b/.test(q)) command = 'profile';
    else if (/\b(update|edit|correct|change)\b.*\b(requirements|details|family|cover|city)\b/.test(q) && !/parents|myself|senior|\d|mumbai|delhi|chennai|hyderabad|bengaluru|lakh|crore/.test(q)) command = 'edit';
    else if (/guarantee|definitely|will.*(approved|eligible)|am i eligible|underwrit|claim.*(pay|accept)|are you sure/.test(q)) command = 'uncertain';
    else if (/\b(compare|comparison|versus|difference|vs|which is better|floater)\b/.test(q)) command = 'compare';
    else if (/\b(wait|waiting|pre.?existing|diabet\w*|existing condition)\b/.test(q)) command = 'waiting';
    else if (/matern|pregnan|birth|newborn|baby/.test(q)) command = 'maternity';
    else if (/\b(exclusion|excluded|conditions|not covered|covered|co.?pay|deductible|room rent|inclusions?)\b/.test(q)) command = 'conditions';
    else if (/\b(premium|price|cost|quote|how much)\b/.test(q)) command = 'premium';
    else if (/cashless|hospital|network/.test(q)) command = 'cashless';
    else if (/\b(source|evidence|prove|cite|citation|incorrect|wrong|challenge)\b/.test(q)) command = 'sources';
    else if (/\b(book|appointment|consultation|speak|advisor|schedule|call me)\b/.test(q)) command = 'book';
    else if (/\b(plan|category|categories|recommend|suitable|options|cover|insurance)\b/.test(q)) command = 'categories';
    else command = 'unknown';
    // Extract explicit corrections only. Never infer medical history, ages or eligibility.
    const patch: Record<string, string> = {};
    // A question about something else ("what's the weather in Chennai?") is not a change of requirements.
    const offTopic = command === 'unknown' && (/\?$/.test(q) || /^(what|how|why|when|where|who|is|are|does|do|can)\b/.test(q));
    // A question that mentions someone ("is diabetes covered for my dad?") asks about them; it doesn't change who needs cover.
    const asking = /\?\s*$/.test(q) || /^(what|how|why|when|where|who|is|are|does|do|can|could|will|would|should)\b/.test(q);
    if (!offTopic && !asking && !['add-parents', 'remove-parents'].includes(command)) {
      if (/\b(parents|mother|father|mum|dad)\b/.test(q) && !/not (?:my )?parents/.test(q) && (!withParents(f) || /\b(just|only)\b/.test(q))) patch.cover = 'parents';
      else if (/\b(myself|just me|only me)\b/.test(q)) patch.cover = 'self';
      else if (/\b(senior citizen|senior cover)\b/.test(q)) patch.cover = 'senior';
      else if (/\b(my family|wife|husband|spouse|children|kids|family of)\b/.test(q)) patch.cover = 'family';
    }
    const count = offTopic ? null : q.match(/(?:family of|for|we are|we're)\s+(\d+|two|three|four|five|six)(?:\b|\s*people)/) || q.match(/\b(\d+)\s+(?:people|members)\b/);
    if (count) patch.members = String(({ two: 2, three: 3, four: 4, five: 5, six: 6 } as Record<string, number>)[count[1]] || count[1]);
    const sum = offTopic ? null : q.match(/\b(5|10|25|1)\s*(lakh|lakhs|crore)\b/);
    if (sum) patch.sum = sum[1] + ' ' + (sum[2] === 'lakhs' ? 'lakh' : sum[2]);
    const city = offTopic || /weather|temperature|traffic|news/.test(q) ? null : q.match(/\b(chennai|bengaluru|mumbai|delhi|hyderabad)\b/);
    if (city) patch.city = city[1][0].toUpperCase() + city[1].slice(1);
    if (Object.keys(patch).length && !['cancel-booking', 'reschedule', 'uncertain', 'add-parents', 'remove-parents'].includes(command)) {
      const before = { ...f };
      Object.assign(f, patch);
      if (f.members && ['family', 'parents'].includes(f.cover) && (+f.members < 2 || +f.members > 6)) return [reply('This sandbox accepts two to six people in a family or parents enquiry. Review the people to cover; your saved requirements are unchanged.', { type: 'enquiry', values: before })];
      if (f.cover === 'self' || f.cover === 'senior') { f.members = '1'; delete f.parents; }
      if (f.cover === 'parents' && !count) f.members = '2';
      m.enquiry = encode(f);
      m.enquiryReady = Boolean(f.cover && f.sum && f.city);
      clearPending(m);
      tr.call('qualify', { ...patch }, 'Requirements updated in this session', 'Applied the customer’s explicit corrections', 'update_enquiry');
      patched = true;
      if (['unknown', 'categories'].includes(command)) command = 'profile';
    }
  }
  if (!command) return undefined;
  const cap = available(c, 'consult') ? 'consult' : 'book';
  const booked = m.bookingStatus === 'booked';
  const kept = booked ? ' Your appointment is unchanged; the advisor will see the update.' : '';

  if (command === 'start') {
    mark(m, 'start');
    return [reply(f.cover ? 'Here are your requirements so far. Change anything, then send it.' : 'Happy to help. Tell me a little about who needs cover. Nothing about anyone’s health is asked here.', { type: 'enquiry', values: f })];
  }
  if (command.startsWith('set:')) {
    const [key, value] = command.slice(4).split('=');
    const allowed: Record<string, string[]> = { sum: ['5 lakh', '10 lakh', '25 lakh', '1 crore'], city: ['Chennai', 'Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad'], needs: Object.keys(needLabels) };
    if (!allowed[key]?.includes(value)) return undefined;
    if (key === 'needs') { const list = (f.needs || '').split(',').filter(Boolean); if (!list.includes(value)) list.push(value); f.needs = list.join(','); mark(m, 'needs'); } else f[key] = value;
    m.enquiry = encode(f); m.enquiryReady = Boolean(f.cover && f.sum && f.city); clearPending(m);
    tr.call('qualify', { [key]: value }, 'Requirements updated in this session', 'Recorded the customer’s answer', 'update_enquiry');
    command = 'profile'; patched = true;
  }
  if (command === 'greet') return [reply('Hello. I can explain cover types, waiting periods and what plans commonly include, keep track of your requirements, and arrange a call with an advisor.')];
  if (command === 'thanks') return [reply(booked ? 'You’re welcome. Your appointment is in place; you can change or cancel it here at any time.' : 'You’re welcome. Ask me anything else about cover, or arrange a call when you’re ready.')];
  if (command === 'purchase') return [reply('Buying a policy or making a payment isn’t part of this sandbox. An advisor takes you through the plan, the proposal form and payment.')];
  if (command === 'edit') return [reply('Change any detail below. An existing appointment stays as booked until you explicitly change or cancel it.', { type: 'enquiry', values: f })];
  if (command === 'advisor') {
    const a = advisorFor(f);
    return [reply(booked ? `${String(m.offeredAdvisor || a.name)} will call you at the time you booked. Advisors here are sample people.` : f.cover ? `For ${coverYou[f.cover] ?? 'your requirements'}${f.parents === 'yes' ? ' with your parents' : ''}, the enquiry would go to ${a.name}, the sample ${a.role}.` : 'That depends on who needs cover. Tell me who you’re exploring cover for and I’ll show who would take the call.')];
  }
  if (command === 'add-parents' || command === 'remove-parents') {
    const adding = command === 'add-parents';
    if (adding && withParents(f)) return [reply('Your parents are already part of this enquiry.')];
    if (!adding && f.parents !== 'yes') return [reply(f.cover === 'parents' ? 'This enquiry is for your parents. To change who needs cover, edit your requirements.' : 'Your parents aren’t part of this enquiry, so nothing changed.')];
    if (adding && !f.cover) { mark(m, 'parents'); return [reply('Let’s include your parents. Check the number of people in total, including them, and the rest of your requirements.', { type: 'enquiry', values: { cover: 'family', parents: 'yes', members: '4' } })]; }
    const members = adding ? (f.cover === 'self' ? 3 : (+f.members || 2) + 2) : Math.max(2, (+f.members || 4) - 2);
    if (members > 6) return [reply('This sandbox accepts up to six people in one enquiry. Edit your requirements to choose who to include.', { type: 'enquiry', values: { ...f, parents: 'yes' } })];
    if (adding) { f.cover = 'family'; f.parents = 'yes'; } else delete f.parents;
    f.members = String(members);
    m.enquiry = encode(f); clearPending(m); mark(m, 'parents');
    tr.call('qualify', { parents: adding ? 'added' : 'removed', members }, 'Requirements updated in this session', 'Applied the customer’s change without restarting', 'update_enquiry');
    if (!adding) { tr.value('The enquiry follows the customer’s change without starting over.'); return [reply(`Done. Your parents are no longer in this enquiry; it now covers ${members} people.${kept}`, { type: 'table', title: 'Your enquiry', columns: ['Preference', 'Your details'], rows: profile(f).map(cells => ({ cells })) })]; }
    mark(m, 'compare');
    return [reply(`Done. Your parents are now part of this enquiry, so it covers ${members} people.${kept} When parents join, it’s worth comparing one shared family floater with separate cover for them.`), ...options(c, tr, f, 'Plans differ in waiting periods, co-payments and coverage levels, so here are the categories again with your parents in mind.')];
  }
  if (command.startsWith('prefer:')) {
    const id = command.slice(7);
    if (!interestLabels[id]) return undefined;
    f.interest = id; m.enquiry = encode(f);
    tr.call('qualify', { interest: id }, 'Preference recorded', 'Recorded which category the customer wants to discuss', 'update_enquiry');
    tr.value('The advisor knows which category to start with.');
    return [reply(`Noted: you’d like to discuss ${interestLabels[id].toLowerCase()}. That’s a preference, not a recommendation; the advisor confirms what fits and what you’re eligible for.${kept}`)];
  }
  if (command === 'profile') {
    tr.value('The enquiry keeps the customer’s latest requirements.');
    const rows = profile(f).map(cells => ({ cells }));
    const ask = missing(f, m);
    // While details are still missing, a short acknowledgement and the next question; the enquiry panel shows the rest.
    if (patched && ask) return [reply(`Noted.${kept} ${ask.question}`)];
    const head = (!Object.keys(f).length ? 'You haven’t given me any requirements yet.' : patched ? `Updated.${kept} Here are your requirements now.` : 'Here are your current requirements. These are preferences, not confirmed policy benefits.') + (ask ? ' ' + ask.question : '');
    const table = reply(head, { type: 'table', title: 'Your enquiry', columns: ['Preference', 'Your details'], rows, note: booked ? 'Your existing appointment is unchanged.' : 'No appointment confirmed.' });
    return patched && seenOf(m).has('compare') ? [table, ...options(c, tr, f, 'The cover categories, updated for your new requirements:')] : [table];
  }
  if (command === 'compare') { m.lastTopic = 'Cover categories'; mark(m, 'compare'); return [comparison(f), ...options(c, tr, f, 'Which would you like to discuss with an advisor? Choosing one records a preference, not a recommendation.')]; }
  if (command === 'categories') { m.lastTopic = 'Cover categories'; mark(m, 'compare'); return options(c, tr, f); }
  if (['waiting', 'conditions', 'maternity'].includes(command)) {
    m.lastTopic = command === 'waiting' ? 'Waiting periods' : command === 'maternity' ? 'Maternity cover' : 'Inclusions and exclusions';
    mark(m, command);
    tr.value('The answer separates sample general guidance from unknown personal coverage.');
    return policy(c, tr, command as 'waiting' | 'conditions' | 'maternity', f);
  }
  if (['premium', 'cashless', 'sources', 'uncertain'].includes(command)) {
    const keys: (keyof typeof insuranceSources)[] = command === 'sources' ? ['family', 'conditions'] : command === 'uncertain' && withParents(f) ? ['parents'] : ['conditions'];
    const sources = keys.map(k => readSource(c, tr, k));
    const answers: Record<string, string> = {
      premium: 'I can record your preferred cover amount, but I can’t calculate a verified premium here. An advisor needs the selected plan, ages, health disclosures and underwriting assessment. No price is invented in this demo.',
      cashless: 'Cashless treatment depends on the hospital, the policy and authorisation for the claim. I don’t have a live hospital network or your policy details, so I can’t confirm a hospital or guarantee cashless treatment.',
      sources: 'You’re right to check. These are sample guidance summaries, not your policy contract. I haven’t verified any individual eligibility or coverage. Use the original sources below and ask an advisor to check the exact wording.',
      uncertain: 'I can’t guarantee eligibility, underwriting acceptance, a premium or claim payment. Those require the insurer’s assessment and your policy documents. I can help you prepare the questions to ask an advisor.',
    };
    m.lastTopic = command; mark(m, command);
    tr.value('The answer separates sample general guidance from unknown personal coverage.');
    return [reply(answers[command], { type: 'sources', sources })];
  }
  if (command === 'followup') {
    if (!available(c, 'tickets')) return [reply('Follow-up creation is not included in this configuration. The answer and sources remain in your session.')];
    return prepare(m, tr, 'followup', 'Create a simulated follow-up?', [['Topic', String(m.lastTopic || 'Policy question')], ['Queue', 'Policy service'], ['Requirement', 'Check exact policy wording and schedule']], reply('The follow-up is prepared in the sandbox.', { type: 'done', title: 'Policy follow-up prepared', lines: [['Topic', String(m.lastTopic || 'Policy question')], ['Next step', 'Advisor to verify policy documents']], note: 'Simulated record. No CRM or customer was contacted.' }), [{ cap: 'tickets', tool: 'create_followup', input: { topic: String(m.lastTopic || 'Policy question') }, output: 'Follow-up prepared in session', business: 'Recorded the question and its source context' }], { followupTopic: String(m.lastTopic || 'Policy question') });
  }
  if (command === 'enquiry') {
    const entered = parse(arg);
    if (!coverLabels[entered.cover] || !['5 lakh', '10 lakh', '25 lakh', '1 crore'].includes(entered.sum) || !['Chennai', 'Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad'].includes(entered.city) || (['family', 'parents'].includes(entered.cover) && (!/^\d+$/.test(entered.members) || +entered.members < 2 || +entered.members > 6))) return [reply('Please review the cover, people and city. This sandbox accepts two to six people for family or parents enquiries.', { type: 'enquiry', values: entered })];
    if (['self', 'senior'].includes(entered.cover)) { entered.members = '1'; }
    if (entered.cover !== 'family' || entered.parents !== 'yes') delete entered.parents;
    delete f.parents;
    Object.assign(f, entered); m.enquiry = encode(f); m.enquiryReady = true; m.score = f.when === 'exploring' ? 'Exploring · no callback requested' : 'Ready for an advisor';
    clearPending(m);
    tr.call('qualify', f, String(m.score), 'Recorded the customer’s stated requirements', 'score_lead');
    tr.value('A structured enquiry is ready for an advisor to review.');
    if (f.when === 'exploring' || booked) return [reply(booked ? 'Your requirements are updated. Your existing appointment is unchanged.' : 'Your preferences are saved. You can explore cover without arranging a call.', { type: 'table', title: 'Your enquiry', columns: ['Preference', 'Your details'], rows: profile(f).map(cells => ({ cells })) })];
    command = 'book';
  }
  if (command === 'book' || command === 'reschedule') {
    if (!available(c, cap)) return [reply('This configuration cannot book consultations. You can continue with the policy questions and sources.')];
    if (!f.cover || !f.city || !f.sum) return [reply('Before we find an advisor, complete the enquiry so they have the details you want to discuss.', { type: 'enquiry', values: f })];
    if (command === 'reschedule' && !booked) return [reply('There’s no confirmed appointment to change. You can arrange one when you’re ready.')];
    if (command === 'book' && booked) return [reply('You already have an appointment. You can change it or cancel it.')];
    const advisor = advisorFor(f);
    const times = command === 'reschedule' ? ['Thu 10:00', 'Thu 15:00', 'Fri 11:30'] : ['Tue 11:00', 'Tue 16:30', 'Wed 10:00'];
    m.offeredSlots = JSON.stringify(times); m.offeredAdvisor = advisor.name; m.rescheduling = command === 'reschedule';
    if (available(c, 'route')) tr.call('route', { cover: f.cover, city: f.city }, advisor.name, 'Matched a sample advisor to the enquiry', 'assign_owner');
    tr.call(cap, { advisor: advisor.name, calendar: 'illustrative week' }, JSON.stringify(times), 'Read free times from the sandbox calendar', 'find_slots');
    return [reply(`${advisor.name}, the sample ${advisor.role}, can discuss your requirements. ${command === 'reschedule' ? 'Your current time stays booked until you confirm a new one.' : 'Pick a time; you’ll review it before anything is booked.'}`, { type: 'slots', title: 'Sample availability · ' + advisor.name, advisor: advisor.name + ', ' + advisor.role, slots: times.map((label, i) => ({ label, detail: '20 min · phone · IST', action: 'slot:' + i })) })];
  }
  if (command === 'slot') {
    const times: string[] = JSON.parse(String(m.offeredSlots || '[]'));
    const time = times[Number(arg)];
    if (!time || !/^\d+$/.test(arg)) return [reply('That time is no longer available in this session. Please refresh the sample availability.', undefined, [chip('Find times', booked ? 'reschedule' : 'book')])];
    const a = advisorFor(f);
    const advisor = String(m.offeredAdvisor || a.name), changed = Boolean(m.rescheduling);
    const lines: [string, string][] = [['Consultation', time + ' · 20 min · phone · IST'], ['Advisor', advisor], ...profile(f), ['Lead score', String(m.score || 'Requirements collected')]];
    return prepare(m, tr, 'booking', changed ? 'Change this consultation?' : 'Book this consultation?', lines.slice(0, 3), reply(changed ? 'Your appointment has been moved.' : 'Your consultation is booked. You can keep exploring or change your requirements.', { type: 'done', title: changed ? 'Consultation rescheduled' : 'Consultation booked', lines, note: 'Sandbox calendar only. No real advisor, calendar or CRM was contacted.' }), [{ cap, tool: changed ? 'reschedule_consultation' : 'book_consultation', input: { slot: time, advisor }, output: changed ? 'Sandbox appointment changed' : 'Sandbox appointment created', business: changed ? 'Replaced the confirmed sandbox appointment' : 'Recorded a confirmed sandbox appointment' }], { bookingStatus: 'booked', booking: JSON.stringify(lines), bookingVersion: Number(m.bookingVersion || 0) + 1, offeredSlots: '[]', rescheduling: false });
  }
  if (command === 'cancel-booking') {
    if (!booked) return [reply('There’s no confirmed appointment to cancel. Nothing was changed.')];
    return prepare(m, tr, 'cancel-booking', 'Cancel this appointment?', JSON.parse(String(m.booking)).slice(0, 2), reply('Your appointment is cancelled. Your requirements are kept.', { type: 'done', title: 'Consultation cancelled', lines: [['Status', 'Cancelled'], ['Requirements', 'Kept in this session']], note: 'Sandbox only. No real appointment was affected.' }), [{ cap, tool: 'cancel_consultation', input: { appointment: String(m.bookingVersion) }, output: 'Sandbox appointment cancelled', business: 'Cancelled the appointment and kept the enquiry' }], { bookingStatus: 'cancelled', offeredSlots: '[]' });
  }
  return [reply('I don’t have enough verified information to answer that. Here I can explain cover types, waiting periods and what plans commonly include, keep your requirements up to date, and arrange or change a call with an advisor.')];
}
