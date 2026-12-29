import logging
import threading
from dataclasses import dataclass, field
from datetime import date, timedelta
from pathlib import Path

from app.Plans.Errors import NotFound, PlannerError
from app.Plans.Models import TASK_ID_PREFIX, Feature, Plan, Task, TaskKind, clean_name, new_id
from app.Storage.Workspace import Workspace, read_json, write_json

TEMPLATES_FOLDER = '.templates'
TEMPLATE_FILE_VERSION = 1
TEMPLATE_ID_PREFIX = 'tpl'


@dataclass
class TemplateTask:
    id: str
    name: str
    kind: str = TaskKind.TASK
    is_optional: bool = False
    notes: str = ''
    owners: list[str] = field(default_factory=list)
    features: list[str] = field(default_factory=list)
    depends_on_ids: list[str] = field(default_factory=list)
    days_before_end: int | None = None

    def to_json(self) -> dict:
        return {"id": self.id, "name": self.name, "kind": self.kind, "optional": self.is_optional,
                "notes": self.notes, "owners": list(self.owners), "features": list(self.features),
                "dependsOn": list(self.depends_on_ids), "daysBeforeEnd": self.days_before_end}

    @staticmethod
    def from_json(task_json: dict) -> "TemplateTask":
        days_before_end = task_json.get("daysBeforeEnd")
        return TemplateTask(id=str(task_json["id"]), name=str(task_json["name"]),
                            kind=task_json.get("kind", TaskKind.TASK),
                            is_optional=bool(task_json.get("optional", False)),
                            notes=str(task_json.get("notes") or ''),
                            owners=[str(owner) for owner in task_json.get("owners") or []],
                            features=[str(feature) for feature in task_json.get("features") or []],
                            depends_on_ids=[str(task_id) for task_id in task_json.get("dependsOn") or []],
                            days_before_end=days_before_end if isinstance(days_before_end, int) else None)


@dataclass
class Template:
    id: str
    name: str
    created_on: date
    from_plan_name: str
    tasks: list[TemplateTask]

    @property
    def has_deadlines(self) -> bool:
        return any(task.days_before_end is not None for task in self.tasks)

    def to_summary_json(self) -> dict:
        return {"id": self.id, "name": self.name, "createdOn": self.created_on.isoformat(),
                "fromPlan": self.from_plan_name,
                "goals": [task.name for task in self.tasks if task.kind == TaskKind.GOAL],
                "tasks": sum(1 for task in self.tasks if task.kind != TaskKind.GOAL),
                "hasDeadlines": self.has_deadlines}

    def to_json(self) -> dict:
        return {"version": TEMPLATE_FILE_VERSION, "id": self.id, "name": self.name,
                "createdOn": self.created_on.isoformat(), "fromPlan": self.from_plan_name,
                "tasks": [task.to_json() for task in self.tasks]}

    @staticmethod
    def from_json(template_json: dict) -> "Template":
        version = template_json.get("version", TEMPLATE_FILE_VERSION)
        is_readable_version = isinstance(version, int) and version <= TEMPLATE_FILE_VERSION
        if not is_readable_version:
            raise PlannerError(f"The template is of version {version}, newer than this service reads")
        return Template(id=str(template_json["id"]), name=str(template_json["name"]),
                        created_on=date.fromisoformat(template_json["createdOn"]),
                        from_plan_name=str(template_json.get("fromPlan") or ''),
                        tasks=[TemplateTask.from_json(task) for task in template_json.get("tasks") or []])


def template_from_plan(plan: Plan, name: str, today: date) -> Template:
    """Keeps the plan without its progress: every task to do, every deadline counted back from the plan's last one."""

    deadlines = [task.deadline for task in plan.tasks if task.deadline is not None]
    end = max(deadlines) if deadlines else None
    return Template(id=new_id(TEMPLATE_ID_PREFIX), name=clean_name(name, "A template"), created_on=today,
                    from_plan_name=plan.name, tasks=[_template_task(task, end) for task in plan.tasks])


def tasks_from_template(template: Template, end: date | None) -> list[Task]:
    """Gives the template's tasks new ids and counts each deadline back from the end, which a dated template needs."""

    lacks_end = template.has_deadlines and end is None
    if lacks_end:
        raise PlannerError("This template has deadlines: give the date of the plan's last deadline")

    new_ids = {task.id: new_id(TASK_ID_PREFIX) for task in template.tasks}
    return [_plan_task(task, new_ids, end) for task in template.tasks]


def _template_task(task: Task, end: date | None) -> TemplateTask:
    return TemplateTask(id=task.id, name=task.name, kind=task.kind, is_optional=task.is_optional, notes=task.notes,
                        owners=list(task.owners), features=[feature.name for feature in task.features],
                        depends_on_ids=list(task.depends_on_ids), days_before_end=_days_before(task.deadline, end))


def _plan_task(task: TemplateTask, new_ids: dict[str, str], end: date | None) -> Task:
    return Task(id=new_ids[task.id], name=task.name, kind=task.kind, is_optional=task.is_optional, notes=task.notes,
                owners=list(task.owners), features=[Feature(name=feature) for feature in task.features],
                depends_on_ids=[new_ids[other_id] for other_id in task.depends_on_ids if other_id in new_ids],
                deadline=_day_before(end, task.days_before_end))


def _days_before(deadline: date | None, end: date | None) -> int | None:
    if deadline is None:
        return None
    if end is None:
        return None
    return (end - deadline).days


def _day_before(end: date | None, days_before_end: int | None) -> date | None:
    if end is None:
        return None
    if days_before_end is None:
        return None
    return end - timedelta(days=days_before_end)


class TemplateStore:
    def __init__(self, workspace: Workspace, logger: logging.Logger):
        self.folder = workspace.own_file(TEMPLATES_FOLDER)
        self.logger = logger
        self._lock = threading.Lock()

    def list_templates(self) -> list[Template]:
        if not self.folder.is_dir():
            return []
        templates = []
        for path in sorted(self.folder.glob('*.json')):
            try:
                templates.append(Template.from_json(read_json(path)))
            except (OSError, ValueError, KeyError, TypeError, PlannerError) as error:
                self.logger.warning(f"Skipped the template {path.name}: {type(error).__name__}: {error}")
        return sorted(templates, key=lambda template: template.name.lower())

    def get(self, template_id: str) -> Template:
        path = self._path(template_id)
        if not path.is_file():
            raise NotFound("There is no such template")
        try:
            return Template.from_json(read_json(path))
        except (OSError, ValueError, KeyError, TypeError) as error:
            raise PlannerError(f"The template cannot be read: {error}") from error

    def add(self, template: Template) -> None:
        with self._lock:
            self.folder.mkdir(exist_ok=True)
            write_json(self._path(template.id), template.to_json())

    def remove(self, template_id: str) -> None:
        path = self._path(template_id)
        if not path.is_file():
            raise NotFound("There is no such template")
        path.unlink()

    def _path(self, template_id: str) -> Path:
        is_plain_id = template_id.replace('_', '').isalnum()
        if not is_plain_id:
            raise NotFound("There is no such template")
        return self.folder / f"{template_id}.json"
