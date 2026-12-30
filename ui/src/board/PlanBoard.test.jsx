import { describe, expect, test, vi } from 'vitest';
import { createEvent, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '@mui/material/styles';
import { layoutOf } from '../testLayout';
import { CAR_PLAN } from '../testPlans';
import { createAppTheme } from '../theme/appTheme';
import PlanBoard from './PlanBoard';

function showBoard({ plan = CAR_PLAN, selectedId = null } = {}) {
  const handlers = { onSelect: vi.fn(), onSetStatus: vi.fn(), onAddTask: vi.fn() };
  const view = render(
    <ThemeProvider theme={createAppTheme('light')}>
      <PlanBoard plan={plan} selectedId={selectedId} {...handlers} />
    </ThemeProvider>,
  );
  return { ...view, ...handlers };
}

const column = (name) => screen.getByRole('region', { name });
const card = (name) => screen.getByRole('button', { name: new RegExp(`^(Task|Goal): ${name},`) });

function pickUp(name) {
  const dataTransfer = { setData: vi.fn() };
  fireEvent.dragStart(card(name), { dataTransfer });
  return dataTransfer;
}

/** Moves the dragged card over a column and answers whether the column takes it. */
function dragOver(target, dataTransfer) {
  const event = createEvent.dragOver(target, { dataTransfer });
  fireEvent(target, event);
  return event.defaultPrevented;
}

function drag(name, columnName) {
  const dataTransfer = pickUp(name);
  const target = column(columnName);
  const isTaken = dragOver(target, dataTransfer);
  fireEvent.drop(target, { dataTransfer });
  return isTaken;
}

describe('PlanBoard', () => {
  test('planBoard_plan_isLaidOutAsBefore', () => {
    const { container } = showBoard({ selectedId: 't_money' });

    expect(layoutOf(container)).toMatchSnapshot();
  });

  test('planBoard_plan_showsAColumnPerStatusWithItsCount', () => {
    showBoard();

    const headings = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
    expect(headings).toEqual(['To do', 'In progress', 'On hold', 'Done']);
    expect(within(column('To do')).getAllByRole('listitem')).toHaveLength(3);
    expect(within(column('To do')).getByText('3')).toBeInTheDocument();
  });

  test('planBoard_card_saysAllAboutTheTask', () => {
    showBoard();

    expect(card('Own a car')).toHaveAccessibleName('Goal: Own a car, waiting, waits on Save money, due '
      + `${new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
        .format(new Date('2027-03-01'))}`);
    expect(card('Save money').getAttribute('aria-label')).toMatch(/\(overdue\), owned by Noa, Dor$/);
    expect(within(card('Test drive')).getByText('Optional')).toBeInTheDocument();
  });

  test('planBoard_cardClickedOrEntered_opensIt', async () => {
    const user = userEvent.setup();
    const { onSelect } = showBoard();

    await user.click(card('Research'));
    expect(onSelect).toHaveBeenLastCalledWith('t_research');

    card('Save money').focus();
    await user.keyboard('{Enter}');
    expect(onSelect).toHaveBeenLastCalledWith('t_money');
  });

  test('planBoard_selected_isPressed', () => {
    showBoard({ selectedId: 't_money' });

    expect(card('Save money')).toHaveAttribute('aria-pressed', 'true');
    expect(card('Research')).toHaveAttribute('aria-pressed', 'false');
  });

  test('planBoard_cardDropped_setsItsStatus', () => {
    const { onSetStatus } = showBoard();

    expect(drag('Test drive', 'In progress')).toBe(true);

    expect(onSetStatus).toHaveBeenCalledExactlyOnceWith('t_drive', { status: 'in_progress' });
  });

  test('planBoard_droppedOnItsOwnColumn_setsNothing', () => {
    const { onSetStatus } = showBoard();

    expect(drag('Test drive', 'To do')).toBe(false);

    expect(onSetStatus).not.toHaveBeenCalled();
  });

  test('planBoard_waitingCard_cannotStartButCanBePutOnHold', () => {
    const { onSetStatus } = showBoard();

    const dataTransfer = pickUp('Insure it');
    expect(within(column('In progress')).getByText('Still waiting on a task')).toBeInTheDocument();
    expect(within(column('Done')).getByText('Still waiting on a task')).toBeInTheDocument();
    expect(within(column('On hold')).queryByText('Still waiting on a task')).not.toBeInTheDocument();
    fireEvent.dragEnd(card('Insure it'), { dataTransfer });
    expect(screen.queryByText('Still waiting on a task')).not.toBeInTheDocument();

    expect(drag('Insure it', 'In progress')).toBe(false);
    expect(drag('Insure it', 'Done')).toBe(false);
    expect(onSetStatus).not.toHaveBeenCalled();

    expect(drag('Insure it', 'On hold')).toBe(true);
    expect(onSetStatus).toHaveBeenCalledExactlyOnceWith('t_insure', { status: 'on_hold' });
  });

  test('planBoard_somethingElseDragged_isNotTaken', () => {
    const { onSetStatus } = showBoard();

    expect(dragOver(column('Done'), {})).toBe(false);
    fireEvent.drop(column('Done'), { dataTransfer: {} });

    expect(onSetStatus).not.toHaveBeenCalled();
  });

  test('planBoard_doneWithFeatures_asksWhichWereDelivered', async () => {
    const user = userEvent.setup();
    const { onSetStatus } = showBoard();

    drag('Pick a model', 'Done');
    expect(onSetStatus).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog', { name: "Mark 'Pick a model' done" });
    await user.click(within(dialog).getByRole('checkbox', { name: 'A colour' }));
    await user.click(within(dialog).getByRole('button', { name: 'Done' }));

    expect(onSetStatus).toHaveBeenCalledExactlyOnceWith('t_model', { status: 'done', delivered: { 'A colour': false } });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('planBoard_doneCancelled_setsNothing', async () => {
    const user = userEvent.setup();
    const { onSetStatus } = showBoard();

    drag('Pick a model', 'Done');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(onSetStatus).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('planBoard_addButtons_askForATaskOrAGoal', async () => {
    const user = userEvent.setup();
    const { onAddTask } = showBoard();

    await user.click(screen.getByRole('button', { name: 'Add task' }));
    await user.click(screen.getByRole('button', { name: 'Add goal' }));

    expect(onAddTask.mock.calls).toEqual([[{ kind: 'task' }], [{ kind: 'goal' }]]);
  });
});
