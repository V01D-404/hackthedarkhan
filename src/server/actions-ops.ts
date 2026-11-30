// Event-operations actions, merged into the single registry in actions.ts. Same contract:
// roles + Zod + one transaction + audit; caller ids come from the session, never from the payload.
import { randomBytes } from 'node:crypto';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { RUBRIC } from '@/lib/demo/config';
import { l, type L } from '@/lib/i18n/core';
import { proposeTeams, validateTeams, type Candidate } from '@/lib/matching';
import { activeTeam, conflict, count, def, dutiesOf, lockSettings, myApplication, nameOf, notify, settingsOf, type ActionDef, type Ctx } from './action-kit';
import { aiConfigured, MODEL, reserveAi, structuredCall } from './ai';
import { collectRepository, parseGithub, RUBRIC_VERSION, reviewModel, runReview } from './ai-review';
import { audit } from './audit';
import { hashToken } from './auth/password';
import { EVENT_ID, schema as s, type Tx } from './db/client';
import { DUTIES } from './db/schema';
import { sendEmail } from './email';
import { noticeMail } from './email-templates';
import { hosted } from './access-policy';
import { managedAccount, securityChange } from './user-management';
import { env } from './env';
import { bad, forbidden, HttpError, notFound } from './http';

const ID = z.string().min(1).max(100);
const text = (max: number) => z.string().trim().max(max);
const money = z.number().int().min(0).max(2_000_000_000);

const code = (n: number) => {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return [...randomBytes(n)].map((b) => alphabet[b % alphabet.length]).join('');
};

async function requireDuty(ctx: Ctx, duty: (typeof DUTIES)[number]) {
  if (!(await dutiesOf(ctx.tx, ctx.user)).has(duty)) throw forbidden();
}

// ───────────── generic organizer records (sponsors, budget, schools, schedule…) ─────────────
type IdTable = PgTable & { id: PgColumn };
function crud<S extends z.ZodRawShape>(o: { table: IdTable; shape: S; label: L; roles?: ('organizer' | 'crew')[]; scoped?: boolean; duty?: (typeof DUTIES)[number]; invalidatesSchedule?: boolean }) {
  const roles = o.roles ?? ['organizer'];
  const save = def({
    roles,
    schema: z.object({ id: ID.optional(), ...o.shape }),
    async run(ctx: Ctx, input: { id?: string } & Record<string, unknown>) {
      if (o.duty) await requireDuty(ctx, o.duty);
      if (o.invalidatesSchedule) await lockSettings(ctx.tx);
      const { id, ...values } = input;
      if (id) {
        const rows = await ctx.tx.update(o.table).set(values as never).where(eq(o.table.id, id)).returning({ id: o.table.id });
        if (!rows.length) throw notFound();
      } else await ctx.tx.insert(o.table).values({ ...(o.scoped === false ? {} : { eventId: EVENT_ID }), ...values } as never);
      if (o.invalidatesSchedule) await ctx.tx.update(s.eventSettings).set({ schedulePublished: false }).where(eq(s.eventSettings.eventId, EVENT_ID));
      await audit(ctx.tx, ctx.user.id, 'settings', l(`${o.label.mn} хадгалагдсан`, `${o.label.en} saved`), o.label.en, id);
      return { message: l(`${o.label.mn} хадгалагдлаа.`, `${o.label.en} saved.`) };
    },
  } as ActionDef<{ id?: string } & Record<string, unknown>>);
  const remove = def({
    roles,
    schema: z.object({ id: ID }),
    async run(ctx: Ctx, { id }: { id: string }) {
      if (o.duty) await requireDuty(ctx, o.duty);
      if (o.invalidatesSchedule) await lockSettings(ctx.tx);
      const rows = await ctx.tx.delete(o.table).where(eq(o.table.id, id)).returning({ id: o.table.id });
      if (!rows.length) throw notFound();
      if (o.invalidatesSchedule) await ctx.tx.update(s.eventSettings).set({ schedulePublished: false }).where(eq(s.eventSettings.eventId, EVENT_ID));
      await audit(ctx.tx, ctx.user.id, 'settings', l(`${o.label.mn} устгагдсан`, `${o.label.en} deleted`), o.label.en, id);
      return { message: l(`${o.label.mn} устгагдлаа.`, `${o.label.en} deleted.`) };
    },
  });
  return { save, remove };
}

const sponsorCrud = crud({ table: s.sponsors, label: l('Ивээн тэтгэгч', 'Sponsor'), shape: {
  name: text(120).min(2), tier: z.enum(['main', 'partner', 'in_kind', 'community']), status: z.enum(['prospect', 'contacted', 'negotiating', 'approved', 'declined']),
  publicVisible: z.boolean(), website: z.union([z.string().url().max(300), z.literal('')]), contact: text(200), pledgedMnt: money, inKind: text(300), booth: text(40), note: text(1000),
} });
const deliverableCrud = crud({ table: s.sponsorDeliverables, scoped: false, label: l('Түншийн амлалт', 'Partner deliverable'), shape: { sponsorId: ID, description: text(300).min(2), dueDate: text(20), done: z.boolean() } });
const schoolCrud = crud({ table: s.schoolInvitations, label: l('Сургуулийн урилга', 'School invitation'), shape: {
  name: text(160).min(2), kind: z.enum(['school', 'university', 'college', 'other']), city: text(60), contact: text(200), status: z.enum(['planned', 'invited', 'confirmed', 'declined']), note: text(500),
} });
const budgetCrud = crud({ table: s.budgetLines, label: l('Төсвийн мөр', 'Budget line'), shape: { department: text(40).min(2), item: text(160).min(2), plannedMnt: money, approved: z.boolean(), note: text(500) } });
const expenseCrud = crud({ table: s.expenses, label: l('Зардал', 'Expense'), shape: { budgetLineId: ID.nullable(), department: text(40).min(2), description: text(200).min(2), amountMnt: money, spentOn: text(20), receiptRef: text(80) } });
const fundingCrud = crud({ table: s.funding, label: l('Санхүүжилт', 'Funding'), shape: { source: text(160).min(2), kind: z.enum(['sponsor', 'institution', 'grant', 'other']), status: z.enum(['pledged', 'received']), amountMnt: money, note: text(500) } });
const scheduleCrud = crud({ table: s.scheduleItems, invalidatesSchedule: true, label: l('Хуваарийн мөр', 'Schedule item'), shape: { startsAt: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/), titleMn: text(120).min(2), titleEn: text(120).min(2), position: z.number().int().min(0).max(999) } });
const tableCrud = crud({ table: s.venueTables, label: l('Ширээ', 'Table'), shape: { label: text(20).min(1), zone: text(40), seats: z.number().int().min(1).max(12) } });

// ───────────── event-day team formation ─────────────
/** The eligible pool: checked in (not out), opted in, accepted, without an active team or open proposal. */
async function matchingPool(tx: Tx): Promise<Candidate[]> {
  const res = (await tx.execute(sql`
    select a.id, a.track_id as track, a.age_band as "ageBand", a.skills, a.interests, a.experience
    from applications a
    join participant_tickets t on t.application_id = a.id
    where a.event_id = ${EVENT_ID} and a.status = 'accepted' and a.match_opt_in
      and t.checked_in_at is not null and t.checked_out_at is null and t.revoked_at is null
      and not exists (select 1 from team_memberships m where m.application_id = a.id and m.left_at is null)
      and not exists (select 1 from matching_proposals p join matching_sessions ms on ms.id = p.session_id
                      where ms.status = 'proposed' and p.status = 'pending' and p.member_ids ? a.id)
    order by a.id`)) as unknown as { rows: Candidate[] };
  return res.rows;
}

const matchSchema = z.object({ choices: z.array(z.object({ cohort: z.string(), option: z.number().int(), notes: z.array(z.object({ team: z.number().int(), mn: z.string(), en: z.string() })) })) });

async function openProposal(tx: Tx, proposalId: string) {
  await tx.execute(sql`select id from matching_proposals where id = ${proposalId} for update`);
  const [p] = await tx.select().from(s.matchingProposals).where(eq(s.matchingProposals.id, proposalId));
  if (!p) throw notFound();
  const [session] = await tx.select().from(s.matchingSessions).where(eq(s.matchingSessions.id, p.sessionId));
  if (session?.status !== 'proposed') throw conflict(l('Энэ баг бүрдүүлэлтийн шат дууссан.', 'This team-formation round has ended.'));
  return p;
}

/** Confirm a proposal once every member accepted: create the team in this same transaction. */
async function maybeConfirm(tx: Tx, proposalId: string, actorId: string) {
  const [p] = await tx.select().from(s.matchingProposals).where(eq(s.matchingProposals.id, proposalId));
  if (!p || p.status !== 'pending') return null;
  const responses = await tx.select().from(s.matchingResponses).where(eq(s.matchingResponses.proposalId, p.id));
  if (!p.memberIds.every((id) => responses.some((r) => r.applicationId === id && r.response === 'accept'))) return null;
  for (const id of p.memberIds) if (await activeTeam(tx, id)) throw conflict(l('Гишүүдийн нэг нь аль хэдийн багт орсон байна.', 'One of the members already joined a team.'));
  const n = (await count(tx, sql`select count(*)::int as n from teams where event_id = ${EVENT_ID} and formed_by = 'matching'`)) + 1;
  const [freeTable] = (await tx.execute(sql`select v.id from venue_tables v where v.event_id = ${EVENT_ID} and not exists (select 1 from teams t where t.table_id = v.id) order by v.label limit 1`) as unknown as { rows: { id: string }[] }).rows;
  const [team] = await tx.insert(s.teams).values({ eventId: EVENT_ID, name: `HTD Team ${String(n).padStart(2, '0')}`, trackId: p.trackId, ageBand: p.ageBand, createdBy: actorId, joinCode: code(6), formedBy: 'matching', tableId: freeTable?.id ?? null }).returning();
  for (const id of p.memberIds) await tx.insert(s.teamMemberships).values({ teamId: team.id, applicationId: id });
  await tx.update(s.matchingProposals).set({ status: 'confirmed', teamId: team.id }).where(eq(s.matchingProposals.id, p.id));
  await tx.update(s.applications).set({ matchOptIn: false }).where(inArray(s.applications.id, p.memberIds));
  for (const id of p.memberIds) await notify(tx, (await nameOf(tx, id)).userId, 'team', l(`Таны баг бүрдлээ: ${team.name}. Төслийн ажлын талбар нээгдлээ.`, `Your team is formed: ${team.name}. Your project workspace is open.`));
  await audit(tx, actorId, 'team', l(`Эвентийн өдрийн баг бүрдэв: ${team.name}`, `Event-day team formed: ${team.name}`), 'team', team.id);
  return team;
}

export const OPS_ACTIONS = {
  // ── participant: event-day matching ──
  setMatchOptIn: def({
    roles: 'any',
    schema: z.object({ optIn: z.boolean() }),
    async run({ user, tx }, { optIn }) {
      const app = await myApplication(tx, user.id);
      if (!app || app.status !== 'accepted') throw forbidden();
      if (optIn) {
        const [t] = await tx.select().from(s.participantTickets).where(eq(s.participantTickets.applicationId, app.id));
        if (!t?.checkedInAt || t.checkedOutAt) throw conflict(l('Эхлээд эвент дээр QR-ээр check-in хийнэ үү.', 'Check in at the venue with your QR first.'), 'not_checked_in');
        if (await activeTeam(tx, app.id)) throw conflict(l('Та аль хэдийн багтай байна.', 'You already have a team.'));
      }
      await tx.update(s.applications).set({ matchOptIn: optIn }).where(eq(s.applications.id, app.id));
      return { message: optIn ? l('Баг бүрдүүлэлтэд нэгдлээ. Зохион байгуулагч эхлүүлэхэд санал ирнэ.', 'You joined team formation. A suggestion arrives when organizers start it.') : l('Баг бүрдүүлэлтээс гарлаа.', 'You left team formation.') };
    },
  }),

  respondMatch: def({
    roles: 'any',
    schema: z.object({ proposalId: ID, accept: z.boolean() }),
    async run({ user, tx }, { proposalId, accept }) {
      const app = await myApplication(tx, user.id);
      if (!app) throw forbidden();
      const p = await openProposal(tx, proposalId);
      if (!p.memberIds.includes(app.id)) throw forbidden(); // only members of this suggestion may answer
      if (p.status !== 'pending') throw conflict(l('Энэ санал хаагдсан.', 'This suggestion is closed.'));
      await tx.insert(s.matchingResponses).values({ proposalId, applicationId: app.id, response: accept ? 'accept' : 'decline' })
        .onConflictDoUpdate({ target: [s.matchingResponses.proposalId, s.matchingResponses.applicationId], set: { response: accept ? 'accept' : 'decline', createdAt: new Date() } });
      if (!accept) {
        // Nobody is forced: one decline dissolves the suggestion; the others return to the pool.
        await tx.update(s.matchingProposals).set({ status: 'dissolved' }).where(eq(s.matchingProposals.id, p.id));
        for (const id of p.memberIds.filter((x) => x !== app.id)) await notify(tx, (await nameOf(tx, id)).userId, 'team', l('Санал болгосон баг бүрдсэнгүй. Зохион байгуулагч шинэ санал гаргана.', 'The suggested team did not form. Organizers will make a new suggestion.'));
        await audit(tx, user.id, 'team', l('Баг бүрдүүлэх саналаас татгалзав', 'Declined a team suggestion'), 'proposal', p.id);
        return { message: l('Татгалзлаа. Та дахин сонголтод орох боломжтой.', 'Declined. You can be suggested again.') };
      }
      const team = await maybeConfirm(tx, p.id, user.id);
      return { message: team ? l(`Бүгд зөвшөөрлөө! ${team.name} баг бүрдлээ.`, `Everyone accepted! ${team.name} is formed.`) : l('Зөвшөөрлөө. Бусад гишүүдийн хариуг хүлээж байна.', 'Accepted. Waiting for the others.') };
    },
  }),

  // ── organizer: team formation session ──
  startMatching: def({
    roles: ['organizer'],
    schema: z.object({ useAi: z.boolean().default(false) }),
    async run({ user, tx }, { useAi }) {
      const settings = await lockSettings(tx);
      if (hosted() ? settings.lifecycle !== 'EVENT_LIVE' || !settings.matchingApproved : !['EVENT_LIVE', 'INTERNAL_TESTING'].includes(settings.lifecycle)) throw conflict(l('Баг бүрдүүлэлт зөвхөн эвентийн өдөр (эсвэл дотоод туршилтад) ажиллана.', 'Team formation runs on the event day (or in internal testing).'), 'lifecycle');
      const open = await count(tx, sql`select count(*)::int as n from matching_sessions where event_id = ${EVENT_ID} and status = 'proposed'`);
      if (open) throw conflict(l('Идэвхтэй баг бүрдүүлэлт байна. Эхлээд дуусгана уу.', 'A team-formation round is active. Finish it first.'));
      const pool = await matchingPool(tx);
      if (pool.length < 2) throw conflict(l(`Тохирох оролцогч хангалтгүй (${pool.length}).`, `Not enough eligible participants (${pool.length}).`), 'pool');
      const ranked = proposeTeams(pool, { maxSize: settings.maxTeamSize, options: useAi ? 3 : 1 });
      const choice = new Map<string, { option: number; notes: Map<number, { mn: string; en: string }> }>();
      let aiRanked = false;
      // Optional AI ranking: anonymous profiles only, one bounded batch request, may only pick among valid options.
      if (useAi && settings.aiMatchingEnabled && aiConfigured() && pool.length <= 160 && (await reserveAi('matching', { global: settings.aiMatchingDailyLimit }))) {
        const alias = new Map(pool.map((c, i) => [c.id, `P${i + 1}`]));
        const payload = ranked.cohorts.map((co) => ({
          cohort: co.key,
          options: co.options.map((o, oi) => ({ option: oi, teams: o.teams.map((t, ti) => ({ team: ti, members: t.memberIds.map((id) => { const c = pool.find((x) => x.id === id)!; return { id: alias.get(id), skills: c.skills, interests: c.interests, experience: c.experience }; }) })) })),
        }));
        const ai = await structuredCall({
          bucket: 'matching', maxTokens: 3000, effort: 'low', schema: matchSchema,
          system: 'You help hackathon organizers choose between pre-validated team partitions. For each cohort pick the option whose teams are most complementary in skills and experience, and write one short compatibility note per team in Mongolian (mn) and English (en). Never invent people or move people between teams. Profiles are anonymous.',
          user: JSON.stringify(payload),
        });
        if (ai) {
          for (const c of ai.data.choices) {
            const co = ranked.cohorts.find((x) => x.key === c.cohort);
            if (!co || c.option < 0 || c.option >= co.options.length) continue; // ignore anything not offered
            choice.set(c.cohort, { option: c.option, notes: new Map(c.notes.map((n) => [n.team, { mn: n.mn.slice(0, 280), en: n.en.slice(0, 280) }])) });
          }
          aiRanked = choice.size > 0;
        }
      }
      const byId = new Map(pool.map((c) => [c.id, c]));
      const [session] = await tx.insert(s.matchingSessions).values({ eventId: EVENT_ID, poolSize: pool.length, aiRanked, createdBy: user.id }).returning();
      let teamsCount = 0;
      for (const co of ranked.cohorts) {
        const pick = choice.get(co.key);
        const partition = co.options[pick?.option ?? 0];
        if (validateTeams(partition.teams, byId, settings.maxTeamSize)) continue; // hard constraints re-checked
        for (const [ti, t] of partition.teams.entries()) {
          const note = pick?.notes.get(ti);
          await tx.insert(s.matchingProposals).values({
            sessionId: session.id, trackId: t.track, ageBand: t.ageBand, memberIds: t.memberIds, score: t.score,
            rationaleMn: [note?.mn, ...t.reasons.map((r) => r.mn)].filter(Boolean).join(' · '),
            rationaleEn: [note?.en, ...t.reasons.map((r) => r.en)].filter(Boolean).join(' · '),
          });
          for (const id of t.memberIds) await notify(tx, (await nameOf(tx, id)).userId, 'team', l('Танд санал болгосон баг ирлээ. Самбараасаа хараад зөвшөөрөх эсвэл татгалзана уу.', 'A team suggestion is ready. Review it on your dashboard and accept or decline.'));
          teamsCount++;
        }
      }
      await audit(tx, user.id, 'team', l(`Баг бүрдүүлэлт эхэлсэн: ${pool.length} оролцогч, ${teamsCount} санал${aiRanked ? ' (AI эрэмбэлсэн)' : ''}`, `Team formation started: ${pool.length} participants, ${teamsCount} suggestions${aiRanked ? ' (AI-ranked)' : ''}`), 'matching', session.id);
      return { message: l(`${teamsCount} багийн санал гарлаа. Ганцаар үлдсэн: ${ranked.unmatched.length}.`, `${teamsCount} team suggestions created. Left unmatched: ${ranked.unmatched.length}.`), meta: { sessionId: session.id } };
    },
  }),

  moveMatchMember: def({
    roles: ['organizer'],
    schema: z.object({ applicationId: ID, fromProposalId: ID, toProposalId: ID.nullable() }),
    async run({ user, tx }, { applicationId, fromProposalId, toProposalId }) {
      const settings = await settingsOf(tx);
      const from = await openProposal(tx, fromProposalId);
      if (from.status !== 'pending' || !from.memberIds.includes(applicationId)) throw bad(l('Гишүүн энэ саналд алга.', 'That member is not in this suggestion.'));
      const to = toProposalId ? await openProposal(tx, toProposalId) : null;
      if (to && (to.status !== 'pending' || to.trackId !== from.trackId || to.ageBand !== from.ageBand)) throw conflict(l('Зөвхөн ижил чиглэл, насны бүлгийн баг руу шилжүүлнэ.', 'Members can only move within the same category and age cohort.'), 'constraint');
      if (to && to.memberIds.length >= settings.maxTeamSize) throw conflict(l('Тэр баг дүүрсэн.', 'That team is full.'), 'size');
      const rest = from.memberIds.filter((id) => id !== applicationId);
      // Any change resets answers for the affected suggestions: people confirm the team they will actually join.
      await tx.delete(s.matchingResponses).where(inArray(s.matchingResponses.proposalId, [from.id, ...(to ? [to.id] : [])]));
      await tx.update(s.matchingProposals).set(rest.length >= 2 ? { memberIds: rest } : { memberIds: rest, status: 'dissolved' }).where(eq(s.matchingProposals.id, from.id));
      if (to) await tx.update(s.matchingProposals).set({ memberIds: [...to.memberIds, applicationId].sort() }).where(eq(s.matchingProposals.id, to.id));
      await audit(tx, user.id, 'team', l('Баг бүрдүүлэлтэд гараар өөрчлөлт хийв', 'Manual adjustment in team formation'), 'proposal', from.id);
      return { message: to ? l('Шилжүүллээ. Хоёр багийн гишүүд дахин баталгаажуулна.', 'Moved. Members of both teams confirm again.') : l('Саналаас хаслаа.', 'Removed from the suggestion.') };
    },
  }),

  finalizeMatching: def({
    roles: ['organizer'],
    schema: z.object({ cancel: z.boolean().default(false) }),
    async run({ user, tx }, { cancel }) {
      const [session] = await tx.select().from(s.matchingSessions).where(and(eq(s.matchingSessions.eventId, EVENT_ID), eq(s.matchingSessions.status, 'proposed')));
      if (!session) throw notFound();
      await tx.execute(sql`select id from matching_sessions where id = ${session.id} for update`);
      const pending = await tx.select().from(s.matchingProposals).where(and(eq(s.matchingProposals.sessionId, session.id), eq(s.matchingProposals.status, 'pending')));
      await tx.update(s.matchingProposals).set({ status: 'dissolved' }).where(and(eq(s.matchingProposals.sessionId, session.id), eq(s.matchingProposals.status, 'pending')));
      await tx.update(s.matchingSessions).set({ status: cancel ? 'cancelled' : 'finalized', finalizedAt: new Date() }).where(eq(s.matchingSessions.id, session.id));
      const formed = await count(tx, sql`select count(*)::int as n from matching_proposals where session_id = ${session.id} and status = 'confirmed'`);
      await audit(tx, user.id, 'team', l(`Баг бүрдүүлэлт ${cancel ? 'цуцлагдсан' : 'дууссан'}: ${formed} баг бүрдэв, ${pending.length} санал хаагдав`, `Team formation ${cancel ? 'cancelled' : 'finalized'}: ${formed} teams formed, ${pending.length} suggestions closed`), 'matching', session.id);
      return { message: l(`${formed} баг бүрдсэн. Хариу өгөөгүй ${pending.length} санал хаагдлаа (хэнийг ч албадаагүй).`, `${formed} teams formed. ${pending.length} unanswered suggestions closed (nobody was forced).`) };
    },
  }),

  assignTable: def({
    roles: ['organizer', 'crew'],
    schema: z.object({ teamId: ID, tableId: ID.nullable() }),
    async run(ctx, { teamId, tableId }) {
      if (!ctx.user.roles.includes('organizer') && !ctx.user.roles.includes('admin')) await requireDuty(ctx, 'checkin');
      const rows = await ctx.tx.update(s.teams).set({ tableId }).where(eq(s.teams.id, teamId)).returning({ name: s.teams.name });
      if (!rows.length) throw notFound();
      await audit(ctx.tx, ctx.user.id, 'team', l(`${rows[0].name}: ширээ ${tableId ? 'оноосон' : 'чөлөөлсөн'}`, `${rows[0].name}: table ${tableId ? 'assigned' : 'cleared'}`), 'team', teamId);
      return { message: l('Ширээний хуваарилалт хадгалагдлаа.', 'Table assignment saved.') };
    },
  }),

  // ── judging: AI-assisted technical review, human evidence review, awards ──
  requestAiReview: def({
    roles: ['judge', 'organizer'],
    schema: z.object({ projectId: ID }),
    async run({ user, tx }, { projectId }) {
      const settings = await settingsOf(tx);
      if (!settings.aiReviewEnabled || !aiConfigured()) throw conflict(l('AI техникийн дүгнэлт идэвхгүй (зохион байгуулагчийн тохиргоо эсвэл API түлхүүр).', 'AI technical review is off (organizer setting or API key).'), 'ai_off');
      const [p] = await tx.select().from(s.projects).where(eq(s.projects.id, projectId));
      if (!p || p.status !== 'submitted') throw notFound();
      if (!user.roles.includes('organizer') && !user.roles.includes('admin')) {
        const [a] = await tx.select().from(s.judgeAssignments).where(and(eq(s.judgeAssignments.projectId, projectId), eq(s.judgeAssignments.judgeId, user.id), eq(s.judgeAssignments.status, 'open')));
        const conflicted = a ? await count(tx, sql`select count(*)::int as n from judge_conflicts where assignment_id = ${a.id}`) : 1;
        if (!a || conflicted) throw forbidden();
      }
      if (p.kind === 'physical') throw conflict(l('Биет бүтээлд хүний нотолгооны үнэлгээг ашиглана.', 'Physical projects use the human evidence review.'), 'not_software');
      if (!p.aiReviewConsent) throw conflict(l('Баг AI дүгнэлтэд зөвшөөрөл өгөөгүй.', 'The team has not consented to an AI review.'), 'no_consent');
      if (!parseGithub(p.repoUrl)) throw conflict(l('GitHub репозиторийн холбоос шаардлагатай.', 'A GitHub repository link is required.'), 'no_repo');
      const model = reviewModel();
      const [cached] = await tx.select().from(s.aiReviews).where(and(eq(s.aiReviews.projectId, p.id), eq(s.aiReviews.revision, p.revision), eq(s.aiReviews.model, model), eq(s.aiReviews.rubricVersion, RUBRIC_VERSION)));
      if (cached?.status === 'complete') return { message: l('Энэ хувилбарын дүгнэлт аль хэдийн бэлэн (дахин зардал гаргаагүй).', 'A review for this revision already exists (no new cost).'), meta: { reviewId: cached.id } };
      if (!(await reserveAi('review', { global: settings.aiReviewDailyLimit }))) throw new HttpError(429, l('Өнөөдрийн AI дүгнэлтийн хязгаар дууссан.', 'Today’s AI review budget is used up.'), 'quota');
      // Collect and call outside the row lock window but inside this request; failures are stored, never retried.
      let status: 'complete' | 'failed' = 'failed';
      let result: unknown = null;
      let error: string | null = null;
      let files: { path: string; bytes: number }[] = [];
      let tokens = 0;
      try {
        const repo = await collectRepository(p.repoUrl);
        files = repo.files.map((f) => ({ path: f.path, bytes: f.bytes }));
        if (!repo.files.length) throw new Error('no_files');
        const out = await runReview({ title: p.title, category: p.trackId, problem: p.problem, solution: p.solution, innovation: p.innovation, evidence: p.evidence, aiUse: p.aiUse }, repo.files);
        if (!out) throw new Error('model_unavailable');
        out.data.suggested.functionality = Math.max(0, Math.min(30, out.data.suggested.functionality));
        out.data.suggested.feasibility = Math.max(0, Math.min(15, out.data.suggested.feasibility));
        result = out.data;
        tokens = out.tokens;
        status = 'complete';
      } catch (err) {
        error = err instanceof Error ? err.message.slice(0, 120) : 'failed';
      }
      const values = { status, result, error, inputFiles: files, tokens, requestedBy: user.id, verifiedBy: null, verifiedAt: null };
      const [row] = cached
        ? await tx.update(s.aiReviews).set(values).where(eq(s.aiReviews.id, cached.id)).returning({ id: s.aiReviews.id })
        : await tx.insert(s.aiReviews).values({ projectId: p.id, revision: p.revision, model, rubricVersion: RUBRIC_VERSION, ...values }).returning({ id: s.aiReviews.id });
      await audit(tx, user.id, 'review', l(`“${p.title}” AI техникийн дүгнэлт: ${status}`, `“${p.title}” AI technical review: ${status}`), 'project', p.id);
      if (status === 'failed') throw new HttpError(502, l('AI дүгнэлт гаргаж чадсангүй. Хүний үнэлгээгээр үргэлжлүүлнэ үү.', 'The AI review could not be produced. Continue with the human review.'), 'ai_failed');
      return { message: l('AI дүгнэлт бэлэн. Техникийн шүүгч баталгаажуулна уу — эцсийн шийдвэр хүнийх.', 'AI review ready. A technical reviewer must verify it — humans decide.'), meta: { reviewId: row.id } };
    },
  }),

  verifyAiReview: def({
    roles: ['judge', 'organizer'],
    schema: z.object({ reviewId: ID, note: text(1000).min(10) }),
    async run({ user, tx }, { reviewId, note }) {
      const [r] = await tx.select().from(s.aiReviews).where(eq(s.aiReviews.id, reviewId));
      if (!r || r.status !== 'complete') throw notFound();
      if (!user.roles.includes('organizer') && !user.roles.includes('admin')) {
        const ok = await count(tx, sql`select count(*)::int as n from judge_assignments a where a.project_id = ${r.projectId} and a.judge_id = ${user.id} and a.status = 'open' and not exists (select 1 from judge_conflicts c where c.assignment_id = a.id)`);
        if (!ok) throw forbidden();
      }
      await tx.update(s.aiReviews).set({ verifiedBy: user.id, verifiedAt: new Date(), verifierNote: note }).where(eq(s.aiReviews.id, r.id));
      await audit(tx, user.id, 'review', l('AI дүгнэлтийг хүн шалгаж баталгаажуулав', 'AI review verified by a human reviewer'), 'project', r.projectId);
      return { message: l('Дүгнэлтийг шалгаж баталгаажууллаа.', 'Review verified.') };
    },
  }),

  setEvidence: def({
    roles: ['judge'],
    schema: z.object({ projectId: ID, key: z.enum(['prototype_seen', 'claims_checked', 'safety_ok', 'docs_present', 'demo_works']), value: z.boolean() }),
    async run({ user, tx }, { projectId, key, value }) {
      const [a] = await tx.select().from(s.judgeAssignments).where(and(eq(s.judgeAssignments.projectId, projectId), eq(s.judgeAssignments.judgeId, user.id)));
      if (!a || a.status !== 'open' || (await count(tx, sql`select count(*)::int as n from judge_conflicts where assignment_id = ${a.id}`))) throw forbidden();
      const [sc] = await tx.select().from(s.judgeScores).where(eq(s.judgeScores.assignmentId, a.id));
      if (sc?.status === 'locked') throw conflict(l('Түгжигдсэн оноог өөрчлөх боломжгүй.', 'A locked score cannot be changed.'), 'locked');
      const evidence = { ...(sc?.evidence ?? {}), [key]: value };
      if (sc) await tx.update(s.judgeScores).set({ evidence, updatedAt: new Date() }).where(eq(s.judgeScores.id, sc.id));
      else await tx.insert(s.judgeScores).values({ assignmentId: a.id, evidence });
      return { message: '' };
    },
  }),

  setAward: def({
    roles: ['organizer'],
    schema: z.object({ kind: z.enum(['category', 'grand']), trackId: z.string().regex(/^(?:[a-z][a-z0-9-]{0,39})?$/), projectId: ID.nullable(), note: text(300).default('') }),
    async run({ user, tx }, { kind, trackId, projectId, note }) {
      const slot = kind === 'grand' ? '' : trackId;
      if (kind === 'category' && !(await tx.select({ id: s.tracks.id }).from(s.tracks).where(and(eq(s.tracks.eventId, EVENT_ID), eq(s.tracks.id, slot)))).length) throw notFound();
      if (kind === 'category' && !slot) throw bad(l('Чиглэл сонгоно уу.', 'Choose a category.'));
      await tx.delete(s.awards).where(and(eq(s.awards.eventId, EVENT_ID), eq(s.awards.kind, kind), eq(s.awards.trackId, slot)));
      if (projectId) {
        const [p] = await tx.select().from(s.projects).where(eq(s.projects.id, projectId));
        if (!p || p.status !== 'submitted') throw bad(l('Илгээсэн төсөл сонгоно уу.', 'Choose a submitted project.'));
        if (kind === 'category' && p.trackId !== slot) throw bad(l('Төсөл энэ чиглэлд хамаарахгүй.', 'The project is not in this category.'));
        const open = await count(tx, sql`select count(*)::int as n from judge_assignments a left join judge_scores sc on sc.assignment_id = a.id where a.project_id = ${projectId} and a.status = 'open' and not exists (select 1 from judge_conflicts c where c.assignment_id = a.id) and (sc.status is null or sc.status <> 'locked')`);
        if (open) throw conflict(l('Энэ төслийн бүх оноо түгжигдээгүй байна.', 'Not every score for this project is locked yet.'), 'unlocked');
        await tx.insert(s.awards).values({ eventId: EVENT_ID, kind, trackId: slot, projectId, decidedBy: user.id, note });
      }
      await audit(tx, user.id, 'publish', l(`Шагнал ${projectId ? 'тогтоосон' : 'цуцалсан'}: ${kind === 'grand' ? 'Grand Prize' : slot}`, `Award ${projectId ? 'set' : 'cleared'}: ${kind === 'grand' ? 'Grand Prize' : slot}`), 'award', projectId ?? undefined);
      return { message: l('Шагналын шийдвэр хадгалагдлаа (үр дүн нийтлэх хүртэл нууц).', 'Award saved (private until results are published).') };
    },
  }),

  issueCertificates: def({
    roles: ['organizer'],
    schema: z.object({}),
    async run({ user, tx }) {
      const settings = await settingsOf(tx);
      if (!settings.resultsPublished) throw conflict(l('Үр дүн нийтлэгдсэний дараа гэрчилгээ олгоно.', 'Certificates are issued after results are published.'), 'unpublished');
      // Participation: everyone who actually attended. Winners: members of awarded teams.
      const attended = (await tx.execute(sql`
        select a.id, coalesce(nullif(a.legal_name, ''), p.display_name) as name, a.track_id as track
        from applications a join participant_tickets t on t.application_id = a.id left join user_profiles p on p.user_id = a.user_id
        where a.event_id = ${EVENT_ID} and a.status = 'accepted' and t.checked_in_at is not null`)) as unknown as { rows: { id: string; name: string; track: string }[] };
      let issued = 0;
      for (const r of attended.rows) {
        const res = await tx.insert(s.certificates).values({ code: `HTD27-${code(10)}`, applicationId: r.id, kind: 'participation', holderName: r.name, trackId: r.track, issuedBy: user.id }).onConflictDoNothing().returning({ id: s.certificates.id });
        issued += res.length;
      }
      const winners = (await tx.execute(sql`
        select w.kind, w.track_id as track, pr.title, m.application_id as app, coalesce(nullif(a.legal_name, ''), up.display_name) as name
        from awards w join projects pr on pr.id = w.project_id join team_memberships m on m.team_id = pr.team_id and m.left_at is null
        join applications a on a.id = m.application_id left join user_profiles up on up.user_id = a.user_id
        where w.event_id = ${EVENT_ID}`)) as unknown as { rows: { kind: 'category' | 'grand'; track: string; title: string; app: string; name: string }[] };
      for (const w of winners.rows) {
        const res = await tx.insert(s.certificates).values({ code: `HTD27-${code(10)}`, applicationId: w.app, kind: w.kind, holderName: w.name, projectTitle: w.title, trackId: w.track, issuedBy: user.id }).onConflictDoNothing().returning({ id: s.certificates.id });
        issued += res.length;
      }
      await audit(tx, user.id, 'publish', l(`${issued} гэрчилгээ олгосон`, `${issued} certificates issued`));
      return { message: l(`${issued} шинэ гэрчилгээ олголоо. Давхардсан нь үүсээгүй.`, `${issued} new certificates issued. No duplicates were created.`) };
    },
  }),

  revokeCertificate: def({
    roles: ['organizer'],
    schema: z.object({ certificateId: ID }),
    async run({ user, tx }, { certificateId }) {
      const rows = await tx.update(s.certificates).set({ revokedAt: new Date() }).where(and(eq(s.certificates.id, certificateId), isNull(s.certificates.revokedAt))).returning({ id: s.certificates.id });
      if (!rows.length) throw notFound();
      await audit(tx, user.id, 'publish', l('Гэрчилгээ хүчингүй болгосон', 'Certificate revoked'), 'certificate', certificateId);
      return { message: l('Гэрчилгээ хүчингүй боллоо.', 'Certificate revoked.') };
    },
  }),

  // ── crew: merch, incidents ──
  distributeMerch: def({
    roles: ['crew', 'organizer'],
    schema: z.object({ itemId: z.enum(['kit', 'sticker', 'cap', 'tote']), applicantId: ID, value: z.boolean() }),
    async run(ctx, { itemId, applicantId, value }) {
      await requireDuty(ctx, 'merch');
      const { tx, user } = ctx;
      await tx.execute(sql`select id from merchandise_inventory where id = ${itemId} for update`);
      const [inv] = await tx.select().from(s.merchandiseInventory).where(eq(s.merchandiseInventory.id, itemId));
      const [t] = await tx.select().from(s.participantTickets).where(eq(s.participantTickets.applicationId, applicantId));
      if (!inv || !t) throw notFound();
      if (value && !t.checkedInAt) throw conflict(l('Эхлээд check-in хийнэ үү.', 'Check in first.'));
      if (value) {
        const given = await count(tx, sql`select count(*)::int as n from merchandise_distributions where item_id = ${itemId}`);
        if (inv.total > 0 && given >= inv.total) throw conflict(l(`${inv.name}: нөөц дууссан (${given}/${inv.total}).`, `${inv.name}: out of stock (${given}/${inv.total}).`), 'stock');
        await tx.insert(s.merchandiseDistributions).values({ itemId, applicationId: applicantId, crewId: user.id }).onConflictDoNothing();
      } else await tx.delete(s.merchandiseDistributions).where(and(eq(s.merchandiseDistributions.itemId, itemId), eq(s.merchandiseDistributions.applicationId, applicantId)));
      await audit(tx, user.id, 'merch', l(`${(await nameOf(tx, applicantId)).name} · ${inv.name} ${value ? 'олгосон' : 'буцаасан'}`, `${(await nameOf(tx, applicantId)).name} · ${inv.name} ${value ? 'given' : 'reverted'}`));
      return { message: l('Merch тэмдэглэгдлээ.', 'Merch recorded.') };
    },
  }),

  setMerchTotal: def({
    roles: ['organizer'],
    schema: z.object({ itemId: z.enum(['kit', 'sticker', 'cap', 'tote']), total: z.number().int().min(0).max(5000) }),
    async run({ user, tx }, { itemId, total }) {
      const given = await count(tx, sql`select count(*)::int as n from merchandise_distributions where item_id = ${itemId}`);
      if (total > 0 && total < given) throw conflict(l(`Олгосон тооноос (${given}) бага байж болохгүй.`, `Cannot be below the number given (${given}).`));
      await tx.update(s.merchandiseInventory).set({ total }).where(eq(s.merchandiseInventory.id, itemId));
      await audit(tx, user.id, 'settings', l(`Merch нөөц: ${itemId} = ${total}`, `Merch stock: ${itemId} = ${total}`));
      return { message: l('Нөөц хадгалагдлаа.', 'Stock saved.') };
    },
  }),

  reportIncident: def({
    roles: ['crew', 'organizer', 'judge'],
    schema: z.object({ severity: z.enum(['low', 'medium', 'high']), category: z.enum(['safety', 'health', 'conduct', 'property', 'other']), summary: text(160).min(5), detail: text(2000) }),
    async run({ user, tx }, input) {
      const [row] = await tx.insert(s.incidents).values({ eventId: EVENT_ID, ...input, reportedBy: user.id }).returning({ id: s.incidents.id });
      // The audit line carries no details: incidents are restricted to organizers and the safety duty.
      await audit(tx, user.id, 'incident', l(`Тохиолдол бүртгэгдсэн (${input.severity})`, `Incident reported (${input.severity})`), 'incident', row.id);
      return { message: l('Тохиолдол бүртгэгдлээ. Аюулгүй байдлын баг хянана.', 'Incident recorded. The safety team will follow up.') };
    },
  }),

  resolveIncident: def({
    roles: ['crew', 'organizer'],
    schema: z.object({ incidentId: ID, resolution: text(1000).min(5) }),
    async run(ctx, { incidentId, resolution }) {
      await requireDuty(ctx, 'safety');
      const rows = await ctx.tx.update(s.incidents).set({ status: 'resolved', resolution, resolvedAt: new Date() }).where(and(eq(s.incidents.id, incidentId), eq(s.incidents.status, 'open'))).returning({ id: s.incidents.id });
      if (!rows.length) throw notFound();
      await audit(ctx.tx, ctx.user.id, 'incident', l('Тохиолдол шийдвэрлэгдсэн', 'Incident resolved'), 'incident', incidentId);
      return { message: l('Тохиолдол шийдвэрлэгдлээ.', 'Incident resolved.') };
    },
  }),

  saveCategory: def({
    roles: ['admin'],
    schema: z.object({ id: z.string().regex(/^[a-z][a-z0-9-]{0,39}$/), name: text(70).min(2), nameEn: text(70).min(2), proposedSeats: z.number().int().min(0).max(10000), archived: z.boolean(), create: z.boolean() }),
    async run({ user, tx }, { id, create, ...values }) {
      await lockSettings(tx);
      const [previous] = await tx.select().from(s.tracks).where(eq(s.tracks.id, id));
      if (create && previous) throw conflict(l('Чиглэлийн код давхцаж байна.', 'The category code already exists.'));
      if (!create && (!previous || previous.eventId !== EVENT_ID)) throw notFound();
      const enrolled = await count(tx, sql`select count(*)::int as n from applications where event_id = ${EVENT_ID} and track_id = ${id} and status = 'accepted'`);
      if (values.proposedSeats < enrolled) throw conflict(l('Суудлын тоо бүртгэгдсэн оролцогчдоос бага байна.', 'Capacity cannot be below actual enrollment.'));
      if (create) await tx.insert(s.tracks).values({ id, eventId: EVENT_ID, ...values, position: 100 });
      else await tx.update(s.tracks).set(values).where(eq(s.tracks.id, id));
      await audit(tx, user.id, 'settings', l(`Чиглэл: ${id} · ${values.archived ? 'архивласан' : 'идэвхтэй'}`, `Category: ${id} · ${values.archived ? 'archived' : 'active'}`), 'category', id);
      return { message: l('Чиглэл хадгалагдлаа.', 'Category saved.') };
    },
  }),

  setSchedulePublished: def({
    roles: ['admin'],
    schema: z.object({ published: z.boolean() }),
    async run({ user, tx }, { published }) {
      await lockSettings(tx);
      if (published && !(await tx.select({ id: s.scheduleItems.id }).from(s.scheduleItems).where(eq(s.scheduleItems.eventId, EVENT_ID)).limit(1)).length) {
        throw conflict(l('Хуваарийн мөр нэмнэ үү.', 'Add schedule entries first.'));
      }
      await tx.update(s.eventSettings).set({ schedulePublished: published }).where(eq(s.eventSettings.eventId, EVENT_ID));
      await audit(tx, user.id, 'publish', l(published ? 'Хуваарь нийтэлсэн' : 'Хуваарь нуусан', published ? 'Schedule published' : 'Schedule unpublished'));
      return { message: l('Хуваарийн төлөв хадгалагдлаа.', 'Schedule visibility saved.') };
    },
  }),

  reviewEvidenceSafety: def({
    roles: ['admin'],
    schema: z.object({ assetId: ID, status: z.enum(['cleared', 'rejected']), reference: text(240).min(8) }),
    async run({ user, tx }, { assetId, status, reference }) {
      const [asset] = await tx.update(s.submissionAssets).set({ safetyStatus: status })
        .where(and(eq(s.submissionAssets.id, assetId), status === 'cleared' ? eq(s.submissionAssets.safetyStatus, 'pending') : sql`${s.submissionAssets.safetyStatus} <> 'rejected'`))
        .returning({ id: s.submissionAssets.id });
      if (!asset) throw conflict(l('Файлын төлөвийг шинэчлэх боломжгүй.', 'This file status cannot be changed.'));
      await audit(tx, user.id, 'review', l(`Файлын шалгалт: ${status} · ${reference}`, `File safety review: ${status} · ${reference}`), 'evidence', assetId);
      return { message: l('Файлын төлөв хадгалагдлаа.', 'File safety status saved.') };
    },
  }),

  setDuty: def({
    roles: ['organizer'],
    schema: z.object({ userId: ID, duty: z.enum(DUTIES), grant: z.boolean() }),
    async run({ user, tx }, { userId, duty, grant }) {
      const { account, roles, admin } = await managedAccount(tx, user, userId);
      if (hosted() && !admin) throw forbidden();
      if (!roles.includes('crew') || (grant && (!account.verified || account.disabled))) throw forbidden();
      const before = (await tx.select({ duty: s.userDuties.duty }).from(s.userDuties).where(eq(s.userDuties.userId, userId))).map((r) => r.duty).sort();
      if (before.includes(duty) === grant) return { message: l('Үүрэг хэвээр байна.', 'Duty unchanged.') };
      if (grant) await tx.insert(s.userDuties).values({ userId, duty });
      else await tx.delete(s.userDuties).where(and(eq(s.userDuties.userId, userId), eq(s.userDuties.duty, duty)));
      const after = grant ? [...before, duty].sort() : before.filter((d) => d !== duty);
      await securityChange(tx, user, userId, 'role', 'Duties', before.join(', '), after.join(', '));
      return { message: l('Үүрэг хадгалагдлаа.', 'Duty saved.') };
    },
  }),

  // ── organizer: event facts, AI, retention ──
  updateEventFacts: def({
    roles: ['organizer'],
    schema: z.object({
      venueName: text(160), venueConfirmed: z.boolean(), eventDate: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal('')]), dateConfirmed: z.boolean(),
      eventEndsAt: z.string().datetime().nullable(), countdownTo: z.string().datetime().nullable(), stageMessage: text(280),
      teamsUrl: z.union([z.string().url().startsWith('https://').max(300), z.literal('')]), discordUrl: z.union([z.string().url().startsWith('https://').max(300), z.literal('')]),
    }),
    async run({ user, tx }, input) {
      await tx.update(s.eventSettings).set({ ...input, eventEndsAt: input.eventEndsAt ? new Date(input.eventEndsAt) : null, countdownTo: input.countdownTo ? new Date(input.countdownTo) : null, updatedAt: new Date() }).where(eq(s.eventSettings.eventId, EVENT_ID));
      await audit(tx, user.id, 'settings', l('Эвентийн мэдээлэл шинэчлэгдсэн', 'Event facts updated'));
      return { message: l('Эвентийн мэдээлэл хадгалагдлаа.', 'Event facts saved.') };
    },
  }),

  updateAiSettings: def({
    roles: ['organizer'],
    schema: z.object({ guideEnabled: z.boolean(), aiReviewEnabled: z.boolean(), aiMatchingEnabled: z.boolean(), guideDailyLimit: z.number().int().min(0).max(2000), guideCallerLimit: z.number().int().min(0).max(50), aiReviewDailyLimit: z.number().int().min(0).max(500), aiMatchingDailyLimit: z.number().int().min(0).max(50) }),
    async run({ user, tx }, input) {
      await tx.update(s.eventSettings).set({ ...input, updatedAt: new Date() }).where(eq(s.eventSettings.eventId, EVENT_ID));
      await audit(tx, user.id, 'settings', l('AI тохиргоо шинэчлэгдсэн', 'AI settings updated'));
      return { message: l('AI тохиргоо хадгалагдлаа.', 'AI settings saved.') };
    },
  }),

  updateRetention: def({
    roles: ['admin'],
    schema: z.object({ retentionSensitiveDays: z.number().int().min(1).max(3650), retentionBasicDays: z.number().int().min(1).max(3650), legalHold: z.boolean() }),
    async run({ user, tx }, input) {
      await tx.update(s.eventSettings).set({ ...input, updatedAt: new Date() }).where(eq(s.eventSettings.eventId, EVENT_ID));
      await audit(tx, user.id, 'settings', l(`Хадгалах хугацаа: ${input.retentionSensitiveDays}/${input.retentionBasicDays} хоног${input.legalHold ? ', хууль ёсны саатуулга' : ''}`, `Retention: ${input.retentionSensitiveDays}/${input.retentionBasicDays} days${input.legalHold ? ', legal hold' : ''}`));
      return { message: l('Хадгалах хугацааны тохиргоо хадгалагдлаа.', 'Retention settings saved.') };
    },
  }),

  runRetention: def({
    roles: ['admin'],
    schema: z.object({ dryRun: z.boolean() }),
    async run({ user, tx }, { dryRun }) {
      const st = await lockSettings(tx);
      if (st.legalHold) throw conflict(l('Хууль ёсны саатуулга идэвхтэй тул устгахгүй.', 'A legal hold is active; nothing is deleted.'), 'hold');
      if (!st.eventEndsAt) throw conflict(l('Эвент дууссан огноог эхлээд тохируулна уу.', 'Set the event end time first.'), 'no_end');
      const ends = st.eventEndsAt.getTime();
      const now = Date.now();
      const sensitiveDue = now >= ends + st.retentionSensitiveDays * 86_400_000;
      const basicDue = now >= ends + st.retentionBasicDays * 86_400_000;
      const sensitive = sensitiveDue ? await count(tx, sql`select count(*)::int as n from participant_sensitive`) : 0;
      const basic = basicDue ? await count(tx, sql`select count(*)::int as n from applications where event_id = ${EVENT_ID} and (legal_name <> '' or phone <> '')`) : 0;
      if (!dryRun) {
        if (sensitiveDue) {
          await tx.delete(s.participantSensitive);
          await tx.update(s.applications).set({ transport: '', arrival: '', departure: '', travelHelp: false });
          await tx.update(s.consentRecords).set({ guardianContact: null, guardianEmail: null, tokenHash: null }).where(eq(s.consentRecords.kind, 'guardian'));
        }
        if (basicDue) {
          await tx.update(s.applications).set({ legalName: '', phone: '', organization: '', grade: '', city: '', teamCode: '' });
          await tx.update(s.consentRecords).set({ guardianName: null, confirmedName: null });
          await tx.update(s.judgeScores).set({ note: '' });
          await tx.update(s.aiReviews).set({ result: null, inputFiles: [] });
          await tx.execute(sql`delete from email_outbox`);
          await tx.execute(sql`delete from check_in_records`);
          await tx.execute(sql`delete from support_requests`);
          await tx.execute(sql`delete from enrollment_drafts`);
        }
        await audit(tx, user.id, 'settings', l(`Хадгалах хугацааны цэвэрлэгээ: эмзэг ${sensitive}, үндсэн ${basic}`, `Retention purge: restricted ${sensitive}, basic ${basic}`));
      }
      return {
        message: l(`${dryRun ? 'Туршилт' : 'Цэвэрлэгээ'}: эмзэг мэдээлэл ${sensitiveDue ? sensitive : 'хугацаа болоогүй'}, үндсэн бүртгэл ${basicDue ? basic : 'хугацаа болоогүй'}.`, `${dryRun ? 'Dry run' : 'Purge'}: restricted data ${sensitiveDue ? sensitive : 'not yet due'}, basic records ${basicDue ? basic : 'not yet due'}.`),
        meta: { sensitiveDue, basicDue, sensitive, basic },
      };
    },
  }),

  // ── policies ──
  savePolicy: def({
    roles: ['organizer'],
    schema: z.object({ kind: z.enum(['rules', 'privacy', 'guardian', 'media', 'cross_border', 'safeguarding']), version: z.string().regex(/^[A-Za-z0-9._-]{1,30}$/), titleMn: text(160).min(2), titleEn: text(160).min(2), bodyMn: text(20000).min(10), bodyEn: text(20000).min(10) }),
    async run({ user, tx }, input) {
      const [existing] = await tx.select().from(s.eventPolicies).where(and(eq(s.eventPolicies.kind, input.kind), eq(s.eventPolicies.version, input.version)));
      if (existing && existing.status !== 'draft') throw conflict(l('Батлагдсан хувилбарыг өөрчлөхгүй — шинэ хувилбар үүсгэнэ үү.', 'An approved version is immutable — create a new version.'), 'immutable');
      if (existing) await tx.update(s.eventPolicies).set(input).where(eq(s.eventPolicies.id, existing.id));
      else await tx.insert(s.eventPolicies).values(input);
      await audit(tx, user.id, 'settings', l(`Бодлогын ноорог: ${input.kind} ${input.version}`, `Policy draft: ${input.kind} ${input.version}`));
      return { message: l('Ноорог хадгалагдлаа (DRAFT).', 'Draft saved (DRAFT).') };
    },
  }),

  approvePolicy: def({
    roles: ['admin'],
    schema: z.object({ policyId: ID, confirm: z.literal('APPROVED BY OWNER') }),
    async run({ user, tx }, { policyId }) {
      if (hosted() && !user.isOwner) throw forbidden();
      // Recording an approval the owner made outside the system (legal review, institution sign-off).
      const rows = await tx.update(s.eventPolicies).set({ status: 'approved', approvedBy: user.id, approvedAt: new Date() }).where(and(eq(s.eventPolicies.id, policyId), eq(s.eventPolicies.status, 'draft'))).returning();
      if (!rows.length) throw notFound();
      await tx.update(s.eventPolicies).set({ status: 'retired' }).where(and(eq(s.eventPolicies.kind, rows[0].kind), eq(s.eventPolicies.status, 'approved'), sql`${s.eventPolicies.id} <> ${policyId}`));
      await audit(tx, user.id, 'settings', l(`Бодлого батлагдсан гэж тэмдэглэв: ${rows[0].kind} ${rows[0].version}`, `Policy marked approved: ${rows[0].kind} ${rows[0].version}`));
      return { message: l('Батлагдсан гэж тэмдэглэлээ. Бүртгэлд ашиглахын тулд HTD_CONSENT_VERSION-г энэ хувилбартай тааруулна.', 'Marked approved. Set HTD_CONSENT_VERSION to this version to use it for registration.') };
    },
  }),

  setOptionalConsents: def({
    roles: 'any',
    schema: z.object({ mediaConsent: z.boolean(), expoPermission: z.boolean() }),
    async run({ user, tx }, input) {
      const app = await myApplication(tx, user.id);
      if (!app) throw notFound();
      await tx.update(s.applications).set({ ...input, updatedAt: new Date() }).where(eq(s.applications.id, app.id));
      await audit(tx, user.id, 'consent', l(`Сонголтот зөвшөөрөл: зураг ${input.mediaConsent ? 'тийм' : 'үгүй'}, үзэсгэлэн ${input.expoPermission ? 'тийм' : 'үгүй'}`, `Optional consents: media ${input.mediaConsent ? 'yes' : 'no'}, expo ${input.expoPermission ? 'yes' : 'no'}`), 'application', app.id);
      return { message: l('Сонголт хадгалагдлаа. Хүссэн үедээ өөрчилж болно.', 'Saved. You can change this any time.') };
    },
  }),

  // ── founder testing: single-use invitations ──
  createInvite: def({
    roles: ['admin'],
    schema: z.object({ email: z.string().trim().toLowerCase().email().max(254), note: text(120), days: z.number().int().min(1).max(30).default(7) }),
    async run({ user, tx }, { email, note, days }) {
      const raw = `${code(4)}-${code(4)}-${code(4)}`;
      await tx.insert(s.inviteCodes).values({ codeHash: hashToken(raw), email, note, createdBy: user.id, expiresAt: new Date(Date.now() + days * 86_400_000) });
      await audit(tx, user.id, 'account', l('Урилга үүсгэсэн', 'Invitation created'));
      const mail = noticeMail(email, 'mn', {
        subject: 'HACK THE DARKHAN 27 — хаалттай туршилтын урилга / private testing invitation',
        title: 'Хаалттай туршилтын урилга',
        line: `Та HACK THE DARKHAN платформын хаалттай туршилтад уригдлаа. Бүртгүүлэхдээ энэ кодыг оруулна: ${raw} (single-use code, bound to this address)`,
        button: 'Бүртгэл үүсгэх / Create account',
        url: `${env().APP_URL}/register?invite=1`,
        note: `Код ${days} хоног хүчинтэй, зөвхөн энэ имэйлд. Code valid ${days} days for this address only.`,
      });
      return { message: l('Урилга үүслээ. Кодыг зөвхөн нэг удаа харуулна.', 'Invitation created. The code is shown only once.'), meta: { code: raw }, after: async () => void (await sendEmail(mail)) };
    },
  }),

  revokeInvite: def({
    roles: ['admin'],
    schema: z.object({ inviteId: ID }),
    async run({ user, tx }, { inviteId }) {
      const rows = await tx.update(s.inviteCodes).set({ expiresAt: new Date() }).where(and(eq(s.inviteCodes.id, inviteId), isNull(s.inviteCodes.usedAt))).returning({ id: s.inviteCodes.id });
      if (!rows.length) throw notFound();
      await audit(tx, user.id, 'account', l('Урилга цуцалсан', 'Invitation revoked'));
      return { message: l('Урилга цуцлагдлаа.', 'Invitation revoked.') };
    },
  }),

  // ── moderated community Q&A ──
  askQuestion: def({
    roles: 'any',
    schema: z.object({ question: text(500).min(8) }),
    async run({ user, tx }, { question }) {
      if (!user.emailVerified) throw forbidden();
      const open = await count(tx, sql`select count(*)::int as n from qa_posts where author_id = ${user.id} and status = 'pending'`);
      if (open >= 3) throw conflict(l('Хүлээгдэж буй гурван асуулт байна.', 'You have three questions awaiting moderation.'));
      await tx.insert(s.qaPosts).values({ eventId: EVENT_ID, authorId: user.id, question });
      return { message: l('Асуулт хүлээн авлаа. Зохион байгуулагч хянаад нийтэлнэ.', 'Question received. Organizers review it before it is published.') };
    },
  }),

  moderateQuestion: def({
    roles: ['organizer'],
    schema: z.object({ postId: ID, status: z.enum(['approved', 'hidden']), answer: text(1500) }),
    async run({ user, tx }, { postId, status, answer }) {
      if (status === 'approved' && answer.length < 3) throw bad(l('Нийтлэхийн өмнө хариулт бичнэ үү.', 'Write an answer before publishing.'));
      const rows = await tx.update(s.qaPosts).set({ status, answer, moderatedBy: user.id }).where(eq(s.qaPosts.id, postId)).returning({ authorId: s.qaPosts.authorId });
      if (!rows.length) throw notFound();
      if (status === 'approved') {
        await tx.update(s.contentReports).set({ status: 'closed' }).where(eq(s.contentReports.postId, postId));
        await notify(tx, rows[0].authorId, 'qa', l('Таны асуултад хариулж нийтэллээ.', 'Your question was answered and published.'));
      }
      await audit(tx, user.id, 'moderation', l(`Асуулт ${status === 'approved' ? 'нийтлэгдсэн' : 'нуугдсан'}`, `Question ${status}`), 'qa', postId);
      return { message: l('Хадгалагдлаа.', 'Saved.') };
    },
  }),

  reportPost: def({
    roles: 'any',
    schema: z.object({ postId: ID, reason: text(300).min(5) }),
    async run({ user, tx }, { postId, reason }) {
      const [p] = await tx.select().from(s.qaPosts).where(and(eq(s.qaPosts.id, postId), eq(s.qaPosts.status, 'approved')));
      if (!p) throw notFound();
      await tx.insert(s.contentReports).values({ postId, reporterId: user.id, reason }).onConflictDoNothing();
      return { message: l('Мэдээлсэнд баярлалаа. Зохион байгуулагч шалгана.', 'Thanks for reporting. Organizers will review it.') };
    },
  }),

  resolveDataRequest: def({
    roles: ['organizer'],
    schema: z.object({ requestId: ID, status: z.enum(['done', 'refused']), resolution: text(1000).min(5), executeDeletion: z.boolean().default(false) }),
    async run({ user, tx }, { requestId, status, resolution, executeDeletion }) {
      const [r] = await tx.select().from(s.dataRequests).where(and(eq(s.dataRequests.id, requestId), eq(s.dataRequests.status, 'open')));
      if (!r) throw notFound();
      if (executeDeletion) {
        if (!user.roles.includes('admin') || r.kind !== 'deletion' || status !== 'done' || !r.userId) throw forbidden();
        const st = await settingsOf(tx);
        if (st.legalHold) throw conflict(l('Хууль ёсны саатуулга идэвхтэй.', 'A legal hold is active.'), 'hold');
        await tx.delete(s.users).where(eq(s.users.id, r.userId));
      }
      await tx.update(s.dataRequests).set({ status, resolution, resolvedBy: user.id, resolvedAt: new Date() }).where(eq(s.dataRequests.id, requestId));
      if (r.userId && !executeDeletion) await notify(tx, r.userId, 'privacy', l('Таны хувийн мэдээллийн хүсэлтэд хариу ирлээ.', 'Your data request has a reply.'));
      await audit(tx, user.id, 'privacy', l(`Хувийн мэдээллийн хүсэлт: ${r.kind} → ${status}`, `Data request: ${r.kind} → ${status}`), 'data_request', requestId);
      return { message: l('Хүсэлт шийдвэрлэгдлээ.', 'Request resolved.') };
    },
  }),

  submitDataRequest: def({
    roles: 'any',
    schema: z.object({ kind: z.enum(['access', 'correction', 'withdrawal']), detail: text(1000).min(5) }),
    async run({ user, tx }, input) {
      const open = await count(tx, sql`select count(*)::int as n from data_requests where user_id = ${user.id} and status = 'open'`);
      if (open >= 3) throw conflict(l('Шийдвэрлэгдээгүй гурван хүсэлт байна.', 'Three requests are already open.'));
      await tx.insert(s.dataRequests).values({ userId: user.id, ...input });
      return { message: l('Хүсэлт хүлээн авлаа.', 'Request received.') };
    },
  }),

  saveSponsor: sponsorCrud.save, deleteSponsor: sponsorCrud.remove,
  saveDeliverable: deliverableCrud.save, deleteDeliverable: deliverableCrud.remove,
  saveSchool: schoolCrud.save, deleteSchool: schoolCrud.remove,
  saveBudgetLine: budgetCrud.save, deleteBudgetLine: budgetCrud.remove,
  saveExpense: expenseCrud.save, deleteExpense: expenseCrud.remove,
  saveFunding: fundingCrud.save, deleteFunding: fundingCrud.remove,
  saveScheduleItem: scheduleCrud.save, deleteScheduleItem: scheduleCrud.remove,
  saveTable: tableCrud.save, deleteTable: tableCrud.remove,
};

export const RUBRIC_TOTAL = RUBRIC.reduce((sum, r) => sum + r.max, 0);
export const AI_MODELS = MODEL;
