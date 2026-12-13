// Check-in desk API (package `access`). GET: board (totals + operator's recent scans, names only).
// POST: one scan, classified for the phone UI. Only the checkin space, on its own host when routing is on.
import { portal } from '@/lib/darkhan';
import { requireUser } from '@/server/auth/session';
import { checkinBoard, checkinScan, checkinScanInput } from '@/server/darkhan-checkin';
import { requireSpace } from '@/server/darkhan-host-guard';
import { handle, json, notFound, readJson } from '@/server/http';
import { withActor } from '@/server/os-management';
import { rateLimit } from '@/server/rate-limit';

export const dynamic = 'force-dynamic';

export const GET = handle(async () => {
  if (!portal) throw notFound();
  const user = await requireUser();
  requireSpace(user.space, ['checkin']);
  await rateLimit('checkin-board:' + user.id, 120, 60);
  return json({ ok: true, item: await withActor(user, checkinBoard) });
});

export const POST = handle(async (req) => {
  if (!portal) throw notFound();
  const user = await requireUser();
  requireSpace(user.space, ['checkin']);
  await rateLimit('checkin-scan:' + user.id, 120, 60);
  const data = await readJson(req, checkinScanInput);
  return json({ ok: true, item: await withActor(user, (tx, actor) => checkinScan(tx, actor, data.token, data.direction)) });
});
