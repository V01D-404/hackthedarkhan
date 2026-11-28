import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores(['.next/**', '.next-demo/**', '.next-static/**', '.data/**', 'drizzle/**', 'out/**', 'build/**', 'next-env.d.ts', '_reference/**', 'playwright-report/**', 'test-results/**', 'scripts/**']),
]);
