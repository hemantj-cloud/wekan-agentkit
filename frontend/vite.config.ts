import { defineConfig } from 'vite';

/** API_PORT runs a second local stack next to `npm run dev` (e.g. the API in another AI_MODE). */
const api = 'http://127.0.0.1:' + (process.env.API_PORT ?? '3100');

export default defineConfig({
  server: { proxy: { '/api': { target: api, changeOrigin: false } } },
  preview: { proxy: { '/api': { target: api, changeOrigin: false } } },
  build: {
    sourcemap: true, chunkSizeWarningLimit: 900,
    // Tesseract appends the language filename itself. Version its directory instead.
    rollupOptions: { output: { assetFileNames: asset => asset.name === 'eng.traineddata.gz'
      ? 'assets/[hash]/[name][extname]' : 'assets/[name]-[hash][extname]' } },
  },
});
