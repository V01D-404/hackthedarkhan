// Starts the frontend-only presentation build (.next-demo). Usage: node scripts/start-demo.mjs [port]
import { spawnSync } from 'node:child_process';
const port = process.argv[2] ?? '3000';
const r = spawnSync('npx', ['next', 'start', '-p', port], { stdio: 'inherit', shell: true, env: { ...process.env, NEXT_PUBLIC_APP_MODE: 'demo' } });
process.exit(r.status ?? 1);
