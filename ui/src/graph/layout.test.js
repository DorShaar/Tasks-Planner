import { describe, expect, test } from 'vitest';
import { CAR_PLAN } from '../testPlans';
import { GOAL_SIZE, RING, TASK_SIZE, layoutPlan, sizeOf } from './layout';

function task(id, dependsOn = [], kind = 'task') {
  return { id, kind, dependsOn };
}

describe('layout', () => {
  test('sizes_taskAndGoal_areTheCircleSizes', () => {
    expect(TASK_SIZE).toBe(112);
    expect(GOAL_SIZE).toBe(136);
    expect(RING).toBe(10);
  });

  test('sizeOf_goal_isTheLargerCircle', () => {
    expect(sizeOf({ kind: 'goal' })).toBe(136);
    expect(sizeOf({ kind: 'task' })).toBe(112);
  });

  test('layoutPlan_carPlan_placesEveryCircleAndKeepsALaneForTheLinkThatSkipsARow', async () => {
    const layout = await layoutPlan(CAR_PLAN.tasks);

    expect(layout).toEqual({
      positions: {
        t_goal: { x: 178, y: 456 },
        t_research: { x: 24, y: 24 },
        t_money: { x: 212, y: 24 },
        t_drive: { x: 400, y: 24 },
        t_model: { x: 79, y: 240 },
        t_insure: { x: 267, y: 240 },
      },
      lanes: {
        't_research->t_goal': [{ x: 68, y: 156 }, { x: 68, y: 382 }],
        't_money->t_goal': [{ x: 256, y: 156 }, { x: 256, y: 456 }],
        't_drive->t_goal': [{ x: 466, y: 156 }, { x: 466, y: 382 }],
        't_research->t_model': [],
        't_money->t_insure': [],
      },
      width: 556,
      height: 636,
    });
  });

  test('layoutPlan_goalNotLinked_goesInTheLastRow', async () => {
    const layout = await layoutPlan([task('a'), task('b', ['a']), task('g', [], 'goal')]);

    expect(layout.positions.g.y).toBeGreaterThan(layout.positions.b.y);
    expect(layout.positions.a.y).toBeLessThan(layout.positions.b.y);
  });

  test('layoutPlan_startingTask_goesInTheFirstRow', async () => {
    const layout = await layoutPlan([task('a'), task('b', ['a']), task('c', ['b']), task('d')]);

    expect(layout.positions.d.y).toBe(layout.positions.a.y);
  });

  test('layoutPlan_noTasks_isAnEmptyDrawing', async () => {
    const layout = await layoutPlan([]);

    expect(layout.positions).toEqual({});
    expect(layout.lanes).toEqual({});
  });
});
