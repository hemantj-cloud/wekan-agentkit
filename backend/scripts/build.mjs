import { build } from 'esbuild';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

/** Bundles the API (with @agentkit/domain and all deps) into self-contained ESM files: dist/ for local start, .deploy/ for Vercel. */
const common = {
  bundle: true, platform: 'node', format: 'esm', target: 'node20', sourcemap: true, external: ['pg-native'],
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" },
};
rmSync('dist', { recursive: true, force: true });
await build({ ...common, entryPoints: ['src/index.ts'], outfile: 'dist/index.mjs' });

rmSync('.deploy/api', { recursive: true, force: true }); // keeps .deploy/.vercel (project link)
mkdirSync('.deploy/api', { recursive: true });
await build({ ...common, entryPoints: ['src/vercel.ts'], outfile: '.deploy/api/index.mjs' });
writeFileSync('.deploy/package.json', JSON.stringify({ name: 'agentkit-api', private: true, type: 'module' }, null, 2));
writeFileSync('.deploy/vercel.json', JSON.stringify({
  $schema: 'https://openapi.vercel.sh/vercel.json',
  regions: ['iad1'],
  functions: { 'api/index.mjs': { maxDuration: 30, memory: 1024 } },
  rewrites: [{ source: '/(.*)', destination: '/api/index.mjs' }],
  crons: [{ path: '/api/cron/cleanup', schedule: '17 4 * * *' }],
}, null, 2));
console.log('built dist/index.mjs and .deploy/api/index.mjs');
