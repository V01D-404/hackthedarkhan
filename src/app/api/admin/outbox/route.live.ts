// GET /api/admin/outbox — administrators can read queued email (needed while no email provider is configured).
import { desc } from 'drizzle-orm';
import { requireRole, requireUser } from '@/server/auth/session';
import { getDb, schema } from '@/server/db/client';
import { handle, json } from '@/server/http';

export const dynamic = 'force-dynamic';

export const GET = handle(async () => {
  const user = await requireUser();
  requireRole(user, 'admin');
  const db = await getDb();
  const rows = await db.select().from(schema.emailOutbox).orderBy(desc(schema.emailOutbox.createdAt)).limit(50);
  return json({ ok: true, outbox: rows.map((r) => ({ id: r.id, to: r.toEmail, subject: r.subject, body: r.body, sent: !!r.sentAt, transport: r.transport, error: r.error, at: r.createdAt })) });
});
