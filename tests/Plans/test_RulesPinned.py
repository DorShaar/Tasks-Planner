import json

import pytest

from app.Plans import Rules
from app.Plans.Errors import RuleBroken
from app.Plans.Models import Plan


def plan_of(*tasks: dict) -> Plan:
    return Plan.from_json({"id": "plan_hand", "name": "By hand", "createdOn": "2026-12-01", "tasks": list(tasks)})


GOAL = {"id": "g", "name": "Goal", "kind": "goal"}


@pytest.mark.parametrize('tasks, expected', [
    ([GOAL], []),
    ([GOAL, {"id": "g", "name": "Twin"}], ["Two tasks share an id"]),
    ([GOAL, {"id": "a", "name": "A", "kind": "chore"}], ["'A' is of an unknown kind, chore"]),
    ([GOAL, {"id": "a", "name": "A", "status": "later"}], ["'A' has an unknown status, later"]),
    ([GOAL | {"optional": True}], ["The goal 'Goal' is optional"]),
    ([GOAL, {"id": "a", "name": "A"}, {"id": "b", "name": "B", "dependsOn": ["a", "a"]}],
     ["'B' depends on the same task twice"]),
    ([GOAL, {"id": "a", "name": "A", "dependsOn": ["gone"]}], ["'A' depends on a task that is not in the plan"]),
    ([GOAL, {"id": "a", "name": "A", "dependsOn": ["g"]}], ["'A' depends on the goal 'Goal'"]),
    ([GOAL, {"id": "a", "name": "A"}, {"id": "b", "name": "B", "status": "done", "dependsOn": ["a"]}],
     ["'B' has started while 'A', which it depends on, is not done"]),
    ([GOAL, {"id": "a", "name": "A", "dependsOn": ["b"]}, {"id": "b", "name": "B", "dependsOn": ["a"]}],
     ["'A' comes after itself"]),
    ([GOAL, {"id": "a", "name": "A", "deadline": "2027-02-01"},
      {"id": "b", "name": "B", "deadline": "2027-01-01", "dependsOn": ["a"]}],
     ["'A' is due 2027-02-01, after 'B', which comes after it, is due 2027-01-01"]),
    ([GOAL, {"id": "a", "name": "A", "optional": True}, {"id": "b", "name": "B", "status": "in_progress",
                                                            "dependsOn": ["a"]}], []),
])
def test_violations_handEditedPlan_saysEachRuleInWords(tasks, expected):
    assert Rules.violations(plan_of(*tasks)) == expected


def hand_plan(workspace) -> None:
    (workspace.root / 'hand').mkdir()
    (workspace.root / 'hand' / 'plan.json').write_text(json.dumps({
        "id": "plan_hand", "name": "By hand", "createdOn": "2026-12-01",
        "tasks": [GOAL, {"id": "a", "name": "A", "dependsOn": ["g"]}, {"id": "b", "name": "B"}]}), encoding='utf-8')


def test_change_planAlreadyBreakingARule_isAllowed(service, workspace):
    hand_plan(workspace)

    renamed = service.update_task('plan_hand', 'b', {"name": "Bee"}).to_json()

    assert [(task["name"], task["dependsOn"]) for task in renamed["tasks"]] == [
        ('Goal', []), ('A', ['g']), ('Bee', [])]


def test_change_renamesATaskBreakingARule_isRefusedSinceTheWordsAreNew(service, workspace):
    hand_plan(workspace)

    with pytest.raises(RuleBroken, match="^'Ay' depends on the goal 'Goal'$"):
        service.update_task('plan_hand', 'a', {"name": "Ay"}).to_json()
