// Every state-changing event operation. Each action declares who may call it and a Zod schema for
// its payload; handlers run inside one database transaction and write an audit entry.
// Authorization is decided here, on the server, from roles stored in the database.
import { and, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { RUBRIC } from '@/lib/demo/config';
import { validateApplication, validateProject, type ApplicationInput } from '@/lib/demo/transitions';
import type { ProjectDraft } from '@/lib/demo/types';
import { l } from '@/lib/i18n/core';
import { enrollmentEnabled, eventApplicationsEnabled, hosted } from './access-policy';
import { activeTeam, conflict, count, def, dutiesOf, lockSettings, myApplication, nameOf, notify, settingsOf, type ActionDef, type ActionResult, type Ctx } from './action-kit';
import { OPS_ACTIONS } from './actions-ops';
import { TEAM_RECRUITING_ACTIONS } from './team-recruiting';
import { audit } from './audit';
import { approvedEnrollmentPolicies, finalizeEnrollment, policyVersion, requestGuardianConsent } from './enrollment';
import { managedAccount, securityChange } from './user-management';
import { emailTransport, sendEmail } from './email';
import { detailSchema, FIELD_ERRORS } from '@/lib/registration';
import { newTicketToken } from './auth/password';
import { hasRole, type SessionUser } from './auth/session';
import { EVENT_ID, getDb, schema as s, type Tx } from './db/client';
import { LIFECYCLE, type Lifecycle } from './db/schema';
import { bad, forbidden, HttpError, notFound } from './http';
import { fmtTime, submissionsClosed } from './view';

const CATEGORY = z.string().regex(/^[a-z][a-z0-9-]{0,39}$/);
const AGE = z.enum(['Junior', 'Youth', 'Open']);
const SKILL = z.enum(['Frontend', 'Backend', 'Design', 'AI', 'Data', 'Testing', 'Pitch', 'Research', 'Hardware', 'Electronics', '3D', 'Business', 'Video']);
const ID = z.string().min(1).max(100);
const text = (max: number) => z.string().trim().max(max);

/** Row lock on the team: concurrent invites/accepts for the same team run one after another. */
async function lockTeam(tx: Tx, teamId: string) {
  await tx.execute(sql`select id from teams where id = ${teamId} for update`);
}
const memberCount = (tx: Tx, teamId: string) => count(tx, sql`select count(*)::int as n from team_memberships where team_id = ${teamId} and left_at is null`);
const pendingCount = (tx: Tx, teamId: string) => count(tx, sql`select count(*)::int as n from team_invitations where team_id = ${teamId} and status = 'pending'`);
async function requireBuilder(ctx: Ctx) {
  const app = await myApplication(ctx.tx, ctx.user.id);
  if (!app || app.status !== 'accepted') throw new HttpError(403, l('Зөвхөн хүлээн авагдсан оролцогч хийх боломжтой.', 'Only accepted participants can do this.'), 'not_accepted');
  return app;
}

const draftSchema = z.object({
  title: text(80),
  category: CATEGORY,
  kind: z.enum(['software', 'physical', 'hybrid']),
  problem: text(2000),
  solution: text(2000),
  evidence: text(2000),
  repoUrl: text(300),
  demoUrl: text(300),
  mockFiles: z.array(text(120)).max(8).default([]),
  aiUse: z.enum(['none', 'assist', 'significant']),
  aiDetail: text(500),
  priorWork: z.boolean(),
  priorWorkDetail: text(500),
  expoConsent: z.boolean().default(false),
  innovation: text(2000).default(''),
  videoUrl: text(300).default(''),
  aiReviewConsent: z.boolean().default(false),
});

async function upsertProject(ctx: Ctx, d: z.infer<typeof draftSchema>, status: 'draft' | 'submitted') {
  const app = await requireBuilder(ctx);
  const team = await activeTeam(ctx.tx, app.id);
  if (!team) throw bad(l('Төсөлтэй ажиллахын тулд багтай байх шаардлагатай.', 'You need a team to work on a project.'));
  // Deadline is enforced here, on the server clock — never trusted from the client.
  if (submissionsClosed(await settingsOf(ctx.tx))) throw new HttpError(403, l('Илгээлтийн хугацаа дууссан. Шинэ илгээлт, засвар хүлээн авахгүй.', 'The submission deadline has passed. No new submissions or edits are accepted.'), 'deadline');
  const [existing] = await ctx.tx.select().from(s.projects).where(eq(s.projects.teamId, team.id));
  if (status === 'draft' && existing?.status === 'submitted') throw bad(l('Илгээсэн төслийг ноорог болгох боломжгүй.', 'A submitted project cannot go back to draft.'));
  const [track] = await ctx.tx.select().from(s.tracks).where(and(eq(s.tracks.eventId, EVENT_ID), eq(s.tracks.id, d.category)));
  if (!track || (track.archived && team.trackId !== track.id && existing?.trackId !== track.id)) throw bad(l('Чиглэл боломжгүй байна.', 'Category unavailable.'));
  const values = {
    title: d.title,
    trackId: d.category,
    kind: d.kind,
    problem: d.problem,
    solution: d.solution,
    evidence: d.evidence,
    repoUrl: d.repoUrl,
    demoUrl: d.demoUrl,
    aiUse: d.aiUse,
    aiDetail: d.aiDetail,
    priorWork: d.priorWork,
    priorWorkDetail: d.priorWorkDetail,
    expoConsent: d.expoConsent,
    expoApproved: false,
    innovation: d.innovation,
    videoUrl: d.videoUrl,
    aiReviewConsent: d.aiReviewConsent,
    status,
    updatedAt: new Date(),
    ...(status === 'submitted' ? { submittedAt: new Date(), revision: sql`${s.projects.revision} + 1` } : {}),
  };
  const projectId = existing
    ? (await ctx.tx.update(s.projects).set(values).where(eq(s.projects.id, existing.id)).returning({ id: s.projects.id }))[0].id
    : (await ctx.tx.insert(s.projects).values({ ...values, teamId: team.id }).returning({ id: s.projects.id }))[0].id;
  return { projectId, team };
}

/** Two independent human reviewers per submission: the judges with the lightest load who are not yet on it. */
async function autoAssign(tx: Tx, projectId: string) {
  const res = (await tx.execute(sql`
    select r.user_id as id, (select count(*) from judge_assignments a where a.judge_id = r.user_id and a.status = 'open')::int as load
    from user_roles r
    where r.role = 'judge' and not exists (select 1 from judge_assignments a where a.project_id = ${projectId} and a.judge_id = r.user_id)
    order by load asc, r.user_id asc`)) as unknown as { rows: { id: string }[] };
  const have = await count(tx, sql`select count(*)::int as n from judge_assignments where project_id = ${projectId} and status = 'open'`);
  const picked = res.rows.slice(0, Math.max(0, 2 - have));
  for (const j of picked) await tx.insert(s.judgeAssignments).values({ projectId, judgeId: j.id }).onConflictDoNothing();
  return picked.length + have;
}

async function assignmentFor(tx: Tx, projectId: string, judgeId: string) {
  const [a] = await tx.select().from(s.judgeAssignments).where(and(eq(s.judgeAssignments.projectId, projectId), eq(s.judgeAssignments.judgeId, judgeId)));
  if (!a) throw forbidden(); // not assigned → no access (also hides whether the project exists)
  const [c] = await tx.select().from(s.judgeConflicts).where(eq(s.judgeConflicts.assignmentId, a.id));
  const [sc] = await tx.select().from(s.judgeScores).where(eq(s.judgeScores.assignmentId, a.id));
  return { a, conflict: c ?? null, score: sc ?? null };
}
function assertScorable(x: Awaited<ReturnType<typeof assignmentFor>>) {
  if (x.a.status === 'recused' || x.conflict) throw new HttpError(403, l('Энэ төслийг үнэлэх эрхгүй (сонирхлын зөрчил / татгалзсан).', 'You may not score this project (conflict of interest / recused).'), 'conflict');
  if (x.score?.status === 'locked') throw conflict(l('Түгжигдсэн оноог өөрчлөх боломжгүй.', 'A locked score cannot be changed.'), 'locked');
}
const splitPair = (id: string) => {
  const i = id.lastIndexOf(':');
  if (i < 1) throw bad(l('Буруу таних тэмдэг.', 'Invalid identifier.'));
  return { projectId: id.slice(0, i), judgeId: id.slice(i + 1) };
};

const NEXT: Record<Lifecycle, Lifecycle[]> = {
  CONCEPT: ['INTERNAL_TESTING'],
  INTERNAL_TESTING: ['CONCEPT', 'REGISTRATION_OPEN'],
  REGISTRATION_OPEN: ['REGISTRATION_CLOSED'],
  REGISTRATION_CLOSED: ['REGISTRATION_OPEN', 'EVENT_LIVE'],
  EVENT_LIVE: ['EVENT_COMPLETED'],
  EVENT_COMPLETED: [],
};

// ───────────── the registry ─────────────
export const ACTIONS = {
  // ── application ──
  submitApplication: def({
    roles: 'any',
    schema: z.object({
      input: z.object({
        ageBand: AGE,
        experience: z.enum(['first', 'some', 'experienced']),
        skills: z.array(SKILL).min(1).max(4),
        category: CATEGORY,
        affiliation: z.enum(['school', 'university', 'independent', 'province']),
        teamPreference: z.enum(['find-team', 'have-team', 'solo']),
        openToTeam: z.boolean(),
        consentExample: z.literal(true),
        guardianExample: z.boolean(),
        guardianName: text(80).optional(),
        guardianContact: text(120).optional(),
        detail: z.unknown().optional(),
      }),
    }),
    async run({ user, tx }, { input }) {
      const settings = await lockSettings(tx);
      if (process.env.NEXT_PUBLIC_HTD_2027 === '1' || process.env.HTD_DARKHAN_HANDOVER === 'approved') throw forbidden();
      const [existing] = await tx.select().from(s.applications).where(and(eq(s.applications.eventId, EVENT_ID), eq(s.applications.userId, user.id)));
      if (existing?.status === 'accepted') return { message: l('Таны бүртгэл баталгаажсан.', 'You are registered.') };
      if (!enrollmentEnabled() || !eventApplicationsEnabled(settings) || (settings.lifecycle !== 'REGISTRATION_OPEN' && !(settings.lifecycle === 'INTERNAL_TESTING' && !hosted() && process.env.HTD_ENROLLMENT === 'local-test'))) {
        throw new HttpError(403, l('Хакатоны бүртгэл хаалттай байна.', 'Registration is closed.'), 'closed');
      }
      if (!user.emailVerified) throw new HttpError(403, l('Эхлээд имэйлээ баталгаажуулна уу.', 'Verify your email first.'), 'unverified');
      if (!policyVersion() || (hosted() && (!settings.dateConfirmed || !settings.venueConfirmed || !(await approvedEnrollmentPolicies(tx)).length))) throw new HttpError(403, l('Бүртгэлийн дүрэм батлагдаагүй байна.', 'Registration rules are not approved.'), 'closed');
      const errors = validateApplication({ ...input, displayName: user.displayName } as ApplicationInput);
      if (Object.keys(errors).length) throw bad(Object.values(errors)[0]);
      const parsed = detailSchema.safeParse(input.detail);
      if (!parsed.success) {
        const field = String(parsed.error.issues[0]?.path[0] ?? '');
        throw bad(FIELD_ERRORS[field] ?? l('Бүртгэлийн мэдээлэл дутуу байна.', 'Some registration details are missing.'), 'validation');
      }
      const d = parsed.data;
      const minor = input.ageBand !== 'Open';
      if (minor && (!input.guardianName || input.guardianName.length < 2 || !input.guardianContact || input.guardianContact.length < 5 || !d.guardianEmail || d.guardianRelation.length < 2)) {
        throw bad(l('Асран хамгаалагчийн нэр, хэн болох, утас, имэйл шаардлагатай.', 'Enter the guardian’s name, relationship, phone and email.'));
      }
      if (minor && d.guardianEmail === user.email) throw bad(l('Асран хамгаалагчийн имэйл таны өөрийн имэйлээс өөр байх ёстой.', 'The guardian email must differ from your own.'));
      if (existing && existing.status !== 'review') throw conflict(l('Өмнөх бүртгэлээ шинэчлэхийн тулд зохион байгуулагчид хандана уу.', 'Contact an organizer about your existing record.'), 'legacy_record');
      const [track] = await tx.select().from(s.tracks).where(and(eq(s.tracks.id, input.category), eq(s.tracks.eventId, EVENT_ID)));
      if (!track || (track.archived && existing?.trackId !== track.id)) throw bad(l('Бүтээлийн чиглэл бүртгэл авахгүй байна.', 'This category is not accepting registrations.'));

      const values = {
        ageBand: input.ageBand, experience: input.experience, skills: input.skills, trackId: input.category,
        affiliation: input.affiliation, teamPreference: input.teamPreference, openToTeam: input.openToTeam,
        legalName: d.legalName, phone: d.phone, education: d.education, organization: d.organization, grade: d.grade,
        province: d.province, city: d.city, travel: d.travel, transport: d.transport, arrival: d.arrival, departure: d.departure,
        travelHelp: d.travelHelp, interests: d.interests, teamCode: d.teamCode.toUpperCase(), eventDayMatching: d.eventDayMatching,
        foodPreference: d.foodPreference, tshirtSize: d.tshirtSize, mediaConsent: d.mediaConsent, expoPermission: d.expoPermission,
        crossBorderConsent: d.crossBorderConsent, updatedAt: new Date(),
      };
      const [app] = existing
        ? await tx.update(s.applications).set(values).where(eq(s.applications.id, existing.id)).returning()
        : await tx.insert(s.applications).values({ eventId: EVENT_ID, userId: user.id, ...values }).returning();
      await tx.update(s.userProfiles).set({ ageBand: input.ageBand }).where(eq(s.userProfiles.userId, user.id));
      const restricted = { allergies: d.allergies, dietary: d.dietary, accessibility: d.accessibility, comfort: d.comfort, emergencyName: d.emergencyName, emergencyPhone: d.emergencyPhone, emergencyRelation: d.emergencyRelation, minorArrangement: minor ? d.minorArrangement : '', updatedAt: new Date() };
      await tx.insert(s.participantSensitive).values({ applicationId: app.id, ...restricted }).onConflictDoUpdate({ target: s.participantSensitive.applicationId, set: restricted });

      if (minor) {
        const [g] = await tx.select().from(s.consentRecords).where(and(eq(s.consentRecords.applicationId, app.id), eq(s.consentRecords.kind, 'guardian'), eq(s.consentRecords.policyVersion, policyVersion()), isNull(s.consentRecords.withdrawnAt)));
        if (!g?.verifiedAt) {
          const mail = g?.confirmedAt ? null : await requestGuardianConsent(tx, { userId: user.id, applicationId: app.id, guardianName: input.guardianName!, guardianContact: input.guardianContact!, guardianEmail: d.guardianEmail, guardianRelation: d.guardianRelation, participantName: d.legalName });
          return {
            meta: { kind: 'consent_required' },
            message: l('Асран хамгаалагчид зөвшөөрлийн холбоос илгээлээ. Тэд зөвшөөрч, зохион байгуулагч баталгаажуулсны дараа суудал байвал автоматаар бүртгэгдэнэ. Хүлээгдэж буй зөвшөөрөл суудал хадгалахгүй.', 'We sent your guardian a consent link. Once they agree and an organizer verifies, you are registered automatically if seats remain. A pending consent does not hold a seat.'),
            after: mail ? async () => void (await sendEmail(mail)) : undefined,
          };
        }
      }
      const outcome = await finalizeEnrollment(tx, app.id, user.id);
      if (outcome === 'full') throw conflict(l('Сонгосон чиглэл эсвэл хакатоны суудал дүүрсэн байна.', 'The category or event is full.'), 'full');
      return { message: l('Бүртгэл баталгаажлаа. Таны тасалбар бэлэн.', 'Registered. Your ticket is ready.') };
    },
  }),

  verifyGuardian: def({
    roles: ['organizer'],
    schema: z.object({ applicantId: ID, method: z.enum(['written', 'in_person', 'email_link']).default('email_link') }),
    async run({ user, tx }, { applicantId, method }) {
      // The organizer's independent check (call-back to the guardian, or the signed written form). A checkbox
      // or link click alone is not presented as a certified electronic signature.
      const rows = await tx
        .update(s.consentRecords)
        .set({ verifiedAt: new Date(), verifiedBy: user.id, method })
        .where(and(eq(s.consentRecords.applicationId, applicantId), eq(s.consentRecords.kind, 'guardian'), eq(s.consentRecords.policyVersion, policyVersion()), isNull(s.consentRecords.verifiedAt), isNull(s.consentRecords.withdrawnAt)))
        .returning({ id: s.consentRecords.id, confirmedAt: s.consentRecords.confirmedAt });
      if (!rows.length) throw conflict(l('Баталгаажуулах зөвшөөрөл олдсонгүй.', 'No unverified guardian consent found.'));
      if (method === 'email_link' && !rows[0].confirmedAt) throw conflict(l('Асран хамгаалагч холбоосоор хараахан зөвшөөрөөгүй. Бичгээр авсан бол «бичгээр» гэж сонгоно уу.', 'The guardian has not confirmed by link yet. Choose “written” if you hold a signed form.'), 'not_confirmed');
      const who = (await nameOf(tx, applicantId)).name;
      await audit(tx, user.id, 'review', l(`${who}: асран хамгаалагчийн зөвшөөрөл баталгаажсан (${method})`, `${who}: guardian consent verified (${method})`), 'application', applicantId);
      const outcome = await finalizeEnrollment(tx, applicantId, user.id);
      const { userId } = await nameOf(tx, applicantId);
      if (outcome === 'full') await notify(tx, userId, 'enroll', l('Зөвшөөрөл баталгаажсан ч суудал дүүрсэн байна. Суудал гарвал зохион байгуулагч мэдэгдэнэ.', 'Consent is verified but seats are full. An organizer will tell you if a seat opens.'));
      return {
        message: outcome === 'enrolled'
          ? l('Зөвшөөрөл баталгаажиж, оролцогч автоматаар бүртгэгдлээ.', 'Consent verified; the participant was registered automatically.')
          : outcome === 'full' ? l('Зөвшөөрөл баталгаажсан. Суудал дүүрсэн тул бүртгэл хүлээгдэж байна.', 'Consent verified. Seats are full, so registration is pending.')
          : l('Асран хамгаалагчийн зөвшөөрөл баталгаажлаа.', 'Guardian consent verified.'),
      };
    },
  }),

  resendGuardianLink: def({
    roles: 'any',
    schema: z.object({}),
    async run({ user, tx }) {
      const app = await myApplication(tx, user.id);
      if (!app || app.ageBand === 'Open' || app.status === 'accepted') throw bad(l('Дахин илгээх зөвшөөрөл алга.', 'There is no consent to resend.'));
      const recent = await count(tx, sql`select count(*)::int as n from audit_logs where actor_id = ${user.id} and kind = 'consent' and created_at > now() - interval '10 minutes'`);
      if (recent) throw new HttpError(429, l('10 минутын дараа дахин илгээнэ үү.', 'Please wait 10 minutes before resending.'), 'cooldown');
      const [g] = await tx.select().from(s.consentRecords).where(and(eq(s.consentRecords.applicationId, app.id), eq(s.consentRecords.kind, 'guardian'), eq(s.consentRecords.policyVersion, policyVersion()), isNull(s.consentRecords.withdrawnAt)));
      if (!g?.guardianEmail || g.verifiedAt) throw bad(l('Дахин илгээх зөвшөөрөл алга.', 'There is no consent to resend.'));
      const mail = await requestGuardianConsent(tx, { userId: user.id, applicationId: app.id, guardianName: g.guardianName ?? '', guardianContact: g.guardianContact ?? '', guardianEmail: g.guardianEmail, guardianRelation: g.guardianRelation ?? '', participantName: app.legalName || user.displayName });
      return { message: l('Холбоосыг дахин илгээлээ.', 'Link sent again.'), after: mail ? async () => void (await sendEmail(mail)) : undefined };
    },
  }),

  // ── teams ──
  createTeam: def({
    roles: 'any',
    schema: z.object({ name: z.union([text(40).min(2), z.object({ mn: text(40).min(2), en: text(40).min(2) })]) }),
    async run(ctx, { name }) {
      const app = await requireBuilder(ctx);
      const teamName = typeof name === 'string' ? name : name.mn;
      if (await activeTeam(ctx.tx, app.id)) throw conflict(l('Та аль хэдийн багтай байна.', 'You are already in a team.'));
      const dup = await count(ctx.tx, sql`select count(*)::int as n from teams where event_id = ${EVENT_ID} and lower(name) = lower(${teamName})`);
      if (dup) throw conflict(l('Ийм нэртэй баг байна. Өөр нэр сонгоно уу.', 'A team with this name exists. Choose another name.'));
      const joinCode = newTicketToken().replace(/[^A-Z0-9]/g, '').slice(-6);
      const [team] = await ctx.tx.insert(s.teams).values({ eventId: EVENT_ID, name: teamName, trackId: app.trackId, ageBand: app.ageBand, createdBy: ctx.user.id, joinCode }).returning({ id: s.teams.id });
      await ctx.tx.insert(s.teamMemberships).values({ teamId: team.id, applicationId: app.id });
      await audit(ctx.tx, ctx.user.id, 'team', l(`${ctx.user.displayName} “${teamName}” баг үүсгэсэн`, `${ctx.user.displayName} created team “${teamName}”`), 'team', team.id);
      return { message: l(`“${teamName}” баг үүслээ. Одоо гишүүд урьж болно.`, `Team “${teamName}” created. You can invite members now.`) };
    },
  }),

  inviteBuilder: def({
    roles: 'any',
    schema: z.object({ applicantId: ID }),
    async run(ctx, { applicantId }) {
      const app = await requireBuilder(ctx);
      const team = await activeTeam(ctx.tx, app.id);
      if (!team) throw bad(l('Урихын өмнө баг үүсгэнэ үү.', 'Create a team before inviting.'));
      await lockTeam(ctx.tx, team.id);
      const [target] = await ctx.tx.select().from(s.applications).where(eq(s.applications.id, applicantId));
      // Same answer for "does not exist" and "not discoverable" so nothing leaks about hidden people.
      if (!target || target.status !== 'accepted' || !target.openToTeam || target.ageBand !== team.ageBand) throw new HttpError(403, l('Энэ оролцогчийг урих боломжгүй.', 'This participant cannot be invited.'), 'not_invitable');
      if (await activeTeam(ctx.tx, target.id)) throw conflict(l('Энэ оролцогч аль хэдийн багтай.', 'This participant is already in a team.'));
      const settings = await settingsOf(ctx.tx);
      const used = (await memberCount(ctx.tx, team.id)) + (await pendingCount(ctx.tx, team.id));
      if (used >= settings.maxTeamSize) throw conflict(l(`Татгалзсан: баг ${settings.maxTeamSize} хүний дээд хязгаарт хүрсэн (гишүүд + хүлээгдэж буй урилга).`, `Rejected: the team has reached the ${settings.maxTeamSize}-person limit (members + pending invites).`), 'team_full');
      const dup = await count(ctx.tx, sql`select count(*)::int as n from team_invitations where team_id = ${team.id} and application_id = ${target.id} and status = 'pending'`);
      if (dup) throw conflict(l('Урилга аль хэдийн илгээгдсэн.', 'Already invited.'));
      await ctx.tx.insert(s.teamInvitations).values({ teamId: team.id, applicationId: target.id, invitedBy: ctx.user.id });
      const t = await nameOf(ctx.tx, target.id);
      await notify(ctx.tx, t.userId, 'invite', l(`“${team.name}” баг таныг урьж байна.`, `Team “${team.name}” invited you.`));
      await audit(ctx.tx, ctx.user.id, 'team', l(`“${team.name}” → ${t.name} урилга илгээсэн`, `“${team.name}” → invited ${t.name}`), 'team', team.id);
      return { message: l(`${t.name}-д урилга илгээлээ. Тэр өөрөө зөвшөөрөх ёстой.`, `Invite sent to ${t.name}. They must accept it themselves.`) };
    },
  }),

  respondInvite: def({
    roles: 'any',
    schema: z.object({ inviteId: ID, accept: z.boolean() }),
    async run(ctx, { inviteId, accept }) {
      const app = await requireBuilder(ctx);
      const [inv] = await ctx.tx.select().from(s.teamInvitations).where(eq(s.teamInvitations.id, inviteId));
      // Only the invited person can answer their own invitation.
      if (!inv || inv.applicationId !== app.id) throw forbidden();
      await lockTeam(ctx.tx, inv.teamId);
      const [fresh] = await ctx.tx.select().from(s.teamInvitations).where(eq(s.teamInvitations.id, inviteId));
      if (fresh.status !== 'pending') throw conflict(l('Урилга идэвхгүй байна.', 'This invite is no longer active.'));
      const [team] = await ctx.tx.select().from(s.teams).where(eq(s.teams.id, inv.teamId));
      if (!accept) {
        await ctx.tx.update(s.teamInvitations).set({ status: 'declined', respondedAt: new Date() }).where(eq(s.teamInvitations.id, inviteId));
        await audit(ctx.tx, ctx.user.id, 'team', l(`${ctx.user.displayName} “${team.name}” урилгаас татгалзсан`, `${ctx.user.displayName} declined the “${team.name}” invite`), 'team', team.id);
        return { message: l('Урилгаас татгалзлаа.', 'Invite declined.') };
      }
      if (await activeTeam(ctx.tx, app.id)) throw conflict(l('Та аль хэдийн багтай байна.', 'You are already in a team.'));
      if (team.ageBand !== app.ageBand) throw forbidden();
      const settings = await settingsOf(ctx.tx);
      if ((await memberCount(ctx.tx, team.id)) >= settings.maxTeamSize) throw conflict(l(`Баг дүүрсэн (${settings.maxTeamSize}/${settings.maxTeamSize}).`, `Team is full (${settings.maxTeamSize}/${settings.maxTeamSize}).`), 'team_full');
      await ctx.tx.insert(s.teamMemberships).values({ teamId: team.id, applicationId: app.id });
      await ctx.tx.update(s.teamInvitations).set({ status: 'accepted', respondedAt: new Date() }).where(eq(s.teamInvitations.id, inviteId));
      await ctx.tx
        .update(s.teamInvitations)
        .set({ status: 'withdrawn', respondedAt: new Date() })
        .where(and(eq(s.teamInvitations.applicationId, app.id), eq(s.teamInvitations.status, 'pending')));
      await audit(ctx.tx, ctx.user.id, 'team', l(`${ctx.user.displayName} “${team.name}” багт нэгдсэн`, `${ctx.user.displayName} joined “${team.name}”`), 'team', team.id);
      return { message: l(`“${team.name}” багт нэгдлээ.`, `You joined “${team.name}”.`) };
    },
  }),

  withdrawInvite: def({
    roles: 'any',
    schema: z.object({ inviteId: ID }),
    async run(ctx, { inviteId }) {
      const app = await requireBuilder(ctx);
      const team = await activeTeam(ctx.tx, app.id);
      const [inv] = await ctx.tx.select().from(s.teamInvitations).where(eq(s.teamInvitations.id, inviteId));
      if (!inv || !team || inv.teamId !== team.id) throw forbidden();
      if (inv.status !== 'pending') throw conflict(l('Урилга идэвхгүй байна.', 'This invite is no longer active.'));
      await ctx.tx.update(s.teamInvitations).set({ status: 'withdrawn', respondedAt: new Date() }).where(eq(s.teamInvitations.id, inviteId));
      return { message: l('Урилгыг цуцаллаа.', 'Invite withdrawn.') };
    },
  }),

  leaveTeam: def({
    roles: 'any',
    schema: z.object({}),
    async run(ctx) {
      const app = await requireBuilder(ctx);
      const team = await activeTeam(ctx.tx, app.id);
      if (!team) throw bad(l('Та багт байхгүй байна.', 'You are not in a team.'));
      await lockTeam(ctx.tx, team.id);
      const settings = await settingsOf(ctx.tx);
      const [project] = await ctx.tx.select().from(s.projects).where(eq(s.projects.teamId, team.id));
      if (project?.status === 'submitted' && !settings.allowLeaveTeamAfterSubmit) throw conflict(l('Төсөл илгээсний дараа багаас гарах боломжгүй. Зохион байгуулагчид хандана уу.', 'You cannot leave after the project is submitted. Contact an organizer.'), 'submitted');
      await ctx.tx.update(s.teamMemberships).set({ leftAt: new Date() }).where(and(eq(s.teamMemberships.teamId, team.id), eq(s.teamMemberships.applicationId, app.id), isNull(s.teamMemberships.leftAt)));
      const left = await memberCount(ctx.tx, team.id);
      if (left === 0) await ctx.tx.delete(s.teams).where(eq(s.teams.id, team.id)); // cascades invitations and drafts
      await audit(ctx.tx, ctx.user.id, 'team', l(`${ctx.user.displayName} “${team.name}” багаас гарсан`, `${ctx.user.displayName} left “${team.name}”`), 'team', team.id);
      return { message: left === 0 ? l('Багаас гарлаа. Хоосон болсон баг устсан.', 'You left the team. The now-empty team was removed.') : l('Багаас гарлаа.', 'You left the team.') };
    },
  }),

  dismissSuggestion: def({
    roles: 'any',
    schema: z.object({ applicantId: ID }),
    async run({ user, tx }, { applicantId }) {
      await tx.insert(s.dismissedSuggestions).values({ userId: user.id, applicationId: applicantId }).onConflictDoNothing();
      return { message: l('Саналыг хаслаа.', 'Suggestion removed.') };
    },
  }),
  restoreSuggestions: def({
    roles: 'any',
    schema: z.object({}),
    async run({ user, tx }) {
      await tx.delete(s.dismissedSuggestions).where(eq(s.dismissedSuggestions.userId, user.id));
      return { message: l('Хассан саналуудыг сэргээлээ.', 'Removed suggestions restored.') };
    },
  }),

  // ── check-in & fulfilment (crew) ──
  checkIn: def({
    roles: ['crew', 'organizer'],
    schema: z.object({ token: z.string().max(60) }),
    async run({ user, tx }, { token: raw }) {
      if (hosted() && !(await dutiesOf(tx, user)).has('checkin')) throw forbidden();
      const token = raw.trim().toUpperCase().replace(/\s+/g, '');
      const record = (ticketId: string | null, result: 'checkin' | 'duplicate' | 'invalid') => tx.insert(s.checkInRecords).values({ ticketId, presentedToken: token.slice(0, 40), result, crewId: user.id });
      const [t] = /^HTD-[0-9A-Z]{4}(-[0-9A-Z]{4}){1,2}$/.test(token) ? await tx.select().from(s.participantTickets).where(eq(s.participantTickets.token, token)) : [];
      if (!t || t.revokedAt) {
        await record(null, 'invalid');
        await audit(tx, user.id, 'invalid', l('Хүчингүй тасалбар уншуулсан', 'Invalid ticket presented'));
        return { message: l('Тасалбар хүчингүй эсвэл бүртгэлгүй байна.', 'This ticket is invalid or not registered.'), meta: { ok: false, kind: 'invalid' } };
      }
      const who = (await nameOf(tx, t.applicationId)).name;
      const [app] = await tx.select({ status: s.applications.status }).from(s.applications).where(eq(s.applications.id, t.applicationId));
      if (app?.status !== 'accepted') {
        await record(t.id, 'invalid');
        await audit(tx, user.id, 'invalid', l(`${who}: хүлээн авагдаагүй тасалбар`, `${who}: ticket not accepted`));
        return { message: l(`${who} хүлээн авагдсан жагсаалтад байхгүй.`, `${who} is not on the accepted list.`), meta: { ok: false, kind: 'invalid' } };
      }
      // Atomic: only the first scan can flip checked_in_at, however many requests race.
      const rows = await tx
        .update(s.participantTickets)
        .set({ checkedInAt: new Date() })
        .where(and(eq(s.participantTickets.id, t.id), isNull(s.participantTickets.checkedInAt)))
        .returning({ at: s.participantTickets.checkedInAt });
      if (!rows.length) {
        await record(t.id, 'duplicate');
        await audit(tx, user.id, 'duplicate', l(`Давхар оролт: ${who}`, `Duplicate entry: ${who}`), 'ticket', t.id);
        const msg = t.checkedOutAt
          ? l(`${who} аль хэдийн check-out хийсэн. Дахин орох бол crew ахлагч шийднэ.`, `${who} has already checked out. Re-entry is decided by the crew lead.`)
          : l(`Давхар оролт татгалзлаа: ${who} ${fmtTime(t.checkedInAt)}-д бүртгэгдсэн.`, `Duplicate entry rejected: ${who} checked in at ${fmtTime(t.checkedInAt)}.`);
        return { message: msg, meta: { ok: false, kind: 'duplicate' } };
      }
      await record(t.id, 'checkin');
      await audit(tx, user.id, 'checkin', l(`${who} check-in хийсэн`, `${who} checked in`), 'ticket', t.id);
      return { message: l(`${who} амжилттай check-in хийлээ (${fmtTime(rows[0].at)}).`, `${who} checked in successfully (${fmtTime(rows[0].at)}).`), meta: { kind: 'ok' } };
    },
  }),

  checkOut: def({
    roles: ['crew', 'organizer'],
    schema: z.object({ applicantId: ID, handoverTo: text(120).optional() }),
    async run({ user, tx }, { applicantId, handoverTo }) {
      if (hosted() && !(await dutiesOf(tx, user)).has('checkin')) throw forbidden();
      // Minors leave only through the approved handover: the crew records who collected them.
      const [who0] = await tx.select({ ageBand: s.applications.ageBand }).from(s.applications).where(eq(s.applications.id, applicantId));
      if (who0 && who0.ageBand !== 'Open' && (!handoverTo || handoverTo.length < 3)) throw bad(l('Насанд хүрээгүй оролцогчийг хэн хүлээн авсныг бичнэ үү.', 'Record who collected this minor participant.'), 'handover_required');
      const rows = await tx
        .update(s.participantTickets)
        .set({ checkedOutAt: new Date() })
        .where(and(eq(s.participantTickets.applicationId, applicantId), sql`${s.participantTickets.checkedInAt} is not null`, isNull(s.participantTickets.checkedOutAt)))
        .returning({ id: s.participantTickets.id });
      if (!rows.length) throw conflict(l('Check-in хийгээгүй эсвэл аль хэдийн гарсан.', 'Not checked in, or already checked out.'));
      const who = (await nameOf(tx, applicantId)).name;
      await tx.insert(s.checkInRecords).values({ ticketId: rows[0].id, presentedToken: '-', result: 'checkout', crewId: user.id, note: handoverTo ? `handover: ${handoverTo}` : '' });
      await audit(tx, user.id, 'checkout', l(`${who} check-out хийсэн`, `${who} checked out`), 'ticket', rows[0].id);
      return { message: l(`${who} check-out хийлээ.`, `${who} checked out.`) };
    },
  }),

  setFulfillment: def({
    roles: ['crew', 'organizer'],
    schema: z.object({ applicantId: ID, field: z.enum(['merch', 'lunch', 'dinner']), value: z.boolean() }),
    async run({ user, tx }, { applicantId, field, value }) {
      if (hosted() && !(await dutiesOf(tx, user)).has(field === 'merch' ? 'merch' : 'food')) throw forbidden();
      const [t] = await tx.select().from(s.participantTickets).where(eq(s.participantTickets.applicationId, applicantId));
      if (!t) throw notFound();
      if (value && !t.checkedInAt) throw conflict(l('Эхлээд check-in хийнэ үү.', 'Check in first.'));
      const who = (await nameOf(tx, applicantId)).name;
      const label = field === 'merch' ? l('Merch', 'Merch') : field === 'lunch' ? l('Өдрийн хоол', 'Lunch') : l('Оройн хоол', 'Dinner');
      if (field === 'merch') {
        if (value) {
          const [inv] = await tx.select().from(s.merchandiseInventory).where(eq(s.merchandiseInventory.id, 'kit'));
          const given = await count(tx, sql`select count(*)::int as n from merchandise_distributions where item_id = 'kit'`);
          if (inv && inv.total > 0 && given >= inv.total) throw conflict(l(`Merch нөөц дууссан (${given}/${inv.total}).`, `Merch is out of stock (${given}/${inv.total}).`), 'stock');
          await tx.insert(s.merchandiseDistributions).values({ itemId: 'kit', applicationId: applicantId, crewId: user.id }).onConflictDoNothing();
        } else await tx.delete(s.merchandiseDistributions).where(and(eq(s.merchandiseDistributions.itemId, 'kit'), eq(s.merchandiseDistributions.applicationId, applicantId)));
      } else if (value) await tx.insert(s.mealDistributions).values({ applicationId: applicantId, meal: field, crewId: user.id }).onConflictDoNothing();
      else await tx.delete(s.mealDistributions).where(and(eq(s.mealDistributions.applicationId, applicantId), eq(s.mealDistributions.meal, field)));
      await audit(tx, user.id, field === 'merch' ? 'merch' : 'meal', l(`${who} · ${label.mn} ${value ? 'олгосон' : 'буцаасан'}`, `${who} · ${label.en} ${value ? 'given' : 'reverted'}`));
      return { message: l(`${who}: ${label.mn} ${value ? 'олгосон гэж тэмдэглэлээ' : 'тэмдэглэгээг цуцаллаа'}.`, `${who}: ${label.en} ${value ? 'marked as given' : 'mark removed'}.`) };
    },
  }),

  // ── equipment (crew) ──
  lendEquipment: def({
    roles: ['crew', 'organizer'],
    schema: z.object({ itemId: ID, teamId: ID, requestId: ID.optional() }),
    async run({ user, tx }, { itemId, teamId, requestId }) {
      if (hosted() && !(await dutiesOf(tx, user)).has('equipment')) throw forbidden();
      await tx.execute(sql`select id from equipment where id = ${itemId} for update`); // no overselling under concurrency
      const [item] = await tx.select().from(s.equipment).where(eq(s.equipment.id, itemId));
      const [team] = await tx.select().from(s.teams).where(eq(s.teams.id, teamId));
      if (!item || !team) throw bad(l('Төхөөрөмж эсвэл баг сонгоно уу.', 'Choose an item and a team.'));
      const out = await count(tx, sql`select count(*)::int as n from equipment_loans where equipment_id = ${itemId} and returned_at is null`);
      const available = item.total - item.outOfService - out;
      if (available <= 0) throw conflict(l(`${item.nameMn} нөөц дууссан (0/${item.total}).`, `${item.nameEn} is out of stock (0/${item.total}).`), 'stock');
      let requester: string | null = null;
      if (requestId) {
        await tx.execute(sql`select id from support_requests where id = ${requestId} for update`);
        const [request] = await tx.select().from(s.supportRequests).where(eq(s.supportRequests.id, requestId));
        const application = request ? await myApplication(tx, request.userId) : null;
        if (request?.kind !== 'equipment' || request.loanId || request.resolvedAt || application?.status !== 'accepted' || (await activeTeam(tx, application.id))?.id !== teamId) {
          throw conflict(l('Хүсэлт энэ багт хамаарахгүй эсвэл аль хэдийн шийдсэн.', 'Request is not for this team or has already been fulfilled.'));
        }
        requester = request.userId;
      }
      const [loan] = await tx.insert(s.equipmentLoans).values({ equipmentId: itemId, teamId, lentBy: user.id }).returning({ id: s.equipmentLoans.id });
      if (requestId && requester) {
        await tx.update(s.supportRequests).set({ loanId: loan.id, resolvedAt: new Date(), answer: item.nameMn }).where(eq(s.supportRequests.id, requestId));
        await notify(tx, requester, 'support', l('Тоног төхөөрөмж олголоо.', 'Equipment was lent.'));
      }
      await audit(tx, user.id, 'loan', l(`${item.nameMn} олгосон · ${team.name}`, `${item.nameEn} lent · ${team.name}`), 'equipment', itemId);
      return { message: l(`${item.nameMn} → ${team.name}. Үлдэгдэл: ${available - 1}.`, `${item.nameEn} → ${team.name}. Remaining: ${available - 1}.`) };
    },
  }),

  returnEquipment: def({
    roles: ['crew', 'organizer'],
    schema: z.object({ loanId: ID, condition: z.enum(['good', 'check', 'damaged']) }),
    async run({ user, tx }, { loanId, condition }) {
      if (hosted() && !(await dutiesOf(tx, user)).has('equipment')) throw forbidden();
      const rows = await tx
        .update(s.equipmentLoans)
        .set({ returnedAt: new Date(), conditionIn: condition })
        .where(and(eq(s.equipmentLoans.id, loanId), isNull(s.equipmentLoans.returnedAt)))
        .returning({ id: s.equipmentLoans.id, equipmentId: s.equipmentLoans.equipmentId, teamId: s.equipmentLoans.teamId });
      if (!rows.length) throw conflict(l('Идэвхтэй зээл олдсонгүй.', 'No active loan found.'));
      const [item] = await tx.select().from(s.equipment).where(eq(s.equipment.id, rows[0].equipmentId));
      if (condition === 'damaged') await tx.update(s.equipment).set({ outOfService: sql`${s.equipment.outOfService} + 1` }).where(eq(s.equipment.id, item.id));
      const [request] = await tx.select({ userId: s.supportRequests.userId }).from(s.supportRequests).where(eq(s.supportRequests.loanId, rows[0].id));
      if (request) await notify(tx, request.userId, 'support', l('Тоног төхөөрөмж буцаан авлаа.', 'Equipment was returned.'));
      const cond = condition === 'good' ? l('хэвийн', 'good') : condition === 'check' ? l('шалгах шаардлагатай', 'needs a check') : l('гэмтэлтэй — ашиглалтаас хассан', 'damaged — taken out of service');
      await audit(tx, user.id, 'return', l(`${item.nameMn} буцаагдсан · ${cond.mn}`, `${item.nameEn} returned · ${cond.en}`), 'equipment', item.id);
      return { message: l(`${item.nameMn} буцаагдлаа (${cond.mn}).`, `${item.nameEn} returned (${cond.en}).`) };
    },
  }),

  // ── project submission ──
  saveDraft: def({
    roles: 'any',
    schema: z.object({ draft: draftSchema }),
    async run(ctx, { draft }) {
      await upsertProject(ctx, draft, 'draft');
      return { message: l('Ноорог хадгалагдлаа.', 'Draft saved.') };
    },
  }),

  submitProject: def({
    roles: 'any',
    schema: z.object({ draft: draftSchema }),
    async run(ctx, { draft }) {
      const errors = validateProject(draft as ProjectDraft);
      if (Object.keys(errors).length) throw bad(Object.values(errors)[0]);
      const { projectId, team } = await upsertProject(ctx, draft, 'submitted');
      await ctx.tx.insert(s.projectSubmissions).values({ projectId, submittedBy: ctx.user.id, snapshot: draft });
      const reviewers = await autoAssign(ctx.tx, projectId);
      await audit(ctx.tx, ctx.user.id, 'submit', l(`“${draft.title}” илгээгдсэн · ${team.name}`, `“${draft.title}” submitted · ${team.name}`), 'project', projectId);
      return {
        message:
          reviewers >= 2
            ? l('Төсөл илгээгдлээ. Хоёр шүүгчийн дараалалд нэмэгдсэн.', 'Project submitted. Added to two judges’ queues.')
            : l('Төсөл илгээгдлээ. Шүүгч хүрэлцээгүй тул зохион байгуулагч томилно.', 'Project submitted. Not enough judges yet — an organizer will assign reviewers.'),
      };
    },
  }),

  setSubmissionsLocked: def({
    roles: ['organizer'],
    schema: z.object({ locked: z.boolean() }),
    async run({ user, tx }, { locked }) {
      await tx.update(s.eventSettings).set({ submissionsLocked: locked, updatedAt: new Date() }).where(eq(s.eventSettings.eventId, EVENT_ID));
      await audit(tx, user.id, 'deadline', locked ? l('Илгээлт хаагдсан', 'Submissions closed') : l('Илгээлт дахин нээгдсэн', 'Submissions reopened'));
      return { message: locked ? l('Илгээлт түгжигдлээ.', 'Submissions locked.') : l('Илгээлт дахин нээгдлээ.', 'Submissions reopened.') };
    },
  }),

  // ── judging ──
  setCriterion: def({
    roles: ['judge'],
    schema: z.object({ projectId: ID, criterion: z.enum(['prototype', 'innovation', 'value', 'feasibility', 'demo']), value: z.number().int().min(0).max(30).nullable() }),
    async run({ user, tx }, { projectId, criterion, value }) {
      const x = await assignmentFor(tx, projectId, user.id); // judgeId always comes from the session
      assertScorable(x);
      const rule = RUBRIC.find((r) => r.id === criterion)!;
      if (value !== null && value > rule.max) throw bad(l(`${rule.label.mn}: 0–${rule.max} хооронд бүхэл тоо оруулна уу.`, `${rule.label.en}: enter a whole number from 0 to ${rule.max}.`));
      if (x.score) await tx.update(s.judgeScores).set({ [criterion]: value, updatedAt: new Date() }).where(eq(s.judgeScores.id, x.score.id));
      else await tx.insert(s.judgeScores).values({ assignmentId: x.a.id, [criterion]: value });
      return { message: '' };
    },
  }),

  setScoreNote: def({
    roles: ['judge'],
    schema: z.object({ projectId: ID, note: z.string().max(2000) }),
    async run({ user, tx }, { projectId, note }) {
      const x = await assignmentFor(tx, projectId, user.id);
      assertScorable(x);
      if (x.score) await tx.update(s.judgeScores).set({ note, updatedAt: new Date() }).where(eq(s.judgeScores.id, x.score.id));
      else await tx.insert(s.judgeScores).values({ assignmentId: x.a.id, note });
      return { message: '' };
    },
  }),

  lockScore: def({
    roles: ['judge'],
    schema: z.object({ projectId: ID }),
    async run({ user, tx }, { projectId }) {
      const x = await assignmentFor(tx, projectId, user.id);
      assertScorable(x);
      const sc = x.score;
      if (!sc || [sc.prototype, sc.innovation, sc.value, sc.feasibility, sc.demo].some((v) => v === null)) throw bad(l('5 шалгуурыг бүгдийг бөглөсний дараа түгжинэ.', 'Fill in all 5 criteria before locking.'));
      if (sc.note.trim().length < 10) throw bad(l('Түгжихээс өмнө 10-аас доошгүй тэмдэгттэй тайлбар бичнэ үү.', 'Write a note of at least 10 characters before locking.'));
      await tx.update(s.judgeScores).set({ status: 'locked', lockedAt: new Date() }).where(and(eq(s.judgeScores.id, sc.id), eq(s.judgeScores.status, 'draft')));
      const [p] = await tx.select({ title: s.projects.title }).from(s.projects).where(eq(s.projects.id, projectId));
      await audit(tx, user.id, 'lock', l(`${user.displayName} · ${p?.title} — оноо түгжигдсэн`, `${user.displayName} · ${p?.title} — score locked`), 'score', sc.id);
      return { message: l('Оноо түгжигдлээ. Зөвхөн зохион байгуулагч аудитын тэмдэглэлтэйгээр нээж чадна.', 'Score locked. Only an organizer can reopen it, with an audit note.') };
    },
  }),

  declareConflict: def({
    roles: ['judge'],
    schema: z.object({ projectId: ID, reason: text(300).min(10) }),
    async run({ user, tx }, { projectId, reason }) {
      const x = await assignmentFor(tx, projectId, user.id);
      if (x.score?.status === 'locked') throw conflict(l('Түгжигдсэн оноотой төсөлд зөрчил мэдүүлэхийн тулд зохион байгуулагчид хандана уу.', 'A score is already locked — contact an organizer.'));
      await tx.insert(s.judgeConflicts).values({ assignmentId: x.a.id, reason, declaredBy: user.id }).onConflictDoNothing();
      await audit(tx, user.id, 'recuse', l(`${user.displayName} сонирхлын зөрчил мэдүүлсэн`, `${user.displayName} declared a conflict of interest`), 'assignment', x.a.id);
      return { message: l('Сонирхлын зөрчил бүртгэгдлээ. Одоо татгалзана уу.', 'Conflict recorded. Please recuse now.') };
    },
  }),

  recuse: def({
    roles: ['judge'],
    schema: z.object({ assignmentId: ID }),
    async run({ user, tx }, { assignmentId }) {
      const { projectId } = splitPair(assignmentId);
      const x = await assignmentFor(tx, projectId, user.id);
      if (x.a.status === 'recused') throw conflict(l('Аль хэдийн татгалзсан.', 'Already recused.'));
      if (x.score?.status === 'locked') throw conflict(l('Түгжигдсэн оноотой төслөөс татгалзах боломжгүй.', 'Cannot recuse after locking a score.'));
      await tx.update(s.judgeAssignments).set({ status: 'recused' }).where(eq(s.judgeAssignments.id, x.a.id));
      await tx.delete(s.judgeScores).where(eq(s.judgeScores.assignmentId, x.a.id));
      await autoAssign(tx, projectId);
      const [p] = await tx.select({ title: s.projects.title }).from(s.projects).where(eq(s.projects.id, projectId));
      await audit(tx, user.id, 'recuse', l(`${user.displayName} “${p?.title}” төслөөс татгалзсан`, `${user.displayName} recused from “${p?.title}”`), 'assignment', x.a.id);
      return { message: l('Татгалзлаа. Боломжтой бол өөр шүүгч томилогдоно.', 'Recused. Another judge is assigned when available.') };
    },
  }),

  unlockScore: def({
    roles: ['organizer'],
    schema: z.object({ scoreId: ID, reason: text(500).min(10) }),
    async run({ user, tx }, { scoreId, reason }) {
      const { projectId, judgeId } = splitPair(scoreId);
      const x = await assignmentFor(tx, projectId, judgeId).catch(() => {
        throw notFound();
      });
      if (x.score?.status !== 'locked') throw conflict(l('Түгжигдсэн оноо олдсонгүй.', 'No locked score found.'));
      await tx.update(s.judgeScores).set({ status: 'draft', lockedAt: null }).where(eq(s.judgeScores.id, x.score.id));
      const [p] = await tx.select({ title: s.projects.title }).from(s.projects).where(eq(s.projects.id, projectId));
      await audit(tx, user.id, 'unlock', l(`АУДИТ: ${p?.title} оноо нээгдсэн — “${reason}”`, `AUDIT: score for ${p?.title} reopened — “${reason}”`), 'score', x.score.id);
      return { message: l('Оноо аудитын тэмдэглэлтэйгээр нээгдлээ.', 'Score reopened with an audit note.') };
    },
  }),

  assignJudge: def({
    roles: ['organizer'],
    schema: z.object({ projectId: ID, judgeId: ID }),
    async run({ user, tx }, { projectId, judgeId }) {
      const isJudge = await count(tx, sql`select count(*)::int as n from user_roles where user_id = ${judgeId} and role = 'judge'`);
      const [p] = await tx.select().from(s.projects).where(eq(s.projects.id, projectId));
      if (!isJudge || !p || p.status !== 'submitted') throw bad(l('Шүүгч эсвэл төсөл буруу.', 'Invalid judge or project.'));
      await tx.insert(s.judgeAssignments).values({ projectId, judgeId }).onConflictDoNothing();
      await audit(tx, user.id, 'review', l(`“${p.title}” төсөлд шүүгч томилсон`, `Judge assigned to “${p.title}”`), 'project', projectId);
      return { message: l('Шүүгч томилогдлоо.', 'Judge assigned.') };
    },
  }),

  approveExpoProject: def({
    roles: ['organizer'],
    schema: z.object({ projectId: ID, approved: z.boolean() }),
    async run({ user, tx }, { projectId, approved }) {
      const [project] = await tx.update(s.projects).set({ expoApproved: approved }).where(and(
        eq(s.projects.id, projectId), eq(s.projects.status, 'submitted'), eq(s.projects.expoConsent, true),
      )).returning({ id: s.projects.id });
      if (!project) throw notFound();
      await audit(tx, user.id, 'publish', l('Төслийн үзэсгэлэнгийн төлөв өөрчлөгдлөө.', 'Expo publication changed.'), 'project', projectId);
      return { message: l('Үзэсгэлэнгийн төлөв хадгалагдлаа.', 'Expo publication saved.') };
    },
  }),

  requestSupport: def({
    roles: 'any',
    schema: z.object({ kind: z.enum(['help', 'mentor', 'equipment']), message: text(400).min(8) }),
    async run(ctx, input) {
      await requireBuilder(ctx);
      await ctx.tx.execute(sql`select id from users where id = ${ctx.user.id} for update`);
      const open = await count(ctx.tx, sql`select count(*)::int as n from support_requests where user_id = ${ctx.user.id} and resolved_at is null`);
      if (open >= 3) throw conflict(l('Хариу хүлээж буй хүсэлт гурав байна.', 'Three requests are already open.'));
      await ctx.tx.insert(s.supportRequests).values({ ...input, userId: ctx.user.id });
      return { message: l('Хүсэлт хүрлээ.', 'Request sent.') };
    },
  }),

  resolveSupport: def({
    roles: ['crew', 'organizer'],
    schema: z.object({ requestId: ID, answer: text(400).min(3) }),
    async run({ user, tx }, { requestId, answer }) {
      if (hosted()) {
        const [item] = await tx.select({ kind: s.supportRequests.kind }).from(s.supportRequests).where(eq(s.supportRequests.id, requestId));
        if (!item || !(await dutiesOf(tx, user)).has(item.kind === 'help' ? 'operations' : item.kind)) throw notFound();
      }
      const [request] = await tx.update(s.supportRequests).set({ answer, resolvedAt: new Date() }).where(and(
        eq(s.supportRequests.id, requestId), isNull(s.supportRequests.resolvedAt),
      )).returning({ userId: s.supportRequests.userId });
      if (!request) throw notFound();
      await notify(tx, request.userId, 'support', l('Тусламжийн хүсэлтэд хариу ирлээ.', 'Your support request has a reply.'));
      await audit(tx, user.id, 'support', l('Тусламжийн хүсэлтийг шийдвэрлэв.', 'Support request resolved.'), 'support', requestId);
      return { message: l('Хариу илгээгдлээ.', 'Reply sent.') };
    },
  }),

  markNoticeRead: def({
    roles: 'any',
    schema: z.object({ notificationId: ID }),
    async run({ user, tx }, { notificationId }) {
      await tx.update(s.notifications).set({ readAt: new Date() }).where(and(
        eq(s.notifications.userId, user.id), eq(s.notifications.id, notificationId), isNull(s.notifications.readAt),
      ));
      return { message: '' };
    },
  }),

  setGuide: def({
    roles: ['organizer'],
    schema: z.object({ enabled: z.boolean() }),
    async run({ user, tx }, { enabled }) {
      await tx.update(s.eventSettings).set({ guideEnabled: enabled }).where(eq(s.eventSettings.eventId, EVENT_ID));
      await audit(tx, user.id, 'settings', l('Тарвага туслахын тохиргоо өөрчлөгдлөө.', 'Guide setting changed.'));
      return { message: l('Туслахын тохиргоог хадгаллаа.', 'Guide setting saved.') };
    },
  }),

  setResultsPublished: def({
    roles: ['organizer'],
    schema: z.object({ published: z.boolean() }),
    async run({ user, tx }, { published }) {
      if (hosted() && !user.isOwner) throw forbidden();
      await tx.update(s.eventSettings).set({ resultsPublished: published, updatedAt: new Date() }).where(eq(s.eventSettings.eventId, EVENT_ID));
      await audit(tx, user.id, 'publish', published ? l('Үр дүн нийтлэгдсэн', 'Results published') : l('Үр дүнг нуусан', 'Results hidden'));
      return { message: published ? l('Үр дүн төслийн галерейд харагдана.', 'Results now show in the project gallery.') : l('Үр дүнг нуулаа.', 'Results hidden.') };
    },
  }),

  // ── organizer / administrator ──
  createAnnouncement: def({
    roles: ['organizer'],
    schema: z.object({ title: text(120).min(3), body: text(1000).min(3), audience: z.enum(['all', 'builders', 'crew', 'judges']) }),
    async run({ user, tx }, input) {
      await tx.insert(s.announcements).values({ eventId: EVENT_ID, ...input, authorId: user.id });
      await audit(tx, user.id, 'announce', l(`Мэдэгдэл нийтлэгдсэн: ${input.title}`, `Announcement published: ${input.title}`));
      return { message: l('Мэдэгдэл нийтлэгдлээ.', 'Announcement published.') };
    },
  }),

  updateSettings: def({
    roles: ['organizer'],
    schema: z.object({ capacity: z.number().int().min(1).max(500).optional(), trackCapacity: z.object({ digital: z.number().int().min(0).max(500), engineering: z.number().int().min(0).max(500), open: z.number().int().min(0).max(500) }).optional(), merchTotal: z.number().int().min(0).max(2000).optional(), submissionDeadline: z.string().datetime().nullable().optional() }),
    async run({ user, tx }, input) {
      await tx.execute(sql`select event_id from event_settings where event_id = ${EVENT_ID} for update`);
      if (input.capacity !== undefined) {
        const accepted = await count(tx, sql`select count(*)::int as n from applications where event_id = ${EVENT_ID} and status = 'accepted'`);
        if (input.capacity < accepted) throw conflict(l(`Багтаамж хүлээн авсан тооноос (${accepted}) бага байж болохгүй.`, `Capacity cannot be below the accepted count (${accepted}).`));
      }
      await tx
        .update(s.eventSettings)
        .set({ ...(input.capacity !== undefined ? { capacity: input.capacity } : {}), ...(input.submissionDeadline !== undefined ? { submissionDeadline: input.submissionDeadline ? new Date(input.submissionDeadline) : null } : {}), updatedAt: new Date() })
        .where(eq(s.eventSettings.eventId, EVENT_ID));
      for (const [trackId, capacity] of Object.entries(input.trackCapacity ?? {})) {
        const used = await count(tx, sql`select count(*)::int as n from applications where event_id = ${EVENT_ID} and track_id = ${trackId} and status = 'accepted'`);
        if (capacity < used) throw conflict(l('Чиглэлийн суудлыг бүртгэгдсэн хүний тооноос багасгах боломжгүй.', 'Category capacity cannot be below enrollment.'));
        await tx.update(s.tracks).set({ proposedSeats: capacity }).where(and(eq(s.tracks.eventId, EVENT_ID), eq(s.tracks.id, trackId)));
      }
      if (input.merchTotal !== undefined) await tx.update(s.merchandiseInventory).set({ total: input.merchTotal }).where(eq(s.merchandiseInventory.id, 'kit'));
      await audit(tx, user.id, 'settings', l('Эвентийн тохиргоо шинэчлэгдсэн', 'Event settings updated'));
      return { message: l('Тохиргоо хадгалагдлаа.', 'Settings saved.') };
    },
  }),

  setRole: def({
    roles: ['organizer'],
    schema: z.object({ userId: ID, role: z.enum(['crew', 'judge', 'organizer', 'admin']), grant: z.boolean() }),
    async run({ user, tx }, { userId, role, grant }) {
      const { account, roles, owner, admin } = await managedAccount(tx, user, userId);
      if ((hosted() && !admin) || (role === 'admin' && !owner) || (role === 'organizer' && !admin)) throw forbidden();
      if (grant && (!account.verified || account.disabled)) throw conflict(l('Идэвхтэй, баталгаажсан бүртгэл шаардлагатай.', 'An active, verified account is required.'));
      if (roles.includes(role) === grant) return { message: l('Эрх хэвээр байна.', 'Access unchanged.') };
      if (grant) await tx.insert(s.userRoles).values({ userId, role, grantedBy: user.id, staffAuthorized: true });
      else {
        await tx.delete(s.userRoles).where(and(eq(s.userRoles.userId, userId), eq(s.userRoles.role, role)));
        if (role === 'crew') await tx.delete(s.userDuties).where(eq(s.userDuties.userId, userId));
      }
      const next = grant ? [...roles, role].sort() : roles.filter((r) => r !== role);
      await securityChange(tx, user, userId, 'role', 'Roles', roles.join(', '), next.join(', '));
      return { message: l('Эрх шинэчлэгдэж, хэрэглэгчийн сессүүд хаагдлаа.', 'Access updated and the user was signed out.') };
    },
  }),

  setAccountStatus: def({
    roles: ['admin'],
    schema: z.object({ userId: ID, suspended: z.boolean() }),
    async run({ user, tx }, { userId, suspended }) {
      const { account } = await managedAccount(tx, user, userId);
      if (!!account.disabled === suspended) return { message: l('Төлөв хэвээр байна.', 'Status unchanged.') };
      await tx.update(s.users).set({ disabledAt: suspended ? new Date() : null, failedLogins: 0, lockedUntil: null }).where(eq(s.users.id, userId));
      await securityChange(tx, user, userId, 'account', 'Account', suspended ? 'active' : 'suspended', suspended ? 'suspended' : 'active');
      return { message: suspended ? l('Бүртгэл түр хаагдлаа.', 'Account suspended.') : l('Бүртгэл сэргээгдлээ.', 'Account restored.') };
    },
  }),

  setReleaseGate: def({
    roles: ['admin'],
    schema: z.object({ gate: z.enum(['eventApplicationsApproved', 'matchingApproved', 'submissionsApproved', 'judgingApproved']), approved: z.boolean() }),
    async run({ user, tx }, { gate, approved }) {
      if (hosted() && !user.isOwner) throw forbidden();
      await lockSettings(tx);
      await tx.update(s.eventSettings).set({ [gate]: approved }).where(eq(s.eventSettings.eventId, EVENT_ID));
      await audit(tx, user.id, 'settings', l(`Тохиргоо: ${gate} → ${approved}`, `Release gate: ${gate} → ${approved}`));
      return { message: l('Тохиргоо хадгалагдлаа.', 'Setting saved.') };
    },
  }),

  setPublicSignup: def({
    roles: ['admin'],
    schema: z.object({ approved: z.boolean() }),
    async run({ user, tx }, { approved }) {
      if (hosted() && !user.isOwner) throw forbidden();
      if (approved && hosted() && (process.env.HTD_ACCOUNT_CREATION !== 'open' || emailTransport() === 'none')) {
        throw conflict(l('Имэйл хүргэлт болон production бүртгэлийн тохиргоог шалгана уу.', 'Configure production account creation and email first.'));
      }
      await tx.update(s.eventSettings).set({ publicSignupApproved: approved }).where(eq(s.eventSettings.eventId, EVENT_ID));
      await audit(tx, user.id, 'settings', l(`Нийтийн бүртгэл: ${approved ? 'нээлттэй' : 'хаалттай'}`, `Public sign-up: ${approved ? 'open' : 'closed'}`));
      return { message: l('Нийтийн бүртгэлийн төлөв хадгалагдлаа.', 'Public sign-up status saved.') };
    },
  }),

  setLifecycle: def({
    roles: ['admin'],
    schema: z.object({ to: z.enum(LIFECYCLE) }),
    async run({ user, tx }, { to }) {
      await tx.execute(sql`select event_id from event_settings where event_id = ${EVENT_ID} for update`);
      const settings = await settingsOf(tx);
      if (!NEXT[settings.lifecycle].includes(to)) throw conflict(l(`${settings.lifecycle} → ${to} шилжилт зөвшөөрөгдөөгүй.`, `Transition ${settings.lifecycle} → ${to} is not allowed.`), 'lifecycle');
      if (to === 'REGISTRATION_OPEN') {
        if (!enrollmentEnabled() || (hosted() && !process.env.HTD_CONSENT_VERSION)) throw conflict(l('Бүртгэлийг нээх тохиргоо баталгаажаагүй.', 'The registration release gate is closed.'), 'closed');
        if (hosted()) {
          if (!user.isOwner || !settings.dateConfirmed || !settings.venueConfirmed) throw conflict(l('Эзэмшигч огноо, танхимыг баталгаажуулах шаардлагатай.', 'The owner must verify the date and venue.'), 'event_approval');
          // The rules, privacy and guardian texts of the configured version must be recorded as owner-approved.
          if (!(await approvedEnrollmentPolicies(tx)).length) throw conflict(l('Дүрэм, нууцлал, асран хамгаалагчийн баталсан бодлого (HTD_CONSENT_VERSION) бүрдээгүй.', 'Approved rules, privacy and guardian policies for HTD_CONSENT_VERSION are missing.'), 'policies');
        }
        // Real registration must never open on top of fictional test accounts.
        const fixtures = await count(tx, sql`select count(*)::int as n from users where is_fixture`);
        if (fixtures > 0) throw conflict(l(`Бүртгэл нээхийн өмнө ${fixtures} туршилтын (зохиомол) бүртгэлийг устгана уу.`, `Remove the ${fixtures} fictional test accounts before opening registration.`), 'fixtures');
      }
      await tx.update(s.eventSettings).set({ lifecycle: to, updatedAt: new Date() }).where(eq(s.eventSettings.eventId, EVENT_ID));
      await audit(tx, user.id, 'lifecycle', l(`Эвентийн үе шат: ${settings.lifecycle} → ${to}`, `Event lifecycle: ${settings.lifecycle} → ${to}`));
      return { message: l(`Үе шат: ${to}.`, `Lifecycle: ${to}.`) };
    },
  }),

  purgeFixtures: def({
    roles: ['admin'],
    schema: z.object({ confirm: z.literal('DELETE FIXTURES') }),
    async run({ user, tx }) {
      // Teams created by fixtures go first; everything else cascades from users.
      await tx.execute(sql`delete from teams where created_by in (select id from users where is_fixture)`);
      const res = (await tx.execute(sql`delete from users where is_fixture and id <> ${user.id} returning id`)) as unknown as { rows: unknown[] };
      await tx.execute(sql`delete from equipment where event_id = ${EVENT_ID} and not exists (select 1 from equipment_loans l where l.equipment_id = equipment.id) and note_en like '%[fixture]%'`);
      await audit(tx, user.id, 'settings', l(`${res.rows.length} зохиомол бүртгэл устгагдсан`, `${res.rows.length} fictional accounts removed`));
      return { message: l(`${res.rows.length} зохиомол бүртгэл устлаа.`, `${res.rows.length} fictional accounts removed.`) };
    },
  }),
};

Object.assign(ACTIONS, OPS_ACTIONS, TEAM_RECRUITING_ACTIONS);
type AllActions = typeof ACTIONS & typeof OPS_ACTIONS & typeof TEAM_RECRUITING_ACTIONS;
export type ActionType = keyof AllActions;
export const isActionType = (t: string): t is ActionType => Object.prototype.hasOwnProperty.call(ACTIONS, t);
const REGISTRY = ACTIONS as unknown as Record<ActionType, ActionDef<unknown>>;

/** Authorize → validate → run in one transaction. Throws HttpError for every refusal. */
export async function dispatch(user: SessionUser, type: ActionType, payload: unknown): Promise<ActionResult> {
  const action = REGISTRY[type];
  if (action.roles !== 'any' && !hasRole(user, ...action.roles)) throw forbidden();
  const parsed = action.schema.safeParse(payload ?? {});
  if (!parsed.success) throw new HttpError(400, l('Оруулсан мэдээлэл буруу байна.', 'The submitted data is invalid.'), 'validation');
  const db = await getDb();
  try {
    const result = await db.transaction(async (tx) => {
      if (hosted() && ['setCriterion', 'setJudgeNote', 'lockScore', 'requestAiReview', 'verifyAiReview'].includes(type) && !(await settingsOf(tx)).judgingApproved) {
        throw conflict(l('Шүүлт одоогоор хаалттай.', 'Judging is currently closed.'), 'judging_closed');
      }
      return action.run({ user, tx }, parsed.data);
    });
    if (result.after) await result.after().catch((err) => console.error('[action] after-commit', type, err instanceof Error ? err.message : 'failed'));
    return { message: result.message, meta: result.meta };
  } catch (err) {
    // A unique/check constraint firing means a concurrent request won the race: report it as a conflict.
    const code = (err as { code?: string; cause?: { code?: string } })?.code ?? (err as { cause?: { code?: string } })?.cause?.code;
    if (code === '23505' || code === '23514') throw conflict(l('Энэ үйлдэл аль хэдийн хийгдсэн эсвэл дүрэм зөрчиж байна.', 'This was already done, or it breaks a rule.'), 'constraint');
    throw err;
  }
}
