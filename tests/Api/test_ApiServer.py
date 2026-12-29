import pytest

from app.Api.ApiServer import create_app
from app.Storage.PlansFolder import PlansFolder
from tests.conftest import LOGGER, task_named


IN_USE = 'C:\\Users\\Dor\\Documents\\Plans'


@pytest.fixture
def client(service, workspace):
    app = create_app(service, service.directories, service.templates, PlansFolder(str(workspace.root), IN_USE),
                     ['http://localhost:8097'], LOGGER)
    return app.test_client()


def make_plan(client) -> dict:
    assert client.post('/planner/directories', json={"parent": "", "name": "car"}).status_code == 201
    response = client.post('/planner/plans', json={"name": "Buy a car", "directory": "car", "goals": ["Own a car"]})
    assert response.status_code == 201
    plan = response.get_json()
    goal = task_named(plan, 'Own a car')["id"]
    return client.post(f"/planner/plans/{plan['id']}/tasks", json={"name": "Research", "before": [goal]}).get_json()


def test_plans_planMade_isListedAndRead(client):
    plan = make_plan(client)

    listed = client.get('/planner/plans').get_json()

    assert [entry["id"] for entry in listed] == [plan["id"]]
    assert client.get(f"/planner/plans/{plan['id']}").get_json()["tasks"][1]["name"] == 'Research'


def test_planPatch_archived_isListedArchivedAndBroughtBack(client):
    plan = make_plan(client)

    response = client.patch(f"/planner/plans/{plan['id']}", json={"archived": True})

    assert response.status_code == 200
    assert response.get_json()["archived"] is True
    assert [entry["archived"] for entry in client.get('/planner/plans').get_json()] == [True]
    assert client.patch(f"/planner/plans/{plan['id']}", json={"archived": "no"}).status_code == 400
    assert client.patch(f"/planner/plans/{plan['id']}", json={"archived": False}).get_json()["archived"] is False


def test_anyRoute_ruleBroken_is409InWords(client):
    plan = make_plan(client)
    goal = task_named(plan, 'Own a car')["id"]

    response = client.put(f"/planner/plans/{plan['id']}/tasks/{goal}/status", json={"status": "in_progress"})

    assert response.status_code == 409
    assert response.get_json() == {"errors": ["'Own a car' waits on 'Research', which is not done yet"]}


def test_anyRoute_badRequestOrMissing_is400Or404(client):
    plan = make_plan(client)

    assert client.post('/planner/plans', data='not json').status_code == 400
    assert client.get('/planner/plans/plan_nothing').status_code == 404
    assert client.patch(f"/planner/plans/{plan['id']}/tasks/t_nothing", json={"notes": "x"}).status_code == 404


def test_tasksAndDependencies_addedAndRemoved_answerThePlan(client):
    plan = make_plan(client)
    research = task_named(plan, 'Research')["id"]
    goal = task_named(plan, 'Own a car')["id"]

    plan = client.post(f"/planner/plans/{plan['id']}/tasks", json={"name": "Save money"}).get_json()
    money = task_named(plan, 'Save money')["id"]
    plan = client.post(f"/planner/plans/{plan['id']}/dependencies", json={"task": goal, "dependsOn": money}).get_json()
    assert task_named(plan, 'Own a car')["dependsOn"] == [research, money]

    plan = client.delete(f"/planner/plans/{plan['id']}/tasks/{goal}/dependencies/{research}").get_json()
    assert task_named(plan, 'Own a car')["dependsOn"] == [money]

    plan = client.delete(f"/planner/plans/{plan['id']}/tasks/{research}").get_json()
    assert [task["name"] for task in plan["tasks"]] == ['Own a car', 'Save money']


def test_templatesAndRetrospective_planSaved_areListedAndRemoved(client):
    plan = make_plan(client)

    template = client.post(f"/planner/plans/{plan['id']}/template", json={"name": "Big purchase"})
    assert template.status_code == 201
    assert [entry["name"] for entry in client.get('/planner/templates').get_json()] == ['Big purchase']
    assert client.get(f"/planner/plans/{plan['id']}/retrospective").get_json()["summary"]["done"] == 0
    assert client.delete(f"/planner/templates/{template.get_json()['id']}").status_code == 204


def test_directories_anyPath_listsOrRefusesOutsidePaths(client):
    make_plan(client)

    root = client.get('/planner/directories').get_json()

    assert root["directories"] == [{"name": "car", "path": "car", "hasPlan": True}]
    assert client.get('/planner/directories?path=../x').status_code == 400


def test_anyRoute_correlationIdSent_comesBack(client):
    response = client.get('/planner/plans', headers={"Correlation-Id": "abc"})

    assert response.headers["Correlation-Id"] == 'abc'
