// Fixed-window rate limiter stored in PostgreSQL, so it holds across restarts and multiple instances.
import { sql } from 'drizzle-orm';
import { getDb } from './db/client';
import { tooMany, type HttpError } from './http';

/** exact: ignore RATE_LIMIT_SCALE (used for cooldowns that must hold in tests too). */
export async function rateLimit(key: string, limit: number, windowSeconds: number, opts: { exact?: boolean; error?: () => HttpError } = {}) {
  const db = await getDb();
  const res = await db.execute(sql`
    insert into rate_limits (key, count, reset_at)
    values (${key}, 1, now() + make_interval(secs => ${windowSeconds}))
    on conflict (key) do update set
      count = case when rate_limits.reset_at < now() then 1 else rate_limits.count + 1 end,
      reset_at = case when rate_limits.reset_at < now() then now() + make_interval(secs => ${windowSeconds}) else rate_limits.reset_at end
    returning count`);
  const rows = (res as unknown as { rows: { count: number }[] }).rows;
  // RATE_LIMIT_SCALE exists for automated tests only (many sign-ins from one address); leave it unset otherwise.
  const scale = opts.exact ? 1 : Math.max(1, Number(process.env.RATE_LIMIT_SCALE ?? 1) || 1);
  if (Number(rows[0]?.count ?? 0) > limit * scale) throw (opts.error ?? tooMany)();
}
