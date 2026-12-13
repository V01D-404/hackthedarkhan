// Tables for the teams + mentors work package (migration 0026_teams_mentors).
import { sql } from 'drizzle-orm';
import { boolean, check, foreignKey, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { users } from './schema';
import { events, osApplications, osTeams } from './os-schema';

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });
export type TeamCategory = 'digital' | 'engineering' | 'open';

/** Discovery profile of a team: skills wanted, planned category, organizer hold on automatic mentor assignment. */
export const osTeamProfiles = pgTable('os_team_profiles', {
  eventId: text('event_id').notNull(),
  teamId: text('team_id').notNull(),
  wanted: jsonb('wanted').$type<string[]>().notNull().default([]),
  category: text('category').$type<TeamCategory>(),
  mentorHold: boolean('mentor_hold').notNull().default(false),
  updatedAt: ts('updated_at').notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.eventId, t.teamId] }),
  foreignKey({ columns: [t.eventId, t.teamId], foreignColumns: [osTeams.eventId, osTeams.id] }).onDelete('cascade'),
  check('os_team_profiles_wanted_check', sql`jsonb_typeof(${t.wanted}) = 'array' AND jsonb_array_length(${t.wanted}) <= 6`),
  check('os_team_profiles_category_check', sql`${t.category} IN ('digital', 'engineering', 'open')`),
]);

/** Explicit discovery opt-in/out of a solo student. Without a row, the application plan «Баг хайж байна» opts in. */
export const osTeamSeekers = pgTable('os_team_seekers', {
  eventId: text('event_id').notNull(),
  userId: text('user_id').notNull(),
  visible: boolean('visible').notNull(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.eventId, t.userId] }),
  foreignKey({ columns: [t.eventId, t.userId], foreignColumns: [osApplications.eventId, osApplications.userId] }).onDelete('cascade'),
]);

export const osTeamSuggestions = pgTable('os_team_suggestions', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  eventId: text('event_id').notNull().references(() => events.id),
  name: text('name').notNull(),
  category: text('category').$type<TeamCategory>(),
  state: text('state').$type<'pending' | 'formed' | 'cancelled'>().notNull().default('pending'),
  reason: text('reason'),
  teamId: text('team_id'),
  createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: ts('created_at').notNull().defaultNow(),
  decidedAt: ts('decided_at'),
}, (t) => [
  index('os_team_suggestions_event_idx').on(t.eventId, t.state, t.createdAt),
  check('os_team_suggestions_name_check', sql`length(${t.name}) BETWEEN 2 AND 80`),
  check('os_team_suggestions_category_check', sql`${t.category} IN ('digital', 'engineering', 'open')`),
  check('os_team_suggestions_state_check', sql`${t.state} IN ('pending', 'formed', 'cancelled')`),
  check('os_team_suggestions_reason_check', sql`${t.reason} IS NULL OR length(${t.reason}) <= 40`),
]);

export const osTeamSuggestionMembers = pgTable('os_team_suggestion_members', {
  suggestionId: text('suggestion_id').notNull().references(() => osTeamSuggestions.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  position: integer('position').notNull(),
  answer: text('answer').$type<'pending' | 'accepted' | 'declined'>().notNull().default('pending'),
  answeredAt: ts('answered_at'),
}, (t) => [
  primaryKey({ columns: [t.suggestionId, t.userId] }),
  uniqueIndex('os_team_suggestion_members_suggestion_id_position_key').on(t.suggestionId, t.position),
  index('os_team_suggestion_members_user_idx').on(t.userId),
  check('os_team_suggestion_members_position_check', sql`${t.position} BETWEEN 0 AND 3`),
  check('os_team_suggestion_members_answer_check', sql`${t.answer} IN ('pending', 'accepted', 'declined')`),
]);

/** Mentor focus categories for the automatic assignment. */
export const osMentorFocus = pgTable('os_mentor_focus', {
  eventId: text('event_id').notNull().references(() => events.id),
  mentorId: text('mentor_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  categories: jsonb('categories').$type<TeamCategory[]>().notNull().default([]),
}, (t) => [
  primaryKey({ columns: [t.eventId, t.mentorId] }),
  check('os_mentor_focus_categories_check', sql`jsonb_typeof(${t.categories}) = 'array' AND jsonb_array_length(${t.categories}) <= 3`),
]);
