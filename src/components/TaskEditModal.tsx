/**
 * Edit task modal: the same form as "New task", plus status and delete.
 */

import { useEffect, useId, useState } from "react";
import type { Project, Task } from "../services/task-service";
import { Button, Modal } from "./kit";
import { dueFromForm, EMPTY_TASK_FORM, formFromTask, minutesFromForm, TaskForm, type TaskFormValues } from "./TaskCreationModal";

interface TaskEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  task: Task | null;
  /** Saves the changes. Resolves to the updated task, or null if it failed. */
  onSave: (taskId: string, updates: Partial<Task>) => Promise<Task | null>;
  /** Deletes the task. Resolves to true when it is gone. */
  onDelete: (taskId: string) => Promise<boolean>;
  projects?: Project[];
}

export function TaskEditModal({ isOpen, onClose, task, onSave, onDelete, projects = [] }: TaskEditModalProps) {
  const formId = useId();
  const [values, setValues] = useState<TaskFormValues>(task ? formFromTask(task) : EMPTY_TASK_FORM);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const taskId = task?.id;
  useEffect(() => {
    if (!isOpen || !task) return;
    setValues(formFromTask(task));
    setTitleError(null);
    setSaving(false);
    setConfirmDelete(false);
    setDeleting(false);
    // Reset only when a different task is opened, not on every realtime refresh of the same one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, taskId]);

  if (!task) return null;

  const patch = (p: Partial<TaskFormValues>) => {
    setValues((v) => ({ ...v, ...p }));
    if (p.title !== undefined) setTitleError(null);
  };

  const save = async () => {
    if (saving || deleting) return;
    const title = values.title.trim();
    if (!title) {
      setTitleError("Give the task a title.");
      return;
    }
    // null clears a column; the Task type only knows `undefined`, which would be dropped from the update.
    const orNull = <T,>(v: T | null) => v as T | undefined;
    const updates: Partial<Task> = {
      title,
      description: orNull(values.description.trim() || null),
      priority: values.priority,
      dueDate: orNull(dueFromForm(values)),
      estimatedMinutes: orNull(minutesFromForm(values)),
      tags: values.tags,
      projectId: orNull(values.projectId || null),
    };
    if (values.status !== task.status) {
      updates.status = values.status;
      updates.completedAt = orNull(values.status === "completed" ? new Date().toISOString() : null);
    }
    setSaving(true);
    const saved = await onSave(task.id, updates);
    setSaving(false);
    if (saved) onClose();
  };

  const remove = async () => {
    setDeleting(true);
    const ok = await onDelete(task.id);
    setDeleting(false);
    if (ok) onClose();
    else setConfirmDelete(false);
  };

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      title="Edit task"
      footer={
        confirmDelete ? (
          <>
            <p className="mr-auto self-center text-sm text-fg" role="alert">
              Delete this task? This can't be undone.
            </p>
            <Button onClick={() => setConfirmDelete(false)} disabled={deleting} autoFocus>
              Keep
            </Button>
            <Button variant="danger" onClick={remove} loading={deleting}>
              Delete
            </Button>
          </>
        ) : (
          <>
            <Button variant="danger" className="mr-auto" onClick={() => setConfirmDelete(true)} disabled={saving}>
              Delete
            </Button>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" type="submit" form={formId} loading={saving}>
              Save
            </Button>
          </>
        )
      }
    >
      <TaskForm id={formId} values={values} onChange={patch} onSubmit={save} projects={projects} showStatus titleError={titleError} />
    </Modal>
  );
}
