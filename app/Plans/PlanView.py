from dataclasses import dataclass
from datetime import date

from app.Plans import Rules
from app.Plans.Models import Plan, Task, TaskState


@dataclass
class TaskView:
    task: Task
    state: str
    waiting_on_ids: list[str]
    dependent_ids: list[str]
    deadline_range: Rules.DeadlineRange
    is_overdue: bool

    def to_json(self) -> dict:
        return self.task.to_json() | {
            "state": self.state,
            "waitingOn": list(self.waiting_on_ids),
            "dependents": list(self.dependent_ids),
            "deadlineRange": self.deadline_range.to_json(),
            "overdue": self.is_overdue,
        }


@dataclass
class StateCounts:
    todo: int
    blocked: int
    in_progress: int
    on_hold: int
    done: int


@dataclass
class PlanSummary:
    task_count: int
    goal_count: int
    goals_done: int
    is_complete: bool
    completed_on: str | None
    work_states: StateCounts
    overdue_count: int
    next_deadline: date | None

    def to_json(self) -> dict:
        return {
            "tasks": self.task_count,
            "goals": self.goal_count,
            "goalsDone": self.goals_done,
            "complete": self.is_complete,
            "completedOn": self.completed_on,
            TaskState.TODO: self.work_states.todo,
            TaskState.BLOCKED: self.work_states.blocked,
            TaskState.IN_PROGRESS: self.work_states.in_progress,
            TaskState.ON_HOLD: self.work_states.on_hold,
            TaskState.DONE: self.work_states.done,
            "overdue": self.overdue_count,
            "nextDeadline": self.next_deadline.isoformat() if self.next_deadline else None,
        }


@dataclass
class PlanView:
    """Holds the plan as the page draws it, each task with what the rules make of it, so the page decides nothing."""

    plan: Plan
    directory: str
    today: date
    tasks: list[TaskView]
    summary: PlanSummary

    def to_json(self) -> dict:
        return {
            "id": self.plan.id,
            "name": self.plan.name,
            "directory": self.directory,
            "createdOn": self.plan.created_on.isoformat(),
            "archived": self.plan.is_archived,
            "today": self.today.isoformat(),
            "tasks": [task.to_json() for task in self.tasks],
            "summary": self.summary.to_json(),
        }


@dataclass
class ListedPlan:
    view: PlanView

    @property
    def name(self) -> str:
        return self.view.plan.name

    def to_json(self) -> dict:
        plan = self.view.plan
        return {
            "id": plan.id,
            "name": plan.name,
            "directory": self.view.directory,
            "createdOn": plan.created_on.isoformat(),
            "archived": plan.is_archived,
            "summary": self.view.summary.to_json(),
            "goals": [goal.name for goal in plan.goals],
        }


def view_of(plan: Plan, directory: str, today: date) -> PlanView:
    tasks = [_task_view(plan, task, today) for task in plan.tasks]
    return PlanView(plan=plan, directory=directory, today=today, tasks=tasks, summary=_summary(tasks))


def _task_view(plan: Plan, task: Task, today: date) -> TaskView:
    is_overdue = task.deadline is not None and not task.is_done and task.deadline < today
    return TaskView(task=task,
                    state=Rules.state_of(plan, task),
                    waiting_on_ids=[other.id for other in Rules.waiting_on(plan, task)],
                    dependent_ids=[other.id for other in Rules.direct_dependents(plan, task.id)],
                    deadline_range=Rules.deadline_range(plan, task),
                    is_overdue=is_overdue)


def _summary(tasks: list[TaskView]) -> PlanSummary:
    work = [view for view in tasks if not view.task.is_goal]
    goals = [view.task for view in tasks if view.task.is_goal]
    is_complete = _is_complete(goals)
    return PlanSummary(task_count=len(work),
                       goal_count=len(goals),
                       goals_done=sum(1 for goal in goals if goal.is_done),
                       is_complete=is_complete,
                       completed_on=_completed_on(goals) if is_complete else None,
                       work_states=_state_counts(work),
                       overdue_count=sum(1 for view in tasks if view.is_overdue),
                       next_deadline=_next_deadline(tasks))


def _is_complete(goals: list[Task]) -> bool:
    """A plan always has a goal and a goal is never optional, so the plan is done once every goal is."""

    return len(goals) > 0 and all(goal.is_done for goal in goals)


def _completed_on(goals: list[Task]) -> str | None:
    return max(goal.to_json()["doneOn"] for goal in goals)


def _state_counts(work: list[TaskView]) -> StateCounts:
    states = [view.state for view in work]
    return StateCounts(todo=states.count(TaskState.TODO),
                       blocked=states.count(TaskState.BLOCKED),
                       in_progress=states.count(TaskState.IN_PROGRESS),
                       on_hold=states.count(TaskState.ON_HOLD),
                       done=states.count(TaskState.DONE))


def _next_deadline(tasks: list[TaskView]) -> date | None:
    open_deadlines = [view.task.deadline for view in tasks
                      if view.task.deadline is not None and not view.task.is_done]
    if not open_deadlines:
        return None
    return min(open_deadlines)
