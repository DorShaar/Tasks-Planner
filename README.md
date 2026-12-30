# Tasks planner

A plan drawn as a graph: one or more **goals**, its definition of done, and the **tasks** that lead to them, each
task depending on any number of others. The page draws the plan as circles, the starting tasks at the top and the
goals at the bottom, coloured by state, and is where a plan is built, followed and looked back on. Each plan is a
`plan.json` in a working directory of its own, an ordinary folder on this machine.

![A plan's page: tasks as circles coloured by state, linked down to the goal at the bottom](docs/plan-page.png)

```powershell
docker compose up -d --build
```

Then open `http://localhost:8097`. The plans are kept in `plans/` here, unless `PLANS_FOLDER` names another folder: see
[Configuration](#configuration). The decisions it was built from are in [features/plan.md](features/plan.md).

## Architecture

How the code is put together, the page's parts and the service's:

```mermaid
flowchart LR
  classDef component fill:#EEF2FF,stroke:#4338CA,stroke-width:1px,color:#1E1B4B;
  classDef store fill:#E6F4FF,stroke:#1D4ED8,stroke-width:1px,color:#1E3A8A;

  subgraph UI["tasks-planner-ui :8097 (nginx)"]
    Home["PlansHome<br/>plans and templates"]:::component
    NewPlan["NewPlanDialog<br/>folder, goals, tasks"]:::component
    Page["PlanPage<br/>one plan"]:::component
    Graph["PlanGraph - React Flow,<br/>laid out by ELK"]:::component
    Board["PlanBoard<br/>a column per status"]:::component
    Panel["TaskPanel<br/>the task picked"]:::component
    Retro["Retrospective"]:::component
    Settings["SettingsDialog<br/>the plans folder in use"]:::component
    Client["api/plannerApi<br/>words in plannerModel"]:::component
  end

  subgraph API["tasks-planner :5008"]
    Flask["ApiServer - Flask"]:::component
    Service["Plans/PlanService<br/>+ Rules, PlanView"]:::component
    Store["Storage/PlanStore,<br/>DirectoryBrowser"]:::component
    Templates["Templates/TemplateStore"]:::component
    Folder["Storage/PlansFolder<br/>behind /health"]:::component
  end

  Plans[("the plans folder, mounted at /data/plans:<br/>a directory per plan, .templates")]:::store

  Home --> NewPlan
  Home --> Page
  Page --> Graph --> Panel
  Page --> Board --> Panel
  Page --> Retro
  Client -->|"/planner/..."| Flask
  Flask --> Service --> Store --> Plans
  Flask --> Templates --> Plans
  Flask --> Folder
  Folder -.->|"write and read back"| Plans
```

**The plans are files, found by looking.** There is no index and no database: `PlanStore` walks the mounted folder
for `plan.json`, six levels down at most, skipping dotted directories, and does not look inside a directory that holds
a plan. A directory moved or copied on the host is the plan where it now is. `plan.json` is replaced whole on every
change, written to a dotted `.tmp` beside it and renamed over it, so a crash never leaves half a plan; anything else
in the directory is the user's and left alone. Removing a plan removes its `plan.json` only.
Archiving one sets `archived` in its `plan.json` - `PATCH /planner/plans/<id>` with `{archived}`, as a rename sends
`{name}` - and changes nothing else: an archived plan is listed, opened and changed like any other. Every change is
made under one lock in the process, so run one copy of the service on a plans folder.

**Nothing outside the mounted folder is reachable.** The API has no login, so `Workspace` resolves every path the
page sends under the root and refuses one that leaves it, through `..` or a link. The page browses that folder alone to pick
or make a working directory.

**The rules live in `Plans/`, never in the page.** The page offers only what the rules allow - the date picker's
range, the dependencies it lists, the statuses it enables - but the API refuses the same things on its own, with a
message naming the task in the way:

| Rule | Where |
|---|---|
| A task starts, or is done, only once everything it depends on is done. Gray, *waiting*, is never stored: it is a task to do with a dependency not done | `Rules.state_of`, `waiting_on` |
| On hold is a started task paused; it does not count as started | `PlanService.set_status` |
| A done task is not reopened while a task depending on it has started; set those on hold or to do first, or add a new task | `PlanService.set_status` |
| An optional task holds nothing back: nothing waits on it, a goal is done without it, and it can always be reopened | `Rules` |
| A deadline is no earlier than any before it and no later than any after it, through tasks with none between | `Rules.deadline_range`, `deadline_conflict` |
| A dependency is refused that closes a loop, starts from a goal, would put deadlines out of order, or puts a started task behind one not done | `PlanService._make_depend`, `Rules.would_close_loop` |

The days a task was started and done are set when its status changes, never typed. `PlanView` turns a plan into what
the page draws: each task's state, what it waits on, what depends on it, its deadline's allowed range and whether it is
overdue, on the service's own day in `time_zone`. A plan is done once every goal is - a goal is never optional, and a
plan always has one - and its summary says so with the day the last goal was done; reopening a goal undoes it.

**A template is a plan without its progress.** Save as template keeps the goals, the tasks, their dependencies, which
are optional, and each task's owners, features and notes; every status goes back to to do, and each deadline is kept
as days before the plan's last one. A plan made from a template asks for that last day and sets every other from it.
Templates are files in `.templates`, a file each.

**Health.** `GET /health` writes a file into the plans folder and reads it back: 200, or 503 with the problem. The
image's `HEALTHCHECK` asks it once a minute, so `docker ps` shows a folder that is gone or read-only as unhealthy.

**The log** goes to the console, a line each with the `Correlation-Id` of the request it is about. The page sends a new
one with every call and the answer carries it back.

**What the service answers is typed, and only the edge makes JSON.** A result is a class with a `to_json`, such as
`PlanView`, `PlanSummary`, `Retrospective` or `DirectoryListing`, and `ApiServer` turns it into the response. A task's
status, state and kind are the string enums `TaskStatus`, `TaskState` and `TaskKind`, but a task read from a
`plan.json` edited by hand keeps a status or kind it does not know, so the rules can name it.

## Words

| Word | What it names |
|---|---|
| Plan | A `plan.json` and the working directory it is in: its name, goals and tasks; `Plan` |
| Working directory | The folder a plan lives in, under the plans folder |
| Plans folder | The host folder every plan lives under, mounted at `/data/plans`; `Workspace` finds paths in it, `PlansFolder` checks it |
| Task | One thing a plan needs done: a `Task` of kind `task` |
| Goal | A `Task` of kind `goal`: part of the plan's definition of done, never optional, and nothing depends on it |
| Kind | Whether a task is a task or a goal: `TaskKind` |
| Status | What is stored of where a task stands: to do, in progress, on hold or done; `TaskStatus` |
| State | The status as the page colours it, with *waiting* (`blocked`) for a task to do that waits on another: `TaskState`, never stored |
| Depends on | A task depends on another when it starts only once that one is done |
| Before, after | The tasks a task depends on, directly or through others, are before it (`tasks_before`); the tasks that depend on it are after it (`tasks_after`, `tasksAfter`) |
| Waiting on | The tasks before a task that are not done yet: `waiting_on`, `waitingOn` |
| Link | A dependency as the graph draws it: from the task depended on to the task that depends on it |
| Optional | A task nothing waits on: a goal is done without it |
| Deadline range | The days the tasks before and after a task allow its deadline: `DeadlineRange` |
| Triangle | A task's time, capacity and quality: its deadline, its owners and its features |
| Feature | What a task delivers, and once it is done whether it did: `FeatureDelivery` |
| Board | The plan's tasks and goals as cards, a column per status: `PlanBoard` |
| Template | A plan without its progress, a file in `.templates` a new plan can start from: `Template` |
| Archived | A plan set aside under Archived on the plans list: `archived` in its `plan.json`, `is_archived` in code |
| Complete | A plan whose every goal is done; its card shows *Done* with the day: `complete` and `completedOn` |
| Retrospective | How a plan went along each task's triangle: `Retrospective`, a `RetrospectiveRow` a task |
| Late by | The days after its deadline a task was done, or is still not; early is negative: `late_by_days` |
| Rule | What a plan keeps to; a change that breaks one is refused with the rule's words: `Rules.violations` |

## The page

Each view only lays out: its state and handlers live in a hook beside it (`usePlansHome`, `useNewPlanDialog`,
`usePlanPage`, `usePlanGraph`, `usePlanBoard`, `useTaskPanel`, `useRetrospective` and the rest), and
`usePlanPage`, `usePlanGraph` and `useRetrospective` drop a load that answers after the plan changed. Every call goes
through `api/plannerApi.js`, and the API's words and limits are in `api/plannerModel.js` (`TaskKind`, `TaskStatus`,
`TaskState`, `MAX_NAME_LENGTH`, `MAX_FOLDER_NAME_LENGTH`), as `app/` names them.

- **Plans** lists each plan with its goals, a bar of its tasks by state, the next deadline and what is overdue, and the
  templates. A plan whose `plan.json` does not read shows as an error card naming its directory. The button at a
  card's corner, or Archive plan in a plan's menu, moves it under **Archived** at the bottom, folded until clicked,
  its cards faded; the same button there, or Unarchive plan, brings it back. A done plan's card has a green outline
  and a *Done* chip with the day; a plan shows Done, and Archived, beside its name.
- **New plan**, three steps: the working directory, browsed or made under the plans folder; the plan's name and goals,
  or a template and the day it is done by; its first tasks, added unlinked.
- **The graph.** White to do, gray waiting, blue in progress, amber on hold, green done, a dashed outline when optional;
  a link coloured by the task it leaves, from rim to rim, ending in an arrow at the task that depends on it, and
  running down the lane ELK keeps when it skips a row. A task in progress beats - lub, dub, every 2.4 s - and the
  beat travels down its links to the next circles (`LinkEdge`, SVG animations on the graph's one clock); none when
  the system asks for reduced motion. In the dark the circles and links glow. The full name, state and deadline on
  hover. A link is drawn by dragging from a circle's ring onto another; dropped on empty space, it adds a new task
  after the first. A link clicked can be removed. The wheel scrolls; circles are not dragged, since ELK lays the graph
  out on every change.
- **Board**, at `/plans/<id>/board`: the same plan as a Kanban board, a column each for to do, in progress, on hold and
  done. *Waiting* is not a column, since it is worked out and never set: a waiting task is under To do, below those
  that can start, with what it waits on. A card dropped on a column takes its status, asking which features were
  delivered when it is done; the columns a waiting task cannot start in fade while it is dragged. Any other refusal,
  such as reopening a task under started work, is the API's, in the corner, and the card stays where it was. Cards are
  in order of deadline, Done by the day done, and the order is not kept. Without a mouse, open the card and set its
  status in the panel.
- **The panel** of the task clicked, beside the graph or the board: its name, status, what it depends on and leads
  to, optional, its triangle - a deadline limited to the range the plan allows, owners, features, ticked delivered
  when it is marked done - notes, and remove.
- **Retrospective**: tasks on time of those with a deadline, slipped, done, features delivered; whose tasks slipped;
  and a row per task along its triangle.
- **Settings** shows the plans folder in use. Beside it, the button for the light or the dark theme.

## Configuration

`docker-compose.yaml` reads these from the environment or a `.env` file beside it:

| Variable | Default | |
|---|---|---|
| `PLANS_FOLDER` | `./plans` | The folder on this machine the plans live in, such as `D:\Plans`. Settings shows it |
| `PAGE_PORT` | `8097` | The page's port, on this machine only |
| `API_PORT` | `5008` | The API's port, on this machine only. It is baked into the page, so changing it needs `--build` |
| `LOG_LEVEL` | `INFO` | |

The service itself reads `app/tasks-planner-config.json`, with these from the environment:

| Variable | Default | |
|---|---|---|
| `TASKS_PLANNER_ALLOWED_ORIGINS` | `http://localhost:8097` | The page's origin, comma-separated if more than one |
| `TASKS_PLANNER_PLANS_DIRECTORY` | `/data/plans` | The mounted plans folder |
| `TASKS_PLANNER_HOST_FOLDER` | none | The host folder mounted there, which Settings shows |
| `TASKS_PLANNER_LOG_LEVEL` | `INFO` | |

The page's API address is baked in at build time: `VITE_PLANNER_API_URL`, `http://localhost:5008` by default.

Mount a folder that holds little else: every list of the plans walks all of it.

## Testing

mypy and pytest run in the image build, in the `check` stage, so an image that fails them is never made. To run the
tests alone:

```powershell
docker compose run --rm --build test
```

They cover the rules, the store and templates over a temporary folder, the retrospective and the API's routes. The
`*Pinned` tests hold the service's edge as it is: every route's JSON and status, the plan files byte for byte, each
rule's words and every log line.

The page's tests are Vitest with Testing Library, against a stand-in API:

```powershell
docker compose run --rm --build test-ui
```

They cover what each view shows and sends, the graph's circles, links and layout, the board's columns and moves,
and a snapshot of each view's layout, so a change that moves anything the user sees fails a test.
