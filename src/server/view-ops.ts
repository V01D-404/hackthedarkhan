// Role-scoped read models for event operations. Same rule as view.ts: nothing outside the caller's scope is
// serialised. Restricted participant data (health, dietary, emergency, minor arrangements) is only returned
// to organizers and to crew holding the specific duty, and only the fields that duty needs.
import { DARKHAN,operation } from '@/lib/darkhan';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { aiConfigured, aiUsageToday, MODEL } from './ai';
import { RUBRIC_VERSION } from './ai-review';
import { hasRole, type SessionUser } from './auth/session';
import { EVENT_ID, getDb, schema as s } from './db/client';
import { policyVersion } from './enrollment';
import { fmtTime } from './view';

type Db = Awaited<ReturnType<typeof getDb>>;
const rows = <T>(r: unknown) => (r as { rows: T[] }).rows;

async function settings(db: Db) {
  const [st] = await db.select().from(s.eventSettings).where(eq(s.eventSettings.eventId, EVENT_ID));
  return st;
}

async function awardsView(db: Db) {
  return rows<{ kind: string; track: string; title: string; team: string }>(await db.execute(sql`
    select w.kind, w.track_id as track, p.title, t.name as team from awards w join projects p on p.id = w.project_id join teams t on t.id = p.team_id
    where w.event_id = ${EVENT_ID} order by w.kind desc, w.track_id`));
}

/** Anyone, signed in or not. */
export async function publicOps() {
  const db = await getDb();
  const st = await settings(db);
  const [schedule, sponsors, qa, ann, tracks] = await Promise.all([
    db.select().from(s.scheduleItems).where(eq(s.scheduleItems.eventId, EVENT_ID)).orderBy(asc(s.scheduleItems.position), asc(s.scheduleItems.startsAt)),
    db.select({ name: s.sponsors.name, tier: s.sponsors.tier, website: s.sponsors.website }).from(s.sponsors).where(and(eq(s.sponsors.status, 'approved'), eq(s.sponsors.publicVisible, true))),
    db.select({ id: s.qaPosts.id, question: s.qaPosts.question, answer: s.qaPosts.answer }).from(s.qaPosts).where(eq(s.qaPosts.status, 'approved')).orderBy(desc(s.qaPosts.createdAt)).limit(50),
    db.select().from(s.announcements).where(and(eq(s.announcements.eventId, EVENT_ID), eq(s.announcements.audience, 'all'))).orderBy(desc(s.announcements.publishedAt)).limit(5),
    db.select().from(s.tracks).where(eq(s.tracks.eventId, EVENT_ID)).orderBy(asc(s.tracks.position)),
  ]);
  return {
    facts: { venueName: st.venueName, venueConfirmed: st.venueConfirmed, eventDate: st.eventDate, dateConfirmed: st.dateConfirmed, lifecycle: st.lifecycle, capacity: st.capacity },
    tracks: tracks.filter((track) => !track.archived).map((t) => ({ id: t.id, name: t.name, nameEn: t.nameEn || t.name, seats: t.proposedSeats })),
    stage: { message: st.stageMessage, countdownTo: st.countdownTo?.toISOString() ?? null, announcements: ann.map((a) => ({ id: a.id, title: a.title, body: a.body, at: fmtTime(a.publishedAt) })) },
    schedulePublished: st.schedulePublished,
    schedule: (st.schedulePublished ? schedule : []).map((x) => ({ id: x.id, startsAt: x.startsAt, titleMn: x.titleMn, titleEn: x.titleEn })),
    logos:(await db.select({details:s.osLogos.details}).from(s.osLogos).where(eq(s.osLogos.eventId,DARKHAN))).flatMap(({details})=>{
      const result=operation.safeParse(details);
      return result.success&&result.data.action==='logo'&&result.data.approved?[result.data]:[];
    }).sort((a,b)=>a.position-b.position),
    sponsors,
    qa,
    results: st.resultsPublished ? await awardsView(db) : [],
  };
}

/** The signed-in participant's own context. */
export async function meOps(user: SessionUser) {
  const db = await getDb();
  const st = await settings(db);
  const [app] = await db.select().from(s.applications).where(and(eq(s.applications.eventId, EVENT_ID), eq(s.applications.userId, user.id)));
  const base = {
    links: { teams: '', discord: '' },
    questions: await db.select({ id: s.qaPosts.id, question: s.qaPosts.question, answer: s.qaPosts.answer, status: s.qaPosts.status }).from(s.qaPosts).where(eq(s.qaPosts.authorId, user.id)).orderBy(desc(s.qaPosts.createdAt)).limit(10),
    dataRequests: await db.select({ id: s.dataRequests.id, kind: s.dataRequests.kind, status: s.dataRequests.status, resolution: s.dataRequests.resolution }).from(s.dataRequests).where(eq(s.dataRequests.userId, user.id)).orderBy(desc(s.dataRequests.createdAt)).limit(10),
    mfa: user.mfa,
  };
  if (!app) return { ...base, application: null };
  const [ticket] = await db.select().from(s.participantTickets).where(eq(s.participantTickets.applicationId, app.id));
  const [guardian] = await db.select().from(s.consentRecords).where(and(eq(s.consentRecords.applicationId, app.id), eq(s.consentRecords.kind, 'guardian'), eq(s.consentRecords.policyVersion, policyVersion())));
  const [membership] = rows<{ team_id: string; name: string; join_code: string | null; table_label: string | null; formed_by: string }>(await db.execute(sql`
    select t.id as team_id, t.name, t.join_code, v.label as table_label, t.formed_by from team_memberships m join teams t on t.id = m.team_id
    left join venue_tables v on v.id = t.table_id where m.application_id = ${app.id} and m.left_at is null`));
  // Current suggestion: only members of that suggestion see each other, by display name and skills.
  const [proposal] = rows<{ id: string; member_ids: string[]; rationale_mn: string; rationale_en: string; score: number }>(await db.execute(sql`
    select p.id, p.member_ids, p.rationale_mn, p.rationale_en, p.score from matching_proposals p join matching_sessions ms on ms.id = p.session_id
    where ms.status = 'proposed' and p.status = 'pending' and p.member_ids ? ${app.id} limit 1`));
  let suggestion = null;
  if (proposal) {
    const members = rows<{ id: string; name: string; skills: string[]; experience: string }>(await db.execute(sql`
      select a.id, coalesce(up.display_name, '—') as name, a.skills, a.experience from applications a left join user_profiles up on up.user_id = a.user_id
      where a.id in (select jsonb_array_elements_text(${JSON.stringify(proposal.member_ids)}::jsonb))`));
    const responses = await db.select().from(s.matchingResponses).where(eq(s.matchingResponses.proposalId, proposal.id));
    suggestion = {
      id: proposal.id, score: proposal.score, rationaleMn: proposal.rationale_mn, rationaleEn: proposal.rationale_en,
      members: members.map((m) => ({ name: m.name.split(/\s+/)[0], skills: m.skills, experience: m.experience, me: m.id === app.id, answer: responses.find((r) => r.applicationId === m.id)?.response ?? null })),
    };
  }
  const certificates = await db.select({ code: s.certificates.code, kind: s.certificates.kind, projectTitle: s.certificates.projectTitle, revoked: s.certificates.revokedAt }).from(s.certificates).where(eq(s.certificates.applicationId, app.id));
  const accepted = app.status === 'accepted';
  return {
    ...base,
    // Teams for registered builders; Discord only for older cohorts (platform age rules) and only if configured.
    links: { teams: accepted ? st.teamsUrl : '', discord: accepted && app.ageBand !== 'Junior' ? st.discordUrl : '' },
    application: {
      status: app.status, ageBand: app.ageBand, track: app.trackId, education: app.education, organization: app.organization,
      tshirtSize: app.tshirtSize, foodPreference: app.foodPreference, eventDayMatching: app.eventDayMatching, matchOptIn: app.matchOptIn,
      mediaConsent: app.mediaConsent, expoPermission: app.expoPermission, interests: app.interests,
    },
    guardian: guardian ? { email: guardian.guardianEmail ? guardian.guardianEmail.replace(/^(.).*(@.*)$/, '$1•••$2') : '', confirmed: !!guardian.confirmedAt, verified: !!guardian.verifiedAt, withdrawn: !!guardian.withdrawnAt } : null,
    checkedIn: !!ticket?.checkedInAt && !ticket?.checkedOutAt,
    team: membership ? { id: membership.team_id, name: membership.name, joinCode: membership.join_code, table: membership.table_label, formedBy: membership.formed_by } : null,
    suggestion,
    certificates: st.resultsPublished ? certificates.filter((c) => !c.revoked).map((c) => ({ code: c.code, kind: c.kind, projectTitle: c.projectTitle })) : [],
  };
}

/** Judges: AI reviews and own evidence checklists for the projects they may score. */
export async function judgeOps(user: SessionUser) {
  const db = await getDb();
  const st = await settings(db);
  const isOrg = hasRole(user, 'organizer');
  const assigned = rows<{ project_id: string; revision: number; kind: string; consent: boolean; repo: string; evidence: Record<string, boolean> | null }>(await db.execute(sql`
    select a.project_id, p.revision, p.kind, p.ai_review_consent as consent, p.repo_url as repo, sc.evidence
    from judge_assignments a join projects p on p.id = a.project_id left join judge_scores sc on sc.assignment_id = a.id
    where p.status = 'submitted' and ${isOrg ? sql`true` : sql`a.judge_id = ${user.id} and a.status = 'open' and not exists (select 1 from judge_conflicts c where c.assignment_id = a.id)`}`));
  const ids = [...new Set(assigned.map((a) => a.project_id))];
  const reviews = ids.length ? await db.select().from(s.aiReviews).where(sql`${s.aiReviews.projectId} in (select jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb))`).orderBy(desc(s.aiReviews.createdAt)) : [];
  return {
    aiAvailable: st.aiReviewEnabled && aiConfigured(),
    model: MODEL.review,
    rubricVersion: RUBRIC_VERSION,
    projects: ids.map((id) => {
      const a = assigned.find((x) => x.project_id === id)!;
      const r = reviews.find((x) => x.projectId === id && x.revision === a.revision);
      return {
        projectId: id, kind: a.kind, aiConsent: a.consent, hasRepo: /^https:\/\/github\.com\//.test(a.repo),
        evidence: isOrg ? {} : (assigned.find((x) => x.project_id === id)?.evidence ?? {}),
        review: r ? { id: r.id, status: r.status, result: r.result, files: r.inputFiles, error: r.error, verified: !!r.verifiedAt, verifierNote: r.verifierNote, model: r.model, at: fmtTime(r.createdAt) } : null,
      };
    }),
  };
}

/** Crew: only what each duty needs. */
export async function crewOps(user: SessionUser) {
  const db = await getDb();
  const isOrg = hasRole(user, 'organizer');
  const duties = isOrg ? ['checkin', 'food', 'merch', 'equipment', 'safety', 'mentor', 'stage', 'finance'] : (await db.select().from(s.userDuties).where(eq(s.userDuties.userId, user.id))).map((d) => d.duty);
  const has = (d: string) => duties.includes(d);
  const out: Record<string, unknown> = { duties };
  if (has('food') || has('safety')) {
    out.meals = rows<{ pref: string; n: number }>(await db.execute(sql`select food_preference as pref, count(*)::int as n from applications where event_id = ${EVENT_ID} and status = 'accepted' group by 1 order by 1`));
    out.allergies = rows<{ name: string; allergies: string; dietary: string }>(await db.execute(sql`
      select coalesce(up.display_name, '—') as name, ps.allergies, ps.dietary from participant_sensitive ps join applications a on a.id = ps.application_id
      left join user_profiles up on up.user_id = a.user_id where a.status = 'accepted' and (ps.allergies <> '' or ps.dietary <> '') order by 1`));
  }
  if (has('merch')) {
    out.sizes = rows<{ size: string; n: number }>(await db.execute(sql`select tshirt_size as size, count(*)::int as n from applications where event_id = ${EVENT_ID} and status = 'accepted' group by 1 order by 1`));
    out.stock = rows<{ id: string; name: string; total: number; given: number }>(await db.execute(sql`select i.id, i.name, i.total, (select count(*)::int from merchandise_distributions d where d.item_id = i.id) as given from merchandise_inventory i order by i.id`));
    out.merchGiven = rows<{ item: string; app: string }>(await db.execute(sql`select item_id as item, application_id as app from merchandise_distributions`));
  }
  if (has('safety')) {
    out.incidents = (await db.select().from(s.incidents).orderBy(desc(s.incidents.createdAt)).limit(100)).map((i) => ({ id: i.id, severity: i.severity, category: i.category, summary: i.summary, detail: i.detail, status: i.status, resolution: i.resolution, at: fmtTime(i.createdAt) }));
    out.emergency = rows<{ name: string; band: string; contact: string; phone: string; relation: string; arrangement: string; checkedIn: boolean }>(await db.execute(sql`
      select coalesce(up.display_name, '—') as name, a.age_band as band, ps.emergency_name as contact, ps.emergency_phone as phone, ps.emergency_relation as relation, ps.minor_arrangement as arrangement,
             (t.checked_in_at is not null and t.checked_out_at is null) as "checkedIn"
      from participant_sensitive ps join applications a on a.id = ps.application_id left join user_profiles up on up.user_id = a.user_id
      left join participant_tickets t on t.application_id = a.id where a.status = 'accepted' order by 1`));
  }
  if (has('checkin') || has('safety')) {
    // Minor handover plans only (no other restricted fields) for the check-out desk.
    out.handover = rows<{ id: string; name: string; band: string; arrangement: string }>(await db.execute(sql`
      select a.id, coalesce(up.display_name, '—') as name, a.age_band as band, coalesce(ps.minor_arrangement, '') as arrangement from applications a
      left join participant_sensitive ps on ps.application_id = a.id left join user_profiles up on up.user_id = a.user_id
      where a.status = 'accepted' and a.age_band <> 'Open'`));
    out.tables = rows<{ id: string; label: string; zone: string; seats: number; team: string | null; teamId: string | null }>(await db.execute(sql`
      select v.id, v.label, v.zone, v.seats, t.name as team, t.id as "teamId" from venue_tables v left join teams t on t.table_id = v.id where v.event_id = ${EVENT_ID} order by v.label`));
  }
  return out;
}

/** Organizer control center. Administrators additionally see invitations. */
export async function organizerOps(user: SessionUser) {
  const db = await getDb();
  const st = await settings(db);
  const isAdmin = user.roles.includes('admin');
  const stat = async (col: string) => rows<{ k: string; n: number }>(await db.execute(sql.raw(`select coalesce(nullif(${col}, ''), '—') as k, count(*)::int as n from applications where event_id = '${EVENT_ID}' and status <> 'withdrawn' group by 1 order by 2 desc limit 40`)));
  const [schools, sponsors, deliverables, budget, expenses, funding, incidents, qa, reports, requests, policies, duties, tables, schedule, certs, merch] = await Promise.all([
    db.select().from(s.schoolInvitations).orderBy(asc(s.schoolInvitations.name)),
    db.select().from(s.sponsors).orderBy(asc(s.sponsors.name)),
    db.select().from(s.sponsorDeliverables),
    db.select().from(s.budgetLines).orderBy(asc(s.budgetLines.department)),
    db.select().from(s.expenses).orderBy(desc(s.expenses.createdAt)),
    db.select().from(s.funding).orderBy(desc(s.funding.createdAt)),
    db.select().from(s.incidents).orderBy(desc(s.incidents.createdAt)).limit(100),
    db.select().from(s.qaPosts).orderBy(desc(s.qaPosts.createdAt)).limit(100),
    db.select().from(s.contentReports).where(eq(s.contentReports.status, 'open')),
    db.select().from(s.dataRequests).orderBy(desc(s.dataRequests.createdAt)).limit(100),
    db.select().from(s.eventPolicies).orderBy(asc(s.eventPolicies.kind), desc(s.eventPolicies.createdAt)),
    db.select().from(s.userDuties),
    db.select().from(s.venueTables).orderBy(asc(s.venueTables.label)),
    db.select().from(s.scheduleItems).orderBy(asc(s.scheduleItems.position), asc(s.scheduleItems.startsAt)),
    db.select().from(s.certificates).orderBy(desc(s.certificates.createdAt)).limit(400),
    rows<{ id: string; name: string; total: number; given: number }>(await db.execute(sql`select i.id, i.name, i.total, (select count(*)::int from merchandise_distributions d where d.item_id = i.id) as given from merchandise_inventory i order by i.id`)),
  ]);
  const tableTeams = rows<{ id: string; team: string | null }>(await db.execute(sql`select v.id, t.name as team from venue_tables v left join teams t on t.table_id = v.id`));
  // Team formation: latest session with proposals, the current pool and who is left over.
  const [session] = await db.select().from(s.matchingSessions).orderBy(desc(s.matchingSessions.createdAt)).limit(1);
  const proposals = session ? await db.select().from(s.matchingProposals).where(eq(s.matchingProposals.sessionId, session.id)) : [];
  const responses = proposals.length ? await db.select().from(s.matchingResponses).where(sql`${s.matchingResponses.proposalId} in (select jsonb_array_elements_text(${JSON.stringify(proposals.map((p) => p.id))}::jsonb))`) : [];
  const people = rows<{ id: string; name: string; track: string; band: string; skills: string[]; experience: string; checkedIn: boolean; optIn: boolean; hasTeam: boolean }>(await db.execute(sql`
    select a.id, coalesce(up.display_name, '—') as name, a.track_id as track, a.age_band as band, a.skills, a.experience,
           (t.checked_in_at is not null and t.checked_out_at is null) as "checkedIn", a.match_opt_in as "optIn",
           exists (select 1 from team_memberships m where m.application_id = a.id and m.left_at is null) as "hasTeam"
    from applications a left join user_profiles up on up.user_id = a.user_id left join participant_tickets t on t.application_id = a.id
    where a.event_id = ${EVENT_ID} and a.status = 'accepted'`));
  const guardians = rows<{ app: string; name: string; email: string | null; relation: string | null; confirmed: boolean; verified: boolean; withdrawn: boolean; method: string | null }>(await db.execute(sql`
    select c.application_id as app, coalesce(c.guardian_name, '') as name, c.guardian_email as email, c.guardian_relation as relation,
           c.confirmed_at is not null as confirmed, c.verified_at is not null as verified, c.withdrawn_at is not null as withdrawn, c.method
    from consent_records c where c.kind = 'guardian' and c.policy_version = ${policyVersion()}`));
  const registrations = rows<Record<string, unknown>>(await db.execute(sql`
    select a.id, coalesce(up.display_name, '—') as "displayName", a.legal_name as "legalName", a.status, a.age_band as band, a.track_id as track,
           a.education, a.organization, a.grade, a.province, a.city, a.travel, a.travel_help as "travelHelp", a.tshirt_size as "tshirtSize",
           a.food_preference as food, a.media_consent as media, a.expo_permission as expo, a.event_day_matching as "dayMatching"
    from applications a left join user_profiles up on up.user_id = a.user_id where a.event_id = ${EVENT_ID} order by a.created_at`));
  const invites = isAdmin ? (await db.select().from(s.inviteCodes).orderBy(desc(s.inviteCodes.createdAt)).limit(50)).map((i) => ({ id: i.id, email: i.email, note: i.note, expiresAt: i.expiresAt.toISOString(), used: !!i.usedAt })) : [];
  const projects = rows<{ id: string; title: string; track: string; team: string; locked: number; open: number; avg: number | null }>(await db.execute(sql`
    select p.id, p.title, p.track_id as track, t.name as team,
      (select count(*)::int from judge_assignments a join judge_scores sc on sc.assignment_id = a.id where a.project_id = p.id and sc.status = 'locked') as locked,
      (select count(*)::int from judge_assignments a where a.project_id = p.id and a.status = 'open') as open,
      (select round(avg(coalesce(sc.prototype,0)+coalesce(sc.innovation,0)+coalesce(sc.value,0)+coalesce(sc.feasibility,0)+coalesce(sc.demo,0)),1)::float from judge_assignments a join judge_scores sc on sc.assignment_id = a.id where a.project_id = p.id and sc.status = 'locked') as avg
    from projects p join teams t on t.id = p.team_id where p.status = 'submitted' order by avg desc nulls last`));
  return {
    settings: {
      venueName: st.venueName, venueConfirmed: st.venueConfirmed, eventDate: st.eventDate, dateConfirmed: st.dateConfirmed,
      eventEndsAt: st.eventEndsAt?.toISOString() ?? null, countdownTo: st.countdownTo?.toISOString() ?? null, stageMessage: st.stageMessage,
      teamsUrl: st.teamsUrl, discordUrl: st.discordUrl, guideEnabled: st.guideEnabled, aiReviewEnabled: st.aiReviewEnabled, aiMatchingEnabled: st.aiMatchingEnabled,
      guideDailyLimit: st.guideDailyLimit, guideCallerLimit: st.guideCallerLimit, aiReviewDailyLimit: st.aiReviewDailyLimit, aiMatchingDailyLimit: st.aiMatchingDailyLimit,
      retentionSensitiveDays: st.retentionSensitiveDays, retentionBasicDays: st.retentionBasicDays, legalHold: st.legalHold, resultsPublished: st.resultsPublished, lifecycle: st.lifecycle,
      consentVersion: policyVersion(), publicSignupApproved: st.publicSignupApproved, eventApplicationsApproved: st.eventApplicationsApproved, matchingApproved: st.matchingApproved, submissionsApproved: st.submissionsApproved, judgingApproved: st.judgingApproved, schedulePublished: st.schedulePublished,
    },
    ai: { configured: aiConfigured(), models: { guide: MODEL.guide, matching: MODEL.matching, review: MODEL.review }, usage: await aiUsageToday() },
    stats: { education: await stat('education'), organization: await stat('organization'), province: await stat('province'), track: await stat('track_id'), band: await stat('age_band'), size: await stat('tshirt_size'), food: await stat('food_preference') },
    registrations, guardians,
    anonymousIntake: rows<{ track: string; requests: number; people: number }>(await db.execute(sql`select track_id as track, count(*)::int as requests, sum(team_size)::int as people from anonymous_event_intake group by track_id order by track_id`)),
    matching: {
      session: session ? { id: session.id, status: session.status, poolSize: session.poolSize, aiRanked: session.aiRanked, at: fmtTime(session.createdAt) } : null,
      proposals: proposals.map((p) => ({ id: p.id, track: p.trackId, band: p.ageBand, score: p.score, status: p.status, rationaleMn: p.rationaleMn, rationaleEn: p.rationaleEn, memberIds: p.memberIds, answers: Object.fromEntries(responses.filter((r) => r.proposalId === p.id).map((r) => [r.applicationId, r.response])) })),
      people,
    },
    projects, awards: await db.select().from(s.awards).where(eq(s.awards.eventId, EVENT_ID)),
    certificates: certs.map((c) => ({ id: c.id, code: c.code, kind: c.kind, holder: c.holderName, project: c.projectTitle, revoked: !!c.revokedAt })),
    schools, sponsors, deliverables, budget, expenses, funding,
    incidents: incidents.map((i) => ({ ...i, at: fmtTime(i.createdAt) })),
    qa: qa.map((q) => ({ id: q.id, question: q.question, answer: q.answer, status: q.status, reports: reports.filter((r) => r.postId === q.id).map((r) => r.reason) })),
    dataRequests: requests.map((r) => ({ id: r.id, kind: r.kind, detail: r.detail, status: r.status, resolution: r.resolution, at: fmtTime(r.createdAt) })),
    policies: policies.map((p) => ({ id: p.id, kind: p.kind, version: p.version, titleMn: p.titleMn, titleEn: p.titleEn, bodyMn: p.bodyMn, bodyEn: p.bodyEn, status: p.status })),
    categories: await db.select().from(s.tracks).where(eq(s.tracks.eventId, EVENT_ID)).orderBy(asc(s.tracks.position), asc(s.tracks.id)),
    evidence: isAdmin ? await db.select({ id: s.submissionAssets.id, name: s.submissionAssets.fileName, mime: s.submissionAssets.contentType, status: s.submissionAssets.safetyStatus, project: s.projects.title }).from(s.submissionAssets).innerJoin(s.projects, eq(s.projects.id, s.submissionAssets.projectId)).orderBy(desc(s.submissionAssets.createdAt)).limit(150) : [],
    duties, tables: tables.map((tb) => ({ ...tb, team: tableTeams.find((x) => x.id === tb.id)?.team ?? null })), schedule, merch, invites,
  };
}

/** Public certificate verification (after publication only). Returns no contact data. */
export async function verifyCertificate(code: string) {
  const db = await getDb();
  const st = await settings(db);
  if (!st.resultsPublished || !/^HTD27-[A-Z0-9]{10}$/.test(code)) return null;
  const [c] = await db.select().from(s.certificates).where(eq(s.certificates.code, code));
  if (!c) return null;
  return { code: c.code, kind: c.kind, holder: c.holderName, project: c.projectTitle, track: c.trackId, issued: c.createdAt.toISOString().slice(0, 10), valid: !c.revokedAt };
}
