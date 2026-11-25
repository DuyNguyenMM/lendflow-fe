import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// When VITE_API_MOCK=off, /api is proxied to the real A API (Java service, port 8101).
const apiTarget = process.env.API_URL ?? 'http://localhost:8101';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5101,
    strictPort: true,
    host: true,
    proxy: { '/api': { target: apiTarget, changeOrigin: true } },
  },
  preview: { port: 5101, strictPort: true },
  build: { outDir: 'dist', sourcemap: true },
});
