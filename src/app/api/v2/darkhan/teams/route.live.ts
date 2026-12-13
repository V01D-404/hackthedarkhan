// HTD 2027 teams + mentors: discovery, invitations, organizer-suggested teams, mentor auto-assign preview/apply and
// supervised team channels. Same-origin (handle), session actor, Zod, one transaction per call; authorization,
// locks and audit live in src/server/darkhan-teams.ts. Chat messages themselves use /api/v2/chat/*.
import { teamsAction, teamsView } from '@/lib/teams-contract';
import { l } from '@/lib/i18n/core';
import { requireUser } from '@/server/auth/session';
import { builderView, mentorView, orgView, planView, teamsAct } from '@/server/darkhan-teams';
import { bad, handle, json, readJson } from '@/server/http';
import { withActor } from '@/server/os-management';
import { rateLimit } from '@/server/rate-limit';

export const dynamic = 'force-dynamic';

export const GET = handle(async (req: Request) => {
  const view = teamsView.safeParse(new URL(req.url).searchParams.get('view'));
  if (!view.success) throw bad(l('Утгаа шалгана уу.', 'Check the request values.'), 'validation');
  const user = await requireUser();
  await rateLimit('darkhan-teams-read:' + user.id, 120, 60);
  const item = await withActor(user, (tx, actor): Promise<unknown> => {
    if (view.data === 'org') return orgView(tx, actor);
    if (view.data === 'plan') return planView(tx, actor);
    if (view.data === 'mentor') return mentorView(tx, actor);
    return builderView(tx, actor);
  });
  return json({ ok: true, item });
});

export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  await rateLimit('darkhan-teams-write:' + user.id, 40, 60);
  const data = await readJson(req, teamsAction);
  if (data.action === 'invite') await rateLimit('darkhan-teams-invite:' + user.id, 20, 600);
  if (data.action === 'suggest') await rateLimit('darkhan-teams-suggest:' + user.id, 30, 600);
  return json({ ok: true, item: await withActor(user, (tx, actor) => teamsAct(tx, actor, data)) });
});
