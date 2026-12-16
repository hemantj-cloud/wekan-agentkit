import { intakeLimits, type ClientFile } from '@agentkit/domain';

export class DocumentError extends Error {}

export const formats = '.pdf,.docx,.xlsx,.txt,.md,.csv,.json,.png,.jpg,.jpeg,.webp';

const elements = (node: XMLDocument | Element, tag: string) => Array.from(node.getElementsByTagNameNS('*', tag));
const runs = (node: Element) => elements(node, 't').map(t => t.textContent).join('');

async function office(file: File, word: boolean) {
  const { unzipSync, strFromU8 } = await import('fflate');
  let budget = 16_000_000;
  const parts = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter(entry) {
    const include = word ? /^word\/(document|header\d+|footer\d+|footnotes|endnotes)\.xml$/.test(entry.name)
      : /^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/.test(entry.name);
    if (include && (budget -= entry.originalSize) < 0) throw new DocumentError('Split this document into smaller files.');
    return include;
  } });
  function xml(path: string) {
    const doc = new DOMParser().parseFromString(strFromU8(parts[path]), 'application/xml');
    if (doc.querySelector('parsererror')) throw new DocumentError('Invalid Office document.');
    return doc;
  }
  if (word) return Object.keys(parts).flatMap(path => elements(xml(path), 'p').map(runs)).join('\n');
  const shared = 'xl/sharedStrings.xml';
  const strings = parts[shared] ? elements(xml(shared), 'si').map(runs) : [];
  return Object.keys(parts).filter(k => k !== shared).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
    .map(path => elements(xml(path), 'row').map(row => elements(row, 'c').map(cell => {
      const value = elements(cell, 'v')[0]?.textContent ?? '';
      if (cell.getAttribute('t') === 's') return strings[Number(value)] ?? '';
      return value || runs(cell) || elements(cell, 'f')[0]?.textContent || '';
    }).join('\t')).join('\n')).join('\n\n');
}

async function portableDocument(file: File, recognize: (image: HTMLCanvasElement) => Promise<string>) {
  const [pdf, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  pdf.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdf.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false });
  try {
    const doc = await task.promise;
    const pages: string[] = [];
    let length = 0;
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      let text = content.items.map(item => 'str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '').join('').trim();
      if (!text) {
        const canvas = document.createElement('canvas');
        const size = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: Math.min(2, 2400 / Math.max(size.width, size.height)) });
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise;
        text = await recognize(canvas);
      }
      page.cleanup();
      if ((length += text.length) > intakeLimits.characters) throw new DocumentError('Split this PDF into smaller files.');
      pages.push(text);
    }
    return pages.join('\n\n');
  } finally { await task.destroy(); }
}

export async function readDocument(file: File): Promise<ClientFile> {
  if (file.size > intakeLimits.fileBytes) throw new DocumentError('File exceeds 5 MB.');
  if (!file.size) throw new DocumentError('This file is empty.');
  if (file.name.length > 260) throw new DocumentError('Shorten the file name.');
  const ext = file.name.toLowerCase().split('.').pop();
  let ocr: import('tesseract.js').Worker | undefined;
  async function recognize(image: File | HTMLCanvasElement) {
    ocr ??= await (await import('./recognize')).englishWorker();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const deadline = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new DocumentError('Text recognition timed out. Try a smaller image.')), 60_000);
      });
      return (await Promise.race([ocr.recognize(image), deadline])).data.text;
    } finally { clearTimeout(timer); }
  }
  let text: string;
  try {
    if (ext === 'docx' || ext === 'xlsx') text = await office(file, ext === 'docx');
    else if (ext === 'pdf') text = await portableDocument(file, recognize);
    else if (ext && ['png', 'jpg', 'jpeg', 'webp'].includes(ext)) text = await recognize(file);
    else if ((ext && ['txt', 'md', 'csv', 'json'].includes(ext)) || /^text\/|^application\/(?:csv|json)$/.test(file.type)) text = await file.text();
    else throw new DocumentError('Unsupported format. Choose a listed file type.');
  } finally { await ocr?.terminate(); }
  text = text.trim();
  if (!text || text.includes('\0')) throw new DocumentError('No readable text. Try a clearer copy or paste the text.');
  if (text.length > intakeLimits.characters) throw new DocumentError('This document exceeds 200,000 characters. Split it before adding it.');
  return { name: file.name, size: file.size, type: file.type || 'file', text };
}
