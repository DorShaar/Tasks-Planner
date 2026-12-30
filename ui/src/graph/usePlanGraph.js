import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNodesState, useReactFlow } from '@xyflow/react';
import { useTheme } from '@mui/material/styles';
import { TaskKind, TaskState, TaskStatus } from '../api/plannerModel';
import { STATE_LABELS } from '../format';
import { layoutPlan, linkIdOf } from './layout';
import { usePrefersReducedMotion } from './motion';

const ROOMY_MIN_WIDTH = 760;
const MAX_OPENING_ZOOM = 1.1;
const MIN_OPENING_ZOOM = 0.6;
const VIEW_MARGIN = 96;
const TOP_MARGIN = 24;
const FIT_PADDING = 0.18;
const GOAL_TIP_GAP = 8;
const TASK_TIP_GAP = 3;
const MIN_DRAG_FOR_NEW_TASK = 60;
const LIT_STATUSES = [TaskStatus.Done, TaskStatus.InProgress];

/**
 * Lays the plan's circles out anew whenever the plan changes and places them in view once per plan. A link drawn onto a
 * circle makes it depend on the first, and one drawn onto empty canvas asks for a new task after the first.
 */
export default function usePlanGraph({ plan, selectedId, onSelect, onLink, onUnlink, onAddTask }) {
  const theme = useTheme();
  const { fitView, setViewport } = useReactFlow();
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [isLinking, setIsLinking] = useState(false);
  const [linkMenu, setLinkMenu] = useState(null);
  const [lanes, setLanes] = useState({});
  const [width, setWidth] = useState(0);
  const prefersReducedMotion = usePrefersReducedMotion();
  const wrapper = useRef(null);
  const placedForPlanId = useRef(null);
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(wrapper.current);
    return () => observer.disconnect();
  }, []);

  const taskById = useMemo(() => Object.fromEntries(plan.tasks.map((task) => [task.id, task])), [plan]);
  const nameById = useMemo(() => Object.fromEntries(plan.tasks.map((task) => [task.id, task.name])), [plan]);

  const place = (drawingWidth, drawingHeight) => {
    const box = wrapper.current?.getBoundingClientRect();
    if (!box || !drawingWidth) {
      return;
    }
    const zoom = Math.min(MAX_OPENING_ZOOM, Math.max(MIN_OPENING_ZOOM, (box.width - VIEW_MARGIN) / drawingWidth));
    const fitsWhole = drawingHeight * zoom + VIEW_MARGIN <= box.height;
    if (fitsWhole) {
      fitView({ padding: FIT_PADDING, maxZoom: MAX_OPENING_ZOOM, duration: 0 });
      return;
    }
    setViewport({ x: (box.width - drawingWidth * zoom) / 2, y: TOP_MARGIN, zoom });
  };

  useEffect(() => {
    let isCurrent = true;
    const draw = async () => {
      const layout = await layoutPlan(plan.tasks);
      if (!isCurrent) {
        return;
      }
      setLanes(layout.lanes);
      setNodes(plan.tasks.map((task) => nodeOf(task, layout.positions, plan.today, nameById, selectedIdRef.current)));
      if (placedForPlanId.current !== plan.id) {
        placedForPlanId.current = plan.id;
        requestAnimationFrame(() => place(layout.width, layout.height));
      }
    };
    draw();
    return () => {
      isCurrent = false;
    };
  }, [plan, setNodes]);

  useEffect(() => {
    setNodes((current) => current.map((node) => (
      node.selected === (node.id === selectedId) ? node : { ...node, selected: node.id === selectedId })));
  }, [selectedId, setNodes]);

  useEffect(() => {
    setNodes((current) => current.map((node) => (
      node.data.isLinking === isLinking ? node : { ...node, data: { ...node.data, isLinking } })));
  }, [isLinking, setNodes]);

  const edges = useMemo(
    () => linksOf(plan.tasks, { taskById, lanes, theme, isBeatShown: !prefersReducedMotion }),
    [plan, taskById, theme, lanes, prefersReducedMotion]);

  const hasCircles = nodes.length > 0;
  const onSelectionChange = useCallback(({ nodes: picked }) => {
    // Before its circles are drawn the graph answers that none is picked, which would drop a task picked on the board.
    if (!hasCircles) {
      return;
    }
    const taskId = picked.length === 1 ? picked[0].id : null;
    if (taskId !== selectedIdRef.current) {
      onSelect(taskId);
    }
  }, [onSelect, hasCircles]);

  const isValidConnection = useCallback(({ source, target }) => {
    const isSameCircle = source === target;
    const isFromGoal = taskById[source]?.kind === TaskKind.Goal;
    const isAlreadyLinked = Boolean(taskById[target]?.dependsOn.includes(source));
    return !isSameCircle && !isFromGoal && !isAlreadyLinked && !dependsOnTransitively(taskById, source, target);
  }, [taskById]);

  const onConnect = useCallback(({ source, target }) => onLink(target, source), [onLink]);
  const onConnectStart = useCallback(() => setIsLinking(true), []);

  const onConnectEnd = useCallback((event, state) => {
    setIsLinking(false);
    const isDroppedOnEmptyCanvas = !state.isValid && Boolean(state.fromNode) && !state.toNode
      && Boolean(state.from) && Boolean(state.to);
    if (!isDroppedOnEmptyCanvas) {
      return;
    }
    const dragLength = Math.hypot(state.to.x - state.from.x, state.to.y - state.from.y);
    if (dragLength > MIN_DRAG_FOR_NEW_TASK) {
      onAddTask({ kind: TaskKind.Task, after: [state.fromNode.id] });
    }
  }, [onAddTask]);

  const onEdgeClick = useCallback((event, edge) => {
    setLinkMenu({ left: event.clientX, top: event.clientY, edge });
  }, []);

  const closeLinkMenu = () => setLinkMenu(null);
  const removeLink = () => {
    onUnlink(linkMenu.edge.target, linkMenu.edge.source);
    setLinkMenu(null);
  };

  const addTask = () => onAddTask({ kind: TaskKind.Task });
  const addGoal = () => onAddTask({ kind: TaskKind.Goal });

  const minimapColor = useCallback((node) => theme.palette.task[node.data.task.state].fill, [theme]);
  const minimapStroke = useCallback((node) => theme.palette.task[node.data.task.state].ring, [theme]);

  const hasNoLinks = !plan.tasks.some((task) => task.dependsOn.length > 0);
  const showsLinkHint = hasNoLinks && plan.tasks.length > 1;

  return {
    wrapper,
    nodes,
    edges,
    onNodesChange,
    onSelectionChange,
    isValidConnection,
    onConnect,
    onConnectStart,
    onConnectEnd,
    onEdgeClick,
    isRoomy: width >= ROOMY_MIN_WIDTH,
    linkMenu,
    nameById,
    closeLinkMenu,
    removeLink,
    addTask,
    addGoal,
    minimapColor,
    minimapStroke,
    showsLinkHint,
  };
}

function nodeOf(task, positions, today, nameById, selectedId) {
  return {
    id: task.id,
    type: 'task',
    position: positions[task.id] ?? { x: 0, y: 0 },
    data: { task, today, nameById, isLinking: false },
    selected: task.id === selectedId,
    draggable: false,
    ariaLabel: describe(task),
  };
}

function describe(task) {
  const kind = task.kind === TaskKind.Goal ? 'Goal' : 'Task';
  return `${kind}: ${task.name}, ${STATE_LABELS[task.state].toLowerCase()}`;
}

/** A link takes the colour of the task it leaves: green once that is done, blue while it is worked on. */
function linkColor(dependency, theme) {
  if (dependency?.status === TaskStatus.Done) {
    return theme.palette.graph.edgeDone;
  }
  if (dependency?.status === TaskStatus.InProgress) {
    return theme.palette.task[TaskState.InProgress].fill;
  }
  return theme.palette.graph.edge;
}

/**
 * Draws every dependency as a link. A task under way beats down every link it leaves, and the first of them also draws
 * the ring its beat comes out of.
 */
function linksOf(tasks, { taskById, lanes, theme, isBeatShown }) {
  const links = [];
  const beatingFromIds = new Set();
  for (const task of tasks) {
    for (const dependencyId of task.dependsOn) {
      const dependency = taskById[dependencyId];
      const isBeating = isBeatShown && dependency?.status === TaskStatus.InProgress;
      const hasRipple = isBeating && !beatingFromIds.has(dependencyId);
      if (isBeating) {
        beatingFromIds.add(dependencyId);
      }
      links.push(linkOf(task, dependencyId, dependency, { lanes, theme, beat: isBeating ? { hasRipple } : null }));
    }
  }
  return links;
}

function linkOf(task, dependencyId, dependency, { lanes, theme, beat }) {
  const id = linkIdOf(dependencyId, task.id);
  return {
    id,
    type: 'link',
    source: dependencyId,
    target: task.id,
    sourceHandle: 'out',
    targetHandle: 'in',
    data: {
      color: linkColor(dependency, theme),
      isDashed: Boolean(dependency?.optional),
      isQuiet: !LIT_STATUSES.includes(dependency?.status),
      lanes: lanes[id] ?? [],
      tipGap: task.kind === TaskKind.Goal ? GOAL_TIP_GAP : TASK_TIP_GAP,
      beat,
    },
    ariaLabel: `${task.name} depends on ${dependency?.name ?? 'a task'}`,
  };
}

/** Answers whether `fromId` already depends on `onId`, directly or through others. */
function dependsOnTransitively(taskById, fromId, onId) {
  const seen = new Set();
  const toVisit = [fromId];
  while (toVisit.length) {
    const taskId = toVisit.pop();
    if (taskId === onId) {
      return true;
    }
    if (!seen.has(taskId)) {
      seen.add(taskId);
      toVisit.push(...(taskById[taskId]?.dependsOn ?? []));
    }
  }
  return false;
}
