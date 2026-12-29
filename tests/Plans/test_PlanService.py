import json
from datetime import date

import pytest

from app.Plans.Errors import NotFound, PlannerError, RuleBroken
from tests.conftest import (BLOCKED_SECONDS, TODAY, WAIT_SECONDS, HeldLock, add, car_plan, listed, new_plan,
                            on_a_thread, status, task_named)


class TestMakingAPlan:
    def test_create_goalsGiven_writesThePlanInItsFolder(self, service, workspace):
        view = new_plan(service, goals=[{"name": "Own a car", "deadline": "2027-03-01"}, "Insure it"])

        assert view["directory"] == 'car'
        assert [task["kind"] for task in view["tasks"]] == ['goal', 'goal']
        assert task_named(view, 'Own a car')["deadline"] == '2027-03-01'
        assert view["createdOn"] == TODAY.isoformat()
        saved = json.loads((workspace.root / 'car' / 'plan.json').read_text(encoding='utf-8'))
        assert saved["name"] == 'Buy a car'

    def test_create_noGoal_isRefused(self, service, workspace):
        (workspace.root / 'car').mkdir()
        with pytest.raises(PlannerError, match='at least one goal'):
            service.create({"name": "Buy a car", "directory": "car", "goals": []}).to_json()

    def test_create_plansFolderItself_isRefused(self, service):
        with pytest.raises(PlannerError, match='inside the plans folder'):
            service.create({"name": "Buy a car", "directory": "", "goals": ["Own a car"]}).to_json()

    def test_create_folderHoldingAPlan_isRefused(self, service):
        new_plan(service)
        with pytest.raises(PlannerError, match='already holds a plan'):
            new_plan(service)

    def test_create_folderInsideAPlan_isRefused(self, service):
        new_plan(service)
        with pytest.raises(PlannerError, match="inside the plan in 'car'"):
            new_plan(service, folder='car/inner')

    def test_create_folderAroundAPlan_isRefused(self, service):
        new_plan(service, folder='home/car')
        with pytest.raises(PlannerError, match="holds the plan in 'home/car'"):
            new_plan(service, folder='home')

    def test_create_folderNotThere_isNotFound(self, service):
        with pytest.raises(NotFound):
            service.create({"name": "Buy a car", "directory": "nowhere", "goals": ["Own a car"]}).to_json()

    def test_list_plansInNestedFolders_findsEachWithItsGoals(self, service, workspace):
        new_plan(service, folder='car')
        new_plan(service, folder='home/kitchen', name='Kitchen', goals=['A new kitchen'])

        plans = listed(service)

        assert [(plan["name"], plan["directory"]) for plan in plans] == [('Buy a car', 'car'),
                                                                         ('Kitchen', 'home/kitchen')]
        assert plans[1]["goals"] == ['A new kitchen']

    def test_get_planMovedOnTheHost_isFoundInItsNewFolder(self, service, workspace):
        view = new_plan(service)
        (workspace.root / 'car').rename(workspace.root / 'vehicle')

        assert service.get(view["id"]).to_json()["directory"] == 'vehicle'

    def test_update_newNames_renamesThePlanAndAGoal(self, service):
        view = new_plan(service)
        view = service.update(view["id"], {"name": "  Buy   a used car "}).to_json()
        view = service.update_task(view["id"], task_named(view, 'Own a car')["id"],
                                   {"name": "Drive my own car"}).to_json()

        assert view["name"] == 'Buy a used car'
        assert task_named(view, 'Drive my own car')["kind"] == 'goal'

    def test_summary_everyGoalDone_isCompleteUntilOneReopens(self, service, clock):
        view = car_plan(service)
        view = service.add_task(view["id"], {"kind": "goal", "name": "Insure it"}).to_json()
        assert view["summary"]["complete"] is False

        for name in ('Research', 'Save money', 'Own a car'):
            view = status(service, view, name, 'done')
        assert view["summary"]["complete"] is False
        assert view["summary"]["completedOn"] is None

        clock.today = date(2026, 12, 14)
        view = status(service, view, 'Insure it', 'done')
        assert view["summary"]["complete"] is True
        assert view["summary"]["completedOn"] == '2026-12-14'
        assert listed(service)[0]["summary"]["complete"] is True

        view = status(service, view, 'Insure it', 'todo')
        assert view["summary"]["complete"] is False
        assert view["summary"]["completedOn"] is None

    def test_update_archived_isListedArchivedAndBroughtBack(self, service, workspace):
        view = new_plan(service)
        assert view["archived"] is False

        view = service.update(view["id"], {"archived": True}).to_json()

        assert view["archived"] is True
        assert view["name"] == 'Buy a car'
        assert [plan["archived"] for plan in listed(service)] == [True]
        saved = json.loads((workspace.root / 'car' / 'plan.json').read_text(encoding='utf-8'))
        assert saved["archived"] is True

        assert service.update(view["id"], {"archived": False}).to_json()["archived"] is False
        assert [plan["archived"] for plan in listed(service)] == [False]

    def test_addTask_archivedPlan_changesLikeAnyOther(self, service):
        view = new_plan(service)
        service.update(view["id"], {"archived": True}).to_json()

        view = service.add_task(view["id"], {"name": "Research"}).to_json()

        assert view["archived"] is True
        assert task_named(view, 'Research')["state"] == 'todo'

    def test_get_fileWithoutArchived_readsAsNotArchived(self, service, workspace):
        view = new_plan(service)
        path = workspace.root / 'car' / 'plan.json'
        saved = json.loads(path.read_text(encoding='utf-8'))
        del saved["archived"]
        path.write_text(json.dumps(saved), encoding='utf-8')

        assert service.get(view["id"]).to_json()["archived"] is False

    def test_update_noNameNorBooleanArchived_isRefused(self, service):
        view = new_plan(service)

        with pytest.raises(PlannerError, match='new name, or whether it is archived'):
            service.update(view["id"], {}).to_json()
        with pytest.raises(PlannerError, match='true or false'):
            service.update(view["id"], {"archived": "yes"}).to_json()
        assert service.get(view["id"]).to_json()["archived"] is False

    def test_remove_anyPlan_leavesTheRestOfItsFolder(self, service, workspace):
        view = new_plan(service)
        (workspace.root / 'car' / 'quote.pdf').write_bytes(b'%PDF')

        service.remove(view["id"])

        assert not (workspace.root / 'car' / 'plan.json').exists()
        assert (workspace.root / 'car' / 'quote.pdf').exists()
        assert listed(service) == []


class TestGray:
    def test_state_waitingOnOneNotDone_isBlocked(self, service):
        view = car_plan(service)

        assert task_named(view, 'Own a car')["state"] == 'blocked'
        assert task_named(view, 'Research')["state"] == 'todo'

    def test_setStatus_blockedTask_cannotStartOrBeDone(self, service):
        view = car_plan(service)

        with pytest.raises(RuleBroken, match="waits on 'Research' and 'Save money'"):
            status(service, view, 'Own a car', 'in_progress')
        with pytest.raises(RuleBroken, match='not done yet'):
            status(service, view, 'Own a car', 'done')

    def test_state_lastDependencyDone_isTodo(self, service):
        view = car_plan(service)
        view = status(service, view, 'Research', 'done')
        assert task_named(view, 'Own a car')["state"] == 'blocked'

        view = status(service, view, 'Save money', 'done')
        assert task_named(view, 'Own a car')["state"] == 'todo'


class TestStatus:
    def test_setStatus_startedThenDone_setsTheirDays(self, service, clock):
        view = car_plan(service)
        view = status(service, view, 'Research', 'in_progress')
        assert task_named(view, 'Research')["startedOn"] == TODAY.isoformat()

        clock.today = TODAY.replace(day=20)
        view = status(service, view, 'Research', 'done')
        research = task_named(view, 'Research')
        assert (research["startedOn"], research["doneOn"]) == (TODAY.isoformat(), '2026-12-20')

    def test_setStatus_doneFromTodo_startsItThatDay(self, service):
        view = status(service, car_plan(service), 'Research', 'done')

        assert task_named(view, 'Research')["startedOn"] == TODAY.isoformat()

    def test_setStatus_backToTodo_clearsTheStart(self, service):
        view = status(service, car_plan(service), 'Research', 'in_progress')
        view = status(service, view, 'Research', 'todo')

        assert task_named(view, 'Research')["startedOn"] is None

    def test_setStatus_doneThenReopened_ticksThenClearsFeatures(self, service):
        view = car_plan(service)
        research = task_named(view, 'Research')["id"]
        view = service.update_task(view["id"], research, {"features": ["Three models", "Prices"]}).to_json()
        view = status(service, view, 'Research', 'done', delivered={"Three models": True, "Prices": False})
        assert task_named(view, 'Research')["features"] == [{"name": "Three models", "delivered": True},
                                                            {"name": "Prices", "delivered": False}]

        view = status(service, view, 'Research', 'todo')
        assert [feature["delivered"] for feature in task_named(view, 'Research')["features"]] == [None, None]

    def test_setStatus_unknownStatus_isRefused(self, service):
        with pytest.raises(PlannerError, match='one of'):
            status(service, car_plan(service), 'Research', 'finished')


class TestReopening:
    def finished_and_started(self, service):
        view = car_plan(service)
        view = status(service, view, 'Research', 'done')
        view = status(service, view, 'Save money', 'done')
        return status(service, view, 'Own a car', 'in_progress')

    def test_setStatus_reopenUnderAStartedTask_isRefused(self, service):
        view = self.finished_and_started(service)

        with pytest.raises(RuleBroken, match="'Research' can't be reopened: 'Own a car', which depends on it, has "
                                             "started"):
            status(service, view, 'Research', 'in_progress')

    def test_setStatus_reopenUnderATaskOnHold_isAllowed(self, service):
        view = self.finished_and_started(service)
        view = status(service, view, 'Own a car', 'on_hold')

        view = status(service, view, 'Research', 'in_progress')

        assert task_named(view, 'Research')["doneOn"] is None
        assert task_named(view, 'Own a car')["state"] == 'on_hold'

    def test_setStatus_resumeOnHoldWithADependencyOpen_isRefused(self, service):
        view = self.finished_and_started(service)
        view = status(service, view, 'Own a car', 'on_hold')
        view = status(service, view, 'Research', 'todo')

        with pytest.raises(RuleBroken, match="waits on 'Research'"):
            status(service, view, 'Own a car', 'in_progress')

    def test_setStatus_reopenOptionalUnderAStartedTask_isAllowed(self, service):
        view = car_plan(service)
        view = add(service, view, 'Test drive', before='Own a car')
        view = service.update_task(view["id"], task_named(view, 'Test drive')["id"], {"optional": True}).to_json()
        view = status(service, view, 'Test drive', 'done')
        view = status(service, view, 'Research', 'done')
        view = status(service, view, 'Save money', 'done')
        view = status(service, view, 'Own a car', 'in_progress')

        view = status(service, view, 'Test drive', 'todo')

        assert task_named(view, 'Test drive')["status"] == 'todo'


class TestOptional:
    def test_updateTask_madeOptional_holdsNothingBack(self, service):
        view = car_plan(service)
        view = add(service, view, 'Test drive', before='Own a car')
        view = status(service, view, 'Research', 'done')
        view = status(service, view, 'Save money', 'done')
        assert task_named(view, 'Own a car')["state"] == 'blocked'

        view = service.update_task(view["id"], task_named(view, 'Test drive')["id"], {"optional": True}).to_json()

        assert task_named(view, 'Own a car')["state"] == 'todo'
        assert task_named(view, 'Own a car')["waitingOn"] == []

    def test_updateTask_goalMadeOptional_isRefused(self, service):
        view = new_plan(service)
        with pytest.raises(RuleBroken, match="goal can't be optional"):
            service.update_task(view["id"], task_named(view, 'Own a car')["id"], {"optional": True}).to_json()

    def test_updateTask_notOptionalWhileATaskAfterHasStarted_isRefused(self, service):
        view = car_plan(service)
        view = add(service, view, 'Test drive', before='Own a car')
        drive = task_named(view, 'Test drive')["id"]
        view = service.update_task(view["id"], drive, {"optional": True}).to_json()
        view = status(service, view, 'Research', 'done')
        view = status(service, view, 'Save money', 'done')
        view = status(service, view, 'Own a car', 'in_progress')

        with pytest.raises(RuleBroken, match="'Test drive' has to stay optional"):
            service.update_task(view["id"], drive, {"optional": False}).to_json()


class TestDependencies:
    def test_addDependency_twoTasks_linksThemBothWays(self, service):
        view = car_plan(service)
        view = add(service, view, 'Pick a model')

        view = service.add_dependency(view["id"], {"task": task_named(view, 'Pick a model')["id"],
                                                   "dependsOn": task_named(view, 'Research')["id"]}).to_json()

        assert task_named(view, 'Pick a model')["dependsOn"] == [task_named(view, 'Research')["id"]]
        assert task_named(view, 'Research')["dependents"] == [task_named(view, 'Own a car')["id"],
                                                              task_named(view, 'Pick a model')["id"]]

    def test_addDependency_closingALoop_isRefused(self, service):
        view = car_plan(service)
        view = add(service, view, 'Compare prices', before='Research')

        with pytest.raises(RuleBroken, match="'Research' already comes after it"):
            service.add_dependency(view["id"], {"task": task_named(view, 'Compare prices')["id"],
                                                "dependsOn": task_named(view, 'Research')["id"]}).to_json()

    def test_addDependency_onAGoal_isRefused(self, service):
        view = car_plan(service)

        with pytest.raises(RuleBroken, match='a goal is an end'):
            service.add_dependency(view["id"], {"task": task_named(view, 'Research')["id"],
                                                "dependsOn": task_named(view, 'Own a car')["id"]}).to_json()

    def test_addTask_beforeAStartedTask_isRefused(self, service):
        view = status(service, car_plan(service), 'Research', 'in_progress')

        with pytest.raises(RuleBroken, match="'Research' has started, so it can't wait on 'Read reviews'"):
            add(service, view, 'Read reviews', before='Research')

    def test_addDependency_oneTaskBeforeTwo_hasTwoDependents(self, service):
        view = car_plan(service)
        view = add(service, view, 'Insure it', after='Save money')
        view = service.add_dependency(view["id"], {"task": task_named(view, 'Own a car')["id"],
                                                   "dependsOn": task_named(view, 'Insure it')["id"]}).to_json()

        assert len(task_named(view, 'Save money')["dependents"]) == 2

    def test_removeDependency_anyLink_isRemoved(self, service):
        view = car_plan(service)
        view = service.remove_dependency(view["id"], task_named(view, 'Own a car')["id"],
                                         task_named(view, 'Research')["id"]).to_json()

        assert task_named(view, 'Own a car')["waitingOn"] == [task_named(view, 'Save money')["id"]]

    def test_removeTask_withDependents_removesItsLinks(self, service):
        view = car_plan(service)
        view = service.remove_task(view["id"], task_named(view, 'Research')["id"]).to_json()

        assert len(task_named(view, 'Own a car')["dependsOn"]) == 1

    def test_removeTask_lastGoal_isRefused(self, service):
        view = new_plan(service)
        with pytest.raises(RuleBroken, match='at least one goal'):
            service.remove_task(view["id"], task_named(view, 'Own a car')["id"]).to_json()


class TestDeadlines:
    def dated(self, service):
        view = car_plan(service)
        view = service.update_task(view["id"], task_named(view, 'Own a car')["id"],
                                   {"deadline": "2027-03-01"}).to_json()
        return service.update_task(view["id"], task_named(view, 'Research')["id"], {"deadline": "2027-01-15"}).to_json()

    def test_deadlineRange_datedNeighbours_boundEachDeadline(self, service):
        view = self.dated(service)

        assert task_named(view, 'Research')["deadlineRange"]["latest"] == '2027-03-01'
        assert task_named(view, 'Own a car')["deadlineRange"]["earliest"] == '2027-01-15'
        assert task_named(view, 'Save money')["deadlineRange"] == {"earliest": None, "earliestSetBy": None,
                                                                   "latest": '2027-03-01',
                                                                   "latestSetBy": task_named(view, 'Own a car')["id"]}

    def test_updateTask_deadlineAfterALaterOne_isRefused(self, service):
        view = self.dated(service)

        with pytest.raises(RuleBroken, match="'Research' can't be due after 01 Mar 2027: 'Own a car'"):
            service.update_task(view["id"], task_named(view, 'Research')["id"], {"deadline": "2027-04-01"}).to_json()

    def test_updateTask_deadlineBeforeAnEarlierOne_isRefused(self, service):
        view = self.dated(service)

        with pytest.raises(RuleBroken, match="can't be due before 15 Jan 2027: 'Research'"):
            service.update_task(view["id"], task_named(view, 'Own a car')["id"], {"deadline": "2027-01-01"}).to_json()

    def test_updateTask_deadlineOutOfOrderThroughAnUndatedTask_isRefused(self, service):
        view = self.dated(service)
        view = add(service, view, 'Read reviews', before='Research')
        view = add(service, view, 'Ask friends', before='Read reviews')

        with pytest.raises(RuleBroken, match="'Ask friends' can't be due after 15 Jan 2027"):
            service.update_task(view["id"], task_named(view, 'Ask friends')["id"], {"deadline": "2027-02-01"}).to_json()

    def test_updateTask_sameDayAsALaterOne_isAllowed(self, service):
        view = self.dated(service)
        view = service.update_task(view["id"], task_named(view, 'Research')["id"], {"deadline": "2027-03-01"}).to_json()

        assert task_named(view, 'Research')["deadline"] == '2027-03-01'

    def test_addDependency_puttingDeadlinesOutOfOrder_isRefused(self, service):
        view = self.dated(service)
        view = add(service, view, 'Sell the bike')
        view = service.update_task(view["id"], task_named(view, 'Sell the bike')["id"],
                                   {"deadline": "2027-02-01"}).to_json()

        with pytest.raises(RuleBroken, match="'Sell the bike' would come before 'Research' but is due later"):
            service.add_dependency(view["id"], {"task": task_named(view, 'Research')["id"],
                                                "dependsOn": task_named(view, 'Sell the bike')["id"]}).to_json()

    def test_updateTask_noDeadline_clearsIt(self, service):
        view = self.dated(service)
        view = service.update_task(view["id"], task_named(view, 'Research')["id"], {"deadline": None}).to_json()

        assert task_named(view, 'Research')["deadline"] is None

    def test_get_deadlinePassed_isOverdueAndNext(self, service, clock):
        view = self.dated(service)
        clock.today = TODAY.replace(year=2027, month=2, day=1)

        view = service.get(view["id"]).to_json()

        assert task_named(view, 'Research')["overdue"] is True
        assert view["summary"]["overdue"] == 1
        assert view["summary"]["nextDeadline"] == '2027-01-15'


class TestTheTriangle:
    def test_updateTask_ownersFeaturesNotes_areKeptWithoutRepeats(self, service):
        view = car_plan(service)
        research = task_named(view, 'Research')["id"]

        view = service.update_task(view["id"], research, {"owners": ["Dor", " dor ", "Noa"],
                                                         "features": ["Three models", "Three models", "Prices"],
                                                         "notes": "Ask about the warranty"}).to_json()

        task = task_named(view, 'Research')
        assert task["owners"] == ['Dor', 'Noa']
        assert [feature["name"] for feature in task["features"]] == ['Three models', 'Prices']
        assert task["notes"] == 'Ask about the warranty'


class TestAPlanEditedByHand:
    def test_updateTask_fileBrokenByHand_takesAChangeThatBreaksNothingNew(self, service, workspace):
        view = car_plan(service)
        path = workspace.root / 'car' / 'plan.json'
        data = json.loads(path.read_text(encoding='utf-8'))
        for task in data["tasks"]:
            if task["name"] == 'Own a car':
                task["status"] = 'in_progress'
        path.write_text(json.dumps(data), encoding='utf-8')

        view = service.update_task(view["id"], task_named(view, 'Research')["id"],
                                   {"notes": "still editable"}).to_json()

        assert task_named(view, 'Research')["notes"] == 'still editable'


def _ids(view: dict) -> tuple[str, str, str]:
    return view["id"], task_named(view, 'Own a car')["id"], task_named(view, 'Research')["id"]


CHANGES = {
    'update': lambda service, view: service.update(view["id"], {"name": "Buy a van"}),
    'add_task': lambda service, view: service.add_task(view["id"], {"name": "Test drive"}),
    'update_task': lambda service, view: service.update_task(*_ids(view)[::2], {"name": "Read reviews"}),
    'set_status': lambda service, view: service.set_status(*_ids(view)[::2], {"status": "in_progress"}),
    'remove_task': lambda service, view: service.remove_task(*_ids(view)[::2]),
    'add_dependency': lambda service, view: service.add_dependency(view["id"], {
        "task": task_named(view, 'Save money')["id"], "dependsOn": task_named(view, 'Research')["id"]}),
    'remove_dependency': lambda service, view: service.remove_dependency(*_ids(view)),
    'remove': lambda service, view: service.remove(view["id"]),
}


class TestChangesAtOnce:
    @pytest.mark.parametrize('change', CHANGES.values(), ids=CHANGES.keys())
    def test_change_anotherChangeUnderWay_waitsForIt(self, service, change):
        view = car_plan(service)
        held = HeldLock(service.lock)
        changing = on_a_thread(lambda: change(service, view))
        changing.join(BLOCKED_SECONDS)
        try:
            assert changing.is_alive()
        finally:
            held.release()
            changing.join(WAIT_SECONDS)

        assert not changing.is_alive()
