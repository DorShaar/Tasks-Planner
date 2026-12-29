class PlannerError(Exception):
    """Refuses a request with 400, in words the page shows as they are."""


class NotFound(PlannerError):
    """Answers 404."""


class RuleBroken(PlannerError):
    """
    Refuses a change that would break one of the plan's rules with 409, since the plan is fine and the change is not.
    """
