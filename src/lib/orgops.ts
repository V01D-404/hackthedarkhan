// Organizer operations: shared input contract and pure task-board logic (plain module: server + client).
import { z } from 'zod';
import { display } from './darkhan';

export const PRIORITIES = [1, 2, 3, 4] as const;
export const priorityLabels: Record<number, string> = { 1: 'P1 · Яаралтай', 2: 'P2 · Өндөр', 3: 'P3 · Дунд', 4: 'P4 · Энгийн' };
export const TASK_VIEWS = { mine: 'Минийх', all: 'Бүгд', overdue: 'Хугацаа хэтэрсэн', done: 'Дууссан' } as const;
export type TaskView = keyof typeof TASK_VIEWS;
export const LOGO_TYPES = ['image/png', 'image/webp', 'image/svg+xml'] as const;
export const LOGO_MAX_BYTES = 512 * 1024;
export const LOGO_MAX_SIDE = 2048;
export const LOGO_MIN_SIDE = 16;
export const LOGO_STATUS = { pending: 'Хянагдаж байна', approved: 'Батлагдсан · нийтэд харагдана', rejected: 'Татгалзсан' } as const;
/** Ulaanbaatar has no DST: every due date is interpreted at +08:00. */
export const UB_OFFSET = '+08:00';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const due = z
  .object({ date, time: time.optional() })
  .strict()
  .refine((d) => !Number.isNaN(dueInstant(d).getTime()), 'date')
  .nullable();
const taskFields = {
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000).default(''),
  assigneeId: z.string().uuid().nullable().default(null),
  priority: z.number().int().min(1).max(4).default(4),
  due: due.default(null),
};
const asset = z.string().regex(/^[a-zA-Z0-9_-]+\.png$/);
const link = z.union([
  z.literal(''),
  z
    .url({ protocol: /^https$/ })
    .max(300)
    .refine((x) => !new URL(x).username && !new URL(x).password),
]);
export const orgopsInput = z.discriminatedUnion('op', [
  z.object({ op: z.literal('task-create'), ...taskFields }).strict(),
  z.object({ op: z.literal('task-update'), id: z.string().uuid(), ...taskFields }).strict(),
  z.object({ op: z.literal('task-complete'), id: z.string().uuid(), done: z.boolean() }).strict(),
  z.object({ op: z.literal('task-delete'), id: z.string().uuid() }).strict(),
  z
    .object({
      op: z.literal('logo-review'),
      asset,
      decision: z.enum(['approved', 'rejected', 'pending']),
      reason: z.string().trim().max(300).default(''),
    })
    .strict()
    .refine((x) => x.decision !== 'rejected' || x.reason.length >= 3, { path: ['reason'], message: 'reason' }),
  z.object({ op: z.literal('logo-move'), asset, direction: z.enum(['up', 'down']) }).strict(),
  z.object({ op: z.literal('logo-edit'), asset, alt: display, link }).strict(),
]);
export type OrgopsInput = z.infer<typeof orgopsInput>;

export function dueInstant(d: { date: string; time?: string }) {
  return new Date(`${d.date}T${d.time ?? '23:59'}:00${UB_OFFSET}`);
}

/** The board as the client receives it (ISO strings, names only). */
export type BoardTask = {
  id: string;
  title: string;
  description: string;
  priority: number;
  done: boolean;
  dueAt: string | null;
  dueTime: boolean;
  assignee: { id: string; name: string } | null;
  completedBy: string | null;
  completedAt: string | null;
  createdAt: string;
};

export function isOverdue(t: Pick<BoardTask, 'done' | 'dueAt'>, now = new Date()) {
  return !t.done && !!t.dueAt && new Date(t.dueAt).getTime() < now.getTime();
}

/** Open tasks: priority (P1 first), then due (soonest first, undated last), then creation and id. Done: newest first. */
export function compareTasks(a: BoardTask, b: BoardTask) {
  if (a.done !== b.done) return a.done ? 1 : -1;
  if (a.done) return (b.completedAt ?? '').localeCompare(a.completedAt ?? '') || a.id.localeCompare(b.id);
  const due = (t: BoardTask) => (t.dueAt ? new Date(t.dueAt).getTime() : Number.POSITIVE_INFINITY);
  return (
    a.priority - b.priority ||
    due(a) - due(b) ||
    a.createdAt.localeCompare(b.createdAt) ||
    a.id.localeCompare(b.id)
  );
}

export function viewTasks(tasks: BoardTask[], view: TaskView, me: string, now = new Date()) {
  return tasks
    .filter((t) =>
      view === 'done'
        ? t.done
        : !t.done && (view === 'all' || (view === 'mine' ? t.assignee?.id === me : isOverdue(t, now))),
    )
    .sort(compareTasks);
}

/** Formats a due instant in Ulaanbaatar time; date-only tasks show the date alone. */
export function dueLabel(t: Pick<BoardTask, 'dueAt' | 'dueTime'>) {
  if (!t.dueAt) return '';
  const local = new Date(new Date(t.dueAt).getTime() + 8 * 3600_000).toISOString();
  return local.slice(0, 10) + (t.dueTime ? ' ' + local.slice(11, 16) : '');
}

/** Splits a stored due instant back into the form fields (Ulaanbaatar time). */
export function dueFields(t: Pick<BoardTask, 'dueAt' | 'dueTime'>) {
  if (!t.dueAt) return { date: '', time: '' };
  const local = new Date(new Date(t.dueAt).getTime() + 8 * 3600_000).toISOString();
  return { date: local.slice(0, 10), time: t.dueTime ? local.slice(11, 16) : '' };
}
