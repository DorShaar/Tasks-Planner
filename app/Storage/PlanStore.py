import logging
import os
from dataclasses import dataclass
from pathlib import Path

from app.Plans.Errors import NotFound, PlannerError
from app.Plans.Models import Plan
from app.Storage.Workspace import Workspace, read_json, write_json

PLAN_FILE = 'plan.json'

MAX_FOLDER_DEPTH = 6


@dataclass
class FoundPlan:
    directory: str
    plan: Plan


@dataclass
class UnreadablePlan:
    directory: str
    error: str

    @property
    def name(self) -> str:
        return self.directory

    def to_json(self) -> dict:
        return {"id": None, "name": self.directory, "directory": self.directory, "error": self.error}


class PlanStore:
    """Each plan is the plan.json in its working directory, found by looking, so a moved directory is still the plan."""

    def __init__(self, workspace: Workspace, logger: logging.Logger):
        self.workspace = workspace
        self.logger = logger
        self._directory_by_plan_id: dict[str, str] = {}

    def find_plans(self) -> list[FoundPlan | UnreadablePlan]:
        found: list[FoundPlan | UnreadablePlan] = []
        root = self.workspace.root
        for current, directories, files in os.walk(root):
            path = Path(current)
            directories[:] = sorted(name for name in directories if not name.startswith('.'))
            holds_plan = path != root and PLAN_FILE in files
            if holds_plan:
                found.append(self._entry(path))
                directories.clear()
            elif self._depth(path) >= MAX_FOLDER_DEPTH:
                directories.clear()

        self._directory_by_plan_id = {entry.plan.id: entry.directory
                                      for entry in found if isinstance(entry, FoundPlan)}
        return found

    def directory_of(self, plan_id: str) -> str:
        directory = self._directory_by_plan_id.get(plan_id)
        is_still_there = directory is not None and self._holds_plan(directory)
        if not is_still_there:
            self.find_plans()
            directory = self._directory_by_plan_id.get(plan_id)
        if directory is None:
            raise NotFound("There is no such plan - its folder may have been moved or removed")
        return directory

    def read(self, plan_id: str) -> tuple[str, Plan]:
        directory = self.directory_of(plan_id)
        plan = self._read(self.workspace.resolve(directory) / PLAN_FILE)
        holds_another_plan = plan.id != plan_id
        if holds_another_plan:
            self._directory_by_plan_id.pop(plan_id, None)
            directory = self.directory_of(plan_id)
            plan = self._read(self.workspace.resolve(directory) / PLAN_FILE)
        return directory, plan

    def write(self, directory: str, plan: Plan) -> None:
        write_json(self.workspace.resolve(directory) / PLAN_FILE, plan.to_json())

    def create(self, directory: str, plan: Plan) -> None:
        path = self.workspace.resolve(directory) / PLAN_FILE
        if path.exists():
            raise PlannerError("That folder already holds a plan")
        write_json(path, plan.to_json())
        self._directory_by_plan_id[plan.id] = directory

    def remove(self, plan_id: str) -> str:
        """Removes the plan.json alone: everything else in the directory is the user's."""

        directory = self.directory_of(plan_id)
        (self.workspace.resolve(directory) / PLAN_FILE).unlink(missing_ok=True)
        self._directory_by_plan_id.pop(plan_id, None)
        return directory

    def _holds_plan(self, directory: str) -> bool:
        return (self.workspace.resolve(directory) / PLAN_FILE).is_file()

    def _depth(self, path: Path) -> int:
        return len(path.parts) - len(self.workspace.root.parts)

    def _entry(self, path: Path) -> FoundPlan | UnreadablePlan:
        directory = self.workspace.relative(path)
        try:
            return FoundPlan(directory=directory, plan=self._read(path / PLAN_FILE))
        except PlannerError as error:
            return UnreadablePlan(directory=directory, error=str(error))

    def _read(self, path: Path) -> Plan:
        directory = self.workspace.relative(path.parent)
        try:
            return Plan.from_json(read_json(path))
        except PlannerError:
            raise
        except (OSError, ValueError, KeyError, TypeError) as error:
            self.logger.warning(f"Could not read the plan in '{directory}': {type(error).__name__}: {error}")
            raise PlannerError(f"The plan.json in '{directory}' cannot be read: {error}") from error
