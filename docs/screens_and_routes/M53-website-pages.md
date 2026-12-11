# M53: Better findings from the website

**Status:** Done · **Date:** 2026-12-11 · **Depends on:** M34, M51 · **Decisions:** D19, D25, D32

Owner: the data read from a client's website should give the "Here's what we learned" screen the important facts.

## What changed

- The website read takes the homepage and up to four more pages of the same website, one each of: about, services or products, pricing, contact (picked by address or link text; `pickPages`, `siteReader.ts`). Each goes through the same public-address guard. Extra pages have a 4 s limit and are left out if they fail, leave the website or have under 100 characters.
- Menus and footers are dropped from page text.
- The AI findings may quote any page read, and say which page it was (`SiteRead.pages`, `readText`). The keyword rules still read the homepage only, so more text cannot create more keyword matches.
- Labels and messages say "website" where more than the homepage is read.

## Measured (30 sites in `backend/eval/sites.txt`, `nvidia/nemotron-3-ultra-550b-a55b:free`, same prompt)

| | Homepage only | With more pages |
|---|---|---|
| Sites readable | 24 | 24 |
| Findings kept (at most 3 a site) | 64 | 65 |
| Findings from a page other than the homepage | 0 | 16 |
| Quotes found word for word in the raw answers | 82.9% | 95.6% |
| Readable sites with no finding | 1 | 0 |
| Average model time | 4.6 s | 7.5 s (longest 44 s; the app stops at 20 s and uses the rules) |

Raw numbers: `backend/eval/results/2026-12-11-nemotron-3-ultra_free-*.json` (local only; that folder is git-ignored). Usefulness was judged by reading a sample, not scored.

## Still weak

- "Repeating work" is often marketing ("seasonal sales"), not staff work. Next: a sharper prompt, measured the same way.
- Six sites block automated reading.
- Pages that need JavaScript to show text give nothing.
- `robots.txt` is not checked.
- The keyword rules can still mislead (a menu's "product catalogue" reads as distribution).

Live demo after deploying, with screenshots: [docs/demo/2026-12-11-stripe](../demo/2026-12-11-stripe/README.md).
