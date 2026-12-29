import os
from dataclasses import dataclass
from pathlib import Path

from app.Plans.Errors import PlannerError
from app.Storage.PlanStore import MAX_FOLDER_DEPTH, PLAN_FILE
from app.Storage.Workspace import Workspace, check_folder_name

_TOO_DEEP = f"A plan's folder is at most {MAX_FOLDER_DEPTH} folders deep"


@dataclass
class ChildDirectory:
    name: str
    path: str
    has_plan: bool

    def to_json(self) -> dict:
        return {"name": self.name, "path": self.path, "hasPlan": self.has_plan}


@dataclass
class DirectoryListing:
    path: str
    name: str
    parent: str | None
    has_plan: bool
    can_hold_plan: bool
    children: list[ChildDirectory]

    def to_json(self) -> dict:
        return {
            "path": self.path,
            "name": self.name,
            "parent": self.parent,
            "hasPlan": self.has_plan,
            "canHoldPlan": self.can_hold_plan,
            "directories": [child.to_json() for child in self.children],
        }


class DirectoryBrowser:
    """
    Lists the directories under the plans folder and makes new ones, so a new plan's working directory can be picked.
    """

    def __init__(self, workspace: Workspace):
        self.workspace = workspace

    def browse(self, relative: str) -> DirectoryListing:
        path = self.workspace.resolve_existing(relative)
        return DirectoryListing(path=self.workspace.relative(path),
                                name=self._name(path),
                                parent=self._parent(path),
                                has_plan=_has_plan(path),
                                can_hold_plan=self._reason_it_cannot_hold_plan(path) is None,
                                children=self._children(path))

    def make(self, parent: str, name: object) -> DirectoryListing:
        name_text = name.strip() if isinstance(name, str) else ''
        path = self.workspace.resolve_existing(parent) / check_folder_name(name_text)
        if path.exists():
            raise PlannerError(f"'{path.name}' is already there")
        if self._is_too_deep(path):
            raise PlannerError(_TOO_DEEP)
        path.mkdir()
        return self.browse(self.workspace.relative(path))

    def check_for_new_plan(self, relative: str) -> str:
        """Checks that a new plan's working directory is there, holds no plan and is not inside another plan's."""

        path = self.workspace.resolve_existing(relative)
        reason = self._reason_it_cannot_hold_plan(path)
        if reason is not None:
            raise PlannerError(reason)
        return self.workspace.relative(path)

    def _reason_it_cannot_hold_plan(self, path: Path) -> str | None:
        if path == self.workspace.root:
            return "Pick a folder inside the plans folder, or make one"
        if self._is_too_deep(path):
            return _TOO_DEEP
        if _has_plan(path):
            return "That folder already holds a plan"
        plan_above = self._plan_above(path)
        if plan_above is not None:
            return f"That folder is inside the plan in '{self.workspace.relative(plan_above)}'"
        plan_below = _plan_below(path)
        if plan_below is not None:
            return f"That folder holds the plan in '{self.workspace.relative(plan_below)}'"
        return None

    def _plan_above(self, path: Path) -> Path | None:
        root = self.workspace.root
        for parent in path.parents:
            is_at_or_above_root = parent == root or not parent.is_relative_to(root)
            if is_at_or_above_root:
                return None
            if _has_plan(parent):
                return parent
        return None

    def _children(self, path: Path) -> list[ChildDirectory]:
        children = sorted((child for child in path.iterdir() if _is_listed(child)),
                          key=lambda child: child.name.lower())
        return [ChildDirectory(name=child.name, path=self.workspace.relative(child), has_plan=_has_plan(child))
                for child in children]

    def _name(self, path: Path) -> str:
        if path == self.workspace.root:
            return ''
        return path.name

    def _parent(self, path: Path) -> str | None:
        if path == self.workspace.root:
            return None
        return self.workspace.relative(path.parent)

    def _is_too_deep(self, path: Path) -> bool:
        return len(path.relative_to(self.workspace.root).parts) > MAX_FOLDER_DEPTH



def _is_listed(path: Path) -> bool:
    return path.is_dir() and not path.name.startswith('.')


def _has_plan(path: Path) -> bool:
    return (path / PLAN_FILE).is_file()


def _plan_below(path: Path) -> Path | None:
    for current, directories, files in os.walk(path):
        directories[:] = [name for name in directories if not name.startswith('.')]
        if PLAN_FILE in files:
            return Path(current)
    return None
