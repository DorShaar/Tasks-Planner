import json
import logging
import re
from dataclasses import dataclass

import pytest

from app.Api.ApiServer import create_app
from app.Storage.PlansFolder import PlansFolder
from tests.conftest import LOGGER
from tests.Storage.test_FilesPinned import EVERY_FIELD, renamed_ids

IN_USE = 'C:\\Users\\Dor\\Documents\\Plans'
UUID = re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')

CAR_SUMMARY = {'blocked': 0, 'complete': False, 'completedOn': None, 'done': 1, 'goals': 1, 'goalsDone': 0,
               'in_progress': 0, 'nextDeadline': '2027-03-01', 'on_hold': 1, 'overdue': 0, 'tasks': 2, 'todo': 0}

CAR_VIEW = {
    'archived': True,
    'createdOn': '2026-11-30',
    'directory': 'car',
    'id': 'plan_car',
    'name': 'קניית רכב',
    'summary': CAR_SUMMARY,
    'tasks': [{'deadline': '2027-03-01',
               'deadlineRange': {'earliest': '2027-01-15', 'earliestSetBy': 't_research', 'latest': None,
                                 'latestSetBy': None},
               'dependents': [],
               'dependsOn': ['t_research', 't_drive'],
               'doneOn': None,
               'features': [],
               'id': 't_goal',
               'kind': 'goal',
               'name': 'Own a car',
               'notes': '',
               'optional': False,
               'overdue': False,
               'owners': [],
               'startedOn': None,
               'state': 'todo',
               'status': 'todo',
               'waitingOn': []},
              {'deadline': '2027-01-15',
               'deadlineRange': {'earliest': None, 'earliestSetBy': None, 'latest': '2027-03-01',
                                 'latestSetBy': 't_goal'},
               'dependents': ['t_goal', 't_drive'],
               'dependsOn': [],
               'doneOn': '2026-12-10',
               'features': [{'delivered': True, 'name': 'Three models'}, {'delivered': False, 'name': 'Prices'}],
               'id': 't_research',
               'kind': 'task',
               'name': 'Research',
               'notes': 'Ask about the warranty\nand the service — twice',
               'optional': False,
               'overdue': False,
               'owners': ['Dor', 'נועה'],
               'startedOn': '2026-12-01',
               'state': 'done',
               'status': 'done',
               'waitingOn': []},
              {'deadline': None,
               'deadlineRange': {'earliest': '2027-01-15', 'earliestSetBy': 't_research', 'latest': '2027-03-01',
                                 'latestSetBy': 't_goal'},
               'dependents': ['t_goal'],
               'dependsOn': ['t_research'],
               'doneOn': None,
               'features': [{'delivered': None, 'name': 'A feel for it'}],
               'id': 't_drive',
               'kind': 'task',
               'name': 'Test drive',
               'notes': '',
               'optional': True,
               'overdue': False,
               'owners': [],
               'startedOn': '2026-12-11',
               'state': 'on_hold',
               'status': 'on_hold',
               'waitingOn': []}],
    'today': '2026-12-12',
}

CAR_RETROSPECTIVE = {
    'name': 'קניית רכב',
    'planId': 'plan_car',
    'rows': [{'daysTaken': None, 'deadline': '2027-03-01', 'doneOn': None, 'features': [], 'featuresDelivered': None,
              'id': 't_goal', 'kind': 'goal', 'lateBy': None, 'name': 'Own a car', 'optional': False, 'owners': [],
              'startedOn': None, 'status': 'todo'},
             {'daysTaken': 10, 'deadline': '2027-01-15', 'doneOn': '2026-12-10',
              'features': [{'delivered': True, 'name': 'Three models'}, {'delivered': False, 'name': 'Prices'}],
              'featuresDelivered': 1, 'id': 't_research', 'kind': 'task', 'lateBy': -36, 'name': 'Research',
              'optional': False, 'owners': ['Dor', 'נועה'], 'startedOn': '2026-12-01', 'status': 'done'},
             {'daysTaken': None, 'deadline': None, 'doneOn': None,
              'features': [{'delivered': None, 'name': 'A feel for it'}], 'featuresDelivered': None, 'id': 't_drive',
              'kind': 'task', 'lateBy': None, 'name': 'Test drive', 'optional': True, 'owners': [],
              'startedOn': '2026-12-11', 'status': 'on_hold'}],
    'summary': {'done': 1, 'featuresDelivered': 1, 'featuresPlanned': 2, 'onTime': 1,
                'owners': [{'owner': 'Dor', 'slipped': 0, 'withDeadline': 1},
                           {'owner': 'נועה', 'slipped': 0, 'withDeadline': 1}],
                'slipped': 0, 'withDeadline': 1},
    'today': '2026-12-12',
}

# A plan whose tasks reach every rule a change can break, as a hand-written plan.json may be.
RULES_PLAN = {
    "id": "plan_rules", "name": "Rules", "createdOn": "2026-12-01",
    "tasks": [
        {"id": "t_goal", "name": "Own a car", "kind": "goal", "deadline": "2027-03-01",
         "dependsOn": ["t_research", "t_drive", "t_money", "t_late"]},
        {"id": "t_research", "name": "Research", "status": "done", "deadline": "2027-01-15",
         "startedOn": "2026-12-01", "doneOn": "2026-12-05"},
        {"id": "t_drive", "name": "Test drive", "status": "in_progress", "startedOn": "2026-12-06",
         "dependsOn": ["t_research", "t_reviews", "t_friends"]},
        {"id": "t_money", "name": "Save money", "deadline": "2027-02-20"},
        {"id": "t_late", "name": "Sell the bike", "deadline": "2027-02-25"},
        {"id": "t_model", "name": "Pick a model", "dependsOn": ["t_money", "t_late"]},
        {"id": "t_insure", "name": "Insure it", "dependsOn": ["t_model"]},
        {"id": "t_photos", "name": "Take photos", "status": "done", "startedOn": "2026-12-02",
         "doneOn": "2026-12-03", "dependsOn": ["t_research"]},
        {"id": "t_album", "name": "Make an album", "status": "in_progress", "startedOn": "2026-12-04",
         "dependsOn": ["t_photos", "t_reviews"]},
        {"id": "t_reviews", "name": "Read reviews", "optional": True},
        {"id": "t_friends", "name": "Ask friends", "optional": True},
    ],
}


def template(template_id: str, tasks: list[dict], version: int = 1) -> str:
    return json.dumps({"version": version, "id": template_id, "name": template_id, "createdOn": "2026-12-01",
                       "fromPlan": "Rules", "tasks": tasks})


@dataclass
class Api:
    client: object
    root: object


def api_for(service, workspace) -> Api:
    app = create_app(service, service.directories, service.templates, PlansFolder(str(workspace.root), IN_USE),
                     ['http://localhost:8097'], LOGGER)
    return Api(app.test_client(), workspace.root)


def place(root, folder: str, text: str) -> None:
    (root / folder).mkdir(parents=True)
    (root / folder / 'plan.json').write_text(text, encoding='utf-8')


@pytest.fixture
def api(service, workspace) -> Api:
    """The car plan, a plan.json that cannot be read, and an empty folder."""

    place(workspace.root, 'car', EVERY_FIELD)
    place(workspace.root, 'broken', '{')
    (workspace.root / 'empty').mkdir()
    return api_for(service, workspace)


@pytest.fixture
def rules(service, workspace, tmp_path) -> Api:
    """The car plan and the rules plan, templates of every kind, and folders each refusal needs."""

    root = workspace.root
    place(root, 'car', EVERY_FIELD)
    place(root, 'home/rules', json.dumps(RULES_PLAN))
    (root / 'car' / 'inner').mkdir()
    (root / 'a/b/c/d/e/f/g').mkdir(parents=True)
    (root / 'empty').mkdir()
    (root / 'link').symlink_to(tmp_path, target_is_directory=True)
    templates = root / '.templates'
    templates.mkdir()
    (templates / 'tpl_dated.json').write_text(template('tpl_dated', [
        {"id": "g", "name": "Goal", "kind": "goal", "daysBeforeEnd": 0}]), encoding='utf-8')
    (templates / 'tpl_broken.json').write_text('{', encoding='utf-8')
    (templates / 'tpl_new.json').write_text(template('tpl_new', [], version=2), encoding='utf-8')
    (templates / 'tpl_onagoal.json').write_text(template('tpl_onagoal', [
        {"id": "g", "name": "Own a car", "kind": "goal"},
        {"id": "r", "name": "Research", "dependsOn": ["g"]}]), encoding='utf-8')
    return api_for(service, workspace)


def answer(response) -> tuple[int, object]:
    return response.status_code, response.get_json()


def logged(caplog) -> list[tuple[str, str]]:
    return [(record.levelname, renamed_ids(record.getMessage())) for record in caplog.records
            if record.name == LOGGER.name]


class TestReads:
    def test_health_anyTime_answersTheServiceCompactly(self, api):
        response = api.client.get('/health')

        assert response.status_code == 200
        assert response.get_data(as_text=True) == '{"service":"tasks-planner","status":"ok"}\n'

    def test_health_plansFolderGone_is503AndLoggedWithWhy(self, service, workspace, caplog):
        api = api_for(service, workspace)
        workspace.root.rmdir()

        assert answer(api.client.get('/health')) == (503, {
            'service': 'tasks-planner', 'status': 'unhealthy', 'problem': f"{workspace.root} is not mounted"})
        assert logged(caplog) == [('ERROR', f"Unhealthy: {workspace.root} is not mounted")]

    def test_anyAnswer_jsonBody_isCompactSortedAndAscii(self, api):
        response = api.client.get('/planner/plans/plan_car')

        assert response.content_type == 'application/json'
        assert response.get_data(as_text=True) == json.dumps(CAR_VIEW, sort_keys=True, separators=(',', ':')) + '\n'

    def test_listPlans_aPlanAndOneUnreadable_listsBothByName(self, api):
        assert answer(api.client.get('/planner/plans')) == (200, [
            {'directory': 'broken',
             'error': "The plan.json in 'broken' cannot be read: Expecting property name enclosed in double quotes: "
                      "line 1 column 2 (char 1)",
             'id': None,
             'name': 'broken'},
            {'archived': True, 'createdOn': '2026-11-30', 'directory': 'car', 'goals': ['Own a car'],
             'id': 'plan_car', 'name': 'קניית רכב', 'summary': CAR_SUMMARY}])

    def test_listPlans_aFeatureThatIsNotAnObject_is500(self, service, workspace, tmp_path, caplog):
        place(workspace.root, 'odd', json.dumps({"id": "plan_odd", "name": "Odd", "tasks": [
            {"id": "t", "name": "Task", "features": ["x"]}]}))
        odd = api_for(service, workspace)

        assert answer(odd.client.get('/planner/plans')) == (500, {"errors": ["An internal error occurred"]})
        assert logged(caplog) == [('ERROR', "Unhandled AttributeError on GET /planner/plans")]

    def test_listPlans_noIdAndABadCreatedOn_namesTheDate(self, service, workspace, tmp_path):
        place(workspace.root, 'odd', json.dumps({"name": "P", "createdOn": "yesterday"}))
        odd = api_for(service, workspace)

        assert answer(odd.client.get('/planner/plans')) == (200, [{
            'directory': 'odd',
            'error': "The plan.json in 'odd' cannot be read: Invalid isoformat string: 'yesterday'",
            'id': None,
            'name': 'odd'}])

    def test_getPlan_everyField_isTheView(self, api):
        assert answer(api.client.get('/planner/plans/plan_car')) == (200, CAR_VIEW)

    def test_retrospective_everyField_isEveryRowAndTheSummary(self, api):
        assert answer(api.client.get('/planner/plans/plan_car/retrospective')) == (200, CAR_RETROSPECTIVE)

    def test_browse_noPath_isThePlansFolder(self, api):
        assert answer(api.client.get('/planner/directories')) == (200, {
            'canHoldPlan': False,
            'directories': [{'hasPlan': True, 'name': 'broken', 'path': 'broken'},
                            {'hasPlan': True, 'name': 'car', 'path': 'car'},
                            {'hasPlan': False, 'name': 'empty', 'path': 'empty'}],
            'hasPlan': False, 'name': '', 'parent': None, 'path': ''})

    def test_browse_aPlansFolder_saysItHoldsAPlan(self, api):
        assert answer(api.client.get('/planner/directories?path=car')) == (200, {
            'canHoldPlan': False, 'directories': [], 'hasPlan': True, 'name': 'car', 'parent': '', 'path': 'car'})

    def test_settings_anyTime_isTheFolderInUse(self, api):
        assert answer(api.client.get('/planner/settings')) == (200, {
            'plansFolder': IN_USE})


class TestChanges:
    def test_createPlan_goals_is201AndTheViewReadBack(self, api):
        status, made = answer(api.client.post('/planner/plans', json={
            "name": "Buy a boat", "directory": "empty", "goals": [{"name": "Own a boat", "deadline": "2027-05-01"}]}))

        assert status == 201
        assert made == api.client.get(f"/planner/plans/{made['id']}").get_json()
        assert (made['name'], made['directory'], made['createdOn'], made['archived']) == (
            'Buy a boat', 'empty', '2026-12-12', False)

    def test_updatePlan_nameAndArchived_isTheViewReadBack(self, api):
        status, updated = answer(api.client.patch('/planner/plans/plan_car', json={"name": " Car ", "archived": False}))

        assert status == 200
        assert updated == CAR_VIEW | {'name': 'Car', 'archived': False}
        assert updated == api.client.get('/planner/plans/plan_car').get_json()

    def test_removePlan_known_is204WithNoBody(self, api):
        response = api.client.delete('/planner/plans/plan_car')

        assert (response.status_code, response.get_data()) == (204, b'')

    @pytest.mark.parametrize('method, path, body, expected_status', [
        ('post', '/planner/plans/plan_car/tasks', {"name": "Insure it", "before": ["t_goal"]}, 201),
        ('patch', '/planner/plans/plan_car/tasks/t_drive', {"notes": "Twice", "owners": ["Dor"]}, 200),
        ('put', '/planner/plans/plan_car/tasks/t_drive/status', {"status": "in_progress"}, 200),
        ('delete', '/planner/plans/plan_car/tasks/t_drive', None, 200),
        ('post', '/planner/plans/plan_car/dependencies', {"task": "t_drive", "dependsOn": "t_research"}, 200),
        ('delete', '/planner/plans/plan_car/tasks/t_drive/dependencies/t_research', None, 200),
    ])
    def test_taskChange_anyRoute_isTheViewReadBack(self, api, method, path, body, expected_status):
        status, view = answer(getattr(api.client, method)(path, json=body))

        assert status == expected_status
        assert view == api.client.get('/planner/plans/plan_car').get_json()

    def test_template_savedListedAndRemoved_isItsSummaryThen204(self, api):
        status, saved = answer(api.client.post('/planner/plans/plan_car/template', json={"name": "Car"}))

        assert (status, renamed_ids(json.dumps(saved, ensure_ascii=False))) == (201, json.dumps(
            {'createdOn': '2026-12-12', 'fromPlan': 'קניית רכב', 'goals': ['Own a car'], 'hasDeadlines': True,
             'id': 'tpl-1', 'name': 'Car', 'tasks': 2}, ensure_ascii=False))
        assert answer(api.client.get('/planner/templates')) == (200, [saved])
        response = api.client.delete(f"/planner/templates/{saved['id']}")
        assert (response.status_code, response.get_data()) == (204, b'')
        assert answer(api.client.get('/planner/templates')) == (200, [])

    def test_template_noName_takesThePlans(self, api):
        assert api.client.post('/planner/plans/plan_car/template', json={}).get_json()['name'] == 'קניית רכב'

    def test_makeDirectory_new_is201AndItsBrowse(self, api):
        assert answer(api.client.post('/planner/directories', json={"parent": "empty", "name": " boat "})) == (201, {
            'canHoldPlan': True, 'directories': [], 'hasPlan': False, 'name': 'boat', 'parent': 'empty',
            'path': 'empty/boat'})


GOAL = '/planner/plans/plan_rules/tasks/t_goal'
RULES = '/planner/plans/plan_rules'
FOLDER_CHARACTERS = "A folder's name cannot hold any of < > : \" / \\ | ? *: 'a?b'"


@pytest.mark.parametrize('method, path, body, expected', [
    ('post', '/planner/plans', 'x', (400, "Send a JSON object")),
    ('post', '/planner/plans', {"directory": "empty"}, (400, "A plan needs a name")),
    ('post', '/planner/plans', {"name": "x" * 201}, (400, "A plan's name is at most 200 characters")),
    ('post', '/planner/plans', {"name": "N"}, (400, "The working directory is missing")),
    ('post', '/planner/plans', {"name": "N", "directory": "car"}, (400, "That folder already holds a plan")),
    ('post', '/planner/plans', {"name": "N", "directory": ""},
     (400, "Pick a folder inside the plans folder, or make one")),
    ('post', '/planner/plans', {"name": "N", "directory": "car/inner"},
     (400, "That folder is inside the plan in 'car'")),
    ('post', '/planner/plans', {"name": "N", "directory": "home"}, (400, "That folder holds the plan in 'home/rules'")),
    ('post', '/planner/plans', {"name": "N", "directory": "a/b/c/d/e/f/g"},
     (400, "A plan's folder is at most 6 folders deep")),
    ('post', '/planner/plans', {"name": "N", "directory": "nope"},
     (404, "There is no folder 'nope' in the plans folder")),
    ('post', '/planner/plans', {"name": "N", "directory": "link"}, (400, "That folder is outside the plans folder")),
    ('post', '/planner/plans', {"name": "N", "directory": "empty", "goals": []},
     (400, "A plan needs at least one goal - its definition of done")),
    ('post', '/planner/plans', {"name": "N", "directory": "empty", "goals": "x"}, (400, "The goals are a list")),
    ('post', '/planner/plans', {"name": "N", "directory": "empty", "goals": [5]},
     (400, "A goal is {\"name\": ..., \"deadline\": ...}")),
    ('post', '/planner/plans', {"name": "N", "directory": "empty", "goals": [{"name": ""}]},
     (400, "A goal needs a name")),
    ('post', '/planner/plans', {"name": "N", "directory": "empty", "goals": [{"name": "G", "deadline": "soon"}]},
     (400, "A goal's deadline is a date, yyyy-mm-dd, not 'soon'")),
    ('post', '/planner/plans', {"name": "N", "directory": "empty", "goals": [{"name": "G", "deadline": 5}]},
     (400, "A goal's deadline is a date, yyyy-mm-dd")),
    ('post', '/planner/plans', {"name": "N", "directory": "empty", "templateId": "tpl_nope"},
     (404, "There is no such template")),
    ('post', '/planner/plans', {"name": "N", "directory": "empty", "templateId": "../x"},
     (404, "There is no such template")),
    ('post', '/planner/plans', {"name": "N", "directory": "empty", "templateId": "tpl_dated"},
     (400, "This template has deadlines: give the date of the plan's last deadline")),
    ('post', '/planner/plans', {"name": "N", "directory": "empty", "templateId": "tpl_dated", "endDate": "x"},
     (400, "The plan's last deadline is a date, yyyy-mm-dd, not 'x'")),
    ('post', '/planner/plans', {"name": "N", "directory": "empty", "templateId": "tpl_broken"},
     (400, "The template cannot be read: Expecting property name enclosed in double quotes: line 1 column 2 (char 1)")),
    ('post', '/planner/plans', {"name": "N", "directory": "empty", "templateId": "tpl_new"},
     (400, "The template is of version 2, newer than this service reads")),
    ('post', '/planner/plans', {"name": "N", "directory": "empty", "templateId": "tpl_onagoal"},
     (409, "'Research' depends on the goal 'Own a car'")),
    ('get', '/planner/plans/plan_nope', None,
     (404, "There is no such plan - its folder may have been moved or removed")),
    ('patch', RULES, {}, (400, "Say the plan's new name, or whether it is archived")),
    ('patch', RULES, {"archived": "no"}, (400, "Archived is true or false")),
    ('patch', RULES, {"name": " "}, (400, "A plan needs a name")),
    ('delete', '/planner/plans/plan_nope', None,
     (404, "There is no such plan - its folder may have been moved or removed")),
    ('post', f"{RULES}/template", {"name": " "}, (400, "A template needs a name")),
    ('post', f"{RULES}/tasks", {"name": "N", "kind": "x"}, (400, "A task's kind is one of task, goal")),
    ('post', f"{RULES}/tasks", {}, (400, "A task needs a name")),
    ('post', f"{RULES}/tasks", {"kind": "goal"}, (400, "A goal needs a name")),
    ('post', f"{RULES}/tasks", {"name": "N", "before": "x"}, (400, "The tasks are a list")),
    ('post', f"{RULES}/tasks", {"name": "N", "before": ["t_nope"]}, (404, "No task t_nope in this plan")),
    ('post', f"{RULES}/tasks", {"name": "N", "after": ["t_goal"]},
     (409, "Nothing can depend on 'Own a car': a goal is an end")),
    ('patch', f"{RULES}/tasks/t_nope", {}, (404, "No task t_nope in this plan")),
    ('patch', GOAL, {"name": ""}, (400, "A goal needs a name")),
    ('patch', GOAL, {"optional": True}, (409, "A goal can't be optional: it is what the plan is for")),
    ('patch', GOAL, {"optional": "yes"}, (400, "Optional is true or false")),
    ('patch', GOAL, {"notes": 5}, (400, "Notes are text")),
    ('patch', GOAL, {"notes": "x" * 20_001}, (400, "Notes are at most 20,000 characters")),
    ('patch', GOAL, {"owners": "x"}, (400, "The owners are a list")),
    ('patch', GOAL, {"owners": [""]}, (400, "An owner needs a name")),
    ('patch', GOAL, {"owners": ["x" * 201]}, (400, "An owner's name is at most 200 characters")),
    ('patch', GOAL, {"owners": [f"owner {number}" for number in range(21)]},
     (400, "A task has at most 20 owners")),
    ('patch', GOAL, {"features": "x"}, (400, "The features are a list")),
    ('patch', GOAL, {"features": [{"name": ""}]}, (400, "A feature needs a name")),
    ('patch', GOAL, {"features": [f"feature {number}" for number in range(51)]},
     (400, "A task has at most 50 features")),
    ('patch', GOAL, {"deadline": "x"}, (400, "The deadline is a date, yyyy-mm-dd, not 'x'")),
    ('patch', GOAL, {"deadline": 5}, (400, "The deadline is a date, yyyy-mm-dd")),
    ('patch', GOAL, {"deadline": "2027-02-24"},
     (409, "'Own a car' can't be due before 25 Feb 2027: 'Sell the bike', which comes before it, is due then")),
    ('patch', f"{RULES}/tasks/t_research", {"deadline": "2027-03-02"},
     (409, "'Research' can't be due after 01 Mar 2027: 'Own a car', which comes after it, is due then")),
    ('patch', f"{RULES}/tasks/t_friends", {"optional": False},
     (409, "'Ask friends' has to stay optional: 'Test drive' has started, and 'Ask friends' is not done")),
    ('patch', f"{RULES}/tasks/t_reviews", {"optional": False},
     (409, "'Read reviews' has to stay optional: 'Test drive' and 'Make an album' have started, and 'Read reviews' "
           "is not done")),
    ('put', f"{GOAL}/status", {"status": "x"}, (400, "A status is one of todo, in_progress, on_hold, done")),
    ('put', f"{GOAL}/status", {"status": "in_progress"},
     (409, "'Own a car' waits on 'Test drive', 'Save money' and 'Sell the bike', which are not done yet")),
    ('put', f"{RULES}/tasks/t_model/status", {"status": "done"},
     (409, "'Pick a model' waits on 'Save money' and 'Sell the bike', which are not done yet")),
    ('put', f"{RULES}/tasks/t_insure/status", {"status": "in_progress"},
     (409, "'Insure it' waits on 'Pick a model', which is not done yet")),
    ('put', f"{RULES}/tasks/t_photos/status", {"status": "todo"},
     (409, "'Take photos' can't be reopened: 'Make an album', which depends on it, has started. Set it to on hold "
           "or to do first, or add a new task instead.")),
    ('put', f"{RULES}/tasks/t_research/status", {"status": "on_hold"},
     (409, "'Research' can't be reopened: 'Test drive' and 'Take photos', which depend on it, have started. Set "
           "them to on hold or to do first, or add a new task instead.")),
    ('put', f"{RULES}/tasks/t_money/status", {"status": "done", "delivered": "x"},
     (400, "Delivered is {\"<feature>\": true or false}")),
    ('delete', GOAL, None, (409, "A plan keeps at least one goal - add another before removing this one")),
    ('post', f"{RULES}/dependencies", {}, (400, "The task is missing")),
    ('post', f"{RULES}/dependencies", {"task": "t_money"}, (400, "What it depends on is missing")),
    ('post', f"{RULES}/dependencies", {"task": "t_money", "dependsOn": "t_money"},
     (409, "A task can't depend on itself")),
    ('post', f"{RULES}/dependencies", {"task": "t_research", "dependsOn": "t_drive"},
     (409, "'Research' can't depend on 'Test drive': 'Test drive' already comes after it")),
    ('post', f"{RULES}/dependencies", {"task": "t_drive", "dependsOn": "t_money"},
     (409, "'Test drive' has started, so it can't wait on 'Save money', which is not done. Set it to on hold or to "
           "do first, or keep the new task apart.")),
    ('post', f"{RULES}/dependencies", {"task": "t_money", "dependsOn": "t_late"},
     (409, "'Save money' can't depend on 'Sell the bike': 'Sell the bike' would come before 'Save money' but is due "
           "later, 25 Feb 2027 against 20 Feb 2027")),
    ('delete', '/planner/templates/tpl_nope', None, (404, "There is no such template")),
    ('get', '/planner/directories?path=nope', None, (404, "There is no folder 'nope' in the plans folder")),
    ('get', '/planner/directories?path=.templates', None,
     (400, "A folder's name cannot start with a dot: '.templates'")),
    ('get', '/planner/directories?path=link', None, (400, "That folder is outside the plans folder")),
    ('post', '/planner/directories', {"name": "  "}, (400, "A folder needs a name")),
    ('post', '/planner/directories', {"name": 5}, (400, "A folder needs a name")),
    ('post', '/planner/directories', {"name": ".x"}, (400, "A folder's name cannot start with a dot: '.x'")),
    ('post', '/planner/directories', {"name": "a?b"}, (400, FOLDER_CHARACTERS)),
    ('post', '/planner/directories', {"name": "ab."}, (400, "A folder's name cannot end with a space or a dot: 'ab.'")),
    ('post', '/planner/directories', {"name": "CON.txt"}, (400, "Windows keeps 'CON.txt' for itself")),
    ('post', '/planner/directories', {"name": "x" * 101}, (400, "A folder's name is at most 100 characters")),
    ('post', '/planner/directories', {"name": "car"}, (400, "'car' is already there")),
    ('post', '/planner/directories', {"parent": "a/b/c/d/e/f", "name": "h"},
     (400, "A plan's folder is at most 6 folders deep")),
])
def test_refusal_anyRoute_isItsStatusAndWords(rules, method, path, body, expected):
    if body == 'x':
        response = getattr(rules.client, method)(path, data=body, content_type='application/json')
    else:
        response = getattr(rules.client, method)(path, json=body)

    status, error = expected
    assert answer(response) == (status, {"errors": [error]})


class TestRefusedPlanFiles:
    def test_getPlan_fileEmptiedSinceListed_is400WithWhy(self, api):
        api.client.get('/planner/plans')
        (api.root / 'car' / 'plan.json').write_text('', encoding='utf-8')

        assert answer(api.client.get('/planner/plans/plan_car')) == (400, {"errors": [
            "The plan.json in 'car' cannot be read: Expecting value: line 1 column 1 (char 0)"]})

    def test_listPlans_laterVersion_isListedWithWhy(self, api):
        (api.root / 'car' / 'plan.json').write_text(EVERY_FIELD.replace('"version": 1', '"version": 2'),
                                                    encoding='utf-8')

        assert api.client.get('/planner/plans').get_json()[1] == {
            'directory': 'car', 'error': 'plan.json is of version 2, newer than this service reads', 'id': None,
            'name': 'car'}


class TestErrors:
    def test_anyRoute_diskFails_is503InWords(self, api, service, monkeypatch, caplog):
        def full():
            raise OSError(28, 'No space left on device')

        monkeypatch.setattr(service, 'list_plans', full)

        assert answer(api.client.get('/planner/plans')) == (503, {"errors": [
            "The plans folder could not be read or written: No space left on device"]})
        assert logged(caplog) == [
            ('ERROR', "The plans folder failed GET /planner/plans: OSError: No space left on device")]

    def test_anyRoute_diskFailsWithNoReason_saysTheError(self, api, service, monkeypatch, caplog):
        def gone():
            raise FileNotFoundError('the mount is gone')

        monkeypatch.setattr(service, 'list_plans', gone)

        assert answer(api.client.get('/planner/plans')) == (503, {"errors": [
            "The plans folder could not be read or written: the mount is gone"]})
        assert logged(caplog) == [
            ('ERROR', "The plans folder failed GET /planner/plans: FileNotFoundError: the mount is gone")]

    def test_anyRoute_unexpectedError_is500AndLoggedWithItsTrace(self, api, service, monkeypatch, caplog):
        def broken():
            raise ValueError('boom')

        monkeypatch.setattr(service, 'list_plans', broken)

        assert answer(api.client.get('/planner/plans')) == (500, {"errors": ["An internal error occurred"]})
        assert logged(caplog) == [('ERROR', "Unhandled ValueError on GET /planner/plans")]
        assert caplog.records[-1].exc_info is not None

    def test_unknownRouteOrMethod_isFlasksOwnAnswer(self, api, caplog):
        unknown = api.client.get('/planner/nothing')
        wrong_method = api.client.put('/planner/plans')

        assert (unknown.status_code, unknown.content_type) == (404, 'text/html; charset=utf-8')
        assert (wrong_method.status_code, wrong_method.content_type) == (405, 'text/html; charset=utf-8')
        assert logged(caplog) == []


class TestHeaders:
    def test_anyRequest_correlationIdSent_isAnsweredWithIt(self, api):
        assert api.client.get('/health', headers={'Correlation-Id': 'abc'}).headers['Correlation-Id'] == 'abc'

    def test_anyRequest_noCorrelationId_isAnsweredWithANewOne(self, api):
        assert UUID.match(api.client.get('/health').headers['Correlation-Id'])

    def test_anyRequest_fromThePage_mayReadTheCorrelationId(self, api):
        response = api.client.get('/health', headers={'Origin': 'http://localhost:8097'})

        assert response.headers['Access-Control-Allow-Origin'] == 'http://localhost:8097'
        assert response.headers['Access-Control-Expose-Headers'] == 'Correlation-Id'

    def test_anyRequest_fromAnotherOrigin_isNotAllowed(self, api):
        response = api.client.get('/health', headers={'Origin': 'http://elsewhere'})

        assert 'Access-Control-Allow-Origin' not in response.headers


class TestLogs:
    def test_changes_eachRoute_logsItsLine(self, api, caplog):
        caplog.set_level(logging.DEBUG, logger=LOGGER.name)
        client = api.client
        client.post('/planner/directories', json={"parent": "", "name": "boat"})
        made = client.post('/planner/plans', json={"name": "Boat", "directory": "boat", "goals": ["Sail"]}).get_json()
        client.patch('/planner/plans/plan_car', json={"archived": True})
        client.patch('/planner/plans/plan_car', json={"archived": False})
        client.patch('/planner/plans/plan_car', json={"name": "Car"})
        template_id = client.post('/planner/plans/plan_car/template', json={}).get_json()["id"]
        client.delete(f"/planner/templates/{template_id}")
        client.delete(f"/planner/plans/{made['id']}")

        assert logged(caplog) == [
            ('INFO', "Made the folder 'boat'"),
            ('INFO', "Made the plan plan-1 in 'boat' with 1 task(s)"),
            ('WARNING', "Could not read the plan in 'broken': JSONDecodeError: Expecting property name enclosed in "
                        "double quotes: line 1 column 2 (char 1)"),
            ('INFO', "Archived the plan plan_car"),
            ('INFO', "Brought back the plan plan_car"),
            ('INFO', "Saved the plan plan_car as the template tpl-1"),
            ('INFO', "Removed the template tpl-1"),
            ('INFO', "Removed the plan plan-1's plan.json from 'boat'"),
        ]

    def test_refusals_eachKind_logsTheStatus(self, rules, caplog):
        caplog.set_level(logging.DEBUG, logger=LOGGER.name)
        rules.client.get('/planner/plans/plan_nope')
        rules.client.patch(RULES, json={})
        rules.client.delete(GOAL)
        rules.client.post('/planner/plans', json={"name": "N", "directory": "empty", "templateId": "tpl_onagoal"})

        assert [line for line in logged(caplog) if 'Could not read' not in line[1]] == [
            ('INFO', "Refused GET /planner/plans/plan_nope: 404"),
            ('INFO', "Refused PATCH /planner/plans/plan_rules: 400"),
            ('INFO', "Refused DELETE /planner/plans/plan_rules/tasks/t_goal: 409"),
            ('WARNING', "Refused a change that would break a rule: 'Research' depends on the goal 'Own a car'"),
            ('INFO', "Refused POST /planner/plans: 409"),
        ]

    def test_templates_oneUnreadable_isSkippedAndLogged(self, rules, caplog):
        caplog.set_level(logging.DEBUG, logger=LOGGER.name)

        listed = rules.client.get('/planner/templates').get_json()

        assert [template["id"] for template in listed] == ['tpl_dated', 'tpl_onagoal']
        assert logged(caplog) == [
            ('WARNING', "Skipped the template tpl_broken.json: JSONDecodeError: Expecting property name enclosed in "
                        "double quotes: line 1 column 2 (char 1)"),
            ('WARNING', "Skipped the template tpl_new.json: PlannerError: The template is of version 2, newer than "
                        "this service reads"),
        ]
