import { beforeEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '@mui/material/styles';
import * as api from '../api/plannerApi';
import { createAppTheme } from '../theme/appTheme';
import { CAR_PLAN, answered, refused } from '../testPlans';
import { layoutOf } from '../testLayout';
import NewPlanDialog from './NewPlanDialog';

const picker = vi.hoisted(() => ({ onPicked: null }));

vi.mock('../api/plannerApi', () => ({ createPlan: vi.fn(), addTask: vi.fn() }));

vi.mock('./FolderPicker', () => ({
  default: ({ onPicked }) => {
    picker.onPicked = onPicked;
    return <div data-testid="folder-picker" />;
  },
}));

const CAR_FOLDER = { path: 'home/car', name: 'car', parent: 'home', canHoldPlan: true, directories: [] };

const CAR_TEMPLATE = {
  id: 'tpl_car', name: 'Car template', createdOn: '2026-12-01', fromPlan: 'Buy a car',
  goals: ['Own a car'], tasks: 5, hasDeadlines: true,
};

const TRIP_TEMPLATE = {
  id: 'tpl_trip', name: 'Trip', createdOn: '2026-12-02', fromPlan: 'Old trip',
  goals: ['Go', 'Come back'], tasks: 1, hasDeadlines: false,
};

const TEMPLATES = [CAR_TEMPLATE, TRIP_TEMPLATE];

let handlers;

function dialogWith({ open = true, templates = TEMPLATES, initialTemplateId } = {}) {
  return (
    <ThemeProvider theme={createAppTheme('light')}>
      <NewPlanDialog open={open} templates={templates} initialTemplateId={initialTemplateId}
                     onClose={handlers.onClose} onCreated={handlers.onCreated} />
    </ThemeProvider>
  );
}

function openDialog(options) {
  const view = render(dialogWith(options));
  return { ...view, rerenderWith: (next) => view.rerender(dialogWith(next)) };
}

function button(name) {
  return screen.getByRole('button', { name });
}

async function pickTheCarFolder(user) {
  act(() => picker.onPicked(CAR_FOLDER));
  await user.click(button('Next'));
}

function stepLabels() {
  return [...document.querySelectorAll('.MuiStepLabel-root')].map((label) => ({
    text: label.textContent,
    active: label.querySelector('.Mui-active') !== null,
    completed: label.querySelector('.Mui-completed') !== null,
    disabled: label.classList.contains('Mui-disabled'),
  }));
}

beforeEach(() => {
  handlers = { onClose: vi.fn(), onCreated: vi.fn() };
  picker.onPicked = null;
  api.createPlan.mockResolvedValue(answered({ ...CAR_PLAN, tasks: [] }, 201));
  api.addTask.mockImplementation(async (planId, body) => answered({ ...CAR_PLAN, name: body.name }, 201));
});

describe('NewPlanDialog', () => {
  test('newPlanDialog_firstStep_isLaidOutAsBefore', () => {
    openDialog();

    expect(layoutOf(screen.getByRole('dialog'))).toMatchSnapshot();
  });

  test('newPlanDialog_goalsStep_isLaidOutAsBefore', async () => {
    const user = userEvent.setup();
    openDialog();
    await pickTheCarFolder(user);

    expect(layoutOf(screen.getByRole('dialog'))).toMatchSnapshot();
  });

  test('newPlanDialog_templateStep_isLaidOutAsBefore', async () => {
    const user = userEvent.setup();
    openDialog({ initialTemplateId: 'tpl_car' });
    await pickTheCarFolder(user);

    expect(layoutOf(screen.getByRole('dialog'))).toMatchSnapshot();
  });

  test('newPlanDialog_tasksStep_isLaidOutAsBefore', async () => {
    const user = userEvent.setup();
    openDialog();
    await pickTheCarFolder(user);
    await user.type(screen.getByLabelText('Goal 1'), 'Own a car');
    await user.click(button('Next'));

    expect(layoutOf(screen.getByRole('dialog'))).toMatchSnapshot();
  });

  test('newPlanDialog_closed_showsNothing', () => {
    openDialog({ open: false });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('newPlanDialog_opened_startsAtTheFolder', () => {
    openDialog();

    expect(screen.getByRole('dialog', { name: 'New plan' })).toBeInTheDocument();
    expect(screen.getByTestId('folder-picker')).toBeInTheDocument();
    expect(stepLabels()).toEqual([
      { text: '1Working directory', active: true, completed: false, disabled: false },
      { text: '2Goals', active: false, completed: false, disabled: false },
      { text: '3Tasks', active: false, completed: false, disabled: false },
    ]);
    expect(button('Next')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();
  });

  test('newPlanDialog_folderPickedThenUnpicked_cannotGoOn', () => {
    openDialog();

    act(() => picker.onPicked(CAR_FOLDER));
    expect(button('Next')).toBeEnabled();
    act(() => picker.onPicked(null));

    expect(button('Next')).toBeDisabled();
  });

  test('newPlanDialog_folderPicked_namesThePlanAfterIt', async () => {
    const user = userEvent.setup();
    openDialog();

    await pickTheCarFolder(user);

    expect(screen.getByRole('textbox', { name: 'Plan' })).toHaveValue('car');
    expect(screen.getByRole('textbox', { name: 'Plan' })).toHaveAttribute('maxlength', '200');
    expect(stepLabels()[0]).toEqual({ text: 'Working directory', active: false, completed: true, disabled: false });
  });

  test('newPlanDialog_nameTypedThenAnotherFolder_keepsTheName', async () => {
    const user = userEvent.setup();
    openDialog();
    await pickTheCarFolder(user);
    const name = screen.getByRole('textbox', { name: 'Plan' });
    await user.clear(name);
    await user.type(name, 'Buy a car');

    await user.click(button('Back'));
    act(() => picker.onPicked({ ...CAR_FOLDER, path: 'home/van', name: 'van' }));
    await user.click(button('Next'));

    expect(screen.getByRole('textbox', { name: 'Plan' })).toHaveValue('Buy a car');
  });

  test('newPlanDialog_blank_needsANameAndAGoal', async () => {
    const user = userEvent.setup();
    openDialog();
    await pickTheCarFolder(user);

    expect(screen.getByText("The plan's definition of done: one goal, or several.")).toBeInTheDocument();
    expect(screen.getByLabelText('Goal 1')).toHaveAttribute('placeholder', 'What done looks like');
    expect(button('Next')).toBeDisabled();
    await user.type(screen.getByLabelText('Goal 1'), '   ');
    expect(button('Next')).toBeDisabled();
    await user.type(screen.getByLabelText('Goal 1'), 'Own a car');
    expect(button('Next')).toBeEnabled();
    await user.clear(screen.getByRole('textbox', { name: 'Plan' }));

    expect(button('Next')).toBeDisabled();
  });

  test('newPlanDialog_enterInTheLastGoal_addsAnother', async () => {
    const user = userEvent.setup();
    openDialog();
    await pickTheCarFolder(user);

    await user.type(screen.getByLabelText('Goal 1'), '{Enter}');
    expect(screen.queryByLabelText('Goal 2')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Goal 1'), 'Own a car{Enter}');

    expect(screen.getByLabelText('Goal 2')).toHaveFocus();
    await user.type(screen.getByLabelText('Goal 2'), 'Insure it');
    await user.click(screen.getByLabelText('Goal 1'));
    await user.keyboard('{Enter}');
    expect(screen.queryByLabelText('Goal 3')).not.toBeInTheDocument();
  });

  test('newPlanDialog_anotherGoalAndRemove_editTheList', async () => {
    const user = userEvent.setup();
    openDialog();
    await pickTheCarFolder(user);

    expect(button('Remove goal 1')).toBeDisabled();
    await user.type(screen.getByLabelText('Goal 1'), 'First');
    await user.click(button('Another goal'));
    await user.type(screen.getByLabelText('Goal 2'), 'Second');
    await user.click(button('Remove goal 1'));

    expect(screen.getByLabelText('Goal 1')).toHaveValue('Second');
    expect(screen.queryByLabelText('Goal 2')).not.toBeInTheDocument();
  });

  test('newPlanDialog_blankPlan_makesItThenItsTasks', async () => {
    const user = userEvent.setup();
    openDialog();
    await pickTheCarFolder(user);
    const name = screen.getByRole('textbox', { name: 'Plan' });
    await user.clear(name);
    await user.type(name, '  Buy a car ');
    await user.type(screen.getByLabelText('Goal 1'), ' Own a car {Enter}');
    await user.type(screen.getByLabelText('Goal 2'), '  ');
    await user.click(button('Another goal'));
    await user.type(screen.getByLabelText('Goal 3'), 'Insure it');
    await user.click(button('Next'));

    expect(screen.getByText('The tasks that lead to the goals - as many as come to mind, more can be added later. '
      + 'On the graph, drag from one circle onto another to say what depends on what.')).toBeInTheDocument();
    expect(screen.getByLabelText('Task 1')).toHaveAttribute('placeholder', 'What has to be done');
    expect(button('Make the plan')).toBeEnabled();
    await user.type(screen.getByLabelText('Task 1'), ' Research {Enter}');
    await user.type(screen.getByLabelText('Task 2'), 'Save money{Enter}');
    await user.click(button('Make the plan'));

    expect(api.createPlan).toHaveBeenCalledWith({ name: 'Buy a car', directory: 'home/car', goals: ['Own a car', 'Insure it'] });
    expect(api.addTask.mock.calls).toEqual([['plan_car', { name: 'Research' }], ['plan_car', { name: 'Save money' }]]);
    await waitFor(() => expect(handlers.onCreated).toHaveBeenCalledWith({ ...CAR_PLAN, name: 'Save money' }));
  });

  test('newPlanDialog_noTasks_answersThePlanAsMade', async () => {
    const user = userEvent.setup();
    openDialog();
    await pickTheCarFolder(user);
    await user.type(screen.getByLabelText('Goal 1'), 'Own a car');
    await user.click(button('Next'));

    await user.click(button('Make the plan'));

    expect(api.addTask).not.toHaveBeenCalled();
    await waitFor(() => expect(handlers.onCreated).toHaveBeenCalledWith({ ...CAR_PLAN, tasks: [] }));
  });

  test('newPlanDialog_aTaskRefused_stillOpensThePlanAsMadeSoFar', async () => {
    const user = userEvent.setup();
    api.addTask
      .mockResolvedValueOnce(answered({ ...CAR_PLAN, name: 'after one' }, 201))
      .mockResolvedValueOnce(refused(['Too long.']));
    openDialog();
    await pickTheCarFolder(user);
    await user.type(screen.getByLabelText('Goal 1'), 'Own a car');
    await user.click(button('Next'));
    await user.type(screen.getByLabelText('Task 1'), 'One{Enter}');
    await user.type(screen.getByLabelText('Task 2'), 'Two{Enter}');
    await user.type(screen.getByLabelText('Task 3'), 'Three');

    await user.click(button('Make the plan'));

    await waitFor(() => expect(handlers.onCreated).toHaveBeenCalledWith({ ...CAR_PLAN, name: 'after one' }));
    expect(api.addTask).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('newPlanDialog_makingRefused_saysWhyAndStays', async () => {
    const user = userEvent.setup();
    api.createPlan.mockResolvedValue(refused(['That folder holds a plan.', 'Pick another.']));
    openDialog();
    await pickTheCarFolder(user);
    await user.type(screen.getByLabelText('Goal 1'), 'Own a car');
    await user.click(button('Next'));

    await user.click(button('Make the plan'));

    expect(await screen.findByRole('alert')).toHaveTextContent('That folder holds a plan. Pick another.');
    expect(handlers.onCreated).not.toHaveBeenCalled();
    expect(button('Make the plan')).toBeEnabled();
  });

  test('newPlanDialog_making_holdsTheButtons', async () => {
    const user = userEvent.setup();
    let answer;
    api.createPlan.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    openDialog();
    await pickTheCarFolder(user);
    await user.type(screen.getByLabelText('Goal 1'), 'Own a car');
    await user.click(button('Next'));

    await user.click(button('Make the plan'));

    expect(button('Making it…')).toBeDisabled();
    expect(button('Cancel')).toBeDisabled();
    expect(button('Back')).toBeDisabled();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(handlers.onClose).not.toHaveBeenCalled();
    await act(async () => answer(answered(CAR_PLAN, 201)));
  });

  test('newPlanDialog_fromATemplate_skipsTheTasksStep', async () => {
    const user = userEvent.setup();
    openDialog();
    await pickTheCarFolder(user);

    await user.click(button('From a template'));

    expect(stepLabels()[2]).toEqual({ text: '3Tasksfrom the template', active: false, completed: false, disabled: true });
    expect(screen.queryByLabelText('Goal 1')).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Template' })).toHaveTextContent('Car template - 1 goal, 5 tasks');
    expect(screen.getByText("The plan's last deadline: every other one is placed as many days before it as in the "
      + 'template.')).toBeInTheDocument();
    expect(button('Make the plan')).toBeDisabled();
  });

  test('newPlanDialog_templateWithDeadlines_needsTheEndDate', async () => {
    const user = userEvent.setup();
    openDialog({ initialTemplateId: 'tpl_car' });
    await pickTheCarFolder(user);

    fireEvent.change(screen.getByLabelText(/^Done by/), { target: { value: '2027-03-01' } });
    await user.click(button('Make the plan'));

    expect(api.createPlan).toHaveBeenCalledWith({ name: 'car', directory: 'home/car', templateId: 'tpl_car', endDate: '2027-03-01' });
    expect(api.addTask).not.toHaveBeenCalled();
    await waitFor(() => expect(handlers.onCreated).toHaveBeenCalled());
  });

  test('newPlanDialog_templateWithNoDeadlines_sendsNoEndDate', async () => {
    const user = userEvent.setup();
    openDialog({ initialTemplateId: 'tpl_trip' });
    await pickTheCarFolder(user);

    expect(screen.queryByLabelText(/^Done by/)).not.toBeInTheDocument();
    await user.click(button('Make the plan'));

    expect(api.createPlan).toHaveBeenCalledWith({ name: 'car', directory: 'home/car', templateId: 'tpl_trip', endDate: null });
  });

  test('newPlanDialog_templatePicked_changesTheTemplate', async () => {
    const user = userEvent.setup();
    openDialog({ initialTemplateId: 'tpl_car' });
    await pickTheCarFolder(user);

    await user.click(screen.getByRole('combobox', { name: 'Template' }));
    const options = (await screen.findAllByRole('option')).map((option) => option.textContent);
    expect(options).toEqual(['Car template - 1 goal, 5 tasks', 'Trip - 2 goals, 1 task']);
    await user.click(screen.getByRole('option', { name: 'Trip - 2 goals, 1 task' }));

    expect(screen.queryByLabelText(/^Done by/)).not.toBeInTheDocument();
    expect(button('Make the plan')).toBeEnabled();
  });

  test('newPlanDialog_noTemplates_cannotStartFromOne', async () => {
    const user = userEvent.setup();
    openDialog({ templates: [] });
    await pickTheCarFolder(user);

    expect(button('From a template')).toBeDisabled();
    expect(button('Start blank')).toHaveAttribute('aria-pressed', 'true');
  });

  test('newPlanDialog_sameSourceClickedAgain_staysOnIt', async () => {
    const user = userEvent.setup();
    openDialog();
    await pickTheCarFolder(user);

    await user.click(button('Start blank'));

    expect(button('Start blank')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Goal 1')).toBeInTheDocument();
  });

  test('newPlanDialog_reopened_startsAgainFromTheFolder', async () => {
    const user = userEvent.setup();
    const { rerenderWith } = openDialog();
    await pickTheCarFolder(user);
    await user.type(screen.getByLabelText('Goal 1'), 'Own a car');

    rerenderWith({ open: false });
    rerenderWith({ open: true, initialTemplateId: 'tpl_trip' });

    expect(screen.getByTestId('folder-picker')).toBeInTheDocument();
    expect(button('Next')).toBeDisabled();
    act(() => picker.onPicked(CAR_FOLDER));
    await user.click(button('Next'));
    expect(button('From a template')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('combobox', { name: 'Template' })).toHaveTextContent('Trip - 2 goals, 1 task');
  });

  test('newPlanDialog_templatesChangedWhileOpen_keepsWhatWasTyped', async () => {
    const user = userEvent.setup();
    const { rerenderWith } = openDialog();
    await pickTheCarFolder(user);
    await user.type(screen.getByLabelText('Goal 1'), 'Own a car');

    rerenderWith({ templates: [TRIP_TEMPLATE] });

    expect(screen.getByLabelText('Goal 1')).toHaveValue('Own a car');
  });

  test('newPlanDialog_cancel_closesIt', async () => {
    const user = userEvent.setup();
    openDialog();

    await user.click(button('Cancel'));

    expect(handlers.onClose).toHaveBeenCalled();
  });

  test('newPlanDialog_back_goesToTheStepBefore', async () => {
    const user = userEvent.setup();
    openDialog();
    await pickTheCarFolder(user);
    await user.type(screen.getByLabelText('Goal 1'), 'Own a car');
    await user.click(button('Next'));

    await user.click(button('Back'));

    expect(within(screen.getByRole('dialog')).getByLabelText('Goal 1')).toHaveValue('Own a car');
  });
});
