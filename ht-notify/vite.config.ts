import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };

interface VercelConfig {
  headers: { source: string; headers: { key: string; value: string }[] }[];
}

function listFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? listFiles(path) : [path];
  });
}

/**
 * Emite /sw.js (compilado de src/sw/sw.ts) com a lista de pré-cache e uma versão
 * derivada do conteúdo. No modo dev, serve o mesmo arquivo com a lista vazia.
 */
function serviceWorker(): Plugin {
  const fill = (code: string, files: string[], version: string) =>
    code
      .replace(/["'`]__PRECACHE__["'`]/, () => JSON.stringify(JSON.stringify(files)))
      .replace(/__SW_VERSION__/, () => version);

  return {
    name: 'ht-service-worker',
    configureServer(server) {
      server.middlewares.use('/sw.js', (_req, res, next) => {
        server
          .transformRequest('/src/sw/sw.ts')
          .then((result) => {
            res.setHeader('Content-Type', 'text/javascript');
            res.setHeader('Cache-Control', 'no-store');
            res.end(fill(result?.code ?? '', [], 'dev'));
          })
          .catch(next);
      });
    },
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const sw = bundle['sw.js'];
        if (sw?.type !== 'chunk') this.error('sw.js não foi gerado');
        const hash = createHash('sha256');
        const files: string[] = [];
        for (const [name, output] of Object.entries(bundle)) {
          if (name === 'sw.js' || name.endsWith('.map')) continue;
          files.push(`/${name}`);
          hash.update(name).update(output.type === 'chunk' ? output.code : output.source);
        }
        for (const path of listFiles('public')) {
          files.push(`/${relative('public', path).replaceAll('\\', '/')}`);
          hash.update(path).update(readFileSync(path));
        }
        hash.update(sw.code);
        const list = [...new Set(files)].filter((file) => file !== '/index.html');
        sw.code = fill(sw.code, ['/', ...list.sort()], hash.digest('hex').slice(0, 12));
      },
    },
  };
}

/** Aplica no `vite preview` os mesmos cabeçalhos da Vercel, para que os E2E validem a CSP real. */
function vercelHeaders(): Plugin {
  const { headers } = JSON.parse(readFileSync('vercel.json', 'utf8')) as VercelConfig;
  const rules = headers.map((rule) => ({ test: new RegExp(`^${rule.source}$`), list: rule.headers }));
  return {
    name: 'ht-vercel-headers',
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '/').split('?')[0] ?? '/';
        for (const rule of rules) {
          if (rule.test.test(path)) for (const { key, value } of rule.list) res.setHeader(key, value);
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), serviceWorker(), vercelHeaders()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    rolldownOptions: {
      input: { main: 'index.html', sw: 'src/sw/sw.ts' },
      output: {
        entryFileNames: (chunk) => (chunk.name === 'sw' ? 'sw.js' : 'assets/[name]-[hash].js'),
      },
    },
  },
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.{ts,tsx}', 'tests/integration/**/*.test.{ts,tsx}'],
    setupFiles: ['tests/setup.ts'],
    restoreMocks: true,
  },
});
