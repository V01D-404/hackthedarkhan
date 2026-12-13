// Tables for the judging stage work package (migration 0028_judging_stage).
import { sql } from 'drizzle-orm';
import { check, foreignKey, index, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { users } from './schema';
import { events, osRounds, osTeams } from './os-schema';
import type { JudgeConflictCategory } from '@/lib/darkhan-judging';

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

/** A judge's conflict with a team. Excludes the judge from that team in every round. */
export const osJudgeConflicts = pgTable('os_judge_conflicts', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  eventId: text('event_id').notNull().references(() => events.id),
  judgeId: text('judge_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  teamId: text('team_id').notNull(),
  category: text('category').$type<JudgeConflictCategory>().notNull(),
  note: text('note').notNull().default(''),
  recordedBy: text('recorded_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: ts('created_at').notNull().defaultNow(),
}, (t) => [
  foreignKey({ columns: [t.eventId, t.teamId], foreignColumns: [osTeams.eventId, osTeams.id] }).onDelete('cascade'),
  uniqueIndex('os_judge_conflicts_uq').on(t.eventId, t.judgeId, t.teamId),
  index('os_judge_conflicts_team_idx').on(t.eventId, t.teamId),
  check('os_judge_conflicts_category_check', sql`${t.category} in ('mentored', 'family', 'financial', 'organisation', 'school', 'other')`),
]);

/** Private school affiliation of a judge (organizer-only), used to detect same-school conflicts. */
export const osJudgeSchools = pgTable('os_judge_schools', {
  eventId: text('event_id').notNull().references(() => events.id),
  judgeId: text('judge_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  schoolKey: text('school_key').notNull(),
  recordedBy: text('recorded_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: ts('created_at').notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.eventId, t.judgeId] })]);

/** Recorded, reasoned order for an exact tie left after both rubric tie-breaks. */
export const osTieDecisions = pgTable('os_tie_decisions', {
  id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  eventId: text('event_id').notNull().references(() => events.id),
  roundId: text('round_id').notNull().references(() => osRounds.id),
  groupKey: text('group_key').notNull(),
  ordered: jsonb('ordered').$type<string[]>().notNull(),
  reason: text('reason').notNull(),
  decidedBy: text('decided_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: ts('created_at').notNull().defaultNow(),
}, (t) => [uniqueIndex('os_tie_decisions_uq').on(t.roundId, t.groupKey)]);
