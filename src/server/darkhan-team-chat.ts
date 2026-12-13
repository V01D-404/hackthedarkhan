// HACK THE DARKHAN 2027 team channels (official §7: no private chats; open, supervised settings only).
// A team channel is shared by the team's members, its assigned mentor and the event organizers, who supervise
// and moderate it. There are no 1:1 channels. Used by src/server/os-chat.ts; must not import it.
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import { DARKHAN } from '@/lib/darkhan';
import { schema as s, type Tx } from './db/client';
import { can, type Actor, type ResolvedScope } from './os-access';

type ChannelRef = { kind: string; eventId: string | null; teamId: string | null };
const darkhanTeam = (c: ChannelRef) => c.kind === 'team' && c.eventId === DARKHAN && !!c.teamId;

/** The seated, active mentor currently assigned to the channel's team. */
export async function teamMentor(tx: Tx, channel: ChannelRef, userId: string) {
  if (!darkhanTeam(channel)) return false;
  const [row] = await tx
    .select({ id: s.osGuidance.mentorId })
    .from(s.osGuidance)
    .innerJoin(s.osMentorIntake, and(eq(s.osMentorIntake.eventId, DARKHAN), eq(s.osMentorIntake.userId, s.osGuidance.mentorId)))
    .innerJoin(s.users, eq(s.users.id, s.osGuidance.mentorId))
    .innerJoin(
      s.scopedRoleGrants,
      and(eq(s.scopedRoleGrants.userId, s.osGuidance.mentorId), eq(s.scopedRoleGrants.eventId, DARKHAN), eq(s.scopedRoleGrants.role, 'mentor')),
    )
    .where(
      and(
        eq(s.osGuidance.eventId, DARKHAN),
        eq(s.osGuidance.teamId, channel.teamId!),
        eq(s.osGuidance.mentorId, userId),
        isNotNull(s.osMentorIntake.seat),
        isNull(s.users.disabledAt),
      ),
    );
  return !!row;
}

/** Organizers (event.manage, MFA) read and moderate every event team channel. */
export function supervises(actor: Actor, channel: ChannelRef, scope: ResolvedScope) {
  return darkhanTeam(channel) && can(actor, 'event.manage', scope);
}

export const teamChannelSlug = (teamId: string) => 'team-' + teamId;

/** Idempotently creates the team's channel. Caller authorizes and holds the event_settings lock. */
export async function ensureTeamChannel(tx: Tx, teamId: string, name: string) {
  const slug = teamChannelSlug(teamId);
  const key = and(eq(s.osChatChannels.eventId, DARKHAN), eq(s.osChatChannels.slug, slug));
  const [old] = await tx.select({ id: s.osChatChannels.id }).from(s.osChatChannels).where(key);
  if (old) return old.id;
  await tx
    .insert(s.osChatChannels)
    .values({ kind: 'team', slug, name: name.slice(0, 80), eventId: DARKHAN, teamId })
    .onConflictDoNothing();
  const [row] = await tx.select({ id: s.osChatChannels.id }).from(s.osChatChannels).where(key);
  return row.id;
}

export async function teamChannelId(tx: Tx, teamId: string) {
  const [row] = await tx
    .select({ id: s.osChatChannels.id })
    .from(s.osChatChannels)
    .where(and(eq(s.osChatChannels.eventId, DARKHAN), eq(s.osChatChannels.slug, teamChannelSlug(teamId))));
  return row?.id ?? null;
}
