# Design: a plan drawn as a graph of tasks toward its goals

Status: **built.** How it works now is in the [README](../README.md); this is what it was built from.

## Goal

A plan is one or more **goals** - its definition of done - and the **tasks** that lead to them. A task can depend on
several tasks, and several tasks can depend on it. Buying a car, say: the goal depends on researching the car and,
separately, on saving enough money.

The page draws a plan as circles, the starting tasks at the top and the goals at the bottom, and is where the plan is
built, followed and looked back on.

## Asked for

**Plans**
- Many plans, each kept in a **working directory of its own**, which holds all its data. The service runs in a
  container, so the directories reach it through a mount.
- A new plan starts by picking its working directory, then its goals, then its tasks.
- **Templates**, for plans that repeat: a new plan built from one.

**The graph**
- A circle's colour is its state: **white** to do, **blue** in progress, **green** done, **gray** while a task it
  depends on is not done.
- Hovering a circle shows the task's full name. Clicking it opens a panel at the side, the graph still in view: the
  full name, mark as done, add dependencies, mark as optional, notes, deadline.
- A dependency is drawn with the mouse, from circle to circle.
- Every name can be edited, a goal's too.
- The mouse wheel scrolls a long graph down.
- Modern, and good to look at.

**A task's triangle**, optional and possibly partial: **time** (the deadline), **capacity** (its owner or owners) and
**quality** (its features). Filled in, it serves a retrospective of an older plan.

**Rules**
- **Deadlines follow the dependencies.** A task that comes after a task with a deadline has a later deadline, if it has
  one.
- **A task is not reopened under started work.** A done task cannot be opened again while a task depending on it has
  started. The user handles it: sets those tasks to on hold or to do first, or adds a new task instead and leaves them
  as they are.

## Decided

**Working directories live under one host folder**, mounted into the container. A new plan's working directory is
picked by browsing that folder in the page, or made there. Nothing outside it is reachable: the API has no login, so a
mount of the whole drive would hand the drive to anything on the machine that calls it.

**A task starts only once everything it depends on is done.** Gray is not a status of its own: it is a task to do
whose dependencies are not all done, and it cannot be started or marked done until they are; it turns white when the
last one is. So a started task never depends on one that is not done, which is what the rule against reopening keeps -
and for the same reason a dependency that is not done cannot be added to a started task: a new task, kept apart, is
the way round it, as it is for reopening.

**On hold is a task that was started and paused**, drawn **amber**. It does not count as started: setting a task on
hold is one of the ways to let a task it depends on be reopened. It is resumed, in progress again, only once everything
it depends on is done.

**An optional task never holds anything back.** A task that depends on it is not gray for it, and a goal is done
without it. It is drawn with a dashed outline. Since nothing waits on it, it can be reopened whatever has started after
it. Its deadline still keeps its place among the deadlines around it.

**A deadline out of order is refused.** A task's deadline is no earlier than any deadline before it and no later than
any after it, through tasks with none between them: A → B → C keeps A's before C's when B has none. The panel's date
picker offers only the dates in that range, so a wrong one is never picked; the API refuses one all the same, naming
the task in the way. A dependency drawn between two tasks whose deadlines it would put out of order is refused too.
Moving a whole chain later is done from its end backwards, and earlier from its start forwards.

**A dependency that would close a loop is refused**, so the graph always has a top and a bottom.

**A template is a plan without its progress, its deadlines kept relative.** Save as template, on any plan, keeps the
goals, the tasks and their dependencies, which are optional, and each task's features, owners and notes; every status
goes back to to do. Each deadline is kept as days before the plan's last deadline - a goal's, usually - so a plan built
from the template asks for that one date and sets every other from it, in the order they were already in. Templates
live in the mounted folder, under `.templates`, a file each.

**A working directory holds one `plan.json`** - the goals, the tasks, their dependencies, notes, triangles, and the
days each task was started and done - replaced whole on every write, through a temporary file renamed over it, so a
crash never leaves half a plan. Anything else in the directory is the user's and is left alone.

**Each plan has a Retrospective tab**, a row per task along its triangle: **time**, its deadline, the day it was done
and how many days early or late; **capacity**, its owners; **quality**, its features, each ticked as delivered or not
when the task is marked done. A line above the rows says how many tasks were on time and whose tasks slipped. The days
a task was started and done are set by the service when its status changes, never typed, since they cannot be
recovered afterwards.
