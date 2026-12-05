/**
 * useTasks Hook
 * React hook for managing tasks with real-time updates
 */

import { useState, useEffect, useCallback } from 'react';
import {
  getTasks,
  getTask,
  createTask,
  updateTask,
  deleteTask,
  toggleTaskComplete,
  subscribeToTasks,
  Task,
} from '../services/task-service';
import { toast } from 'sonner';

interface UseTasksOptions {
  status?: Task['status'];
  priority?: Task['priority'];
  projectId?: string;
  search?: string;
  realtime?: boolean;
}

export function useTasks(options: UseTasksOptions = {}) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Fetch tasks
  const fetchTasks = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    const result = await getTasks({
      status: options.status,
      priority: options.priority,
      projectId: options.projectId,
      search: options.search,
    });

    if (result.success && result.data) {
      setTasks(result.data);
    } else {
      // Don't show error for cancelled requests
      if (result.error !== 'Request cancelled') {
        setError(result.error || 'Failed to fetch tasks');
      }
    }

    setIsLoading(false);
  }, [options.status, options.priority, options.projectId, options.search]);

  // Initial fetch
  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  // Real-time updates
  useEffect(() => {
    if (!options.realtime) return;

    const unsubscribe = subscribeToTasks((payload) => {
      
      if (payload.eventType === 'INSERT') {
        // Prevent duplicates - only add if task doesn't already exist
        setTasks((prev) => {
          const exists = prev.some((task) => task.id === payload.new.id);
          if (exists) {
            return prev;
          }
          return [payload.new, ...prev];
        });
      } else if (payload.eventType === 'UPDATE') {
        setTasks((prev) =>
          prev.map((task) => (task.id === payload.new.id ? payload.new : task))
        );
      } else if (payload.eventType === 'DELETE') {
        setTasks((prev) => prev.filter((task) => task.id !== payload.old.id));
      }
    });

    return unsubscribe;
  }, [options.realtime]);

  // Create task
  const create = useCallback(async (taskData: Omit<Task, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => {
    const result = await createTask(taskData);

    if (result.success && result.data) {
      toast.success('Task added');
      // OPTIMISTIC UPDATE: Add task immediately to UI even with realtime enabled
      // This prevents delay in task card display
      setTasks((prev) => [result.data!, ...prev]);
      return result.data;
    } else {
      toast.error(result.error || "Couldn't add the task");
      return null;
    }
  }, []);

  // Update task
  const update = useCallback(async (taskId: string, updates: Partial<Task>) => {
    // OPTIMISTIC UPDATE: Update UI immediately
    const oldTasks = tasks;
    setTasks((prev) =>
      prev.map((task) => (task.id === taskId ? { ...task, ...updates } : task))
    );

    const result = await updateTask(taskId, updates);

    if (result.success && result.data) {
      toast.success('Saved');
      // Replace optimistic update with actual data from server
      setTasks((prev) =>
        prev.map((task) => (task.id === taskId ? result.data! : task))
      );
      return result.data;
    } else {
      // ROLLBACK: Revert to old tasks if update failed
      setTasks(oldTasks);
      toast.error(result.error || "Couldn't save the task");
      return null;
    }
  }, [tasks]);

  // Delete task
  const remove = useCallback(async (taskId: string) => {
    
    // OPTIMISTIC UPDATE - Remove from UI immediately
    setTasks((prev) => prev.filter((task) => task.id !== taskId));
    
    const result = await deleteTask(taskId);

    if (result.success) {
      toast.success('Task deleted');
      return true;
    } else {
      console.error('❌ useTasks: Delete failed:', result.error);
      
      // ROLLBACK - Add task back if delete failed
      // We need to refetch to get the correct state
      await fetchTasks();
      
      toast.error("Couldn't delete that task", { description: result.error || undefined });
      return false;
    }
  }, [fetchTasks]);

  // Toggle complete
  const toggleComplete = useCallback(async (taskId: string) => {
    // OPTIMISTIC UPDATE: Toggle completion status immediately
    const oldTasks = tasks;
    setTasks((prev) =>
      prev.map((task) =>
        task.id === taskId
          ? {
              ...task,
              status: task.status === 'completed' ? 'todo' : 'completed',
              completedAt: task.status === 'completed' ? undefined : new Date().toISOString(),
            }
          : task
      )
    );

    const result = await toggleTaskComplete(taskId);

    if (result.success && result.data) {
      const isCompleted = result.data.status === 'completed';
      toast.success(isCompleted ? 'Done' : 'Task reopened');
      // Replace optimistic update with actual data from server
      setTasks((prev) =>
        prev.map((task) => (task.id === taskId ? result.data! : task))
      );
      return result.data;
    } else {
      // ROLLBACK: Revert to old tasks if toggle failed
      setTasks(oldTasks);
      toast.error(result.error || "Couldn't update the task");
      return null;
    }
  }, [tasks]);

  return {
    tasks,
    isLoading,
    error,
    refresh: fetchTasks,
    create,
    update,
    remove,
    toggleComplete,
  };
}

/**
 * Hook for a single task
 */
export function useTask(taskId: string | null) {
  const [task, setTask] = useState<Task | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!taskId) {
      setTask(null);
      setIsLoading(false);
      return;
    }

    const fetchTask = async () => {
      setIsLoading(true);
      const result = await getTask(taskId);

      if (result.success && result.data) {
        setTask(result.data);
      } else {
        setError(result.error || 'Failed to fetch task');
      }

      setIsLoading(false);
    };

    fetchTask();
  }, [taskId]);

  return { task, isLoading, error };
}