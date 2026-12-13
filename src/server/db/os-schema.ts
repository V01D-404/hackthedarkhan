import { sql } from 'drizzle-orm';
import { boolean, check, customType, foreignKey, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { notifications, users } from './schema';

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
  queueNo: integer("queue_no"), adult: boolean("adult"), verifiedAt: ts("verified_at"),
  eventId: text('event_id').notNull().references(() => events.id),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  schoolKey: text('school_key').generatedAlwaysAs(sql`lower(regexp_replace(btrim(answers->>'school'), '\\s+', ' ', 'g'))`),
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
  skill: text("skill"),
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
  booth: integer("booth"),
  category: text('category').$type<'digital' | 'engineering' | 'open'>(),
  details: jsonb('details').$type<import('@/lib/darkhan-hardware').ProjectDetails>(), // official §9 fields (0027)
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
  stage: text('stage').$type<'expo' | 'final'>().notNull().default('expo'),
  scoreScale: text('score_scale').$type<'ten' | 'points'>().notNull().default('ten'), // 0028_judging_stage
  awards: jsonb('awards').$type<import('@/lib/os-contract').Award[]>(),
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
  checkedOutAt: ts('checked_out_at'),
  checkedOutBy: text('checked_out_by').references(() => users.id, { onDelete: 'set null' }),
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

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => 'bytea' });

export const osChatAttachments = pgTable('os_chat_attachments', {
  messageId: integer('message_id').primaryKey().references(() => osChatMessages.id, { onDelete: 'cascade' }),
  authorId: text('author_id').references(() => users.id, { onDelete: 'cascade' }),
  image: bytea('image').notNull(),
}, (t) => [
  index('os_chat_attachment_author_idx').on(t.authorId),
  check('os_chat_attachment_size_ck', sql`octet_length(${t.image}) between 1 and 524288`),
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

export const osNotificationPreferences = pgTable('os_notification_preferences', {
  userId: text('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  email: boolean('email').notNull().default(false), updatedAt: updatedAt(),
});

export const osNoticeDeliveries = pgTable('os_notice_deliveries', {
  notificationId: text('notification_id').primaryKey().references(() => notifications.id, { onDelete: 'cascade' }),
  state: text('state').$type<'queued' | 'sending' | 'sent' | 'failed' | 'uncertain' | 'skipped'>().notNull().default('queued'),
  transport: text('transport').$type<'smtp' | 'resend'>(),
  attempts: integer('attempts').notNull().default(0),
  nextAttemptAt: ts('next_attempt_at').notNull().defaultNow(),
  expiresAt: ts('expires_at').notNull().default(sql`now() + interval '22 hours'`),
  leaseToken: text('lease_token'), lockedUntil: ts('locked_until'), lastOutcome: text('last_outcome'),
  sentAt: ts('sent_at'), createdAt: createdAt(),
}, (t) => [
  index('os_notice_delivery_queue_idx').on(t.state, t.nextAttemptAt), index('os_notice_delivery_lease_idx').on(t.state, t.lockedUntil),
  check('os_notice_delivery_state_ck', inList('state', ['queued', 'sending', 'sent', 'failed', 'uncertain', 'skipped'])),
]);

export const osStageItems = pgTable('os_stage_items', {
  id: id(), eventId: text('event_id').notNull().references(() => events.id),
  kind: text('kind').$type<'presentation' | 'announcement'>().notNull(),
  title: text('title').notNull(), detail: text('detail').notNull(),
  startsAt: ts('starts_at'), updatedAt: updatedAt(),
  state: text('state').$type<'draft' | 'scheduled' | 'live' | 'complete' | 'hidden'>().notNull(),
}, (t) => [
  index('os_stage_event_idx').on(t.eventId, t.state, t.startsAt),
  uniqueIndex('os_stage_live_one_uq').on(t.eventId).where(sql`${t.state} = 'live' and ${t.kind} = 'presentation'`),
  check('os_stage_kind_ck', inList('kind', ['presentation', 'announcement'])),
  check('os_stage_state_ck', inList('state', ['draft', 'scheduled', 'live', 'complete', 'hidden'])),
]);

export const osStatusIncidents = pgTable('os_status_incidents', {
  id: id(),
  component: text('component').$type<'workspace' | 'enrollment' | 'chat' | 'notifications'>().notNull(),
  title: text('title').notNull(),
  state: text('state').$type<'investigating' | 'identified' | 'monitoring' | 'resolved'>().notNull(),
  publishedAt: ts('published_at'), updatedAt: updatedAt(),
}, (t) => [
  index('os_public_incident_idx').on(t.publishedAt, t.updatedAt),
  check('os_status_component_ck', inList('component', ['workspace', 'enrollment', 'chat', 'notifications'])),
  check('os_status_state_ck', inList('state', ['investigating', 'identified', 'monitoring', 'resolved'])),
]);

export const osStatusHistory = pgTable('os_status_history', {
  id: id(), incidentId: text('incident_id').notNull().references(() => osStatusIncidents.id),
  state: text('state').$type<'investigating' | 'identified' | 'monitoring' | 'resolved'>().notNull(),
  update: text('update').notNull(), published: boolean('published').notNull(), createdAt: createdAt(),
}, (t) => [
  index('os_status_history_incident_idx').on(t.incidentId, t.createdAt),
  check('os_status_history_state_ck', inList('state', ['investigating', 'identified', 'monitoring', 'resolved'])),
]);

const eventKey = () => text('event_id').notNull().references(() => events.id);
const teamKey = () => text('team_id').notNull();
const staffRole=()=>text('role').$type<'mentor'|'judge'|'organizer'>().notNull();
export const osStaffLinks=pgTable('os_staff_links',{
 eventId:eventKey(),role:staffRole(),hash:text('hash').notNull().unique(),expiresAt:ts('expires_at').notNull(),createdBy:text('created_by').references(()=>users.id,{onDelete:'set null'}),
},t=>[primaryKey({columns:[t.eventId,t.role]})]);
export const osStaffRoster=pgTable('os_staff_roster',{
 eventId:eventKey(),role:staffRole(),userId:text('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),approvedBy:text('approved_by').references(()=>users.id,{onDelete:'set null'}),
},t=>[primaryKey({columns:[t.eventId,t.role,t.userId]})]);
export const osMentorIntake=pgTable('os_mentor_intake',{
 eventId:eventKey(),userId:text('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),
 seat:integer('seat'),full:boolean('full_roster').notNull().default(false),expertise:jsonb('expertise').$type<string[]>().notNull(),
 bio:text('bio').notNull(),policyVersion:text('policy_version').notNull(),adultConfirmed:boolean('adult_confirmed').notNull().default(false),createdAt:createdAt(),
},t=>[primaryKey({columns:[t.eventId,t.userId]}),uniqueIndex('mentor_seat').on(t.eventId,t.seat)]);
export const osBadges=pgTable('os_badges',{
 eventId:eventKey(),userId:text('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),
 discord:text('discord'),printName:text('print_name').notNull(),size:text('size'),sponsorEmail:boolean('sponsor_email').notNull().default(false),
},t=>[primaryKey({columns:[t.eventId,t.userId]})]);
export const osBriefings=pgTable('os_briefings',{
 id:id(),eventId:eventKey(),body:text('body').notNull(),createdAt:createdAt()
},t=>[uniqueIndex('os_briefings_event_body').on(t.eventId,t.body)]);
export const osRequests = pgTable('os_requests', {
  id: id(), eventId: eventKey(), teamId: teamKey(), userId: text('user_id').notNull().references(() => users.id),
});
export const osGuidance = pgTable('os_guidance', {
  manual:boolean('manual').notNull().default(false),
  eventId: eventKey(), teamId: teamKey().primaryKey(), mentorId: text('mentor_id').notNull().references(() => users.id),
  note: text('note').notNull().default(''),
});
export const osStock = pgTable('os_stock', {
  eventId: eventKey(), kind: text('kind').notNull(), total: integer('total').notNull(),
}, t => [primaryKey({ columns: [t.eventId, t.kind] })]);
export const osClaims = pgTable('os_claims', {
  eventId: eventKey(), kind: text('kind').notNull(), teamId: teamKey(), createdAt: createdAt(),
}, t => [primaryKey({ columns: [t.eventId,t.kind,t.teamId] })]);
export const osChecklist = pgTable('os_checklist', {
  id: id(), eventId: eventKey(), title: text('title').notNull(), done: boolean('done').notNull().default(false),
  // Organizer task board (0029_org_ops).
  description: text('description').notNull().default(''), priority: integer('priority').notNull().default(4),
  assigneeId: text('assignee_id').references(() => users.id, { onDelete: 'set null' }),
  dueAt: ts('due_at'), dueTime: boolean('due_time').notNull().default(false),
  completedAt: ts('completed_at'), completedBy: text('completed_by').references(() => users.id, { onDelete: 'set null' }),
  createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }), createdAt: createdAt(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
  deletedAt: ts('deleted_at'), deletedBy: text('deleted_by').references(() => users.id, { onDelete: 'set null' }),
});
export const osLogos = pgTable('os_logos', {
  image:bytea('image').notNull(),
  eventId: eventKey(), asset: text('asset').notNull(), details: jsonb('details').$type<import('@/lib/darkhan').Logo>().notNull(),
  // Sponsor-logo review (0029_org_ops). Only status 'approved' is ever public.
  status: text('status').$type<'pending' | 'approved' | 'rejected'>().notNull().default('pending'),
  position: integer('position').notNull().default(0), reason: text('reason').notNull().default(''),
  ownerId: text('owner_id').references(() => users.id, { onDelete: 'set null' }), createdAt: createdAt(),
  reviewedBy: text('reviewed_by').references(() => users.id, { onDelete: 'set null' }), reviewedAt: ts('reviewed_at'),
}, t => [primaryKey({ columns: [t.eventId,t.asset] })]);

export const osSchools=pgTable('os_schools',{
 eventId:eventKey(),key:text('key').notNull(),name:text('name').notNull(),createdAt:createdAt(),
},t=>[primaryKey({columns:[t.eventId,t.key]})]);
export const osMcpTokens=pgTable('os_mcp_tokens',{
 id:id(),eventId:eventKey(),userId:text('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),
 hash:text('hash').notNull().unique(),label:text('label').notNull(),createdAt:createdAt(),
 expiresAt:ts('expires_at').notNull(),lastUsedAt:ts('last_used_at'),revokedAt:ts('revoked_at'),
});
