// GET /api/health — liveness + database reachability. Only a coarse failure category, never details.
import { dbDiagnosis } from '@/server/db/client';
import { json } from '@/server/http';

export const dynamic = 'force-dynamic';

export async function GET() {
  const d = await dbDiagnosis();
  return json({ ok: d.ok, db: d.ok, ...(d.reason && { reason: d.reason }) }, d.ok ? 200 : 503);
}
