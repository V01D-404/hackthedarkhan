import { dbHealthy } from '@/server/db/client';
import { json } from '@/server/http';

export const dynamic = 'force-dynamic';

export async function GET() {
  const ok = await dbHealthy();
  return json({ ok }, ok ? 200 : 503);
}
