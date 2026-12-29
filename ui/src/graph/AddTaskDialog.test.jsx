import { beforeEach, describe, expect, test, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '@mui/material/styles';
import { createAppTheme } from '../theme/appTheme';
import { CAR_PLAN, answered, refused } from '../testPlans';
import { layoutOf } from '../testLayout';
import AddTaskDialog from './AddTaskDialog';

let handlers;

function dialogWith(request, plan = CAR_PLAN) {
  return (
    <ThemeProvider theme={createAppTheme('light')}>
      <AddTaskDialog request={request} plan={plan} onClose={handlers.onClose} onAdd={handlers.onAdd} />
    </ThemeProvider>
  );
}

function openDialog(request, plan) {
  const view = render(dialogWith(request, plan));
  return { ...view, rerenderWith: (next, nextPlan) => view.rerender(dialogWith(next, nextPlan)) };
}

function pickedIn(label) {
  const field = screen.getByLabelText(label).closest('.MuiAutocomplete-root');
  return [...field.querySelectorAll('.MuiChip-label')].map((chip) => chip.textContent);
}

async function optionsOf(user, label) {
  await user.click(screen.getByLabelText(label));
  const options = (await screen.findAllByRole('option')).map((option) => option.textContent);
  await user.keyboard('{Escape}');
  return options;
}

beforeEach(() => {
  handlers = { onClose: vi.fn(), onAdd: vi.fn().mockResolvedValue(answered(CAR_PLAN, 201)) };
});

describe('AddTaskDialog', () => {
  test('addTaskDialog_task_isLaidOutAsBefore', () => {
    openDialog({ kind: 'task', after: ['t_research'], before: ['t_goal'] });

    expect(layoutOf(screen.getByRole('dialog'))).toMatchSnapshot();
  });

  test('addTaskDialog_goal_isLaidOutAsBefore', () => {
    openDialog({ kind: 'goal' });

    expect(layoutOf(screen.getByRole('dialog'))).toMatchSnapshot();
  });

  test('addTaskDialog_noRequest_showsNothing', () => {
    openDialog(null);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('addTaskDialog_task_asksForATask', () => {
    openDialog({ kind: 'task' });

    expect(screen.getByRole('dialog', { name: 'Add a task' })).toBeInTheDocument();
    const name = screen.getByRole('textbox', { name: 'Task' });
    expect(name).toHaveAttribute('placeholder', 'What has to be done');
    expect(name).toHaveAttribute('maxlength', '200');
    expect(name).toHaveFocus();
    expect(screen.getByText('The tasks it depends on')).toBeInTheDocument();
    expect(screen.getByText('The tasks and goals that depend on it')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled();
  });

  test('addTaskDialog_goal_asksForAGoalAndWhatLeadsToIt', () => {
    openDialog({ kind: 'goal' });

    expect(screen.getByRole('dialog', { name: 'Add a goal' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Goal' })).toHaveAttribute('placeholder', 'What done looks like');
    expect(screen.getByText('What it takes - the tasks that lead to this goal')).toBeInTheDocument();
    expect(screen.queryByLabelText('Comes before')).not.toBeInTheDocument();
  });

  test('addTaskDialog_request_fillsInWhereItGoes', () => {
    openDialog({ kind: 'task', after: ['t_research', 't_unknown'], before: ['t_goal'] });

    expect(pickedIn('Comes after')).toEqual(['Research']);
    expect(pickedIn('Comes before')).toEqual(['Own a car (goal)']);
  });

  test('addTaskDialog_options_offerTasksAfterAndEverythingBefore', async () => {
    const user = userEvent.setup();
    openDialog({ kind: 'task' });

    expect(await optionsOf(user, 'Comes after')).toEqual(['Research', 'Save money', 'Test drive', 'Pick a model', 'Insure it']);
    expect(await optionsOf(user, 'Comes before'))
      .toEqual(['Own a car (goal)', 'Research', 'Save money', 'Test drive', 'Pick a model', 'Insure it']);
  });

  test('addTaskDialog_added_sendsItAndCloses', async () => {
    const user = userEvent.setup();
    openDialog({ kind: 'task', before: ['t_goal'] });

    await user.type(screen.getByRole('textbox', { name: 'Task' }), '  Get a loan  ');
    await user.click(screen.getByLabelText('Comes after'));
    await user.click(await screen.findByRole('option', { name: 'Save money' }));
    await user.click(screen.getByRole('button', { name: 'Add' }));

    expect(handlers.onAdd).toHaveBeenCalledWith({ name: 'Get a loan', kind: 'task', after: ['t_money'], before: ['t_goal'] });
    await waitFor(() => expect(handlers.onClose).toHaveBeenCalled());
  });

  test('addTaskDialog_goalAdded_sendsNoneBefore', async () => {
    const user = userEvent.setup();
    openDialog({ kind: 'goal' });

    await user.type(screen.getByRole('textbox', { name: 'Goal' }), 'Sell the old car{Enter}');

    expect(handlers.onAdd).toHaveBeenCalledWith({ name: 'Sell the old car', kind: 'goal', after: [], before: [] });
  });

  test('addTaskDialog_refused_saysWhyAndStays', async () => {
    const user = userEvent.setup();
    handlers.onAdd.mockResolvedValue(refused(['That closes a loop.', 'Pick another.']));
    openDialog({ kind: 'task' });

    await user.type(screen.getByRole('textbox', { name: 'Task' }), 'Loop{Enter}');

    expect(await screen.findByRole('alert')).toHaveTextContent('That closes a loop. Pick another.');
    expect(handlers.onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Add' })).toBeEnabled();
  });

  test('addTaskDialog_adding_holdsAdd', async () => {
    const user = userEvent.setup();
    let answer;
    handlers.onAdd.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    openDialog({ kind: 'task' });

    await user.type(screen.getByRole('textbox', { name: 'Task' }), 'Wait{Enter}');

    expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled();
    await act(async () => answer(answered(CAR_PLAN, 201)));
  });

  test('addTaskDialog_blankName_cannotBeAdded', async () => {
    const user = userEvent.setup();
    openDialog({ kind: 'task' });

    await user.type(screen.getByRole('textbox', { name: 'Task' }), '   ');

    expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled();
  });

  test('addTaskDialog_newRequest_startsAgain', async () => {
    const user = userEvent.setup();
    handlers.onAdd.mockResolvedValue(refused(['No.']));
    const { rerenderWith } = openDialog({ kind: 'task' });
    await user.type(screen.getByRole('textbox', { name: 'Task' }), 'Old{Enter}');
    await screen.findByRole('alert');

    rerenderWith({ kind: 'task', after: ['t_drive'] });

    expect(screen.getByRole('textbox', { name: 'Task' })).toHaveValue('');
    expect(pickedIn('Comes after')).toEqual(['Test drive']);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('addTaskDialog_planChangedUnderIt_keepsWhatWasTyped', async () => {
    const user = userEvent.setup();
    const request = { kind: 'task' };
    const { rerenderWith } = openDialog(request);
    await user.type(screen.getByRole('textbox', { name: 'Task' }), 'Keep me');

    rerenderWith(request, { ...CAR_PLAN, name: 'Buy a red car' });

    expect(screen.getByRole('textbox', { name: 'Task' })).toHaveValue('Keep me');
  });

  test('addTaskDialog_cancel_closesIt', async () => {
    const user = userEvent.setup();
    openDialog({ kind: 'task' });

    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));

    expect(handlers.onClose).toHaveBeenCalled();
    expect(handlers.onAdd).not.toHaveBeenCalled();
  });
});
