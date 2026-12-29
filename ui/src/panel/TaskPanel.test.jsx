import { beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '@mui/material/styles';
import { createAppTheme } from '../theme/appTheme';
import { CAR_PLAN, INSURE_IT, OWN_A_CAR, PICK_A_MODEL, RESEARCH, SAVE_MONEY, TEST_DRIVE } from '../testPlans';
import { layoutOf } from '../testLayout';
import TaskPanel from './TaskPanel';

let actions;
let handlers;

function openPanel(task, { plan = CAR_PLAN, refusal = null } = {}) {
  const view = render(
    <ThemeProvider theme={createAppTheme('light')}>
      <TaskPanel plan={plan} task={task} refusal={refusal} onDismissRefusal={handlers.onDismissRefusal}
                 onClose={handlers.onClose} onSelect={handlers.onSelect} actions={actions} />
    </ThemeProvider>,
  );
  return view;
}

function section(title) {
  return screen.getByRole('heading', { name: title }).closest('section');
}

beforeEach(() => {
  actions = {
    setStatus: vi.fn(),
    update: vi.fn(),
    link: vi.fn(),
    unlink: vi.fn(),
    remove: vi.fn(),
    addTask: vi.fn(),
  };
  handlers = { onDismissRefusal: vi.fn(), onClose: vi.fn(), onSelect: vi.fn() };
});

describe('TaskPanel', () => {
  test('taskPanel_task_isLaidOutAsBefore', () => {
    const { container } = openPanel(SAVE_MONEY);

    expect(layoutOf(container)).toMatchSnapshot();
  });

  test('taskPanel_goal_isLaidOutAsBefore', () => {
    const { container } = openPanel(OWN_A_CAR);

    expect(layoutOf(container)).toMatchSnapshot();
  });

  test('taskPanel_task_isNamedForWhatItIs', () => {
    openPanel(SAVE_MONEY);

    expect(screen.getByRole('complementary', { name: 'Task: Save money' })).toBeInTheDocument();
    expect(screen.getByText('Task')).toBeInTheDocument();
    expect(screen.getAllByText('In progress')).toHaveLength(2);
    expect(screen.getByText('Overdue')).toBeInTheDocument();
    expect(screen.queryByText('Optional')).not.toBeInTheDocument();
  });

  test('taskPanel_goal_isFlaggedAndLeadsNowhere', () => {
    openPanel(OWN_A_CAR);

    expect(screen.getByRole('complementary', { name: 'Goal: Own a car' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Leads to' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove goal' })).toBeInTheDocument();
  });

  test('taskPanel_optional_saysSo', () => {
    openPanel(TEST_DRIVE);

    expect(screen.getByText('Optional')).toBeInTheDocument();
    expect(screen.getByLabelText('Optional - never holds anything back')).toBeChecked();
  });

  test('taskPanel_closeOrEscape_closesIt', async () => {
    const user = userEvent.setup();
    openPanel(SAVE_MONEY);

    await user.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.keyDown(screen.getByRole('complementary'), { key: 'Escape' });
    fireEvent.keyDown(screen.getByRole('complementary'), { key: 'a' });

    expect(handlers.onClose).toHaveBeenCalledTimes(2);
  });

  test('taskPanel_refusal_isShownAndDismissed', async () => {
    const user = userEvent.setup();
    openPanel(SAVE_MONEY, { refusal: "'Save money' waits on 'Research'" });

    expect(screen.getByRole('alert')).toHaveTextContent("'Save money' waits on 'Research'");
    await user.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Close' }));

    expect(handlers.onDismissRefusal).toHaveBeenCalled();
  });

  test('taskPanel_nameChangedAndLeft_savesItTrimmed', async () => {
    const user = userEvent.setup();
    openPanel(SAVE_MONEY);

    const name = screen.getByRole('textbox', { name: 'Name' });
    await user.clear(name);
    await user.type(name, '  Save more money  ');
    await user.tab();

    expect(actions.update).toHaveBeenCalledWith('t_money', { name: 'Save more money' });
  });

  test('taskPanel_nameChangedAndEnter_savesIt', async () => {
    const user = userEvent.setup();
    openPanel(SAVE_MONEY);

    const name = screen.getByRole('textbox', { name: 'Name' });
    await user.clear(name);
    await user.type(name, 'Save{Enter}');

    expect(actions.update).toHaveBeenCalledWith('t_money', { name: 'Save' });
    expect(name).toHaveValue('Save');
  });

  test('taskPanel_nameEmptied_goesBackToTheName', async () => {
    const user = userEvent.setup();
    openPanel(SAVE_MONEY);

    const name = screen.getByRole('textbox', { name: 'Name' });
    await user.clear(name);
    await user.tab();

    expect(actions.update).not.toHaveBeenCalled();
    expect(name).toHaveValue('Save money');
  });

  test('taskPanel_nameLeftUnchanged_savesNothing', async () => {
    const user = userEvent.setup();
    openPanel(SAVE_MONEY);

    await user.click(screen.getByRole('textbox', { name: 'Name' }));
    await user.tab();

    expect(actions.update).not.toHaveBeenCalled();
  });

  test('taskPanel_namePasted_takesNoLineBreaks', () => {
    openPanel(SAVE_MONEY);

    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Save\nmoney\nnow' } });

    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Save money now');
  });

  test('taskPanel_statusPicked_setsIt', async () => {
    const user = userEvent.setup();
    openPanel(SAVE_MONEY);

    await user.click(screen.getByRole('button', { name: 'On hold' }));

    expect(actions.setStatus).toHaveBeenCalledWith('t_money', { status: 'on_hold' });
  });

  test('taskPanel_sameStatusPicked_setsNothing', async () => {
    const user = userEvent.setup();
    openPanel(SAVE_MONEY);

    await user.click(screen.getByRole('button', { name: 'In progress' }));

    expect(actions.setStatus).not.toHaveBeenCalled();
  });

  test('taskPanel_doneWithNoFeatures_setsItDone', async () => {
    const user = userEvent.setup();
    openPanel(SAVE_MONEY);

    await user.click(screen.getByRole('button', { name: 'Done' }));

    expect(actions.setStatus).toHaveBeenCalledWith('t_money', { status: 'done' });
  });

  test('taskPanel_doneWithFeatures_asksWhichWereDelivered', async () => {
    const user = userEvent.setup();
    const task = { ...SAVE_MONEY, features: [{ name: 'A fund', delivered: null }, { name: 'A plan', delivered: null }] };
    openPanel(task);

    await user.click(screen.getByRole('button', { name: 'Done' }));
    const dialog = await screen.findByRole('dialog', { name: "Mark 'Save money' done" });
    expect(dialog).toHaveTextContent('Which of its features were delivered?');
    expect(within(dialog).getByRole('checkbox', { name: 'A fund' })).toBeChecked();
    await user.click(within(dialog).getByRole('checkbox', { name: 'A plan' }));
    await user.click(within(dialog).getByRole('button', { name: 'Done' }));

    expect(actions.setStatus).toHaveBeenCalledWith('t_money', { status: 'done', delivered: { 'A fund': true, 'A plan': false } });
  });

  test('taskPanel_doneCancelled_setsNothing', async () => {
    const user = userEvent.setup();
    openPanel(PICK_A_MODEL);

    await user.click(screen.getByRole('button', { name: 'Done' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }));

    expect(actions.setStatus).not.toHaveBeenCalled();
  });

  test('taskPanel_waiting_cannotStartAndSaysWhatItWaitsOn', async () => {
    const user = userEvent.setup();
    openPanel(INSURE_IT);

    expect(screen.getByRole('button', { name: 'In progress' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Done' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'On hold' })).toBeEnabled();
    const stands = section('Where it stands');
    expect(stands).toHaveTextContent('Starts once this is done: Save money');
    await user.click(within(stands).getByRole('button', { name: 'Save money' }));

    expect(handlers.onSelect).toHaveBeenCalledWith('t_money');
  });

  test('taskPanel_waitingOnTwo_saysTheseAre', () => {
    openPanel({ ...INSURE_IT, waitingOn: ['t_money', 't_drive'] });

    expect(section('Where it stands')).toHaveTextContent('Starts once these are done: Save moneyTest drive');
  });

  test('taskPanel_startedAndDone_saysTheDays', () => {
    openPanel(RESEARCH);

    expect(section('Where it stands')).toHaveTextContent('Started Dec 1, 2026 · Done Dec 10, 2026');
  });

  test('taskPanel_startedOnly_saysTheDayItStarted', () => {
    openPanel(SAVE_MONEY);

    expect(section('Where it stands')).toHaveTextContent('Started Dec 5, 2026');
    expect(section('Where it stands')).not.toHaveTextContent('·');
  });

  test('taskPanel_dependsOn_listsThemToOpenOrUnlink', async () => {
    const user = userEvent.setup();
    openPanel(OWN_A_CAR);

    const dependsOn = section('Depends on');
    await user.click(within(dependsOn).getByRole('button', { name: 'Research' }));
    expect(handlers.onSelect).toHaveBeenCalledWith('t_research');

    const chip = within(dependsOn).getByRole('button', { name: 'Test drive' });
    await user.click(within(chip).getByTestId('CancelIcon'));
    expect(actions.unlink).toHaveBeenCalledWith('t_goal', 't_drive');
  });

  test('taskPanel_dependencyPicked_linksIt', async () => {
    const user = userEvent.setup();
    openPanel(PICK_A_MODEL);

    await user.click(screen.getByPlaceholderText('Add a task it depends on'));
    const options = (await screen.findAllByRole('option')).map((option) => option.textContent);
    expect(options).toEqual(['Save money', 'Test drive', 'Insure it']);
    await user.click(screen.getByRole('option', { name: 'Test drive' }));

    expect(actions.link).toHaveBeenCalledWith('t_model', 't_drive');
  });

  test('taskPanel_nothingCanComeBefore_saysSo', async () => {
    const user = userEvent.setup();
    const plan = { ...CAR_PLAN, tasks: [OWN_A_CAR, { ...TEST_DRIVE, dependents: [] }] };
    openPanel(plan.tasks[1], { plan });

    await user.click(screen.getByPlaceholderText('Add a task it depends on'));

    expect(await screen.findByText('No task can come before this one')).toBeInTheDocument();
  });

  test('taskPanel_newTaskBefore_asksForATaskThisOneDependsOn', async () => {
    const user = userEvent.setup();
    openPanel(SAVE_MONEY);

    await user.click(screen.getByRole('button', { name: 'Add a new task this one depends on' }));

    expect(actions.addTask).toHaveBeenCalledWith({ kind: 'task', before: ['t_money'] });
  });

  test('taskPanel_leadsTo_listsThemAndAddsOneAfter', async () => {
    const user = userEvent.setup();
    openPanel(SAVE_MONEY);

    const leadsTo = section('Leads to');
    expect(leadsTo).toHaveTextContent('Own a carInsure it');
    await user.click(within(leadsTo).getByRole('button', { name: 'Insure it' }));
    expect(handlers.onSelect).toHaveBeenCalledWith('t_insure');

    await user.click(within(leadsTo).getByRole('button', { name: 'New task after it' }));
    expect(actions.addTask).toHaveBeenCalledWith({ kind: 'task', after: ['t_money'] });
  });

  test('taskPanel_optionalSwitched_savesIt', async () => {
    const user = userEvent.setup();
    openPanel(SAVE_MONEY);

    await user.click(screen.getByLabelText('Optional - never holds anything back'));

    expect(actions.update).toHaveBeenCalledWith('t_money', { optional: true });
  });

  test('taskPanel_deadlineRange_saysTheAllowedDays', () => {
    openPanel(OWN_A_CAR);

    expect(screen.getByText("Allowed from Jan 15, 2027 ('Research' comes before it)")).toBeInTheDocument();
    const deadline = screen.getByLabelText('Time - deadline');
    expect(deadline).toHaveAttribute('min', '2027-01-15');
    expect(deadline).not.toHaveAttribute('max');
  });

  test('taskPanel_deadlineBothWays_saysBoth', () => {
    const task = {
      ...PICK_A_MODEL,
      deadlineRange: { earliest: '2027-01-15', earliestSetBy: 't_research', latest: '2027-03-01', latestSetBy: 't_goal' },
    };
    openPanel(task);

    expect(screen.getByText("Allowed from Jan 15, 2027 ('Research' comes before it), until Mar 1, 2027 "
      + "('Own a car' comes after it)")).toBeInTheDocument();
    expect(screen.getByLabelText('Time - deadline')).toHaveAttribute('max', '2027-03-01');
  });

  test('taskPanel_deadlineFree_saysAnyDay', () => {
    openPanel(INSURE_IT);

    expect(screen.getByText('Any day - nothing before or after it is due')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear the deadline' })).not.toBeInTheDocument();
  });

  test('taskPanel_deadlineChangedAndLeft_savesIt', () => {
    openPanel(SAVE_MONEY);

    const deadline = screen.getByLabelText('Time - deadline');
    fireEvent.change(deadline, { target: { value: '2027-02-01' } });
    fireEvent.blur(deadline);

    expect(actions.update).toHaveBeenCalledWith('t_money', { deadline: '2027-02-01' });
  });

  test('taskPanel_deadlineChangedAndEnter_savesIt', () => {
    openPanel(INSURE_IT);

    const deadline = screen.getByLabelText('Time - deadline');
    fireEvent.change(deadline, { target: { value: '2027-02-01' } });
    fireEvent.keyDown(deadline, { key: 'Enter' });

    expect(actions.update).toHaveBeenCalledWith('t_insure', { deadline: '2027-02-01' });
  });

  test('taskPanel_deadlineLeftUnchanged_savesNothing', () => {
    openPanel(SAVE_MONEY);

    fireEvent.blur(screen.getByLabelText('Time - deadline'));
    fireEvent.blur(screen.getByLabelText('Time - deadline'));

    expect(actions.update).not.toHaveBeenCalled();
  });

  test('taskPanel_deadlineCleared_savesNoDeadline', async () => {
    const user = userEvent.setup();
    openPanel(SAVE_MONEY);

    await user.click(screen.getByRole('button', { name: 'Clear the deadline' }));

    expect(actions.update).toHaveBeenCalledWith('t_money', { deadline: null });
    expect(screen.getByLabelText('Time - deadline')).toHaveValue('');
  });

  test('taskPanel_deadlineEmptiedByHand_savesNoDeadline', () => {
    openPanel(SAVE_MONEY);

    const deadline = screen.getByLabelText('Time - deadline');
    fireEvent.change(deadline, { target: { value: '' } });
    fireEvent.blur(deadline);

    expect(actions.update).toHaveBeenCalledWith('t_money', { deadline: null });
  });

  test('taskPanel_ownerPicked_savesTheOwners', async () => {
    const user = userEvent.setup();
    openPanel(INSURE_IT);

    const owners = screen.getByRole('combobox', { name: 'Capacity - who does it' });
    expect(owners).toHaveAttribute('placeholder', 'Type a name, Enter');
    await user.click(owners);
    const known = (await screen.findAllByRole('option')).map((option) => option.textContent);
    expect(known).toEqual(['Dor', 'Noa']);
    await user.click(screen.getByRole('option', { name: 'Noa' }));

    expect(actions.update).toHaveBeenCalledWith('t_insure', { owners: ['Noa'] });
  });

  test('taskPanel_ownerTyped_savesItTrimmed', async () => {
    const user = userEvent.setup();
    openPanel(SAVE_MONEY);

    const owners = screen.getByRole('combobox', { name: 'Capacity - who does it' });
    expect(owners).toHaveAttribute('placeholder', '');
    await user.type(owners, '  Avi {Enter}');

    expect(actions.update).toHaveBeenCalledWith('t_money', { owners: ['Noa', 'Dor', 'Avi'] });
  });

  test('taskPanel_featureTyped_savesTheFeatures', async () => {
    const user = userEvent.setup();
    openPanel(PICK_A_MODEL);

    await user.type(screen.getByRole('combobox', { name: 'Quality - what it delivers' }), ' Seats {Enter}');

    expect(actions.update).toHaveBeenCalledWith('t_model', { features: [{ name: 'A colour' }, { name: 'Seats' }] });
  });

  test('taskPanel_noFeatures_asksForOne', () => {
    openPanel(SAVE_MONEY);

    expect(screen.getByRole('combobox', { name: 'Quality - what it delivers' }))
      .toHaveAttribute('placeholder', 'Type a feature, Enter');
  });

  test('taskPanel_done_ticksWhatWasDelivered', async () => {
    const user = userEvent.setup();
    openPanel(RESEARCH);

    expect(screen.getByText('Delivered')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Three models' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Prices' })).not.toBeChecked();
    await user.click(screen.getByRole('checkbox', { name: 'Prices' }));

    expect(actions.update).toHaveBeenCalledWith('t_research', {
      features: [{ name: 'Three models', delivered: true }, { name: 'Prices', delivered: true }],
    });
  });

  test('taskPanel_notDone_showsNoDelivered', () => {
    openPanel(PICK_A_MODEL);

    expect(screen.queryByText('Delivered')).not.toBeInTheDocument();
  });

  test('taskPanel_notesChangedAndLeft_savesThem', async () => {
    const user = userEvent.setup();
    openPanel(RESEARCH);

    const notes = screen.getByRole('textbox', { name: 'Notes' });
    expect(notes).toHaveValue('Ask about the warranty');
    await user.type(notes, '!');
    await user.tab();

    expect(actions.update).toHaveBeenCalledWith('t_research', { notes: 'Ask about the warranty!' });
  });

  test('taskPanel_notesLeftUnchanged_savesNothing', async () => {
    const user = userEvent.setup();
    openPanel(RESEARCH);

    await user.click(screen.getByRole('textbox', { name: 'Notes' }));
    await user.tab();

    expect(actions.update).not.toHaveBeenCalled();
  });

  test('taskPanel_notesChangedOnTheServer_showsTheNewNotes', () => {
    const { rerender } = openPanel(RESEARCH);

    rerender(
      <ThemeProvider theme={createAppTheme('light')}>
        <TaskPanel plan={CAR_PLAN} task={{ ...RESEARCH, notes: 'New notes' }} refusal={null}
                   onDismissRefusal={handlers.onDismissRefusal} onClose={handlers.onClose}
                   onSelect={handlers.onSelect} actions={actions} />
      </ThemeProvider>,
    );

    expect(screen.getByRole('textbox', { name: 'Notes' })).toHaveValue('New notes');
  });

  test('taskPanel_removeWithTasksAfterIt_warnsTheyStopDependingOnIt', async () => {
    const user = userEvent.setup();
    openPanel(SAVE_MONEY);

    await user.click(screen.getByRole('button', { name: 'Remove task' }));
    const dialog = await screen.findByRole('dialog', { name: "Remove 'Save money'?" });
    expect(dialog).toHaveTextContent('The tasks that depend on it stop depending on it. This cannot be undone.');
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));

    expect(actions.remove).toHaveBeenCalledWith('t_money');
  });

  test('taskPanel_removeWithNothingAfterIt_saysItCannotBeUndone', async () => {
    const user = userEvent.setup();
    openPanel(INSURE_IT);

    await user.click(screen.getByRole('button', { name: 'Remove task' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('This cannot be undone.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    expect(actions.remove).not.toHaveBeenCalled();
  });
});
