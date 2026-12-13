'use client';
// Organizer task board (Todoist-style) and the assignee's own task list. Presentation only: rules live in
// src/lib/orgops.ts (sorting, views, overdue) and src/server/darkhan-tasks.ts (authorization, audit).
import { useState, type FormEvent } from 'react';
import {
  type BoardTask,
  dueFields,
  dueLabel,
  isOverdue,
  priorityLabels,
  PRIORITIES,
  TASK_VIEWS,
  type TaskView,
  viewTasks,
} from '@/lib/orgops';

export type TaskActions = { run: (job: () => Promise<string | void>) => Promise<void> };
type Person = { id: string; name: string };
/** POSTs one organizer operation; throws the server's Mongolian message so the portal status line shows it. */
export async function orgop(data: unknown) {
  const response = await fetch('/api/v2/darkhan/orgops', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(data),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message?.mn ?? 'Үйлдэл амжилтгүй. Дахин оролдоно уу.');
}
const priorityClass: Record<number, string> = {
  1: 'border-danger text-danger',
  2: 'border-orange',
  3: 'border-line-strong',
  4: 'border-line',
};
const text = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
function fields(f: FormData) {
  const date = text(f, 'date');
  const time = text(f, 'time');
  return {
    title: text(f, 'title'),
    description: text(f, 'description'),
    assigneeId: text(f, 'assignee') || null,
    priority: Number(f.get('priority') || 4),
    due: date ? { date, ...(time ? { time } : {}) } : null,
  };
}
const when = (iso: string | null) => (iso ? dueLabel({ dueAt: iso, dueTime: true }) : '');

function TaskFields({ staff, task, prefix }: { staff: Person[]; task?: BoardTask; prefix: string }) {
  const due = task ? dueFields(task) : { date: '', time: '' };
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="sm:col-span-2">
        Ажил
        <input name="title" required maxLength={120} defaultValue={task?.title} autoComplete="off" />
      </label>
      <label>
        Ач холбогдол
        <select name="priority" defaultValue={task?.priority ?? 4}>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {priorityLabels[p]}
            </option>
          ))}
        </select>
      </label>
      <label>
        Хариуцагч
        <select name="assignee" defaultValue={task?.assignee?.id ?? ''}>
          <option value="">Хуваарилаагүй</option>
          {staff.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <label htmlFor={prefix + '-date'}>
        Дуусах огноо (заавал биш)
        <input id={prefix + '-date'} name="date" type="date" defaultValue={due.date} />
      </label>
      <label htmlFor={prefix + '-time'}>
        Цаг (заавал биш)
        <input id={prefix + '-time'} name="time" type="time" defaultValue={due.time} />
      </label>
      <label className="sm:col-span-2">
        Тайлбар (заавал биш)
        <textarea name="description" maxLength={1000} rows={2} defaultValue={task?.description} />
      </label>
    </div>
  );
}

function TaskRow({
  task,
  a,
  staff,
  manage,
  now,
}: {
  task: BoardTask;
  a: TaskActions;
  staff: Person[];
  manage: boolean;
  now: Date;
}) {
  const [editing, edit] = useState(false);
  const overdue = isOverdue(task, now);
  const id = 'task-' + task.id;
  if (editing)
    return (
      <li className="border p-3">
        <form
          aria-label={'Засах: ' + task.title}
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            const data = { op: 'task-update', id: task.id, ...fields(new FormData(e.currentTarget)) };
            void a.run(async () => {
              await orgop(data);
              edit(false);
              return 'Ажил шинэчлэгдлээ.';
            });
          }}
        >
          <TaskFields staff={staff} task={task} prefix={id} />
          <p className="flex flex-wrap gap-2">
            <button type="submit">Хадгалах</button>
            <button type="button" onClick={() => edit(false)}>
              Болих
            </button>
          </p>
        </form>
      </li>
    );
  return (
    <li className={'border-l-4 p-3 ' + priorityClass[task.priority]} aria-labelledby={id}>
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          className="mt-1 size-5 shrink-0"
          checked={task.done}
          aria-labelledby={id}
          aria-describedby={id + '-meta'}
          onChange={() =>
            void a.run(async () => {
              await orgop({ op: 'task-complete', id: task.id, done: !task.done });
              return task.done ? 'Ажлыг дахин нээлээ.' : 'Ажил дууслаа.';
            })
          }
        />
        <div className="min-w-0 flex-1">
          <p id={id} className={'font-semibold break-words ' + (task.done ? 'line-through' : '')}>
            {task.title}
          </p>
          <p id={id + '-meta'} className="flex flex-wrap gap-x-3 text-sm">
            <span>{priorityLabels[task.priority].split(' · ')[0]}</span>
            {task.dueAt && (
              <span className={overdue ? 'font-semibold text-danger' : ''}>
                {overdue ? 'Хугацаа хэтэрсэн · ' : 'Хугацаа · '}
                <time dateTime={task.dueAt}>{dueLabel(task)}</time>
              </span>
            )}
            <span>{task.assignee ? 'Хариуцагч · ' + task.assignee.name : 'Хариуцагчгүй'}</span>
            {task.done && task.completedBy && (
              <span>
                Дуусгасан · {task.completedBy} · {when(task.completedAt)}
              </span>
            )}
          </p>
          {task.description && <p className="whitespace-pre-line break-words text-sm">{task.description}</p>}
        </div>
      </div>
      {manage && (
        <p className="mt-2 flex flex-wrap gap-2">
          <button type="button" onClick={() => edit(true)} aria-label={'Засах: ' + task.title}>
            Засах
          </button>
          <button
            type="button"
            aria-label={'Устгах: ' + task.title}
            onClick={() =>
              confirm('«' + task.title + '» ажлыг устгах уу?') &&
              void a.run(async () => {
                await orgop({ op: 'task-delete', id: task.id });
                return 'Ажил устгагдлаа.';
              })
            }
          >
            Устгах
          </button>
        </p>
      )}
    </li>
  );
}

/** Organizer home: quick-add, views (Mine / All / Overdue / Done), edit, complete/reopen, delete. */
export function TaskBoard({ tasks, staff, me, a }: { tasks: BoardTask[]; staff: Person[]; me: string; a: TaskActions }) {
  const [view, setView] = useState<TaskView>('all');
  const [now] = useState(() => new Date());
  const shown = viewTasks(tasks, view, me, now);
  const counts = Object.fromEntries(
    (Object.keys(TASK_VIEWS) as TaskView[]).map((v) => [v, viewTasks(tasks, v, me, now).length]),
  ) as Record<TaskView, number>;
  return (
    <section aria-labelledby="task-board">
      <h2 id="task-board">Ажлын самбар</h2>
      <form
        aria-label="Шинэ ажил нэмэх"
        onSubmit={(e: FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          const form = e.currentTarget;
          const data = { op: 'task-create', ...fields(new FormData(form)) };
          void a.run(async () => {
            await orgop(data);
            form.reset();
            return 'Ажил нэмэгдлээ.';
          });
        }}
      >
        <TaskFields staff={staff} prefix="new-task" />
        <button type="submit">Ажил нэмэх</button>
      </form>
      <div role="group" aria-label="Харагдац" className="my-3 flex flex-wrap gap-1">
        {(Object.keys(TASK_VIEWS) as TaskView[]).map((v) => (
          <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>
            {TASK_VIEWS[v]} · {counts[v]}
          </button>
        ))}
      </div>
      {shown.length ? (
        <ul className="grid gap-2" aria-label={TASK_VIEWS[view]}>
          {shown.map((t) => (
            <TaskRow key={t.id} task={t} a={a} staff={staff} manage now={now} />
          ))}
        </ul>
      ) : (
        <p>
          {view === 'done'
            ? 'Дууссан ажил алга.'
            : view === 'overdue'
              ? 'Хугацаа хэтэрсэн ажил алга.'
              : view === 'mine'
                ? 'Танд оноосон нээлттэй ажил алга.'
                : 'Нээлттэй ажил алга. Дээрх маягтаар нэмнэ үү.'}
        </p>
      )}
    </section>
  );
}

/** Any staff space: only the tasks assigned to me; I can tick them off or reopen them. */
export function MyTasks({ tasks, a }: { tasks: BoardTask[]; a: TaskActions }) {
  const [now] = useState(() => new Date());
  const open = tasks.filter((t) => !t.done);
  const ordered = [...viewTasks(tasks, 'all', '', now), ...viewTasks(tasks, 'done', '', now)];
  if (!tasks.length) return null;
  return (
    <section aria-labelledby="my-tasks">
      <h2 id="my-tasks">Надад оноосон ажил · {open.length}</h2>
      <ul className="grid gap-2">
        {ordered.map((t) => (
          <TaskRow key={t.id} task={t} a={a} staff={[]} manage={false} now={now} />
        ))}
      </ul>
    </section>
  );
}
