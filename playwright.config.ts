import { defineConfig } from '@playwright/test';

// Uses the locally installed Microsoft Edge (channel: 'msedge') — no browser download needed.
// Two servers are started from two builds:
//   demo  (npm run build:demo → .next-demo)  port 3127  frontend-only presentation mode
//   live  (npm run build      → .next)       port 3128  full stack on an in-memory Postgres (PGlite)
const DEMO = 3127;
const LIVE = 3128;
export const LIVE_URL = `http://localhost:${LIVE}`;

export const TEST_ENV = {
  ADMIN_EMAIL: 'admin@htd.test',
  ADMIN_PASSWORD: 'admin-test-password-1',
  FIXTURE_PASSWORD: 'fixture-test-password',
};

export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${DEMO}`,
    ...(process.env.PW_EXECUTABLE_PATH ? { launchOptions: { executablePath: process.env.PW_EXECUTABLE_PATH } } : { channel: process.env.PW_CHANNEL ?? 'msedge' }),
    locale: 'mn-MN',
  },
  projects: [
    { name: 'unit', testMatch: /unit\/.*\.spec\.ts/ },
    { name: 'api', testMatch: /api\/.*\.spec\.ts/, use: { baseURL: LIVE_URL } },
    { name: 'live-1440', testMatch: /live\/.*\.spec\.ts/, use: { baseURL: LIVE_URL, viewport: { width: 1440, height: 900 } } },
    { name: 'live-390', testMatch: /live\/.*\.spec\.ts/, use: { baseURL: LIVE_URL, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    // Demo journeys run with reduced motion so full-page screenshots show settled content; motion itself is covered in tests/live.
    { name: 'desktop-1440', testMatch: /e2e\/.*\.spec\.ts/, use: { viewport: { width: 1440, height: 900 }, contextOptions: { reducedMotion: 'reduce' } } },
    { name: 'mobile-390', testMatch: /e2e\/.*\.spec\.ts/, use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, contextOptions: { reducedMotion: 'reduce' } } },
  ],
  webServer: [
    {
      command: `npx next start --hostname localhost -p ${DEMO}`,
      url: `http://localhost:${DEMO}`,
      env: { NEXT_PUBLIC_APP_MODE: 'demo' },
      reuseExistingServer: true,
      timeout: 120_000,
    },
    {
      command: `npx next start --hostname localhost -p ${LIVE}`,
      url: `${LIVE_URL}/api/health`,
      env: {
        ...TEST_ENV,
        NEXT_PUBLIC_APP_MODE: 'live',
        HTD_ACCOUNT_CREATION: 'local-test',
        HTD_ENROLLMENT: 'local-test',
        PGLITE_DIR: 'memory://',
        UPLOAD_DIR: '.data/test-uploads',
        APP_URL: LIVE_URL,
        SEED_FIXTURES: '1',
        RATE_LIMIT_SCALE: '100', // test-only: many sign-ins come from one address
      },
      reuseExistingServer: false, // always a fresh in-memory database
      timeout: 180_000,
    },
  ],
});
