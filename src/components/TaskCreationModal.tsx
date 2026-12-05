/**
 * New task modal, plus the form shared with the edit modal.
 */

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { X } from "lucide-react";
import type { Project, Task } from "../services/task-service";
import { Button, cn, Field, Input, Modal, Segmented, Textarea } from "./kit";

export type NewTask = Omit<Task, "id" | "userId" | "createdAt" | "updatedAt">;

export interface TaskFormValues {
  title: string;
  description: string;
  status: "todo" | "in-progress" | "completed";
  priority: Task["priority"];
  /** Local date, yyyy-mm-dd. Empty for no due date. */
  date: string;
  /** Local time, HH:mm. Empty for "any time that day". */
  time: string;
  minutes: string;
  tags: string[];
  projectId: string;
}

export const EMPTY_TASK_FORM: TaskFormValues = {
  title: "",
  description: "",
  status: "todo",
  priority: "medium",
  date: "",
  time: "",
  minutes: "",
  tags: [],
  projectId: "",
};

const pad = (n: number) => String(n).padStart(2, "0");

/** A due date at local midnight means "that day, no particular time". */
export function hasDueTime(d: Date): boolean {
  return d.getHours() !== 0 || d.getMinutes() !== 0;
}

export function formFromTask(task: Task): TaskFormValues {
  const due = task.dueDate ? new Date(task.dueDate) : null;
  const valid = due && !Number.isNaN(due.getTime()) ? due : null;
  return {
    title: task.title,
    description: task.description ?? "",
    status: task.status === "archived" ? "todo" : task.status,
    priority: task.priority,
    date: valid ? `${valid.getFullYear()}-${pad(valid.getMonth() + 1)}-${pad(valid.getDate())}` : "",
    time: valid && hasDueTime(valid) ? `${pad(valid.getHours())}:${pad(valid.getMinutes())}` : "",
    minutes: task.estimatedMinutes ? String(task.estimatedMinutes) : "",
    tags: task.tags ?? [],
    projectId: task.projectId ?? "",
  };
}

/** Due date as an ISO string, or null when there is none. */
export function dueFromForm(v: TaskFormValues): string | null {
  if (!v.date) return null;
  const d = new Date(`${v.date}T${v.time || "00:00"}`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function minutesFromForm(v: TaskFormValues): number | null {
  const n = Math.round(Number(v.minutes));
  return v.minutes.trim() && Number.isFinite(n) && n > 0 ? n : null;
}

const SELECT =
  "w-full h-10 bg-surface text-fg border border-border rounded-xl px-3 text-sm transition-colors " +
  "hover:border-border-strong focus:border-fg focus:outline-none disabled:opacity-50";

const PRIORITY_OPTIONS: { value: Task["priority"]; label: string }[] = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];

const STATUS_OPTIONS: { value: TaskFormValues["status"]; label: string }[] = [
  { value: "todo", label: "To do" },
  { value: "in-progress", label: "In progress" },
  { value: "completed", label: "Done" },
];

/** Label + control for groups that are not a single input (so not wrapped in a <label>). */
function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <span className="block text-sm font-medium text-fg mb-1.5">{label}</span>
      {children}
    </div>
  );
}

export function TaskForm({
  id,
  values,
  onChange,
  onSubmit,
  projects,
  showStatus = false,
  titleError,
}: {
  id: string;
  values: TaskFormValues;
  onChange: (patch: Partial<TaskFormValues>) => void;
  onSubmit: () => void;
  projects: Project[];
  showStatus?: boolean;
  titleError?: string | null;
}) {
  const titleRef = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const tagsId = useId();
  const [tagDraft, setTagDraft] = useState("");

  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  useEffect(() => {
    if (titleError) titleRef.current?.focus();
  }, [titleError]);

  const addTags = (raw: string) => {
    const next = [...values.tags];
    for (const part of raw.split(",")) {
      const tag = part.trim().replace(/^#/, "");
      if (tag && !next.some((t) => t.toLowerCase() === tag.toLowerCase())) next.push(tag);
    }
    if (next.length !== values.tags.length) onChange({ tags: next });
    setTagDraft("");
  };

  const onTagKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addTags(tagDraft);
    } else if (e.key === "Backspace" && !tagDraft && values.tags.length > 0) {
      onChange({ tags: values.tags.slice(0, -1) });
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit();
  };

  // Keep the task's project selectable even if it is no longer in the list.
  const showProject = projects.length > 0 || !!values.projectId;
  const projectMissing = !!values.projectId && !projects.some((p) => p.id === values.projectId);

  return (
    <form id={id} onSubmit={submit} noValidate className="space-y-5">
      <Field label="Title">
        <Input
          ref={titleRef}
          value={values.title}
          onChange={(e) => onChange({ title: e.target.value })}
          placeholder="What needs doing"
          maxLength={200}
          aria-invalid={titleError ? true : undefined}
          aria-describedby={titleError ? errorId : undefined}
          className={cn(titleError && "border-danger hover:border-danger focus:border-danger")}
        />
        {titleError && (
          <span id={errorId} role="alert" className="block text-xs text-danger mt-1.5">
            {titleError}
          </span>
        )}
      </Field>

      <Field label="Notes">
        <Textarea
          value={values.description}
          onChange={(e) => onChange({ description: e.target.value })}
          placeholder="Details, links, next steps"
          rows={3}
          className="block"
        />
      </Field>

      {showStatus && (
        <Group label="Status">
          <Segmented label="Status" size="sm" value={values.status} onChange={(status) => onChange({ status })} options={STATUS_OPTIONS} />
        </Group>
      )}

      <Group label="Priority">
        <Segmented label="Priority" size="sm" value={values.priority} onChange={(priority) => onChange({ priority })} options={PRIORITY_OPTIONS} />
      </Group>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Due date">
          <Input
            type="date"
            value={values.date}
            onChange={(e) => onChange(e.target.value ? { date: e.target.value } : { date: "", time: "" })}
          />
        </Field>
        <Field label="Time (optional)">
          <Input type="time" value={values.time} disabled={!values.date} onChange={(e) => onChange({ time: e.target.value })} />
        </Field>
      </div>

      <div className={cn("grid gap-3", showProject && "sm:grid-cols-2")}>
        <Field label="Estimate (minutes)">
          <Input
            type="number"
            inputMode="numeric"
            min={1}
            step={5}
            value={values.minutes}
            onChange={(e) => onChange({ minutes: e.target.value })}
            placeholder="30"
          />
        </Field>
        {showProject && (
          <Field label="Project">
            <select value={values.projectId} onChange={(e) => onChange({ projectId: e.target.value })} className={SELECT}>
              <option value="">No project</option>
              {projectMissing && <option value={values.projectId}>Current project</option>}
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>

      <div>
        <label htmlFor={tagsId} className="block text-sm font-medium text-fg mb-1.5">
          Tags
        </label>
        <Input
          id={tagsId}
          value={tagDraft}
          onChange={(e) => setTagDraft(e.target.value)}
          onKeyDown={onTagKey}
          onBlur={() => tagDraft.trim() && addTags(tagDraft)}
          placeholder="Type a tag and press Enter"
        />
        {values.tags.length > 0 && (
          <ul className="flex flex-wrap gap-1.5 mt-2" aria-label="Tags">
            {values.tags.map((tag) => (
              <li key={tag} className="inline-flex items-center h-7 pl-2.5 pr-1 rounded-full bg-surface-2 text-xs font-medium text-fg-muted">
                {tag}
                <button
                  type="button"
                  aria-label={`Remove tag ${tag}`}
                  onClick={() => onChange({ tags: values.tags.filter((t) => t !== tag) })}
                  className="ml-1 w-5 h-5 inline-flex items-center justify-center rounded-full text-fg-subtle hover:text-fg hover:bg-surface-3 transition-colors"
                >
                  <X className="w-3 h-3" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </form>
  );
}

interface TaskCreationModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Creates the task. Resolves to the new task, or null if it failed. */
  onCreate: (task: NewTask) => Promise<Task | null>;
  projects?: Project[];
  /** Pre-fills the title, e.g. from the quick-add box. */
  initialTitle?: string;
}

export function TaskCreationModal({ isOpen, onClose, onCreate, projects = [], initialTitle = "" }: TaskCreationModalProps) {
  const formId = useId();
  const [values, setValues] = useState<TaskFormValues>({ ...EMPTY_TASK_FORM, title: initialTitle });
  const [titleError, setTitleError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setValues({ ...EMPTY_TASK_FORM, title: initialTitle });
    setTitleError(null);
    setSaving(false);
  }, [isOpen, initialTitle]);

  const patch = (p: Partial<TaskFormValues>) => {
    setValues((v) => ({ ...v, ...p }));
    if (p.title !== undefined) setTitleError(null);
  };

  const save = async () => {
    if (saving) return;
    const title = values.title.trim();
    if (!title) {
      setTitleError("Give the task a title.");
      return;
    }
    setSaving(true);
    const created = await onCreate({
      title,
      description: values.description.trim() || undefined,
      status: "todo",
      priority: values.priority,
      dueDate: dueFromForm(values) ?? undefined,
      estimatedMinutes: minutesFromForm(values) ?? undefined,
      tags: values.tags,
      projectId: values.projectId || undefined,
    });
    setSaving(false);
    if (created) onClose();
  };

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      title="New task"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form={formId} loading={saving}>
            Add task
          </Button>
        </>
      }
    >
      <TaskForm id={formId} values={values} onChange={patch} onSubmit={save} projects={projects} titleError={titleError} />
    </Modal>
  );
}
