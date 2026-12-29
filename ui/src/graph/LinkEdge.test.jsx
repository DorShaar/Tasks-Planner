import { describe, expect, test, vi } from 'vitest';
import { render } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import { createAppTheme } from '../theme/appTheme';
import LinkEdge from './LinkEdge';

const nodes = new Map();

vi.mock('@xyflow/react', () => ({
  useInternalNode: (id) => nodes.get(id),
  BaseEdge: ({ id, path, interactionWidth, style }) => (
    <path data-testid="link" data-id={id} d={path} data-interaction-width={interactionWidth}
          style={style} />
  ),
}));

const CIRCLE_BOX = 132;
const GOAL_BOX = 156;

function placeNode(id, x, y, box = CIRCLE_BOX) {
  nodes.set(id, { measured: { width: box, height: box }, internals: { positionAbsolute: { x, y } } });
}

function drawLink(data, { mode = 'light', interactionWidth } = {}) {
  return render(
    <ThemeProvider theme={createAppTheme(mode)}>
      <svg>
        <LinkEdge id="a->b" source="a" target="b" data={data} interactionWidth={interactionWidth} />
      </svg>
    </ThemeProvider>,
  );
}

describe('LinkEdge', () => {
  test('linkEdge_straightDown_drawsFromRimToRimWithAnArrow', () => {
    nodes.clear();
    placeNode('a', 0, 0);
    placeNode('b', 0, 300);

    const { container } = drawLink({ color: '#9C9BB5', tipGap: 3, lanes: [] });

    expect(container.querySelector('svg').innerHTML).toMatchSnapshot();
  });

  test('linkEdge_farToTheSide_leansNoMoreThanItsLimit', () => {
    nodes.clear();
    placeNode('a', 0, 0);
    placeNode('b', 600, 160);

    const { container } = drawLink({ color: '#15803D', tipGap: 3, lanes: [] });

    expect(container.querySelector('svg').innerHTML).toMatchSnapshot();
  });

  test('linkEdge_laneKept_runsDownTheLaneAndDropsTheEndsNearTheCircles', () => {
    nodes.clear();
    placeNode('a', 0, 0);
    placeNode('b', 200, 600, GOAL_BOX);

    const { container } = drawLink({
      color: '#2563EB',
      tipGap: 8,
      lanes: [{ x: 66, y: 130 }, { x: 300, y: 200 }, { x: 300, y: 520 }, { x: 278, y: 590 }],
    });

    expect(container.querySelector('svg').innerHTML).toMatchSnapshot();
  });

  test('linkEdge_optionalAndQuietInTheDark_isDashedAndGlowsLess', () => {
    nodes.clear();
    placeNode('a', 0, 0);
    placeNode('b', 40, 300);

    const { container } = drawLink({ color: '#6B6B8E', isDashed: true, isQuiet: true, tipGap: 3, lanes: [] },
      { mode: 'dark', interactionWidth: 30 });

    expect(container.querySelector('svg').innerHTML).toMatchSnapshot();
  });

  test('linkEdge_fromATaskUnderWayWithItsRipple_carriesTheHeartbeatAndTheRing', () => {
    nodes.clear();
    placeNode('a', 0, 0);
    placeNode('b', 0, 300);

    const { container } = drawLink({ color: '#2563EB', tipGap: 3, lanes: [], beat: { hasRipple: true } });

    expect(container.querySelector('svg').innerHTML).toMatchSnapshot();
  });

  test('linkEdge_fromATaskUnderWayWithoutItsRippleInTheDark_carriesOnlyTheHeartbeat', () => {
    nodes.clear();
    placeNode('a', 0, 0);
    placeNode('b', 0, 300);

    const { container } = drawLink({ color: '#3B82F6', tipGap: 3, lanes: [], beat: { hasRipple: false } },
      { mode: 'dark' });

    expect(container.querySelector('svg').innerHTML).toMatchSnapshot();
  });

  test('linkEdge_noData_usesTheTextColourAndTheDefaultGap', () => {
    nodes.clear();
    placeNode('a', 0, 0);
    placeNode('b', 0, 300);

    const { container } = drawLink(undefined);

    expect(container.querySelector('svg').innerHTML).toMatchSnapshot();
  });

  test('linkEdge_circleNotMeasuredYet_drawsNothing', () => {
    nodes.clear();
    placeNode('a', 0, 0);
    nodes.set('b', { measured: {}, internals: { positionAbsolute: { x: 0, y: 300 } } });

    const { container } = drawLink({ color: '#9C9BB5', lanes: [] });

    expect(container.querySelector('svg').innerHTML).toBe('');
  });

  test('linkEdge_noNode_drawsNothing', () => {
    nodes.clear();
    placeNode('a', 0, 0);

    const { container } = drawLink({ color: '#9C9BB5', lanes: [] });

    expect(container.querySelector('svg').innerHTML).toBe('');
  });
});
