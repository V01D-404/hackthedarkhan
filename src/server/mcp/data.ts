// Read-only aggregate queries for the HTD MCP tools. Counts only: no names, contacts, answers, ids or scores per judge.
import { and, asc, count, countDistinct, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { DARKHAN } from '@/lib/darkhan';
import { enrollmentEnabled } from '../access-policy';
import { getDb, schema as s, type Tx } from '../db/client';
import { eligibleJudge, finalists } from '../os-judging';
import { approvedEvent } from '../os-enrollment';
import { DEFAULT_SCHOOL_LIMIT, DEFAULT_TEAM_LIMIT, MENTOR_SEATS, MENTOR_TEAM_CAP, MIN_VALID_SCORES, TIMEZONE } from './facts';

export type RegistrationStatus = 'open' | 'closed' | 'unknown';

async function readOnly<T>(run: (tx: Tx) => Promise<T>): Promise<T> {
  const db = await getDb();
  return db.transaction(run, { accessMode: 'read only' });
}

const n = (rows: { n: number | string }[]) => Number(rows[0]?.n ?? 0);

/**
 * 'open' only when every gate agrees: lifecycle REGISTRATION_OPEN, the form is open, the environment enables
 * enrollment and the server-only approval interlock passes. Any failure to read means 'unknown', never 'open'.
 */
export async function registrationStatus(): Promise<RegistrationStatus> {
  try {
    return await readOnly(async (tx) => {
      const [cfg] = await tx
        .select({ phase: s.eventSettings.lifecycle })
        .from(s.eventSettings)
        .where(eq(s.eventSettings.eventId, DARKHAN));
      const [form] = await tx
        .select({ open: s.osForms.open, version: s.osForms.policyVersion })
        .from(s.osForms)
        .where(eq(s.osForms.eventId, DARKHAN));
      if (!cfg || cfg.phase !== 'REGISTRATION_OPEN' || !form?.open || !enrollmentEnabled()) return 'closed';
      return (await approvedEvent(tx, form.version)) ? 'open' : 'closed';
    });
  } catch {
    console.error('[mcp] registration status unavailable');
    return 'unknown';
  }
}

/** time: 'HH:MM' local or ISO timestamp; '' when not yet timed. state: stage state, or 'published' for agenda rows. */
export type ScheduleItem = { time: string; title: { mn: string; en: string }; kind: string; state: string };
export type Schedule = { status: 'published' | 'not_published' | 'unknown'; published: boolean; timezone: string; items: ScheduleItem[] };

/** Only the Darkhan event's own published run of show. The legacy sample agenda is never read. */
export async function publishedSchedule(): Promise<Schedule> {
  const empty = (status: Schedule['status']): Schedule => ({ status, published: false, timezone: TIMEZONE, items: [] });
  try {
    return await readOnly(async (tx) => {
      const [cfg] = await tx
        .select({ published: s.eventSettings.schedulePublished, phase: s.eventSettings.lifecycle })
        .from(s.eventSettings)
        .where(eq(s.eventSettings.eventId, DARKHAN));
      if (!cfg) return empty('not_published');
      if (cfg.published) {
        const rows = await tx
          .select({ time: s.scheduleItems.startsAt, mn: s.scheduleItems.titleMn, en: s.scheduleItems.titleEn })
          .from(s.scheduleItems)
          .where(eq(s.scheduleItems.eventId, DARKHAN))
          .orderBy(asc(s.scheduleItems.position), asc(s.scheduleItems.startsAt))
          .limit(100);
        if (rows.length) {
          return {
            status: 'published',
            published: true,
            timezone: TIMEZONE,
            items: rows.map((r) => ({ time: r.time, title: { mn: r.mn, en: r.en }, kind: 'agenda', state: 'published' })),
          };
        }
      }
      // The public stage feed (same visibility as /api/v2/events/{id}/stage) once the event is live.
      if (cfg.phase === 'EVENT_LIVE' || cfg.phase === 'EVENT_COMPLETED') {
        const st = s.osStageItems;
        const rows = await tx
          .select({ time: st.startsAt, title: st.title, kind: st.kind, state: st.state })
          .from(st)
          .where(and(eq(st.eventId, DARKHAN), inArray(st.state, ['scheduled', 'live', 'complete'])))
          .orderBy(asc(st.startsAt), asc(st.id))
          .limit(100);
        if (rows.length) {
          return {
            status: 'published',
            published: true,
            timezone: TIMEZONE,
            items: rows.map((r) => ({ time: r.time?.toISOString() ?? '', title: { mn: r.title, en: r.title }, kind: r.kind, state: r.state })),
          };
        }
      }
      return empty('not_published');
    });
  } catch {
    console.error('[mcp] schedule unavailable');
    return empty('unknown');
  }
}

async function settings(tx: Tx) {
  const [cfg] = await tx
    .select({
      phase: s.eventSettings.lifecycle,
      capacity: s.eventSettings.capacity,
      teamLimit: s.eventSettings.teamLimit,
      schoolLimit: s.eventSettings.schoolLimit,
    })
    .from(s.eventSettings)
    .where(eq(s.eventSettings.eventId, DARKHAN));
  if (!cfg) throw new Error('event settings missing');
  return cfg;
}

export async function capacitySummary() {
  return readOnly(async (tx) => {
    const cfg = await settings(tx);
    const app = s.osApplications;
    const byStatus = await tx
      .select({ status: app.status, n: count() })
      .from(app)
      .where(eq(app.eventId, DARKHAN))
      .groupBy(app.status);
    const status = (k: string) => Number(byStatus.find((r) => r.status === k)?.n ?? 0);
    const teams = n(
      await tx.select({ n: count() }).from(s.osTeams).where(and(eq(s.osTeams.eventId, DARKHAN), isNotNull(s.osTeams.captainId))),
    );
    const mentors = n(
      await tx
        .select({ n: count() })
        .from(s.osMentorIntake)
        .where(and(eq(s.osMentorIntake.eventId, DARKHAN), isNotNull(s.osMentorIntake.seat))),
    );
    const schools = n(await tx.select({ n: count() }).from(s.osSchools).where(eq(s.osSchools.eventId, DARKHAN)));
    const accepted = status('accepted');
    return {
      seats: {
        total: cfg.capacity,
        accepted,
        awaitingReview: status('submitted'),
        waitlist: status('waitlist'),
        remaining: Math.max(0, cfg.capacity - accepted),
      },
      teams: { formed: teams, limit: cfg.teamLimit ?? DEFAULT_TEAM_LIMIT },
      mentors: { seatsFilled: mentors, seatsTotal: MENTOR_SEATS },
      schools: { approved: schools, perSchoolLimit: cfg.schoolLimit ?? DEFAULT_SCHOOL_LIMIT },
      asOf: new Date().toISOString(),
    };
  });
}

/** Submitted projects of the event (distinct projects with at least one submission). */
async function submittedProjects(tx: Tx) {
  const rows = await tx
    .selectDistinct({ id: s.osSubmissions.projectId })
    .from(s.osSubmissions)
    .innerJoin(s.osProjects, eq(s.osProjects.id, s.osSubmissions.projectId))
    .where(eq(s.osProjects.eventId, DARKHAN));
  return rows.map((r) => r.id);
}

async function darkhanRounds(tx: Tx) {
  return tx
    .select({ id: s.osRounds.id, name: s.osRounds.name, state: s.osRounds.state, stage: s.osRounds.stage, minimum: s.osRounds.minimumJudges })
    .from(s.osRounds)
    .where(eq(s.osRounds.eventId, DARKHAN))
    .orderBy(asc(s.osRounds.createdAt), asc(s.osRounds.id));
}

export async function operationsSummary() {
  return readOnly(async (tx) => {
    const cfg = await settings(tx);
    const t = s.osTickets;
    const [tickets] = await tx
      .select({
        checkedIn: sql<number>`count(*) filter (where ${t.checkedInAt} is not null)`,
        checkedOut: sql<number>`count(*) filter (where ${t.checkedOutAt} is not null)`,
        onSite: sql<number>`count(*) filter (where ${t.checkedInAt} is not null and ${t.checkedOutAt} is null)`,
      })
      .from(t)
      .where(eq(t.eventId, DARKHAN));
    const [tasks] = await tx
      .select({ total: count(), done: sql<number>`count(*) filter (where ${s.osChecklist.done})` })
      .from(s.osChecklist)
      .where(and(eq(s.osChecklist.eventId, DARKHAN), isNull(s.osChecklist.deletedAt)));
    const teams = n(await tx.select({ n: count() }).from(s.osTeams).where(and(eq(s.osTeams.eventId, DARKHAN), isNotNull(s.osTeams.captainId))));
    const booths = n(
      await tx.select({ n: count() }).from(s.osProjects).where(and(eq(s.osProjects.eventId, DARKHAN), isNotNull(s.osProjects.booth))),
    );
    const submitted = (await submittedProjects(tx)).length;
    const rounds = await darkhanRounds(tx);
    const finals = rounds.length
      ? await tx
          .select({ round: s.osAssignments.roundId, n: count() })
          .from(s.osAssignments)
          .where(
            and(
              inArray(s.osAssignments.roundId, rounds.map((r) => r.id)),
              isNotNull(s.osAssignments.lockedAt),
              isNull(s.osAssignments.recusal),
              eligibleJudge(tx, DARKHAN),
            ),
          )
          .groupBy(s.osAssignments.roundId)
      : [];
    return {
      phase: cfg.phase,
      checkIn: { checkedIn: Number(tickets?.checkedIn ?? 0), checkedOut: Number(tickets?.checkedOut ?? 0), onSite: Number(tickets?.onSite ?? 0) },
      checklist: { done: Number(tasks?.done ?? 0), total: Number(tasks?.total ?? 0) },
      teams,
      projectsSubmitted: submitted,
      boothsAssigned: booths,
      judgingRounds: rounds.map((r) => ({
        name: r.name,
        stage: r.stage,
        state: r.state,
        finalizedEvaluations: Number(finals.find((f) => f.round === r.id)?.n ?? 0),
      })),
      asOf: new Date().toISOString(),
    };
  });
}

export async function teamCoverageSummary() {
  return readOnly(async (tx) => {
    const g = s.osGuidance;
    const teamsWithoutMentor = n(
      await tx
        .select({ n: count() })
        .from(s.osTeams)
        .leftJoin(g, and(eq(g.eventId, s.osTeams.eventId), eq(g.teamId, s.osTeams.id)))
        .where(and(eq(s.osTeams.eventId, DARKHAN), isNotNull(s.osTeams.captainId), isNull(g.teamId))),
    );
    // Active mentors: seated in the 20-slot intake and holding the event mentor grant.
    const active = await tx
      .select({ id: s.osMentorIntake.userId })
      .from(s.osMentorIntake)
      .innerJoin(
        s.scopedRoleGrants,
        and(
          eq(s.scopedRoleGrants.userId, s.osMentorIntake.userId),
          eq(s.scopedRoleGrants.eventId, DARKHAN),
          eq(s.scopedRoleGrants.role, 'mentor'),
        ),
      )
      .where(and(eq(s.osMentorIntake.eventId, DARKHAN), isNotNull(s.osMentorIntake.seat)));
    const loads = await tx
      .select({ mentor: g.mentorId, n: count() })
      .from(g)
      .where(eq(g.eventId, DARKHAN))
      .groupBy(g.mentorId);
    const load = { zero: 0, one: 0, two: 0, overCap: 0 };
    for (const m of active) {
      const k = Number(loads.find((x) => x.mentor === m.id)?.n ?? 0);
      if (k === 0) load.zero++;
      else if (k === 1) load.one++;
      else if (k <= MENTOR_TEAM_CAP) load.two++;
      else load.overCap++;
    }
    const submitted = await submittedProjects(tx);
    const rounds = await darkhanRounds(tx);
    const finalProjects = rounds.some(r => r.stage === 'final')
      ? (await finalists(tx, DARKHAN) ?? []).map(project => project.projectId) : [];
    const judging = [];
    for (const r of rounds) {
      const a = s.osAssignments;
      const rows = await tx
        .select({
          project: a.projectId,
          valid: sql<number>`count(*) filter (where ${a.lockedAt} is not null and ${a.recusal} is null and ${a.values} is not null and ${eligibleJudge(tx, DARKHAN)})`,
          recusals: sql<number>`count(*) filter (where ${a.recusal} is not null)`,
        })
        .from(a)
        .where(eq(a.roundId, r.id))
        .groupBy(a.projectId);
      const required = Math.max(MIN_VALID_SCORES, r.minimum);
      // EXPO covers every submitted project; unassigned finalists also need coverage.
      const scope = new Set(r.stage === 'expo' ? submitted : finalProjects);
      const covered = rows.filter((x) => scope.has(x.project) && Number(x.valid) >= required).length;
      judging.push({
        name: r.name,
        stage: r.stage,
        state: r.state,
        requiredValidScores: required,
        submittedProjects: scope.size,
        projectsAtMinimum: covered,
        projectsBelowMinimum: Math.max(0, scope.size - covered),
        recusals: rows.reduce((sum, x) => sum + Number(x.recusals), 0),
      });
    }
    return {
      teams: { total: n(await tx.select({ n: countDistinct(s.osTeams.id) }).from(s.osTeams).where(and(eq(s.osTeams.eventId, DARKHAN), isNotNull(s.osTeams.captainId)))), withoutMentor: teamsWithoutMentor },
      mentors: { active: active.length, cap: MENTOR_TEAM_CAP, load },
      judging,
      asOf: new Date().toISOString(),
    };
  });
}
