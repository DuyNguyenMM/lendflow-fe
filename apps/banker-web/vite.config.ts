import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The banker workbench always talks to the real banker-api; there is no mock for app B.
const apiTarget = process.env.API_URL ?? 'http://localhost:8102';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5102,
    strictPort: true,
    host: true,
    proxy: { '/api': { target: apiTarget, changeOrigin: true } },
  },
  preview: { port: 5102, strictPort: true },
  build: { outDir: 'dist', sourcemap: true },
});
