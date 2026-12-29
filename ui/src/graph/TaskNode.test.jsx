import { describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '@mui/material/styles';
import { createAppTheme } from '../theme/appTheme';
import { CAR_PLAN, INSURE_IT, OWN_A_CAR, PICK_A_MODEL, RESEARCH, SAVE_MONEY, TEST_DRIVE, TODAY } from '../testPlans';
import TaskNode from './TaskNode';

vi.mock('@xyflow/react', () => ({
  Position: { Top: 'top', Bottom: 'bottom' },
  Handle: ({ type, id, position, isConnectableStart, isConnectableEnd, className, style }) => (
    <div data-testid={`handle-${id}`} data-type={type} data-position={position}
         data-connectable-start={String(isConnectableStart)} data-connectable-end={String(isConnectableEnd)}
         className={className} style={style} />
  ),
}));

const NAMES = Object.fromEntries(CAR_PLAN.tasks.map((task) => [task.id, task.name]));

function drawNode(task, { selected = false, isLinking = false, mode = 'light', today = TODAY } = {}) {
  return render(
    <ThemeProvider theme={createAppTheme(mode)}>
      <TaskNode data={{ task, today, nameById: NAMES, isLinking }} selected={selected} />
    </ThemeProvider>,
  );
}

function stylesOf(container) {
  return [...document.querySelectorAll('style')].map((style) => style.textContent).join('\n')
    + container.innerHTML;
}

function partsOf(container) {
  return container.querySelectorAll('.task-node > div').length;
}

describe('TaskNode', () => {
  test.each([
    ['todo', TEST_DRIVE],
    ['blocked', INSURE_IT],
    ['inProgress', SAVE_MONEY],
    ['onHold', PICK_A_MODEL],
    ['done', RESEARCH],
    ['goal', OWN_A_CAR],
  ])('taskNode_%s_isDrawnInItsStateColours', (name, task) => {
    const { container } = drawNode(task);

    expect(container.innerHTML).toMatchSnapshot();
  });

  test.each([
    ['todo', TEST_DRIVE],
    ['blocked', INSURE_IT],
    ['inProgress', SAVE_MONEY],
    ['done', RESEARCH],
    ['goal', OWN_A_CAR],
  ])('taskNode_%sInTheDark_glows', (name, task) => {
    const { container } = drawNode(task, { mode: 'dark' });

    expect(container.innerHTML).toMatchSnapshot();
  });

  test('taskNode_selected_isRingedInThePrimaryColour', () => {
    const { container } = drawNode(TEST_DRIVE, { selected: true });

    expect(container.innerHTML).toMatchSnapshot();
  });

  test('taskNode_selectedInTheDark_isRingedAndGlows', () => {
    const { container } = drawNode(OWN_A_CAR, { selected: true, mode: 'dark' });

    expect(container.innerHTML).toMatchSnapshot();
  });

  test('taskNode_linking_showsWhereALinkIsDropped', () => {
    drawNode(TEST_DRIVE, { isLinking: true });

    expect(screen.getByTestId('handle-in')).toHaveStyle({ opacity: '1' });
  });

  test('taskNode_notLinking_hidesWhereALinkIsDropped', () => {
    drawNode(TEST_DRIVE);

    expect(screen.getByTestId('handle-in')).toHaveStyle({ opacity: '0' });
  });

  test('taskNode_task_hasARingToDragALinkFrom', () => {
    drawNode(TEST_DRIVE);

    expect(screen.getByTestId('handle-out')).toHaveAttribute('data-type', 'source');
    expect(screen.getByTestId('handle-out')).toHaveAttribute('data-position', 'bottom');
    expect(screen.getByTestId('handle-out')).toHaveAttribute('data-connectable-end', 'false');
    expect(screen.getByTestId('handle-in')).toHaveAttribute('data-type', 'target');
    expect(screen.getByTestId('handle-in')).toHaveAttribute('data-connectable-start', 'false');
  });

  test('taskNode_goal_hasNoRingToDragFrom', () => {
    drawNode(OWN_A_CAR);

    expect(screen.queryByTestId('handle-out')).not.toBeInTheDocument();
    expect(screen.getByTestId('handle-in')).toBeInTheDocument();
  });

  test('taskNode_deadlineThisYear_showsTheDayWithoutTheYear', () => {
    drawNode({ ...TEST_DRIVE, deadline: '2026-12-20' });

    expect(screen.getByText('Dec 20')).toBeInTheDocument();
  });

  test('taskNode_deadlineAnotherYear_showsTheShortYear', () => {
    drawNode(RESEARCH);

    expect(screen.getByText('Jan 15 ’27')).toBeInTheDocument();
  });

  test('taskNode_inProgressWithNothingAfterIt_beatsInPlace', () => {
    const { container } = drawNode({ ...SAVE_MONEY, dependents: [] });

    expect(partsOf(container)).toBe(6);
    expect(stylesOf(container)).toContain('2.4s ease-out 0.22s infinite');
    expect(container.innerHTML).toMatchSnapshot();
  });

  test('taskNode_inProgressWithTasksAfterIt_leavesTheBeatToItsLinks', () => {
    const { container } = drawNode(SAVE_MONEY);

    expect(partsOf(container)).toBe(4);
  });

  test('taskNode_hovered_showsTheWholeNameStateAndDeadline', async () => {
    const user = userEvent.setup();
    drawNode(SAVE_MONEY);

    await user.hover(screen.getByText('Save money'));

    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip).toHaveTextContent('Save money');
    expect(tooltip).toHaveTextContent('In progress · due Dec 1, 2026 (overdue)');
  });

  test('taskNode_goalWaitingHovered_saysWhatItWaitsOn', async () => {
    const user = userEvent.setup();
    drawNode(OWN_A_CAR);

    await user.hover(screen.getByText('Own a car'));

    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip).toHaveTextContent('Goal · Waiting · due Mar 1, 2027');
    expect(tooltip).toHaveTextContent('Waits on Save money');
  });

  test('taskNode_optionalHovered_saysOptional', async () => {
    const user = userEvent.setup();
    drawNode(TEST_DRIVE);

    await user.hover(screen.getByText('Test drive'));

    expect(await screen.findByRole('tooltip')).toHaveTextContent('To do · optional');
  });
});
