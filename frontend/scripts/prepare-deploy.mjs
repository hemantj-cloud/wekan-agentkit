import { cpSync, mkdirSync, rmSync, writeFileSync, existsSync, readdirSync } from 'node:fs';

/** Copies dist/ into .deploy/ with the Vercel config: /api is rewritten to the API project (first-party cookies), everything else falls back to the SPA. */
const API = process.env.API_ORIGIN ?? 'https://wekan-agentkit-api.vercel.app';
/** No inline scripts and no third-party code. Inline style attributes are used for computed widths and hues; Google profile pictures are the only external images. */
const CSP = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob: https://*.googleusercontent.com",
  "media-src 'self'", "font-src 'self'", "connect-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
].join('; ');
if (!existsSync('dist/index.html')) throw new Error('run vite build first');
mkdirSync('.deploy', { recursive: true });
for (const f of readdirSync('.deploy')) if (f !== '.vercel') rmSync('.deploy/' + f, { recursive: true, force: true });
cpSync('dist', '.deploy', { recursive: true });
writeFileSync('.deploy/vercel.json', JSON.stringify({
  $schema: 'https://openapi.vercel.sh/vercel.json',
  cleanUrls: false,
  rewrites: [
    { source: '/api/:path*', destination: API + '/api/:path*' },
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
