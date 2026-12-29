import { memo } from 'react';
import { BaseEdge, useInternalNode } from '@xyflow/react';
import { alpha, useTheme } from '@mui/material/styles';
import { ColorMode } from '../theme/appTheme';
import { RING } from './layout';
import { BEAT_DELAYS_SECONDS, BEAT_PERIOD_SECONDS, RIPPLE_GROWTH } from './motion';

const ARROW_LENGTH = 11;
const ARROW_WIDTH = 8;
// The arrowhead's back is cut in this far towards its tip.
const NOTCH = 2.5;
const NOTCH_OVERLAP = 1.5;
const STROKE = 1.5;
const INTERACTION_WIDTH = 24;
// A lane's end is kept only when it is at least this far from a circle.
const LANE_END_CLEARANCE = 16;
const QUIET_GLOW_STRENGTH = 0.45;
// A curve's control points reach this share of the way to the next point.
const CURVE_REACH = 0.42;
// This gap separates the arrow's tip from the circle, unless the link sets a wider one for a goal's ring.
const TIP_GAP = 3;
// A link leans at most this far from straight down as it leaves a circle and from straight up as it reaches one.
const MAX_LEAN = (65 * Math.PI) / 180;

/**
 * Draws a dependency from rim to rim, its arrow pointing at the center of the circle that depends on it, so several
 * links into one circle arrive side by side. A link that skips a row runs down the lane kept for it.
 */
function LinkEdge({ id, source, target, data, interactionWidth }) {
  const theme = useTheme();
  const from = circleOf(useInternalNode(source));
  const to = circleOf(useInternalNode(target));
  if (!from || !to) {
    return null;
  }

  // A lane's ends can touch a circle's box; those near the circles would only pull the line back on itself.
  const gap = data?.tipGap ?? TIP_GAP;
  const lanes = (data?.lanes ?? []).filter((point) => (
    distance(point, from) > from.radius + LANE_END_CLEARANCE
    && distance(point, to) > to.radius + gap + ARROW_LENGTH + LANE_END_CLEARANCE));
  const leave = lean(angleTo(from, lanes[0] ?? to), Math.PI / 2);
  const arrive = lean(angleTo(to, lanes[lanes.length - 1] ?? from), -Math.PI / 2);

  const start = onCircle(from, from.radius, leave);
  const tip = onCircle(to, to.radius + gap, arrive);
  const base = onCircle(to, to.radius + gap + ARROW_LENGTH, arrive);
  // The line runs past the arrow's notch into it, so no seam shows between them.
  const end = onCircle(to, to.radius + gap + ARROW_LENGTH - NOTCH - NOTCH_OVERLAP, arrive);

  const points = [
    { ...start, heading: direction(leave) },
    ...lanes.map((point) => ({ ...point, heading: { x: 0, y: 1 } })),
    { ...end, heading: direction(arrive + Math.PI) },
  ];
  const path = smooth(points);

  const color = data?.color ?? theme.palette.text.secondary;
  const isDark = theme.palette.mode === ColorMode.Dark;
  const strength = data?.isQuiet ? QUIET_GLOW_STRENGTH : 1;
  const glow = isDark
    ? `drop-shadow(0 0 2px ${alpha(color, 0.9 * strength)}) drop-shadow(0 0 8px ${alpha(color, 0.55 * strength)})`
    : undefined;

  return (
    <g style={{ filter: glow }}>
      <BaseEdge
        id={id}
        path={path}
        interactionWidth={interactionWidth ?? INTERACTION_WIDTH}
        style={{
          stroke: color,
          strokeWidth: STROKE,
          strokeLinecap: 'round',
          strokeDasharray: data?.isDashed ? '5 5' : undefined,
          fill: 'none',
        }}
      />
      <path d={arrowHead(tip, base, arrive)} fill={color} stroke={color} strokeWidth={1} strokeLinejoin="round" />
      {data?.beat && (
        <Heartbeat
          motion={`${path} L ${tip.x},${tip.y}`}
          from={from}
          tip={tip}
          hasRipple={data.beat.hasRipple}
          colors={theme.palette.graph.pulse}
        />
      )}
    </g>
  );
}

// A task under way sends its heartbeat down each of its links. Every beat runs on the graph's one clock, so the links
// beat together and, within a link, the ring, the dots and their arrival line up. Times are in seconds.
const TRAVEL = 1.1;
const RIPPLE = 0.6;
const BURST = 0.4;
const FADE_IN = 0.08;
const FADE_OUT = 0.06;
const ARRIVAL = 0.02;

const at = (seconds) => (seconds / BEAT_PERIOD_SECONDS).toFixed(4);

function Heartbeat({ motion, from, tip, hasRipple, colors }) {
  const timing = { dur: `${BEAT_PERIOD_SECONDS}s`, repeatCount: 'indefinite' };
  const rippleRadius = from.radius + RIPPLE_GROWTH;
  return (
    <g pointerEvents="none">
      {BEAT_DELAYS_SECONDS.map((delay, beatIndex) => (
        <g key={beatIndex}>
          {hasRipple && (
            // Only one of the task's links draws the ring out of the task itself.
            <circle cx={from.x} cy={from.y} r={from.radius} fill="none" stroke={colors.ring} opacity={0}>
              <animate attributeName="r" values={`${from.radius};${rippleRadius};${rippleRadius}`}
                       keyTimes={`0;${at(RIPPLE)};1`} begin={`${delay}s`} {...timing} />
              <animate attributeName="opacity" values={`${beatIndex > 0 ? 0.45 : 0.7};0;0`}
                       keyTimes={`0;${at(RIPPLE)};1`} begin={`${delay}s`} {...timing} />
              <animate attributeName="stroke-width" values="2.5;0.5;0.5"
                       keyTimes={`0;${at(RIPPLE)};1`} begin={`${delay}s`} {...timing} />
            </circle>
          )}
          <circle r={beatIndex > 0 ? 2.8 : 3.6} fill={colors.core} stroke={colors.outline ?? 'none'} strokeWidth={1.25}
                  opacity={0}>
            <animateMotion path={motion} keyPoints="0;1;1" keyTimes={`0;${at(TRAVEL)};1`} calcMode="spline"
                           keySplines="0.45 0 0.55 1;0 0 1 1" begin={`${delay}s`} {...timing} />
            <animate attributeName="opacity" values="0;1;1;0;0"
                     keyTimes={`0;${at(FADE_IN)};${at(TRAVEL - FADE_OUT)};${at(TRAVEL)};1`} begin={`${delay}s`}
                     {...timing} />
          </circle>
          {/* A small ring marks its arrival at the arrow's tip. */}
          <circle cx={tip.x} cy={tip.y} r={2} fill="none" stroke={colors.ring} strokeWidth={1.25} opacity={0}>
            <animate attributeName="r" values="2;2;3;10;10"
                     keyTimes={`0;${at(TRAVEL)};${at(TRAVEL + ARRIVAL)};${at(TRAVEL + BURST)};1`}
                     begin={`${delay}s`} {...timing} />
            <animate attributeName="opacity" values={`0;0;${beatIndex > 0 ? 0.55 : 0.85};0;0`}
                     keyTimes={`0;${at(TRAVEL)};${at(TRAVEL + ARRIVAL)};${at(TRAVEL + BURST)};1`}
                     begin={`${delay}s`} {...timing} />
          </circle>
        </g>
      ))}
    </g>
  );
}

/** Answers a circle's center and radius in the graph's coordinates, or null until React Flow has measured it. */
function circleOf(node) {
  const width = node?.measured?.width;
  if (!node || !width) {
    return null;
  }
  const { x, y } = node.internals.positionAbsolute;
  return { x: x + width / 2, y: y + (node.measured.height ?? width) / 2, radius: width / 2 - RING };
}

function distance(first, second) {
  return Math.hypot(first.x - second.x, first.y - second.y);
}

function angleTo(from, to) {
  return Math.atan2(to.y - from.y, to.x - from.x);
}

/** Keeps the angle within MAX_LEAN of `towards`, so a link leaves downwards and arrives from above. */
function lean(angle, towards) {
  let offset = Math.atan2(Math.sin(angle - towards), Math.cos(angle - towards));
  offset = Math.max(-MAX_LEAN, Math.min(MAX_LEAN, offset));
  return towards + offset;
}

function direction(angle) {
  return { x: Math.cos(angle), y: Math.sin(angle) };
}

function onCircle(center, radius, angle) {
  return { x: center.x + radius * Math.cos(angle), y: center.y + radius * Math.sin(angle) };
}

/** Draws one cubic curve between each pair of points, leaving and reaching each along its heading. */
function smooth(points) {
  let path = `M ${points[0].x},${points[0].y}`;
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1];
    const to = points[index];
    const reach = distance(from, to) * CURVE_REACH;
    path += ` C ${from.x + from.heading.x * reach},${from.y + from.heading.y * reach}`
      + ` ${to.x - to.heading.x * reach},${to.y - to.heading.y * reach}`
      + ` ${to.x},${to.y}`;
  }
  return path;
}

/** Draws a swept arrowhead with its tip at `tip` and its back at `base`, notched in the middle. */
function arrowHead(tip, base, angle) {
  const across = { x: -Math.sin(angle) * (ARROW_WIDTH / 2), y: Math.cos(angle) * (ARROW_WIDTH / 2) };
  const notch = onCircle(base, -NOTCH, angle);
  return `M ${tip.x},${tip.y}`
    + ` L ${base.x + across.x},${base.y + across.y}`
    + ` L ${notch.x},${notch.y}`
    + ` L ${base.x - across.x},${base.y - across.y} Z`;
}

export default memo(LinkEdge);
