// PostgreSQL schema (Drizzle). Normalised, with foreign keys, unique constraints, CHECKs and indexes.
// Fictional development fixtures are flagged with users.is_fixture and never mixed up with real data.
import { sql } from 'drizzle-orm';
import { boolean, check, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

const id = () => text('id').primaryKey().$defaultFn(() => crypto.randomUUID());
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });
const createdAt = () => ts('created_at').notNull().defaultNow();
const updatedAt = () => ts('updated_at').notNull().defaultNow();

export const ROLES = ['applicant', 'builder', 'crew', 'judge', 'organizer', 'admin'] as const;
export type Role = (typeof ROLES)[number];
export const LIFECYCLE = ['CONCEPT', 'INTERNAL_TESTING', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'EVENT_LIVE', 'EVENT_COMPLETED'] as const;
export type Lifecycle = (typeof LIFECYCLE)[number];
export const APPLICATION_STATUS = ['review', 'accepted', 'waitlist', 'rejected', 'withdrawn'] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUS)[number];

const inList = (col: string, values: readonly string[]) => sql.raw(`${col} in (${values.map((v) => `'${v}'`).join(', ')})`);

// ───────────── identity ─────────────
export const users = pgTable(
  'users',
  {
    id: id(),
    email: text('email').notNull(), // stored lower-cased
    passwordHash: text('password_hash').notNull(),
    emailVerifiedAt: ts('email_verified_at'),
    disabledAt: ts('disabled_at'),
    isFixture: boolean('is_fixture').notNull().default(false), // fictional dev/test account
    failedLogins: integer('failed_logins').notNull().default(0),
    lockedUntil: ts('locked_until'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('users_email_uq').on(t.email)],
);

export const userProfiles = pgTable('user_profiles', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  displayName: text('display_name').notNull(),
  locale: text('locale').notNull().default('mn'),
  // Coarse band only — no date of birth is stored.
  ageBand: text('age_band'),
  updatedAt: updatedAt(),
});

export const userRoles = pgTable(
  'user_roles',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').$type<Role>().notNull(),
    grantedBy: text('granted_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.role] }), check('user_roles_role_ck', inList('role', ROLES))],
);

export const sessions = pgTable(
  'sessions',
  {
    id: id(),
    tokenHash: text('token_hash').notNull(), // sha-256 of the cookie value; the raw token is never stored
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: ts('expires_at').notNull(),
    userAgent: text('user_agent'),
    createdAt: createdAt(),
    lastSeenAt: ts('last_seen_at').notNull().defaultNow(),
  },
  (t) => [uniqueIndex('sessions_token_uq').on(t.tokenHash), index('sessions_user_idx').on(t.userId)],
);

/** One-time tokens: email verification and password reset (hashed, expiring, single use). */
export const authTokens = pgTable(
  'auth_tokens',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    purpose: text('purpose').$type<'verify_email' | 'reset_password'>().notNull(),
    tokenHash: text('token_hash').notNull(),
    expiresAt: ts('expires_at').notNull(),
    usedAt: ts('used_at'),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('auth_tokens_hash_uq').on(t.tokenHash), index('auth_tokens_user_idx').on(t.userId)],
);

/** External sign-in identities (Google). One row per provider account; the user row stays the owner of roles. */
export const oauthAccounts = pgTable(
  'oauth_accounts',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: text('provider').$type<'google'>().notNull(),
    subject: text('subject').notNull(), // the provider's stable account id ("sub")
    email: text('email').notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('oauth_accounts_subject_uq').on(t.provider, t.subject), index('oauth_accounts_user_idx').on(t.userId)],
);

// ───────────── event ─────────────
export const events = pgTable(
  'events',
  {
    id: id(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('events_slug_uq').on(t.slug)],
);

export const eventSettings = pgTable(
  'event_settings',
  {
    eventId: text('event_id')
      .primaryKey()
      .references(() => events.id, { onDelete: 'cascade' }),
    lifecycle: text('lifecycle').$type<Lifecycle>().notNull().default('INTERNAL_TESTING'),
    capacity: integer('capacity').notNull().default(80), // provisional planning benchmark
    maxTeamSize: integer('max_team_size').notNull().default(4),
    submissionsLocked: boolean('submissions_locked').notNull().default(false),
    submissionDeadline: ts('submission_deadline'), // enforced server-side when set
    guideEnabled: boolean('guide_enabled').notNull().default(false),
    resultsPublished: boolean('results_published').notNull().default(false),
    allowLeaveTeamAfterSubmit: boolean('allow_leave_team_after_submit').notNull().default(false),
    updatedAt: updatedAt(),
  },
  (t) => [check('event_settings_lifecycle_ck', inList('lifecycle', LIFECYCLE)), check('event_settings_team_ck', sql`${t.maxTeamSize} between 1 and 4`)],
);

export const tracks = pgTable(
  'tracks',
  {
    id: text('id').primaryKey(), // 'digital' | 'engineering' | 'open'
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    proposedSeats: integer('proposed_seats').notNull(),
    position: integer('position').notNull().default(0),
  },
  (t) => [index('tracks_event_idx').on(t.eventId)],
);

// ───────────── applications ─────────────
export const applications = pgTable(
  'applications',
  {
    id: id(),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: text('status').$type<ApplicationStatus>().notNull().default('review'),
    ageBand: text('age_band').notNull(),
    experience: text('experience').notNull(),
    skills: jsonb('skills').$type<string[]>().notNull().default([]),
    trackId: text('track_id')
      .notNull()
      .references(() => tracks.id),
    affiliation: text('affiliation').notNull(),
    teamPreference: text('team_preference').notNull(),
    openToTeam: boolean('open_to_team').notNull().default(false), // explicit opt-in to be suggested
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('applications_one_per_user_uq').on(t.eventId, t.userId), // no duplicate applications
    index('applications_status_idx').on(t.eventId, t.status),
    check('applications_status_ck', inList('status', APPLICATION_STATUS)),
    check('applications_age_ck', inList('age_band', ['Junior', 'Youth', 'Open'])),
  ],
);

export const applicationStatusHistory = pgTable(
  'application_status_history',
  {
    id: id(),
    applicationId: text('application_id')
      .notNull()
      .references(() => applications.id, { onDelete: 'cascade' }),
    fromStatus: text('from_status'),
    toStatus: text('to_status').notNull(),
    actorId: text('actor_id').references(() => users.id, { onDelete: 'set null' }),
    note: text('note'),
    createdAt: createdAt(),
  },
  (t) => [index('app_history_app_idx').on(t.applicationId)],
);

export const consentRecords = pgTable(
  'consent_records',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    applicationId: text('application_id').references(() => applications.id, { onDelete: 'cascade' }),
    kind: text('kind').$type<'participant_rules' | 'guardian'>().notNull(),
    policyVersion: text('policy_version').notNull(), // DRAFT policy text version — not legally reviewed
    guardianName: text('guardian_name'),
    guardianContact: text('guardian_contact'),
    verifiedAt: ts('verified_at'), // set by an organizer after checking guardian consent offline
    verifiedBy: text('verified_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [index('consent_app_idx').on(t.applicationId)],
);

// ───────────── teams ─────────────
export const teams = pgTable(
  'teams',
  {
    id: id(),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    trackId: text('track_id')
      .notNull()
      .references(() => tracks.id),
    ageBand: text('age_band').notNull(),
    createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('teams_name_uq').on(t.eventId, sql`lower(${t.name})`)],
);

export const teamMemberships = pgTable(
  'team_memberships',
  {
    id: id(),
    teamId: text('team_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'cascade' }),
    applicationId: text('application_id')
      .notNull()
      .references(() => applications.id, { onDelete: 'cascade' }),
    joinedAt: ts('joined_at').notNull().defaultNow(),
    leftAt: ts('left_at'),
  },
  (t) => [
    // A person can be an active member of at most one team.
    uniqueIndex('memberships_one_active_uq').on(t.applicationId).where(sql`${t.leftAt} is null`),
    index('memberships_team_idx').on(t.teamId),
  ],
);

export const teamInvitations = pgTable(
  'team_invitations',
  {
    id: id(),
    teamId: text('team_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'cascade' }),
    applicationId: text('application_id')
      .notNull()
      .references(() => applications.id, { onDelete: 'cascade' }),
    invitedBy: text('invited_by').references(() => users.id, { onDelete: 'set null' }),
    status: text('status').$type<'pending' | 'accepted' | 'declined' | 'withdrawn'>().notNull().default('pending'),
    createdAt: createdAt(),
    respondedAt: ts('responded_at'),
  },
  (t) => [
    uniqueIndex('invites_one_pending_uq').on(t.teamId, t.applicationId).where(sql`${t.status} = 'pending'`),
    index('invites_app_idx').on(t.applicationId),
    check('invites_status_ck', inList('status', ['pending', 'accepted', 'declined', 'withdrawn'])),
  ],
);

/** Suggestions a builder chose to hide (per user). */
export const dismissedSuggestions = pgTable(
  'dismissed_suggestions',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    applicationId: text('application_id')
      .notNull()
      .references(() => applications.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.applicationId] })],
);

// ───────────── tickets & check-in ─────────────
export const participantTickets = pgTable(
  'participant_tickets',
  {
    id: id(),
    applicationId: text('application_id')
      .notNull()
      .references(() => applications.id, { onDelete: 'cascade' }),
    token: text('token').notNull(), // opaque random identifier — contains no personal data
    checkedInAt: ts('checked_in_at'),
    checkedOutAt: ts('checked_out_at'),
    revokedAt: ts('revoked_at'),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('tickets_token_uq').on(t.token), uniqueIndex('tickets_application_uq').on(t.applicationId)],
);

export const checkInRecords = pgTable(
  'check_in_records',
  {
    id: id(),
    ticketId: text('ticket_id').references(() => participantTickets.id, { onDelete: 'set null' }),
    presentedToken: text('presented_token').notNull(),
    result: text('result').$type<'checkin' | 'duplicate' | 'invalid' | 'checkout'>().notNull(),
    crewId: text('crew_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [index('checkin_ticket_idx').on(t.ticketId), index('checkin_created_idx').on(t.createdAt)],
);

export const merchandiseInventory = pgTable('merchandise_inventory', {
  id: text('id').primaryKey(), // e.g. 'kit' (T-shirt + badge)
  eventId: text('event_id')
    .notNull()
    .references(() => events.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  total: integer('total').notNull().default(0),
});

export const merchandiseDistributions = pgTable(
  'merchandise_distributions',
  {
    id: id(),
    itemId: text('item_id')
      .notNull()
      .references(() => merchandiseInventory.id),
    applicationId: text('application_id')
      .notNull()
      .references(() => applications.id, { onDelete: 'cascade' }),
    crewId: text('crew_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('merch_once_uq').on(t.itemId, t.applicationId)],
);

export const mealDistributions = pgTable(
  'meal_distributions',
  {
    id: id(),
    applicationId: text('application_id')
      .notNull()
      .references(() => applications.id, { onDelete: 'cascade' }),
    meal: text('meal').$type<'lunch' | 'dinner'>().notNull(),
    crewId: text('crew_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('meal_once_uq').on(t.applicationId, t.meal), check('meal_ck', inList('meal', ['lunch', 'dinner']))],
);

// ───────────── equipment ─────────────
export const equipment = pgTable('equipment', {
  id: id(),
  eventId: text('event_id')
    .notNull()
    .references(() => events.id, { onDelete: 'cascade' }),
  nameMn: text('name_mn').notNull(),
  nameEn: text('name_en').notNull(),
  total: integer('total').notNull(),
  outOfService: integer('out_of_service').notNull().default(0),
  supervised: boolean('supervised').notNull().default(false),
  noteMn: text('note_mn').notNull().default(''),
  noteEn: text('note_en').notNull().default(''),
});

export const equipmentLoans = pgTable(
  'equipment_loans',
  {
    id: id(),
    equipmentId: text('equipment_id')
      .notNull()
      .references(() => equipment.id, { onDelete: 'cascade' }),
    teamId: text('team_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'cascade' }),
    lentBy: text('lent_by').references(() => users.id, { onDelete: 'set null' }),
    outAt: ts('out_at').notNull().defaultNow(),
    returnedAt: ts('returned_at'),
    conditionIn: text('condition_in').$type<'good' | 'check' | 'damaged'>(),
  },
  (t) => [index('loans_equipment_idx').on(t.equipmentId), index('loans_team_idx').on(t.teamId)],
);

// ───────────── projects ─────────────
export const projects = pgTable(
  'projects',
  {
    id: id(),
    teamId: text('team_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'cascade' }),
    status: text('status').$type<'draft' | 'submitted'>().notNull().default('draft'),
    title: text('title').notNull().default(''),
    trackId: text('track_id')
      .notNull()
      .references(() => tracks.id),
    kind: text('kind').$type<'software' | 'physical' | 'hybrid'>().notNull().default('software'),
    problem: text('problem').notNull().default(''),
    solution: text('solution').notNull().default(''),
    evidence: text('evidence').notNull().default(''),
    repoUrl: text('repo_url').notNull().default(''),
    demoUrl: text('demo_url').notNull().default(''),
    aiUse: text('ai_use').$type<'none' | 'assist' | 'significant'>().notNull().default('none'),
    aiDetail: text('ai_detail').notNull().default(''),
    priorWork: boolean('prior_work').notNull().default(false),
    priorWorkDetail: text('prior_work_detail').notNull().default(''),
    expoConsent: boolean('expo_consent').notNull().default(false),
    expoApproved: boolean('expo_approved').notNull().default(false),
    submittedAt: ts('submitted_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('projects_one_per_team_uq').on(t.teamId), check('projects_kind_ck', inList('kind', ['software', 'physical', 'hybrid']))],
);

/** Immutable snapshot written on every submit (who, when, what) — the audit trail of a submission. */
export const projectSubmissions = pgTable(
  'project_submissions',
  {
    id: id(),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    submittedBy: text('submitted_by').references(() => users.id, { onDelete: 'set null' }),
    snapshot: jsonb('snapshot').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('submissions_project_idx').on(t.projectId)],
);

export const submissionAssets = pgTable(
  'submission_assets',
  {
    id: id(),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    uploadedBy: text('uploaded_by').references(() => users.id, { onDelete: 'set null' }),
    fileName: text('file_name').notNull(),
    contentType: text('content_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    storageKey: text('storage_key').notNull(), // private object key; never a public URL
    createdAt: createdAt(),
  },
  (t) => [index('assets_project_idx').on(t.projectId), uniqueIndex('assets_key_uq').on(t.storageKey)],
);

// ───────────── judging ─────────────
export const judgeAssignments = pgTable(
  'judge_assignments',
  {
    id: id(),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    judgeId: text('judge_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: text('status').$type<'open' | 'recused'>().notNull().default('open'),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('assignments_uq').on(t.projectId, t.judgeId), index('assignments_judge_idx').on(t.judgeId)],
);

export const judgeConflicts = pgTable(
  'judge_conflicts',
  {
    id: id(),
    assignmentId: text('assignment_id')
      .notNull()
      .references(() => judgeAssignments.id, { onDelete: 'cascade' }),
    reason: text('reason').notNull(),
    declaredBy: text('declared_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('conflicts_assignment_uq').on(t.assignmentId)],
);

export const judgeScores = pgTable(
  'judge_scores',
  {
    id: id(),
    assignmentId: text('assignment_id')
      .notNull()
      .references(() => judgeAssignments.id, { onDelete: 'cascade' }),
    prototype: integer('prototype'),
    innovation: integer('innovation'),
    value: integer('value'),
    feasibility: integer('feasibility'),
    demo: integer('demo'),
    note: text('note').notNull().default(''),
    status: text('status').$type<'draft' | 'locked'>().notNull().default('draft'),
    lockedAt: ts('locked_at'),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('scores_assignment_uq').on(t.assignmentId),
    // Rubric maxima are enforced by the database as well as by the API: 30 / 25 / 20 / 15 / 10.
    check('scores_prototype_ck', sql`${t.prototype} is null or ${t.prototype} between 0 and 30`),
    check('scores_innovation_ck', sql`${t.innovation} is null or ${t.innovation} between 0 and 25`),
    check('scores_value_ck', sql`${t.value} is null or ${t.value} between 0 and 20`),
    check('scores_feasibility_ck', sql`${t.feasibility} is null or ${t.feasibility} between 0 and 15`),
    check('scores_demo_ck', sql`${t.demo} is null or ${t.demo} between 0 and 10`),
  ],
);

// ───────────── communication & audit ─────────────
export const announcements = pgTable('announcements', {
  id: id(),
  eventId: text('event_id')
    .notNull()
    .references(() => events.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  body: text('body').notNull(),
  audience: text('audience').$type<'all' | 'builders' | 'crew' | 'judges'>().notNull().default('all'),
  authorId: text('author_id').references(() => users.id, { onDelete: 'set null' }),
  publishedAt: ts('published_at').notNull().defaultNow(),
});

export const notifications = pgTable(
  'notifications',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    messageMn: text('message_mn').notNull(),
    messageEn: text('message_en').notNull(),
    readAt: ts('read_at'),
    createdAt: createdAt(),
  },
  (t) => [index('notifications_user_idx').on(t.userId, t.createdAt)],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: id(),
    actorId: text('actor_id').references(() => users.id, { onDelete: 'set null' }),
    kind: text('kind').notNull(),
    entity: text('entity'),
    entityId: text('entity_id'),
    messageMn: text('message_mn').notNull(),
    messageEn: text('message_en').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('audit_created_idx').on(t.createdAt), index('audit_kind_idx').on(t.kind)],
);

/** Outgoing email queue. Without a configured provider, mail stays here (visible to admins in dev). */
export const emailOutbox = pgTable('email_outbox', {
  id: id(),
  toEmail: text('to_email').notNull(),
  subject: text('subject').notNull(),
  body: text('body').notNull(),
  /** Which transport handled it: smtp, resend, or none (no provider configured — nothing was delivered). */
  transport: text('transport').notNull().default('none'),
  sentAt: ts('sent_at'),
  error: text('error'),
  createdAt: createdAt(),
});

/** Fixed-window rate limiting shared by all server instances. */
export const rateLimits = pgTable('rate_limits', {
  key: text('key').primaryKey(),
  count: integer('count').notNull().default(0),
  resetAt: ts('reset_at').notNull(),
});

export const supportRequests = pgTable('support_requests', {
  id: id(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  kind: text('kind').$type<'help' | 'mentor' | 'equipment'>().notNull(),
  message: text('message').notNull(),
  answer: text('answer'),
  resolvedAt: ts('resolved_at'),
  createdAt: createdAt(),
}, (t) => [
  index('support_requests_owner_idx').on(t.userId, t.createdAt),
  check('support_requests_kind_ck', inList('kind', ['help', 'mentor', 'equipment'])),
]);

export const enrollmentDrafts = pgTable('enrollment_drafts', {
  userId: text('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  answers: jsonb('answers').notNull(),
  updatedAt: updatedAt(),
});
