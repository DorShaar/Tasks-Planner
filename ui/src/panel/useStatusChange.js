import { useState } from 'react';
import { TaskStatus } from '../api/plannerModel';

const STATUSES_THAT_START_IT = [TaskStatus.InProgress, TaskStatus.Done];

/** Answers whether a task cannot take a status yet, since it still waits on another. */
export function isHeldBack(task, status) {
  return task.waitingOn.length > 0 && STATUSES_THAT_START_IT.includes(status);
}

/**
 * Changes a task's status the same way from the panel and the board: a status it already has sends nothing, and done
 * asks first which of its features were delivered. `doneTask` is the task being asked about.
 */
export default function useStatusChange({ onSetStatus }) {
  const [doneTask, setDoneTask] = useState(null);

  const changeStatus = (task, status) => {
    if (status === task.status) {
      return;
    }
    const asksWhatWasDelivered = status === TaskStatus.Done && task.features.length > 0;
    if (asksWhatWasDelivered) {
      setDoneTask(task);
      return;
    }
    onSetStatus(task.id, { status });
  };

  const cancelDone = () => setDoneTask(null);
  const confirmDone = (delivered) => {
    setDoneTask(null);
    onSetStatus(doneTask.id, { status: TaskStatus.Done, delivered });
  };

  return { doneTask, changeStatus, cancelDone, confirmDone };
}
