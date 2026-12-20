import { cases, topics, ideaProblem, pointProblem } from '../landing';
import { z } from 'zod';
import { intakeLimits } from '../model';
import { templateIds } from '../catalogue';

/** Request/response shapes shared by the backend (validation) and the frontend (types). */

const str = (max: number) => z.string().max(max);
const iso = z.string().max(40);
/** A template the catalogue offers today (D26). Retired ids are refused on new writes (M47; closes TD-T6). */
export const TemplateIdSchema = z.enum(templateIds);

/** v34's onboarding stages; a tab still open on a v18 stage is mapped forward (as `legacyStages` in model.ts). */
const oldStages: Record<string, string> = { questions: 'opportunities', preview: 'opportunities', economics: 'save' };
export const DraftStageSchema = z.preprocess(v => typeof v === 'string' ? oldStages[v] ?? v : v, z.enum(['client', 'reading', 'extra', 'opportunities', 'save']));

const ProductSchema = z.object({ title: str(300), price: str(60), image: str(1000).optional(), url: str(1000).optional(), available: z.boolean().optional(), detail: str(300).optional() });
const TechSchema = z.object({ name: str(80), kind: z.enum(['platform', 'booking', 'chat', 'crm', 'email']), evidence: str(500) });
/** A finding about the client: titled, with where it came from. `quote` is verbatim homepage text; `by: 'ai'` marks one an AI wrote (its quote was checked). */
export const SiteFindingSchema = z.object({
  title: str(120).optional(), text: str(600), source: str(120), url: str(2000).optional(),
  icon: z.enum(['business', 'service', 'quote', 'catalogue', 'booking', 'team', 'note']), quote: str(600).optional(), by: z.enum(['ai', 'rules', 'edited', 'manual', 'excerpt']).optional(),
});
export const SiteReadSchema = z.object({
  status: z.enum(['read', 'failed', 'unavailable']),
  url: str(2000).optional(), title: str(500).optional(), description: str(2000).optional(), siteName: str(300).optional(),
  headings: z.array(str(300)).max(60).optional(), links: z.array(str(2000)).max(200).optional(), excerpt: str(20000).optional(),
  tech: z.array(TechSchema).max(30).optional(), products: z.array(ProductSchema).max(60).optional(), productSource: str(300).optional(),
  error: str(500).optional(), at: iso,
  themeColor: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
  findings: z.array(SiteFindingSchema).max(6).optional(),
  summary: z.enum(['ai', 'rules']).optional(), retryable: z.boolean().optional(),
  pages: z.array(z.object({ url: str(2000), title: str(300).optional(), text: str(6000) })).max(7).optional(),
  /** Set only by the server, for the labelled sample business (Path B). */
  prepared: str(300).optional(),
  sources: z.array(z.object({ label: str(200), url: str(2000) })).max(6).optional(),
});

const EvidenceSchema = z.object({ url: str(2000).url().regex(/^https?:\/\//i), excerpt: str(600).min(1) });
const ParaSchema = z.object({ headline: str(200), subtext: str(600), bold: str(300).min(1) });
export const PointSchema = ParaSchema.extend({ topic: z.enum(topics), evidence: EvidenceSchema, icon: SiteFindingSchema.shape.icon, source: str(120).optional(), by: SiteFindingSchema.shape.by, finding: z.number().int().min(0).max(100) }).refine(p => !pointProblem(p, ''));
export const IdeaCopySchema = z.object({
  evidence: EvidenceSchema.optional(),
  whatIf: z.array(z.object({ category: z.enum(cases), question: str(200), answer: str(400), bold: str(300) })).length(3),
  aiType: z.enum(['AI assistant', 'AI agent', 'AI workflow']), headline: str(200), description: str(600),
  problem: ParaSchema.extend({ stat: z.object({ value: str(20), text: str(300), source: str(200) }).optional() }), solution: ParaSchema,
  steps: z.array(z.object({ actor: str(40), kind: z.enum(['customer', 'ai', 'staff']), text: str(300) })).min(1).max(6),
  beforeAfter: z.array(z.object({ label: str(80), before: str(80), after: str(40), count: z.enum(['customer', 'ai', 'staff']) })).min(1).max(5),
  does: z.array(str(120)).max(4), doesnt: z.array(str(120)).max(4),
}).refine(c => !ideaProblem(c, ''));

const ClientFileSchema = z.object({ name: str(260), size: z.number().nonnegative().max(intakeLimits.fileBytes), type: str(120), text: str(intakeLimits.characters).optional() });
export const ClientSchema = z.object({
  id: str(64), name: str(120), website: str(300), told: z.array(str(500)).max(20), note: str(5000),
  contextFindings: z.array(SiteFindingSchema).max(5).optional(),
  site: SiteReadSchema.optional(), createdAt: iso, origin: z.literal('imported').optional(), findings: z.array(SiteFindingSchema).max(6).optional(),
  answers: z.record(str(60), str(60)).optional(),
  files: z.array(ClientFileSchema).max(intakeLimits.files).optional(),
  links: z.array(str(300)).max(10).optional(),
  linkPages: z.array(z.object({ url: str(300), text: str(intakeLimits.characters) })).max(intakeLimits.links).optional(),
  nameEdited: z.boolean().optional(), sample: z.boolean().optional(),
  points: z.object({ key: str(40), items: z.array(PointSchema).length(4).refine(items => items.every((p, i) => p.topic === topics[i])), by: z.enum(['ai', 'rules']) }).optional().catch(undefined),
  ideas: z.record(str(40), z.object({ key: str(40), copy: IdeaCopySchema, by: z.enum(['ai', 'rules']) })).optional().catch(undefined),
});

const withinContextLimit = (c: z.infer<typeof ClientSchema>) =>
  [...(c.files ?? []), ...(c.linkPages ?? [])].reduce((n, item) => n + (item.text?.length ?? 0), 0) <= intakeLimits.characters;
const contextLimitMessage = 'Keep files and pages under 200,000 characters in total.';

const ProgressSchema = z.object({
  viewed: z.array(str(20)).max(10), done: z.array(str(20)).max(10), opened: z.array(str(60)).max(50).optional(), interactions: z.number().int().nonnegative().optional(),
});

/** Estimates are validated as plain JSON objects; their arithmetic lives in pricing.ts. */
const JsonObject = z.record(z.string().max(60), z.unknown());

export const DraftSchema = z.object({
  stage: DraftStageSchema,
  contextFindings: z.array(SiteFindingSchema).max(5).optional(),
  client: ClientSchema.refine(withinContextLimit, contextLimitMessage),
  templateId: str(40),
  startedAt: iso, updatedAt: iso,
  qStep: z.number().int().min(0).max(10),
  estimates: z.record(str(40), JsonObject),
  caps: z.record(str(40), z.array(str(60)).max(40)),
  aiCaps: z.record(str(40), z.array(str(60)).max(40)).optional(),
  progress: z.record(str(40), ProgressSchema),
  activeMs: z.number().nonnegative(),
  firstValueMs: z.number().nonnegative().optional(),
  economicsSeen: z.boolean().optional(),
  problems: z.record(str(40), str(2000)).optional(),
  assembled: z.boolean().optional(),
  agency: z.object({ focus: z.enum(['web', 'marketing', 'ecommerce', 'software', 'automation']).optional(), developers: z.enum(['yes', 'some', 'no']).optional() }).optional(),
});

/** The client sends the whole draft; the server validates, clamps activeMs growth and enforces the stage guard. */
export const PutDraftRequest = z.object({ draft: DraftSchema, activeMsDelta: z.number().min(0).max(60_000).default(0) });
export const DraftResponse = z.object({ draft: DraftSchema });
export const SiteReadRequest = z.object({ refresh: z.boolean().optional(), retry: z.boolean().optional(), url: str(300).min(1) });
export const SiteReadResponse = z.object({ site: SiteReadSchema });
export const SaveRequest = z.object({ agencyName: str(120).trim().min(1), ownerName: str(120).trim().default('') });
export const SaveResponse = z.object({ workspaceId: z.string(), clientId: z.string().nullable(), workId: z.string().nullable(), projectId: z.string().nullable().optional(), redirect: z.string() });

export const UserSchema = z.object({ id: z.string(), email: z.string(), name: z.string(), picture: z.string().nullable() });
export const MeResponse = z.object({
  user: UserSchema.nullable(),
  workspace: z.object({ id: z.string(), name: z.string(), owner: z.string() }).nullable(),
  /** The open onboarding draft for this session, if any. `empty` when nothing has been typed yet. */
  openDraft: z.object({ stage: DraftStageSchema, empty: z.boolean() }).nullable(),
});
export const ApiErrorSchema = z.object({ error: z.object({ code: z.string(), message: z.string() }) });

export type DraftDTO = z.infer<typeof DraftSchema>;
export type PutDraftBody = z.input<typeof PutDraftRequest>;
export type SaveBody = z.input<typeof SaveRequest>;
export type SaveResult = z.infer<typeof SaveResponse>;
export type Me = z.infer<typeof MeResponse>;
export type User = z.infer<typeof UserSchema>;
export type ApiError = z.infer<typeof ApiErrorSchema>;

/* ---------------- Phase 2: workspace ---------------- */

const num = (max: number) => z.number().finite().min(0).max(max);
export const ConnectionSchema = z.enum(['none', 'requested', 'sandbox', 'unavailable']);
export const ConfigSchema = z.object({
  capabilities: z.array(str(60)).max(40), assistantName: str(60), contact: str(200), approval: z.boolean(), dataAccess: z.boolean(),
  connections: z.record(str(40), ConnectionSchema),
  rules: z.record(str(40), z.number().finite()).optional(),
  systems: z.record(str(40), str(120)).optional(),
});
export const EstimateSchema = z.object({
  volume: num(1e8), inputTokens: num(1e7), outputTokens: num(1e7),
  model: z.enum(['haiku', 'sonnet', 'opus', 'gemini', 'gpt']), plan: z.enum(['free', 'pro']), rate: num(1e5),
  builder: z.enum(['team', 'consultation', 'implementation']),
  help: z.object({ consultation: z.boolean().optional(), implementation: z.boolean().optional() }).optional(),
  consultHours: num(1e4), consultRate: num(1e5), implShare: num(100), implRate: num(1e5), oneTimeExtras: num(1e8), monthlyExtras: num(1e8), maintenanceHours: num(1e4),
  setupPrice: num(1e8).optional(), monthlyPrice: num(1e8).optional(),
  extraHours: num(1e4).optional(),
  targets: z.object({ setup: z.number().finite().min(0).max(99), monthly: z.number().finite().min(0).max(99) }).optional(),
  value: z.record(str(60), z.number().finite()),
});
export const StageSchema = z.enum(['earnings', 'build', 'test', 'preview', 'deploy', 'verify', 'maintain']);
export const EnvSchema = z.enum(['development', 'staging', 'production']);
/** Responses carry whole domain records; the server owns their inner fields (tests, releases, log), so they pass through. */
export const WorkSchema = z.object({ id: z.string(), clientId: z.string(), templateId: z.string(), stage: StageSchema, config: ConfigSchema, estimate: EstimateSchema, releases: z.array(z.object({ version: z.number() }).passthrough()) }).passthrough();
export const ExpenseSchema = z.object({ id: z.string(), clientId: z.string(), workId: z.string().optional(), label: z.string(), amount: z.number(), kind: z.enum(['one-time', 'monthly']), at: z.string() });
export const AgencySchema = z.object({ focus: z.enum(['web', 'marketing', 'ecommerce', 'software', 'automation']).optional(), developers: z.enum(['yes', 'some', 'no']).optional() });
/** Settings → Agency, Branding and Commercial defaults (M39). Blank = illustrative defaults. Notifications (D29) and Team (Q-V6) are out. */
export const SettingsSchema = z.object({
  website: str(200).trim().optional(),
  logoText: str(60).trim().optional(),
  brandColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  rate: z.number().int().min(0).max(100_000).optional(),
  setupMargin: z.number().int().min(0).max(95).optional(),
  monthlyMargin: z.number().int().min(0).max(95).optional(),
  validDays: z.number().int().min(1).max(365).optional(),
}).strict();
export const WorkspaceResponse = z.object({
  workspace: z.object({ id: z.string(), name: z.string(), owner: z.string(), agency: AgencySchema, settings: SettingsSchema.default({}), clients: z.array(ClientSchema.passthrough()), work: z.array(WorkSchema),
    projects: z.array(z.lazy(() => ProjectSchema)).default([]), expenses: z.array(ExpenseSchema) }),
  /** Clients without a solution → their strongest evidence-backed template, ranked on the server. */
  matches: z.record(z.string(), z.object({ templateId: z.string(), reason: z.string() })),
});
export type WorkspaceDTO = z.infer<typeof WorkspaceResponse>;

/* ---------------- Phase 2: clients (M10) ---------------- */

export const AddClientRequest = z.object({ name: str(120).trim().min(1), website: str(300).trim().default('') });
export const PatchClientRequest = z.object({ name: str(120).trim().min(1).optional(), website: str(300).trim().optional(), note: str(5000).optional(), told: z.array(str(60)).max(20).optional() });
/** Spreadsheet rows (CSV parsed with the domain csvParse, XLSX with xlsxRows in the browser). The server maps and de-duplicates them. */
export const ImportRequest = z.object({ rows: z.array(z.array(str(1000)).max(40)).max(2000), dryRun: z.boolean().default(false) });
export const ImportResponse = z.object({
  /** duplicateOf: the same client (website + name) already exists and the row is skipped. sameSite: names of other clients on that website (branches; added as a separate client). */
  clients: z.array(z.object({ name: z.string(), website: z.string(), note: z.string(), duplicateOf: z.string().nullable(), sameSite: z.array(z.string()) })),
  skipped: z.number().int(), error: z.string(), added: z.number().int(), duplicates: z.number().int(),
});
/** Mutations return the fresh workspace plus where to go next. */
export const MutationResponse = WorkspaceResponse.extend({ clientId: z.string().nullable().optional(), workId: z.string().nullable().optional(), projectId: z.string().nullable().optional(), redirect: z.string().optional() });
export type MutationDTO = z.infer<typeof MutationResponse>;
export type ImportDTO = z.infer<typeof ImportResponse>;

/* ---------------- Phase 2: solutions (M12–M13) ---------------- */

/** The founder edits configuration, estimate, stage and problem wording. Tests, releases, log and preview state are the server's. */
export const PatchWorkRequest = z.object({
  stage: StageSchema.optional(), config: ConfigSchema.optional(), estimate: EstimateSchema.optional(), problem: str(2000).optional(),
  /** Marks the current configuration as experienced in the preview (M13). */
  previewed: z.literal(true).optional(),
});
export const TestRunResponse = MutationResponse.extend({ ms: z.number() });
export type TestRunDTO = z.infer<typeof TestRunResponse>;

export const DeployRequest = z.object({ env: EnvSchema.default('production') });
/** `fail` is the labelled practice failure: the step fails on purpose so the founder can see a resume. */
export const AdvanceRequest = z.object({ fail: z.boolean().default(false) });
export const IncidentPatch = z.object({ reconnected: z.literal(true).optional(), resolved: z.literal(true).optional() });
export const DeployResponse = MutationResponse.extend({ version: z.number().optional(), noop: z.boolean().optional() });
export type DeployDTO = z.infer<typeof DeployResponse>;

/* ---------------- Phase 2: billing (M14) ---------------- */

export const AddExpenseRequest = z.object({
  clientId: z.string().uuid(), workId: z.string().uuid().optional(),
  label: z.string().trim().min(1, 'Describe the expense.').max(80),
  /** Dollars, at most two decimals once stored as cents. */
  amount: z.number().positive('Enter an amount above zero.').max(10_000_000),
  kind: z.enum(['one-time', 'monthly']),
});

/* ---------------- Phase 2: account (M15) ---------------- */

export const PatchWorkspaceRequest = z.object({
  name: str(120).trim().min(1, 'Enter the agency name.').optional(),
  owner: str(120).trim().optional(),
  agency: AgencySchema.optional(),
  /** Replaces the settings (send them whole). */
  settings: SettingsSchema.optional(),
});
/** Deleting needs the workspace name typed back, so a stray click can't do it. */
export const DeleteWorkspaceRequest = z.object({ confirm: str(120) });

/* ---------------- v34 records (M32): projects, scope, proposals, decisions, revisions ----------------
 * The shapes M33 stores in the projects, proposals, proposal_decisions and revisions tables and the v34 routes return.
 * They validate structure only; every rule (staleness, approval, gates) stays in the domain functions.
 */

export const PhaseSchema = z.enum(['idea', 'discover', 'sell', 'deliver', 'live']);
export const DecisionSchema = z.enum(['awaiting', 'changes', 'approved', 'partial', 'declined', 'postponed']);
export const AssetIdSchema = z.enum(['video', 'demo', 'brief', 'estimate']);
const money = num(1e9);

/** A requirement or constraint in the scope of work. */
export const RequirementSchema = z.object({
  id: str(64), text: str(1000).trim().min(1), kind: z.enum(['requirement', 'constraint']), source: z.enum(['agency', 'answer', 'note', 'file']), sourceName: str(300).optional(), confirmed: z.boolean(), by: z.enum(['ai', 'rules', 'edited', 'manual', 'excerpt']).optional(),
});
/** The confirmed scope: when it was confirmed, and the scope fingerprint (`scopeFingerprint`) it was confirmed for. */
export const ScopeConfirmationSchema = z.object({ at: iso, scope: str(20_000) });

/** One decision the agency records on a shared proposal version (append-only in M33). */
export const ProposalDecisionSchema = z.object({
  status: DecisionSchema, at: iso, note: str(2000).optional(), evidence: str(1000).optional(), followUp: str(10).optional(),
  approvedItems: z.array(str(64)).max(20).optional(),
});
/** Input to record a decision: what the agency enters. The server adds the time and applies `recordDecision`. */
export const RecordDecisionRequest = z.object({
  status: DecisionSchema.exclude(['awaiting']),
  note: str(2000).trim().optional(), evidence: str(1000).trim().optional(),
  followUp: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  approvedItems: z.array(str(64)).max(20).optional(),
});

export const ProposalItemSchema = z.object({ workId: str(64), templateId: str(40), name: str(120), capabilities: z.array(str(60)).max(40), setup: money, monthly: money });
/** One version of a proposal: frozen once shared (a later change is a new version). */
export const ProposalVersionSchema = z.object({
  version: z.number().int().min(1), at: iso, scope: str(20_000), items: z.array(ProposalItemSchema).max(20),
  setup: money, monthly: money, validDays: z.number().int().min(1).max(365),
  intro: str(4000), brief: str(100_000), keys: z.record(AssetIdSchema, str(64)),
  sharedAt: iso.optional(), decision: ProposalDecisionSchema.optional(), basis: z.number().int().min(1).optional(),
});

/** The approval in force: the version, scope fingerprint and totals it was given for (`approved`, `agreementStale`). */
export const AgreementSchema = z.object({
  at: iso, scope: str(20_000), setup: money, monthly: money, carried: z.boolean().optional(), proposal: z.number().int().min(1).optional(),
  components: z.array(z.object({ templateId: str(40), name: str(120), capabilities: z.array(str(60)).max(40) })).max(20),
});

const RevisionAnswerSchema = z.union([str(4000), z.array(str(200)).max(40), z.number().finite(), z.object({ setup: money, monthly: money })]);
export const RevisionAreaSchema = z.enum(['capabilities', 'rules', 'systems', 'approval', 'pricing', 'volume', 'delivery', 'assistance', 'proposal', 'deliverables']);
/** A client's requested changes being described (describe → clarify → review). Files are names only; their text stays in the browser. */
export const RevisionDraftSchema = z.object({
  startedAt: iso, fromVersion: z.number().int().min(1), stage: z.enum(['capture', 'clarify', 'review']),
  request: str(10_000), links: z.array(str(300)).max(10), files: z.array(z.object({ name: str(260), size: z.number().nonnegative(), type: str(120) })).max(10), extra: str(10_000),
  answers: z.record(str(120), RevisionAnswerSchema), areas: z.array(RevisionAreaSchema).max(10).optional(), aiAreas: z.array(RevisionAreaSchema).max(10).optional(),
});
/** A revision applied in one write, kept as history. */
export const RevisionRecordSchema = z.object({
  at: iso, fromVersion: z.number().int().min(1), toVersion: z.number().int().min(1), request: str(10_000), changes: z.array(str(1000)).max(100), unsupported: z.array(str(1000)).max(100),
});
export const RevisionReviewSchema = z.object({
  at: iso, version: z.number().int().min(1), steps: z.array(z.enum(['solutions', 'scope', 'economics', 'proposal'])).max(4), kinds: z.array(str(40)).max(20), priced: iso.optional(),
});

/** A project: one client, one solution (v34). `componentIds` are the work records it holds (one for new projects). */
export const ProjectSchema = z.object({
  id: str(64), clientId: str(64), name: str(200), createdAt: iso, updatedAt: iso,
  componentIds: z.array(str(64)).max(10), phase: PhaseSchema, step: str(40).optional(), component: str(64).optional(),
  clientConfirmed: iso.optional(), skipped: z.array(str(120)).max(50).optional(),
  problem: str(2000).optional(), problemConfirmed: iso.optional(), solutionsConfirmed: iso.optional(),
  proposals: z.array(ProposalVersionSchema).max(100).optional(), intro: str(4000).optional(), aiIntro: str(4000).optional(), aiCaps: z.array(str(60)).max(40).optional(), validDays: z.number().int().min(1).max(365).optional(),
  archived: iso.optional(), handover: z.object({ to: str(200), at: iso, note: str(2000).optional() }).optional(),
  process: str(4000).optional(), requirements: z.array(RequirementSchema).max(100).optional(), answers: z.record(str(120), str(2000)).optional(),
  designed: ScopeConfirmationSchema.optional(), agreement: AgreementSchema.optional(),
  revision: RevisionDraftSchema.optional(), revisions: z.array(RevisionRecordSchema).max(100).optional(), revisionReview: RevisionReviewSchema.optional(),
  origin: z.enum(['onboarding', 'workspace', 'template', 'earlier']).optional(),
  starting: z.object({ confirmed: iso.optional() }).optional(),
  lastRoute: str(80).optional(), lastVisit: iso.optional(), welcomed: iso.optional(), sharePrices: z.boolean().optional(),
}).passthrough();
export type ProjectDTO = z.infer<typeof ProjectSchema>;

/* ---------------- v34: projects (M33) ---------------- */

/** A new project for a client and one template (one solution per project). */
/** A new project for an existing client or a new one (matched by website + name, D15), optionally from a template (`projects/new?template=`). */
export const CreateProjectRequest = z.object({
  clientId: z.string().uuid().optional(),
  client: z.object({ name: str(120).trim(), website: str(300).trim().default('') }).optional(),
  templateId: TemplateIdSchema.optional(),
  /** From the client page's opportunity panel (v34 `createProject` seed): what the agency already adjusted. Needs templateId. */
  seed: z.object({ capabilities: z.array(str(60)).max(40).optional(), estimate: EstimateSchema.optional(), progress: ProgressSchema.optional(), problem: str(2000).optional() }).optional(),
}).refine(x => Boolean(x.clientId) !== Boolean(x.client), 'Give an existing client or a new one.');
/**
 * The records a project page changed, all for the project's client (v34's edit functions). The server keeps its own fields and
 * enforces the rules (backend `services/projectSync.ts`).
 */
export const SyncProjectRequest = z.object({
  projects: z.array(ProjectSchema).max(10).default([]),
  client: ClientSchema.passthrough().refine(withinContextLimit, contextLimitMessage).optional(),
  work: z.array(WorkSchema).max(20).default([]),
});
export type SyncProjectBody = z.infer<typeof SyncProjectRequest>;
/** Where the agency is in the project: a v34 stage and step. The server checks the step belongs to the stage. */
export const PatchProjectRequest = z.object({ phase: PhaseSchema.optional(), step: str(40).optional(), component: str(64).optional() });
