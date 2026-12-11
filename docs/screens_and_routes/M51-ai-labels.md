# M51: Text written by the model says so

**Status:** Code on branch `m51-ai-labels` (on top of M50); not committed or deployed · **Written:** 2026-12-11 · **Decision (owner):** label it on agency screens and in the proposal brief.

- [x] Accepted requirements and rewordings keep `by: 'ai'`; the accepted opening paragraph is kept as `aiIntro`.
- [x] "Written by AI" in the requirement lists, the pricing note on custom requirements, the brief (Markdown and PDF) and its row in Proposal resources.
- [x] Domain test; typecheck, domain and frontend tests, build.
- [x] Browser check with `AI_MODE=full` at 1440×900 and 390×844.

Already labelled before this: homepage findings, the AI order of solutions, pending "AI suggestion" cards. The reading screen needs no label: it moves on as soon as the read arrives, before its findings are visible.

Limits: text accepted before this change has no record of where it came from, so it stays unlabelled. A rewritten opening paragraph loses the label (it is the agency's text). Shared proposal versions never change. Capabilities the model suggested are catalogue text, so they aren't labelled.

## 2026-12-11: every model call is visible (owner: "whatever content processed by LLM or any call that goes to the LLM should display as processed by AI")

| Model call | What the screen shows |
|---|---|
| Website findings | "Summarised by AI from the website" on the read and each finding |
| Solution order | "Ordered by AI from the evidence" |
| Suggested capabilities, requirements, wording, opening paragraph, revision areas | "AI suggestion" cards |
| Accepted capabilities (onboarding and Discovery) | "Added from an AI suggestion" while on (`Draft.aiCaps` → `Project.aiCaps`) |
| Accepted requirements, wording, opening paragraph | "Written by AI", also in the brief |
| Accepted revision areas | "Added from an AI suggestion: …" (`RevisionDraft.aiAreas`) |
| Typed demo message | "Read by AI" under it |
| Question about a solution | "Written by AI" under the answer |
| Text sent to the model: client notes, the problem field, the client's change request | "Read by AI" next to the field |

Labels appear only when the model can run for that visitor (`GET /api/ai/mode`); a fallback answer is never labelled as AI.
