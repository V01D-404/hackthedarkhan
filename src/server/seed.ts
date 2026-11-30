// Bootstrap + FICTIONAL development fixtures. Fixture accounts are flagged users.is_fixture = true,
// live under the reserved domain "fixtures.htd.test", and block REGISTRATION_OPEN until purged.
import { eq, sql } from 'drizzle-orm';
import { createSeed } from '@/lib/demo/seed';
import { l, pick } from '@/lib/i18n/core';
import { audit } from './audit';
import { hashPassword, newTicketToken, verifyPassword } from './auth/password';
import { EVENT_ID, schema as s, type Db } from './db/client';
import type { Role } from './db/schema';

export const FIXTURE_DOMAIN = 'fixtures.htd.test';

/** Create the first administrator from ADMIN_EMAIL / ADMIN_PASSWORD when no administrator exists yet. */
export async function bootstrapAdmin(db: Db, email: string, password: string) {
  const res = (await db.execute(sql`select count(*)::int as n from user_roles where role = 'admin'`)) as unknown as { rows: { n: number }[] };
  if (Number(res.rows[0]?.n ?? 0) > 0) return false;
  if (password.length < 12) throw new Error('ADMIN_PASSWORD must be at least 12 characters');
  const lower = email.trim().toLowerCase();
  const [existing] = await db.select({ id: s.users.id, hash: s.users.passwordHash, verified: s.users.emailVerifiedAt }).from(s.users).where(eq(s.users.email, lower));
  // Never promote an account someone else may have registered first: the existing account's own password must match
  // and its address must already be verified (proving the owner controls the inbox).
  if (existing && (!(await verifyPassword(password, existing.hash)) || !existing.verified)) throw new Error('An account with ADMIN_EMAIL exists; ADMIN_PASSWORD must be that account\'s current password and the address must be verified.');
  const userId = existing?.id ?? (await db.insert(s.users).values({ email: lower, passwordHash: await hashPassword(password), emailVerifiedAt: new Date() }).returning({ id: s.users.id }))[0].id;
  await db.insert(s.userProfiles).values({ userId, displayName: 'Administrator' }).onConflictDoNothing();
  await db
    .insert(s.userRoles)
    .values([
      { userId, role: 'admin' },
      { userId, role: 'organizer' },
    ])
    .onConflictDoNothing();
  await audit(db, userId, 'role', l('Анхны администратор үүссэн', 'First administrator bootstrapped'), 'user', userId);
  return true;
}

const at = (hhmm: string | null) => {
  if (!hhmm) return null;
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date();
  d.setUTCHours(h - 8, m, 0, 0); // fixture times are Ulaanbaatar wall-clock (UTC+8)
  return d;
};

/** Insert the fictional demo cast (Builder B–Z, 5 teams, 5 projects, judges, crew, organizer). Idempotent. */
export async function seedFixtures(db: Db, password: string) {
  const res = (await db.execute(sql`select count(*)::int as n from users where is_fixture`)) as unknown as { rows: { n: number }[] };
  if (Number(res.rows[0]?.n ?? 0) > 0) return false;
  const [settings] = await db.select().from(s.eventSettings).where(eq(s.eventSettings.eventId, EVENT_ID));
  if (settings.lifecycle !== 'CONCEPT' && settings.lifecycle !== 'INTERNAL_TESTING') throw new Error('Fixtures can only be seeded in CONCEPT or INTERNAL_TESTING');
  if (password.length < 10) throw new Error('FIXTURE_PASSWORD must be at least 10 characters');
  const hash = await hashPassword(password);
  const seed = createSeed();

  await db.transaction(async (tx) => {
    const mkUser = async (local: string, name: string, roles: Role[]) => {
      const [u] = await tx.insert(s.users).values({ email: `${local}@${FIXTURE_DOMAIN}`, passwordHash: hash, emailVerifiedAt: new Date(), isFixture: true }).returning({ id: s.users.id });
      await tx.insert(s.userProfiles).values({ userId: u.id, displayName: name });
      await tx.insert(s.userRoles).values(roles.map((role) => ({ userId: u.id, role })));
      return u.id;
    };

    const organizerId = await mkUser('organizer', 'Organizer (fixture)', ['organizer']);
    await mkUser('crew', 'Crew (fixture)', ['crew']);
    const judgeIds = new Map<string, string>();
    for (const j of seed.judges) judgeIds.set(j.id, await mkUser(j.id, pick(j.name, 'en'), ['judge']));

    // applicants → users + applications (+ tickets for accepted)
    const appIds = new Map<string, string>();
    for (const a of seed.applicants) {
      const accepted = a.status === 'accepted';
      const userId = await mkUser(a.displayName.toLowerCase().replace(/\s+/g, '-'), a.displayName, accepted ? ['applicant', 'builder'] : ['applicant']);
      const [app] = await tx
        .insert(s.applications)
        .values({ eventId: EVENT_ID, userId, status: a.status, ageBand: a.ageBand, experience: a.experience, skills: a.skills, trackId: a.category, affiliation: a.affiliation, teamPreference: a.teamPreference, openToTeam: a.openToTeam })
        .returning({ id: s.applications.id });
      appIds.set(a.id, app.id);
      await tx.insert(s.applicationStatusHistory).values({ applicationId: app.id, fromStatus: null, toStatus: a.status, actorId: organizerId, note: 'fixture' });
      await tx.insert(s.consentRecords).values({ userId, applicationId: app.id, kind: 'participant_rules', policyVersion: 'DRAFT-0.1' });
      if (a.ageBand !== 'Open') await tx.insert(s.consentRecords).values({ userId, applicationId: app.id, kind: 'guardian', policyVersion: 'DRAFT-0.1', guardianName: 'Fixture Guardian', guardianContact: 'fixture@fixtures.htd.test', verifiedAt: accepted ? new Date() : null, verifiedBy: accepted ? organizerId : null });
      if (accepted) {
        await tx.insert(s.participantTickets).values({ applicationId: app.id, token: newTicketToken(), checkedInAt: at(a.checkIn.checkedInAt), checkedOutAt: at(a.checkIn.checkedOutAt) });
        if (a.checkIn.merch) await tx.insert(s.merchandiseDistributions).values({ itemId: 'kit', applicationId: app.id });
        if (a.checkIn.lunch) await tx.insert(s.mealDistributions).values({ applicationId: app.id, meal: 'lunch' });
      }
    }

    const teamIds = new Map<string, string>();
    for (const t of seed.teams) {
      const [team] = await tx.insert(s.teams).values({ eventId: EVENT_ID, name: pick(t.name, 'mn'), trackId: t.category, ageBand: t.ageBand, createdBy: organizerId }).returning({ id: s.teams.id });
      teamIds.set(t.id, team.id);
      for (const m of t.memberIds) await tx.insert(s.teamMemberships).values({ teamId: team.id, applicationId: appIds.get(m)! });
    }

    const projectIds = new Map<string, string>();
    for (const p of seed.projects) {
      const [row] = await tx
        .insert(s.projects)
        .values({
          teamId: teamIds.get(p.teamId)!,
          status: 'submitted',
          title: pick(p.title, 'mn'),
          trackId: p.category,
          kind: p.kind,
          problem: pick(p.problem, 'mn'),
          solution: pick(p.solution, 'mn'),
          evidence: pick(p.evidence, 'mn'),
          repoUrl: p.repoUrl,
          demoUrl: p.demoUrl,
          aiUse: p.aiUse,
          aiDetail: pick(p.aiDetail, 'mn'),
          priorWork: p.priorWork,
          priorWorkDetail: pick(p.priorWorkDetail, 'mn'),
          submittedAt: at(p.submittedAt),
        })
        .returning({ id: s.projects.id });
      projectIds.set(p.id, row.id);
    }

    const asgIds = new Map<string, string>();
    for (const a of seed.assignments) {
      const [row] = await tx.insert(s.judgeAssignments).values({ projectId: projectIds.get(a.projectId)!, judgeId: judgeIds.get(a.judgeId)! }).returning({ id: s.judgeAssignments.id });
      asgIds.set(a.id, row.id);
      if (a.conflict) await tx.insert(s.judgeConflicts).values({ assignmentId: row.id, reason: pick(a.conflict, 'mn'), declaredBy: judgeIds.get(a.judgeId)! });
    }
    for (const sc of seed.scores) {
      await tx.insert(s.judgeScores).values({ assignmentId: asgIds.get(sc.id)!, ...sc.criteria, note: pick(sc.note, 'mn'), status: sc.status, lockedAt: sc.status === 'locked' ? at(sc.lockedAt) : null });
    }

    const equipmentIds = new Map<string, string>();
    for (const e of seed.equipment) {
      const [row] = await tx
        .insert(s.equipment)
        .values({ eventId: EVENT_ID, nameMn: pick(e.name, 'mn'), nameEn: pick(e.name, 'en'), total: e.total, outOfService: e.outOfService, supervised: e.supervised, noteMn: pick(e.note, 'mn'), noteEn: `${pick(e.note, 'en')} [fixture]`.trim() })
        .returning({ id: s.equipment.id });
      equipmentIds.set(e.id, row.id);
    }
    for (const x of seed.loans) {
      await tx.insert(s.equipmentLoans).values({ equipmentId: equipmentIds.get(x.itemId)!, teamId: teamIds.get(x.teamId)!, outAt: at(x.outAt)!, returnedAt: at(x.returnedAt), conditionIn: x.conditionIn });
    }
    await audit(tx, organizerId, 'settings', l('Зохиомол туршилтын өгөгдөл ачаалагдсан', 'Fictional test fixtures loaded'));
  });
  return true;
}
