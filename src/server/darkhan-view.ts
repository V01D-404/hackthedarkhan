import { or, and, eq, desc, count, isNotNull, isNull, inArray } from 'drizzle-orm';
import { DARKHAN as id, display } from '@/lib/darkhan';
import { schema as s, type Tx } from './db/client';
import { forbidden } from './http';
import { type Actor } from './os-access';
import { LOGIN_HOST, portalRoutingEnabled } from './portal-hosts';
import { mentorGrant, mentorKey } from './darkhan-mentors';
import { rolesFor, type Space } from './darkhan-access';
import { settingsKey, staffQuery, stock } from './darkhan-operations';
import { approvedEvent, approvedSchools, SCHOOL_LIMIT } from './os-enrollment';
import { TEAM_LIMIT } from './os-projects';
import { enrollmentEnabled } from './access-policy';
import { approvedEnrollmentPolicies } from './enrollment';
import { myTicket } from './os-live';
import { incomingInvites, myTeam, readProject } from './os-projects';
import { judgeWork, assignments } from './os-judging';
import { listTasks, myTasks, taskStaff } from './darkhan-tasks';
import { logoQueue, ownLogos } from './darkhan-sponsors';

const app = s.osApplications,
  t = s.osTeams,
  m = s.osTeamMembers,
  p = s.osProjects,
  g = s.osGuidance,
  r = s.osRequests;
const label = (name: string | null, key: string) => (display.safeParse(name).success ? name! : '№ ' + key.slice(0, 8));
async function directory(tx: Tx, actor: Actor, skill: string, max: number) {
  const entries = await tx
    .select({ id: t.id, name: t.name, skill: t.skill, n: count(m.userId) })
    .from(t)
    .leftJoin(m, eq(m.teamId, t.id))
    .where(and(eq(t.eventId, id), eq(t.recruiting, true), isNotNull(t.captainId)))
    .groupBy(t.id);
  const requests = await tx
    .select({ team: r.teamId })
    .from(r)
    .where(and(eq(r.eventId, id), eq(r.userId, actor.id)));
  return entries
    .filter((e) => e.n < max)
    .map((e) => ({ ...e, left: max - e.n, match: e.skill === skill, requested: requests.some((q) => q.team === e.id) }))
    .sort((a, b) => Number(b.match) - Number(a.match) || b.left - a.left || a.id.localeCompare(b.id));
}
async function teamInfo(tx: Tx, actor: Actor, skill: string, max: number) {
  const mine = await myTeam(tx, id, actor.id);
  const ticket = await myTicket(tx, actor, id, false);
  if (!mine)
    return {
      ticket,
      mine: null,
      teams: await directory(tx, actor, skill, max),
      invites: await incomingInvites(tx, actor, id),
    };
  const captain = mine.captainId === actor.id;
  const requests = captain
    ? await tx
        .select({ id: r.id, queue: app.queueNo })
        .from(r)
        .innerJoin(app, and(eq(app.userId, r.userId), eq(app.eventId, id)))
        .where(and(eq(r.teamId, mine.id), eq(app.status, 'accepted')))
    : [];
  const members = await tx
    .select({ queue: app.queueNo })
    .from(m)
    .innerJoin(app, and(eq(app.userId, m.userId), eq(app.eventId, id)))
    .where(eq(m.teamId, mine.id));
  const [guide] = await tx.select({ mentor: g.mentorId }).from(g).where(eq(g.teamId, mine.id));
  const mentor = guide ? (await staffQuery(tx, 'mentor')).find((a) => a.id === guide.mentor) : null;
  return {
    ticket,
    mine: {
      id: mine.id,
      name: mine.name,
      captain,
      requests,
      members,
      mentor: mentor ? label(mentor.name, mentor.id) : null,
      project: await readProject(tx, actor, id),
      stock: await stock(tx, mine.id),
    },
  };
}
async function people(tx: Tx, role: 'judge' | 'mentor') {
  return (await staffQuery(tx, role)).map((a) => ({ ...a, name: label(a.name, a.id) }));
}
async function badges(tx: Tx) {
  const active = new Set((await staffQuery(tx, 'mentor')).map((m) => m.id));
  const accounts = await tx
    .select({
      user: s.users.id,
      name: s.userProfiles.displayName,
      badge: s.osBadges.printName,
      size: s.osBadges.size,
      participant: app.queueNo,
      role: s.scopedRoleGrants.role,
    })
    .from(s.users)
    .leftJoin(s.userProfiles, eq(s.userProfiles.userId, s.users.id))
    .leftJoin(s.osBadges, and(eq(s.osBadges.userId, s.users.id), eq(s.osBadges.eventId, id)))
    .leftJoin(app, and(eq(app.userId, s.users.id), eq(app.eventId, id), eq(app.status, 'accepted')))
    .leftJoin(
      s.scopedRoleGrants,
      and(
        eq(s.scopedRoleGrants.userId, s.users.id),
        or(eq(s.scopedRoleGrants.eventId, id), eq(s.scopedRoleGrants.organizationId, 'hack-the-darkhan')),
      ),
    )
    .where(
      and(
        isNull(s.users.disabledAt),
        isNotNull(s.users.emailVerifiedAt),
        or(isNotNull(app.queueNo), isNotNull(s.scopedRoleGrants.id)),
      ),
    )
    .orderBy(s.users.id);
  const roles: Record<string, string> = {
    mentor: 'Ментор',
    organizer: 'Зохион байгуулагч',
    admin: 'Админ',
    judge: 'Шүүгч',
    volunteer: 'Ирц',
    sponsor: 'Түнш',
    moderator: 'Зохицуулагч',
  };
  const result = new Map<string, { name: string; size: string | null; roles: string[] }>();
  for (const row of accounts) {
    const record = result.get(row.user) ?? {
      name: row.badge ?? label(row.name, row.user),
      size: row.size,
      roles: row.participant ? ['Оролцогч'] : [],
    };
    if (
      (row.role !== 'mentor' || active.has(row.user)) &&
      row.role &&
      roles[row.role] &&
      !record.roles.includes(roles[row.role])
    )
      record.roles.push(roles[row.role]);
    if (record.roles.length) result.set(row.user, record);
  }
  return [...result.values()];
}
const briefings = (tx: Tx) =>
  tx
    .select({ body: s.osBriefings.body, id: s.osBriefings.id })
    .from(s.osBriefings)
    .where(eq(s.osBriefings.eventId, id))
    .orderBy(desc(s.osBriefings.createdAt));
async function operations(tx: Tx, capacity: number) {
  const teams = await tx
    .select({ id: t.id, name: t.name, skill: t.skill, mentor: g.mentorId, note: g.note, booth: p.booth, project: p.id, category: p.category })
    .from(t)
    .leftJoin(g, eq(g.teamId, t.id))
    .leftJoin(p, eq(p.teamId, t.id))
    .where(and(eq(t.eventId, id), isNotNull(t.captainId)))
    .orderBy(p.booth, t.id);
  const submissions = await tx
    .select({ id: s.osSubmissions.id, project: p.id, title: s.osSubmissions.snapshot })
    .from(s.osSubmissions)
    .innerJoin(p, eq(p.id, s.osSubmissions.projectId))
    .where(eq(p.eventId, id))
    .orderBy(desc(s.osSubmissions.revision));
  const mentors = await people(tx, 'mentor');
  const claims = await tx.select().from(s.osClaims).where(eq(s.osClaims.eventId, id));
  const load = new Map(mentors.map((a) => [a.id, teams.filter((b) => b.mentor === a.id).length]));
  const roster = teams.map((team) => {
    const priority = (a: (typeof mentors)[number]) =>
      2 * load.get(a.id)! - Number(!!team.skill && a.skills?.includes(team.skill) === true);
    const best = mentors.slice().sort((a, b) => priority(a) - priority(b) || a.id.localeCompare(b.id))[0];
    if (!team.mentor && best) load.set(best.id, load.get(best.id)! + 1);
    const sub = submissions.find((v) => v.project === team.project);
    return {
      ...team,
      suggestion: best?.id,
      submission: sub?.id,
      title: sub?.title.title,
      claims: claims.filter((c) => c.teamId === team.id).map((c) => c.kind),
    };
  });
  return {
    roster,
    mentors,
    judges: await people(tx, 'judge'),
    stock: await stock(tx),
    logos: await logoQueue(tx),
    tasks: await listTasks(tx),
    mentorApplicants: await tx
      .select({
        name: s.osBadges.printName,
        skills: s.osMentorIntake.expertise,
        bio: s.osMentorIntake.bio,
        seat: s.osMentorIntake.seat,
        full: s.osMentorIntake.full,
      })
      .from(s.osMentorIntake)
      .innerJoin(s.osBadges, and(eq(s.osBadges.eventId, id), eq(s.osBadges.userId, s.osMentorIntake.userId)))
      .where(eq(s.osMentorIntake.eventId, id)),
    badges: await badges(tx),
    briefings: await briefings(tx),
    schools: await schoolRoster(tx),
    limits: { schools: SCHOOL_LIMIT, teams: TEAM_LIMIT, mentorTeams: 2, seats: capacity },
    attendance: await attendance(tx),
    applications: await tx
      .select({ id: app.userId, queue: app.queueNo, adult: app.adult, status: app.status, answers: app.answers })
      .from(app)
      .where(eq(app.eventId, id))
      .orderBy(app.queueNo),
  };
}
async function schoolRoster(tx: Tx) {
  const list = await approvedSchools(tx, id);
  const counts = await tx
    .select({ key: app.schoolKey, status: app.status, n: count() })
    .from(app)
    .where(eq(app.eventId, id))
    .groupBy(app.schoolKey, app.status);
  const n = (key: string, status: string) => counts.find((c) => c.key === key && c.status === status)?.n ?? 0;
  return list.map((x) => ({ ...x, accepted: n(x.key, 'accepted'), waiting: n(x.key, 'submitted') + n(x.key, 'waitlist') }));
}
async function attendance(tx: Tx) {
  const [row] = await tx
    .select({ tickets: count(), in: count(s.osTickets.checkedInAt), out: count(s.osTickets.checkedOutAt) })
    .from(s.osTickets)
    .where(eq(s.osTickets.eventId, id));
  return { tickets: row.tickets, checkedIn: row.in, checkedOut: row.out, onSite: row.in - row.out };
}
/** Sponsor view: event-level totals only. No names, schools, contacts or per-team data. */
async function sponsorStats(tx: Tx) {
  const [admitted] = await tx.select({ n: count() }).from(app).where(and(eq(app.eventId, id), eq(app.status, 'accepted')));
  const [teams] = await tx.select({ n: count() }).from(t).where(and(eq(t.eventId, id), isNotNull(t.captainId)));
  const [schools] = await tx.select({ n: count() }).from(s.osSchools).where(eq(s.osSchools.eventId, id));
  const [projects] = await tx.select({ n: count() }).from(p).where(and(eq(p.eventId, id), isNotNull(p.booth)));
  return { admitted: admitted.n, teams: teams.n, schools: schools.n, booths: projects.n };
}
export async function desk(tx: Tx, actor: Actor, role: Space, roundId?: string, coach = false) {
  if (!(await rolesFor(tx, actor)).includes(role)) throw forbidden();
  const [cfg] = await tx.select().from(s.eventSettings).where(settingsKey);
  const live = cfg.lifecycle === 'EVENT_LIVE';
  const build = live && !cfg.submissionsLocked && (!cfg.submissionDeadline || cfg.submissionDeadline > new Date());
  const [badge] = await tx
    .select({
      discord: s.osBadges.discord,
      printName: s.osBadges.printName,
      size: s.osBadges.size,
      email: s.osBadges.sponsorEmail,
    })
    .from(s.osBadges)
    .where(and(eq(s.osBadges.eventId, id), eq(s.osBadges.userId, actor.id)));
  if (role === 'sponsor')
    return { role, badge, briefings: await briefings(tx), notice: '', stats: await sponsorStats(tx), logos: await ownLogos(tx, actor) } as const;
  const common = {
    badge,
    phase: cfg.lifecycle,
    live,
    build,
    submit: build && cfg.submissionsApproved,
    notice: cfg.stageMessage,
  };
  if (role === 'checkin') return { ...common, role, myTasks: await myTasks(tx, actor) } as const;
  if (role === 'app') {
    const [interest] = await tx.select().from(s.osMentorIntake).where(mentorKey(actor.id));
    const [application] = await tx
      .select({ queue: app.queueNo, status: app.status, skill: app.answers, version: app.policyVersion })
      .from(app)
      .where(and(eq(app.eventId, id), eq(app.userId, actor.id)));
    const [form] = await tx.select().from(s.osForms).where(eq(s.osForms.eventId, id));
    const open =
      !application &&
      form?.open &&
      cfg.lifecycle === 'REGISTRATION_OPEN' &&
      enrollmentEnabled() &&
      (await approvedEvent(tx, form.policyVersion));
    return {
      ...common,
      role,
      policies: await approvedEnrollmentPolicies(tx),
      interest,
      invited: mentorGrant(actor),
      afterApplication: portalRoutingEnabled() ? 'https://' + LOGIN_HOST + '/event' : '/event',
      coach,
      receipt: application ? { queue: application.queue, status: application.status } : null,
      form: open
        ? {
            revision: form.revision,
            policy: form.policy,
            policies: await approvedEnrollmentPolicies(tx),
            schools: (await approvedSchools(tx, id)).map((x) => x.name),
          }
        : null,
      team:
        application?.status === 'accepted' && (await approvedEvent(tx, application.version))
          ? await teamInfo(tx, actor, application.skill.skill, cfg.maxTeamSize)
          : null,
    } as const;
  }
  if (role === 'mentor') {
    const teams = await tx
      .select({ id: t.id, name: t.name, skill: t.skill, note: g.note, booth: p.booth })
      .from(g)
      .innerJoin(t, eq(t.id, g.teamId))
      .leftJoin(p, eq(p.teamId, t.id))
      .where(and(eq(g.eventId, id), eq(g.mentorId, actor.id)));
    const [profile] = await tx
      .select()
      .from(s.osMentors)
      .where(and(eq(s.osMentors.eventId, id), eq(s.osMentors.mentorId, actor.id)));
    return { ...common, role, teams, profile, myTasks: await myTasks(tx, actor) } as const;
  }
  const rounds = await tx
    .select({ id: s.osRounds.id, name: s.osRounds.name, state: s.osRounds.state, stage: s.osRounds.stage })
    .from(s.osRounds)
    .where(
      and(
        eq(s.osRounds.eventId, id),
        role === 'judge'
          ? inArray(
              s.osRounds.id,
              tx
                .select({ id: s.osAssignments.roundId })
                .from(s.osAssignments)
                .where(eq(s.osAssignments.judgeId, actor.id)),
            )
          : undefined,
      ),
    )
    .orderBy(desc(s.osRounds.createdAt));
  const round = rounds.find((r) => r.id === roundId) ?? rounds[0];
  if (role === 'judge')
    return {
      ...common,
      role,
      round,
      rounds,
      work: round ? await judgeWork(tx, actor, id, round.id) : [],
      myTasks: await myTasks(tx, actor),
    } as const;
  if (role === 'org')
    return {
      ...common,
      role,
      rounds,
      round,
      assignments: round ? await assignments(tx, actor, id, round.id) : [],
      ...(await operations(tx, cfg.capacity)),
      me: actor.id,
      taskStaff: await taskStaff(tx, actor),
    } as const;
  const approvals = await tx
    .select({ id: s.osStaffRoster.userId, role: s.osStaffRoster.role })
    .from(s.osStaffRoster)
    .where(eq(s.osStaffRoster.eventId, id));
  const accounts = await tx
    .select({ id: s.users.id, name: s.userProfiles.displayName })
    .from(s.users)
    .leftJoin(s.userProfiles, eq(s.users.id, s.userProfiles.userId))
    .where(and(isNull(s.users.disabledAt), isNotNull(s.users.emailVerifiedAt)))
    .orderBy(s.users.id);
  const grants = await tx
    .select({ user: s.scopedRoleGrants.userId, role: s.scopedRoleGrants.role })
    .from(s.scopedRoleGrants)
    .where(eq(s.scopedRoleGrants.eventId, id));
  return {
    ...common,
    role,
    rounds,
    round,
    accounts: accounts.map((a) => ({
      id: a.id,
      name: label(a.name, a.id),
      approved: approvals.filter((r) => r.id === a.id).map((r) => r.role),
      roles: grants.filter((g) => g.user === a.id).map((g) => g.role),
    })),
  } as const;
}
export type Desk = Awaited<ReturnType<typeof desk>>;
