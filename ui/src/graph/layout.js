import { TaskKind } from '../api/plannerModel';

export const TASK_SIZE = 112;
export const GOAL_SIZE = 136;

// A link is dragged from the ring around a circle and leaves from its bottom.
export const RING = 10;

// ELK is most of the page's weight, so it is fetched when a plan is first drawn rather than with the plans list.
let elk = null;

async function layoutEngine() {
  if (!elk) {
    const { default: ELK } = await import('elkjs/lib/elk.bundled.js');
    elk = new ELK();
  }
  return elk;
}

// What a task depends on sits above it. Tasks that wait on nothing go in the first layer and goals in the last, and one
// layering covers the whole plan, so a goal not linked to anything yet still goes in the last.
const LAYOUT = {
  'elk.algorithm': 'layered',
  'elk.direction': 'DOWN',
  'elk.separateConnectedComponents': 'false',
  'elk.spacing.nodeNode': '56',
  'elk.layered.spacing.nodeNodeBetweenLayers': '84',
  'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
  'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
  'elk.edgeRouting': 'ORTHOGONAL',
  'elk.padding': '[top=24,left=24,bottom=24,right=24]',
};

// A lane kept for a link that skips a row runs down through a row of circles, so it is longer than the gap between two
// rows.
const MIN_LANE_LENGTH = 100;
const STRAIGHT_DOWN_TOLERANCE = 0.5;

export function linkIdOf(dependencyId, taskId) {
  return `${dependencyId}->${taskId}`;
}

export function sizeOf(task) {
  return task.kind === TaskKind.Goal ? GOAL_SIZE : TASK_SIZE;
}

/** Answers where each circle goes, the lanes kept for each link that skips a row, and the size of the drawing. */
export async function layoutPlan(tasks) {
  const box = (task) => sizeOf(task) + 2 * RING;

  const graph = {
    id: 'plan',
    layoutOptions: LAYOUT,
    children: tasks.map((task) => ({
      id: task.id,
      width: box(task),
      height: box(task),
      layoutOptions: layerOf(task),
    })),
    edges: tasks.flatMap((task) => task.dependsOn.map((dependencyId) => ({
      id: linkIdOf(dependencyId, task.id),
      sources: [dependencyId],
      targets: [task.id],
    }))),
  };

  const laidOut = await (await layoutEngine()).layout(graph);
  const positions = {};
  for (const child of laidOut.children ?? []) {
    positions[child.id] = { x: child.x ?? 0, y: child.y ?? 0 };
  }
  const lanes = {};
  for (const edge of laidOut.edges ?? []) {
    lanes[edge.id] = lanesOf(edge);
  }
  return { positions, lanes, width: laidOut.width ?? 0, height: laidOut.height ?? 0 };
}

function lanesOf(edge) {
  const section = edge.sections?.[0];
  if (!section) {
    return [];
  }
  const points = [section.startPoint, ...(section.bendPoints ?? []), section.endPoint];
  const lanes = [];
  for (let index = 1; index < points.length; index += 1) {
    const top = points[index - 1];
    const bottom = points[index];
    const isLane = Math.abs(top.x - bottom.x) < STRAIGHT_DOWN_TOLERANCE && bottom.y - top.y >= MIN_LANE_LENGTH;
    if (isLane) {
      lanes.push({ x: top.x, y: top.y }, { x: bottom.x, y: bottom.y });
    }
  }
  return lanes;
}

function layerOf(task) {
  if (task.kind === TaskKind.Goal) {
    return { 'elk.layered.layering.layerConstraint': 'LAST_SEPARATE' };
  }
  if (task.dependsOn.length === 0) {
    return { 'elk.layered.layering.layerConstraint': 'FIRST_SEPARATE' };
  }
  return {};
}
