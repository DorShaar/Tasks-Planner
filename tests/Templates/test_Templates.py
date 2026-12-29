import pytest

from app.Plans.Errors import NotFound, PlannerError
from tests.conftest import add, car_plan, status, task_named


def dated_car_plan(service):
    view = car_plan(service)
    view = service.update_task(view["id"], task_named(view, 'Own a car')["id"], {"deadline": "2027-03-01"}).to_json()
    view = service.update_task(view["id"], task_named(view, 'Research')["id"],
                               {"deadline": "2027-02-01", "owners": ["Dor"], "features": ["Three models"],
                                "notes": "Ask about the warranty"}).to_json()
    view = service.update_task(view["id"], task_named(view, 'Save money')["id"], {"optional": True}).to_json()
    return status(service, view, 'Research', 'done', delivered={"Three models": True})


class TestSavingATemplate:
    def test_saveAsTemplate_anyPlan_keepsTheStructureWithoutTheProgress(self, service):
        view = dated_car_plan(service)

        summary = service.save_as_template(view["id"], {"name": "Buying something big"}).to_summary_json()
        template = service.templates.get(summary["id"])

        assert summary["goals"] == ['Own a car'] and summary["tasks"] == 2 and summary["hasDeadlines"] is True
        research = next(task for task in template.tasks if task.name == 'Research')
        assert (research.owners, research.features, research.notes) == (['Dor'], ['Three models'],
                                                                        'Ask about the warranty')
        assert next(task for task in template.tasks if task.name == 'Save money').is_optional is True

    def test_saveAsTemplate_datedPlan_keepsDeadlinesAsDaysBeforeTheLast(self, service):
        view = dated_car_plan(service)

        template = service.templates.get(service.save_as_template(view["id"], {}).to_summary_json()["id"])

        days = {task.name: task.days_before_end for task in template.tasks}
        assert days == {'Own a car': 0, 'Research': 28, 'Save money': None}
        assert template.name == 'Buy a car'

    def test_templates_saved_areListedAndRemoved(self, service):
        view = dated_car_plan(service)
        summary = service.save_as_template(view["id"], {"name": "Big purchase"}).to_summary_json()

        assert [template.name for template in service.templates.list_templates()] == ['Big purchase']
        service.templates.remove(summary["id"])
        assert service.templates.list_templates() == []
        with pytest.raises(NotFound):
            service.templates.get(summary["id"])


class TestAPlanFromATemplate:
    def test_create_fromATemplateWithAnEndDate_setsEveryDeadline(self, service, workspace):
        view = dated_car_plan(service)
        template = service.save_as_template(view["id"], {"name": "Big purchase"}).to_summary_json()
        (workspace.root / 'boat').mkdir()

        boat = service.create({"name": "Buy a boat", "directory": "boat", "templateId": template["id"],
                               "endDate": "2027-07-01"}).to_json()

        assert task_named(boat, 'Own a car')["deadline"] == '2027-07-01'
        assert task_named(boat, 'Research')["deadline"] == '2027-06-03'
        assert task_named(boat, 'Save money')["deadline"] is None
        assert all(task["status"] == 'todo' for task in boat["tasks"])
        assert task_named(boat, 'Research')["features"] == [{"name": "Three models", "delivered": None}]
        assert task_named(boat, 'Own a car')["state"] == 'blocked'
        assert not set(task["id"] for task in boat["tasks"]) & set(task["id"] for task in view["tasks"])

    def test_create_fromADatedTemplateWithoutAnEndDate_isRefused(self, service, workspace):
        view = dated_car_plan(service)
        template = service.save_as_template(view["id"], {}).to_summary_json()
        (workspace.root / 'boat').mkdir()

        with pytest.raises(PlannerError, match="give the date of the plan's last deadline"):
            service.create({"name": "Buy a boat", "directory": "boat", "templateId": template["id"]}).to_json()

    def test_create_fromAnUndatedTemplate_needsNoEndDate(self, service, workspace):
        view = car_plan(service)
        view = add(service, view, 'Insure it', after='Save money')
        template = service.save_as_template(view["id"], {}).to_summary_json()
        (workspace.root / 'boat').mkdir()

        boat = service.create({"name": "Buy a boat", "directory": "boat", "templateId": template["id"]}).to_json()

        assert len(boat["tasks"]) == 4
