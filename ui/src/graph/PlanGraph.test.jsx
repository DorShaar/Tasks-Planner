import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '@mui/material/styles';
import { createAppTheme } from '../theme/appTheme';
import { CAR_PLAN, INSURE_IT, OWN_A_CAR, PICK_A_MODEL, RESEARCH, SAVE_MONEY, TEST_DRIVE } from '../testPlans';
import { layoutPlan } from './layout';
import PlanGraph from './PlanGraph';

const flow = { props: null, background: null, controls: null, miniMap: null };
const viewport = { fitView: vi.fn(), setViewport: vi.fn() };

vi.mock('@xyflow/react', async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    ReactFlow: (props) => {
      flow.props = props;
      return <div data-testid="flow">{props.children}</div>;
    },
    Background: (props) => {
      flow.background = props;
      return null;
    },
    Controls: (props) => {
      flow.controls = props;
      return null;
    },
    MiniMap: (props) => {
      flow.miniMap = props;
      return <div data-testid="minimap" />;
    },
    Panel: ({ position, style, children }) => (
      <div data-testid={`panel-${position}`} style={style}>{children}</div>
    ),
    useReactFlow: () => viewport,
  };
});

vi.mock('./layout', async (importOriginal) => ({
  ...(await importOriginal()),
  layoutPlan: vi.fn(),
}));

const LAYOUT = {
  positions: {
    t_goal: { x: 178, y: 456 },
    t_research: { x: 24, y: 24 },
    t_money: { x: 212, y: 24 },
    t_drive: { x: 400, y: 24 },
    t_model: { x: 79, y: 240 },
  },
  lanes: { 't_money->t_goal': [{ x: 256, y: 156 }, { x: 256, y: 456 }] },
  width: 556,
  height: 636,
};

let observedWidth = 1000;
let box = { width: 1000, height: 900 };

class FakeResizeObserver {
  constructor(callback) {
    this.callback = callback;
  }

  observe() {
    this.callback([{ contentRect: { width: observedWidth } }]);
  }

  disconnect() {}
}

function drawGraph(plan = CAR_PLAN, { selectedId = null, mode = 'light', handlers = {} } = {}) {
  const props = {
    plan,
    selectedId,
    onSelect: vi.fn(),
    onLink: vi.fn(),
    onUnlink: vi.fn(),
    onAddTask: vi.fn(),
    ...handlers,
  };
  const view = render(
    <ThemeProvider theme={createAppTheme(mode)}>
      <PlanGraph {...props} />
    </ThemeProvider>,
  );
  return { ...props, ...view };
}

async function nodesLaidOut() {
  await waitFor(() => expect(flow.props.nodes.length).toBeGreaterThan(0));
  return flow.props.nodes;
}

function edge(id) {
  return flow.props.edges.find((candidate) => candidate.id === id);
}

beforeEach(() => {
  vi.resetAllMocks();
  layoutPlan.mockResolvedValue(LAYOUT);
  observedWidth = 1000;
  box = { width: 1000, height: 900 };
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => box);
  flow.props = null;
  flow.miniMap = null;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('PlanGraph', () => {
  test('planGraph_laidOut_givesEveryTaskACircleWhereTheLayoutPutIt', async () => {
    drawGraph(CAR_PLAN, { selectedId: 't_money' });

    const nodes = await nodesLaidOut();

    expect(layoutPlan).toHaveBeenCalledWith(CAR_PLAN.tasks);
    const names = Object.fromEntries(CAR_PLAN.tasks.map((task) => [task.id, task.name]));
    expect(nodes).toEqual([
      { id: 't_goal', type: 'task', position: { x: 178, y: 456 }, data: { task: OWN_A_CAR, today: '2026-12-12', nameById: names, isLinking: false }, selected: false, draggable: false, ariaLabel: 'Goal: Own a car, waiting' },
      { id: 't_research', type: 'task', position: { x: 24, y: 24 }, data: { task: RESEARCH, today: '2026-12-12', nameById: names, isLinking: false }, selected: false, draggable: false, ariaLabel: 'Task: Research, done' },
      { id: 't_money', type: 'task', position: { x: 212, y: 24 }, data: { task: SAVE_MONEY, today: '2026-12-12', nameById: names, isLinking: false }, selected: true, draggable: false, ariaLabel: 'Task: Save money, in progress' },
      { id: 't_drive', type: 'task', position: { x: 400, y: 24 }, data: { task: TEST_DRIVE, today: '2026-12-12', nameById: names, isLinking: false }, selected: false, draggable: false, ariaLabel: 'Task: Test drive, to do' },
      { id: 't_model', type: 'task', position: { x: 79, y: 240 }, data: { task: PICK_A_MODEL, today: '2026-12-12', nameById: names, isLinking: false }, selected: false, draggable: false, ariaLabel: 'Task: Pick a model, on hold' },
      { id: 't_insure', type: 'task', position: { x: 0, y: 0 }, data: { task: INSURE_IT, today: '2026-12-12', nameById: names, isLinking: false }, selected: false, draggable: false, ariaLabel: 'Task: Insure it, waiting' },
    ]);
  });

  test('planGraph_everyDependency_isALinkInTheColourOfTheTaskItLeaves', async () => {
    drawGraph();
    await nodesLaidOut();

    expect(flow.props.edges).toEqual([
      { id: 't_research->t_goal', type: 'link', source: 't_research', target: 't_goal', sourceHandle: 'out', targetHandle: 'in', data: { color: '#15803D', isDashed: false, isQuiet: false, lanes: [], tipGap: 8, beat: null }, ariaLabel: 'Own a car depends on Research' },
      { id: 't_money->t_goal', type: 'link', source: 't_money', target: 't_goal', sourceHandle: 'out', targetHandle: 'in', data: { color: '#2563EB', isDashed: false, isQuiet: false, lanes: [{ x: 256, y: 156 }, { x: 256, y: 456 }], tipGap: 8, beat: { hasRipple: true } }, ariaLabel: 'Own a car depends on Save money' },
      { id: 't_drive->t_goal', type: 'link', source: 't_drive', target: 't_goal', sourceHandle: 'out', targetHandle: 'in', data: { color: '#9C9BB5', isDashed: true, isQuiet: true, lanes: [], tipGap: 8, beat: null }, ariaLabel: 'Own a car depends on Test drive' },
      { id: 't_research->t_model', type: 'link', source: 't_research', target: 't_model', sourceHandle: 'out', targetHandle: 'in', data: { color: '#15803D', isDashed: false, isQuiet: false, lanes: [], tipGap: 3, beat: null }, ariaLabel: 'Pick a model depends on Research' },
      { id: 't_money->t_insure', type: 'link', source: 't_money', target: 't_insure', sourceHandle: 'out', targetHandle: 'in', data: { color: '#2563EB', isDashed: false, isQuiet: false, lanes: [], tipGap: 3, beat: { hasRipple: false } }, ariaLabel: 'Insure it depends on Save money' },
    ]);
  });

  test('planGraph_inTheDark_linksTakeTheDarkColours', async () => {
    drawGraph(CAR_PLAN, { mode: 'dark' });
    await nodesLaidOut();

    expect(edge('t_research->t_goal').data.color).toBe('#4ADE80');
    expect(edge('t_money->t_goal').data.color).toBe('#3B82F6');
    expect(edge('t_drive->t_goal').data.color).toBe('#6B6B8E');
  });

  test('planGraph_reducedMotionAsked_beatsNowhere', async () => {
    vi.stubGlobal('matchMedia', (query) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    drawGraph();
    await nodesLaidOut();

    expect(flow.props.edges.map((link) => link.data.beat)).toEqual([null, null, null, null, null]);
  });

  test('planGraph_dependencyNotInThePlan_saysATask', async () => {
    const plan = { ...CAR_PLAN, tasks: [{ ...TEST_DRIVE, dependsOn: ['t_gone'] }] };
    drawGraph(plan);
    await nodesLaidOut();

    expect(flow.props.edges[0].ariaLabel).toBe('Test drive depends on a task');
    expect(flow.props.edges[0].data).toEqual({ color: '#9C9BB5', isDashed: false, isQuiet: true, lanes: [], tipGap: 3, beat: null });
  });

  test('planGraph_canvas_isSetUpToScrollAndLinkButNotDrag', async () => {
    drawGraph();
    await nodesLaidOut();

    const { nodes, edges, children, nodeTypes, edgeTypes, onNodesChange, onSelectionChange, onConnect, onConnectStart,
      onConnectEnd, isValidConnection, onEdgeClick, ...settings } = flow.props;
    expect(Object.keys(nodeTypes)).toEqual(['task']);
    expect(Object.keys(edgeTypes)).toEqual(['link']);
    expect(settings).toEqual({
      forceColorMode: 'light',
      nodesDraggable: false,
      nodesConnectable: true,
      connectOnClick: false,
      connectionRadius: 80,
      connectionLineStyle: { stroke: '#4338CA', strokeWidth: 2.5, filter: undefined },
      edgesFocusable: false,
      elementsSelectable: true,
      multiSelectionKeyCode: null,
      selectionKeyCode: null,
      deleteKeyCode: null,
      panOnScroll: true,
      panOnScrollMode: 'free',
      zoomOnScroll: false,
      zoomOnDoubleClick: false,
      minZoom: 0.25,
      maxZoom: 1.75,
      proOptions: { hideAttribution: true },
      ariaLabelConfig: { 'node.a11yDescription.default': 'Press Enter to open this task.' },
    });
    expect(flow.background).toEqual({ variant: 'dots', gap: 22, size: 1.6, color: 'rgba(67, 56, 202, 0.16)' });
    expect(flow.controls).toEqual({ showInteractive: false, position: 'bottom-left' });
  });

  test('planGraph_inTheDark_theLinkBeingDrawnGlows', async () => {
    drawGraph(CAR_PLAN, { mode: 'dark' });
    await nodesLaidOut();

    expect(flow.props.forceColorMode).toBe('dark');
    expect(flow.props.connectionLineStyle).toEqual({
      stroke: '#A5B4FC',
      strokeWidth: 2.5,
      filter: 'drop-shadow(0 0 6px rgba(165, 180, 252, 0.8))',
    });
  });

  test('planGraph_shortPlan_isShownWhole', async () => {
    drawGraph();
    await nodesLaidOut();

    await waitFor(() => expect(viewport.fitView).toHaveBeenCalledWith({ padding: 0.18, maxZoom: 1.1, duration: 0 }));
    expect(viewport.setViewport).not.toHaveBeenCalled();
  });

  test('planGraph_longPlan_opensAtItsTopToBeScrolled', async () => {
    box = { width: 500, height: 400 };
    drawGraph();
    await nodesLaidOut();

    await waitFor(() => expect(viewport.setViewport).toHaveBeenCalled());
    const [placed] = viewport.setViewport.mock.calls[0];
    expect(placed.y).toBe(24);
    expect(placed.zoom).toBeCloseTo(0.7266187050359713);
    expect(placed.x).toBeCloseTo((500 - 556 * 0.7266187050359713) / 2);
    expect(viewport.fitView).not.toHaveBeenCalled();
  });

  test('planGraph_wideLongPlan_zoomsNoFurtherThanItsLimits', async () => {
    box = { width: 2000, height: 300 };
    layoutPlan.mockResolvedValue({ ...LAYOUT, width: 200 });
    drawGraph();
    await nodesLaidOut();

    await waitFor(() => expect(viewport.setViewport).toHaveBeenCalledWith({ x: (2000 - 200 * 1.1) / 2, y: 24, zoom: 1.1 }));
  });

  test('planGraph_narrowLongPlan_zoomsNoSmallerThanItsLimit', async () => {
    box = { width: 300, height: 300 };
    drawGraph();
    await nodesLaidOut();

    await waitFor(() => expect(viewport.setViewport).toHaveBeenCalledWith({ x: (300 - 556 * 0.6) / 2, y: 24, zoom: 0.6 }));
  });

  test('planGraph_samePlanChanged_isNotPlacedAgain', async () => {
    const { rerender, onSelect, onLink, onUnlink, onAddTask } = drawGraph();
    await nodesLaidOut();
    await waitFor(() => expect(viewport.fitView).toHaveBeenCalledTimes(1));

    const changed = { ...CAR_PLAN, tasks: [...CAR_PLAN.tasks] };
    rerender(
      <ThemeProvider theme={createAppTheme('light')}>
        <PlanGraph plan={changed} selectedId={null} onSelect={onSelect} onLink={onLink} onUnlink={onUnlink}
                   onAddTask={onAddTask} />
      </ThemeProvider>,
    );
    await waitFor(() => expect(layoutPlan).toHaveBeenCalledTimes(2));
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(viewport.fitView).toHaveBeenCalledTimes(1);
  });

  test('planGraph_taskPickedElsewhere_isSelectedOnTheGraph', async () => {
    const { rerender, onSelect, onLink, onUnlink, onAddTask } = drawGraph();
    await nodesLaidOut();

    rerender(
      <ThemeProvider theme={createAppTheme('light')}>
        <PlanGraph plan={CAR_PLAN} selectedId="t_drive" onSelect={onSelect} onLink={onLink} onUnlink={onUnlink}
                   onAddTask={onAddTask} />
      </ThemeProvider>,
    );

    await waitFor(() => expect(flow.props.nodes.filter((node) => node.selected).map((node) => node.id))
      .toEqual(['t_drive']));
  });

  test('planGraph_oneCirclePicked_selectsIt', async () => {
    const { onSelect } = drawGraph();
    await nodesLaidOut();

    act(() => flow.props.onSelectionChange({ nodes: [{ id: 't_model' }] }));

    expect(onSelect).toHaveBeenCalledWith('t_model');
  });

  test('planGraph_nothingPicked_selectsNothing', async () => {
    const { onSelect } = drawGraph(CAR_PLAN, { selectedId: 't_model' });
    await nodesLaidOut();

    act(() => flow.props.onSelectionChange({ nodes: [] }));

    expect(onSelect).toHaveBeenCalledWith(null);
  });

  test('planGraph_nothingPickedBeforeTheCirclesAreDrawn_keepsThePickedTask', async () => {
    const { onSelect } = drawGraph(CAR_PLAN, { selectedId: 't_model' });

    act(() => flow.props.onSelectionChange({ nodes: [] }));
    await nodesLaidOut();

    expect(onSelect).not.toHaveBeenCalled();
  });

  test('planGraph_samePickedAgain_selectsNothingNew', async () => {
    const { onSelect } = drawGraph(CAR_PLAN, { selectedId: 't_model' });
    await nodesLaidOut();

    act(() => flow.props.onSelectionChange({ nodes: [{ id: 't_model' }] }));

    expect(onSelect).not.toHaveBeenCalled();
  });

  test('planGraph_linkDrawnFromOneCircleOntoAnother_makesTheSecondDependOnTheFirst', async () => {
    const { onLink } = drawGraph();
    await nodesLaidOut();

    flow.props.onConnect({ source: 't_drive', target: 't_model' });

    expect(onLink).toHaveBeenCalledWith('t_model', 't_drive');
  });

  test.each([
    ['toAnotherTask', 't_drive', 't_model', true],
    ['toItself', 't_drive', 't_drive', false],
    ['fromAGoal', 't_goal', 't_model', false],
    ['alreadyLinked', 't_research', 't_model', false],
    ['closingALoop', 't_model', 't_research', false],
    ['closingALoopThroughOthers', 't_insure', 't_money', false],
    ['fromATaskNotInThePlan', 't_gone', 't_model', true],
  ])('planGraph_linkDrawn%s_isAllowedOnlyWhereTheRulesAllowIt', async (name, source, target, isAllowed) => {
    drawGraph();
    await nodesLaidOut();

    expect(flow.props.isValidConnection({ source, target })).toBe(isAllowed);
  });

  test('planGraph_linkBeingDrawn_showsWhereItCanBeDropped', async () => {
    drawGraph();
    await nodesLaidOut();

    act(() => flow.props.onConnectStart());
    await waitFor(() => expect(flow.props.nodes.every((node) => node.data.isLinking)).toBe(true));

    act(() => flow.props.onConnectEnd({}, { isValid: true }));
    await waitFor(() => expect(flow.props.nodes.every((node) => !node.data.isLinking)).toBe(true));
  });

  test('planGraph_linkDroppedFarOnEmptySpace_addsANewTaskAfterTheFirst', async () => {
    const { onAddTask } = drawGraph();
    await nodesLaidOut();

    act(() => flow.props.onConnectEnd({}, {
      isValid: false, fromNode: { id: 't_drive' }, toNode: null, from: { x: 0, y: 0 }, to: { x: 40, y: 50 },
    }));

    expect(onAddTask).toHaveBeenCalledWith({ kind: 'task', after: ['t_drive'] });
  });

  test.each([
    ['nearItsStart', { isValid: false, fromNode: { id: 't_drive' }, toNode: null, from: { x: 0, y: 0 }, to: { x: 36, y: 48 } }],
    ['onACircle', { isValid: false, fromNode: { id: 't_drive' }, toNode: { id: 't_goal' }, from: { x: 0, y: 0 }, to: { x: 400, y: 400 } }],
    ['asAValidLink', { isValid: true, fromNode: { id: 't_drive' }, toNode: null, from: { x: 0, y: 0 }, to: { x: 400, y: 400 } }],
    ['withNoStart', { isValid: false, fromNode: null, toNode: null, from: { x: 0, y: 0 }, to: { x: 400, y: 400 } }],
    ['withNoPoints', { isValid: false, fromNode: { id: 't_drive' }, toNode: null, from: null, to: null }],
  ])('planGraph_linkDropped%s_addsNoTask', async (name, state) => {
    const { onAddTask } = drawGraph();
    await nodesLaidOut();

    act(() => flow.props.onConnectEnd({}, state));

    expect(onAddTask).not.toHaveBeenCalled();
  });

  test('planGraph_linkClicked_offersToRemoveIt', async () => {
    const user = userEvent.setup();
    const { onUnlink } = drawGraph();
    await nodesLaidOut();

    act(() => flow.props.onEdgeClick({ clientX: 120, clientY: 80 }, { source: 't_research', target: 't_goal' }));
    await user.click(await screen.findByRole('menuitem',
      { name: "Remove the link: 'Own a car' no longer depends on 'Research'" }));

    expect(onUnlink).toHaveBeenCalledWith('t_goal', 't_research');
    await waitFor(() => expect(screen.queryByRole('menuitem')).not.toBeInTheDocument());
  });

  test('planGraph_addButtons_addATaskOrAGoal', async () => {
    const user = userEvent.setup();
    const { onAddTask } = drawGraph();
    await nodesLaidOut();

    await user.click(screen.getByRole('button', { name: 'Add task' }));
    await user.click(screen.getByRole('button', { name: 'Add goal' }));

    expect(onAddTask.mock.calls).toEqual([[{ kind: 'task' }], [{ kind: 'goal' }]]);
  });

  test('planGraph_roomy_showsTheFullLegendAndTheMap', async () => {
    drawGraph();
    await nodesLaidOut();

    const legend = screen.getByTestId('panel-top-right');
    expect(legend).toHaveTextContent('To doWaitingIn progressOn holdDoneOptional');
    expect(screen.getByLabelText('How to use the graph')).toBeInTheDocument();
    expect(screen.getByTestId('minimap')).toBeInTheDocument();
    expect(flow.miniMap.nodeColor({ data: { task: { state: 'on_hold' } } })).toBe('#F59E0B');
    expect(flow.miniMap.nodeStrokeColor({ data: { task: { state: 'on_hold' } } })).toBe('#B45309');
    const { nodeColor, nodeStrokeColor, ...miniMap } = flow.miniMap;
    expect(miniMap).toEqual({
      pannable: true,
      zoomable: true,
      position: 'bottom-right',
      nodeStrokeWidth: 6,
      nodeBorderRadius: 999,
      bgColor: '#FFFFFF',
      maskColor: 'rgba(247, 247, 252, 0.65)',
      ariaLabel: 'A map of the whole plan',
      style: { border: '1px solid rgba(67, 56, 202, 0.14)', borderRadius: 10, overflow: 'hidden' },
    });
  });

  test('planGraph_roomyLegend_isLaidOutAsBefore', async () => {
    drawGraph();
    await nodesLaidOut();

    expect(screen.getByTestId('panel-top-right').innerHTML).toMatchSnapshot();
  });

  test('planGraph_helpHovered_saysHowToUseTheGraph', async () => {
    const user = userEvent.setup();
    drawGraph();
    await nodesLaidOut();

    await user.hover(screen.getByLabelText('How to use the graph'));

    expect(await screen.findByRole('tooltip')).toHaveTextContent('Drag from the ring around a circle onto another: '
      + 'that one then depends on it. Drag it onto empty space for a new task after it. Click a link to remove it.'
      + 'Scroll to move around, Ctrl + scroll to zoom.');
  });

  test('planGraph_narrow_showsOnlyTheSwatchesAndNoMap', async () => {
    observedWidth = 759;
    drawGraph();
    await nodesLaidOut();

    expect(screen.queryByTestId('minimap')).not.toBeInTheDocument();
    expect(screen.getByLabelText('What the colours mean')).toBeInTheDocument();
    expect(screen.getByTestId('panel-top-right')).not.toHaveTextContent('Waiting');
    expect(screen.getByTestId('panel-top-right').innerHTML).toMatchSnapshot();
  });

  test('planGraph_narrowLegendHovered_saysWhatTheColoursMean', async () => {
    const user = userEvent.setup();
    observedWidth = 500;
    drawGraph();
    await nodesLaidOut();

    await user.hover(screen.getByLabelText('What the colours mean'));

    expect(await screen.findByRole('tooltip')).toHaveTextContent('To doWaitingIn progressOn holdDone'
      + 'A dashed circle is optional.Drag from the ring around a circle onto another: that one then depends on it.');
  });

  test('planGraph_noLinksYet_saysHowToDrawOne', async () => {
    const plan = { ...CAR_PLAN, tasks: [{ ...OWN_A_CAR, dependsOn: [] }, { ...TEST_DRIVE }] };
    drawGraph(plan);
    await nodesLaidOut();

    expect(screen.getByTestId('panel-top-center'))
      .toHaveTextContent('Drag from the ring around a circle onto another: that one then depends on it.');
    expect(screen.getByTestId('panel-top-center')).toHaveStyle({ marginTop: '64px' });
  });

  test('planGraph_oneTaskAlone_saysNothingAboutLinks', async () => {
    const plan = { ...CAR_PLAN, tasks: [{ ...OWN_A_CAR, dependsOn: [] }] };
    drawGraph(plan);
    await nodesLaidOut();

    expect(screen.queryByTestId('panel-top-center')).not.toBeInTheDocument();
  });

  test('planGraph_linked_saysNothingAboutLinks', async () => {
    drawGraph();
    await nodesLaidOut();

    expect(screen.queryByTestId('panel-top-center')).not.toBeInTheDocument();
  });
});
