import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const pkg = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8')) as {
  version: string;
};

const githubRepo = process.env.GITHUB_REPOSITORY ?? '';
const isOfficialBuild =
  (!githubRepo || githubRepo === 'Bwillou1/free-your-tv') &&
  process.env.FYTV_UNOFFICIAL_FORK !== '1';

export default defineConfig({
  // Relative base ensures static deployments work on GitHub Pages and Cloudflare Pages.
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __OFFICIAL_BUILD__: JSON.stringify(isOfficialBuild)
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: resolve(process.cwd(), 'index.html'),
        remote: resolve(process.cwd(), 'remote/index.html')
      }
    }
  }
});
