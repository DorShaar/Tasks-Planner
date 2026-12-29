import logging
import threading
from datetime import date

import pytest

from app.Plans.PlanService import PlanService
from app.Storage.DirectoryBrowser import DirectoryBrowser
from app.Storage.PlanStore import PlanStore
from app.Storage.Workspace import Workspace
from app.Templates.Templates import TemplateStore

LOGGER = logging.getLogger('tasks-planner-tests')

TODAY = date(2026, 12, 12)

WAIT_SECONDS = 5
# A change that does not wait finishes well within this.
BLOCKED_SECONDS = 0.3


class Clock:
    """A test moves today."""

    def __init__(self, today: date = TODAY):
        self.today = today

    def __call__(self) -> date:
        return self.today


@pytest.fixture
def workspace(tmp_path) -> Workspace:
    root = tmp_path / 'plans'
    root.mkdir()
    return Workspace(str(root))


@pytest.fixture
def clock() -> Clock:
    return Clock()


@pytest.fixture
def service(workspace, clock) -> PlanService:
    return PlanService(PlanStore(workspace, LOGGER), DirectoryBrowser(workspace), TemplateStore(workspace, LOGGER),
                       clock, LOGGER)


def new_plan(service: PlanService, folder: str = 'car', goals=None, name: str = 'Buy a car') -> dict:
    """Makes a plan in a folder of its own, with the goal 'Own a car' unless told otherwise."""

    (service.directories.workspace.root / folder).mkdir(parents=True, exist_ok=True)
    return service.create({"name": name, "directory": folder, "goals": goals or [{"name": "Own a car"}]}).to_json()


def listed(service: PlanService) -> list[dict]:
    return [plan.to_json() for plan in service.list_plans()]


def task_named(view: dict, name: str) -> dict:
    return next(task for task in view["tasks"] if task["name"] == name)


def add(service: PlanService, view: dict, name: str, before: str | None = None, after: str | None = None) -> dict:
    """Adds a task before the task named `before` and after the task named `after`."""

    body: dict = {"name": name}
    if before:
        body["before"] = [task_named(view, before)["id"]]
    if after:
        body["after"] = [task_named(view, after)["id"]]
    return service.add_task(view["id"], body).to_json()


def status(service: PlanService, view: dict, name: str, value: str, **extra) -> dict:
    return service.set_status(view["id"], task_named(view, name)["id"], {"status": value} | extra).to_json()


def car_plan(service: PlanService) -> dict:
    """Makes Own a car depend on Research and on Save money, two separate links."""

    view = new_plan(service)
    view = add(service, view, 'Research', before='Own a car')
    return add(service, view, 'Save money', before='Own a car')


class HeldLock:
    """Holds a lock on a thread of its own until released, so the test's own thread finds it taken."""

    def __init__(self, lock):
        self._taken, self._release = threading.Event(), threading.Event()
        self._holder = threading.Thread(target=self._hold, args=(lock,))
        self._holder.start()
        self._taken.wait(WAIT_SECONDS)

    def _hold(self, lock):
        with lock:
            self._taken.set()
            self._release.wait(WAIT_SECONDS)

    def release(self) -> None:
        self._release.set()
        self._holder.join(WAIT_SECONDS)


def on_a_thread(work) -> threading.Thread:
    thread = threading.Thread(target=work)
    thread.start()
    return thread
