import { cpSync, mkdirSync, rmSync, writeFileSync, existsSync, readdirSync } from 'node:fs';

/** Copies dist/ into .deploy/ with the Vercel config: /api is rewritten to the API project (first-party cookies), everything else falls back to the SPA. */
const API = process.env.API_ORIGIN ?? 'https://wekan-agentkit-api.vercel.app';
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
    { source: '/(.*)', headers: [{ key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' }, { key: 'X-Frame-Options', value: 'DENY' }] },
  ],
}, null, 2));
console.log('prepared .deploy for', API);
