import json
import os
from pathlib import Path

SERVICE_NAME = 'tasks-planner'

CONFIGURATION_PATH = str(Path(__file__).resolve().parent.parent / 'tasks-planner-config.json')

LOG_LEVELS = ('CRITICAL', 'ERROR', 'WARNING', 'INFO', 'DEBUG')


class PlannerOptions:
    """Holds the configuration file's values; the environment overrides the page's address, the folders and the log."""

    def __init__(self, configuration_path: str = CONFIGURATION_PATH):
        with open(configuration_path, 'r') as file:
            planner = json.load(file)

        self.api_host: str = planner['api_host']
        self.api_port: int = int(planner['api_port'])
        self.allowed_origins: list[str] = _allowed_origins(planner)
        # The plans folder is mounted at this folder in the container.
        self.plans_directory: str = os.environ.get('TASKS_PLANNER_PLANS_DIRECTORY') or planner['plans_directory']
        # The host folder mounted there, which the container cannot find out for itself.
        self.plans_folder: str | None = os.environ.get('TASKS_PLANNER_HOST_FOLDER') or None
        # A task is started and done on today in this time zone.
        self.time_zone: str = planner['time_zone']
        self.log_level: str = _log_level(planner)


def _allowed_origins(planner: dict) -> list[str]:
    origins = os.environ.get('TASKS_PLANNER_ALLOWED_ORIGINS')
    if not origins:
        return list(planner['allowed_origins'])
    return [origin.strip() for origin in origins.split(',') if origin.strip()]


def _log_level(planner: dict) -> str:
    level = (os.environ.get('TASKS_PLANNER_LOG_LEVEL') or planner['log_level']).strip().upper()
    if level not in LOG_LEVELS:
        raise ValueError(f"'{level}' is not a log level. One of: {', '.join(LOG_LEVELS)}")
    return level
