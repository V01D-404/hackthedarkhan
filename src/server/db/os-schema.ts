import { sql } from 'drizzle-orm';
import { boolean, check, foreignKey, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { users } from './schema';

const id = () => text('id').primaryKey().$defaultFn(() => crypto.randomUUID());
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });
const createdAt = () => ts('created_at').notNull().defaultNow();
const updatedAt = () => ts('updated_at').notNull().defaultNow();
const inList = (col: string, values: readonly string[]) => sql.raw(`${col} in (${values.map((v) => `'${v}'`).join(', ')})`);

export const organizations = pgTable('organizations', {
  id: id(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  createdAt: createdAt(),
});

export const events = pgTable(
  'events',
  {
    id: id(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    organizationId: text('organization_id').references(() => organizations.id),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('events_slug_uq').on(t.slug), index('events_organization_idx').on(t.organizationId)],
);

export const scopedRoleGrants = pgTable('scoped_role_grants', {
  id: id(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  role: text('role').$type<import('@/lib/os-contract').ScopedRole>().notNull(),
  organizationId: text('organization_id').references(() => organizations.id),
  eventId: text('event_id').references(() => events.id),
  grantedBy: text('granted_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
}, (t) => [
  check('scoped_grant_role_ck', sql`
    (${t.organizationId} is null and ${t.eventId} is null and ${t.role} = 'super_admin')
    or (${t.organizationId} is not null and ${t.eventId} is null and ${t.role} in ('admin','organizer','moderator','sponsor'))
    or (${t.organizationId} is null and ${t.eventId} is not null and ${t.role} in ('organizer','judge','mentor','participant','moderator','volunteer','sponsor'))
  `),
  uniqueIndex('scoped_grant_platform_uq').on(t.userId, t.role).where(sql`${t.organizationId} is null and ${t.eventId} is null`),
  uniqueIndex('scoped_grant_org_uq').on(t.organizationId, t.userId, t.role).where(sql`${t.organizationId} is not null`),
  uniqueIndex('scoped_grant_event_uq').on(t.eventId, t.userId, t.role).where(sql`${t.eventId} is not null`),
]);

export const osAudit = pgTable('os_audit', {
  id: id(),
  actorId: text('actor_id').references(() => users.id, { onDelete: 'set null' }),
  action: text('action').notNull(),
  organizationId: text('organization_id').references(() => organizations.id),
  eventId: text('event_id').references(() => events.id),
  subject: text('subject').notNull(),
  detail: text('detail'),
  role: text('role'),
  createdAt: createdAt(),
}, (t) => [index('os_audit_event_idx').on(t.eventId, t.createdAt), index('os_audit_org_idx').on(t.organizationId, t.createdAt)]);

export const osForms = pgTable('os_forms', {
  eventId: text('event_id').primaryKey().references(() => events.id),
  revision: integer('revision').notNull(),
  questions: jsonb('questions').$type<import('@/lib/os-contract').EventQuestion[]>().notNull(),
  policyVersion: text('policy_version').notNull(),
  policy: text('policy').notNull(),
  open: boolean('open').notNull().default(false),
});

export const osApplications = pgTable('os_applications', {
  eventId: text('event_id').notNull().references(() => events.id),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  status: text('status').$type<'submitted' | 'accepted' | 'waitlist' | 'rejected' | 'withdrawn'>().notNull().default('submitted'),
  revision: integer('revision').notNull(),
  answers: jsonb('answers').$type<Record<string, string>>().notNull(),
  questions: jsonb('questions').$type<import('@/lib/os-contract').EventQuestion[]>().notNull(),
  policyVersion: text('policy_version').notNull(),
  acceptedPolicy: text('accepted_policy').notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  primaryKey({ columns: [t.eventId, t.userId] }), index('os_app_event_status_idx').on(t.eventId, t.status),
  check('os_app_status_ck', inList('status', ['submitted', 'accepted', 'waitlist', 'rejected', 'withdrawn'])),
]);

export const osTeams = pgTable('os_teams', {
  id: id(),
  eventId: text('event_id').notNull().references(() => events.id),
  name: text('name').notNull(),
  recruiting: boolean('recruiting').notNull(),
  captainId: text('captain_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex('os_team_event_name_uq').on(t.eventId, sql`lower(${t.name})`),
  uniqueIndex('os_team_event_id_uq').on(t.eventId, t.id),
]);

export const osTeamMembers = pgTable('os_team_members', {
  eventId: text('event_id').notNull(),
  teamId: text('team_id').notNull(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  createdAt: createdAt(),
}, (t) => [
  primaryKey({ columns: [t.eventId, t.userId] }), index('os_team_members_team_idx').on(t.eventId, t.teamId),
  foreignKey({ columns: [t.eventId, t.teamId], foreignColumns: [osTeams.eventId, osTeams.id] }).onDelete('cascade'),
]);

export const osTeamInvites = pgTable('os_team_invites', {
  id: id(), eventId: text('event_id').notNull(), teamId: text('team_id').notNull(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: ts('expires_at').notNull(),
  state: text('state').$type<'pending' | 'accepted' | 'declined'>().notNull().default('pending'),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ columns: [t.eventId, t.teamId], foreignColumns: [osTeams.eventId, osTeams.id] }).onDelete('cascade'),
  uniqueIndex('os_team_invite_uq').on(t.eventId, t.teamId, t.userId),
  index('os_team_invite_user_idx').on(t.eventId, t.userId),
  check('os_team_invite_state_ck', inList('state', ['pending', 'accepted', 'declined'])),
]);

export const osProjects = pgTable('os_projects', {
  id: id(), eventId: text('event_id').notNull(), teamId: text('team_id').notNull(),
  title: text('title').notNull(), summary: text('summary').notNull(),
  revision: integer('revision').notNull().default(0),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ columns: [t.eventId, t.teamId], foreignColumns: [osTeams.eventId, osTeams.id] }).onDelete('cascade'),
  uniqueIndex('os_project_team_uq').on(t.eventId, t.teamId),
  uniqueIndex('os_project_event_id_uq').on(t.eventId, t.id),
]);

export const osTasks = pgTable('os_tasks', {
  id: id(), projectId: text('project_id').notNull().references(() => osProjects.id, { onDelete: 'cascade' }),
  title: text('title').notNull(), kind: text('kind').$type<'task' | 'milestone'>().notNull(),
  complete: boolean('complete').notNull(), updatedAt: updatedAt(),
}, (t) => [index('os_tasks_project_idx').on(t.projectId, t.id),
  check('os_task_kind_ck', inList('kind', ['task', 'milestone']))]);

export const osSubmissions = pgTable('os_submissions', {
  id: id(), projectId: text('project_id').notNull().references(() => osProjects.id, { onDelete: 'cascade' }),
  revision: integer('revision').notNull(),
  snapshot: jsonb('snapshot').$type<import('@/lib/os-contract').ProjectDraft>().notNull(),
  submittedBy: text('submitted_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
}, (t) => [uniqueIndex('os_submission_revision_uq').on(t.projectId, t.revision)]);

export const osRounds = pgTable('os_rounds', {
  id: id(), eventId: text('event_id').notNull().references(() => events.id),
  name: text('name').notNull(), minimumJudges: integer('minimum_judges').notNull(),
  criteria: jsonb('criteria').$type<import('@/lib/os-contract').Criterion[]>().notNull(),
  state: text('state').$type<'draft' | 'open' | 'published'>().notNull().default('draft'),
  published: jsonb('published').$type<import('@/lib/os-contract').PublishedRank[]>(),
  publishedAt: ts('published_at'), createdAt: createdAt(),
}, (t) => [
  index('os_rounds_event_idx').on(t.eventId, t.id),
  check('os_rounds_state_ck', inList('state', ['draft', 'open', 'published'])),
]);

export const osAssignments = pgTable('os_assignments', {
  id: id(), roundId: text('round_id').notNull().references(() => osRounds.id),
  projectId: text('project_id').notNull().references(() => osProjects.id),
  submissionId: text('submission_id').notNull().references(() => osSubmissions.id),
  judgeId: text('judge_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  values: jsonb('values').$type<Record<string, number>>(),
  note: text('note').notNull().default(''), recusal: text('recusal'),
  lockedAt: ts('locked_at'), createdAt: createdAt(),
}, (t) => [
  uniqueIndex('os_panel_member_uq').on(t.roundId, t.projectId, t.judgeId),
  index('os_assignments_judge_idx').on(t.judgeId, t.roundId),
]);

export const osMentors = pgTable('os_mentors', {
  eventId: text('event_id').notNull().references(() => events.id),
  mentorId: text('mentor_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  bio: text('bio').notNull(), expertise: jsonb('expertise').$type<string[]>().notNull(),
}, (t) => [primaryKey({ columns: [t.eventId, t.mentorId] })]);

export const osMentorSlots = pgTable('os_mentor_slots', {
  id: id(), eventId: text('event_id').notNull(), mentorId: text('mentor_id').notNull(),
  startsAt: ts('starts_at').notNull(), endsAt: ts('ends_at').notNull(),
  state: text('state').$type<'available' | 'requested' | 'confirmed' | 'completed' | 'cancelled'>().notNull().default('available'),
  teamId: text('team_id'), requestedBy: text('requested_by').references(() => users.id, { onDelete: 'set null' }),
  topic: text('topic'), note: text('note'), feedback: text('feedback'),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ columns: [t.eventId, t.mentorId], foreignColumns: [osMentors.eventId, osMentors.mentorId] }).onDelete('cascade'),
  foreignKey({ columns: [t.eventId, t.teamId], foreignColumns: [osTeams.eventId, osTeams.id] }),
  index('os_mentor_time_idx').on(t.mentorId, t.startsAt),
  index('os_mentor_queue_idx').on(t.eventId, t.state, t.startsAt),
  check('os_slot_time_ck', sql`${t.endsAt} > ${t.startsAt}`),
  check('os_slot_state_ck', inList('state', ['available', 'requested', 'confirmed', 'completed', 'cancelled'])),
]);

export const osTickets = pgTable('os_tickets', {
  eventId: text('event_id').notNull(), userId: text('user_id').notNull(),
  token: text('token').notNull().unique(), checkedInAt: ts('checked_in_at'),
  checkedInBy: text('checked_in_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
}, (t) => [
  primaryKey({ columns: [t.eventId, t.userId] }),
  foreignKey({ columns: [t.eventId, t.userId], foreignColumns: [osApplications.eventId, osApplications.userId] }).onDelete('cascade'),
]);

export const osCertificates = pgTable('os_certificates', {
  eventId: text('event_id').notNull(), userId: text('user_id').notNull(),
  code: text('code').notNull().unique(), issuedAt: ts('issued_at').notNull().defaultNow(), revokedAt: ts('revoked_at'),
}, (t) => [
  primaryKey({ columns: [t.eventId, t.userId] }),
  foreignKey({ columns: [t.eventId, t.userId], foreignColumns: [osTickets.eventId, osTickets.userId] }).onDelete('cascade'),
]);

export const osChatChannels = pgTable('os_chat_channels', {
  id: id(), kind: text('kind').$type<'global' | 'event' | 'track' | 'team' | 'announcement'>().notNull(),
  slug: text('slug').notNull(), name: text('name').notNull(), eventId: text('event_id').references(() => events.id),
  teamId: text('team_id'), revision: integer('revision').notNull().default(0),
  createdAt: createdAt(),
}, (t) => [
  check('os_chat_channel_scope_ck', sql`
    (${t.kind} = 'global' and ${t.slug} = 'global' and ${t.eventId} is null and ${t.teamId} is null)
    or (${t.kind} in ('event','track','announcement') and ${t.eventId} is not null and ${t.teamId} is null)
    or (${t.kind} = 'team' and ${t.eventId} is not null and ${t.teamId} is not null)
  `),
  foreignKey({ columns: [t.eventId, t.teamId], foreignColumns: [osTeams.eventId, osTeams.id] }).onDelete('cascade'),
  uniqueIndex('os_chat_global_uq').on(t.slug).where(sql`${t.eventId} is null`),
  uniqueIndex('os_chat_event_slug_uq').on(t.eventId, t.slug).where(sql`${t.eventId} is not null`),
  index('os_chat_channel_kind_idx').on(t.eventId, t.kind),
]);

export const osChatMembers = pgTable('os_chat_members', {
  channelId: text('channel_id').notNull().references(() => osChatChannels.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
}, (t) => [primaryKey({ columns: [t.channelId, t.userId] }), index('os_chat_members_user_idx').on(t.userId)]);

export const osChatMessages = pgTable('os_chat_messages', {
  id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
  channelId: text('channel_id').notNull().references(() => osChatChannels.id, { onDelete: 'cascade' }),
  authorId: text('author_id').references(() => users.id, { onDelete: 'set null' }),
  text: text('text').notNull(), replyTo: integer('reply_to'), mentions: jsonb('mentions').$type<string[]>().notNull(),
  hiddenAt: ts('hidden_at'), createdAt: createdAt(),
}, (t) => [
  index('os_chat_message_cursor_idx').on(t.channelId, t.id),
  check('os_chat_message_text_ck', sql`char_length(${t.text}) between 1 and 2000`),
]);

export const osChatReactions = pgTable('os_chat_reactions', {
  messageId: integer('message_id').notNull().references(() => osChatMessages.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  reaction: text('reaction').notNull().$type<'like' | 'celebrate' | 'thanks'>(),
}, (t) => [primaryKey({ columns: [t.messageId, t.userId, t.reaction] }),
  check('os_chat_reaction_ck', inList('reaction', ['like', 'celebrate', 'thanks']))]);

export const osChatReports = pgTable('os_chat_reports', {
  id: id(),
  channelId: text('channel_id').notNull().references(() => osChatChannels.id, { onDelete: 'cascade' }),
  messageId: integer('message_id').notNull().references(() => osChatMessages.id, { onDelete: 'cascade' }),
  reporterId: text('reporter_id').references(() => users.id, { onDelete: 'set null' }),
  reason: text('reason').notNull(), resolvedAt: ts('resolved_at'), createdAt: createdAt(),
}, (t) => [
  uniqueIndex('os_chat_report_once_uq').on(t.messageId, t.reporterId),
  index('os_chat_report_queue_idx').on(t.channelId, t.resolvedAt, t.createdAt),
  check('os_chat_report_reason_ck', inList('reason', ['spam', 'harassment', 'unsafe', 'other'])),
]);

export const osChatMutes = pgTable('os_chat_mutes', {
  channelId: text('channel_id').notNull().references(() => osChatChannels.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  until: ts('until').notNull(),
}, (t) => [primaryKey({ columns: [t.channelId, t.userId] })]);

export const osChatReads = pgTable('os_chat_reads', {
  channelId: text('channel_id').notNull().references(() => osChatChannels.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  through: integer('through').notNull(),
}, (t) => [primaryKey({ columns: [t.channelId, t.userId] })]);

export const osChatPresence = pgTable('os_chat_presence', {
  channelId: text('channel_id').notNull().references(() => osChatChannels.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: ts('expires_at').notNull(), typingUntil: ts('typing_until'),
}, (t) => [primaryKey({ columns: [t.channelId, t.userId] }), index('os_chat_presence_expiry_idx').on(t.channelId, t.expiresAt)]);
