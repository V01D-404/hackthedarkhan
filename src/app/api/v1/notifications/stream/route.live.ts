import { eq, sql } from 'drizzle-orm';
import { captureUserReader } from '@/server/auth/session';
import { getDb, schema } from '@/server/db/client';
import { handle, unauthorized } from '@/server/http';
import { rateLimit } from '@/server/rate-limit';
import { requireSameOriginStream, revisionStream } from '@/server/revision-stream';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export const GET = handle(async req => {
  requireSameOriginStream(req);
  const authenticate = await captureUserReader();
  const user = await authenticate();
  if (!user) throw unauthorized();
  await rateLimit('notification-stream:' + user.id, 12, 60);
  const db = await getDb();
  const notices = schema.notifications;
  return revisionStream(req, async () => {
    if ((await authenticate())?.id !== user.id) throw unauthorized();
    const [state] = await db.select({
      total: sql<string>`count(*)::text`,
      latest: sql<string | null>`max(${notices.createdAt})::text`,
      unread: sql<string>`count(*) filter (where ${notices.readAt} is null)::text`,
      read: sql<string | null>`max(${notices.readAt})::text`,
    }).from(notices).where(eq(notices.userId, user.id));
    return JSON.stringify(state);
  });
});
