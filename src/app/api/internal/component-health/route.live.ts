import { measureComponents } from '@/server/component-monitor';
import { handle, json } from '@/server/http';
import { requireOperationsSecret } from '@/server/operations-auth';

export const dynamic = 'force-dynamic';

export const GET = handle(async req => {
  requireOperationsSecret(req, process.env.HTD_COMPONENT_MONITOR_SECRET);
  const components = await measureComponents();
  const ok = !Object.values(components).includes('unavailable');
  return json({ ok, components }, ok ? 200 : 503);
});
