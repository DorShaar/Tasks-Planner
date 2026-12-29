import logging
from datetime import datetime, timezone

import pytest
from flask import Flask

import app.main
from tests.conftest import LOGGER

IN_USE = 'C:\\Users\\Dor\\Documents\\Plans'

# 22:30 UTC is already the next day in Jerusalem.
LATE_EVENING_UTC = datetime(2026, 12, 12, 22, 30, 0, tzinfo=timezone.utc)


class Clock(datetime):
    @classmethod
    def now(cls, tz=None):
        return LATE_EVENING_UTC.astimezone(tz)


class Started:
    """What main started, in place of the logger and the server."""

    def __init__(self):
        self.logger: tuple[str, str] | None = None
        self.served: dict | None = None
        self.app: Flask | None = None


@pytest.fixture
def started(tmp_path, monkeypatch) -> Started:
    started = Started()
    (tmp_path / 'plans').mkdir()

    def create_logger(name, level):
        started.logger = (name, level)
        return LOGGER

    def run(app, host, port, debug, threaded):
        started.app = app
        started.served = {"host": host, "port": port, "debug": debug, "threaded": threaded}

    monkeypatch.setattr(app.main, 'create_logger', create_logger)
    monkeypatch.setattr(app.main, 'datetime', Clock)
    monkeypatch.setattr(Flask, 'run', run)
    monkeypatch.setenv('TASKS_PLANNER_PLANS_DIRECTORY', str(tmp_path / 'plans'))
    monkeypatch.setenv('TASKS_PLANNER_HOST_FOLDER', IN_USE)
    monkeypatch.delenv('TASKS_PLANNER_ALLOWED_ORIGINS', raising=False)
    monkeypatch.delenv('TASKS_PLANNER_LOG_LEVEL', raising=False)
    return started


def test_main_started_servesTheApiAndLogsWhere(started, tmp_path, caplog):
    caplog.set_level(logging.DEBUG, logger=LOGGER.name)

    app.main.main()

    assert started.logger == ('tasks-planner', 'INFO')
    assert started.served == {"host": "0.0.0.0", "port": 5008, "debug": False, "threaded": True}
    assert [record.getMessage() for record in caplog.records if record.name == LOGGER.name] == [
        f"Serving the tasks planner's API on port 5008, plans under {tmp_path / 'plans'}, mounted from {IN_USE}"]
    assert started.app.test_client().get('/planner/settings').get_json() == {"plansFolder": IN_USE}


def test_main_noHostFolder_logsThePlansFolderAlone(started, tmp_path, caplog, monkeypatch):
    monkeypatch.delenv('TASKS_PLANNER_HOST_FOLDER')
    caplog.set_level(logging.DEBUG, logger=LOGGER.name)

    app.main.main()

    assert [record.getMessage() for record in caplog.records if record.name == LOGGER.name] == [
        f"Serving the tasks planner's API on port 5008, plans under {tmp_path / 'plans'}"]
    assert started.app.test_client().get('/planner/settings').get_json() == {"plansFolder": None}


def test_main_health_probesThePlansFolder(started, tmp_path):
    app.main.main()
    client = started.app.test_client()
    healthy = client.get('/health').status_code

    (tmp_path / 'plans').rmdir()

    assert (healthy, client.get('/health').status_code) == (200, 503)


def test_main_origins_comeFromTheConfigOrTheEnvironment(started, monkeypatch):
    app.main.main()
    page = started.app.test_client().get('/health', headers={'Origin': 'http://localhost:8097'})

    monkeypatch.setenv('TASKS_PLANNER_ALLOWED_ORIGINS', ' http://a , ,http://b')
    app.main.main()
    first, second = (started.app.test_client().get('/health', headers={'Origin': origin})
                     for origin in ('http://a', 'http://b'))
    config_origin = started.app.test_client().get('/health', headers={'Origin': 'http://localhost:8097'})

    assert page.headers['Access-Control-Allow-Origin'] == 'http://localhost:8097'
    assert (first.headers['Access-Control-Allow-Origin'], second.headers['Access-Control-Allow-Origin']) == (
        'http://a', 'http://b')
    assert 'Access-Control-Allow-Origin' not in config_origin.headers


def test_main_planMade_isMadeTodayInJerusalem(started):
    app.main.main()
    client = started.app.test_client()
    client.post('/planner/directories', json={"name": "boat"})

    plan = client.post('/planner/plans', json={"name": "Boat", "directory": "boat", "goals": ["Sail"]}).get_json()

    assert plan["createdOn"] == '2026-12-13'
