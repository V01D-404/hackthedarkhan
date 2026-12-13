import { l } from '@/lib/i18n/core';
import { eventInput, itemId, managementInput, roleInput, scopeInput } from '@/lib/os-contract';
import { requireUser } from '@/server/auth/session';
import { bad, handle, json, notFound, readJson } from '@/server/http';
import { changeGrant, createEvent, createOrganization, listAudit, listEvents, listGrants, listOrganizations, withActor } from '@/server/os-management';
import { rateLimit } from '@/server/rate-limit';
import { requireSpace } from '@/server/darkhan-host-guard';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ resource: string }> };
const invalid = () => bad(l('Утгаа шалгана уу.', 'Check the request values.'), 'validation');

const page = <T extends { id: string }>(rows: T[]) =>
  json({ ok: true, items: rows.slice(0, 50), nextCursor: rows.length > 50 ? rows[49].id : null });

export const GET = handle(async (req: Request, { params }: Context) => {
  const { resource } = await params;
  const user = await requireUser();
  await rateLimit('os-list:' + user.id, 120, 60);
  const query = new URL(req.url).searchParams;
  const cursor = itemId.optional().safeParse(query.get('cursor') ?? undefined);
  if (!cursor.success) throw invalid();
  if (resource === 'me') return json({ ok: true, item: await withActor(user, async (_tx, actor) => ({
    id: actor.id, founder: actor.founder, mfa: actor.mfa,
    grants: actor.grants.map(({ role, organizationId, eventId }) => ({
      role, organizationId, eventId, active: role === 'participant' || actor.mfa,
    })),
  })) });
  if (resource === 'organizations') return page(await withActor(user, (tx, actor) => listOrganizations(tx, actor, cursor.data)));
  if (resource === 'events') return page(await withActor(user, (tx, actor) => listEvents(tx, actor, cursor.data)));
  if (resource === 'roles' || resource === 'audit') {
    requireSpace(user.space, ['admin']);
    const kind = query.get('kind');
    const scope = scopeInput.safeParse(kind === 'platform' ? { kind } : { kind, id: query.get('id') });
    if (!scope.success) throw invalid();
    return resource === 'roles'
      ? page(await withActor(user, (tx, actor) => listGrants(tx, actor, scope.data, cursor.data)))
      : page(await withActor(user, (tx, actor) => listAudit(tx, actor, scope.data, cursor.data)));
  }
  throw notFound();
});

export const POST = handle(async (req: Request, { params }: Context) => {
  const { resource } = await params;
  const user = await requireUser();
  requireSpace(user.space, ['admin']);
  await rateLimit('os-write:' + user.id, 60, 60);
  if (resource === 'organizations') {
    const data = await readJson(req, managementInput.strict());
    return json({ ok: true, item: await withActor(user, (tx, actor) => createOrganization(tx, actor, data)) }, 201);
  }
  if (resource === 'events') {
    const data = await readJson(req, eventInput);
    return json({ ok: true, item: await withActor(user, (tx, actor) => createEvent(tx, actor, data)) }, 201);
  }
  if (resource === 'roles') {
    const data = await readJson(req, roleInput);
    return json({ ok: true, ...await withActor(user, (tx, actor) => changeGrant(tx, actor, data, 'grant'), data.userId) });
  }
  throw notFound();
});

export const DELETE = handle(async (req: Request, { params }: Context) => {
  if ((await params).resource !== 'roles') throw notFound();
  const user = await requireUser();
  requireSpace(user.space, ['admin']);
  await rateLimit('os-write:' + user.id, 60, 60);
  const data = await readJson(req, roleInput);
  return json({ ok: true, ...await withActor(user, (tx, actor) => changeGrant(tx, actor, data, 'revoke'), data.userId) });
});
