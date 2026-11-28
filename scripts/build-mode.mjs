// Builds one of the non-default targets: node scripts/build-mode.mjs demo | static
//   demo   -> .next-demo  (frontend-only presentation server: `npm run start:demo`)
//   static -> ./out       (offline static export: `npm run serve:static`)
import { spawnSync } from 'node:child_process';
const target = process.argv[2] === 'static' ? 'static' : 'demo';
const env = { ...process.env, NEXT_PUBLIC_APP_MODE: 'demo', ...(target === 'static' ? { STATIC_EXPORT: '1' } : {}) };
const r = spawnSync('npx', ['next', 'build'], { stdio: 'inherit', shell: true, env });
process.exit(r.status ?? 1);
