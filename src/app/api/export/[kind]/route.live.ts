// GET /api/export/{registrations|schools|budget|expenses|funding|sponsors} — organizer CSV reports.
// Restricted fields (health, dietary, emergency, guardian contact, phone) are never exported here.
import { NextResponse } from 'next/server';
import { audit } from '@/server/audit';
import { requireUser, requireRole } from '@/server/auth/session';
import { getDb } from '@/server/db/client';
import { handle, notFound } from '@/server/http';
import { l } from '@/lib/i18n/core';
import { rateLimit } from '@/server/rate-limit';
import { organizerOps } from '@/server/view-ops';

export const dynamic = 'force-dynamic';

/** CSV cell with formula-injection protection. */
const cell = (v: unknown) => {
  let t = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
  if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
  return `"${t.replace(/"/g, '""')}"`;
};
const csv = (rows: Record<string, unknown>[], cols: string[]) => '﻿' + [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n');

export const GET = handle(async (_req, ctx: { params: Promise<{ kind: string }> }) => {
  const user = await requireUser();
  requireRole(user, 'organizer');
  await rateLimit(`export:${user.id}`, 30, 600);
  const kind = (await ctx.params).kind;
  const o = await organizerOps(user);
  const sets: Record<string, [Record<string, unknown>[], string[]]> = {
    registrations: [o.registrations, ['displayName', 'legalName', 'status', 'band', 'track', 'education', 'organization', 'grade', 'province', 'city', 'travel', 'travelHelp', 'tshirtSize', 'food', 'media', 'expo', 'dayMatching']],
    schools: [o.schools as unknown as Record<string, unknown>[], ['name', 'kind', 'city', 'status', 'note']],
    budget: [o.budget as unknown as Record<string, unknown>[], ['department', 'item', 'plannedMnt', 'approved', 'note']],
    expenses: [o.expenses as unknown as Record<string, unknown>[], ['department', 'description', 'amountMnt', 'spentOn', 'receiptRef']],
    funding: [o.funding as unknown as Record<string, unknown>[], ['source', 'kind', 'status', 'amountMnt', 'note']],
    sponsors: [o.sponsors as unknown as Record<string, unknown>[], ['name', 'tier', 'status', 'publicVisible', 'pledgedMnt', 'inKind', 'booth']],
  };
  const set = sets[kind];
  if (!set) throw notFound();
  await audit(await getDb(), user.id, 'export', l(`CSV тайлан татсан: ${kind}`, `CSV report exported: ${kind}`));
  return new NextResponse(csv(set[0], set[1]), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="htd-${kind}.csv"`, 'cache-control': 'no-store' } });
});
