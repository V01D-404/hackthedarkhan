import { dbHealthy } from '@/server/db/client';
import { handle, json } from '@/server/http';

export const dynamic = 'force-dynamic';

export const GET = handle(async () => {
  const ok = await dbHealthy();
  return json({ ok }, ok ? 200 : 503);
});
