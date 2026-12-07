import { createHash, timingSafeEqual } from 'node:crypto';
import { forbidden, handle, json, notFound } from '@/server/http';
import { deliverNotifications } from '@/server/os-notifications';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const digest = (value: string) => createHash('sha256').update(value).digest();
export const POST = handle(async req => {
  const secret = process.env.HTD_DELIVERY_WORKER_SECRET;
  if (!secret || secret.length < 32) throw notFound();
  const expected = digest('Bearer ' + secret);
  if (!timingSafeEqual(digest(req.headers.get('authorization') ?? ''), expected)) throw forbidden();
  return json({ ok: true, ...await deliverNotifications() });
});
