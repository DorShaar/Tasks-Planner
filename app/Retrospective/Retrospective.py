from dataclasses import dataclass
from datetime import date

from app.Plans.Models import FeatureDelivery, Plan, Task


@dataclass
class RetrospectiveRow:
    """
    Holds a task along its triangle of time, capacity and quality. late_by_days counts the days after its deadline it
    was done or is still not; early is negative, and a task not judged yet or with no deadline has None.
    """

    task: Task
    late_by_days: int | None

    @property
    def is_judged(self) -> bool:
        return self.late_by_days is not None

    @property
    def has_slipped(self) -> bool:
        return self.late_by_days is not None and self.late_by_days > 0

    @property
    def was_on_time(self) -> bool:
        return self.late_by_days is not None and self.late_by_days <= 0 and self.task.is_done

    def to_json(self) -> dict:
        task_json = self.task.to_json()
        return {
            "id": self.task.id,
            "name": self.task.name,
            "kind": self.task.kind,
            "optional": self.task.is_optional,
            "status": self.task.status,
            "deadline": task_json["deadline"],
            "startedOn": task_json["startedOn"],
            "doneOn": task_json["doneOn"],
            "lateBy": self.late_by_days,
            "owners": list(self.task.owners),
            "features": task_json["features"],
            "featuresDelivered": _delivered_count(self.task),
            "daysTaken": _days_taken(self.task),
        }


@dataclass
class OwnerRecord:
    owner: str
    with_deadline: int
    slipped: int

    def to_json(self) -> dict:
        return {"owner": self.owner, "withDeadline": self.with_deadline, "slipped": self.slipped}


@dataclass
class RetrospectiveSummary:
    with_deadline: int
    on_time: int
    slipped: int
    done: int
    owners: list[OwnerRecord]
    features_planned: int
    features_delivered: int

    def to_json(self) -> dict:
        return {
            "withDeadline": self.with_deadline,
            "onTime": self.on_time,
            "slipped": self.slipped,
            "done": self.done,
            "owners": [owner.to_json() for owner in self.owners],
            "featuresPlanned": self.features_planned,
            "featuresDelivered": self.features_delivered,
        }


@dataclass
class Retrospective:
    plan: Plan
    today: date
    rows: list[RetrospectiveRow]
    summary: RetrospectiveSummary

    def to_json(self) -> dict:
        return {"planId": self.plan.id, "name": self.plan.name, "today": self.today.isoformat(),
                "rows": [row.to_json() for row in self.rows], "summary": self.summary.to_json()}


def retrospective(plan: Plan, today: date) -> Retrospective:
    rows = [RetrospectiveRow(task=task, late_by_days=_late_by_days(task, today)) for task in plan.tasks]
    return Retrospective(plan=plan, today=today, rows=rows, summary=_summary(rows))


def _late_by_days(task: Task, today: date) -> int | None:
    """A task not done whose deadline has passed is late so far."""

    if task.deadline is None:
        return None
    finished_on = task.done_on if task.is_done else None
    if finished_on is not None:
        return (finished_on - task.deadline).days
    if task.deadline < today:
        return (today - task.deadline).days
    return None


def _delivered_count(task: Task) -> int | None:
    if not task.is_done:
        return None
    return sum(1 for feature in task.features if feature.delivery == FeatureDelivery.DELIVERED)


def _days_taken(task: Task) -> int | None:
    """Counts the day it started and the day it was done both."""

    if not task.is_done:
        return None
    if task.done_on is None:
        return None
    if task.started_on is None:
        return None
    return (task.done_on - task.started_on).days + 1


def _summary(rows: list[RetrospectiveRow]) -> RetrospectiveSummary:
    judged = [row for row in rows if row.is_judged]
    done = [row.task for row in rows if row.task.is_done]
    features = [feature for task in done for feature in task.features]
    return RetrospectiveSummary(with_deadline=len(judged),
                                on_time=sum(1 for row in judged if row.was_on_time),
                                slipped=sum(1 for row in judged if row.has_slipped),
                                done=len(done),
                                owners=_owner_records(judged),
                                features_planned=len(features),
                                features_delivered=sum(1 for feature in features
                                                       if feature.delivery == FeatureDelivery.DELIVERED))


def _owner_records(judged: list[RetrospectiveRow]) -> list[OwnerRecord]:
    records: dict[str, OwnerRecord] = {}
    for row in judged:
        for owner in row.task.owners:
            if owner not in records:
                records[owner] = OwnerRecord(owner=owner, with_deadline=0, slipped=0)
            records[owner].with_deadline += 1
            if row.has_slipped:
                records[owner].slipped += 1
    return sorted(records.values(), key=lambda record: (-record.slipped, record.owner.lower()))
