// Organizer task board (Todoist-style) on os_checklist. Organizer-space staff manage every task;
// an assignee (any event staff member) sees and may complete or reopen only their own tasks.
import { and, eq, inArray, isNotNull, isNull, or } from 'drizzle-orm';
import { DARKHAN as eventId, display } from '@/lib/darkhan';
import { type BoardTask, dueInstant, type OrgopsInput } from '@/lib/orgops';
import { schema as s, type Tx } from './db/client';
import { forbidden, notFound, bad } from './http';
import { l } from '@/lib/i18n/core';
import { type Actor, resolveScope } from './os-access';
import { rolesFor } from './darkhan-access';
import { staffQuery } from './darkhan-operations';

type TaskOp = Extract<OrgopsInput, { op: `task-${string}` }>;
const STAFF_ROLES = ['organizer', 'volunteer', 'judge'] as const;
const label = (name: string | null, key: string) => (display.safeParse(name).success ? name! : '№ ' + key.slice(0, 8));

/** Organizer space = an organizer grant (event or organization) with MFA, or a founder. Admin alone is not enough. */
export async function inOrgSpace(tx: Tx, actor: Actor) {
  return (await rolesFor(tx, actor)).includes('org');
}
export async function requireOrgSpace(tx: Tx, actor: Actor) {
  if (!(await inOrgSpace(tx, actor))) throw forbidden();
}

/** Assignable people: active organizers, check-in volunteers, judges and seated mentors. Names only. */
export async function taskStaff(tx: Tx, actor?: Actor) {
  const scope = await resolveScope(tx, { kind: 'event', id: eventId });
  const rows = await tx
    .select({ id: s.users.id, name: s.userProfiles.displayName })
    .from(s.scopedRoleGrants)
    .innerJoin(s.users, eq(s.users.id, s.scopedRoleGrants.userId))
    .leftJoin(s.userProfiles, eq(s.userProfiles.userId, s.users.id))
    .where(
      and(
        or(eq(s.scopedRoleGrants.eventId, eventId), eq(s.scopedRoleGrants.organizationId, scope.organizationId ?? '')),
        inArray(s.scopedRoleGrants.role, [...STAFF_ROLES]),
        isNotNull(s.users.totpEnabledAt),
        isNotNull(s.users.emailVerifiedAt),
        isNull(s.users.disabledAt),
      ),
    );
  const mentors = await staffQuery(tx, 'mentor');
  const people = new Map<string, string>();
  for (const p of [...rows, ...mentors]) people.set(p.id, label(p.name, p.id));
  if (actor && !people.has(actor.id)) {
    const [me] = await tx
      .select({ name: s.userProfiles.displayName })
      .from(s.userProfiles)
      .where(eq(s.userProfiles.userId, actor.id));
    people.set(actor.id, label(me?.name ?? null, actor.id));
  }
  return [...people].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

async function names(tx: Tx, ids: string[]) {
  if (!ids.length) return new Map<string, string>();
  const rows = await tx
    .select({ id: s.users.id, name: s.userProfiles.displayName })
    .from(s.users)
    .leftJoin(s.userProfiles, eq(s.userProfiles.userId, s.users.id))
    .where(inArray(s.users.id, ids));
  return new Map(rows.map((r) => [r.id, label(r.name, r.id)]));
}

/** Live (not deleted) tasks, optionally only those assigned to one person. */
export async function listTasks(tx: Tx, assigneeId?: string): Promise<BoardTask[]> {
  const c = s.osChecklist;
  const rows = await tx
    .select()
    .from(c)
    .where(and(eq(c.eventId, eventId), isNull(c.deletedAt), assigneeId ? eq(c.assigneeId, assigneeId) : undefined))
    .orderBy(c.done, c.priority, c.dueAt, c.createdAt, c.id);
  const who = await names(tx, [...new Set(rows.flatMap((r) => [r.assigneeId, r.completedBy]).filter((x): x is string => !!x))]);
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    priority: r.priority,
    done: r.done,
    dueAt: r.dueAt?.toISOString() ?? null,
    dueTime: r.dueTime,
    assignee: r.assigneeId ? { id: r.assigneeId, name: who.get(r.assigneeId) ?? '—' } : null,
    completedBy: r.completedBy ? (who.get(r.completedBy) ?? '—') : null,
    completedAt: r.completedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
  }));
}

/** Tasks for the signed-in staff member (any space). Never other people's tasks. */
export const myTasks = (tx: Tx, actor: Actor) => listTasks(tx, actor.id);

async function audit(tx: Tx, actor: Actor, action: string, subject: string) {
  const scope = await resolveScope(tx, { kind: 'event', id: eventId });
  await tx.insert(s.osAudit).values({ ...scope, actorId: actor.id, action: 'task_' + action, subject });
}

async function assignable(tx: Tx, actor: Actor, id: string | null) {
  if (id && !(await taskStaff(tx, actor)).some((p) => p.id === id))
    throw bad(l('Хариуцагч зөвхөн эвентийн ажилтан байна.', 'The assignee must be event staff.'), 'assignee');
  return id;
}

export async function taskOperation(tx: Tx, actor: Actor, input: TaskOp) {
  const c = s.osChecklist;
  const key = (id: string) => and(eq(c.eventId, eventId), eq(c.id, id), isNull(c.deletedAt));
  const org = await inOrgSpace(tx, actor);
  if (input.op === 'task-complete') {
    const [task] = await tx.select().from(c).where(key(input.id)).for('update');
    if (!task) throw notFound();
    // Assignees may tick off or reopen their own task; everything else is organizer-only.
    if (!org && task.assigneeId !== actor.id) throw forbidden();
    if (task.done === input.done) return task.id;
    await tx
      .update(c)
      .set(
        input.done
          ? { done: true, completedAt: new Date(), completedBy: actor.id, updatedAt: new Date() }
          : { done: false, completedAt: null, completedBy: null, updatedAt: new Date() },
      )
      .where(eq(c.id, task.id));
    await audit(tx, actor, input.done ? 'completed' : 'reopened', task.id);
    return task.id;
  }
  if (!org) throw forbidden();
  if (input.op === 'task-delete') {
    const [gone] = await tx
      .update(c)
      .set({ deletedAt: new Date(), deletedBy: actor.id, updatedAt: new Date() })
      .where(key(input.id))
      .returning({ id: c.id });
    if (!gone) throw notFound();
    await audit(tx, actor, 'deleted', gone.id);
    return gone.id;
  }
  const values = {
    title: input.title,
    description: input.description,
    priority: input.priority,
    assigneeId: await assignable(tx, actor, input.assigneeId),
    dueAt: input.due ? dueInstant(input.due) : null,
    dueTime: !!input.due?.time,
    updatedAt: new Date(),
  };
  if (input.op === 'task-create') {
    const [row] = await tx.insert(c).values({ ...values, eventId, createdBy: actor.id }).returning({ id: c.id });
    await audit(tx, actor, 'created', row.id);
    return row.id;
  }
  const [row] = await tx.update(c).set(values).where(key(input.id)).returning({ id: c.id });
  if (!row) throw notFound();
  await audit(tx, actor, 'updated', row.id);
  return row.id;
}
