// Role-scoped read model. Every screen renders from ONE object shaped like the client store's
// DemoState, but here it is built from PostgreSQL and filtered by what this user may see.
// Nothing outside the caller's scope is ever serialised (protection against IDOR / over-fetching).
import { asc, desc, eq, isNull, sql } from 'drizzle-orm';
import type { Applicant, Assignment, DemoState, EquipmentItem, Invite, JudgeProfile, Loan, LogEntry, LogKind, Project, Score, Team } from '@/lib/demo/types';
import { accountCreationEnabled, enrollmentEnabled, hosted } from './access-policy';
import { policyVersion as currentPolicyVersion } from './enrollment';
import { hasRole, type SessionUser } from './auth/session';
import { EVENT_ID, getDb, schema } from './db/client';
import type { Lifecycle, Role } from './db/schema';

const hm = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Ulaanbaatar' });
export const fmtTime = (d: Date | null | undefined) => (d ? hm.format(d) : null);

export interface LiveExtra {
  lifecycle: Lifecycle;
  capacity: number;
  merchTotal: number;
  submissionDeadline: string | null;
  /** Sign-in options and whether this server can deliver email at all. */
  auth: { google: boolean; email: boolean };
  applicationsOpen: boolean;
  signupOpen: boolean;
  guideEnabled?: boolean;
  notifications?: { id: string; message: string; read: boolean }[];
  support?: { id: string; kind: 'help' | 'mentor' | 'equipment'; message: string; answer: string | null; resolved: boolean }[];
  supportDesk?: LiveExtra['support'];
  trackSeats: { id: string; capacity: number; used: number }[];
  me: null | {
    applicationStatus: string | null;
    guardianRequired: boolean;
    guardianVerified: boolean;
    guardianRecorded: boolean;
    emailVerified: boolean;
  };
  announcements: { id: string; title: string; body: string; audience: string; at: string }[];
  /** Organizer/admin only. */
  users?: { id: string; email: string; displayName: string; roles: Role[]; isFixture: boolean; verified: boolean; disabled: boolean }[];
  /** Organizer only: guardian-consent state per application id. */
  consent?: Record<string, { guardian: boolean; verified: boolean; guardianName: string; guardianContact: string }>;
  fixtureCount?: number;
}

export async function getSettings() {
  const db = await getDb();
  const [s] = await db.select().from(schema.eventSettings).where(eq(schema.eventSettings.eventId, EVENT_ID));
  return s;
}

export const submissionsClosed = (s: { submissionsLocked: boolean; submissionDeadline: Date | null }) =>
  s.submissionsLocked || (!!s.submissionDeadline && s.submissionDeadline.getTime() <= Date.now());

const DESK_KINDS = ['checkin', 'duplicate', 'invalid', 'checkout', 'merch', 'meal', 'loan', 'return'];

export async function buildView(user: SessionUser | null): Promise<{ state: DemoState; extra: LiveExtra }> {
  const db = await getDb();
  const s = schema;
  const settings = await getSettings();
  const isOrg = !!user && hasRole(user, 'organizer');
  const isCrew = !!user && hasRole(user, 'crew', 'organizer');
  const isJudge = !!user && user.roles.includes('judge');

  const [apps, members, teamRows, inviteRows, tickets, merch, meals, projectRows, assets, asgRows, conflicts, scoreRows, judgeRoleRows, eq_, loanRows, announcements, merchInv] = await Promise.all([
    db
      .select({ a: s.applications, name: s.userProfiles.displayName })
      .from(s.applications)
      .leftJoin(s.userProfiles, eq(s.userProfiles.userId, s.applications.userId))
      .where(eq(s.applications.eventId, EVENT_ID))
      .orderBy(asc(s.applications.createdAt)),
    db.select().from(s.teamMemberships).where(isNull(s.teamMemberships.leftAt)).orderBy(asc(s.teamMemberships.joinedAt)),
    db.select().from(s.teams).where(eq(s.teams.eventId, EVENT_ID)).orderBy(asc(s.teams.createdAt)),
    db.select().from(s.teamInvitations).orderBy(asc(s.teamInvitations.createdAt)),
    db.select().from(s.participantTickets),
    db.select().from(s.merchandiseDistributions),
    db.select().from(s.mealDistributions),
    db.select().from(s.projects).orderBy(asc(s.projects.createdAt)),
    db.select().from(s.submissionAssets).orderBy(asc(s.submissionAssets.createdAt)),
    db.select().from(s.judgeAssignments).orderBy(asc(s.judgeAssignments.createdAt)),
    db.select().from(s.judgeConflicts),
    db.select().from(s.judgeScores),
    db
      .select({ id: s.userRoles.userId, name: s.userProfiles.displayName })
      .from(s.userRoles)
      .leftJoin(s.userProfiles, eq(s.userProfiles.userId, s.userRoles.userId))
      .where(eq(s.userRoles.role, 'judge')),
    db.select().from(s.equipment).where(eq(s.equipment.eventId, EVENT_ID)),
    db.select().from(s.equipmentLoans).orderBy(desc(s.equipmentLoans.outAt)),
    db.select().from(s.announcements).where(eq(s.announcements.eventId, EVENT_ID)).orderBy(desc(s.announcements.publishedAt)).limit(20),
    db.select().from(s.merchandiseInventory).where(eq(s.merchandiseInventory.id, 'kit')),
  ]);

  const live = apps.filter((x) => x.a.status !== 'withdrawn');
  const teamOfApp = new Map(members.map((m) => [m.applicationId, m.teamId]));
  const ticketOfApp = new Map(tickets.map((t) => [t.applicationId, t]));
  const merchSet = new Set(merch.map((m) => m.applicationId));
  const mealSet = new Set(meals.map((m) => `${m.applicationId}:${m.meal}`));

  const myApp = user ? live.find((x) => x.a.userId === user.id)?.a ?? null : null;
  const myTeamId = myApp ? teamOfApp.get(myApp.id) ?? null : null;
  const isBuilder = myApp?.status === 'accepted';

  // ── who may this user see? ──
  const visible = new Set<string>(); // application ids with profile fields
  const withOps = new Set<string>(); // application ids whose ticket / check-in data may be shown
  if (isOrg) live.forEach((x) => (visible.add(x.a.id), withOps.add(x.a.id)));
  if (isCrew) live.filter((x) => x.a.status === 'accepted').forEach((x) => (visible.add(x.a.id), withOps.add(x.a.id)));
  if (myApp) {
    visible.add(myApp.id);
    withOps.add(myApp.id);
  }
  if (isBuilder && myApp) {
    for (const m of members) if (m.teamId === myTeamId) visible.add(m.applicationId);
    for (const i of inviteRows) if (i.teamId === myTeamId && i.status !== 'withdrawn') visible.add(i.applicationId);
    // Teammate discovery: only people who opted in, in the SAME age band, without a team.
    for (const x of live) if (x.a.status === 'accepted' && x.a.openToTeam && x.a.ageBand === myApp.ageBand && !teamOfApp.has(x.a.id)) visible.add(x.a.id);
  }

  const applicants: Applicant[] = live
    .filter((x) => visible.has(x.a.id))
    .map(({ a, name }) => {
      const t = withOps.has(a.id) ? ticketOfApp.get(a.id) : undefined;
      return {
        id: a.id,
        displayName: name ?? '—',
        ageBand: a.ageBand as Applicant['ageBand'],
        experience: a.experience as Applicant['experience'],
        skills: a.skills as Applicant['skills'],
        category: a.trackId as Applicant['category'],
        affiliation: a.affiliation as Applicant['affiliation'],
        teamPreference: a.teamPreference as Applicant['teamPreference'],
        openToTeam: a.openToTeam,
        status: a.status as Applicant['status'],
        ticketToken: t?.token ?? '',
        teamId: teamOfApp.get(a.id) ?? null,
        consentExample: true,
        origin: a.id === myApp?.id ? 'session' : 'seed',
        checkIn: {
          checkedInAt: fmtTime(t?.checkedInAt),
          checkedOutAt: fmtTime(t?.checkedOutAt),
          merch: withOps.has(a.id) && merchSet.has(a.id),
          lunch: withOps.has(a.id) && mealSet.has(`${a.id}:lunch`),
          dinner: withOps.has(a.id) && mealSet.has(`${a.id}:dinner`),
        },
      };
    });

  // ── projects, judging ──
  const published = settings.resultsPublished;
  const myAssignments = asgRows.filter((a) => isJudge && a.judgeId === user!.id);
  const activeAssignments = myAssignments.filter((assignment) => assignment.status === 'open' && !conflicts.some((conflict) => conflict.assignmentId === assignment.id));
  const privateProject = (project: (typeof projectRows)[number]) =>
    isOrg || project.teamId === myTeamId || (project.status === 'submitted' && activeAssignments.some((a) => a.projectId === project.id));
  const publicProject = (project: (typeof projectRows)[number]) =>
    project.status === 'submitted' && project.expoConsent && project.expoApproved;
  const assetsByProject = new Map<string, { id: string; name: string }[]>();
  for (const asset of assets) {
    const files = assetsByProject.get(asset.projectId) ?? [];
    files.push({ id: asset.id, name: asset.fileName });
    assetsByProject.set(asset.projectId, files);
  }
  const projects: Project[] = projectRows.filter((p) => privateProject(p) || publicProject(p)).map((p) => {
    const internal = privateProject(p);
    const files = internal ? assetsByProject.get(p.id) ?? [] : [];
    return {
      id: p.id, teamId: p.teamId, status: p.status, title: p.title,
      category: p.trackId as Project['category'], kind: p.kind, problem: p.problem, solution: p.solution,
      evidence: internal ? p.evidence : '', repoUrl: internal ? p.repoUrl : '', demoUrl: internal ? p.demoUrl : '',
      mockFiles: files.map((asset) => asset.name), privateFiles: files,
      aiUse: internal ? p.aiUse : 'none', aiDetail: internal ? p.aiDetail : '',
      priorWork: internal && p.priorWork, priorWorkDetail: internal ? p.priorWorkDetail : '',
      expoConsent: internal && p.expoConsent, expoApproved: internal && p.expoApproved, publicProject: publicProject(p),
      innovation: internal ? p.innovation : '', videoUrl: internal ? p.videoUrl : '', aiReviewConsent: internal && p.aiReviewConsent,
      updatedAt: fmtTime(p.updatedAt) ?? '', submittedAt: fmtTime(p.submittedAt),
      origin: myTeamId && p.teamId === myTeamId ? 'session' : 'seed',
    };
  });
  const projectIds = new Set(projects.filter((p) => p.publicProject).map((p) => p.id));

  const conflictOf = new Map(conflicts.map((c) => [c.assignmentId, c.reason]));
  const asgVisible = asgRows.filter((a) => isOrg || (isJudge && a.judgeId === user!.id));
  const assignments: Assignment[] = asgVisible.map((a) => ({ id: `${a.projectId}:${a.judgeId}`, projectId: a.projectId, judgeId: a.judgeId, conflict: conflictOf.get(a.id) ?? null, status: a.status }));
  const asgById = new Map(asgRows.map((a) => [a.id, a]));
  const scores: Score[] = [];
  let anon = 0;
  for (const sc of scoreRows) {
    const a = asgById.get(sc.assignmentId);
    if (!a) continue;
    const own = isOrg || (isJudge && a.judgeId === user!.id);
    // After publication everyone may see LOCKED totals (to compute averages) — never notes or who scored.
    if (!own && !(published && sc.status === 'locked' && projectIds.has(a.projectId))) continue;
    const judgeId = own ? a.judgeId : `judge-${++anon}`;
    scores.push({
      id: `${a.projectId}:${judgeId}`,
      projectId: a.projectId,
      judgeId,
      criteria: { prototype: sc.prototype, innovation: sc.innovation, value: sc.value, feasibility: sc.feasibility, demo: sc.demo },
      note: own ? sc.note : '',
      status: sc.status,
      lockedAt: fmtTime(sc.lockedAt),
    });
  }
  const judges: JudgeProfile[] = judgeRoleRows.filter((j) => isOrg || j.id === user?.id).map((j) => ({ id: j.id, name: j.name ?? '—', focus: '' }));

  // ── teams & invites ──
  const invitedTeamIds = new Set(inviteRows.filter((i) => myApp && i.applicationId === myApp.id && i.status === 'pending').map((i) => i.teamId));
  const projectTeamIds = new Set(projects.map((p) => p.teamId));
  const teams: Team[] = teamRows
    .filter((t) => isOrg || isCrew || t.id === myTeamId || invitedTeamIds.has(t.id) || projectTeamIds.has(t.id))
    .map((t) => {
      const full = isOrg || isCrew || t.id === myTeamId;
      const ids = members.filter((m) => m.teamId === t.id).map((m) => m.applicationId);
      // Outsiders only learn the team's size, never who is in it.
      return { id: t.id, name: t.name, category: t.trackId as Team['category'], ageBand: t.ageBand as Team['ageBand'], memberIds: full ? ids : ids.map((_, i) => `member-${i}`), origin: t.id === myTeamId ? 'session' : 'seed' };
    });
  const invites: Invite[] = inviteRows
    .filter((i) => isOrg || (myTeamId && i.teamId === myTeamId) || (myApp && i.applicationId === myApp.id))
    .map((i) => ({ id: i.id, teamId: i.teamId, applicantId: i.applicationId, status: i.status }));

  // ── operations ──
  const equipment: EquipmentItem[] = isCrew ? eq_.map((e) => ({ id: e.id, name: { mn: e.nameMn, en: e.nameEn }, total: e.total, outOfService: e.outOfService, supervised: e.supervised, note: { mn: e.noteMn, en: e.noteEn } })) : [];
  const loans: Loan[] = isCrew
    ? loanRows.map((x) => ({ id: x.id, itemId: x.equipmentId, teamId: x.teamId, outAt: fmtTime(x.outAt) ?? '', conditionOut: 'good', returnedAt: fmtTime(x.returnedAt), conditionIn: x.conditionIn }))
    : [];

  let log: LogEntry[] = [];
  if (isCrew) {
    const rows = await db.select().from(s.auditLogs).orderBy(desc(s.auditLogs.createdAt)).limit(80);
    log = rows
      .filter((r) => isOrg || DESK_KINDS.includes(r.kind))
      .slice(0, 60)
      .map((r) => ({ id: r.id, at: fmtTime(r.createdAt) ?? '', kind: r.kind as LogKind, message: { mn: r.messageMn, en: r.messageEn } }));
  }

  const dismissed = user ? (await db.select().from(s.dismissedSuggestions).where(eq(s.dismissedSuggestions.userId, user.id))).map((d) => d.applicationId) : [];

  const state: DemoState = {
    version: 0,
    currentApplicantId: myApp?.id ?? null,
    currentJudgeId: isJudge ? user!.id : (judges[0]?.id ?? ''),
    applicants,
    teams,
    invites,
    dismissedSuggestions: dismissed,
    projects,
    judges,
    assignments,
    scores,
    equipment,
    loans,
    log,
    submissionsLocked: submissionsClosed(settings),
    resultsPublished: settings.resultsPublished,
    tour: { active: false, step: 0 },
    seq: 0,
  };

  // ── extra live-only context ──
  const lifecycle = settings.lifecycle;
  const { googleEnabled } = await import('./auth/google');
  const { emailTransport } = await import('./email');
  const extra: LiveExtra = {
    lifecycle,
    capacity: settings.capacity,
    merchTotal: merchInv[0]?.total ?? 0,
    submissionDeadline: settings.submissionDeadline?.toISOString() ?? null,
    auth: { google: googleEnabled(), email: emailTransport() !== 'none' },
    signupOpen: accountCreationEnabled(),
    guideEnabled: isOrg ? settings.guideEnabled : undefined,
    applicationsOpen: enrollmentEnabled() && (lifecycle === 'REGISTRATION_OPEN' || (!hosted() && process.env.HTD_ENROLLMENT === 'local-test' && lifecycle === 'INTERNAL_TESTING')),
    trackSeats: (await db.select().from(s.tracks).where(eq(s.tracks.eventId, EVENT_ID))).map((track) => ({
      id: track.id, capacity: track.proposedSeats, used: live.filter(({ a }) => a.trackId === track.id && a.status === 'accepted').length,
    })),
    me: null,
    announcements: announcements
      .filter((a) => a.audience === 'all' || isOrg || (a.audience === 'builders' && isBuilder) || (a.audience === 'crew' && isCrew) || (a.audience === 'judges' && isJudge))
      .map((a) => ({ id: a.id, title: a.title, body: a.body, audience: a.audience, at: fmtTime(a.publishedAt) ?? '' })),
  };
  if (user) {
    const [notices, support, supportDesk] = await Promise.all([
      db.select().from(s.notifications).where(eq(s.notifications.userId, user.id)).orderBy(desc(s.notifications.createdAt)).limit(15),
      db.select().from(s.supportRequests).where(eq(s.supportRequests.userId, user.id)).orderBy(sql`${s.supportRequests.resolvedAt} asc nulls first`, desc(s.supportRequests.createdAt)).limit(100),
      isCrew ? db.select().from(s.supportRequests).orderBy(desc(s.supportRequests.createdAt)).limit(100) : [],
    ]);
    extra.notifications = notices.map((row) => ({ id: row.id, message: row.messageMn, read: !!row.readAt }));
    const mapSupport = (row: typeof s.supportRequests.$inferSelect) => ({ id: row.id, kind: row.kind, message: row.message, answer: row.answer, resolved: !!row.resolvedAt });
    extra.support = support.map(mapSupport);
    if (isCrew) extra.supportDesk = supportDesk.map(mapSupport);
    const consents = myApp || isOrg ? await db.select().from(s.consentRecords).where(eq(s.consentRecords.kind, 'guardian')) : [];
    const policyVersion = currentPolicyVersion();
    const mine = myApp ? consents.find((c) => c.applicationId === myApp.id && c.policyVersion === policyVersion) : undefined;
    extra.me = {
      applicationStatus: myApp?.status ?? null,
      guardianRequired: !!myApp && myApp.ageBand !== 'Open',
      guardianVerified: !!mine?.verifiedAt,
      guardianRecorded: !!mine,
      emailVerified: user.emailVerified,
    };
    if (isOrg) {
      extra.consent = Object.fromEntries(consents.filter((c) => c.applicationId && c.policyVersion === policyVersion).map((c) => [c.applicationId!, { guardian: true, verified: !!c.verifiedAt, guardianName: c.guardianName ?? '', guardianContact: c.guardianContact ?? '' }]));
      const us = await db
        .select({ id: s.users.id, email: s.users.email, v: s.users.emailVerifiedAt, d: s.users.disabledAt, f: s.users.isFixture, name: s.userProfiles.displayName })
        .from(s.users)
        .leftJoin(s.userProfiles, eq(s.userProfiles.userId, s.users.id))
        .orderBy(asc(s.users.createdAt));
      const rs = await db.select().from(s.userRoles);
      extra.users = us.map((u) => ({ id: u.id, email: u.email, displayName: u.name ?? '—', roles: rs.filter((r) => r.userId === u.id).map((r) => r.role), isFixture: u.f, verified: !!u.v, disabled: !!u.d }));
      extra.fixtureCount = us.filter((u) => u.f).length;
    }
  }
  return { state, extra };
}
