import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
export default defineConfig(({ mode }) => ({
  publicDir: mode === 'preview' ? false : 'public',
  plugins: [react(), ...(mode === 'preview' ? [{ name: 'live-only', transformIndexHtml: { order: 'pre', handler: (h) => h.replace(/<!--live-->.*?<!--\/live-->/s, '') } }] : []), ...(mode === 'preview' ? [viteSingleFile()] : [])],
  build: { outDir: mode === 'preview' ? 'dist-preview' : 'dist', assetsInlineLimit: mode === 'preview' ? 1e8 : 4096 },
}));
