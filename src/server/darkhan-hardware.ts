// HTD 2027 hardware desk: Arduino/kit inventory, staff-supervised 3D printer slots, engineering material
// declarations (rules §6.3), category-change requests (rules §4.1) and the organizer booth list (rules §9).
//
// Who may act:
// - Team actions: any member (captain or not) of a formed team whose own application is accepted, from the
//   participant space. Sponsors, judges, mentors and other staff are refused.
// - Organizer actions: `event.manage` on the Darkhan event (host isolation applies through `can`).
//
// Concurrency: every capacity decision runs under a row lock (item row for kits; team row then slot row for
// printer bookings) and is re-checked by the 0027 triggers and partial unique indexes in the database.
import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import { DARKHAN as eventId } from '@/lib/darkhan';
import { ACTIVE_STATES, PRINTER_TEAM_LIMIT, type HardwareInput, type ReservationState } from '@/lib/darkhan-hardware';
import { l } from '@/lib/i18n/core';
import { schema as s, type Tx } from './db/client';
import { bad, forbidden, HttpError, notFound } from './http';
import { requirePermission, resolveScope, type Actor } from './os-access';
import { rolesFor } from './darkhan-access';
import { myTeam, participant } from './os-projects';

const conflict = (code: string, mn: string, en: string) => new HttpError(409, l(mn, en), code);
const active = (col: typeof s.osHwReservations.status | typeof s.osPrinterBookings.status) => inArray(col, [...ACTIVE_STATES]);
const r = s.osHwReservations,
  b = s.osPrinterBookings,
  slots = s.osPrinterSlots,
  items = s.osHwItems;

async function config(tx: Tx) {
  const [cfg] = await tx.select().from(s.eventSettings).where(eq(s.eventSettings.eventId, eventId));
  if (!cfg) throw notFound();
  const pastDeadline = !!cfg.submissionDeadline && cfg.submissionDeadline <= new Date();
  // Reservations and declarations are open from team formation until the build window closes.
  const open = !['CONCEPT', 'INTERNAL_TESTING', 'EVENT_COMPLETED'].includes(cfg.lifecycle) && !cfg.submissionsLocked && !pastDeadline;
  return { cfg, open, pastDeadline };
}

/** The caller's formed team, or null. Throws 403 unless the caller is an accepted participant. */
async function ownTeam(tx: Tx, actor: Actor) {
  if (!(await rolesFor(tx, actor)).includes('app')) throw forbidden();
  await participant(tx, eventId, actor.id);
  const team = await myTeam(tx, eventId, actor.id);
  return team?.captainId ? team : null;
}
async function requireTeam(tx: Tx, actor: Actor) {
  const team = await ownTeam(tx, actor);
  if (!team) throw forbidden();
  return team;
}
const closed = () =>
  conflict('hardware_closed', 'Захиалгын хугацаа хаагдсан байна.', 'Reservations are closed.');

async function audit(tx: Tx, actor: Actor, action: string, subject: string) {
  const scope = await resolveScope(tx, { kind: 'event', id: eventId });
  await tx.insert(s.osAudit).values({ ...scope, actorId: actor.id, action: 'hw_' + action, subject });
}

async function itemUsage(tx: Tx) {
  return tx
    .select({ item: r.itemId, team: r.teamId, status: r.status, n: sql<number>`sum(${r.quantity})::int` })
    .from(r)
    .where(and(eq(r.eventId, eventId), active(r.status)))
    .groupBy(r.itemId, r.teamId, r.status);
}

// ───────────── reads ─────────────
export async function hardwareDesk(tx: Tx, actor: Actor, space: 'app' | 'org') {
  return space === 'org' ? orgDesk(tx, actor) : teamDesk(tx, actor);
}
export type TeamHardware = Awaited<ReturnType<typeof teamDesk>>;
export type OrgHardware = Awaited<ReturnType<typeof orgDesk>>;

async function teamDesk(tx: Tx, actor: Actor) {
  const team = await ownTeam(tx, actor);
  const { cfg, open } = await config(tx);
  if (!team) return { team: null, open } as const;
  const now = new Date();
  const usage = await itemUsage(tx);
  const inventory = (await tx.select().from(items).where(eq(items.eventId, eventId)).orderBy(asc(items.name))).map((i) => {
    const used = usage.filter((u) => u.item === i.id);
    const reserved = used.reduce((n, u) => n + u.n, 0);
    const mine = used.filter((u) => u.team === team.id).reduce((n, u) => n + u.n, 0);
    return { id: i.id, name: i.name, note: i.note, supervised: i.supervised, total: i.total, available: Math.max(0, i.total - reserved), teamLimit: i.teamLimit, mine };
  });
  const slotRows = await tx
    .select({ slot: slots, booking: { id: b.id, team: b.teamId } })
    .from(slots)
    .leftJoin(b, and(eq(b.slotId, slots.id), active(b.status)))
    .where(and(eq(slots.eventId, eventId), isNull(slots.closedAt), gt(slots.endsAt, now)))
    .orderBy(asc(slots.startsAt), asc(slots.printer));
  const reservations = await tx
    .select({ id: r.id, item: items.name, status: r.status, createdAt: r.createdAt, handedOutAt: r.handedOutAt, closedAt: r.closedAt })
    .from(r)
    .innerJoin(items, eq(items.id, r.itemId))
    .where(and(eq(r.eventId, eventId), eq(r.teamId, team.id)))
    .orderBy(desc(r.createdAt))
    .limit(50);
  const bookings = await tx
    .select({ id: b.id, printer: slots.printer, startsAt: slots.startsAt, endsAt: slots.endsAt, note: slots.note, status: b.status, closedAt: b.closedAt })
    .from(b)
    .innerJoin(slots, eq(slots.id, b.slotId))
    .where(and(eq(b.eventId, eventId), eq(b.teamId, team.id)))
    .orderBy(desc(slots.startsAt))
    .limit(50);
  const [materials] = await tx
    .select()
    .from(s.osMaterials)
    .where(and(eq(s.osMaterials.eventId, eventId), eq(s.osMaterials.teamId, team.id)));
  const [project] = await tx
    .select({ id: s.osProjects.id, booth: s.osProjects.booth, category: s.osProjects.category })
    .from(s.osProjects)
    .where(and(eq(s.osProjects.eventId, eventId), eq(s.osProjects.teamId, team.id)));
  const changes = project
    ? await tx
        .select({ id: s.osCategoryChanges.id, from: s.osCategoryChanges.fromCategory, to: s.osCategoryChanges.toCategory, reason: s.osCategoryChanges.reason, status: s.osCategoryChanges.status, createdAt: s.osCategoryChanges.createdAt })
        .from(s.osCategoryChanges)
        .where(eq(s.osCategoryChanges.projectId, project.id))
        .orderBy(desc(s.osCategoryChanges.createdAt))
    : [];
  const upcomingMine = bookings.filter((x) => (ACTIVE_STATES as readonly string[]).includes(x.status) && x.endsAt > now).length;
  return {
    team: { id: team.id, name: team.name },
    open,
    deadline: cfg.submissionDeadline,
    inventory,
    slots: slotRows.map(({ slot, booking }) => ({
      id: slot.id,
      printer: slot.printer,
      startsAt: slot.startsAt,
      endsAt: slot.endsAt,
      note: slot.note,
      started: slot.startsAt <= now,
      state: !booking ? ('free' as const) : booking.team === team.id ? ('mine' as const) : ('taken' as const),
    })),
    printer: { limit: PRINTER_TEAM_LIMIT, active: upcomingMine },
    reservations: reservations,
    bookings: bookings.map((x) => ({ ...x, cancellable: x.status === 'reserved' && x.startsAt > now })),
    materials: materials
      ? { parts: materials.parts, tools: materials.tools, risky: materials.risky, revision: materials.revision, updatedAt: materials.updatedAt, reviewedAt: materials.reviewedAt, reviewNote: materials.reviewNote }
      : null,
    category: project
      ? {
          current: project.category,
          submitted: project.booth !== null,
          changes,
          canRequest:
            open && project.booth !== null && !!project.category && !changes.some((c) => c.status === 'approved' || c.status === 'pending'),
        }
      : null,
  } as const;
}

async function orgDesk(tx: Tx, actor: Actor) {
  const scope = await resolveScope(tx, { kind: 'event', id: eventId });
  requirePermission(actor, 'event.manage', scope);
  const { cfg, open } = await config(tx);
  const teams = s.osTeams;
  const usage = await itemUsage(tx);
  const inventory = (await tx.select().from(items).where(eq(items.eventId, eventId)).orderBy(asc(items.name))).map((i) => {
    const used = usage.filter((u) => u.item === i.id);
    const reserved = used.filter((u) => u.status === 'reserved').reduce((n, u) => n + u.n, 0);
    const handedOut = used.filter((u) => u.status === 'handed_out').reduce((n, u) => n + u.n, 0);
    return { ...i, reserved, handedOut, available: Math.max(0, i.total - reserved - handedOut) };
  });
  const reservations = await tx
    .select({ id: r.id, team: teams.name, item: items.name, quantity: r.quantity, status: r.status, createdAt: r.createdAt, handedOutAt: r.handedOutAt, closedAt: r.closedAt })
    .from(r)
    .innerJoin(items, eq(items.id, r.itemId))
    .innerJoin(teams, eq(teams.id, r.teamId))
    .where(eq(r.eventId, eventId))
    .orderBy(sql`case ${r.status} when 'reserved' then 0 when 'handed_out' then 1 else 2 end`, desc(r.createdAt))
    .limit(200);
  const slotRows = await tx
    .select({ slot: slots, booking: { id: b.id, status: b.status, team: teams.name } })
    .from(slots)
    .leftJoin(b, and(eq(b.slotId, slots.id), active(b.status)))
    .leftJoin(teams, eq(teams.id, b.teamId))
    .where(eq(slots.eventId, eventId))
    .orderBy(asc(slots.startsAt), asc(slots.printer))
    .limit(300);
  const materials = await tx
    .select({ teamId: teams.id, team: teams.name, parts: s.osMaterials.parts, tools: s.osMaterials.tools, risky: s.osMaterials.risky, revision: s.osMaterials.revision, updatedAt: s.osMaterials.updatedAt, reviewedAt: s.osMaterials.reviewedAt, reviewNote: s.osMaterials.reviewNote })
    .from(s.osMaterials)
    .innerJoin(teams, eq(teams.id, s.osMaterials.teamId))
    .where(eq(s.osMaterials.eventId, eventId))
    .orderBy(sql`${s.osMaterials.reviewedAt} is not null`, asc(teams.name));
  return {
    open,
    deadline: cfg.submissionDeadline,
    locked: cfg.submissionsLocked,
    inventory,
    reservations,
    slots: slotRows.map(({ slot, booking }) => ({
      ...slot,
      booking: booking?.id && booking.status ? { id: booking.id, status: booking.status, team: booking.team ?? '' } : null,
    })),
    materials,
    ...(await boothList(tx)),
  } as const;
}

/** Booths exist only for teams that actually submitted (assigned once, on first submission, in order). */
async function boothList(tx: Tx) {
  const p = s.osProjects,
    teams = s.osTeams;
  const latest = tx
    .select({ project: s.osSubmissions.projectId, at: sql<Date>`max(${s.osSubmissions.createdAt})`.as('at') })
    .from(s.osSubmissions)
    .groupBy(s.osSubmissions.projectId)
    .as('latest');
  const booths = await tx
    .select({ booth: p.booth, team: teams.name, title: p.title, category: p.category, projectId: p.id, submittedAt: latest.at })
    .from(p)
    .innerJoin(teams, eq(teams.id, p.teamId))
    .leftJoin(latest, eq(latest.project, p.id))
    .where(and(eq(p.eventId, eventId), isNotNull(p.booth)))
    .orderBy(asc(p.booth));
  const [formed] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(teams)
    .where(and(eq(teams.eventId, eventId), isNotNull(teams.captainId)));
  const categoryRequests = await tx
    .select({ id: s.osCategoryChanges.id, team: teams.name, booth: p.booth, from: s.osCategoryChanges.fromCategory, to: s.osCategoryChanges.toCategory, reason: s.osCategoryChanges.reason, status: s.osCategoryChanges.status, createdAt: s.osCategoryChanges.createdAt })
    .from(s.osCategoryChanges)
    .innerJoin(p, eq(p.id, s.osCategoryChanges.projectId))
    .innerJoin(teams, eq(teams.id, p.teamId))
    .where(eq(s.osCategoryChanges.eventId, eventId))
    .orderBy(sql`${s.osCategoryChanges.status} <> 'pending'`, desc(s.osCategoryChanges.createdAt))
    .limit(100);
  return { booths: booths.map((x) => ({ ...x, booth: x.booth! })), teamsWithoutBooth: Math.max(0, formed.n - booths.length), categoryRequests };
}

// ───────────── writes ─────────────
export async function hardwareAct(tx: Tx, actor: Actor, input: HardwareInput): Promise<{ id?: string }> {
  switch (input.action) {
    case 'reserve':
    case 'book':
    case 'cancel':
    case 'declare':
    case 'categoryRequest':
    case 'categoryWithdraw':
      return teamAct(tx, actor, input);
    default: {
      requirePermission(actor, 'event.manage', await resolveScope(tx, { kind: 'event', id: eventId }));
      return orgAct(tx, actor, input);
    }
  }
}

type TeamInput = Extract<HardwareInput, { action: 'reserve' | 'book' | 'cancel' | 'declare' | 'categoryRequest' | 'categoryWithdraw' }>;
async function teamAct(tx: Tx, actor: Actor, input: TeamInput): Promise<{ id?: string }> {
  const team = await requireTeam(tx, actor);
  const { cfg, open } = await config(tx);
  const now = new Date();
  if (input.action === 'reserve') {
    if (!open) throw closed();
    // Item row lock: concurrent reservations of the same item are decided one at a time.
    const [item] = await tx
      .select()
      .from(items)
      .where(and(eq(items.eventId, eventId), eq(items.id, input.itemId)))
      .for('update');
    if (!item) throw notFound();
    const usage = (await itemUsage(tx)).filter((u) => u.item === item.id);
    const used = usage.reduce((n, u) => n + u.n, 0);
    const mine = usage.filter((u) => u.team === team.id).reduce((n, u) => n + u.n, 0);
    if (mine + 1 > item.teamLimit)
      throw conflict('team_limit', `Нэг баг энэ төхөөрөмжөөс ${item.teamLimit}-аас ихийг захиалах боломжгүй.`, `A team may reserve at most ${item.teamLimit} of this item.`);
    if (used + 1 > item.total) throw conflict('out_of_stock', 'Нөөц дууссан байна.', 'Out of stock.');
    const [row] = await tx
      .insert(r)
      .values({ eventId, itemId: item.id, teamId: team.id, quantity: 1, reservedBy: actor.id })
      .returning({ id: r.id });
    await audit(tx, actor, 'reserve', row.id);
    return row;
  }
  if (input.action === 'book') {
    if (!open) throw closed();
    // Lock order everywhere: team row, then slot row (the database trigger uses the same order).
    await tx.select({ id: s.osTeams.id }).from(s.osTeams).where(eq(s.osTeams.id, team.id)).for('no key update');
    const [slot] = await tx
      .select()
      .from(slots)
      .where(and(eq(slots.eventId, eventId), eq(slots.id, input.slotId)))
      .for('update');
    if (!slot || slot.closedAt) throw notFound();
    if (slot.startsAt <= now) throw conflict('slot_past', 'Энэ цаг эхэлсэн эсвэл өнгөрсөн байна.', 'This slot has already started.');
    const [taken] = await tx.select({ team: b.teamId }).from(b).where(and(eq(b.slotId, slot.id), active(b.status)));
    if (taken?.team === team.id) return {};
    if (taken) throw conflict('slot_taken', 'Энэ цагийг өөр баг захиалсан байна.', 'Another team booked this slot.');
    const mine = await tx
      .select({ id: b.id })
      .from(b)
      .innerJoin(slots, eq(slots.id, b.slotId))
      .where(and(eq(b.eventId, eventId), eq(b.teamId, team.id), active(b.status), gt(slots.endsAt, now)));
    if (mine.length >= PRINTER_TEAM_LIMIT)
      throw conflict('printer_team_limit', `Нэг баг хамгийн ихдээ ${PRINTER_TEAM_LIMIT} идэвхтэй хэвлэлтийн цагтай байна.`, `A team may hold at most ${PRINTER_TEAM_LIMIT} active printer slots.`);
    const [row] = await tx.insert(b).values({ eventId, slotId: slot.id, teamId: team.id, reservedBy: actor.id }).returning({ id: b.id });
    await audit(tx, actor, 'book', row.id);
    return row;
  }
  if (input.action === 'cancel') {
    // A team may cancel its own reservation while it is still waiting; cancellation frees capacity at once.
    if (input.kind === 'item') {
      const [row] = await tx
        .select()
        .from(r)
        .where(and(eq(r.eventId, eventId), eq(r.id, input.id), eq(r.teamId, team.id)))
        .for('update');
      if (!row) throw notFound();
      if (row.status === 'cancelled') return {};
      if (row.status !== 'reserved')
        throw conflict('not_cancellable', 'Олгосон төхөөрөмжийг зохион байгуулагчид буцааж өгнө үү.', 'Return handed-out equipment to the organizers.');
      await tx.update(r).set({ status: 'cancelled', closedAt: now, closedBy: actor.id }).where(eq(r.id, row.id));
    } else {
      const [row] = await tx
        .select({ booking: b, startsAt: slots.startsAt })
        .from(b)
        .innerJoin(slots, eq(slots.id, b.slotId))
        .where(and(eq(b.eventId, eventId), eq(b.id, input.id), eq(b.teamId, team.id)))
        .for('update', { of: b });
      if (!row) throw notFound();
      if (row.booking.status === 'cancelled') return {};
      if (row.booking.status !== 'reserved' || row.startsAt <= now)
        throw conflict('not_cancellable', 'Эхэлсэн цагийг зөвхөн зохион байгуулагч цуцална.', 'Only organizers can cancel a slot that has started.');
      await tx.update(b).set({ status: 'cancelled', closedAt: now, closedBy: actor.id }).where(eq(b.id, row.booking.id));
    }
    await audit(tx, actor, 'cancel_' + input.kind, input.id);
    return { id: input.id };
  }
  if (input.action === 'declare') {
    if (!open) throw closed();
    const key = and(eq(s.osMaterials.eventId, eventId), eq(s.osMaterials.teamId, team.id));
    const [current] = await tx.select().from(s.osMaterials).where(key).for('update');
    if ((current?.revision ?? 0) !== input.expectedRevision)
      throw conflict('stale_revision', 'Жагсаалтыг өөр гишүүн шинэчилсэн байна. Дахин ачаална уу.', 'Another member updated the list. Reload.');
    const values = { parts: input.parts, tools: input.tools, risky: input.risky, updatedBy: actor.id, updatedAt: now, reviewedAt: null, reviewedBy: null, reviewNote: '' };
    if (current) await tx.update(s.osMaterials).set({ ...values, revision: current.revision + 1 }).where(key);
    else await tx.insert(s.osMaterials).values({ ...values, eventId, teamId: team.id, revision: 1 });
    await audit(tx, actor, 'declare', team.id);
    return { id: team.id };
  }
  const [project] = await tx
    .select()
    .from(s.osProjects)
    .where(and(eq(s.osProjects.eventId, eventId), eq(s.osProjects.teamId, team.id)))
    .for('update');
  if (!project) throw notFound();
  if (input.action === 'categoryWithdraw') {
    const [row] = await tx
      .update(s.osCategoryChanges)
      .set({ status: 'withdrawn', decidedAt: now, decidedBy: actor.id })
      .where(and(eq(s.osCategoryChanges.id, input.id), eq(s.osCategoryChanges.projectId, project.id), eq(s.osCategoryChanges.status, 'pending')))
      .returning({ id: s.osCategoryChanges.id });
    if (!row) throw notFound();
    await audit(tx, actor, 'category_withdraw', row.id);
    return row;
  }
  // categoryRequest — official §4.1: once, with organizer approval, before the deadline.
  if (!open || cfg.lifecycle !== 'EVENT_LIVE') throw conflict('submissions_closed', 'Төсөл хүлээн авах хугацаа дууссан.', 'Submissions are closed.');
  if (project.booth === null || !project.category)
    throw bad(l('Чиглэл илгээхээс өмнө чөлөөтэй солигдоно. Төслөө засварлана уу.', 'Before the first submission, change the category in the project form.'), 'not_submitted');
  if (project.category === input.to) throw bad(l('Өөр чиглэл сонгоно уу.', 'Choose a different category.'), 'same_category');
  const previous = await tx
    .select({ status: s.osCategoryChanges.status })
    .from(s.osCategoryChanges)
    .where(and(eq(s.osCategoryChanges.projectId, project.id), inArray(s.osCategoryChanges.status, ['pending', 'approved'])));
  if (previous.some((x) => x.status === 'approved'))
    throw conflict('category_changed', 'Чиглэлийг нэг удаа сольсон байна.', 'The category was already changed once.');
  if (previous.length) throw conflict('category_pending', 'Хүсэлт хянагдаж байна.', 'A request is already pending.');
  const [row] = await tx
    .insert(s.osCategoryChanges)
    .values({ eventId, projectId: project.id, fromCategory: project.category, toCategory: input.to, reason: input.reason, requestedBy: actor.id })
    .returning({ id: s.osCategoryChanges.id });
  await audit(tx, actor, 'category_request', row.id);
  return row;
}

type OrgInput = Exclude<HardwareInput, TeamInput>;
const transitions: Record<ReservationState, ReservationState[]> = {
  reserved: ['handed_out', 'cancelled'],
  handed_out: ['returned'],
  returned: [],
  cancelled: [],
};
async function orgAct(tx: Tx, actor: Actor, input: OrgInput): Promise<{ id?: string }> {
  const now = new Date();
  switch (input.action) {
    case 'item': {
      const { id, ...values } = input;
      const [clash] = await tx
        .select({ id: items.id })
        .from(items)
        .where(and(eq(items.eventId, eventId), sql`lower(${items.name}) = lower(${values.name})`, id ? ne(items.id, id) : undefined));
      if (clash) throw conflict('item_name', 'Ийм нэртэй төхөөрөмж бүртгэлтэй байна.', 'An item with this name exists.');
      const fields = { name: values.name, note: values.note, total: values.total, teamLimit: values.teamLimit, supervised: values.supervised };
      if (!id) {
        const [row] = await tx.insert(items).values({ ...fields, eventId }).returning({ id: items.id });
        await audit(tx, actor, 'item_created', row.id + '/' + values.total);
        return row;
      }
      const [item] = await tx.select().from(items).where(and(eq(items.eventId, eventId), eq(items.id, id))).for('update');
      if (!item) throw notFound();
      const used = (await itemUsage(tx)).filter((u) => u.item === id).reduce((n, u) => n + u.n, 0);
      if (values.total < used)
        throw conflict('below_reserved', `Одоо ${used} ширхэг захиалагдсан/олгогдсон тул нийт тоо үүнээс бага байж болохгүй.`, `${used} are reserved or handed out; the total cannot be lower.`);
      await tx.update(items).set({ ...fields, updatedAt: now }).where(eq(items.id, id));
      await audit(tx, actor, 'item_updated', id + '/' + values.total);
      return { id };
    }
    case 'advance': {
      const table = input.kind === 'item' ? r : b;
      const [row] = await tx
        .select({ status: table.status })
        .from(table)
        .where(and(eq(table.eventId, eventId), eq(table.id, input.id)))
        .for('update');
      if (!row) throw notFound();
      if (row.status === input.to) return { id: input.id };
      if (!transitions[row.status].includes(input.to))
        throw conflict('reservation_state', 'Энэ төлөвт шилжүүлэх боломжгүй.', 'That status change is not allowed.');
      const set =
        input.to === 'handed_out'
          ? { status: input.to, handedOutAt: now, handedOutBy: actor.id }
          : { status: input.to, closedAt: now, closedBy: actor.id };
      if (input.kind === 'item') await tx.update(r).set(set).where(eq(r.id, input.id));
      else await tx.update(b).set(set).where(eq(b.id, input.id));
      await audit(tx, actor, input.kind + '_' + input.to, input.id);
      return { id: input.id };
    }
    case 'slot': {
      const startsAt = new Date(input.startsAt),
        endsAt = new Date(input.endsAt);
      if (endsAt <= startsAt || endsAt.getTime() - startsAt.getTime() > 12 * 3600_000)
        throw bad(l('Дуусах цаг эхлэхээс хойш, 12 цагаас богино байна.', 'End must be after start and within 12 hours.'), 'slot_span');
      if (startsAt <= now) throw bad(l('Ирээдүйн цаг сонгоно уу.', 'Choose a future time.'), 'slot_past');
      const [overlap] = await tx
        .select({ id: slots.id })
        .from(slots)
        .where(
          and(
            eq(slots.eventId, eventId),
            isNull(slots.closedAt),
            sql`lower(${slots.printer}) = lower(${input.printer})`,
            sql`${slots.startsAt} < ${endsAt.toISOString()}::timestamptz`,
            sql`${slots.endsAt} > ${startsAt.toISOString()}::timestamptz`,
          ),
        );
      if (overlap) throw conflict('slot_overlap', 'Энэ принтерт давхцсан цаг байна.', 'This printer already has an overlapping slot.');
      const [row] = await tx
        .insert(slots)
        .values({ eventId, printer: input.printer, startsAt, endsAt, note: input.note, createdBy: actor.id })
        .onConflictDoNothing()
        .returning({ id: slots.id });
      if (!row) throw conflict('slot_overlap', 'Энэ принтерт давхцсан цаг байна.', 'This printer already has an overlapping slot.');
      await audit(tx, actor, 'slot_created', row.id);
      return row;
    }
    case 'closeSlot': {
      const [slot] = await tx.select().from(slots).where(and(eq(slots.eventId, eventId), eq(slots.id, input.id))).for('update');
      if (!slot) throw notFound();
      if (slot.closedAt) return { id: slot.id };
      const [booked] = await tx.select({ id: b.id }).from(b).where(and(eq(b.slotId, slot.id), active(b.status)));
      if (booked) throw conflict('slot_booked', 'Захиалгыг эхлээд цуцлах эсвэл дуусгана уу.', 'Cancel or finish the booking first.');
      await tx.update(slots).set({ closedAt: now }).where(eq(slots.id, slot.id));
      await audit(tx, actor, 'slot_closed', slot.id);
      return { id: slot.id };
    }
    case 'review': {
      const [row] = await tx
        .update(s.osMaterials)
        .set({ reviewedAt: now, reviewedBy: actor.id, reviewNote: input.note })
        .where(and(eq(s.osMaterials.eventId, eventId), eq(s.osMaterials.teamId, input.teamId)))
        .returning({ id: s.osMaterials.teamId });
      if (!row) throw notFound();
      await audit(tx, actor, 'materials_reviewed', input.teamId);
      return { id: row.id };
    }
    case 'categoryDecision':
      return decideCategory(tx, actor, input.id, input.approve);
  }
}

async function decideCategory(tx: Tx, actor: Actor, id: string, approve: boolean) {
  // Same lock order as submissions: event settings first.
  const [cfg] = await tx.select().from(s.eventSettings).where(eq(s.eventSettings.eventId, eventId)).for('update');
  const [request] = await tx
    .select()
    .from(s.osCategoryChanges)
    .where(and(eq(s.osCategoryChanges.eventId, eventId), eq(s.osCategoryChanges.id, id)))
    .for('update');
  if (!request) throw notFound();
  if (request.status !== 'pending') throw conflict('decided', 'Хүсэлтийг өмнө шийдвэрлэсэн.', 'Already decided.');
  const now = new Date();
  if (!approve) {
    await tx.update(s.osCategoryChanges).set({ status: 'rejected', decidedAt: now, decidedBy: actor.id }).where(eq(s.osCategoryChanges.id, id));
    await audit(tx, actor, 'category_rejected', id);
    return { id };
  }
  if (cfg.submissionsLocked || (cfg.submissionDeadline && cfg.submissionDeadline <= now))
    throw conflict('submissions_closed', 'Илгээх хугацаа дууссан тул чиглэл солих боломжгүй.', 'The deadline has passed.');
  const [project] = await tx.select().from(s.osProjects).where(eq(s.osProjects.id, request.projectId)).for('update');
  if (!project || project.category !== request.fromCategory) throw conflict('stale', 'Төслийн чиглэл өөрчлөгдсөн байна.', 'The project category changed.');
  const [pinned] = await tx.select({ id: s.osAssignments.id }).from(s.osAssignments).where(eq(s.osAssignments.projectId, project.id)).limit(1);
  if (pinned) throw conflict('pinned', 'Шүүгч томилсон тул чиглэл солих боломжгүй.', 'Judges are already assigned.');
  await tx.update(s.osCategoryChanges).set({ status: 'approved', decidedAt: now, decidedBy: actor.id }).where(eq(s.osCategoryChanges.id, id));
  const revision = project.revision + 1;
  await tx.update(s.osProjects).set({ category: request.toCategory, revision, updatedAt: now }).where(eq(s.osProjects.id, project.id));
  // If the submitted version is the current one, record the judged version again with the approved category.
  const [last] = await tx
    .select()
    .from(s.osSubmissions)
    .where(eq(s.osSubmissions.projectId, project.id))
    .orderBy(desc(s.osSubmissions.revision))
    .limit(1);
  if (last?.revision === project.revision)
    await tx.insert(s.osSubmissions).values({ projectId: project.id, revision, snapshot: { ...last.snapshot, category: request.toCategory }, submittedBy: actor.id });
  await audit(tx, actor, 'category_approved', id);
  return { id };
}
