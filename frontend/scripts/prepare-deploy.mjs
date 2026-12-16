import { cpSync, mkdirSync, rmSync, writeFileSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { templates } from '@agentkit/domain';

/** Run with `npx tsx` (it imports the domain package's template list).
 * Copies dist/ into .deploy/ with the Vercel config: /api is rewritten to the API project (first-party cookies), everything else falls back to the SPA. */
const API = process.env.API_ORIGIN ?? 'https://wekan-agentkit-api.vercel.app';
/** No inline scripts and no third-party code. Inline style attributes are used for computed widths and hues; Google profile pictures are the only external images. */
const CSP = [
  "default-src 'self'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob: https://*.googleusercontent.com",
  "media-src 'self'", "font-src 'self'", "connect-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
].join('; ');
if (!existsSync('dist/index.html')) throw new Error('run vite build first');
mkdirSync('.deploy', { recursive: true });
for (const f of readdirSync('.deploy')) if (f !== '.vercel') rmSync('.deploy/' + f, { recursive: true, force: true });
cpSync('dist', '.deploy', { recursive: true });

/* Link previews for /share/:templateId. Crawlers don't run JavaScript, so each template gets a copy of index.html
   with its name and tagline in the title, description and Open Graph tags. Template copy only: never client data or economics. */
const SITE = process.env.PUBLIC_APP_URL ?? 'https://wekan-agentkit.vercel.app';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const shell = readFileSync('dist/index.html', 'utf8');
mkdirSync('.deploy/share', { recursive: true });
for (const t of templates) {
  if (!/^[a-z0-9-]+$/.test(t.id)) throw new Error('unexpected template id ' + t.id);
  const title = esc(t.name + ' · interactive demo'), description = esc(t.tagline), url = esc(SITE + '/share/' + t.id);
  const tags = [
    `<meta property="og:type" content="website" />`, `<meta property="og:site_name" content="WeKan AI Studios" />`,
    `<meta property="og:title" content="${title}" />`, `<meta property="og:description" content="${description}" />`, `<meta property="og:url" content="${url}" />`,
    `<meta name="twitter:card" content="summary" />`, `<meta name="twitter:title" content="${title}" />`, `<meta name="twitter:description" content="${description}" />`,
  ].join('\n    ');
  const html = shell
    .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>\n    ${tags}`)
    .replace(/<meta name="description" content="[^"]*"/, `<meta name="description" content="${description}"`);
  if (!html.includes('og:title')) throw new Error('index.html has no <title> to replace');
  writeFileSync(`.deploy/share/${t.id}.html`, html);
}
writeFileSync('.deploy/vercel.json', JSON.stringify({
  $schema: 'https://openapi.vercel.sh/vercel.json',
  cleanUrls: false,
  rewrites: [
    { source: '/api/:path*', destination: API + '/api/:path*' },
    ...templates.map(t => ({ source: '/share/' + t.id, destination: '/share/' + t.id + '.html' })),
    { source: '/((?!assets/|fonts/|brand/|walkthroughs/).*)', destination: '/index.html' },
  ],
  headers: [
    { source: '/assets/(.*)', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
    { source: '/walkthroughs/(.*)', headers: [{ key: 'Cache-Control', value: 'public, max-age=604800' }] },
    { source: '/fonts/(.*)', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
    { source: '/(.*)', headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' }, { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Content-Security-Policy', value: CSP }, { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
      { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
    ] },
  ],
}, null, 2));
console.log('prepared .deploy for', API);
