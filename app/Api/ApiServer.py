import logging
import uuid
from http import HTTPStatus

from flask import Flask, g, jsonify, request
from flask_cors import CORS
from werkzeug.exceptions import HTTPException

from app.Options.PlannerOptions import SERVICE_NAME
from app.Plans.Errors import NotFound, PlannerError, RuleBroken
from app.Plans.PlanService import PlanService
from app.Storage.DirectoryBrowser import DirectoryBrowser
from app.Storage.PlansFolder import PlansFolder
from app.Templates.Templates import TemplateStore

CORRELATION_ID_HEADER = "Correlation-Id"
INTERNAL_ERROR = "An internal error occurred"
NO_BODY = ""


def create_app(plans: PlanService,
               directories: DirectoryBrowser,
               templates: TemplateStore,
               plans_folder: PlansFolder,
               allowed_origins: list[str],
               logger: logging.Logger) -> Flask:
    """Builds the REST API the page talks to. A refusal is {"errors": [...]}, in words the page shows as they are."""

    app = Flask(__name__)
    CORS(app, origins=allowed_origins, expose_headers=[CORRELATION_ID_HEADER])
    _add_correlation_id(app)
    _add_error_answers(app, logger)
    _add_health_route(app, plans_folder, logger)
    _add_plan_routes(app, plans)
    _add_task_routes(app, plans)
    _add_template_routes(app, templates, logger)
    _add_directory_routes(app, directories, logger)
    _add_settings_route(app, plans_folder)
    return app


def _add_correlation_id(app: Flask) -> None:
    @app.before_request
    def carry_the_correlation_id():
        g.correlation_id = request.headers.get(CORRELATION_ID_HEADER) or str(uuid.uuid4())

    @app.after_request
    def answer_with_the_correlation_id(response):
        correlation_id = g.get("correlation_id")
        if correlation_id:
            response.headers[CORRELATION_ID_HEADER] = correlation_id
        return response


def _add_error_answers(app: Flask, logger: logging.Logger) -> None:
    @app.errorhandler(PlannerError)
    def refused(error: PlannerError):
        status = _refusal_status(error)
        logger.info(f"Refused {request.method} {request.path}: {status.value}")
        return _errors_json(str(error)), status

    @app.errorhandler(OSError)
    def disk_failed(error: OSError):
        reason = error.strerror or error
        logger.error(f"The plans folder failed {request.method} {request.path}: {type(error).__name__}: {reason}")
        return _errors_json(f"The plans folder could not be read or written: {reason}"), HTTPStatus.SERVICE_UNAVAILABLE

    @app.errorhandler(Exception)
    def failed(error: Exception):
        if isinstance(error, HTTPException):
            return error
        logger.exception(f"Unhandled {type(error).__name__} on {request.method} {request.path}")
        return _errors_json(INTERNAL_ERROR), HTTPStatus.INTERNAL_SERVER_ERROR


def _add_health_route(app: Flask, plans_folder: PlansFolder, logger: logging.Logger) -> None:
    @app.get("/health")
    def health():
        problem = plans_folder.find_problem()
        if problem is not None:
            logger.error(f"Unhealthy: {problem}")
            return {"status": "unhealthy", "service": SERVICE_NAME, "problem": problem}, HTTPStatus.SERVICE_UNAVAILABLE
        return {"status": "ok", "service": SERVICE_NAME}


def _add_plan_routes(app: Flask, plans: PlanService) -> None:
    @app.get("/planner/plans")
    def list_plans():
        return jsonify([plan.to_json() for plan in plans.list_plans()])

    @app.post("/planner/plans")
    def create_plan():
        return plans.create(_body()).to_json(), HTTPStatus.CREATED

    @app.get("/planner/plans/<plan_id>")
    def get_plan(plan_id: str):
        return plans.get(plan_id).to_json()

    @app.patch("/planner/plans/<plan_id>")
    def update_plan(plan_id: str):
        return plans.update(plan_id, _body()).to_json()

    @app.delete("/planner/plans/<plan_id>")
    def remove_plan(plan_id: str):
        plans.remove(plan_id)
        return NO_BODY, HTTPStatus.NO_CONTENT

    @app.get("/planner/plans/<plan_id>/retrospective")
    def plan_retrospective(plan_id: str):
        return plans.retrospective(plan_id).to_json()

    @app.post("/planner/plans/<plan_id>/template")
    def save_as_template(plan_id: str):
        return plans.save_as_template(plan_id, _body()).to_summary_json(), HTTPStatus.CREATED


def _add_task_routes(app: Flask, plans: PlanService) -> None:
    @app.post("/planner/plans/<plan_id>/tasks")
    def add_task(plan_id: str):
        return plans.add_task(plan_id, _body()).to_json(), HTTPStatus.CREATED

    @app.patch("/planner/plans/<plan_id>/tasks/<task_id>")
    def update_task(plan_id: str, task_id: str):
        return plans.update_task(plan_id, task_id, _body()).to_json()

    @app.put("/planner/plans/<plan_id>/tasks/<task_id>/status")
    def set_status(plan_id: str, task_id: str):
        return plans.set_status(plan_id, task_id, _body()).to_json()

    @app.delete("/planner/plans/<plan_id>/tasks/<task_id>")
    def remove_task(plan_id: str, task_id: str):
        return plans.remove_task(plan_id, task_id).to_json()

    @app.post("/planner/plans/<plan_id>/dependencies")
    def add_dependency(plan_id: str):
        return plans.add_dependency(plan_id, _body()).to_json()

    @app.delete("/planner/plans/<plan_id>/tasks/<task_id>/dependencies/<depends_on_id>")
    def remove_dependency(plan_id: str, task_id: str, depends_on_id: str):
        return plans.remove_dependency(plan_id, task_id, depends_on_id).to_json()


def _add_template_routes(app: Flask, templates: TemplateStore, logger: logging.Logger) -> None:
    @app.get("/planner/templates")
    def list_templates():
        return jsonify([template.to_summary_json() for template in templates.list_templates()])

    @app.delete("/planner/templates/<template_id>")
    def remove_template(template_id: str):
        templates.remove(template_id)
        logger.info(f"Removed the template {template_id}")
        return NO_BODY, HTTPStatus.NO_CONTENT


def _add_directory_routes(app: Flask, directories: DirectoryBrowser, logger: logging.Logger) -> None:
    @app.get("/planner/directories")
    def browse():
        return directories.browse(request.args.get("path", "")).to_json()

    @app.post("/planner/directories")
    def make_directory():
        body = _body()
        made = directories.make(str(body.get("parent") or ""), body.get("name"))
        logger.info(f"Made the folder '{made.path}'")
        return made.to_json(), HTTPStatus.CREATED


def _add_settings_route(app: Flask, plans_folder: PlansFolder) -> None:
    @app.get("/planner/settings")
    def get_settings():
        return {"plansFolder": plans_folder.host_folder}


def _body() -> dict:
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        raise PlannerError("Send a JSON object")
    return body


def _refusal_status(error: PlannerError) -> HTTPStatus:
    if isinstance(error, NotFound):
        return HTTPStatus.NOT_FOUND
    if isinstance(error, RuleBroken):
        return HTTPStatus.CONFLICT
    return HTTPStatus.BAD_REQUEST


def _errors_json(error: str) -> dict:
    return {"errors": [error]}
