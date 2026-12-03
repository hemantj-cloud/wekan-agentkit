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
