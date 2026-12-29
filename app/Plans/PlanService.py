import copy
import logging
import threading
from datetime import date
from typing import Callable

from app.Plans import Rules
from app.Plans.Errors import PlannerError, RuleBroken
from app.Plans.Models import (KINDS, MAX_FEATURES, MAX_NOTES_LENGTH, MAX_OWNERS, PLAN_ID_PREFIX, STARTED_STATUSES,
                              STATUSES, TASK_ID_PREFIX, Feature, FeatureDelivery, Plan, Task, TaskKind, TaskStatus,
                              clean_name, delivery_from_json, new_id, parse_date)
from app.Plans.PlanView import ListedPlan, PlanView, view_of
from app.Retrospective.Retrospective import Retrospective, retrospective
from app.Storage.DirectoryBrowser import DirectoryBrowser
from app.Storage.PlanStore import FoundPlan, PlanStore, UnreadablePlan
from app.Templates.Templates import Template, TemplateStore, tasks_from_template, template_from_plan

DAY_FORMAT = '%d %b %Y'


class PlanService:
    """
    Every change to a plan reads its plan.json, changes a copy, checks the copy against the rules and writes it. One
    lock holds them, so two tabs' changes apply one after the other.
    """

    def __init__(self, store: PlanStore, directories: DirectoryBrowser, templates: TemplateStore,
                 today: Callable[[], date], logger: logging.Logger):
        self.store = store
        self.directories = directories
        self.templates = templates
        self.today = today
        self.logger = logger
        self.lock = threading.RLock()

    def list_plans(self) -> list[ListedPlan | UnreadablePlan]:
        with self.lock:
            found = self.store.find_plans()
        listed = [self._listed(entry) for entry in found]
        return sorted(listed, key=lambda plan: plan.name.lower())

    def get(self, plan_id: str) -> PlanView:
        with self.lock:
            directory, plan = self.store.read(plan_id)
        return view_of(plan, directory, self.today())

    def create(self, body: dict) -> PlanView:
        name = clean_name(body.get("name"), "A plan")
        with self.lock:
            directory = self.directories.check_for_new_plan(_required_text(body.get("directory"),
                                                                           "The working directory"))
            tasks = self._first_tasks(body)
            if not any(task.is_goal for task in tasks):
                raise PlannerError("A plan needs at least one goal - its definition of done")

            plan = Plan(id=new_id(PLAN_ID_PREFIX), name=name, created_on=self.today(), tasks=tasks)
            self._check_new(plan)
            self.store.create(directory, plan)

        self.logger.info(f"Made the plan {plan.id} in '{directory}' with {len(plan.tasks)} task(s)")
        return view_of(plan, directory, self.today())

    def update(self, plan_id: str, body: dict) -> PlanView:
        """Renames the plan, archives it or brings it back: whichever of name and archived the body holds."""

        says_nothing = "name" not in body and "archived" not in body
        if says_nothing:
            raise PlannerError("Say the plan's new name, or whether it is archived")
        is_archived = body.get("archived")
        has_archived_of_wrong_kind = "archived" in body and not isinstance(is_archived, bool)
        if has_archived_of_wrong_kind:
            raise PlannerError("Archived is true or false")

        def rename_or_archive(plan: Plan):
            if "name" in body:
                plan.name = clean_name(body.get("name"), "A plan")
            if isinstance(is_archived, bool):
                plan.is_archived = is_archived

        view = self._change(plan_id, rename_or_archive)
        if isinstance(is_archived, bool):
            self._log_archived(plan_id, is_archived)
        return view

    def remove(self, plan_id: str) -> None:
        with self.lock:
            directory = self.store.remove(plan_id)
        self.logger.info(f"Removed the plan {plan_id}'s plan.json from '{directory}'")

    def retrospective(self, plan_id: str) -> Retrospective:
        with self.lock:
            _, plan = self.store.read(plan_id)
        return retrospective(plan, self.today())

    def save_as_template(self, plan_id: str, body: dict) -> Template:
        with self.lock:
            _, plan = self.store.read(plan_id)
            template = template_from_plan(plan, body.get("name") or plan.name, self.today())
            self.templates.add(template)
        self.logger.info(f"Saved the plan {plan_id} as the template {template.id}")
        return template

    def add_task(self, plan_id: str, body: dict) -> PlanView:
        kind = body.get("kind", TaskKind.TASK)
        if kind not in KINDS:
            raise PlannerError(f"A task's kind is one of {', '.join(KINDS)}")

        def add_new_task(plan: Plan):
            task = Task(id=new_id(TASK_ID_PREFIX), name=clean_name(body.get("name"), _what_is_named(kind)),
                        kind=TaskKind(kind))
            plan.tasks.append(task)
            for later_id in _task_ids(body.get("before")):
                self._make_depend(plan, plan.task(later_id), task)
            for earlier_id in _task_ids(body.get("after")):
                self._make_depend(plan, task, plan.task(earlier_id))

        return self._change(plan_id, add_new_task)

    def update_task(self, plan_id: str, task_id: str, body: dict) -> PlanView:
        def change_task(plan: Plan):
            task = plan.task(task_id)
            if "name" in body:
                task.name = clean_name(body["name"], _what_is_named(task.kind))
            if "notes" in body:
                task.notes = _clean_notes(body["notes"])
            if "owners" in body:
                task.owners = _clean_owners(body["owners"])
            if "features" in body:
                task.features = _clean_features(body["features"], task)
            if "optional" in body:
                self._set_optional(plan, task, body["optional"])
            if "deadline" in body:
                self._set_deadline(plan, task, parse_date(body["deadline"], "The deadline"))

        return self._change(plan_id, change_task)

    def set_status(self, plan_id: str, task_id: str, body: dict) -> PlanView:
        status = body.get("status")
        if status not in STATUSES:
            raise PlannerError(f"A status is one of {', '.join(STATUSES)}")

        def change_status(plan: Plan):
            task = plan.task(task_id)
            if task.status == status:
                return
            _check_can_reopen(plan, task)
            if status in STARTED_STATUSES:
                _check_not_waiting(plan, task)
            self._move_to_status(task, TaskStatus(status), body.get("delivered"))

        return self._change(plan_id, change_status)

    def remove_task(self, plan_id: str, task_id: str) -> PlanView:
        def remove_task(plan: Plan):
            task = plan.task(task_id)
            is_last_goal = task.is_goal and len(plan.goals) == 1
            if is_last_goal:
                raise RuleBroken("A plan keeps at least one goal - add another before removing this one")
            plan.tasks.remove(task)
            for other in plan.tasks:
                if task.id in other.depends_on_ids:
                    other.depends_on_ids.remove(task.id)

        return self._change(plan_id, remove_task)

    def add_dependency(self, plan_id: str, body: dict) -> PlanView:
        def add_dependency(plan: Plan):
            self._make_depend(plan, plan.task(_required_text(body.get("task"), "The task")),
                              plan.task(_required_text(body.get("dependsOn"), "What it depends on")))

        return self._change(plan_id, add_dependency)

    def remove_dependency(self, plan_id: str, task_id: str, depends_on_id: str) -> PlanView:
        def remove_dependency(plan: Plan):
            task = plan.task(task_id)
            if depends_on_id in task.depends_on_ids:
                task.depends_on_ids.remove(depends_on_id)

        return self._change(plan_id, remove_dependency)

    def _make_depend(self, plan: Plan, task: Task, depends_on: Task) -> None:
        if depends_on.id in task.depends_on_ids:
            return
        if task.id == depends_on.id:
            raise RuleBroken("A task can't depend on itself")
        if depends_on.is_goal:
            raise RuleBroken(f"Nothing can depend on '{depends_on.name}': a goal is an end")
        if Rules.would_close_loop(plan, task.id, depends_on.id):
            raise RuleBroken(f"'{task.name}' can't depend on '{depends_on.name}': '{depends_on.name}' already comes "
                             f"after it")
        would_wait_once_started = task.has_started and not depends_on.is_done and not depends_on.is_optional
        if would_wait_once_started:
            raise RuleBroken(f"'{task.name}' has started, so it can't wait on '{depends_on.name}', which is not done. "
                             f"Set it to on hold or to do first, or keep the new task apart.")
        _check_deadline_order(plan, task, depends_on)
        task.depends_on_ids.append(depends_on.id)

    def _move_to_status(self, task: Task, status: TaskStatus, delivered_json: object) -> None:
        today = self.today()
        if status == TaskStatus.TODO:
            task.started_on = None
        is_starting = status in STARTED_STATUSES and task.started_on is None
        if is_starting:
            task.started_on = today

        if status == TaskStatus.DONE:
            task.done_on = today
            if delivered_json is not None:
                _mark_delivered(task, delivered_json)
        else:
            task.done_on = None
            for feature in task.features:
                feature.delivery = FeatureDelivery.UNDECIDED

        task.status = status

    def _set_optional(self, plan: Plan, task: Task, value: object) -> None:
        if not isinstance(value, bool):
            raise PlannerError("Optional is true or false")
        if value == task.is_optional:
            return
        is_goal_made_optional = value and task.is_goal
        if is_goal_made_optional:
            raise RuleBroken("A goal can't be optional: it is what the plan is for")
        is_made_required_while_not_done = not value and not task.is_done
        if is_made_required_while_not_done:
            _check_no_dependent_started(plan, task)
        task.is_optional = value

    def _set_deadline(self, plan: Plan, task: Task, deadline: date | None) -> None:
        if deadline is not None:
            allowed = Rules.deadline_range(plan, task)
            _check_not_due_before(task, deadline, allowed.earliest)
            _check_not_due_after(task, deadline, allowed.latest)
        task.deadline = deadline

    def _new_goal(self, goal_json: object) -> Task:
        if isinstance(goal_json, str):
            goal_json = {"name": goal_json}
        if not isinstance(goal_json, dict):
            raise PlannerError("A goal is {\"name\": ..., \"deadline\": ...}")
        return Task(id=new_id(TASK_ID_PREFIX), name=clean_name(goal_json.get("name"), "A goal"), kind=TaskKind.GOAL,
                    deadline=parse_date(goal_json.get("deadline"), "A goal's deadline"))

    def _first_tasks(self, body: dict) -> list[Task]:
        template_id = body.get("templateId")
        if template_id:
            template = self.templates.get(str(template_id))
            return tasks_from_template(template, parse_date(body.get("endDate"), "The plan's last deadline"))
        return [self._new_goal(goal_json) for goal_json in _list_of(body.get("goals"), "The goals")]

    def _listed(self, entry: FoundPlan | UnreadablePlan) -> ListedPlan | UnreadablePlan:
        if isinstance(entry, UnreadablePlan):
            return entry
        return ListedPlan(view_of(entry.plan, entry.directory, self.today()))

    def _log_archived(self, plan_id: str, is_archived: bool) -> None:
        if is_archived:
            self.logger.info(f"Archived the plan {plan_id}")
        else:
            self.logger.info(f"Brought back the plan {plan_id}")

    def _change(self, plan_id: str, change: Callable[[Plan], None]) -> PlanView:
        with self.lock:
            directory, plan = self.store.read(plan_id)
            changed = copy.deepcopy(plan)
            change(changed)
            self._check_change(plan, changed)
            self.store.write(directory, changed)
        return view_of(changed, directory, self.today())

    def _check_new(self, plan: Plan) -> None:
        self._refuse_new_violations(set(), plan)

    def _check_change(self, before: Plan, after: Plan) -> None:
        self._refuse_new_violations(set(Rules.violations(before)), after)

    def _refuse_new_violations(self, known: set[str], plan: Plan) -> None:
        new = [violation for violation in Rules.violations(plan) if violation not in known]
        if new:
            self.logger.warning(f"Refused a change that would break a rule: {new[0]}")
            raise RuleBroken(new[0])


def _check_can_reopen(plan: Plan, task: Task) -> None:
    is_required_and_done = task.is_done and not task.is_optional
    if not is_required_and_done:
        return
    started = _started_dependents(plan, task)
    if started:
        raise RuleBroken(f"'{task.name}' can't be reopened: {_quoted_names(started)}, which "
                         f"{_one_or_many(started, 'depends', 'depend')} on it, "
                         f"{_one_or_many(started, 'has', 'have')} started. Set "
                         f"{_one_or_many(started, 'it', 'them')} to on hold or to do first, or add a new task "
                         f"instead.")


def _check_not_waiting(plan: Plan, task: Task) -> None:
    waiting = Rules.waiting_on(plan, task)
    if waiting:
        raise RuleBroken(f"'{task.name}' waits on {_quoted_names(waiting)}, which "
                         f"{_one_or_many(waiting, 'is', 'are')} not done yet")


def _check_no_dependent_started(plan: Plan, task: Task) -> None:
    started = _started_dependents(plan, task)
    if started:
        raise RuleBroken(f"'{task.name}' has to stay optional: {_quoted_names(started)} "
                         f"{_one_or_many(started, 'has', 'have')} started, and '{task.name}' is not done")


def _check_deadline_order(plan: Plan, task: Task, depends_on: Task) -> None:
    conflict = Rules.deadline_conflict(plan, task.id, depends_on.id)
    if conflict is not None:
        raise RuleBroken(f"'{task.name}' can't depend on '{depends_on.name}': '{conflict.earlier.name}' would come "
                         f"before '{conflict.later.name}' but is due later, {_day_text(conflict.earlier.deadline)} "
                         f"against {_day_text(conflict.later.deadline)}")


def _check_not_due_before(task: Task, deadline: date, earliest: Rules.DeadlineBound | None) -> None:
    if earliest is None:
        return
    if deadline < earliest.deadline:
        raise RuleBroken(f"'{task.name}' can't be due before {_day_text(earliest.deadline)}: "
                         f"'{earliest.set_by.name}', which comes before it, is due then")


def _check_not_due_after(task: Task, deadline: date, latest: Rules.DeadlineBound | None) -> None:
    if latest is None:
        return
    if deadline > latest.deadline:
        raise RuleBroken(f"'{task.name}' can't be due after {_day_text(latest.deadline)}: "
                         f"'{latest.set_by.name}', which comes after it, is due then")


def _started_dependents(plan: Plan, task: Task) -> list[Task]:
    return [other for other in Rules.direct_dependents(plan, task.id) if other.has_started]


def _what_is_named(kind: str) -> str:
    if kind == TaskKind.GOAL:
        return "A goal"
    return "A task"


def _quoted_names(tasks: list[Task]) -> str:
    names = [f"'{task.name}'" for task in tasks]
    if len(names) == 1:
        return names[0]
    return ', '.join(names[:-1]) + ' and ' + names[-1]


def _one_or_many(tasks: list[Task], word_for_one: str, word_for_many: str) -> str:
    if len(tasks) == 1:
        return word_for_one
    return word_for_many


def _day_text(value: date | None) -> str:
    if value is None:
        return ''
    return value.strftime(DAY_FORMAT)


def _required_text(value: object, what: str) -> str:
    if not isinstance(value, str):
        raise PlannerError(f"{what} is missing")
    return value


def _list_of(value: object, what: str) -> list:
    if value is None:
        return []
    if not isinstance(value, list):
        raise PlannerError(f"{what} are a list")
    return value


def _task_ids(value: object) -> list[str]:
    return [str(task_id) for task_id in _list_of(value, "The tasks")]


def _clean_notes(value: object) -> str:
    if value is None:
        return ''
    if not isinstance(value, str):
        raise PlannerError("Notes are text")
    if len(value) > MAX_NOTES_LENGTH:
        raise PlannerError(f"Notes are at most {MAX_NOTES_LENGTH:,} characters")
    return value


def _clean_owners(value: object) -> list[str]:
    """Keeps each owner once by name, whatever its case."""

    owners: list[str] = []
    for owner_json in _list_of(value, "The owners"):
        name = clean_name(owner_json, "An owner")
        if name.lower() not in (kept.lower() for kept in owners):
            owners.append(name)
    if len(owners) > MAX_OWNERS:
        raise PlannerError(f"A task has at most {MAX_OWNERS} owners")
    return owners


def _clean_features(value: object, task: Task) -> list[Feature]:
    """Keeps the features by name, and whether each was delivered only on a task that is done."""

    earlier_deliveries = {feature.name: feature.delivery for feature in task.features}
    features: list[Feature] = []
    for feature_json in _list_of(value, "The features"):
        name = clean_name(_feature_name(feature_json), "A feature")
        if any(feature.name == name for feature in features):
            continue
        delivery = _feature_delivery(feature_json, earlier_deliveries.get(name, FeatureDelivery.UNDECIDED))
        if not task.is_done:
            delivery = FeatureDelivery.UNDECIDED
        features.append(Feature(name=name, delivery=delivery))
    if len(features) > MAX_FEATURES:
        raise PlannerError(f"A task has at most {MAX_FEATURES} features")
    return features


def _feature_name(feature_json: object) -> object:
    if isinstance(feature_json, dict):
        return feature_json.get("name")
    return feature_json


def _feature_delivery(feature_json: object, earlier: FeatureDelivery) -> FeatureDelivery:
    if not isinstance(feature_json, dict):
        return earlier
    if "delivered" not in feature_json:
        return earlier
    return delivery_from_json(feature_json["delivered"])


def _mark_delivered(task: Task, delivered_json: object) -> None:
    """Marks by name which of its features a task marked done delivered."""

    if not isinstance(delivered_json, dict):
        raise PlannerError("Delivered is {\"<feature>\": true or false}")
    for feature in task.features:
        feature.delivery = delivery_from_json(delivered_json.get(feature.name))
