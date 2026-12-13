// HTD 2027 judging desk API (package `judging`).
//   GET ?view=stage                    public live stage board: published names and evaluation counts only
//   GET ?view=work&roundId=&q=         judge: own assignments matching booth / project / team
//   GET ?view=coverage&roundId=        organizer: coverage, conflicts, feedback, provisional standings, ties
//   GET ?view=route&roundId=           organizer: automatic route preview (apply with POST action=route)
//   POST {action: declare|record|school|route|exclude|tie}
// Session + same-origin (handle) + rate limits; every function rechecks the permission server-side.
import { portal } from '@/lib/darkhan';
import { judgingAction } from '@/lib/darkhan-judging';
import { itemId } from '@/lib/os-contract';
import { l } from '@/lib/i18n/core';
import { requireUser } from '@/server/auth/session';
import { bad, clientIp, handle, json, notFound, readJson } from '@/server/http';
import { withActor } from '@/server/os-management';
import { rateLimit } from '@/server/rate-limit';
import {
  applyRoute, coverage, decideTie, declareConflict, excludeEvaluation, previewRoute, recordConflict, searchWork, setJudgeSchool, stageBoard,
} from '@/server/darkhan-judging';

export const dynamic = 'force-dynamic';
const invalid = () => bad(l('Утгаа шалгана уу.', 'Check the request values.'), 'validation');

export const GET = handle(async (req: Request) => {
  if (!portal) throw notFound();
  const query = new URL(req.url).searchParams;
  const view = query.get('view');
  if (view === 'stage') {
    await rateLimit('public-stage-board:' + clientIp(req), 120, 60);
    return json({ ok: true, item: await stageBoard() });
  }
  const round = itemId.safeParse(query.get('roundId'));
  if (!round.success) throw invalid();
  const user = await requireUser();
  await rateLimit('judging-read:' + user.id, 120, 60);
  if (view === 'work') {
    const q = (query.get('q') ?? '').slice(0, 80);
    return json({ ok: true, items: await withActor(user, (tx, actor) => searchWork(tx, actor, round.data, q)) });
  }
  if (view === 'coverage') return json({ ok: true, item: await withActor(user, (tx, actor) => coverage(tx, actor, round.data)) });
  if (view === 'route') return json({ ok: true, item: await withActor(user, (tx, actor) => previewRoute(tx, actor, round.data)) });
  throw notFound();
});

export const POST = handle(async (req: Request) => {
  if (!portal) throw notFound();
  const user = await requireUser();
  await rateLimit('judging-write:' + user.id, 60, 60);
  const data = await readJson(req, judgingAction);
  const item = await withActor(user, async (tx, actor) => {
    switch (data.action) {
      case 'declare': return declareConflict(tx, actor, data);
      case 'record': return recordConflict(tx, actor, data);
      case 'school': return setJudgeSchool(tx, actor, data);
      case 'route': return applyRoute(tx, actor, data);
      case 'exclude': return excludeEvaluation(tx, actor, data);
      case 'tie': return decideTie(tx, actor, data);
    }
  });
  return json({ ok: true, item: item ?? null });
});
