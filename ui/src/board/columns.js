import { TaskState, TaskStatus } from '../api/plannerModel';

// A column is a stored status, so every column is one a card can be moved to. Waiting is worked out, never set: a
// waiting task is a card marked so under To do.
export const COLUMN_STATUSES = [TaskStatus.Todo, TaskStatus.InProgress, TaskStatus.OnHold, TaskStatus.Done];

/** Sorts the plan's tasks and goals into a column per status, what to look at first on top. */
export function columnsOf(tasks) {
  return COLUMN_STATUSES.map((status) => ({
    status,
    tasks: tasks.filter((task) => task.status === status).sort(status === TaskStatus.Done ? byLastDone : byUrgency),
  }));
}

/** Tasks that can start come before those waiting, then the earliest deadline, and those with none last. */
function byUrgency(first, second) {
  const waitingOrder = Number(first.state === TaskState.Blocked) - Number(second.state === TaskState.Blocked);
  return waitingOrder || compareDays(first.deadline, second.deadline);
}

function byLastDone(first, second) {
  return compareDays(second.doneOn, first.doneOn);
}

/** Days are yyyy-mm-dd, so they sort as text. */
function compareDays(first, second) {
  if (first === second) {
    return 0;
  }
  if (!first) {
    return 1;
  }
  if (!second) {
    return -1;
  }
  return first < second ? -1 : 1;
}
