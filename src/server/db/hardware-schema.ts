// Tables for the hardware booths work package (migration 0027_hardware_booths).
// Hardware kits, 3D printer slots, engineering material declarations and category-change requests.
// Capacity rules are enforced by the server under row locks and again by the database triggers in 0027.
import { boolean, foreignKey, index, integer, pgTable, primaryKey, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './schema';
import { events, osProjects, osTeams } from './os-schema';
import type { ReservationState } from '@/lib/darkhan-hardware';

const id = () => text('id').primaryKey().$defaultFn(() => crypto.randomUUID());
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });
const by = (name: string) => text(name).references(() => users.id, { onDelete: 'set null' });

export const osHwItems = pgTable(
  'os_hw_items',
  {
    id: id(),
    eventId: text('event_id').notNull().references(() => events.id),
    name: text('name').notNull(),
    note: text('note').notNull().default(''),
    total: integer('total').notNull(),
    teamLimit: integer('team_limit').notNull().default(1),
    supervised: boolean('supervised').notNull().default(false),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [uniqueIndex('os_hw_item_name_uq').on(t.eventId, sql`lower(${t.name})`)],
);

const lifecycle = {
  status: text('status').$type<ReservationState>().notNull().default('reserved'),
  reservedBy: by('reserved_by'),
  createdAt: ts('created_at').notNull().defaultNow(),
  handedOutAt: ts('handed_out_at'),
  handedOutBy: by('handed_out_by'),
  closedAt: ts('closed_at'),
  closedBy: by('closed_by'),
};

export const osHwReservations = pgTable(
  'os_hw_reservations',
  {
    id: id(),
    eventId: text('event_id').notNull(),
    itemId: text('item_id').notNull(),
    teamId: text('team_id').notNull(),
    quantity: integer('quantity').notNull().default(1),
    ...lifecycle,
  },
  (t) => [
    foreignKey({ columns: [t.eventId, t.itemId], foreignColumns: [osHwItems.eventId, osHwItems.id] }),
    foreignKey({ columns: [t.eventId, t.teamId], foreignColumns: [osTeams.eventId, osTeams.id] }).onDelete('cascade'),
    index('os_hw_res_team_idx').on(t.eventId, t.teamId),
  ],
);

export const osPrinterSlots = pgTable('os_printer_slots', {
  id: id(),
  eventId: text('event_id').notNull().references(() => events.id),
  printer: text('printer').notNull(),
  startsAt: ts('starts_at').notNull(),
  endsAt: ts('ends_at').notNull(),
  note: text('note').notNull().default(''),
  closedAt: ts('closed_at'),
  createdBy: by('created_by'),
  createdAt: ts('created_at').notNull().defaultNow(),
});

export const osPrinterBookings = pgTable(
  'os_printer_bookings',
  {
    id: id(),
    eventId: text('event_id').notNull(),
    slotId: text('slot_id').notNull(),
    teamId: text('team_id').notNull(),
    ...lifecycle,
  },
  (t) => [
    foreignKey({ columns: [t.eventId, t.slotId], foreignColumns: [osPrinterSlots.eventId, osPrinterSlots.id] }),
    foreignKey({ columns: [t.eventId, t.teamId], foreignColumns: [osTeams.eventId, osTeams.id] }).onDelete('cascade'),
    index('os_printer_booking_team_idx').on(t.eventId, t.teamId),
  ],
);

export const osMaterials = pgTable(
  'os_materials',
  {
    eventId: text('event_id').notNull(),
    teamId: text('team_id').notNull(),
    parts: text('parts').notNull().default(''),
    tools: text('tools').notNull().default(''),
    risky: boolean('risky').notNull().default(false),
    revision: integer('revision').notNull().default(1),
    updatedBy: by('updated_by'),
    updatedAt: ts('updated_at').notNull().defaultNow(),
    reviewedAt: ts('reviewed_at'),
    reviewedBy: by('reviewed_by'),
    reviewNote: text('review_note').notNull().default(''),
  },
  (t) => [
    primaryKey({ columns: [t.eventId, t.teamId] }),
    foreignKey({ columns: [t.eventId, t.teamId], foreignColumns: [osTeams.eventId, osTeams.id] }).onDelete('cascade'),
  ],
);

export const osCategoryChanges = pgTable(
  'os_category_changes',
  {
    id: id(),
    eventId: text('event_id').notNull(),
    projectId: text('project_id').notNull(),
    fromCategory: text('from_category').$type<'digital' | 'engineering' | 'open'>().notNull(),
    toCategory: text('to_category').$type<'digital' | 'engineering' | 'open'>().notNull(),
    reason: text('reason').notNull(),
    status: text('status').$type<'pending' | 'approved' | 'rejected' | 'withdrawn'>().notNull().default('pending'),
    requestedBy: by('requested_by'),
    createdAt: ts('created_at').notNull().defaultNow(),
    decidedBy: by('decided_by'),
    decidedAt: ts('decided_at'),
  },
  (t) => [
    foreignKey({ columns: [t.eventId, t.projectId], foreignColumns: [osProjects.eventId, osProjects.id] }).onDelete('cascade'),
  ],
);
