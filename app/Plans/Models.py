import secrets
from dataclasses import dataclass, field
from datetime import date
from enum import Enum, StrEnum

from app.Plans.Errors import NotFound, PlannerError


class TaskStatus(StrEnum):
    TODO = 'todo'
    IN_PROGRESS = 'in_progress'
    ON_HOLD = 'on_hold'
    DONE = 'done'


class TaskState(StrEnum):
    """The page colours a task by its state, and a task to do that still waits on another is blocked."""

    TODO = 'todo'
    BLOCKED = 'blocked'
    IN_PROGRESS = 'in_progress'
    ON_HOLD = 'on_hold'
    DONE = 'done'


class TaskKind(StrEnum):
    TASK = 'task'
    GOAL = 'goal'


class FeatureDelivery(Enum):
    UNDECIDED = None
    DELIVERED = True
    NOT_DELIVERED = False


KINDS = list(TaskKind)
STATUSES = list(TaskStatus)

PLAN_FILE_VERSION = 1

PLAN_ID_PREFIX = 'plan'
TASK_ID_PREFIX = 't'
ID_RANDOM_BYTES = 6

MAX_NAME_LENGTH = 200
MAX_NOTES_LENGTH = 20_000
MAX_OWNERS = 20
MAX_FEATURES = 50

STARTED_STATUSES = (TaskStatus.IN_PROGRESS, TaskStatus.DONE)


def new_id(prefix: str) -> str:
    return f"{prefix}_{secrets.token_hex(ID_RANDOM_BYTES)}"


def delivery_from_json(value: object) -> FeatureDelivery:
    if isinstance(value, bool):
        return FeatureDelivery(value)
    return FeatureDelivery.UNDECIDED


@dataclass
class Feature:
    name: str
    delivery: FeatureDelivery = FeatureDelivery.UNDECIDED

    def to_json(self) -> dict:
        return {"name": self.name, "delivered": self.delivery.value}

    @staticmethod
    def from_json(feature_json: dict) -> "Feature":
        delivery = delivery_from_json(feature_json.get("delivered"))
        return Feature(name=str(feature_json["name"]), delivery=delivery)


@dataclass
class Task:
    id: str
    name: str
    kind: str = TaskKind.TASK
    status: str = TaskStatus.TODO
    is_optional: bool = False
    notes: str = ''
    deadline: date | None = None
    owners: list[str] = field(default_factory=list)
    features: list[Feature] = field(default_factory=list)
    started_on: date | None = None
    done_on: date | None = None
    depends_on_ids: list[str] = field(default_factory=list)

    @property
    def is_goal(self) -> bool:
        return self.kind == TaskKind.GOAL

    @property
    def is_done(self) -> bool:
        return self.status == TaskStatus.DONE

    @property
    def has_started(self) -> bool:
        return self.status in STARTED_STATUSES

    def to_json(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "kind": self.kind,
            "status": self.status,
            "optional": self.is_optional,
            "notes": self.notes,
            "deadline": _date_text(self.deadline),
            "owners": list(self.owners),
            "features": [feature.to_json() for feature in self.features],
            "startedOn": _date_text(self.started_on),
            "doneOn": _date_text(self.done_on),
            "dependsOn": list(self.depends_on_ids),
        }

    @staticmethod
    def from_json(task_json: dict) -> "Task":
        return Task(id=str(task_json["id"]),
                    name=str(task_json["name"]),
                    kind=task_json.get("kind", TaskKind.TASK),
                    status=task_json.get("status", TaskStatus.TODO),
                    is_optional=bool(task_json.get("optional", False)),
                    notes=str(task_json.get("notes") or ''),
                    deadline=_date_from_text(task_json.get("deadline")),
                    owners=[str(owner) for owner in task_json.get("owners") or []],
                    features=[Feature.from_json(feature) for feature in task_json.get("features") or []],
                    started_on=_date_from_text(task_json.get("startedOn")),
                    done_on=_date_from_text(task_json.get("doneOn")),
                    depends_on_ids=[str(task_id) for task_id in task_json.get("dependsOn") or []])


@dataclass
class Plan:
    id: str
    name: str
    created_on: date
    tasks: list[Task] = field(default_factory=list)
    is_archived: bool = False

    def task(self, task_id: str) -> Task:
        task = self.find_task(task_id)
        if task is None:
            raise NotFound(f"No task {task_id} in this plan")
        return task

    def find_task(self, task_id: str) -> Task | None:
        return next((task for task in self.tasks if task.id == task_id), None)

    @property
    def goals(self) -> list[Task]:
        return [task for task in self.tasks if task.is_goal]

    def to_json(self) -> dict:
        return {
            "version": PLAN_FILE_VERSION,
            "id": self.id,
            "name": self.name,
            "createdOn": _date_text(self.created_on),
            "archived": self.is_archived,
            "tasks": [task.to_json() for task in self.tasks],
        }

    @staticmethod
    def from_json(plan_json: dict) -> "Plan":
        version = plan_json.get("version", PLAN_FILE_VERSION)
        is_readable_version = isinstance(version, int) and version <= PLAN_FILE_VERSION
        if not is_readable_version:
            raise PlannerError(f"plan.json is of version {version}, newer than this service reads")

        created_on = _date_from_text(plan_json.get("createdOn"))
        return Plan(id=str(plan_json["id"]),
                    name=str(plan_json["name"]),
                    created_on=created_on or date.today(),
                    tasks=[Task.from_json(task) for task in plan_json.get("tasks") or []],
                    is_archived=plan_json.get("archived") is True)


def clean_name(value: object, what: str) -> str:
    is_filled_text = isinstance(value, str) and value.strip() != ''
    if not is_filled_text:
        raise PlannerError(f"{what} needs a name")
    name = ' '.join(str(value).split())
    if len(name) > MAX_NAME_LENGTH:
        raise PlannerError(f"{what}'s name is at most {MAX_NAME_LENGTH} characters")
    return name


def parse_date(value: object, what: str) -> date | None:
    is_missing = value is None or value == ''
    if is_missing:
        return None
    if not isinstance(value, str):
        raise PlannerError(f"{what} is a date, yyyy-mm-dd")
    try:
        return date.fromisoformat(value)
    except ValueError:
        raise PlannerError(f"{what} is a date, yyyy-mm-dd, not '{value}'") from None


def _date_text(value: date | None) -> str | None:
    if value is None:
        return None
    return value.isoformat()


def _date_from_text(value: object) -> date | None:
    is_filled_text = isinstance(value, str) and value != ''
    if not is_filled_text:
        return None
    return date.fromisoformat(str(value))
