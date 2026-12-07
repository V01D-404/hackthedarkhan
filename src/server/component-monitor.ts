import { and, eq, gt, lt, sql } from 'drizzle-orm';
import { getDb, schema as s } from './db/client';
import { emailTransport } from './email';

export async function measureComponents() {
  // Run small read-only probes using the same role and schema as the public handlers.
  const probe = async (check: () => Promise<unknown>) => {
    try {
      await check();
      return 'operational' as const;
    } catch {
      return 'unavailable' as const;
    }
  };
  const db = () => getDb();
  const checkTime = new Date();
  const [workspace, enrollment, chat, notifications, judging] = await Promise.all([
    probe(async () => (await db()).select({ id: s.workspaceSessions.sessionId }).from(s.workspaceSessions).limit(0)),
    probe(async () => (await db()).select({ eventId: s.osForms.eventId }).from(s.osForms).limit(0)),
    probe(async () => (await db()).select({ message: s.osChatAttachments.messageId }).from(s.osChatAttachments).limit(0)),
    probe(async () => (await db()).select({ id: s.notifications.id }).from(s.notifications).limit(0)),
    probe(async () => (await db()).select({ id: s.osRounds.id }).from(s.osRounds).limit(0)),
  ]);
  let delivery: 'operational' | 'unconfigured' | 'unavailable' = 'unavailable';
  if (notifications === 'operational') {
    if (emailTransport() === 'none') delivery = 'unconfigured';
    else {
      delivery = await probe(async () => {
        const [overdue] = await (await db()).select({ delayed: sql<number>`1` }).from(s.osNoticeDeliveries).where(and(
          eq(s.osNoticeDeliveries.state, 'queued'),
          gt(s.osNoticeDeliveries.expiresAt, checkTime),
          lt(s.osNoticeDeliveries.nextAttemptAt, new Date(checkTime.getTime() - 30 * 60_000)),
        )).limit(1);
        if (overdue) throw new Error('Delivery queue overdue');
      });
    }
  }
  return { workspace, enrollment, chat, notifications, judging, delivery, checkedAt: checkTime.toISOString() };
}
