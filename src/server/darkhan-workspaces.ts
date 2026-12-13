// Login workspace selector (package `access`): which event workspaces an account may open, computed on the
// server from the same `allRolesFor` used for host admission. Never lists a space the account cannot enter.
import { and, eq } from 'drizzle-orm';
import { DARKHAN } from '@/lib/darkhan';
import { schema as s, type Tx } from './db/client';
import type { Actor } from './os-access';
import { allRolesFor, hostFor, spaces, type Space } from './darkhan-access';

export const workspaceSummaries: Record<Space, string> = {
  app: 'Builder бүртгэл, баг, төсөл, тасалбар',
  mentor: 'Хуваарилагдсан багууд, зөвлөгөөний тэмдэглэл',
  judge: 'Танд оноогдсон төслийн үнэлгээ',
  checkin: 'QR тасалбараар ирц, гаралт бүртгэх',
  org: 'Хүсэлт, сургууль, баг, шүүлт, арга хэмжээний явц',
  admin: 'Хэрэглэгчийн эрх, дүн нийтлэх',
  sponsor: 'Түншийн мэдээ, нийт тоо',
};

const applicationLabels: Record<string, string> = {
  submitted: 'Хүсэлт хянагдаж байна',
  waitlist: 'Хүлээлгийн жагсаалтад',
  accepted: 'Оролцох эрх баталгаажсан',
  rejected: 'Хүсэлтийг зөвшөөрөөгүй',
  withdrawn: 'Хүсэлт цуцлагдсан',
};

export type WorkspaceChoice = { space: Space; label: string; summary: string; href: string; host: string | null; status: string | null };
/** What an account without any workspace should do next. */
export type WorkspaceNextStep = 'mfa' | 'none' | null;

export function workspaceHref(space: Space, routed: boolean, mentorIntent = false) {
  if (!routed) return '/event?role=' + space + (space === 'app' && mentorIntent ? '&apply=mentor' : '');
  return 'https://' + hostFor(space) + '/api/sso/start' + (space === 'app' && mentorIntent ? '?apply=mentor' : '');
}

/** Staff grants that stay closed until the session passes TOTP (rolesFor ignores them without it). */
export const staffAwaitingMfa = (actor: Actor) =>
  !actor.mfa && (actor.founder || actor.grants.some((g) => g.role !== 'participant'));

export async function workspaceChoices(tx: Tx, actor: Actor, options: { routed: boolean; mentorIntent?: boolean }) {
  const roles = await allRolesFor(tx, actor);
  let appStatus: string | null = null;
  if (roles.includes('app')) {
    const [application] = await tx
      .select({ status: s.osApplications.status })
      .from(s.osApplications)
      .where(and(eq(s.osApplications.eventId, DARKHAN), eq(s.osApplications.userId, actor.id)));
    const [mentor] = application
      ? []
      : await tx
          .select({ seat: s.osMentorIntake.seat })
          .from(s.osMentorIntake)
          .where(and(eq(s.osMentorIntake.eventId, DARKHAN), eq(s.osMentorIntake.userId, actor.id)));
    appStatus = application
      ? (applicationLabels[application.status] ?? null)
      : mentor
        ? 'Менторын хүсэлт хянагдаж байна'
        : 'Бүртгэлийн хүсэлт илгээгээгүй';
  }
  const items: WorkspaceChoice[] = roles.map((space) => ({
    space,
    label: spaces[space],
    summary: workspaceSummaries[space],
    href: workspaceHref(space, options.routed, options.mentorIntent),
    host: options.routed ? hostFor(space) : null,
    status: space === 'app' ? appStatus : null,
  }));
  const mfaPending = staffAwaitingMfa(actor);
  const next: WorkspaceNextStep = items.length ? null : mfaPending ? 'mfa' : 'none';
  return { items, next, mfaPending };
}
export type WorkspaceChoices = Awaited<ReturnType<typeof workspaceChoices>>;
