from dataclasses import dataclass
from datetime import date
from typing import Callable, Iterable

from app.Plans.Models import KINDS, STATUSES, Plan, Task, TaskState, TaskStatus


@dataclass
class DeadlineBound:
    deadline: date
    set_by: Task


@dataclass
class DeadlineRange:
    """A task's deadline may be no earlier than any task before it and no later than any task after it."""

    earliest: DeadlineBound | None
    latest: DeadlineBound | None

    def to_json(self) -> dict:
        return {"earliest": _bound_date_text(self.earliest),
                "earliestSetBy": _bound_task_id(self.earliest),
                "latest": _bound_date_text(self.latest),
                "latestSetBy": _bound_task_id(self.latest)}


@dataclass
class DeadlineConflict:
    earlier: Task
    later: Task


def direct_dependents(plan: Plan, task_id: str) -> list[Task]:
    return [task for task in plan.tasks if task_id in task.depends_on_ids]


def tasks_before(plan: Plan, task_id: str) -> list[Task]:
    return _walk(plan, task_id, lambda task: [plan.find_task(other_id) for other_id in task.depends_on_ids])


def tasks_after(plan: Plan, task_id: str) -> list[Task]:
    return _walk(plan, task_id, lambda task: direct_dependents(plan, task.id))


def waiting_on(plan: Plan, task: Task) -> list[Task]:
    waited_on: list[Task] = []
    for other_id in task.depends_on_ids:
        other = plan.find_task(other_id)
        if other is None:
            continue
        is_waited_on = not other.is_done and not other.is_optional
        if is_waited_on:
            waited_on.append(other)
    return waited_on


def state_of(plan: Plan, task: Task) -> str:
    is_blocked = task.status == TaskStatus.TODO and len(waiting_on(plan, task)) > 0
    if is_blocked:
        return TaskState.BLOCKED
    return task.status


def would_close_loop(plan: Plan, task_id: str, depends_on_id: str) -> bool:
    if task_id == depends_on_id:
        return True
    return any(task.id == task_id for task in tasks_before(plan, depends_on_id))


def deadline_range(plan: Plan, task: Task) -> DeadlineRange:
    return DeadlineRange(earliest=_latest_deadline(tasks_before(plan, task.id)),
                         latest=_earliest_deadline(tasks_after(plan, task.id)))


def deadline_conflict(plan: Plan, task_id: str, depends_on_id: str) -> DeadlineConflict | None:
    """
    Answers whether "task depends on depends_on" would put deadlines out of order, comparing the latest deadline at or
    before depends_on with the earliest at or after the task.
    """

    before = _latest_deadline([plan.task(depends_on_id)] + tasks_before(plan, depends_on_id))
    after = _earliest_deadline([plan.task(task_id)] + tasks_after(plan, task_id))
    if before is None:
        return None
    if after is None:
        return None
    if before.deadline <= after.deadline:
        return None
    return DeadlineConflict(earlier=before.set_by, later=after.set_by)


def violations(plan: Plan) -> list[str]:
    """Answers every rule the plan breaks, in words: none for a plan this service kept, some for one edited by hand."""

    found = _shared_id_violations(plan)
    for task in plan.tasks:
        found += _task_violations(plan, task)
    found += _loop_violations(plan)
    for task in plan.tasks:
        found += _deadline_order_violations(plan, task)
    return found


def _shared_id_violations(plan: Plan) -> list[str]:
    task_ids = [task.id for task in plan.tasks]
    if len(task_ids) != len(set(task_ids)):
        return ["Two tasks share an id"]
    return []


def _task_violations(plan: Plan, task: Task) -> list[str]:
    found: list[str] = []
    if task.kind not in KINDS:
        found.append(f"'{task.name}' is of an unknown kind, {task.kind}")
    if task.status not in STATUSES:
        found.append(f"'{task.name}' has an unknown status, {task.status}")
    is_optional_goal = task.is_goal and task.is_optional
    if is_optional_goal:
        found.append(f"The goal '{task.name}' is optional")
    if len(task.depends_on_ids) != len(set(task.depends_on_ids)):
        found.append(f"'{task.name}' depends on the same task twice")
    found += _dependency_violations(plan, task)
    if task.has_started:
        found += [f"'{task.name}' has started while '{other.name}', which it depends on, is not done"
                  for other in waiting_on(plan, task)]
    return found


def _dependency_violations(plan: Plan, task: Task) -> list[str]:
    found: list[str] = []
    for other_id in task.depends_on_ids:
        other = plan.find_task(other_id)
        if other is None:
            found.append(f"'{task.name}' depends on a task that is not in the plan")
        elif other.is_goal:
            found.append(f"'{task.name}' depends on the goal '{other.name}'")
    return found


def _loop_violations(plan: Plan) -> list[str]:
    task_in_loop = _task_in_a_loop(plan)
    if task_in_loop is None:
        return []
    return [f"'{task_in_loop.name}' comes after itself"]


def _deadline_order_violations(plan: Plan, task: Task) -> list[str]:
    if task.deadline is None:
        return []
    found: list[str] = []
    for before in _dated(tasks_before(plan, task.id)):
        if before.deadline > task.deadline:
            found.append(f"'{before.set_by.name}' is due {before.deadline.isoformat()}, after '{task.name}', which "
                         f"comes after it, is due {task.deadline.isoformat()}")
    return found


def _task_in_a_loop(plan: Plan) -> Task | None:
    visiting: set[str] = set()
    finished: set[str] = set()
    for task in plan.tasks:
        if task.id in finished:
            continue
        task_in_loop = _visit(plan, task, visiting, finished)
        if task_in_loop is not None:
            return task_in_loop
    return None


def _visit(plan: Plan, task: Task, visiting: set[str], finished: set[str]) -> Task | None:
    """Walks the task's dependencies depth first, and answers the first task met again on the way."""

    visiting.add(task.id)
    for other_id in task.depends_on_ids:
        other = plan.find_task(other_id)
        if other is None or other.id in finished:
            continue
        if other.id in visiting:
            return other
        task_in_loop = _visit(plan, other, visiting, finished)
        if task_in_loop is not None:
            return task_in_loop
    visiting.discard(task.id)
    finished.add(task.id)
    return None


def _walk(plan: Plan, task_id: str, neighbours_of: Callable[[Task], Iterable[Task | None]]) -> list[Task]:
    start = plan.find_task(task_id)
    if start is None:
        return []

    seen: dict[str, Task] = {}
    to_visit = [start]
    while to_visit:
        task = to_visit.pop()
        for other in neighbours_of(task):
            if other is None:
                continue
            is_new = other.id not in seen and other.id != task_id
            if is_new:
                seen[other.id] = other
                to_visit.append(other)
    return list(seen.values())


def _dated(tasks: list[Task]) -> list[DeadlineBound]:
    return [DeadlineBound(deadline=task.deadline, set_by=task) for task in tasks if task.deadline is not None]


def _latest_deadline(tasks: list[Task]) -> DeadlineBound | None:
    bounds = _dated(tasks)
    if not bounds:
        return None
    return max(bounds, key=lambda bound: bound.deadline)


def _earliest_deadline(tasks: list[Task]) -> DeadlineBound | None:
    bounds = _dated(tasks)
    if not bounds:
        return None
    return min(bounds, key=lambda bound: bound.deadline)


def _bound_date_text(bound: DeadlineBound | None) -> str | None:
    if bound is None:
        return None
    return bound.deadline.isoformat()


def _bound_task_id(bound: DeadlineBound | None) -> str | None:
    if bound is None:
        return None
    return bound.set_by.id
