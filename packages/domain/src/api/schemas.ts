import { z } from 'zod';

/** Request/response shapes shared by the backend (validation) and the frontend (types). */

const str = (max: number) => z.string().max(max);
const iso = z.string().max(40);

export const DraftStageSchema = z.enum(['client', 'reading', 'questions', 'extra', 'opportunities', 'preview', 'economics', 'save']);

const ProductSchema = z.object({ title: str(300), price: str(60), image: str(1000).optional(), url: str(1000).optional(), available: z.boolean().optional(), detail: str(300).optional() });
const TechSchema = z.object({ name: str(80), kind: z.enum(['platform', 'booking', 'chat', 'crm', 'email']), evidence: str(500) });
export const SiteReadSchema = z.object({
  status: z.enum(['read', 'failed', 'unavailable']),
  url: str(2000).optional(), title: str(500).optional(), description: str(2000).optional(), siteName: str(300).optional(),
  headings: z.array(str(300)).max(60).optional(), links: z.array(str(2000)).max(200).optional(), excerpt: str(20000).optional(),
  tech: z.array(TechSchema).max(30).optional(), products: z.array(ProductSchema).max(60).optional(), productSource: str(300).optional(),
  error: str(500).optional(), at: iso,
});

const ClientFileSchema = z.object({ name: str(260), size: z.number().nonnegative(), type: str(120), text: str(200_000).optional() });
export const ClientSchema = z.object({
  id: str(64), name: str(120), website: str(300), told: z.array(str(500)).max(20), note: str(5000),
  site: SiteReadSchema.optional(), createdAt: iso, origin: z.literal('imported').optional(),
  answers: z.record(str(60), str(60)).optional(),
  files: z.array(ClientFileSchema).max(10).optional(),
  links: z.array(str(300)).max(10).optional(),
});

const ProgressSchema = z.object({
  viewed: z.array(str(20)).max(10), done: z.array(str(20)).max(10), opened: z.array(str(60)).max(50).optional(), interactions: z.number().int().nonnegative().optional(),
});

/** Estimates are validated as plain JSON objects; their arithmetic lives in pricing.ts. */
const JsonObject = z.record(z.string().max(60), z.unknown());

export const DraftSchema = z.object({
  stage: DraftStageSchema,
  client: ClientSchema,
  templateId: str(40),
  startedAt: iso, updatedAt: iso,
  qStep: z.number().int().min(0).max(10),
  estimates: z.record(str(40), JsonObject),
  caps: z.record(str(40), z.array(str(60)).max(40)),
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
export const SiteReadRequest = z.object({ url: str(300).min(1) });
export const SiteReadResponse = z.object({ site: SiteReadSchema });
export const SaveRequest = z.object({ agencyName: str(120).trim().min(1), ownerName: str(120).trim().default('') });
export const SaveResponse = z.object({ workspaceId: z.string(), clientId: z.string(), workId: z.string().nullable(), redirect: z.string() });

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
export const ConnectionSchema = z.enum(['none', 'sandbox', 'unavailable']);
export const ConfigSchema = z.object({
  capabilities: z.array(str(60)).max(40), assistantName: str(60), contact: str(200), approval: z.boolean(), dataAccess: z.boolean(),
  connections: z.record(str(40), ConnectionSchema),
});
export const EstimateSchema = z.object({
  volume: num(1e8), inputTokens: num(1e7), outputTokens: num(1e7),
  model: z.enum(['haiku', 'sonnet', 'opus', 'gemini', 'gpt']), plan: z.enum(['free', 'pro']), rate: num(1e5),
  builder: z.enum(['team', 'consultation', 'implementation']),
  help: z.object({ consultation: z.boolean().optional(), implementation: z.boolean().optional() }).optional(),
  consultHours: num(1e4), consultRate: num(1e5), implShare: num(100), implRate: num(1e5), oneTimeExtras: num(1e8), monthlyExtras: num(1e8), maintenanceHours: num(1e4),
  setupPrice: num(1e8).optional(), monthlyPrice: num(1e8).optional(),
  value: z.record(str(60), z.number().finite()),
});
export const StageSchema = z.enum(['earnings', 'build', 'test', 'preview', 'deploy', 'verify', 'maintain']);
export const EnvSchema = z.enum(['development', 'staging', 'production']);
/** Responses carry whole domain records; the server owns their inner fields (tests, releases, log), so they pass through. */
export const WorkSchema = z.object({ id: z.string(), clientId: z.string(), templateId: z.string(), stage: StageSchema, config: ConfigSchema, estimate: EstimateSchema, releases: z.array(z.object({ version: z.number() }).passthrough()) }).passthrough();
export const ExpenseSchema = z.object({ id: z.string(), clientId: z.string(), workId: z.string().optional(), label: z.string(), amount: z.number(), kind: z.enum(['one-time', 'monthly']), at: z.string() });
export const AgencySchema = z.object({ focus: z.enum(['web', 'marketing', 'ecommerce', 'software', 'automation']).optional(), developers: z.enum(['yes', 'some', 'no']).optional() });
export const WorkspaceResponse = z.object({
  workspace: z.object({ id: z.string(), name: z.string(), owner: z.string(), agency: AgencySchema, clients: z.array(ClientSchema.passthrough()), work: z.array(WorkSchema), expenses: z.array(ExpenseSchema) }),
  /** Clients without a solution → their strongest evidence-backed template, ranked on the server. */
  matches: z.record(z.string(), z.object({ templateId: z.string(), reason: z.string() })),
});
export type WorkspaceDTO = z.infer<typeof WorkspaceResponse>;

/* ---------------- Phase 2: clients (M10) ---------------- */

export const AddClientRequest = z.object({ name: str(120).trim().min(1), website: str(300).trim().default(''), templateId: str(40).optional() });
export const PatchClientRequest = z.object({ name: str(120).trim().min(1).optional(), website: str(300).trim().optional(), note: str(5000).optional(), told: z.array(str(60)).max(20).optional() });
/** Spreadsheet rows (CSV parsed with the domain csvParse, XLSX with xlsxRows in the browser). The server maps and de-duplicates them. */
export const ImportRequest = z.object({ rows: z.array(z.array(str(1000)).max(40)).max(2000), dryRun: z.boolean().default(false) });
export const ImportResponse = z.object({
  /** duplicateOf: the same client (website + name) already exists and the row is skipped. sameSite: names of other clients on that website (branches; added as a separate client). */
  clients: z.array(z.object({ name: z.string(), website: z.string(), note: z.string(), duplicateOf: z.string().nullable(), sameSite: z.array(z.string()) })),
  skipped: z.number().int(), error: z.string(), added: z.number().int(), duplicates: z.number().int(),
});
export const StartWorkRequest = z.object({
  clientId: z.string().uuid(), templateId: str(40), estimate: EstimateSchema.optional(), capabilities: z.array(str(60)).max(40).optional(),
  progress: ProgressSchema.optional(), problem: str(2000).optional(),
});
/** Mutations return the fresh workspace plus where to go next. */
export const MutationResponse = WorkspaceResponse.extend({ clientId: z.string().optional(), workId: z.string().nullable().optional(), redirect: z.string().optional() });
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
});
/** Deleting needs the workspace name typed back, so a stray click can't do it. */
export const DeleteWorkspaceRequest = z.object({ confirm: str(120) });
