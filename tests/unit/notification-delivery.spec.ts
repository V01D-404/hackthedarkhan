import { expect, test } from '@playwright/test';
import { eq } from 'drizzle-orm';
import type { SessionUser } from '../../src/server/auth/session';
import { getDb, schema } from '../../src/server/db/client';
import { enqueueNotice, nextDelivery, notificationPreferences, updateNotificationPreferences } from '../../src/server/os-notifications';

test('operational email requires opt-in while the existing inbox stays available', async () => {
  process.env.PGLITE_DIR = 'memory://';
  const db = await getDb();
  const [row] = await db.insert(schema.users).values({
    email: 'outbox-fixture@synthetic.test', passwordHash: 'fixture', emailVerifiedAt: new Date(),
  }).returning({ id: schema.users.id });
  const identity = { id: row.id } as SessionUser;
  expect(await notificationPreferences(identity)).toEqual({ email: false });
  const enqueue = (kind: string) => db.transaction(tx => enqueueNotice(tx, row.id, kind, { mn: 'Сорил', en: 'Fixture' }));
  const states = async () => db.select({ state: schema.osNoticeDeliveries.state })
    .from(schema.osNoticeDeliveries).innerJoin(schema.notifications, eq(schema.notifications.id, schema.osNoticeDeliveries.notificationId))
    .where(eq(schema.notifications.userId, row.id));
  await enqueue('team_invitation');
  expect(await states()).toEqual([]);
  await updateNotificationPreferences(identity, true);
  await enqueue('chat_mention');
  expect(await states()).toEqual([]);
  await enqueue('mentorship');
  expect(await states()).toEqual([{ state: 'queued' }]);
  await updateNotificationPreferences(identity, false);
  await enqueue('mentorship');
  expect(await states()).toEqual([{ state: 'queued' }]);
  expect((await db.select().from(schema.notifications).where(eq(schema.notifications.userId, row.id))).length).toBe(4);
});

test('bounded retries stop on delivery, ambiguity, deadline and exhaustion', () => {
  const now = new Date('2026-12-07T00:00:00Z');
  const job = { attempts: 2, expiresAt: new Date('2026-12-07T21:00:00Z') };
  expect(nextDelivery(job, 'retry', now)).toEqual({ state: 'queued', nextAttemptAt: new Date('2026-12-07T00:01:00Z') });
  expect(nextDelivery(job, 'uncertain', now).state).toBe('uncertain');
  expect(nextDelivery(job, 'sent', now).state).toBe('sent');
  expect(nextDelivery({ ...job, attempts: 5 }, 'retry', now).state).toBe('failed');
  expect(nextDelivery({ ...job, expiresAt: now }, 'retry', now).state).toBe('failed');
});
