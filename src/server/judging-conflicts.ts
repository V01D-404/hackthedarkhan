// Recorded judge conflicts (declared category or same private school). Shared by manual and automatic assignment.
import { and, eq } from 'drizzle-orm';
import { schema as s, type Tx } from './db/client';

/** True when the judge declared/was recorded with a conflict for the team, or shares a school with a member. */
export async function recordedConflict(tx: Tx, eventId: string, judgeId: string, teamId: string) {
  const [declared] = await tx.select({ id: s.osJudgeConflicts.id }).from(s.osJudgeConflicts)
    .where(and(eq(s.osJudgeConflicts.eventId, eventId), eq(s.osJudgeConflicts.judgeId, judgeId), eq(s.osJudgeConflicts.teamId, teamId)))
    .limit(1);
  if (declared) return true;
  const [school] = await tx.select({ id: s.osTeamMembers.userId }).from(s.osJudgeSchools)
    .innerJoin(s.osApplications, and(eq(s.osApplications.eventId, eventId), eq(s.osApplications.schoolKey, s.osJudgeSchools.schoolKey)))
    .innerJoin(s.osTeamMembers, and(eq(s.osTeamMembers.eventId, eventId), eq(s.osTeamMembers.userId, s.osApplications.userId),
      eq(s.osTeamMembers.teamId, teamId)))
    .where(and(eq(s.osJudgeSchools.eventId, eventId), eq(s.osJudgeSchools.judgeId, judgeId)))
    .limit(1);
  return !!school;
}
