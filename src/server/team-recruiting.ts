import { and, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { SKILLS } from '@/lib/demo/config';
import type { Skill } from '@/lib/demo/types';
import { l } from '@/lib/i18n/core';
import { rankTeamFits, teamCanRecruit, type TeamFitCandidate } from '@/lib/team-fit';
import { activeTeam, conflict, count, def, myApplication, notify, settingsOf } from './action-kit';
import { audit } from './audit';
import { EVENT_ID, schema as s, type Db, type Tx } from './db/client';
import { forbidden } from './http';

const skillSchema = z.custom<Skill>((skill) => SKILLS.some((option) => option.id === skill));
const skillList = z.array(skillSchema).max(4).refine((items) => new Set(items).size === items.length);
const id = z.string().min(1).max(100);
type Application = typeof s.applications.$inferSelect;
type Team = typeof s.teams.$inferSelect;
type Viewer = Pick<Application, 'ageBand' | 'trackId'>;
const closed = () => conflict(l('Одоогоор энэ баг шинэ гишүүн авахгүй байна.', 'This team is not currently recruiting.'), 'recruiting_closed');
async function lockTeam(tx: Tx, id: string) {
  await tx.execute(sql`select id from teams where id = ${id} for update`);
}
async function lockApplicant(tx: Tx, id: string) {
  await tx.execute(sql`select id from applications where id = ${id} for update`);
}
async function lookupTeams(db: Db | Tx, viewer: Viewer, teamId?: string): Promise<TeamFitCandidate[]> {
  const scope = teamId ? sql`and t.id = ${teamId}` : sql`and t.recruiting = true`;
  const result = await db.execute(sql`
    select t.id, t.name, t.age_band as "ageBand", t.track_id as "trackId", t.recruiting,
      exists (select 1 from team_memberships m join applications a on a.id = m.application_id join users u on u.id = a.user_id
        where m.team_id = t.id and m.left_at is null and a.user_id = t.created_by and a.status = 'accepted' and u.disabled_at is null) as "activeCaptain",
      exists (select 1 from projects p where p.team_id = t.id and p.status = 'submitted') as submitted,
      ((select count(*) from team_memberships m where m.team_id = t.id and m.left_at is null) +
        (select count(*) from team_invitations i where i.team_id = t.id and i.status = 'pending'))::int as "seatsUsed",
      t.recruiting_skills as "neededSkills"
    from teams t join tracks r on r.id = t.track_id and r.event_id = t.event_id
    where t.event_id = ${EVENT_ID} and t.age_band = ${viewer.ageBand} and t.track_id = ${viewer.trackId} and not r.archived ${scope}
    order by t.id`);
  return (result as unknown as { rows: TeamFitCandidate[] }).rows;
}
async function canRecruitNow(tx: Tx, app: Viewer, teamId: string) {
  const [team] = await lookupTeams(tx, app, teamId);
  const max = (await settingsOf(tx)).maxTeamSize;
  return !!team && teamCanRecruit(team, app, max);
}

type RequestRow = typeof s.teamJoinRequests.$inferSelect;
export type TeamRecruitingView = {
  suggestions: (ReturnType<typeof rankTeamFits>[number] & { request?: RequestRow['status'] })[];
  myRequests: { id: string; name: string }[];
  captain?: { recruiting: boolean; canOpen: boolean; needs: Skill[]; requests: { requestId: string; skills: Skill[] }[] };
};

export async function teamRecruitingView(db: Db, app: Application, ownTeam: Team | undefined, max: number): Promise<TeamRecruitingView | undefined> {
  if (app.status !== 'accepted') return;
  if (ownTeam) {
    if (ownTeam.createdBy !== app.userId) return;
    const [team] = await lookupTeams(db, app, ownTeam.id);
    const canOpen = !!team && teamCanRecruit({ ...team, recruiting: true }, app, max);
    if (!ownTeam.recruiting) return { suggestions: [], myRequests: [], captain: { recruiting: false, canOpen, needs: ownTeam.recruitingSkills as Skill[], requests: [] } };
    const result = await db.execute(sql`
      select a.id as "requestId", a.skills
      from team_join_requests r join applications a on a.id = r.application_id
      join users u on u.id = a.user_id
      where r.team_id = ${ownTeam.id} and r.status = 'pending' and a.event_id = ${EVENT_ID}
        and a.status = 'accepted' and u.disabled_at is null and a.age_band = ${ownTeam.ageBand} and a.track_id = ${ownTeam.trackId}
        and not exists (select 1 from team_memberships m where m.application_id = a.id and m.left_at is null)
      order by r.created_at limit 20`);
    const requests = (result as unknown as { rows: { requestId: string; skills: Skill[] }[] }).rows;
    return { suggestions: [], myRequests: [], captain: { recruiting: true, canOpen, needs: ownTeam.recruitingSkills as Skill[], requests } };
  }
  const [teams, requests] = await Promise.all([
    lookupTeams(db, app),
    db.select({ teamId: s.teamJoinRequests.teamId, status: s.teamJoinRequests.status, name: s.teams.name })
      .from(s.teamJoinRequests)
      .innerJoin(s.teams, eq(s.teams.id, s.teamJoinRequests.teamId))
      .where(and(eq(s.teamJoinRequests.applicationId, app.id), eq(s.teams.eventId, EVENT_ID))),
  ]);
  const byTeam = new Map(requests.map(({ teamId, status }) => [teamId, status]));
  return {
    suggestions: rankTeamFits({ ...app, skills: app.skills as Skill[] }, teams.filter(({ id }) => byTeam.get(id) !== 'declined' && byTeam.get(id) !== 'invited'), max).map((team) => ({ ...team, request: byTeam.get(team.id) })),
    myRequests: requests.filter((request) => request.status === 'pending').map((request) => ({ id: request.teamId, name: request.name })),
  };
}

export const TEAM_RECRUITING_ACTIONS = {
  updateMySkills: def({
    roles: 'any',
    schema: z.object({ skills: skillList.refine((items) => items.length > 0) }).strict(),
    async run({ tx, user }, { skills }) {
      const app = await myApplication(tx, user.id);
      if (!app || !['accepted', 'review', 'waitlist'].includes(app.status)) throw forbidden();
      await tx.update(s.applications).set({ skills, updatedAt: new Date() }).where(and(eq(s.applications.id, app.id), eq(s.applications.userId, user.id)));
      return { message: l('Ур чадвараа хадгаллаа.', 'Skills saved.') };
    },
  }),
  setTeamRecruiting: def({
    roles: 'any',
    schema: z.object({ recruiting: z.boolean(), needs: skillList }).strict().refine(({ recruiting, needs }) => !recruiting || needs.length > 0),
    async run({ tx, user }, { recruiting, needs }) {
      const app = await myApplication(tx, user.id);
      if (!app || app.status !== 'accepted') throw forbidden();
      const team = await activeTeam(tx, app.id);
      if (!team || team.eventId !== EVENT_ID) throw forbidden();
      await lockTeam(tx, team.id);
      const fresh = await activeTeam(tx, app.id);
      if (fresh?.id !== team.id || fresh.createdBy !== user.id) throw forbidden();
      if (recruiting) {
        const [info] = await lookupTeams(tx, app, team.id);
        if (!info || !teamCanRecruit({ ...info, recruiting: true }, app, (await settingsOf(tx)).maxTeamSize)) throw closed();
      }
      await tx.update(s.teams).set({ recruiting, recruitingSkills: needs }).where(eq(s.teams.id, team.id));
      if (!recruiting) await tx.update(s.teamJoinRequests).set({ status: 'withdrawn' })
        .where(and(eq(s.teamJoinRequests.teamId, team.id), eq(s.teamJoinRequests.status, 'pending')));
      await audit(tx, user.id, 'team', l('Багийн гишүүн хайх тохиргоог шинэчлэв.', 'Updated team recruiting.'), 'team', team.id);
      return { message: recruiting ? l('Баг санал болголтод харагдана.', 'Your team is discoverable.') : l('Гишүүн хайхыг зогсоолоо.', 'Recruiting closed.') };
    },
  }),
  requestTeamInvite: def({
    roles: 'any',
    schema: z.object({ teamId: id, send: z.boolean() }).strict(),
    async run({ tx, user }, { teamId, send }) {
      const app = await myApplication(tx, user.id);
      if (!app || app.status !== 'accepted') throw forbidden();
      await lockTeam(tx, teamId);
      const where = and(eq(s.teamJoinRequests.teamId, teamId), eq(s.teamJoinRequests.applicationId, app.id));
      if (!send) {
        await tx.update(s.teamJoinRequests).set({ status: 'withdrawn' }).where(and(where, eq(s.teamJoinRequests.status, 'pending')));
        return { message: l('Хүсэлтийг цуцаллаа.', 'Request withdrawn.') };
      }
      await lockApplicant(tx, app.id);
      const [candidate] = await lookupTeams(tx, app, teamId);
      const max = (await settingsOf(tx)).maxTeamSize;
      if (await activeTeam(tx, app.id) || !candidate || !teamCanRecruit(candidate, app, max) ||
        !candidate.neededSkills.some((skill) => app.skills.includes(skill))) throw closed();
      const existingInvite = await count(tx, sql`select count(*)::int as n from team_invitations where team_id = ${teamId} and application_id = ${app.id} and status = 'pending'`);
      if (existingInvite) throw conflict(l('Энэ багаас урилга ирсэн байна.', 'You already have an invitation from this team.'));
      const [previous] = await tx.select().from(s.teamJoinRequests).where(where);
      if (previous?.status === 'pending') return { message: l('Хүсэлт өмнө нь илгээгдсэн.', 'Request already sent.') };
      if (previous && previous.status !== 'withdrawn') throw conflict(l('Энэ багт дахин хүсэлт илгээхгүй.', 'You cannot send another request to this team.'));
      const pending = await count(tx, sql`select count(*)::int as n from team_join_requests where application_id = ${app.id} and status = 'pending'`);
      if (pending >= 3) throw conflict(l('Хамгийн ихдээ гурван идэвхтэй хүсэлт илгээнэ.', 'You may have up to three pending requests.'), 'request_limit');
      if (previous) await tx.update(s.teamJoinRequests).set({ status: 'pending', createdAt: new Date() }).where(where);
      else await tx.insert(s.teamJoinRequests).values({ teamId, applicationId: app.id });
      return { message: l('Хүсэлт илгээгдлээ. Багийн урилгыг хүлээнэ үү.', 'Request sent. Wait for the team’s invitation.') };
    },
  }),
  respondTeamRequest: def({
    roles: 'any',
    schema: z.object({ requestId: id, invite: z.boolean() }).strict(),
    async run({ tx, user }, { requestId, invite }) {
      const app = await myApplication(tx, user.id);
      if (!app || app.status !== 'accepted') throw forbidden();
      const team = await activeTeam(tx, app.id);
      if (!team || team.eventId !== EVENT_ID) throw forbidden();
      await lockTeam(tx, team.id);
      const fresh = await activeTeam(tx, app.id);
      if (fresh?.id !== team.id || fresh.createdBy !== user.id) throw forbidden();
      const where = and(eq(s.teamJoinRequests.teamId, team.id), eq(s.teamJoinRequests.applicationId, requestId), eq(s.teamJoinRequests.status, 'pending'));
      const [request] = await tx.select().from(s.teamJoinRequests).where(where);
      if (!request) throw forbidden();
      if (!invite) {
        await tx.update(s.teamJoinRequests).set({ status: 'declined' }).where(where);
        return { message: l('Хүсэлтийг хаалаа.', 'Request declined.') };
      }
      await lockApplicant(tx, requestId);
      const [candidate] = await tx.select({ userId: s.applications.userId }).from(s.applications)
        .innerJoin(s.users, eq(s.users.id, s.applications.userId))
        .where(and(eq(s.applications.id, requestId), eq(s.applications.eventId, EVENT_ID), eq(s.applications.status, 'accepted'),
          eq(s.applications.ageBand, team.ageBand), eq(s.applications.trackId, team.trackId), isNull(s.users.disabledAt)));
      if (!candidate || await activeTeam(tx, requestId) || !await canRecruitNow(tx, team, team.id)) throw closed();
      const existingInvite = await count(tx, sql`select count(*)::int as n from team_invitations where team_id = ${team.id} and application_id = ${requestId} and status = 'pending'`);
      if (!existingInvite) {
        await tx.insert(s.teamInvitations).values({ teamId: team.id, applicationId: requestId, invitedBy: user.id });
        await notify(tx, candidate.userId, 'invite', l(`“${team.name}” баг таныг урьж байна.`, `Team “${team.name}” invited you.`));
      }
      await tx.update(s.teamJoinRequests).set({ status: 'invited' }).where(where);
      await audit(tx, user.id, 'team', l('Гишүүн болох хүсэлтэд урилга илгээв.', 'Invited a participant who requested to join.'), 'team', team.id);
      return { message: l('Урилга илгээлээ. Оролцогч өөрөө зөвшөөрнө.', 'Invitation sent. The participant must accept it.') };
    },
  }),
};
