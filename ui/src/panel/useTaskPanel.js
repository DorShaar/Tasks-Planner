import { useMemo, useState } from 'react';
import { TaskKind, TaskStatus } from '../api/plannerModel';

const STATUSES_THAT_START_IT = [TaskStatus.InProgress, TaskStatus.Done];

/**
 * Sends each of one task's changes at once. Done asks which features were delivered, a waiting task cannot start, and
 * only a task that is neither a goal nor after this one can come before it.
 */
export default function useTaskPanel({ plan, task, onClose, actions }) {
  const [isDoneAsked, setIsDoneAsked] = useState(false);
  const [isRemoveAsked, setIsRemoveAsked] = useState(false);

  const taskById = useMemo(() => Object.fromEntries(plan.tasks.map((other) => [other.id, other])), [plan]);

  const candidates = useMemo(() => {
    const after = tasksAfter(plan.tasks, task.id);
    return plan.tasks.filter((other) => canComeBefore(other, task, after));
  }, [plan, task]);

  const knownOwners = useMemo(
    () => [...new Set(plan.tasks.flatMap((other) => other.owners))].sort((first, second) => first.localeCompare(second)),
    [plan]);

  const waitingOn = task.waitingOn.map((taskId) => taskById[taskId]).filter(Boolean);
  const isWaiting = waitingOn.length > 0;
  const isGoal = task.kind === TaskKind.Goal;

  const isStatusHeldBack = (status) => isWaiting && STATUSES_THAT_START_IT.includes(status);

  const changeStatus = (event, status) => {
    const isNewStatus = Boolean(status) && status !== task.status;
    if (!isNewStatus) {
      return;
    }
    const asksWhatWasDelivered = status === TaskStatus.Done && task.features.length > 0;
    if (asksWhatWasDelivered) {
      setIsDoneAsked(true);
      return;
    }
    actions.setStatus(task.id, { status });
  };

  const cancelDone = () => setIsDoneAsked(false);
  const confirmDone = (delivered) => {
    setIsDoneAsked(false);
    actions.setStatus(task.id, { status: TaskStatus.Done, delivered });
  };

  const askToRemove = () => setIsRemoveAsked(true);
  const cancelRemove = () => setIsRemoveAsked(false);
  const remove = () => {
    setIsRemoveAsked(false);
    actions.remove(task.id);
  };

  const closeOnEscape = (event) => {
    if (event.key === 'Escape') {
      onClose();
    }
  };

  const rename = (name) => actions.update(task.id, { name });
  const setOptional = (event) => actions.update(task.id, { optional: event.target.checked });
  const setDeadline = (deadline) => actions.update(task.id, { deadline });
  const setNotes = (notes) => actions.update(task.id, { notes });
  const setFeatures = (features) => actions.update(task.id, { features });
  const setOwners = (event, owners) => actions.update(task.id, { owners: filledNames(owners) });
  const link = (event, picked) => {
    if (picked) {
      actions.link(task.id, picked.id);
    }
  };
  const unlink = (dependsOnId) => actions.unlink(task.id, dependsOnId);
  const addTaskBefore = () => actions.addTask({ kind: TaskKind.Task, before: [task.id] });
  const addTaskAfter = () => actions.addTask({ kind: TaskKind.Task, after: [task.id] });

  return {
    taskById,
    candidates,
    knownOwners,
    waitingOn,
    isWaiting,
    isGoal,
    isDoneAsked,
    isRemoveAsked,
    isStatusHeldBack,
    changeStatus,
    cancelDone,
    confirmDone,
    askToRemove,
    cancelRemove,
    remove,
    closeOnEscape,
    rename,
    setOptional,
    setDeadline,
    setNotes,
    setFeatures,
    setOwners,
    link,
    unlink,
    addTaskBefore,
    addTaskAfter,
  };
}

export function filledNames(names) {
  return names.map((name) => name.trim()).filter(Boolean);
}

function canComeBefore(other, task, tasksAfterIt) {
  const isItself = other.id === task.id;
  const isGoal = other.kind === TaskKind.Goal;
  const isAlreadyBefore = task.dependsOn.includes(other.id);
  return !isItself && !isGoal && !isAlreadyBefore && !tasksAfterIt.has(other.id);
}

function tasksAfter(tasks, taskId) {
  const dependentIds = new Map();
  for (const task of tasks) {
    for (const dependencyId of task.dependsOn) {
      dependentIds.set(dependencyId, [...(dependentIds.get(dependencyId) ?? []), task.id]);
    }
  }
  const found = new Set();
  const toVisit = [taskId];
  while (toVisit.length) {
    for (const dependentId of dependentIds.get(toVisit.pop()) ?? []) {
      if (!found.has(dependentId)) {
        found.add(dependentId);
        toVisit.push(dependentId);
      }
    }
  }
  return found;
}
