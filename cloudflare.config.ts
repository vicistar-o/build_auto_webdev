import { bindings, defineConfig } from 'cf/config';
import * as entrypoint from './worker/index.ts' with { type: 'cf-worker' };

export default defineConfig({
  worker: {
    name: 'aliax-funnel',
    compatibilityDate: '2026-12-13',
    compatibilityFlags: ['nodejs_compat'],
    entrypoint,
    domains: ['build.aliax.xyz'],
    assets: {
      notFoundHandling: 'single-page-application',
      runWorkerFirst: ['/api/*'],
    },
    observability: {
      enabled: true,
      logs: { enabled: true, headSamplingRate: 1 },
      traces: { enabled: true, headSamplingRate: 0.01 },
    },
    env: {
      ASSETS: bindings.assets(),
      DB: bindings.d1({ name: 'aliax-funnel-db' }),
      MEDIA_BUCKET: bindings.r2({ name: 'aliax-funnel-media' }),
      OPENROUTER_API_KEY: bindings.secret(),
      ADMIN_PASSCODE: bindings.secret(),
      KORAPAY_PUBLIC_KEY: bindings.secret(),
      KORAPAY_SECRET_KEY: bindings.secret(),
    },
  },
});
