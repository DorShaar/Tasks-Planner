import logging
from datetime import date, datetime
from zoneinfo import ZoneInfo

from flask import Flask

from app.Api.ApiServer import create_app
from app.Logging.ConsoleLogger import create_logger
from app.Options.PlannerOptions import CONFIGURATION_PATH, SERVICE_NAME, PlannerOptions
from app.Plans.PlanService import PlanService
from app.Storage.DirectoryBrowser import DirectoryBrowser
from app.Storage.PlansFolder import PlansFolder
from app.Storage.PlanStore import PlanStore
from app.Storage.Workspace import Workspace
from app.Templates.Templates import TemplateStore


def main() -> None:
    options = PlannerOptions(CONFIGURATION_PATH)
    logger = create_logger(SERVICE_NAME, options.log_level)
    app = _api(options, logger)

    logger.info(f"Serving the tasks planner's API on port {options.api_port}, plans under {options.plans_directory}"
                f"{_mounted_from(options)}")
    app.run(host=options.api_host, port=options.api_port, debug=False, threaded=True)


def _api(options: PlannerOptions, logger: logging.Logger) -> Flask:
    zone = ZoneInfo(options.time_zone)

    def today() -> date:
        return datetime.now(zone).date()

    workspace = Workspace(options.plans_directory)
    directories = DirectoryBrowser(workspace)
    templates = TemplateStore(workspace, logger)
    plans = PlanService(PlanStore(workspace, logger), directories, templates, today, logger)
    plans_folder = PlansFolder(options.plans_directory, options.plans_folder)
    return create_app(plans, directories, templates, plans_folder, options.allowed_origins, logger)


def _mounted_from(options: PlannerOptions) -> str:
    if options.plans_folder is None:
        return ''
    return f", mounted from {options.plans_folder}"


if __name__ == '__main__':
    main()
