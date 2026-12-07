import { handle, json } from '@/server/http';
import { requireOperationsSecret } from '@/server/operations-auth';
import { deliverNotifications } from '@/server/os-notifications';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export const POST = handle(async req => {
  requireOperationsSecret(req, process.env.HTD_DELIVERY_WORKER_SECRET);
  return json({ ok: true, ...await deliverNotifications() });
});
