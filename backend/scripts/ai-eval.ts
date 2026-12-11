import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { readText } from '@agentkit/domain';
import { readSite } from '../src/services/siteReader';
import { openRouter } from '../src/ai/provider';
import { findingsTask, verbatim } from '../src/ai/tasks';

/**
 * The website-interpretation evaluation (M34, Q-V3): reads each homepage in eval/sites.txt, asks AI_MODEL for findings and
 * measures the share of schema-valid answers and of quotes found word for word on the page. The bar for switching the
 * model on before sign-in: ≥95% schema-valid and 100% of accepted quotes verbatim (accepted findings always are, since the
 * service refuses the rest; the report counts the raw answers). Writes eval/results/<date>-<model>.json.
 * `--pace=MS` waits between sites (free models limit requests per minute); `--detail=FILE` also saves the accepted findings.
 * Usage: npx tsx --env-file=.env scripts/ai-eval.ts [--limit=N] [--pace=MS] [--detail=FILE]. The 30-site run that unlocks anything must use the paid model (D25).
 */
const key = process.env.OPENROUTER_API_KEY, model = process.env.AI_MODEL;
if (!key || !model) throw new Error('OPENROUTER_API_KEY and AI_MODEL are needed');
const limit = Number(process.argv.find(a => a.startsWith('--limit='))?.split('=')[1] ?? Infinity);
const hosts = readFileSync(new URL('../eval/sites.txt', import.meta.url), 'utf8').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#')).slice(0, limit);
const provider = openRouter(key, process.env.PUBLIC_APP_URL ?? 'http://localhost:5180');
const option = (name: string) => process.argv.find(a => a.startsWith('--' + name + '='))?.split('=')[1];
const detail: { host: string; findings: unknown[] }[] = [];
type Row = { accepted?: number; pages?: number; host: string; read: boolean; valid: boolean; findings: number; quotes: number; verbatim: number; latencyMs: number; inputTokens: number; outputTokens: number; costUsd: number; error?: string };
const rows: Row[] = [];
for (const host of hosts) {
  const row: Row = { host, read: false, valid: false, findings: 0, quotes: 0, verbatim: 0, latencyMs: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 };
  try {
    const site = await readSite(host);
    row.read = site.status === 'read';
    row.pages = site.pages?.length ?? 0;
    if (row.read) {
      const { system, user } = findingsTask.prompt({ name: host, site });
      const t = performance.now();
      const c = await provider.complete({ model, system, user, maxTokens: findingsTask.maxTokens, signal: AbortSignal.timeout(60_000) });
      Object.assign(row, { latencyMs: Math.round(performance.now() - t), inputTokens: c.inputTokens, outputTokens: c.outputTokens, costUsd: c.costUsd });
      let raw: unknown; try { raw = JSON.parse(c.text.replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch { /* invalid */ }
      const parsed = findingsTask.schema.safeParse(raw);
      row.valid = parsed.success;
      if (parsed.success) {
        const text = readText(site);
        const kept = findingsTask.repair!(parsed.data, { name: host, site });
        row.accepted = kept.length;
        detail.push({ host, findings: kept });
        row.findings = parsed.data.length;
        row.quotes = parsed.data.filter(f => f.quote).length;
        row.verbatim = parsed.data.filter(f => f.quote && verbatim(f.quote, text)).length;
      }
    }
  } catch (e) { row.error = (e as Error).message; }
  rows.push(row);
  await new Promise(r => setTimeout(r, Number(option('pace') ?? 0)));
  console.log(`${host.padEnd(22)} read=${row.read} pages=${row.pages ?? 0} valid=${row.valid} verbatim=${row.verbatim}/${row.quotes} ${row.latencyMs}ms${row.error ? ' ' + row.error : ''}`);
}
const asked = rows.filter(r => r.read);
const summary = {
  model, at: new Date().toISOString(), sites: rows.length, read: asked.length,
  schemaValidPct: asked.length ? Math.round(1000 * asked.filter(r => r.valid).length / asked.length) / 10 : 0,
  quotesVerbatimPct: asked.reduce((s, r) => s + r.quotes, 0) ? Math.round(1000 * asked.reduce((s, r) => s + r.verbatim, 0) / asked.reduce((s, r) => s + r.quotes, 0)) / 10 : 0,
  costUsd: rows.reduce((s, r) => s + r.costUsd, 0), avgLatencyMs: asked.length ? Math.round(asked.reduce((s, r) => s + r.latencyMs, 0) / asked.length) : 0,
};
if (option('detail')) writeFileSync(option('detail')!, JSON.stringify(detail, null, 1));
const passed = summary.schemaValidPct >= 95;
console.log(JSON.stringify({ ...summary, passedSchemaBar: passed }, null, 1));
mkdirSync(new URL('../eval/results/', import.meta.url), { recursive: true });
writeFileSync(new URL(`../eval/results/${summary.at.slice(0, 10)}-${model.replace(/[^\w.-]+/g, '_')}.json`, import.meta.url), JSON.stringify({ summary, rows }, null, 1));
process.exit(passed ? 0 : 1);
