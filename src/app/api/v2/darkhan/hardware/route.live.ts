// HTD 2027 hardware desk: kit inventory, 3D printer slots, material declarations, category-change requests
// and the organizer booth list. Same-origin (handle), session actor, Zod, one transaction per call; authorization
// and audit live in src/server/darkhan-hardware.ts.
import { hardwareInput } from '@/lib/darkhan-hardware';
import { l } from '@/lib/i18n/core';
import { requireUser } from '@/server/auth/session';
import { hardwareAct, hardwareDesk } from '@/server/darkhan-hardware';
import { bad, handle, json, readJson } from '@/server/http';
import { withActor } from '@/server/os-management';
import { rateLimit } from '@/server/rate-limit';

export const dynamic = 'force-dynamic';

export const GET = handle(async (req: Request) => {
  const space = new URL(req.url).searchParams.get('space');
  if (space !== 'app' && space !== 'org') throw bad(l('Утгаа шалгана уу.', 'Check the request values.'), 'validation');
  const user = await requireUser();
  await rateLimit('darkhan-hardware-read:' + user.id, 120, 60);
  return json({ ok: true, item: await withActor(user, (tx, actor) => hardwareDesk(tx, actor, space)) });
});

export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  await rateLimit('darkhan-hardware-write:' + user.id, 60, 60);
  const data = await readJson(req, hardwareInput);
  return json({ ok: true, ...(await withActor(user, (tx, actor) => hardwareAct(tx, actor, data))) });
});
