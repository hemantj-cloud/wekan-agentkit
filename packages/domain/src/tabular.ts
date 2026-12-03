import { hostOf } from './discovery';
import { blankClient, type Client } from './model';

export function csvParse(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cell = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { row.push(cell); cell = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}
/** Minimal XLSX reader: first worksheet only, using the browser's built-in deflate decoder. */
export async function xlsxRows(buf: ArrayBuffer): Promise<string[][]> {
  const v = new DataView(buf); const files: Record<string, Uint8Array> = {};
  let eocd = buf.byteLength - 22; while (eocd > 0 && v.getUint32(eocd, true) !== 0x06054b50) eocd--;
  let off = v.getUint32(eocd + 16, true); const n = v.getUint16(eocd + 10, true);
  for (let i = 0; i < n; i++) {
    const method = v.getUint16(off + 10, true), csize = v.getUint32(off + 20, true), nlen = v.getUint16(off + 28, true), xlen = v.getUint16(off + 30, true), clen = v.getUint16(off + 32, true), loc = v.getUint32(off + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(buf, off + 46, nlen)); off += 46 + nlen + xlen + clen;
    if (!/^xl\/(sharedStrings\.xml|worksheets\/sheet1\.xml)$/.test(name)) continue;
    const start = loc + 30 + v.getUint16(loc + 26, true) + v.getUint16(loc + 28, true); const data = new Uint8Array(buf, start, csize);
    files[name] = method === 0 ? data : new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  }
  const xml = (k: string) => files[k] ? new DOMParser().parseFromString(new TextDecoder().decode(files[k]), 'application/xml') : null;
  const ss = [...(xml('xl/sharedStrings.xml')?.getElementsByTagName('si') ?? [])].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent ?? '').join(''));
  const sheet = xml('xl/worksheets/sheet1.xml'); if (!sheet) throw new Error('No worksheet found');
  return [...sheet.getElementsByTagName('row')].map(r => { const out: string[] = []; for (const cEl of [...r.getElementsByTagName('c')]) {
    const col = (cEl.getAttribute('r') ?? 'A').replace(/\d+/g, '').split('').reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1;
    const val = cEl.getElementsByTagName('v')[0]?.textContent ?? cEl.getElementsByTagName('t')[0]?.textContent ?? '';
    out[col] = cEl.getAttribute('t') === 's' ? ss[Number(val)] ?? '' : val; } return Array.from(out, x => x ?? ''); }).filter(r => r.some(x => String(x).trim()));
}

/** Maps spreadsheet rows to clients. Finds name, website and note columns by header, or treats the first column as names. */
export function importRows(rows: string[][]) {
  const filled = rows.filter(r => r.some(v => v.trim()));
  if (!filled.length) return { clients: [] as Client[], skipped: 0, error: 'The file is empty.' };
  const head = filled[0].map(h => h.trim().toLowerCase());
  const col = (...names: string[]) => head.findIndex(h => names.some(n => h === n || h.includes(n)));
  let nameCol = col('name', 'client', 'company', 'business');
  let siteCol = col('website', 'url', 'domain', 'site');
  const noteCol = col('note', 'description', 'industry');
  let body = filled.slice(1);
  if (nameCol < 0) { nameCol = 0; siteCol = filled[0].findIndex(v => Boolean(hostOf(v)) && /\./.test(v)); body = filled; }
  let skipped = 0;
  const clients: Client[] = [];
  for (const r of body) {
    const name = (r[nameCol] ?? '').trim();
    if (!name) { skipped++; continue; }
    const website = siteCol >= 0 ? (r[siteCol] ?? '').trim() : '';
    clients.push({ ...blankClient(), name: name.slice(0, 120), website: hostOf(website) ? website : '', note: noteCol >= 0 ? (r[noteCol] ?? '').trim() : '', origin: 'imported' });
  }
  return { clients, skipped, error: clients.length ? '' : 'No client names found. Include a column called “name”.' };
}
