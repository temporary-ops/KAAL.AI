/**
 * Tasks: one list, quick to add to and quick to clear.
 *
 * Quick add at the top for a title on its own; the modal for the details.
 * Open tasks are sorted overdue first, then by due date, then by priority.
 */

import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Circle, CircleCheck, ListTodo, Pencil, Plus, Search, SearchX, Trash2, X } from "lucide-react";
import { useTasks } from "../hooks/useTasks";
import { useProjects } from "../hooks/useProjects";
import type { Project, Task } from "../services/task-service";
import { Button, Callout, Card, cn, EmptyState, IconButton, Input, Modal, Page, PageHeader, Segmented, Spinner } from "./kit";
import { hasDueTime, TaskCreationModal } from "./TaskCreationModal";
import { TaskEditModal } from "./TaskEditModal";

type StatusFilter = "all" | "todo" | "in-progress" | "completed";

const PRIORITY_ORDER: Record<Task["priority"], number> = { urgent: 0, high: 1, medium: 2, low: 3 };

const DAY = 86_400_000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

function parseDue(task: Task): Date | null {
  if (!task.dueDate) return null;
  const d = new Date(task.dueDate);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** A task with a time is overdue once that time passes; a date-only task once the day is over. */
function isOverdue(task: Task, now: number): boolean {
  const due = parseDue(task);
  if (!due || task.status === "completed") return false;
  return hasDueTime(due) ? due.getTime() < now : startOfDay(due) < startOfDay(new Date(now));
}

function formatDue(due: Date): string {
  const days = Math.round((startOfDay(due) - startOfDay(new Date())) / DAY);
  const time = hasDueTime(due) ? ` ${due.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "";
  if (days === 0) return `Today${time}`;
  if (days === 1) return `Tomorrow${time}`;
  if (days === -1) return `Yesterday${time}`;
  if (days > 1 && days < 7) return due.toLocaleDateString([], { weekday: "long" }) + time;
  const sameYear = due.getFullYear() === new Date().getFullYear();
  return due.toLocaleDateString([], sameYear ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" });
}

function compareTasks(a: Task, b: Task, now: number): number {
  const aDone = a.status === "completed";
  const bDone = b.status === "completed";
  if (aDone !== bDone) return aDone ? 1 : -1;
  if (aDone) return (b.completedAt ?? b.updatedAt ?? "").localeCompare(a.completedAt ?? a.updatedAt ?? "");

  const aOver = isOverdue(a, now);
  const bOver = isOverdue(b, now);
  if (aOver !== bOver) return aOver ? -1 : 1;

  const aDue = parseDue(a)?.getTime() ?? Infinity;
  const bDue = parseDue(b)?.getTime() ?? Infinity;
  if (aDue !== bDue) return aDue - bDue;

  const p = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
  if (p !== 0) return p;
  return (b.createdAt ?? "").localeCompare(a.createdAt ?? "");
}

function TaskRow({
  task,
  project,
  now,
  onToggle,
  onEdit,
  onDelete,
}: {
  task: Task;
  project?: Project;
  now: number;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const done = task.status === "completed";
  const due = parseDue(task);
  const overdue = isOverdue(task, now);
  const tags = task.tags ?? [];

  const meta: { key: string; node: ReactNode }[] = [];
  if (task.status === "in-progress") meta.push({ key: "status", node: <span className="text-fg-muted font-medium">In progress</span> });
  if (due) {
    meta.push({
      key: "due",
      node: <span className={overdue ? "text-danger font-medium" : undefined}>{overdue ? `Overdue · ${formatDue(due)}` : formatDue(due)}</span>,
    });
  }
  if (task.estimatedMinutes) meta.push({ key: "est", node: <span className="tabular">{task.estimatedMinutes} min</span> });
  if (project) meta.push({ key: "project", node: <span>{project.name}</span> });
  if (tags.length > 0) meta.push({ key: "tags", node: <span>{tags.map((t) => `#${t}`).join(" ")}</span> });

  return (
    <li className="group relative flex items-start gap-1 pl-2 pr-3 py-2 hover:bg-surface-2 transition-colors first:rounded-t-2xl last:rounded-b-2xl">
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        aria-label={done ? `Mark "${task.title}" as not done` : `Complete "${task.title}"`}
        title={done ? "Mark as not done" : "Complete"}
        onClick={onToggle}
        className={cn(
          "relative z-10 w-9 h-9 flex-shrink-0 inline-flex items-center justify-center rounded-lg transition-colors",
          done ? "text-success" : "text-fg-subtle hover:text-fg",
        )}
      >
        {done ? <CircleCheck className="w-5 h-5" strokeWidth={1.75} aria-hidden /> : <Circle className="w-5 h-5" strokeWidth={1.75} aria-hidden />}
      </button>

      <div className="min-w-0 flex-1 py-1.5">
        {/* The title is the row's main action; its ::after stretches the click target over the whole row. */}
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Edit "${task.title}"`}
          className={cn(
            "block max-w-full text-left text-sm break-words after:absolute after:inset-0 after:content-['']",
            "focus-visible:outline-none focus-visible:after:rounded-xl focus-visible:after:outline-2 focus-visible:after:outline-ring focus-visible:after:-outline-offset-2",
            done ? "text-fg-subtle line-through" : "text-fg",
          )}
        >
          {task.title}
        </button>
        {meta.length > 0 && (
          <p className="mt-0.5 text-xs text-fg-subtle flex flex-wrap items-center gap-x-1.5">
            {meta.map((m, i) => (
              <span key={m.key} className="inline-flex items-center gap-x-1.5 min-w-0">
                {i > 0 && <span aria-hidden>·</span>}
                {m.node}
              </span>
            ))}
          </p>
        )}
      </div>

      <div className="flex items-center gap-1.5 flex-shrink-0 self-center">
        {!done && (task.priority === "urgent" || task.priority === "high") && (
          <span className={cn("text-xs font-medium px-1", task.priority === "urgent" ? "text-danger" : "text-warning")}>
            {task.priority === "urgent" ? "Urgent" : "High"}
          </span>
        )}
        <div className="relative z-10 flex items-center sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity">
          <IconButton label={`Edit "${task.title}"`} size="sm" onClick={onEdit} className="hidden sm:inline-flex hover:bg-surface-3">
            <Pencil className="w-4 h-4" strokeWidth={1.75} aria-hidden />
          </IconButton>
          <IconButton label={`Delete "${task.title}"`} size="sm" onClick={onDelete} className="hover:bg-surface-3 hover:text-danger">
            <Trash2 className="w-4 h-4" strokeWidth={1.75} aria-hidden />
          </IconButton>
        </div>
      </div>
    </li>
  );
}

export function TasksScreen() {
  const { tasks, isLoading, error, refresh, create, update, remove, toggleComplete } = useTasks({ realtime: true });
  const { projects } = useProjects({ realtime: true });

  const [quickTitle, setQuickTitle] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Task | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  // Archived tasks stay out of this list; ids are de-duplicated in case a realtime insert races our own create.
  const visible = useMemo(() => {
    const seen = new Set<string>();
    return (Array.isArray(tasks) ? tasks : []).filter((t) => {
      if (t.status === "archived" || seen.has(t.id)) return false;
      seen.add(t.id);
      return true;
    });
  }, [tasks]);

  const counts = useMemo(() => {
    const today = startOfDay(new Date());
    const c = { all: visible.length, todo: 0, "in-progress": 0, completed: 0, open: 0, doneToday: 0 };
    for (const t of visible) {
      if (t.status === "todo") c.todo++;
      else if (t.status === "in-progress") c["in-progress"]++;
      else if (t.status === "completed") {
        c.completed++;
        if (t.completedAt && startOfDay(new Date(t.completedAt)) === today) c.doneToday++;
      }
    }
    c.open = c.todo + c["in-progress"];
    return c;
  }, [visible]);

  const query = search.trim().toLowerCase();
  const shown = useMemo(() => {
    const now = Date.now();
    let list = filter === "all" ? visible : visible.filter((t) => t.status === filter);
    if (query) {
      list = list.filter(
        (t) =>
          t.title.toLowerCase().includes(query) ||
          !!t.description?.toLowerCase().includes(query) ||
          !!t.tags?.some((tag) => tag.toLowerCase().includes(query)),
      );
    }
    return [...list].sort((a, b) => compareTasks(a, b, now));
  }, [visible, filter, query]);

  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const editing = editingId ? (visible.find((t) => t.id === editingId) ?? null) : null;
  const now = Date.now();

  const quickAdd = (e: FormEvent) => {
    e.preventDefault();
    const title = quickTitle.trim();
    if (!title) return;
    setQuickTitle("");
    void create({ title, status: "todo", priority: "medium", tags: [] }).then((t) => {
      // Put the text back if it could not be saved, unless something new was typed meanwhile.
      if (!t) setQuickTitle((cur) => cur || title);
    });
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    await remove(deleting.id);
    setDeleteBusy(false);
    setDeleting(null);
  };

  const summary =
    counts.all === 0 ? "Nothing on your list yet" : `${counts.open} open · ${counts.doneToday} done today`;

  const count = (n: number) => <span className="tabular text-xs text-fg-subtle">{n}</span>;

  return (
    <Page width="md">
      <PageHeader
        title="Tasks"
        description={isLoading ? "Loading…" : summary}
        actions={
          <Button variant="primary" icon={<Plus className="w-4 h-4" aria-hidden />} onClick={() => setCreateOpen(true)}>
            New task
          </Button>
        }
      />

      <form onSubmit={quickAdd} className="relative mb-6">
        <Plus className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-fg-subtle pointer-events-none" strokeWidth={1.75} aria-hidden />
        <Input
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          placeholder="Add a task…"
          aria-label="Add a task"
          maxLength={200}
          enterKeyHint="done"
          className="h-12 pl-10 pr-20 text-[15px]"
        />
        {quickTitle.trim() && (
          <Button type="submit" size="sm" className="absolute right-2 top-1/2 -translate-y-1/2">
            Add
          </Button>
        )}
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="max-w-full overflow-x-auto">
          <Segmented<StatusFilter>
            label="Filter by status"
            size="sm"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: <>All {count(counts.all)}</> },
              { value: "todo", label: <>To do {count(counts.todo)}</> },
              { value: "in-progress", label: <>In progress {count(counts["in-progress"])}</> },
              { value: "completed", label: <>Done {count(counts.completed)}</> },
            ]}
          />
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-fg-subtle pointer-events-none" strokeWidth={1.75} aria-hidden />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks"
            aria-label="Search tasks"
            className="h-9 pl-9 pr-9 [&::-webkit-search-cancel-button]:hidden"
          />
          {search && (
            <IconButton label="Clear search" size="sm" onClick={() => setSearch("")} className="absolute right-0.5 top-1/2 -translate-y-1/2">
              <X className="w-4 h-4" aria-hidden />
            </IconButton>
          )}
        </div>
      </div>

      {error && visible.length === 0 && !isLoading ? (
        <Callout tone="danger">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>I couldn't load your tasks. {error}</span>
            <Button size="sm" onClick={() => void refresh()}>
              Try again
            </Button>
          </div>
        </Callout>
      ) : isLoading && visible.length === 0 ? (
        <Card className="flex items-center justify-center gap-2 py-14 text-sm text-fg-muted" role="status">
          <Spinner /> Loading tasks
        </Card>
      ) : visible.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ListTodo className="w-5 h-5" strokeWidth={1.75} />}
            title="No tasks yet"
            description="Keep everything you need to do in one place. Type a task above and press Enter, or add one with a due date and details."
            action={
              <Button icon={<Plus className="w-4 h-4" aria-hidden />} onClick={() => setCreateOpen(true)}>
                New task
              </Button>
            }
          />
        </Card>
      ) : shown.length === 0 ? (
        <Card>
          <EmptyState
            icon={<SearchX className="w-5 h-5" strokeWidth={1.75} />}
            title={query ? "No tasks match your search" : "Nothing here"}
            description={
              query
                ? `Nothing matches "${search.trim()}"${filter === "all" ? "" : " in this view"}.`
                : filter === "completed"
                  ? "Tasks you finish show up here."
                  : filter === "in-progress"
                    ? "Set a task's status to In progress to see it here."
                    : "Everything on your list is in progress or done."
            }
            action={
              <Button
                onClick={() => {
                  setSearch("");
                  setFilter("all");
                }}
              >
                Show all tasks
              </Button>
            }
          />
        </Card>
      ) : (
        <Card>
          <ul className="divide-y divide-border" aria-label="Tasks">
            {shown.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                now={now}
                project={task.projectId ? projectById.get(task.projectId) : undefined}
                onToggle={() => void toggleComplete(task.id)}
                onEdit={() => setEditingId(task.id)}
                onDelete={() => setDeleting(task)}
              />
            ))}
          </ul>
        </Card>
      )}

      <p className="sr-only" role="status" aria-live="polite">
        {isLoading ? "" : `${shown.length} task${shown.length === 1 ? "" : "s"} shown`}
      </p>

      <TaskCreationModal isOpen={createOpen} onClose={() => setCreateOpen(false)} onCreate={create} projects={projects} />

      <TaskEditModal
        isOpen={!!editing}
        onClose={() => setEditingId(null)}
        task={editing}
        onSave={update}
        onDelete={remove}
        projects={projects}
      />

      <Modal
        open={!!deleting}
        onClose={() => !deleteBusy && setDeleting(null)}
        title="Delete task"
        width="sm"
        footer={
          <>
            <Button onClick={() => setDeleting(null)} disabled={deleteBusy} autoFocus>
              Cancel
            </Button>
            <Button variant="danger" onClick={confirmDelete} loading={deleteBusy}>
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-fg-muted">
          <span className="text-fg break-words">"{deleting?.title}"</span> will be removed. This can't be undone.
        </p>
      </Modal>
    </Page>
  );
}
