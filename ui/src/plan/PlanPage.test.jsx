import { beforeEach, describe, expect, test, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as api from '../api/plannerApi';
import NotificationsProvider from '../components/Notifications';
import ColorModeProvider from '../theme/ColorMode';
import { CAR_PLAN, RESEARCH, answered, refused } from '../testPlans';
import { layoutOf } from '../testLayout';
import PlanPage from './PlanPage';

const shown = vi.hoisted(() => ({ graph: null, board: null, panel: null, retrospective: null, addTask: null }));

vi.mock('../api/plannerApi', () => ({
  getPlan: vi.fn(),
  renamePlan: vi.fn(),
  archivePlan: vi.fn(),
  unarchivePlan: vi.fn(),
  removePlan: vi.fn(),
  saveAsTemplate: vi.fn(),
  addTask: vi.fn(),
  updateTask: vi.fn(),
  setStatus: vi.fn(),
  removeTask: vi.fn(),
  addDependency: vi.fn(),
  removeDependency: vi.fn(),
}));

vi.mock('../graph/PlanGraph', () => ({
  default: (props) => {
    shown.graph = props;
    return <div data-testid="plan-graph" />;
  },
}));

vi.mock('../board/PlanBoard', () => ({
  default: (props) => {
    shown.board = props;
    return <div data-testid="plan-board" />;
  },
}));

vi.mock('../panel/TaskPanel', () => ({
  default: (props) => {
    shown.panel = props;
    return <div data-testid="task-panel">{`${props.task.name} | ${props.refusal ?? ''}`}</div>;
  },
}));

vi.mock('../retrospective/Retrospective', () => ({
  default: (props) => {
    shown.retrospective = props;
    return <div data-testid="retrospective">{props.plan.name}</div>;
  },
}));

vi.mock('../graph/AddTaskDialog', () => ({
  default: (props) => {
    shown.addTask = props;
    return <div data-testid="add-task">{props.request ? JSON.stringify(props.request) : 'closed'}</div>;
  },
}));

const RENAMED = { ...CAR_PLAN, name: 'Buy a red car' };

let handlers;

function openPage({ planId = CAR_PLAN.id, tab = 'plan' } = {}) {
  const page = (props) => (
    <ColorModeProvider>
      <NotificationsProvider>
        <PlanPage planId={props.planId} tab={props.tab} onTab={handlers.onTab} onHome={handlers.onHome}
                  onSettings={handlers.onSettings} />
      </NotificationsProvider>
    </ColorModeProvider>
  );
  const view = render(page({ planId, tab }));
  return { ...view, rerenderWith: (props) => view.rerender(page({ planId, tab, ...props })) };
}

async function openLoaded(options) {
  const view = openPage(options);
  await screen.findByRole('heading', { name: 'Buy a car' });
  return view;
}

async function pickFromMore(user, item) {
  await user.click(screen.getByRole('button', { name: 'More' }));
  await user.click(await screen.findByRole('menuitem', { name: item }));
}

function notification() {
  return screen.findByRole('alert');
}

beforeEach(() => {
  handlers = { onTab: vi.fn(), onHome: vi.fn(), onSettings: vi.fn() };
  shown.graph = null;
  shown.board = null;
  shown.panel = null;
  shown.retrospective = null;
  shown.addTask = null;
  window.localStorage.clear();
  document.title = '';
  api.getPlan.mockResolvedValue(answered(CAR_PLAN));
});

describe('PlanPage', () => {
  test('planPage_loading_showsAProgressBar', () => {
    api.getPlan.mockReturnValue(new Promise(() => {}));

    openPage();

    expect(api.getPlan).toHaveBeenCalledWith('plan_car');
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'More' })).not.toBeInTheDocument();
  });

  test('planPage_loaded_isLaidOutAsBefore', async () => {
    const { container } = await openLoaded();

    expect(layoutOf(container)).toMatchSnapshot();
  });

  test('planPage_loaded_namesThePlanInTheTitle', async () => {
    await openLoaded();

    expect(document.title).toBe('Buy a car - Tasks planner');
    expect(screen.getByText('home/car')).toBeInTheDocument();
    expect(screen.queryByText('Done')).not.toBeInTheDocument();
    expect(screen.queryByText('Archived')).not.toBeInTheDocument();
  });

  test('planPage_completeAndArchived_saysSoBesideTheName', async () => {
    api.getPlan.mockResolvedValue(answered({ ...CAR_PLAN, archived: true, summary: { ...CAR_PLAN.summary, complete: true } }));

    openPage();

    const heading = await screen.findByRole('heading', { name: 'Buy a car Done Archived' });
    expect(within(heading).getByText('Done')).toBeInTheDocument();
    expect(within(heading).getByText('Archived')).toBeInTheDocument();
  });

  test('planPage_loadRefused_saysWhyAndLeadsHome', async () => {
    const user = userEvent.setup();
    api.getPlan.mockResolvedValue(refused(['No plan plan_car.', 'Gone.'], 404));

    openPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('No plan plan_car. Gone.');
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to the plans' }));
    expect(handlers.onHome).toHaveBeenCalled();
  });

  test('planPage_planChangedWhileLoading_showsOnlyTheNewPlan', async () => {
    let answerOld;
    api.getPlan.mockReturnValueOnce(new Promise((resolve) => { answerOld = resolve; }));
    api.getPlan.mockResolvedValueOnce(answered(RENAMED));
    const { rerenderWith } = openPage({ planId: 'plan_old' });

    rerenderWith({ planId: 'plan_car' });
    await screen.findByRole('heading', { name: 'Buy a red car' });
    await act(async () => answerOld(answered(CAR_PLAN)));

    expect(screen.getByRole('heading', { name: 'Buy a red car' })).toBeInTheDocument();
    expect(document.title).toBe('Buy a red car - Tasks planner');
  });

  test('planPage_tabs_switchThroughOnTab', async () => {
    const user = userEvent.setup();
    await openLoaded();

    expect(screen.getByRole('tab', { name: 'Plan' })).toHaveAttribute('aria-selected', 'true');
    await user.click(screen.getByRole('tab', { name: 'Retrospective' }));

    expect(handlers.onTab).toHaveBeenCalledWith('retrospective');
  });

  test('planPage_retrospectiveTab_showsTheRetrospective', async () => {
    await openLoaded({ tab: 'retrospective' });

    expect(screen.getByTestId('retrospective')).toHaveTextContent('Buy a car');
    expect(screen.queryByTestId('plan-graph')).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Retrospective' })).toHaveAttribute('aria-selected', 'true');
  });

  test('planPage_boardTab_showsTheBoardAndThePickedTasksPanel', async () => {
    await openLoaded({ tab: 'board' });

    expect(shown.board.plan).toEqual(CAR_PLAN);
    expect(screen.queryByTestId('plan-graph')).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Board' })).toHaveAttribute('aria-selected', 'true');

    act(() => shown.board.onSelect('t_research'));

    expect(screen.getByTestId('task-panel')).toHaveTextContent('Research |');
    expect(shown.board.selectedId).toBe('t_research');
  });

  test('planPage_otherTasksMoveRefused_saysWhyInTheCornerNotThePanel', async () => {
    api.setStatus.mockResolvedValue(refused(["'Research' can't be reopened."], 409));
    await openLoaded({ tab: 'board' });
    act(() => shown.board.onSelect('t_money'));

    await act(async () => shown.board.onSetStatus('t_research', { status: 'todo' }));

    expect(await notification()).toHaveTextContent("'Research' can't be reopened.");
    expect(screen.getByTestId('task-panel')).toHaveTextContent(/^Save money \|$/);
  });

  test('planPage_planTab_drawsTheGraphWithNothingPicked', async () => {
    await openLoaded();

    expect(shown.graph.plan).toEqual(CAR_PLAN);
    expect(shown.graph.selectedId).toBeNull();
    expect(screen.queryByTestId('task-panel')).not.toBeInTheDocument();
    expect(screen.queryByTestId('retrospective')).not.toBeInTheDocument();
  });

  test('planPage_taskPicked_opensItsPanel', async () => {
    await openLoaded();

    act(() => shown.graph.onSelect('t_research'));

    expect(screen.getByTestId('task-panel')).toHaveTextContent('Research |');
    expect(shown.graph.selectedId).toBe('t_research');
    expect(shown.panel.plan).toEqual(CAR_PLAN);
  });

  test('planPage_panelClosed_picksNothing', async () => {
    await openLoaded();
    act(() => shown.graph.onSelect('t_research'));

    act(() => shown.panel.onClose());

    expect(screen.queryByTestId('task-panel')).not.toBeInTheDocument();
  });

  test('planPage_pickedTaskGone_closesThePanel', async () => {
    await openLoaded();

    act(() => shown.graph.onSelect('t_unknown'));

    expect(screen.queryByTestId('task-panel')).not.toBeInTheDocument();
  });

  test('planPage_changeAnswered_drawsTheNewPlan', async () => {
    api.updateTask.mockResolvedValue(answered(RENAMED));
    await openLoaded();
    act(() => shown.graph.onSelect('t_research'));

    await act(async () => shown.panel.actions.update('t_research', { notes: 'x' }));

    expect(api.updateTask).toHaveBeenCalledWith('plan_car', 't_research', { notes: 'x' });
    expect(screen.getByRole('heading', { name: 'Buy a red car' })).toBeInTheDocument();
  });

  test('planPage_changeRefusedWithAPanel_saysWhyInThePanel', async () => {
    api.setStatus.mockResolvedValue(refused(['Waits on Research.', 'Try later.'], 409));
    api.updateTask.mockResolvedValue(answered(CAR_PLAN));
    await openLoaded();
    act(() => shown.graph.onSelect('t_research'));

    await act(async () => shown.panel.actions.setStatus('t_research', { status: 'done' }));

    expect(api.setStatus).toHaveBeenCalledWith('plan_car', 't_research', { status: 'done' });
    expect(screen.getByTestId('task-panel')).toHaveTextContent('Research | Waits on Research. Try later.');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await act(async () => shown.panel.actions.update('t_research', { notes: 'x' }));

    expect(screen.getByTestId('task-panel')).toHaveTextContent(/^Research \|$/);
  });

  test('planPage_refusalDismissed_clearsIt', async () => {
    api.setStatus.mockResolvedValue(refused(['No.'], 409));
    await openLoaded();
    act(() => shown.graph.onSelect('t_research'));
    await act(async () => shown.panel.actions.setStatus('t_research', { status: 'done' }));

    act(() => shown.panel.onDismissRefusal());

    expect(screen.getByTestId('task-panel')).toHaveTextContent(/^Research \|$/);
  });

  test('planPage_otherTaskPicked_clearsTheRefusal', async () => {
    api.setStatus.mockResolvedValue(refused(['No.'], 409));
    await openLoaded();
    act(() => shown.graph.onSelect('t_research'));
    await act(async () => shown.panel.actions.setStatus('t_research', { status: 'done' }));

    act(() => shown.panel.onSelect('t_money'));

    expect(screen.getByTestId('task-panel')).toHaveTextContent(/^Save money \|$/);
  });

  test('planPage_changeRefusedWithNoPanel_saysWhyInTheCorner', async () => {
    api.addDependency.mockResolvedValue(refused(['That closes a loop.', 'Pick another.'], 409));
    await openLoaded();

    await act(async () => shown.graph.onLink('t_research', 't_goal'));

    expect(api.addDependency).toHaveBeenCalledWith('plan_car', 't_research', 't_goal');
    const alert = await notification();
    expect(alert).toHaveTextContent('That closes a loop. Pick another.');
    expect(alert).toHaveClass('MuiAlert-colorWarning');
  });

  test('planPage_unlink_removesTheDependency', async () => {
    api.removeDependency.mockResolvedValue(answered(CAR_PLAN));
    await openLoaded();

    await act(async () => shown.graph.onUnlink('t_goal', 't_drive'));

    expect(api.removeDependency).toHaveBeenCalledWith('plan_car', 't_goal', 't_drive');
  });

  test('planPage_taskRemoved_closesThePanel', async () => {
    api.removeTask.mockResolvedValue(answered(CAR_PLAN));
    await openLoaded();
    act(() => shown.graph.onSelect('t_research'));

    await act(async () => shown.panel.actions.remove('t_research'));

    expect(api.removeTask).toHaveBeenCalledWith('plan_car', 't_research');
    expect(screen.queryByTestId('task-panel')).not.toBeInTheDocument();
  });

  test('planPage_taskRemoveRefused_keepsThePanel', async () => {
    api.removeTask.mockResolvedValue(refused(['No.'], 409));
    await openLoaded();
    act(() => shown.graph.onSelect('t_research'));

    await act(async () => shown.panel.actions.remove('t_research'));

    expect(screen.getByTestId('task-panel')).toHaveTextContent('Research | No.');
  });

  test('planPage_addTaskAsked_opensTheDialogWithTheRequest', async () => {
    await openLoaded();
    expect(screen.getByTestId('add-task')).toHaveTextContent('closed');

    act(() => shown.graph.onAddTask({ kind: 'goal' }));

    expect(screen.getByTestId('add-task')).toHaveTextContent('{"kind":"goal"}');
    expect(shown.addTask.plan).toEqual(CAR_PLAN);

    act(() => shown.addTask.onClose());

    expect(screen.getByTestId('add-task')).toHaveTextContent('closed');
  });

  test('planPage_addTaskFromThePanel_opensTheDialog', async () => {
    await openLoaded();
    act(() => shown.graph.onSelect('t_research'));

    act(() => shown.panel.actions.addTask({ kind: 'task', after: ['t_research'] }));

    expect(screen.getByTestId('add-task')).toHaveTextContent('{"kind":"task","after":["t_research"]}');
  });

  test('planPage_taskAdded_picksTheNewTask', async () => {
    const added = { ...RESEARCH, id: 't_new', name: 'Get a loan' };
    const withNew = { ...CAR_PLAN, tasks: [...CAR_PLAN.tasks, added] };
    api.addTask.mockResolvedValue(answered(withNew, 201));
    await openLoaded();

    let result;
    await act(async () => { result = await shown.addTask.onAdd({ name: 'Get a loan', kind: 'task' }); });

    expect(api.addTask).toHaveBeenCalledWith('plan_car', { name: 'Get a loan', kind: 'task' });
    expect(result).toEqual(answered(withNew, 201));
    expect(screen.getByTestId('task-panel')).toHaveTextContent('Get a loan |');
  });

  test('planPage_taskAddedWithNothingNew_picksNothing', async () => {
    api.addTask.mockResolvedValue(answered(CAR_PLAN, 201));
    await openLoaded();

    await act(async () => shown.addTask.onAdd({ name: 'Again' }));

    expect(screen.queryByTestId('task-panel')).not.toBeInTheDocument();
  });

  test('planPage_taskAddRefused_answersTheRefusal', async () => {
    api.addTask.mockResolvedValue(refused(['Name it.']));
    await openLoaded();

    let result;
    await act(async () => { result = await shown.addTask.onAdd({ name: '' }); });

    expect(result).toEqual(refused(['Name it.']));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('planPage_more_offersTheMenu', async () => {
    const user = userEvent.setup();
    await openLoaded();

    await user.click(screen.getByRole('button', { name: 'More' }));

    const items = (await screen.findAllByRole('menuitem')).map((item) => item.textContent);
    expect(items).toEqual(['Rename plan', 'Save as template', 'Archive plan', 'Remove plan']);
  });

  test('planPage_archivedPlan_offersUnarchive', async () => {
    const user = userEvent.setup();
    api.getPlan.mockResolvedValue(answered({ ...CAR_PLAN, archived: true }));
    openPage();
    await screen.findByText('Archived');

    await user.click(screen.getByRole('button', { name: 'More' }));

    expect(await screen.findByRole('menuitem', { name: 'Unarchive plan' })).toBeInTheDocument();
  });

  test('planPage_archived_saysWhereItIsAndGoesHome', async () => {
    const user = userEvent.setup();
    api.archivePlan.mockResolvedValue(answered({ ...CAR_PLAN, archived: true }));
    await openLoaded();

    await pickFromMore(user, 'Archive plan');

    expect(api.archivePlan).toHaveBeenCalledWith('plan_car');
    expect(await notification()).toHaveTextContent("Archived 'Buy a car'. It is under Archived on the plans page.");
    expect(handlers.onHome).toHaveBeenCalled();
  });

  test('planPage_unarchived_saysItIsBack', async () => {
    const user = userEvent.setup();
    api.getPlan.mockResolvedValue(answered({ ...CAR_PLAN, archived: true }));
    api.unarchivePlan.mockResolvedValue(answered(CAR_PLAN));
    openPage();
    await screen.findByText('Archived');

    await pickFromMore(user, 'Unarchive plan');

    expect(api.unarchivePlan).toHaveBeenCalledWith('plan_car');
    expect(await notification()).toHaveTextContent("'Buy a car' is back among the plans.");
    expect(screen.queryByText('Archived')).not.toBeInTheDocument();
    expect(handlers.onHome).not.toHaveBeenCalled();
  });

  test('planPage_archiveRefused_saysWhy', async () => {
    const user = userEvent.setup();
    api.archivePlan.mockResolvedValue(refused(['Busy.', 'Later.'], 503));
    await openLoaded();

    await pickFromMore(user, 'Archive plan');

    const alert = await notification();
    expect(alert).toHaveTextContent('Busy. Later.');
    expect(alert).toHaveClass('MuiAlert-colorError');
    expect(handlers.onHome).not.toHaveBeenCalled();
  });

  test('planPage_unarchiveRefused_saysWhyAndStaysArchived', async () => {
    const user = userEvent.setup();
    api.getPlan.mockResolvedValue(answered({ ...CAR_PLAN, archived: true }));
    api.unarchivePlan.mockResolvedValue(refused(['Busy.', 'Later.'], 503));
    openPage();
    await screen.findByText('Archived');

    await pickFromMore(user, 'Unarchive plan');

    const alert = await notification();
    expect(alert).toHaveTextContent('Busy. Later.');
    expect(alert).toHaveClass('MuiAlert-colorError');
    expect(screen.getByText('Archived')).toBeInTheDocument();
    expect(handlers.onHome).not.toHaveBeenCalled();
  });

  test('planPage_rename_renamesAndRetitles', async () => {
    const user = userEvent.setup();
    api.renamePlan.mockResolvedValue(answered(RENAMED));
    await openLoaded();

    await pickFromMore(user, 'Rename plan');
    const dialog = await screen.findByRole('dialog', { name: 'Rename the plan' });
    const name = within(dialog).getByRole('textbox', { name: 'Plan' });
    expect(name).toHaveValue('Buy a car');
    await user.clear(name);
    await user.type(name, ' Buy a red car ');
    await user.click(within(dialog).getByRole('button', { name: 'Rename' }));

    expect(api.renamePlan).toHaveBeenCalledWith('plan_car', 'Buy a red car');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('heading', { name: 'Buy a red car' })).toBeInTheDocument();
    expect(document.title).toBe('Buy a red car - Tasks planner');
  });

  test('planPage_renameRefused_keepsTheTitle', async () => {
    const user = userEvent.setup();
    api.renamePlan.mockResolvedValue(refused(['Too long.']));
    await openLoaded();

    await pickFromMore(user, 'Rename plan');
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Rename' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Too long.');
    expect(document.title).toBe('Buy a car - Tasks planner');
  });

  test('planPage_saveAsTemplate_savesAndSaysSo', async () => {
    const user = userEvent.setup();
    api.saveAsTemplate.mockResolvedValue(answered({ id: 'tpl_1', name: 'Car template' }, 201));
    await openLoaded();

    await pickFromMore(user, 'Save as template');
    const dialog = await screen.findByRole('dialog', { name: 'Save as template' });
    expect(dialog).toHaveTextContent('Keeps the goals and tasks, how they depend on each other, owners, features and '
      + "notes. Every task starts as to do, and deadlines are kept as days before the plan's last one.");
    const name = within(dialog).getByRole('textbox', { name: 'Template' });
    expect(name).toHaveValue('Buy a car');
    await user.clear(name);
    await user.type(name, 'Car template');
    await user.click(within(dialog).getByRole('button', { name: 'Save template' }));

    expect(api.saveAsTemplate).toHaveBeenCalledWith('plan_car', 'Car template');
    expect(await screen.findByText("Saved the template 'Car template'.")).toBeInTheDocument();
  });

  test('planPage_remove_asksThenRemovesAndGoesHome', async () => {
    const user = userEvent.setup();
    api.removePlan.mockResolvedValue(answered(null, 204));
    await openLoaded();

    await pickFromMore(user, 'Remove plan');
    const dialog = await screen.findByRole('dialog', { name: "Remove 'Buy a car'?" });
    expect(dialog).toHaveTextContent("Removes the plan's file from 'home/car'. The folder and every other file in it "
      + 'stay where they are.');
    await user.click(within(dialog).getByRole('button', { name: 'Remove plan' }));

    expect(api.removePlan).toHaveBeenCalledWith('plan_car');
    expect(await screen.findByText("Removed 'Buy a car'. Its folder and the other files in it are still there."))
      .toBeInTheDocument();
    expect(handlers.onHome).toHaveBeenCalled();
  });

  test('planPage_removeRefused_saysWhyAndStays', async () => {
    const user = userEvent.setup();
    api.removePlan.mockResolvedValue(refused(['Locked.']));
    await openLoaded();

    await pickFromMore(user, 'Remove plan');
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove plan' }));

    const alert = await notification();
    expect(alert).toHaveTextContent('Locked.');
    expect(alert).toHaveClass('MuiAlert-colorError');
    expect(handlers.onHome).not.toHaveBeenCalled();
  });

  test('planPage_removeCancelled_removesNothing', async () => {
    const user = userEvent.setup();
    await openLoaded();

    await pickFromMore(user, 'Remove plan');
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.removePlan).not.toHaveBeenCalled();
  });

  test('planPage_barButtons_goHomeAndToSettings', async () => {
    const user = userEvent.setup();
    await openLoaded();

    await user.click(screen.getByRole('link', { name: 'Tasks planner' }));
    await user.click(screen.getByRole('button', { name: 'Settings' }));

    expect(handlers.onHome).toHaveBeenCalled();
    expect(handlers.onSettings).toHaveBeenCalled();
  });
});
