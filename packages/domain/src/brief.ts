import { enabledCapabilities, framingFor, requiredIntegrations, ruleText, ruleValues, rulesFor, templateById } from './catalogue';
import { components, customConnectors, type Project, type Workspace } from './model';
import { economics, published, usd } from './pricing';

/** The label on any sentence the model wrote, on screen and in the brief. */
export const AI_WRITTEN = 'Written by AI';
/** A choice the agency made by accepting an AI suggestion. */
export const AI_SUGGESTED = 'Added from an AI suggestion';
/** Text that is sent to the model when AI is on. */
export const AI_READS = 'Read by AI';

/** The solution brief as Markdown, built only from the project's recorded scope, requirements and prices. */
export function briefMarkdown(state: Workspace, p: Project, opts: { intro?: string; version?: number; validDays?: number } = {}) {
  const client = state.clients.find(c => c.id === p.clientId);
  const works = components(state, p);
  const name = client?.name ?? 'the client';
  const out: string[] = [];
  out.push(`# ${p.name} for ${name}`, '', `Prepared by ${state.settings?.logoText || state.name} · ${new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })} · ${opts.version ? 'Proposal v' + opts.version : 'Draft for discussion'}`, '');
  if (opts.intro?.trim()) out.push(opts.intro.trim(), '', ...(p.aiIntro && opts.intro.trim() === p.aiIntro.trim() ? [`(${AI_WRITTEN}: the paragraph above.)`, ''] : []));
  const lead = works[0] && templateById(works[0].templateId);
  out.push('## The problem', '', p.problem || works[0]?.problem || (lead ? framingFor(lead, works[0].config.capabilities).problem : ''), '');
  if (p.process) out.push('### How it works today', '', p.process, '');
  out.push('## What we’ll build', '');
  let setup = 0, monthly = 0;
  for (const w of works) {
    const t = templateById(w.templateId)!;
    const frame = framingFor(t, w.config.capabilities);
    const caps = enabledCapabilities(t, w.config.capabilities);
    const r = economics(t, w.config.capabilities, w.estimate);
    setup += r.setupPrice; monthly += r.monthlyPrice;
    out.push(`### ${frame.name}`, '', frame.outcome, '', `Used by: ${t.users}. Runs as: ${t.surfaceLabel}.`, '');
    out.push(...caps.map(c => `- **${c.name}.** ${c.detail}${c.consequential && w.config.approval ? ' A person confirms first.' : ''}`), '');
    const rules = rulesFor(t, w.config.capabilities);
    if (rules.length) { const v = ruleValues(t, w.config.capabilities, w.config.rules); out.push('Business rules:', '', ...rules.map(x => `- ${x.label} ${ruleText(x, v[x.id])}`), ''); }
    const needed = requiredIntegrations(t, w.config.capabilities);
    if (needed.length) {
      const custom = customConnectors(t, w.config).map(i => i.id);
      out.push('Integrations and access:', '', ...needed.map(i => `- ${i.name}: ${w.config.systems?.[i.id] === 'none' ? 'not used by ' + name : w.config.systems?.[i.id] ?? 'system to confirm'}${custom.includes(i.id) ? ' (custom connector)' : ''}. Access: ${i.scope.toLowerCase()}.`), '');
    }
    out.push('Limitations:', '', ...t.limitations.map(x => `- ${x}`), '');
  }
  const reqs = p.requirements ?? [];
  if (reqs.length) out.push('## Requirements and constraints', '', ...reqs.map(r => `- ${r.confirmed ? '[confirmed]' : '[to confirm]'} ${r.kind === 'constraint' ? 'Constraint: ' : ''}${r.text}${r.by === 'ai' ? ` (${AI_WRITTEN})` : ''}`), '');
  out.push('## Investment', '', `- Setup: ${usd(setup)} one-time`, `- Monthly: ${usd(monthly)} per month`, ...(opts.validDays ? [`- Valid for ${opts.validDays} days`] : []), '',
    `Prices are ${state.name}’s. Hosting and AI usage are billed by WeKan AI Studios at illustrative rates; labour and assistance rates are illustrative too. Usage volumes are estimates.`, '');
  out.push('---', '', 'Demonstrations use sample data. Nothing described here has been deployed for ' + name + ' yet.');
  return out.join('\n');
}

/** The commercial estimate as rows: one per component, then totals. */
export function estimateRows(state: Workspace, p: Project) {
  const rows = components(state, p).map(w => {
    const t = templateById(w.templateId)!;
    const r = economics(t, w.config.capabilities, w.estimate);
    return { id: w.id, name: framingFor(t, w.config.capabilities).name, setup: r.setupPrice, monthly: r.monthlyPrice, suggestedSetup: r.suggestedSetup, suggestedMonthly: r.suggestedMonthly, yours: w.estimate.setupPrice !== undefined || w.estimate.monthlyPrice !== undefined };
  });
  return { rows, setup: rows.reduce((s, x) => s + x.setup, 0), monthly: rows.reduce((s, x) => s + x.monthly, 0) };
}

const ascii = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/·/g, '-').replace(/×/g, 'x').replace(/[^\x20-\x7e]/g, '');
const esc = (s: string) => ascii(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

/** A plain, text-only PDF of Markdown: headings in bold, everything else wrapped body text. */
export function pdfFromMarkdown(md: string) {
  type Line = { text: string; size: number; bold: boolean; gap: number };
  const lines: Line[] = [];
  const wrap = (text: string, width: number) => {
    const words = text.split(/\s+/); const out: string[] = []; let line = '';
    for (const w of words) { const next = line ? line + ' ' + w : w; if (next.length > width && line) { out.push(line); line = w; } else line = next; }
    if (line) out.push(line);
    return out.length ? out : [''];
  };
  for (const raw of md.split('\n')) {
    const text = raw.replace(/\*\*/g, '');
    if (/^# /.test(text)) lines.push({ text: text.slice(2), size: 20, bold: true, gap: 10 });
    else if (/^## /.test(text)) lines.push({ text: text.slice(3), size: 14, bold: true, gap: 14 });
    else if (/^### /.test(text)) lines.push({ text: text.slice(4), size: 12, bold: true, gap: 10 });
    else if (text === '---') lines.push({ text: '', size: 10, bold: false, gap: 8 });
    else if (!text.trim()) lines.push({ text: '', size: 6, bold: false, gap: 0 });
    else for (const [i, l] of wrap(text, 92).entries()) lines.push({ text: (i && text.startsWith('- ') ? '  ' : '') + l, size: 10, bold: false, gap: 0 });
  }
  const pages: string[] = [];
  let y = 790, ops: string[] = [];
  for (const l of lines) {
    const h = l.size * 1.4 + l.gap;
    if (y - h < 50) { pages.push(ops.join('\n')); ops = []; y = 790; }
    y -= h;
    if (l.text) ops.push(`BT /${l.bold ? 'F2' : 'F1'} ${l.size} Tf 56 ${y.toFixed(1)} Td (${esc(l.text)}) Tj ET`);
  }
  pages.push(ops.join('\n'));
  const objs: string[] = [];
  const add = (s: string) => { objs.push(s); return objs.length; };
  const catalog = add('');
  const pagesObj = add('');
  const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const kids: number[] = [];
  for (const content of pages) {
    const stream = add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${stream} 0 R >>`));
  }
  objs[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`;
  objs[pagesObj - 1] = `<< /Type /Pages /Kids [${kids.map(k => k + ' 0 R').join(' ')}] /Count ${kids.length} >>`;
  let body = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => { offsets.push(body.length); body += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = body.length;
  body += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}`;
  body += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Blob([body], { type: 'application/pdf' });
}

export function downloadBlob(name: string, blob: Blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export const fileSlug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project';
