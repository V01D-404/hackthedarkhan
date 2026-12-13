// Organizer operations for the Darkhan event: task board and sponsor-logo review.
// Same-origin (handle), session + MFA actor, Zod, one transaction per call, audited in the server modules.
import { orgopsInput } from '@/lib/orgops';
import { requireUser } from '@/server/auth/session';
import { handle, json, readJson } from '@/server/http';
import { withActor } from '@/server/os-management';
import { rateLimit } from '@/server/rate-limit';
import { taskOperation } from '@/server/darkhan-tasks';
import { logoOperation } from '@/server/darkhan-sponsors';

export const dynamic = 'force-dynamic';

export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  await rateLimit('orgops:' + user.id, 120, 60);
  const data = await readJson(req, orgopsInput);
  const id = await withActor(user, (tx, actor) =>
    data.op.startsWith('task-')
      ? taskOperation(tx, actor, data as Parameters<typeof taskOperation>[2])
      : logoOperation(tx, actor, data as Parameters<typeof logoOperation>[2]).then(() => undefined),
  );
  return json({ ok: true, id });
});
