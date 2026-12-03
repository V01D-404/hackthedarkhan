import type { NextConfig } from 'next';
import { hostRedirects, PORTALS } from './src/lib/portals';

// Two build targets from one codebase:
//   live (default)  full-stack app: API routes, database, accounts. `npm run build` → .next
//   demo            frontend-only presentation with fictional data in the browser. `npm run build:demo`
//                   → .next-demo, and `npm run build:static` → ./out (offline static export).
// Files named *.live.ts(x) (API routes, auth pages) only exist in the live build.
const isStatic = process.env.STATIC_EXPORT === '1';
// A hosted build must never serve the fictional presentation, even if its environment is misconfigured.
if ((process.env.VERCEL === '1' || process.env.HTD_HOSTED === '1') && (isStatic || process.env.NEXT_PUBLIC_APP_MODE === 'demo')) {
  throw new Error('Hosted deployments must use the live application.');
}
const mode = isStatic ? 'demo' : process.env.NEXT_PUBLIC_APP_MODE === 'demo' ? 'demo' : 'live';
const live = mode === 'live';
const portals = live && process.env.NEXT_PUBLIC_HTD_PORTALS === '1';
if (portals && process.env.VERCEL_ENV === 'production' && process.env.APP_URL !== `https://${PORTALS.auth.host}`) {
  throw new Error('Portal rollout requires APP_URL to be the canonical login origin.');
}

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  {
    key: 'Content-Security-Policy',
    // Inline scripts/styles are needed by Next.js hydration and the language boot script; everything else is same-origin only.
    value: ["default-src 'self'", "script-src 'self' 'unsafe-inline'" + (process.env.NODE_ENV === 'production' ? '' : " 'unsafe-eval'"), "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data:", "connect-src 'self'" + (process.env.NODE_ENV === 'production' ? '' : ' ws:'), "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'", "object-src 'none'"].join('; '),
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: { unoptimized: true },
  env: { NEXT_PUBLIC_APP_MODE: mode },
  // Vercel always reads .next; locally the targets keep separate folders so both builds can coexist.
  distDir: process.env.VERCEL ? '.next' : live ? '.next' : isStatic ? '.next-static' : '.next-demo',
  pageExtensions: live ? ['live.tsx', 'live.ts', 'tsx', 'ts'] : ['tsx', 'ts'],
  serverExternalPackages: ['@electric-sql/pglite', 'pg'],
  ...(isStatic ? { output: 'export' as const, trailingSlash: true } : {}),
  ...(isStatic
    ? {}
    : {
        ...(live ? {
          async redirects() {
            return [{ source: '/demo', destination: '/workspace', permanent: false }, ...(portals ? hostRedirects() : [])];
          },
        } : {}),
        async headers() {
          return [
            { source: '/:path*', headers: securityHeaders },
            ...(live ? [{ source: '/crew/check-in', headers: [{
              key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(), payment=()',
            }] }] : []),
          ];
        },
      }),
};

export default nextConfig;
