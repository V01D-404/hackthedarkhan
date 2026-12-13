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
    /** TOTP (RFC 6238) shared secret, base32. Required for staff actions once enabled. */
    totpSecret: text('totp_secret'),
    totpEnabledAt: ts('totp_enabled_at'),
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
    staffAuthorized: boolean('staff_authorized').notNull().default(false),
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
    /** When this session passed a second factor (TOTP). Staff permissions need it. */
    mfaAt: ts('mfa_at'),
    createdAt: createdAt(),
    lastSeenAt: ts('last_seen_at').notNull().defaultNow(),
  },
  (t) => [uniqueIndex('sessions_token_uq').on(t.tokenHash), index('sessions_user_idx').on(t.userId)],
);

// A one-use workspace handoff becomes an independent host-scoped credential after redemption.
export const workspaceSessions = pgTable('workspace_sessions', {
  codeHash: text('code_hash').primaryKey(),
  sessionId: text('session_id').notNull().references(() => sessions.id, { onDelete: 'cascade' }),
  host: text('host').notNull(),
  challenge: text('challenge').notNull(),
  expiresAt: ts('expires_at').notNull(),
  tokenHash: text('token_hash'),
}, (t) => [
  uniqueIndex('workspace_sessions_token_uq').on(t.tokenHash),
  index('workspace_sessions_expiry_idx').on(t.expiresAt),
  index('workspace_sessions_session_idx').on(t.sessionId),
]);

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
    eventApplicationsApproved: boolean('event_applications_approved').notNull().default(false),
    matchingApproved: boolean('matching_approved').notNull().default(false),
    submissionsApproved: boolean('submissions_approved').notNull().default(false),
    judgingApproved: boolean('judging_approved').notNull().default(false),
    publicSignupApproved: boolean('public_signup_approved').notNull().default(false),
    schedulePublished: boolean('schedule_published').notNull().default(false),
    skillOrder:jsonb('mentor_skill_order').$type<number[]>(),
    schoolLimit: integer("school_limit"), lastApplication: integer("last_application").notNull().default(0), lastBooth: integer("last_booth").notNull().default(0), teamLimit: integer("team_limit"),
    capacity: integer('capacity').notNull().default(80), // provisional planning benchmark
    maxTeamSize: integer('max_team_size').notNull().default(4),
    submissionsLocked: boolean('submissions_locked').notNull().default(false),
    submissionDeadline: ts('submission_deadline'), // enforced server-side when set
    guideEnabled: boolean('guide_enabled').notNull().default(false),
    resultsPublished: boolean('results_published').notNull().default(false),
    allowLeaveTeamAfterSubmit: boolean('allow_leave_team_after_submit').notNull().default(false),
    // Event facts stay unconfirmed until an organizer marks them confirmed.
    venueName: text('venue_name').notNull().default(''),
    venueConfirmed: boolean('venue_confirmed').notNull().default(false),
    eventDate: text('event_date').notNull().default(''), // YYYY-MM-DD, provisional until confirmed
    dateConfirmed: boolean('date_confirmed').notNull().default(false),
    eventEndsAt: ts('event_ends_at'), // retention clocks start here
    teamsUrl: text('teams_url').notNull().default(''),
    discordUrl: text('discord_url').notNull().default(''),
    stageMessage: text('stage_message').notNull().default(''),
    countdownTo: ts('countdown_to'),
    // AI budgets. Everything is off by default and works without a key.
    aiReviewEnabled: boolean('ai_review_enabled').notNull().default(false),
    aiMatchingEnabled: boolean('ai_matching_enabled').notNull().default(false),
    aiReviewDailyLimit: integer('ai_review_daily_limit').notNull().default(20),
    aiMatchingDailyLimit: integer('ai_matching_daily_limit').notNull().default(5),
    guideDailyLimit: integer('guide_daily_limit').notNull().default(100),
    guideCallerLimit: integer('guide_caller_limit').notNull().default(10),
    // Proposed retention (days after event end) — reviewable, not legal advice.
    retentionSensitiveDays: integer('retention_sensitive_days').notNull().default(30),
    retentionBasicDays: integer('retention_basic_days').notNull().default(90),
    legalHold: boolean('legal_hold').notNull().default(false),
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
    nameEn: text('name_en').notNull().default(''),
    archived: boolean('archived').notNull().default(false),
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
    // ── detailed registration (non-sensitive; organizers only) ──
    legalName: text('legal_name').notNull().default(''),
    phone: text('phone').notNull().default(''),
    education: text('education').notNull().default(''), // school | university | employed | independent
    organization: text('organization').notNull().default(''),
    grade: text('grade').notNull().default(''),
    province: text('province').notNull().default(''),
    city: text('city').notNull().default(''),
    travel: text('travel').notNull().default('local'), // local | travelling
    transport: text('transport').notNull().default(''),
    arrival: text('arrival').notNull().default(''),
    departure: text('departure').notNull().default(''),
    travelHelp: boolean('travel_help').notNull().default(false),
    interests: jsonb('interests').$type<string[]>().notNull().default([]),
    teamCode: text('team_code').notNull().default(''),
    eventDayMatching: boolean('event_day_matching').notNull().default(false), // willing to be matched on the day
    matchOptIn: boolean('match_opt_in').notNull().default(false), // confirmed on the day, after check-in
    foodPreference: text('food_preference').notNull().default('standard'),
    tshirtSize: text('tshirt_size').notNull().default(''),
    mediaConsent: boolean('media_consent').notNull().default(false), // optional, separate, withdrawable
    expoPermission: boolean('expo_permission').notNull().default(false), // optional, separate, withdrawable
    crossBorderConsent: boolean('cross_border_consent').notNull().default(false),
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
    // Guardian e-consent: a link goes to the guardian's own address; their confirmation is recorded
    // separately from the organizer's independent verification (call-back or written form).
    guardianEmail: text('guardian_email'),
    guardianRelation: text('guardian_relation'),
    tokenHash: text('token_hash'),
    tokenExpiresAt: ts('token_expires_at'),
    confirmedAt: ts('confirmed_at'),
    confirmedName: text('confirmed_name'),
    method: text('method'), // email_link | written | in_person
    withdrawnAt: ts('withdrawn_at'),
    createdAt: createdAt(),
  },
  (t) => [index('consent_app_idx').on(t.applicationId), uniqueIndex('consent_token_uq').on(t.tokenHash)],
);

/** Restricted participant data: health, dietary, accessibility, emergency. Never public, never in AI prompts. */
export const participantSensitive = pgTable('participant_sensitive', {
  applicationId: text('application_id').primaryKey().references(() => applications.id, { onDelete: 'cascade' }),
  allergies: text('allergies').notNull().default(''),
  dietary: text('dietary').notNull().default(''),
  accessibility: text('accessibility').notNull().default(''),
  comfort: text('comfort').notNull().default(''),
  emergencyName: text('emergency_name').notNull().default(''),
  emergencyPhone: text('emergency_phone').notNull().default(''),
  emergencyRelation: text('emergency_relation').notNull().default(''),
  minorArrangement: text('minor_arrangement').notNull().default(''), // drop-off / pick-up plan
  updatedAt: updatedAt(),
});

/** Versioned event policies. Texts stay DRAFT until an administrator approves a version. */
export const eventPolicies = pgTable('event_policies', {
  id: id(),
  kind: text('kind').$type<'rules' | 'privacy' | 'guardian' | 'media' | 'cross_border' | 'safeguarding'>().notNull(),
  version: text('version').notNull(),
  titleMn: text('title_mn').notNull(),
  titleEn: text('title_en').notNull(),
  bodyMn: text('body_mn').notNull(),
  bodyEn: text('body_en').notNull(),
  status: text('status').$type<'draft' | 'approved' | 'retired'>().notNull().default('draft'),
  approvedBy: text('approved_by').references(() => users.id, { onDelete: 'set null' }),
  approvedAt: ts('approved_at'),
  createdAt: createdAt(),
}, (t) => [uniqueIndex('policies_kind_version_uq').on(t.kind, t.version)]);

/** Staff duties narrow what crew may read (food sees allergies, safety sees emergency contacts…). */
export const DUTIES = ['checkin', 'food', 'merch', 'equipment', 'safety', 'mentor', 'stage', 'finance', 'operations', 'marketing'] as const;
export type Duty = (typeof DUTIES)[number];
export const userDuties = pgTable('user_duties', {
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  duty: text('duty').$type<Duty>().notNull(),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.userId, t.duty] })]);

/** Single-use invitations that let named people create an account while public sign-up stays closed. */
export const inviteCodes = pgTable('invite_codes', {
  id: id(),
  codeHash: text('code_hash').notNull(),
  email: text('email').notNull(), // the invitation is bound to this address
  note: text('note').notNull().default(''),
  createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
  expiresAt: ts('expires_at').notNull(),
  usedAt: ts('used_at'),
  usedBy: text('used_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
}, (t) => [uniqueIndex('invite_codes_hash_uq').on(t.codeHash)]);

/** Access / correction / export / deletion / withdrawal requests. */
export const dataRequests = pgTable('data_requests', {
  id: id(),
  userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
  kind: text('kind').$type<'access' | 'correction' | 'deletion' | 'withdrawal'>().notNull(),
  detail: text('detail').notNull().default(''),
  status: text('status').$type<'open' | 'done' | 'refused'>().notNull().default('open'),
  resolution: text('resolution').notNull().default(''),
  resolvedBy: text('resolved_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
  resolvedAt: ts('resolved_at'),
});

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
    /** Short code a teammate can enter in the registration form. */
    joinCode: text('join_code'),
    recruiting: boolean('recruiting').notNull().default(false),
    recruitingSkills: jsonb('recruiting_skills').$type<string[]>().notNull().default([]),
    tableId: text('table_id'),
    formedBy: text('formed_by').notNull().default('participants'), // participants | matching
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('teams_name_uq').on(t.eventId, sql`lower(${t.name})`),
    uniqueIndex('teams_join_code_uq').on(t.joinCode),
    uniqueIndex('teams_table_uq').on(t.tableId),
  ],
);

export const teamJoinRequests = pgTable('team_join_requests', {
  teamId: text('team_id').notNull().references(() => teams.id, { onDelete: 'cascade' }),
  applicationId: text('application_id').notNull().references(() => applications.id, { onDelete: 'cascade' }),
  status: text('status').$type<'pending' | 'invited' | 'declined' | 'withdrawn'>().notNull().default('pending'),
  createdAt: createdAt(),
}, (t) => [
  primaryKey({ columns: [t.teamId, t.applicationId] }),
  index('team_join_requests_application_idx').on(t.applicationId),
  check('team_join_requests_status_check', inList('status', ['pending', 'invited', 'declined', 'withdrawn'])),
]);

export const venueTables = pgTable('venue_tables', {
  id: id(),
  eventId: text('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  label: text('label').notNull(),
  zone: text('zone').notNull().default(''),
  seats: integer('seats').notNull().default(4),
}, (t) => [uniqueIndex('venue_tables_label_uq').on(t.eventId, t.label)]);

// ───────────── event-day team formation ─────────────
export const matchingSessions = pgTable('matching_sessions', {
  id: id(),
  eventId: text('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  status: text('status').$type<'proposed' | 'finalized' | 'cancelled'>().notNull().default('proposed'),
  poolSize: integer('pool_size').notNull().default(0),
  aiRanked: boolean('ai_ranked').notNull().default(false),
  createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
  finalizedAt: ts('finalized_at'),
});

export const matchingProposals = pgTable('matching_proposals', {
  id: id(),
  sessionId: text('session_id').notNull().references(() => matchingSessions.id, { onDelete: 'cascade' }),
  trackId: text('track_id').notNull(),
  ageBand: text('age_band').notNull(),
  memberIds: jsonb('member_ids').$type<string[]>().notNull(), // application ids
  score: integer('score').notNull().default(0),
  rationaleMn: text('rationale_mn').notNull().default(''),
  rationaleEn: text('rationale_en').notNull().default(''),
  status: text('status').$type<'pending' | 'confirmed' | 'dissolved'>().notNull().default('pending'),
  teamId: text('team_id').references(() => teams.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
}, (t) => [index('proposals_session_idx').on(t.sessionId)]);

export const matchingResponses = pgTable('matching_responses', {
  proposalId: text('proposal_id').notNull().references(() => matchingProposals.id, { onDelete: 'cascade' }),
  applicationId: text('application_id').notNull().references(() => applications.id, { onDelete: 'cascade' }),
  response: text('response').$type<'accept' | 'decline'>().notNull(),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.proposalId, t.applicationId] })]);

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
    note: text('note').notNull().default(''), // e.g. minor handover: who collected the participant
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
    innovation: text('innovation').notNull().default(''),
    videoUrl: text('video_url').notNull().default(''),
    /** Team consent for judges to send an allow-listed slice of the repository to Claude. */
    aiReviewConsent: boolean('ai_review_consent').notNull().default(false),
    revision: integer('revision').notNull().default(0), // bumped on every submit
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
    safetyStatus: text('safety_status').$type<'pending' | 'cleared' | 'rejected'>().notNull().default('pending'),
    createdAt: createdAt(),
  },
  (t) => [index('assets_project_idx').on(t.projectId), uniqueIndex('assets_key_uq').on(t.storageKey), check('assets_safety_status_ck', inList('safety_status', ['pending', 'cleared', 'rejected']))],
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
    /** Equivalent human evidence review for every project type (software, hardware, concepts). */
    evidence: jsonb('evidence').$type<Record<string, boolean>>().notNull().default({}),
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

/** Cached Claude-assisted technical observations. Advisory only; a human reviewer must verify. */
export const aiReviews = pgTable('ai_reviews', {
  id: id(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  revision: integer('revision').notNull(),
  model: text('model').notNull(),
  rubricVersion: text('rubric_version').notNull(),
  status: text('status').$type<'pending' | 'complete' | 'failed'>().notNull().default('pending'),
  result: jsonb('result'),
  inputFiles: jsonb('input_files').$type<{ path: string; bytes: number }[]>().notNull().default([]),
  error: text('error'),
  tokens: integer('tokens').notNull().default(0),
  requestedBy: text('requested_by').references(() => users.id, { onDelete: 'set null' }),
  verifiedBy: text('verified_by').references(() => users.id, { onDelete: 'set null' }),
  verifiedAt: ts('verified_at'),
  verifierNote: text('verifier_note').notNull().default(''),
  createdAt: createdAt(),
}, (t) => [uniqueIndex('ai_reviews_cache_uq').on(t.projectId, t.revision, t.model, t.rubricVersion)]);

/** Category winners and the Grand Prize. One per (kind, track). */
export const awards = pgTable('awards', {
  id: id(),
  eventId: text('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  kind: text('kind').$type<'category' | 'grand'>().notNull(),
  trackId: text('track_id').notNull().default(''), // '' for the Grand Prize
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  decidedBy: text('decided_by').references(() => users.id, { onDelete: 'set null' }),
  note: text('note').notNull().default(''),
  createdAt: createdAt(),
}, (t) => [uniqueIndex('awards_slot_uq').on(t.eventId, t.kind, t.trackId)]);

/** Verifiable certificates, issued only after results are published. */
export const certificates = pgTable('certificates', {
  id: id(),
  code: text('code').notNull(), // public verification code (random, no personal data)
  applicationId: text('application_id').notNull().references(() => applications.id, { onDelete: 'cascade' }),
  kind: text('kind').$type<'participation' | 'category' | 'grand'>().notNull(),
  holderName: text('holder_name').notNull(),
  projectTitle: text('project_title').notNull().default(''),
  trackId: text('track_id').notNull().default(''),
  issuedBy: text('issued_by').references(() => users.id, { onDelete: 'set null' }),
  revokedAt: ts('revoked_at'),
  createdAt: createdAt(),
}, (t) => [uniqueIndex('certificates_code_uq').on(t.code), uniqueIndex('certificates_once_uq').on(t.applicationId, t.kind)]);

// ───────────── operations, partners, finance ─────────────
export const incidents = pgTable('incidents', {
  id: id(),
  eventId: text('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  severity: text('severity').$type<'low' | 'medium' | 'high'>().notNull().default('low'),
  category: text('category').notNull(), // safety | health | conduct | property | other
  summary: text('summary').notNull(),
  detail: text('detail').notNull().default(''),
  status: text('status').$type<'open' | 'resolved'>().notNull().default('open'),
  resolution: text('resolution').notNull().default(''),
  reportedBy: text('reported_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
  resolvedAt: ts('resolved_at'),
});

export const schoolInvitations = pgTable('school_invitations', {
  id: id(),
  eventId: text('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  kind: text('kind').$type<'school' | 'university' | 'college' | 'other'>().notNull().default('school'),
  city: text('city').notNull().default(''),
  contact: text('contact').notNull().default(''),
  status: text('status').$type<'planned' | 'invited' | 'confirmed' | 'declined'>().notNull().default('planned'),
  note: text('note').notNull().default(''),
  updatedAt: updatedAt(),
});

export const sponsors = pgTable('sponsors', {
  id: id(),
  eventId: text('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  tier: text('tier').notNull().default('partner'), // main | partner | in_kind | community
  status: text('status').$type<'prospect' | 'contacted' | 'negotiating' | 'approved' | 'declined'>().notNull().default('prospect'),
  /** Shown on the public site only when approved AND explicitly published. */
  publicVisible: boolean('public_visible').notNull().default(false),
  website: text('website').notNull().default(''),
  contact: text('contact').notNull().default(''),
  pledgedMnt: integer('pledged_mnt').notNull().default(0),
  inKind: text('in_kind').notNull().default(''),
  booth: text('booth').notNull().default(''),
  note: text('note').notNull().default(''),
  updatedAt: updatedAt(),
});

export const sponsorDeliverables = pgTable('sponsor_deliverables', {
  id: id(),
  sponsorId: text('sponsor_id').notNull().references(() => sponsors.id, { onDelete: 'cascade' }),
  description: text('description').notNull(),
  dueDate: text('due_date').notNull().default(''),
  done: boolean('done').notNull().default(false),
});

export const budgetLines = pgTable('budget_lines', {
  id: id(),
  eventId: text('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  department: text('department').notNull(), // operations | marketing | technology | prizes | merch | food | other
  item: text('item').notNull(),
  plannedMnt: integer('planned_mnt').notNull().default(0),
  approved: boolean('approved').notNull().default(false),
  note: text('note').notNull().default(''),
});

export const expenses = pgTable('expenses', {
  id: id(),
  eventId: text('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  budgetLineId: text('budget_line_id').references(() => budgetLines.id, { onDelete: 'set null' }),
  department: text('department').notNull(),
  description: text('description').notNull(),
  amountMnt: integer('amount_mnt').notNull(),
  spentOn: text('spent_on').notNull().default(''),
  receiptRef: text('receipt_ref').notNull().default(''),
  recordedBy: text('recorded_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
}, (t) => [check('expenses_amount_ck', sql`${t.amountMnt} >= 0`)]);

export const funding = pgTable('funding', {
  id: id(),
  eventId: text('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  source: text('source').notNull(),
  kind: text('kind').notNull().default('sponsor'), // sponsor | institution | grant | other
  status: text('status').$type<'pledged' | 'received'>().notNull().default('pledged'),
  amountMnt: integer('amount_mnt').notNull().default(0),
  note: text('note').notNull().default(''),
  createdAt: createdAt(),
});

export const scheduleItems = pgTable('schedule_items', {
  id: id(),
  eventId: text('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  startsAt: text('starts_at').notNull(), // HH:MM local
  titleMn: text('title_mn').notNull(),
  titleEn: text('title_en').notNull(),
  position: integer('position').notNull().default(0),
});

/** Moderated community Q&A. Nothing is public until an organizer approves it. */
export const qaPosts = pgTable('qa_posts', {
  id: id(),
  eventId: text('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  authorId: text('author_id').references(() => users.id, { onDelete: 'set null' }),
  question: text('question').notNull(),
  answer: text('answer').notNull().default(''),
  status: text('status').$type<'pending' | 'approved' | 'hidden'>().notNull().default('pending'),
  moderatedBy: text('moderated_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
}, (t) => [index('qa_status_idx').on(t.status)]);

export const contentReports = pgTable('content_reports', {
  id: id(),
  postId: text('post_id').notNull().references(() => qaPosts.id, { onDelete: 'cascade' }),
  reporterId: text('reporter_id').references(() => users.id, { onDelete: 'set null' }),
  reason: text('reason').notNull(),
  status: text('status').$type<'open' | 'closed'>().notNull().default('open'),
  createdAt: createdAt(),
}, (t) => [uniqueIndex('reports_once_uq').on(t.postId, t.reporterId)]);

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
  loanId: text('loan_id').references(() => equipmentLoans.id, { onDelete: 'set null' }),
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
