from tests.conftest import TODAY, car_plan, status, task_named


def row(view, name):
    return next(row for row in view["rows"] if row["name"] == name)


def test_retrospective_datedTasks_answerEachAlongItsTriangle(service, clock):
    view = car_plan(service)
    view = service.update_task(view["id"], task_named(view, 'Research')["id"],
                               {"deadline": "2026-12-15", "owners": ["Dor"],
                                "features": ["Three models", "Prices"]}).to_json()
    view = service.update_task(view["id"], task_named(view, 'Save money')["id"],
                               {"deadline": "2026-12-14", "owners": ["Noa", "Dor"]}).to_json()
    view = status(service, view, 'Research', 'in_progress')
    clock.today = TODAY.replace(day=17)
    view = status(service, view, 'Research', 'done', delivered={"Three models": True, "Prices": False})

    retro = service.retrospective(view["id"]).to_json()

    research = row(retro, 'Research')
    assert (research["deadline"], research["doneOn"], research["lateBy"]) == ('2026-12-15', '2026-12-17', 2)
    assert research["daysTaken"] == 6 and research["featuresDelivered"] == 1
    assert row(retro, 'Save money')["lateBy"] == 3
    assert row(retro, 'Own a car')["lateBy"] is None

    summary = retro["summary"]
    assert (summary["withDeadline"], summary["onTime"], summary["slipped"]) == (2, 0, 2)
    assert summary["owners"] == [{"owner": "Dor", "withDeadline": 2, "slipped": 2},
                                 {"owner": "Noa", "withDeadline": 1, "slipped": 1}]
    assert (summary["featuresPlanned"], summary["featuresDelivered"]) == (2, 1)


def test_retrospective_doneEarly_isOnTime(service):
    view = car_plan(service)
    view = service.update_task(view["id"], task_named(view, 'Research')["id"], {"deadline": "2026-12-20"}).to_json()
    view = status(service, view, 'Research', 'done')

    retro = service.retrospective(view["id"]).to_json()

    assert row(retro, 'Research')["lateBy"] == -8
    assert retro["summary"]["onTime"] == 1 and retro["summary"]["slipped"] == 0


def test_retrospective_deadlineAhead_isNotJudged(service):
    view = car_plan(service)
    view = service.update_task(view["id"], task_named(view, 'Research')["id"], {"deadline": "2026-12-20"}).to_json()

    retro = service.retrospective(view["id"]).to_json()

    assert row(retro, 'Research')["lateBy"] is None
    assert retro["summary"]["withDeadline"] == 0
