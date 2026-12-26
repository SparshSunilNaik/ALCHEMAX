import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  root: 'src/web', publicDir: false, plugins: [react()],
  build: { outDir: '../../dist', emptyOutDir: true, target: 'es2023', assetsInlineLimit: 0, modulePreload: { polyfill: false } },
  server: { host: '127.0.0.1', port: 4748, strictPort: true, proxy: { '/api': { target: 'http://127.0.0.1:4747', changeOrigin: true }, '/open': 'http://127.0.0.1:4747' } },
});
