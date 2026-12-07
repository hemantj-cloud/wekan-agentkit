# M23: Knowledge ingestion, website crawl and client files (Phase 3, R3/R4)

**Status:** Not started · **Started:** – · **Completed:** –
**Depends on:** M20 · **Unlocks:** –
**Design:** [docs/phase3/00-design.md](../phase3/00-design.md)

## Routes and API

| API | Change |
|---|---|
| `POST /api/clients/:id/files` | upload to blob storage → `client_files` |
| `/api/runtime/knowledge/search` | tenant-scoped retrieval for the Knowledge template |

## Source (read-only)
- `persona-ai/backend/src/services/rag/` (connectors, extract, OCR, chunker, embeddings, retrieval, `tenant.ts`), `adapters/crawler/crawl4ai.client.ts`

## Tasks
- [ ] Choose blob storage (Vercel Blob or S3-compatible); record the decision.
- [ ] `client_files` table (moved here from M02/M16); migrate the bounded text in `clients.data.files`.
- [ ] RAG pipeline port with per-client tenants; queues inline when no Redis (persona behaviour).
- [ ] Crawl4AI hosting decision; multi-page crawl behind the existing SSRF guards (one guard module, not two).
- [ ] Knowledge template's `search_documents` answers from real sources with citations.

## Honesty labels removed by this milestone
Knowledge template's sandbox sources (for clients with real sources).

## Done when
- [ ] A Knowledge solution answers with citations from a client's uploaded files and crawled pages, scoped to that client.
- [ ] The definition of done in [00-migration-rules.md](00-migration-rules.md) §5 is met; CI green; deployed; production e2e passes.

## Session log
| Date | Done | Next |
|---|---|---|
