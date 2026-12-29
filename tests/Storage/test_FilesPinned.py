import re
from datetime import date

from tests.conftest import listed, new_plan

GENERATED_ID = re.compile(r'\b(plan|tpl|t)_[0-9a-f]{12}\b')

# A plan.json as another tool on the machine may leave it: every field the service knows, a name in Hebrew, and
# a feature of each kind. Written back unchanged, it is the same bytes.
EVERY_FIELD = '''{
  "version": 1,
  "id": "plan_car",
  "name": "קניית רכב",
  "createdOn": "2026-11-30",
  "archived": true,
  "tasks": [
    {
      "id": "t_goal",
      "name": "Own a car",
      "kind": "goal",
      "status": "todo",
      "optional": false,
      "notes": "",
      "deadline": "2027-03-01",
      "owners": [],
      "features": [],
      "startedOn": null,
      "doneOn": null,
      "dependsOn": [
        "t_research",
        "t_drive"
      ]
    },
    {
      "id": "t_research",
      "name": "Research",
      "kind": "task",
      "status": "done",
      "optional": false,
      "notes": "Ask about the warranty\\nand the service — twice",
      "deadline": "2027-01-15",
      "owners": [
        "Dor",
        "נועה"
      ],
      "features": [
        {
          "name": "Three models",
          "delivered": true
        },
        {
          "name": "Prices",
          "delivered": false
        }
      ],
      "startedOn": "2026-12-01",
      "doneOn": "2026-12-10",
      "dependsOn": []
    },
    {
      "id": "t_drive",
      "name": "Test drive",
      "kind": "task",
      "status": "on_hold",
      "optional": true,
      "notes": "",
      "deadline": null,
      "owners": [],
      "features": [
        {
          "name": "A feel for it",
          "delivered": null
        }
      ],
      "startedOn": "2026-12-11",
      "doneOn": null,
      "dependsOn": [
        "t_research"
      ]
    }
  ]
}
'''

# The fewest fields a plan.json can have, and values of the wrong kind where the service reads past them.
FEW_FIELDS = '''{
  "id": "plan_few",
  "name": "Few",
  "archived": "yes",
  "extra": "dropped",
  "tasks": [
    {
      "id": "t_goal",
      "name": "Goal",
      "kind": "goal",
      "notes": null,
      "owners": null,
      "features": null,
      "dependsOn": null,
      "deadline": "",
      "extra": 1
    },
    {
      "id": "t_task",
      "name": "Task",
      "optional": "yes",
      "features": [
        {
          "name": "Wheels",
          "delivered": "yes"
        }
      ]
    }
  ]
}
'''

FEW_FIELDS_WRITTEN = '''{
  "version": 1,
  "id": "plan_few",
  "name": "Few",
  "createdOn": "TODAY",
  "archived": false,
  "tasks": [
    {
      "id": "t_goal",
      "name": "Goal",
      "kind": "goal",
      "status": "todo",
      "optional": false,
      "notes": "",
      "deadline": null,
      "owners": [],
      "features": [],
      "startedOn": null,
      "doneOn": null,
      "dependsOn": []
    },
    {
      "id": "t_task",
      "name": "Task",
      "kind": "task",
      "status": "todo",
      "optional": true,
      "notes": "",
      "deadline": null,
      "owners": [],
      "features": [
        {
          "name": "Wheels",
          "delivered": null
        }
      ],
      "startedOn": null,
      "doneOn": null,
      "dependsOn": []
    }
  ]
}
'''

MADE_PLAN = '''{
  "version": 1,
  "id": "plan-1",
  "name": "Buy a car",
  "createdOn": "2026-12-12",
  "archived": false,
  "tasks": [
    {
      "id": "t-1",
      "name": "Own a car",
      "kind": "goal",
      "status": "todo",
      "optional": false,
      "notes": "",
      "deadline": "2027-03-01",
      "owners": [],
      "features": [],
      "startedOn": null,
      "doneOn": null,
      "dependsOn": []
    },
    {
      "id": "t-2",
      "name": "Insure it",
      "kind": "goal",
      "status": "todo",
      "optional": false,
      "notes": "",
      "deadline": null,
      "owners": [],
      "features": [],
      "startedOn": null,
      "doneOn": null,
      "dependsOn": []
    }
  ]
}
'''

TEMPLATE = '''{
  "version": 1,
  "id": "tpl-1",
  "name": "רכב",
  "createdOn": "2026-12-12",
  "fromPlan": "קניית רכב",
  "tasks": [
    {
      "id": "t_goal",
      "name": "Own a car",
      "kind": "goal",
      "optional": false,
      "notes": "",
      "owners": [],
      "features": [],
      "dependsOn": [
        "t_research",
        "t_drive"
      ],
      "daysBeforeEnd": 0
    },
    {
      "id": "t_research",
      "name": "Research",
      "kind": "task",
      "optional": false,
      "notes": "Ask about the warranty\\nand the service — twice",
      "owners": [
        "Dor",
        "נועה"
      ],
      "features": [
        "Three models",
        "Prices"
      ],
      "dependsOn": [],
      "daysBeforeEnd": 45
    },
    {
      "id": "t_drive",
      "name": "Test drive",
      "kind": "task",
      "optional": true,
      "notes": "",
      "owners": [],
      "features": [
        "A feel for it"
      ],
      "dependsOn": [
        "t_research"
      ],
      "daysBeforeEnd": null
    }
  ]
}
'''

FROM_TEMPLATE = '''{
  "version": 1,
  "id": "plan-1",
  "name": "Buy a boat",
  "createdOn": "2026-12-12",
  "archived": false,
  "tasks": [
    {
      "id": "t-1",
      "name": "Own a car",
      "kind": "goal",
      "status": "todo",
      "optional": false,
      "notes": "",
      "deadline": "2027-07-01",
      "owners": [],
      "features": [],
      "startedOn": null,
      "doneOn": null,
      "dependsOn": [
        "t-2",
        "t-3"
      ]
    },
    {
      "id": "t-2",
      "name": "Research",
      "kind": "task",
      "status": "todo",
      "optional": false,
      "notes": "Ask about the warranty\\nand the service — twice",
      "deadline": "2027-05-17",
      "owners": [
        "Dor",
        "נועה"
      ],
      "features": [
        {
          "name": "Three models",
          "delivered": null
        },
        {
          "name": "Prices",
          "delivered": null
        }
      ],
      "startedOn": null,
      "doneOn": null,
      "dependsOn": []
    },
    {
      "id": "t-3",
      "name": "Test drive",
      "kind": "task",
      "status": "todo",
      "optional": true,
      "notes": "",
      "deadline": null,
      "owners": [],
      "features": [
        {
          "name": "A feel for it",
          "delivered": null
        }
      ],
      "startedOn": null,
      "doneOn": null,
      "dependsOn": [
        "t-2"
      ]
    }
  ]
}
'''


def renamed_ids(text: str) -> str:
    """Generated ids renamed in the order they appear, so a pin holds which task is which and not the random part."""

    renamed: dict[str, str] = {}

    def rename(match: re.Match) -> str:
        if match.group(0) not in renamed:
            count = sum(1 for name in renamed.values() if name.startswith(f"{match.group(1)}-"))
            renamed[match.group(0)] = f"{match.group(1)}-{count + 1}"
        return renamed[match.group(0)]

    return GENERATED_ID.sub(rename, text)


def bytes_of(path) -> str:
    return path.read_bytes().decode('utf-8')


def placed(workspace, folder: str, text: str):
    (workspace.root / folder).mkdir(parents=True)
    path = workspace.root / folder / 'plan.json'
    path.write_bytes(text.encode('utf-8'))
    return path


def unchanged(service, plan_id: str) -> dict:
    """A change that changes nothing, which still reads the plan and writes it back."""

    return service.remove_dependency(plan_id, 't_goal', 't_nothing').to_json()


class TestPlanFile:
    def test_planFile_everyFieldWrittenBack_isTheSameBytes(self, workspace, service):
        path = placed(workspace, 'car', EVERY_FIELD)

        unchanged(service, 'plan_car')

        assert bytes_of(path) == EVERY_FIELD
        assert [entry.name for entry in (workspace.root / 'car').iterdir()] == ['plan.json']

    def test_planFile_fewFieldsWrittenBack_getsEveryFieldWithItsDefault(self, workspace, service):
        path = placed(workspace, 'few', FEW_FIELDS)

        unchanged(service, 'plan_few')

        assert bytes_of(path) == FEW_FIELDS_WRITTEN.replace('TODAY', date.today().isoformat())

    def test_planFile_made_isWrittenWithEveryField(self, workspace, service):
        new_plan(service, goals=[{"name": "Own a car", "deadline": "2027-03-01"}, "Insure it"])

        assert renamed_ids(bytes_of(workspace.root / 'car' / 'plan.json')) == MADE_PLAN

    def test_planFile_versionAsText_isRefused(self, workspace, service):
        placed(workspace, 'car', EVERY_FIELD.replace('"version": 1', '"version": "1"'))

        assert listed(service)[0]["error"] == "plan.json is of version 1, newer than this service reads"

    def test_planFile_notAnObject_isListedWithWhy(self, workspace, service):
        placed(workspace, 'car', '[]')

        assert listed(service) == [{"id": None, "name": "car", "directory": "car",
                                   "error": "The plan.json in 'car' cannot be read: plan.json is not a JSON object"}]

    def test_planFile_missingAnId_isListedWithWhy(self, workspace, service):
        placed(workspace, 'car', '{"name": "x"}')

        assert listed(service)[0]["error"] == "The plan.json in 'car' cannot be read: 'id'"

    def test_planFile_inADottedFolderOrTooDeep_isNotFound(self, workspace, service):
        placed(workspace, '.hidden/car', EVERY_FIELD)
        placed(workspace, 'a/b/c/d/e/f/car', EVERY_FIELD)
        placed(workspace, 'a/b/c/d/e/car', EVERY_FIELD.replace('plan_car', 'plan_deep'))

        assert [plan["directory"] for plan in listed(service)] == ['a/b/c/d/e/car']

    def test_planFile_insideAnotherPlansFolder_isNotFound(self, workspace, service):
        placed(workspace, 'car', EVERY_FIELD)
        placed(workspace, 'car/inner', EVERY_FIELD.replace('plan_car', 'plan_inner'))

        assert [plan["directory"] for plan in listed(service)] == ['car']

    def test_planFile_removed_leavesTheFolder(self, workspace, service):
        placed(workspace, 'car', EVERY_FIELD)

        service.remove('plan_car')

        assert (workspace.root / 'car').is_dir()
        assert list((workspace.root / 'car').iterdir()) == []


class TestTemplateFile:
    def test_templateFile_savedFromEveryField_isWrittenWithEveryField(self, workspace, service):
        placed(workspace, 'car', EVERY_FIELD)

        summary = service.save_as_template('plan_car', {"name": "  רכב  "}).to_summary_json()

        [path] = (workspace.root / '.templates').iterdir()
        assert path.name == f"{summary['id']}.json"
        assert renamed_ids(bytes_of(path)) == TEMPLATE

    def test_templateFile_planMadeFromIt_isWrittenWithEveryField(self, workspace, service):
        placed(workspace, 'car', EVERY_FIELD)
        summary = service.save_as_template('plan_car', {}).to_summary_json()
        (workspace.root / 'boat').mkdir()

        service.create({"name": "Buy a boat", "directory": "boat", "templateId": summary["id"],
                        "endDate": "2027-07-01"}).to_json()

        assert renamed_ids(bytes_of(workspace.root / 'boat' / 'plan.json')) == FROM_TEMPLATE
        assert summary["name"] == 'קניית רכב'

    def test_templateFile_writtenByHand_isListedByName(self, workspace, service):
        (workspace.root / '.templates').mkdir()
        template_b = TEMPLATE.replace('tpl-1', 'tpl_b').replace('רכב', 'b')
        (workspace.root / '.templates' / 'tpl_b.json').write_text(template_b, encoding='utf-8')
        (workspace.root / '.templates' / 'tpl_a.json').write_text(
            '{"id": "tpl_a", "name": "A", "createdOn": "2026-01-02", "tasks": [{"id": "x", "name": "X", '
            '"daysBeforeEnd": "3"}]}', encoding='utf-8')
        (workspace.root / '.templates' / 'tpl_c.json').write_text('{"version": 2, "id": "c"}', encoding='utf-8')
        (workspace.root / '.templates' / 'notes.txt').write_text('not a template', encoding='utf-8')

        summaries = [template.to_summary_json() for template in service.templates.list_templates()]

        assert summaries == [
            {"id": "tpl_a", "name": "A", "createdOn": "2026-01-02", "fromPlan": "", "goals": [], "tasks": 1,
             "hasDeadlines": False},
            {"id": "tpl_b", "name": "b", "createdOn": "2026-12-12", "fromPlan": "קניית b", "goals": ["Own a car"],
             "tasks": 2, "hasDeadlines": True},
        ]
