import { describe, expect, test } from 'vitest';
import { CAR_PLAN, INSURE_IT, RESEARCH, TEST_DRIVE } from '../testPlans';
import { columnsOf } from './columns';

const idsUnder = (tasks, status) => columnsOf(tasks).find((column) => column.status === status)
  .tasks.map((task) => task.id);

describe('columnsOf', () => {
  test('columnsOf_plan_putsEveryTaskAndGoalUnderItsStatus', () => {
    const ids = columnsOf(CAR_PLAN.tasks).map(({ status, tasks }) => [status, tasks.map((task) => task.id)]);

    expect(ids).toEqual([
      ['todo', ['t_drive', 't_goal', 't_insure']],
      ['in_progress', ['t_money']],
      ['on_hold', ['t_model']],
      ['done', ['t_research']],
    ]);
  });

  test('columnsOf_todo_putsTheEarliestDeadlineFirstAndWaitingLast', () => {
    const late = { ...TEST_DRIVE, id: 't_late', deadline: '2027-02-01' };
    const early = { ...TEST_DRIVE, id: 't_early', deadline: '2027-01-01' };
    const waiting = { ...INSURE_IT, id: 't_waiting', deadline: '2026-01-01' };

    expect(idsUnder([waiting, TEST_DRIVE, late, early], 'todo')).toEqual(['t_early', 't_late', 't_drive', 't_waiting']);
  });

  test('columnsOf_done_putsTheLastDoneFirst', () => {
    const later = { ...RESEARCH, id: 't_later', doneOn: '2026-12-11' };

    expect(idsUnder([RESEARCH, later], 'done')).toEqual(['t_later', 't_research']);
  });

  test('columnsOf_plan_leavesItsTasksInOrder', () => {
    const before = [...CAR_PLAN.tasks];

    columnsOf(CAR_PLAN.tasks);

    expect(CAR_PLAN.tasks).toEqual(before);
  });
});
