// HTD 2027 hardware reservations, printer slots, material declarations, official submission fields,
// category-change requests and booth numbers. Disposable, empty local PostgreSQL only. Synthetic fixtures only.
// Run: DATABASE_URL=postgres://agent@127.0.0.1:55583/htd_hardware HTD_ENROLLMENT=local-test node --import tsx scripts/test-hardware.ts
import assert from 'node:assert/strict';
import { and, eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { DARKHAN as id } from '../src/lib/darkhan';
import { missingDetails, type ProjectDetails } from '../src/lib/darkhan-hardware';
import { getDb, schema as s, type Tx } from '../src/server/db/client';
import type { Actor } from '../src/server/os-access';
import { hardwareAct, hardwareDesk } from '../src/server/darkhan-hardware';
import { saveProject, submitProject } from '../src/server/os-projects';

const dbRule = (re: RegExp) => (e: unknown) => {
  const err = e as { message?: string; cause?: { message?: string } };
  return re.test(String(err.cause?.message ?? '') + ' ' + String(err.message ?? ''));
};
const details: ProjectDetails = {
  problem: 'Туршилтын асуудал',
  solution: 'Туршилтын шийдэл',
  evidence: 'Туршилтын нотолгоо',
  contributions: 'Гишүүн 1 код, гишүүн 2 загвар',
  mentorHelp: 'Аваагүй',
  prior: 'Байхгүй',
  ai: 'Ашиглаагүй',
  sources: 'Arduino сан, MIT лиценз',
  future: 'Туршилтыг өргөжүүлнэ',
  codeUrl: 'https://example.org/fixture',
  mediaUrl: '',
};

async function main() {
  assert.equal(process.env.DATABASE_URL, 'postgres://agent@127.0.0.1:55583/htd_hardware');
  assert.equal(process.env.HTD_ENROLLMENT, 'local-test');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  assert.equal((await pool.query("select count(*) from pg_tables where schemaname='public'")).rows[0].count, '0');
  await migrate(drizzle(pool), { migrationsFolder: 'drizzle' });
  await migrate(drizzle(pool), { migrationsFolder: 'drizzle' });
  await pool.end();
  const db = await getDb();
  const run = <T>(f: (tx: Tx) => Promise<T>) => db.transaction(f);
  const act = (a: Actor, input: Parameters<typeof hardwareAct>[2]) => run((tx) => hardwareAct(tx, a, input));
  const view = (a: Actor, space: 'app' | 'org') => run((tx) => hardwareDesk(tx, a, space));

  // ── fixtures: 1 organizer, 1 sponsor, 1 judge, 30 accepted students (no real people) ──
  const rows = await db
    .insert(s.users)
    .values(Array.from({ length: 33 }, (_, i) => ({ email: 'hw' + i + '@fixture.test', passwordHash: 'fixture', emailVerifiedAt: new Date(), totpEnabledAt: new Date() })))
    .returning();
  const actors: Actor[] = rows.map((u) => ({ id: u.id, founder: false, mfa: true, grants: [] }));
  const [org, sponsor, judge, ...students] = actors;
  for (const [a, role] of [[org, 'organizer'], [sponsor, 'sponsor'], [judge, 'judge']] as const)
    a.grants = await db.insert(s.scopedRoleGrants).values({ userId: a.id, eventId: id, role }).returning();
  await db.insert(s.osApplications).values(
    students.map((a, i) => ({
      eventId: id,
      userId: a.id,
      status: 'accepted' as const,
      revision: 1,
      answers: { name: 'Туршилт', school: 'Туршилт сургууль ' + (i % 8) },
      questions: [],
      policyVersion: 'TEST',
      acceptedPolicy: 'x',
      queueNo: i + 1,
      adult: false,
      verifiedAt: new Date(),
    })),
  );
  // 12 teams of two (captain + member); students[24..29] stay without a team.
  const teams = [];
  for (let i = 0; i < 12; i++) {
    const [captain, member] = [students[2 * i], students[2 * i + 1]];
    const [team] = await db.insert(s.osTeams).values({ eventId: id, name: 'Туршилт баг ' + (i + 1), recruiting: false, captainId: captain.id }).returning();
    await db.insert(s.osTeamMembers).values([
      { eventId: id, teamId: team.id, userId: captain.id },
      { eventId: id, teamId: team.id, userId: member.id },
    ]);
    teams.push({ ...team, captain, member });
  }
  const loner = students[25];
  await db.update(s.eventSettings).set({ lifecycle: 'REGISTRATION_CLOSED' }).where(eq(s.eventSettings.eventId, id));

  // ── authorization ──
  for (const outsider of [sponsor, judge]) {
    await assert.rejects(view(outsider, 'app'), { status: 403 });
    await assert.rejects(view(outsider, 'org'), { status: 403 });
  }
  await assert.rejects(view(students[0], 'org'), { status: 403 });
  assert.equal((await view(loner, 'app')).team, null);
  await assert.rejects(act(students[0], { action: 'item', name: 'Arduino Uno иж бүрдэл', note: '', total: 3, teamLimit: 1, supervised: false }), { status: 403 });
  console.log('sponsor, judge and students are refused organizer actions and views; a student without a team sees no team');

  // ── inventory, per-team limit, out of stock, never below reserved ──
  const kit = await act(org, { action: 'item', name: 'Arduino Uno иж бүрдэл', note: 'USB кабельтай', total: 3, teamLimit: 1, supervised: false });
  await assert.rejects(act(org, { action: 'item', name: 'arduino uno ИЖ бүрдэл', note: '', total: 1, teamLimit: 1, supervised: false }), { code: 'item_name' });
  for (const outsider of [sponsor, judge, loner])
    await assert.rejects(act(outsider, { action: 'reserve', itemId: kit.id! }), { status: 403 });
  const first = await act(teams[0].member, { action: 'reserve', itemId: kit.id! }); // a non-captain member may reserve
  await assert.rejects(act(teams[0].captain, { action: 'reserve', itemId: kit.id! }), { code: 'team_limit' });
  await act(teams[1].captain, { action: 'reserve', itemId: kit.id! });
  await assert.rejects(act(org, { action: 'item', id: kit.id, name: 'Arduino Uno иж бүрдэл', note: '', total: 1, teamLimit: 1, supervised: false }), { code: 'below_reserved' });
  await assert.rejects(db.execute(sql`update os_hw_items set total = 1 where id = ${kit.id!}`), dbRule(/htd_rule: below_reserved/));
  let app = await view(teams[2].captain, 'app');
  assert(app.team && app.inventory[0].available === 1 && app.inventory[0].mine === 0);
  console.log('per-team limit, duplicate names and total-below-reserved refused by server and database');

  // ── concurrency: 8 teams race for the last unit → exactly one ──
  const race = await Promise.allSettled(teams.slice(2, 10).map((t) => act(t.captain, { action: 'reserve', itemId: kit.id! })));
  assert.equal(race.filter((x) => x.status === 'fulfilled').length, 1);
  assert(race.every((x) => x.status === 'fulfilled' || (x.reason as { code?: string }).code === 'out_of_stock'));
  app = await view(teams[11].captain, 'app');
  assert(app.team && app.inventory[0].available === 0);
  await assert.rejects(act(teams[11].captain, { action: 'reserve', itemId: kit.id! }), { code: 'out_of_stock' });
  // Database guarantee without the server: raw parallel inserts can never oversubscribe.
  await act(org, { action: 'item', id: kit.id, name: 'Arduino Uno иж бүрдэл', note: '', total: 4, teamLimit: 1, supervised: false });
  const raw = await Promise.allSettled(
    teams.slice(6, 12).map((t) =>
      db.execute(sql`insert into os_hw_reservations(id,event_id,item_id,team_id) select gen_random_uuid()::text, ${id}, ${kit.id!}, ${t.id}
        where not exists (select from os_hw_reservations where team_id = ${t.id} and status in ('reserved','handed_out'))`),
    ),
  );
  const [{ n: activeKits }] = (await db.execute(sql`select count(*)::int as n from os_hw_reservations where item_id = ${kit.id!} and status in ('reserved','handed_out')`)).rows as { n: number }[];
  assert.equal(activeKits, 4);
  assert(raw.every((x) => x.status === 'fulfilled' || dbRule(/htd_rule: (out_of_stock|team_limit)/)(x.reason)));
  console.log('8 parallel reservations for the last kit → 1 succeeded; raw parallel database inserts never exceed the total');

  // ── lifecycle: reserve → hand out → returned, or cancelled; cancellation frees capacity immediately ──
  await assert.rejects(act(teams[1].captain, { action: 'cancel', kind: 'item', id: first.id! }), { status: 404 }); // not their reservation
  await act(teams[0].captain, { action: 'cancel', kind: 'item', id: first.id! });
  app = await view(teams[11].captain, 'app');
  assert(app.team && app.inventory[0].available === 1);
  const again = await act(teams[0].captain, { action: 'reserve', itemId: kit.id! });
  await act(org, { action: 'advance', kind: 'item', id: again.id!, to: 'handed_out' });
  await assert.rejects(act(teams[0].captain, { action: 'cancel', kind: 'item', id: again.id! }), { code: 'not_cancellable' });
  await assert.rejects(act(org, { action: 'advance', kind: 'item', id: again.id!, to: 'cancelled' }), { code: 'reservation_state' });
  await assert.rejects(act(teams[0].captain, { action: 'advance', kind: 'item', id: again.id!, to: 'returned' }), { status: 403 });
  await act(org, { action: 'advance', kind: 'item', id: again.id!, to: 'returned' });
  await assert.rejects(db.execute(sql`update os_hw_reservations set status = 'reserved', closed_at = null where id = ${again.id!}`), dbRule(/htd_rule: reservation_state/));
  await assert.rejects(db.execute(sql`insert into os_hw_reservations(id,event_id,item_id,team_id,status,handed_out_at) values ('x1', ${id}, ${kit.id!}, ${teams[0].id}, 'handed_out', now())`), dbRule(/htd_rule: reservation_state/));
  const orgView = await view(org, 'org');
  assert.equal(orgView.inventory[0].available, 1);
  assert(orgView.reservations.some((x) => x.status === 'returned' && x.team === teams[0].name));
  await act(org, { action: 'item', id: kit.id, name: 'Arduino Uno иж бүрдэл', note: '', total: 4, teamLimit: 2, supervised: false });
  await act(teams[1].captain, { action: 'reserve', itemId: kit.id! }); // second kit: organizer raised the per-team limit
  console.log('hand-out, return, team and organizer cancellation, state machine enforced by database; raised team limit honoured');

  // ── 3D printer slots ──
  const hour = 3600_000,
    at = (h: number) => new Date(Date.now() + h * hour).toISOString();
  await assert.rejects(act(students[0], { action: 'slot', printer: 'Prusa 1', startsAt: at(1), endsAt: at(2), note: '' }), { status: 403 });
  await assert.rejects(act(org, { action: 'slot', printer: 'Prusa 1', startsAt: at(-2), endsAt: at(-1), note: '' }), { code: 'slot_past' });
  const slot = [];
  for (let i = 0; i < 5; i++)
    slot.push(await act(org, { action: 'slot', printer: 'Prusa 1', startsAt: at(1 + i), endsAt: at(2 + i), note: 'Ажилтны хяналттай' }));
  await assert.rejects(act(org, { action: 'slot', printer: 'prusa 1', startsAt: at(1.5), endsAt: at(2.5), note: '' }), { code: 'slot_overlap' });
  const booking = await Promise.allSettled(teams.slice(0, 8).map((t) => act(t.captain, { action: 'book', slotId: slot[0].id! })));
  assert.equal(booking.filter((x) => x.status === 'fulfilled').length, 1);
  assert(booking.every((x) => x.status === 'fulfilled' || (x.reason as { code?: string }).code === 'slot_taken'));
  const winner = teams[booking.findIndex((x) => x.status === 'fulfilled')];
  await act(winner.member, { action: 'book', slotId: slot[0].id! }); // repeat by the same team is a no-op
  await act(winner.captain, { action: 'book', slotId: slot[1].id! });
  await assert.rejects(act(winner.captain, { action: 'book', slotId: slot[2].id! }), { code: 'printer_team_limit' });
  // Parallel bookings of different slots by one team cannot exceed the cap either.
  const other = teams.find((t) => t !== winner)!;
  const burst = await Promise.allSettled([2, 3, 4].map((i) => act(other.captain, { action: 'book', slotId: slot[i].id! })));
  assert.equal(burst.filter((x) => x.status === 'fulfilled').length, 2);
  // Raw parallel bookings of one slot: the database admits exactly one.
  const free = await act(org, { action: 'slot', printer: 'Prusa 2', startsAt: at(3), endsAt: at(4), note: '' });
  const rawBook = await Promise.allSettled(
    teams.slice(8, 12).map((t) => db.execute(sql`insert into os_printer_bookings(id,event_id,slot_id,team_id) values (gen_random_uuid()::text, ${id}, ${free.id!}, ${t.id})`)),
  );
  assert.equal(rawBook.filter((x) => x.status === 'fulfilled').length, 1);
  assert(rawBook.every((x) => x.status === 'fulfilled' || dbRule(/htd_rule: slot_taken|os_printer_booking_slot_uq/)(x.reason)));
  // Past slots are not bookable (server and database).
  const [past] = await db.insert(s.osPrinterSlots).values({ eventId: id, printer: 'Prusa 3', startsAt: new Date(Date.now() - hour), endsAt: new Date(Date.now() + hour) }).returning();
  await assert.rejects(act(teams[5].captain, { action: 'book', slotId: past.id }), { code: 'slot_past' });
  await assert.rejects(db.execute(sql`insert into os_printer_bookings(id,event_id,slot_id,team_id) values ('x2', ${id}, ${past.id}, ${teams[5].id})`), dbRule(/htd_rule: slot_past/));
  // Cancellation by the team frees the slot at once; organizer cancellation too; closing a booked slot is refused.
  let mine = await view(winner.captain, 'app');
  assert(mine.team && mine.printer.active === 2 && mine.slots.find((x) => x.id === slot[0].id)?.state === 'mine');
  const b0 = mine.bookings.find((x) => x.cancellable)!;
  await act(winner.captain, { action: 'cancel', kind: 'slot', id: b0.id });
  mine = await view(other.captain, 'app');
  assert(mine.team && mine.slots.some((x) => x.state === 'free'));
  const orgSlots = (await view(org, 'org')).slots;
  const booked = orgSlots.find((x) => x.booking)!;
  await assert.rejects(act(org, { action: 'closeSlot', id: booked.id }), { code: 'slot_booked' });
  await act(org, { action: 'advance', kind: 'slot', id: booked.booking!.id, to: 'cancelled' });
  await act(org, { action: 'closeSlot', id: booked.id });
  await assert.rejects(act(teams[6].captain, { action: 'book', slotId: booked.id }), { status: 404 });
  console.log('8 parallel bookings of one slot → 1; per-team cap of 2 under parallel bookings; past and closed slots refused; cancellation frees the slot');

  // ── materials declaration (§6.3) ──
  await act(teams[3].captain, { action: 'declare', parts: 'Arduino, 2 servo, LED', tools: 'Гагнуурын төмөр', risky: true, expectedRevision: 0 });
  await assert.rejects(act(teams[3].member, { action: 'declare', parts: 'Arduino', tools: '', risky: false, expectedRevision: 0 }), { code: 'stale_revision' });
  await assert.rejects(act(teams[3].captain, { action: 'review', teamId: teams[3].id, note: 'Зөв' }), { status: 403 });
  await act(org, { action: 'review', teamId: teams[3].id, note: 'Гагнуурыг хяналттай хэсэгт' });
  assert((await view(teams[3].member, 'app')).materials?.reviewedAt);
  await act(teams[3].member, { action: 'declare', parts: 'Arduino, 3 servo', tools: 'Гагнуурын төмөр', risky: true, expectedRevision: 1 });
  const declared = await view(teams[3].member, 'app');
  assert(declared.materials && declared.materials.revision === 2 && declared.materials.reviewedAt === null);
  assert.equal((await view(org, 'org')).materials[0].team, teams[3].name);
  console.log('material declaration, stale edits, organizer review and re-review after edits passed');

  // ── submission fields, booths and category changes (§4.1, §9) ──
  await db.update(s.eventSettings).set({ lifecycle: 'EVENT_LIVE', submissionsApproved: true }).where(eq(s.eventSettings.eventId, id));
  assert.deepEqual(missingDetails({}).length, 10);
  const cats = ['digital', 'engineering', 'open'] as const;
  // Drafts never take a booth number.
  for (const [i, t] of teams.entries())
    await run((tx) => saveProject(tx, t.captain, id, { title: 'Туршилт төсөл ' + (i + 1), summary: 'Туршилт', category: cats[i % 3], expectedRevision: 0 }));
  await assert.rejects(run((tx) => submitProject(tx, teams[0].captain, id, 1)), { code: 'details_required' });
  await assert.rejects(
    run((tx) => saveProject(tx, teams[0].captain, id, { title: 'Туршилт төсөл 1', summary: 'Туршилт', category: 'digital', details: { ...details, contributions: 'fixture@fixture.test' }, expectedRevision: 1 })),
    { code: 'contact_details' },
  );
  for (const [i, t] of teams.entries())
    await run((tx) => saveProject(tx, t.member, id, { title: 'Туршилт төсөл ' + (i + 1), summary: 'Туршилт', category: cats[i % 3], details, expectedRevision: 1 }));
  assert.equal((await db.select().from(s.osProjects).where(sql`booth is not null`)).length, 0);
  // Ten teams submit at the same time (twice each); two never submit.
  const submitters = teams.slice(0, 10);
  const subs = await Promise.allSettled(submitters.flatMap((t) => [t.captain, t.member].map((a) => run((tx) => submitProject(tx, a, id, 2)))));
  assert(subs.every((x) => x.status === 'fulfilled'), 'every parallel submission succeeds');
  const numbered = await db.select({ booth: s.osProjects.booth, team: s.osProjects.teamId }).from(s.osProjects).where(sql`booth is not null`).orderBy(s.osProjects.booth);
  assert.deepEqual(numbered.map((x) => x.booth), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal((await db.select().from(s.eventSettings).where(eq(s.eventSettings.eventId, id)))[0].lastBooth, 10);
  const [snap] = await db.select().from(s.osSubmissions).limit(1);
  assert.equal(snap.snapshot.details?.problem, details.problem);
  const boothOf = new Map(numbered.map((x) => [x.team, x.booth]));
  // Resubmission keeps the booth; the database refuses any reassignment.
  await run((tx) => saveProject(tx, teams[0].captain, id, { title: 'Туршилт төсөл 1б', summary: 'Туршилт', category: 'digital', details, expectedRevision: 2 }));
  await run((tx) => submitProject(tx, teams[0].captain, id, 3));
  const [kept] = await db.select().from(s.osProjects).where(eq(s.osProjects.teamId, teams[0].id));
  assert.equal(kept.booth, boothOf.get(teams[0].id));
  await assert.rejects(db.execute(sql`update os_projects set booth = 99 where id = ${kept.id}`), dbRule(/htd_rule: booth_fixed/));
  await assert.rejects(db.execute(sql`update os_projects set booth = null where id = ${kept.id}`), dbRule(/htd_rule: booth_fixed/));
  const desk = await view(org, 'org');
  assert.deepEqual(desk.booths.map((x) => x.booth), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(desk.teamsWithoutBooth, 2);
  console.log('10 parallel teams (20 submissions) → booths 1–10, no gaps from drafts, resubmission keeps the booth, reassignment refused by database');

  // Category: free before the first submission, then once with organizer approval.
  const t0 = teams[0];
  await assert.rejects(run((tx) => saveProject(tx, t0.captain, id, { title: 'Туршилт төсөл 1б', summary: 'Туршилт', category: 'open', details, expectedRevision: 3 })), { code: 'category_locked' });
  await assert.rejects(db.execute(sql`update os_projects set category = 'open' where id = ${kept.id}`), dbRule(/htd_rule: category_locked/));
  await assert.rejects(act(teams[11].captain, { action: 'categoryRequest', to: 'open', reason: 'Туршилтын шалтгаан' }), { code: 'not_submitted' });
  await assert.rejects(act(t0.captain, { action: 'categoryRequest', to: 'digital', reason: 'Туршилтын шалтгаан' }), { code: 'same_category' });
  const ask = await act(t0.member, { action: 'categoryRequest', to: 'open', reason: 'Туршилтын шалтгаан' });
  await assert.rejects(act(t0.captain, { action: 'categoryRequest', to: 'engineering', reason: 'Туршилтын шалтгаан' }), { code: 'category_pending' });
  await assert.rejects(act(t0.captain, { action: 'categoryDecision', id: ask.id!, approve: true }), { status: 403 });
  await act(org, { action: 'categoryDecision', id: ask.id!, approve: false });
  const ask2 = await act(t0.captain, { action: 'categoryRequest', to: 'open', reason: 'Туршилтын шалтгаан 2' });
  await act(org, { action: 'categoryDecision', id: ask2.id!, approve: true });
  const [moved] = await db.select().from(s.osProjects).where(eq(s.osProjects.id, kept.id));
  assert(moved.category === 'open' && moved.revision === 4 && moved.booth === kept.booth);
  const [latest] = await db.select().from(s.osSubmissions).where(and(eq(s.osSubmissions.projectId, kept.id), eq(s.osSubmissions.revision, 4)));
  assert.equal(latest.snapshot.category, 'open');
  await assert.rejects(act(t0.captain, { action: 'categoryRequest', to: 'engineering', reason: 'Туршилтын шалтгаан 3' }), { code: 'category_changed' });
  await assert.rejects(db.execute(sql`update os_projects set category = 'digital' where id = ${kept.id}`), dbRule(/htd_rule: category_locked/));
  await assert.rejects(
    db.execute(sql`insert into os_category_changes(id,event_id,project_id,from_category,to_category,reason,status,decided_at) values ('x3', ${id}, ${kept.id}, 'open', 'digital', 'Туршилт', 'approved', now())`),
    dbRule(/os_category_change_once_uq/),
  );
  console.log('category change: locked after submission, rejected then approved once, snapshot updated, second change refused');

  // ── deadline freeze ──
  const pending = await act(teams[1].captain, { action: 'categoryRequest', to: 'open', reason: 'Туршилтын шалтгаан' });
  await db.update(s.eventSettings).set({ submissionDeadline: new Date(Date.now() - 1000) }).where(eq(s.eventSettings.eventId, id));
  await assert.rejects(run((tx) => saveProject(tx, teams[1].captain, id, { title: 'Туршилт төсөл 2', summary: 'Өөрчлөлт', category: 'engineering', details, expectedRevision: 2 })), { status: 403 });
  await assert.rejects(run((tx) => submitProject(tx, teams[10].captain, id, 2)), { code: 'submissions_closed' });
  await assert.rejects(act(teams[1].captain, { action: 'reserve', itemId: kit.id! }), { code: 'hardware_closed' });
  await assert.rejects(act(teams[1].captain, { action: 'declare', parts: 'Arduino', tools: '', risky: false, expectedRevision: 0 }), { code: 'hardware_closed' });
  await assert.rejects(act(org, { action: 'categoryDecision', id: pending.id!, approve: true }), { code: 'submissions_closed' });
  assert.equal((await view(teams[1].captain, 'app')).open, false);
  // Organizer hand-out/return keeps working after the deadline.
  const left = (await view(org, 'org')).reservations.find((x) => x.status === 'reserved')!;
  await act(org, { action: 'advance', kind: 'item', id: left.id, to: 'handed_out' });
  console.log('deadline freeze: drafts, submissions, reservations, declarations and category approvals refused');

  const audit = await db.select({ action: s.osAudit.action }).from(s.osAudit).where(sql`action like 'hw_%'`);
  assert(audit.length > 20);
  console.log('hardware/booth suite passed');
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
