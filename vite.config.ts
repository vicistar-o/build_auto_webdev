import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { cloudflare } from '@cloudflare/vite-plugin';

const commitSha = (
  process.env.WORKERS_CI_COMMIT_SHA ||
  process.env.CF_PAGES_COMMIT_SHA ||
  process.env.VERCEL_GIT_COMMIT_SHA ||
  process.env.GITHUB_SHA ||
  process.env.COMMIT_REF ||
  ''
).slice(0, 10);

const buildTimestamp = Date.now().toString(36);
const buildId = commitSha ? `${commitSha}-${buildTimestamp}` : `build-${buildTimestamp}`;
const builtAt = new Date().toISOString();
const versionManifestJson = JSON.stringify({ buildId, builtAt }, null, 2);

function attachVersionMiddleware(server: {
  middlewares: {
    use: (
      fn: (
        req: { url?: string },
        res: {
          statusCode: number;
          setHeader: (name: string, value: string) => void;
          end: (body: string) => void;
        },
        next: () => void
      ) => void
    ) => void;
  };
}): void {
  server.middlewares.use((req, res, next) => {
    if (req.url?.split('?')[0] === '/version.json') {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.end(versionManifestJson);
      return;
    }
    next();
  });
}

function appVersionPlugin(): Plugin {
  return {
    name: 'app-version-manifest',
    transformIndexHtml(html) {
      if (/<meta\s+name=["']app-build-id["']/i.test(html)) {
        return html;
      }
      return html.replace(
        /<\/head>/i,
        `    <meta name="app-build-id" content="${buildId}" />\n  </head>`
      );
    },
    configureServer(server) {
      attachVersionMiddleware(server);
    },
    configurePreviewServer(server) {
      attachVersionMiddleware(server);
    },
    generateBundle() {
      if (this.environment.name !== 'client') {
        return;
      }
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: versionManifestJson,
      });
    },
  };
}

export default defineConfig({
  define: {
    __APP_BUILD_ID__: JSON.stringify(buildId),
  },
  plugins: [
    react(),
    appVersionPlugin(),
    cloudflare({
      viteEnvironment: { name: 'worker' },
    }),
  ],
  environments: {
    client: {
      build: {
        rollupOptions: {
          output: {
            entryFileNames: 'assets/[name]-[hash].js',
            chunkFileNames: 'assets/[name]-[hash].js',
            assetFileNames: 'assets/[name]-[hash][extname]',
          },
        },
      },
    },
    worker: {
      build: {
        sourcemap: true,
      },
    },
  },
});
