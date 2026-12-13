// Record one tutorial against a running local app:
//   npm --prefix video run record -- --tutorial builder --base http://127.0.0.1:3338
// Options: --preset landscape|portrait|phone · --strict (fail on any missing element) · --pace 0.5 (faster takes
// while iterating) · --headed · --seed-only (create the synthetic world and exit) · --out <dir>
// Needs DATABASE_URL (the same disposable local PostgreSQL the app uses) and HTD_ENROLLMENT=local-test.
import path from 'node:path';
import { parseArgs } from 'node:util';
import type { PresetName } from '../lib/types';
import { defaultChromium, Recorder } from './recorder';
import { ui as makeUi } from './selectors';
import * as seed from './seed';
import { builder } from './tutorials/builder';
import { judge } from './tutorials/judge';
import { mcp } from './tutorials/mcp';
import { mentor } from './tutorials/mentor';
import { organizer } from './tutorials/organizer';
import { submit } from './tutorials/submit';
import { team } from './tutorials/team';
import type { TutorialScript } from './tutorials/types';

export const SCRIPTS: Record<string, TutorialScript> = { builder, mentor, team, submit, organizer, judge, mcp };

async function main() {
  const { values } = parseArgs({
    options: {
      tutorial: { type: 'string' },
      base: { type: 'string', default: 'http://127.0.0.1:3338' },
      preset: { type: 'string' },
      strict: { type: 'boolean', default: false },
      pace: { type: 'string', default: '1' },
      headed: { type: 'boolean', default: false },
      'seed-only': { type: 'boolean', default: false },
      out: { type: 'string' },
    },
  });
  seed.assertLocalDatabase();
  const base = values.base!.replace(/\/$/, '');
  const host = new URL(base).hostname;
  if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(host)) throw new Error('refusing to record against a non-local app: ' + base);
  const world = await seed.seedWorld();
  console.log(world.created ? 'seeded synthetic world' : 'synthetic world already present');
  if (values['seed-only']) return;
  const script = values.tutorial && SCRIPTS[values.tutorial];
  if (!script) throw new Error(`--tutorial must be one of ${Object.keys(SCRIPTS).join(', ')}`);
  const health = await fetch(base + '/api/health').then((r) => r.ok).catch(() => false);
  if (!health) throw new Error(`app not reachable at ${base}/api/health — start it first (see video/README.md)`);

  const take = await seed.prepareTake(script.slug);
  const preset = (values.preset ?? script.preset) as PresetName;
  const rec = await Recorder.launch({
    tutorial: script.slug,
    preset,
    outDir: values.out ?? path.resolve(__dirname, '..', 'out', 'raw'),
    executablePath: defaultChromium(),
    headless: !values.headed,
    strict: values.strict,
    pace: Number(values.pace),
    cookies: script.start === 'session' ? await seed.sessionCookie(take.user, base) : undefined,
  });
  const ui = makeUi(rec.page);
  try {
    await script.run({
      rec,
      ui,
      base,
      take,
      bg: { admit: seed.admit, requestToJoin: seed.requestToJoin, acceptInvite: seed.acceptInvite, assignMentor: seed.assignMentor, setPhase: seed.setPhase },
      signInAs: async (p) => {
        await rec.context.clearCookies();
        await rec.context.addCookies(await seed.sessionCookie(p, base));
      },
      loginForm: async (p) => {
        await rec.type(ui.email(), p.email, { label: 'Имэйл' });
        await rec.type(ui.password(), seed.PASSWORD, { label: 'Нууц үг', secret: true });
        await rec.press('Enter');
        await rec.page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => undefined);
        await rec.pause(400);
      },
    });
  } catch (e) {
    await rec.abort();
    throw e;
  }
  const result = await rec.finish();
  console.log(`wrote ${path.relative(process.cwd(), result.video)} and ${path.relative(process.cwd(), result.timeline)}`);
  if (result.warnings.length) {
    console.warn(`${result.warnings.length} warning(s) — check selectors in video/record/selectors.ts:`);
    for (const w of result.warnings) console.warn('  - ' + w);
    process.exitCode = 2;
  }
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => seed.closeDb());
