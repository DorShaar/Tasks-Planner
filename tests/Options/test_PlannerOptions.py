import pytest

from app.Options.PlannerOptions import PlannerOptions


@pytest.fixture(autouse=True)
def no_environment(monkeypatch):
    for name in ('TASKS_PLANNER_PLANS_DIRECTORY', 'TASKS_PLANNER_HOST_FOLDER', 'TASKS_PLANNER_ALLOWED_ORIGINS',
                 'TASKS_PLANNER_LOG_LEVEL'):
        monkeypatch.delenv(name, raising=False)


def test_options_nothingInTheEnvironment_areTheFiles():
    options = PlannerOptions()

    assert (options.api_host, options.api_port, options.allowed_origins) == (
        '0.0.0.0', 5008, ['http://localhost:8097'])
    assert (options.plans_directory, options.plans_folder, options.time_zone, options.log_level) == (
        '/data/plans', None, 'Asia/Jerusalem', 'INFO')


def test_logLevel_inTheEnvironment_isTakenInAnyCase(monkeypatch):
    monkeypatch.setenv('TASKS_PLANNER_LOG_LEVEL', ' debug ')

    assert PlannerOptions().log_level == 'DEBUG'


def test_logLevel_unknown_isRefusedNamingTheLevels(monkeypatch):
    monkeypatch.setenv('TASKS_PLANNER_LOG_LEVEL', 'loud')

    with pytest.raises(ValueError, match="'LOUD' is not a log level. One of: CRITICAL, ERROR, WARNING, INFO, DEBUG"):
        PlannerOptions()
