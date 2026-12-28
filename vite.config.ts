import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base ensures static deployments work on GitHub Pages and Cloudflare Pages.
  base: './',
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: true
  }
});
