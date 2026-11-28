// GET /api/health — liveness + database reachability (no data).
import { dbHealthy } from '@/server/db/client';
import { json } from '@/server/http';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = await dbHealthy();
  return json({ ok: db, db }, db ? 200 : 503);
}
