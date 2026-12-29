import { memo } from 'react';
import { keyframes } from '@emotion/react';
import { Handle, Position } from '@xyflow/react';
import Box from '@mui/material/Box';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { alpha, useTheme } from '@mui/material/styles';
import CheckRounded from '@mui/icons-material/CheckRounded';
import EventRounded from '@mui/icons-material/EventRounded';
import FlagRounded from '@mui/icons-material/FlagRounded';
import HourglassTopRounded from '@mui/icons-material/HourglassTopRounded';
import PauseRounded from '@mui/icons-material/PauseRounded';
import PlayArrowRounded from '@mui/icons-material/PlayArrowRounded';
import { TaskKind, TaskState } from '../api/plannerModel';
import { STATE_LABELS, formatDay, formatShortDay } from '../format';
import { ColorMode } from '../theme/appTheme';
import { RING, sizeOf } from './layout';
import { BEAT_DELAYS_SECONDS, BEAT_PERIOD_SECONDS, RIPPLE_GROWTH } from './motion';

const BEAT = keyframes`
  0% { transform: scale(1); opacity: var(--beat-opacity); }
  25%, 100% { transform: scale(var(--beat-scale)); opacity: 0; }
`;

const STATE_ICONS = {
  [TaskState.Blocked]: HourglassTopRounded,
  [TaskState.InProgress]: PlayArrowRounded,
  [TaskState.OnHold]: PauseRounded,
  [TaskState.Done]: CheckRounded,
};

const STATE_BADGE_SIZE = 26;
// A circle's rim meets its upper-right diagonal at these shares of its size, from the top and from the left.
const RIM_AT_UPPER_RIGHT = { top: 0.146, left: 0.854 };

/**
 * Shows one task as a circle in its state's colour, its whole name on hover. A link is dragged from the ring around it
 * onto another circle. A goal is larger, flagged, and has no ring, since nothing depends on a goal.
 */
function TaskNode({ data, selected }) {
  const { task, today, nameById, isLinking } = data;
  const theme = useTheme();
  const colors = theme.palette.task[task.state];
  const isGoal = task.kind === TaskKind.Goal;
  const size = sizeOf(task);
  const StateIcon = STATE_ICONS[task.state];
  const isDark = theme.palette.mode === ColorMode.Dark;
  const beatsInPlace = task.state === TaskState.InProgress && task.dependents.length === 0;
  const shadows = shadowsOf({ theme, colors, isSelected: selected, isGoal, isDark });

  return (
    <Tooltip title={<NodeTooltip task={task} nameById={nameById} />} placement="top" enterDelay={250} disableInteractive>
      <Box
        className="task-node"
        sx={{
          position: 'relative',
          width: size + 2 * RING,
          height: size + 2 * RING,
          '&:hover .task-ring': { opacity: 1 },
          '&:hover .task-circle': { transform: 'scale(1.035)' },
          '&:hover .task-glow': { opacity: 1 },
        }}
      >
        {colors.glow && (
          <Box
            className="task-glow"
            aria-hidden
            sx={{
              position: 'absolute',
              left: RING,
              top: RING,
              width: size,
              height: size,
              zIndex: 0,
              borderRadius: '50%',
              pointerEvents: 'none',
              boxShadow: `0 0 18px 2px ${alpha(colors.glow, 0.55)}, 0 0 48px 8px ${alpha(colors.glow, 0.22)}`,
              // Waiting is the one state that should not draw the eye.
              opacity: task.state === TaskState.Blocked ? 0.4 : 0.8,
              transition: 'opacity 160ms ease',
            }}
          />
        )}

        {beatsInPlace && BEAT_DELAYS_SECONDS.map((delay, beatIndex) => (
          <Box
            key={beatIndex}
            aria-hidden
            sx={{
              display: 'none',
              position: 'absolute',
              left: RING,
              top: RING,
              width: size,
              height: size,
              zIndex: 0,
              borderRadius: '50%',
              pointerEvents: 'none',
              // The ring stays unseen between beats and before the second beat first starts.
              opacity: 0,
              border: `2px solid ${theme.palette.graph.pulse.ring}`,
              '--beat-scale': (size + 2 * RIPPLE_GROWTH) / size,
              '--beat-opacity': beatIndex > 0 ? 0.45 : 0.7,
              '@media (prefers-reduced-motion: no-preference)': {
                display: 'block',
                animation: `${BEAT} ${BEAT_PERIOD_SECONDS}s ease-out ${delay}s infinite`,
              },
            }}
          />
        ))}

        {!isGoal && (
          <Handle
            type="source"
            id="out"
            position={Position.Bottom}
            isConnectableEnd={false}
            className="task-ring"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              transform: 'none',
              left: 0,
              top: 0,
              borderRadius: '50%',
              background: alpha(theme.palette.primary.main, 0.08),
              border: `2px dashed ${alpha(theme.palette.primary.main, 0.7)}`,
              opacity: 0,
              transition: 'opacity 120ms ease',
              cursor: 'crosshair',
              zIndex: 0,
            }}
          />
        )}

        <Handle
          type="target"
          id="in"
          position={Position.Top}
          isConnectableStart={false}
          style={{
            top: RING,
            width: 10,
            height: 10,
            opacity: isLinking ? 1 : 0,
            background: theme.palette.primary.main,
            border: 'none',
          }}
        />

        <Box
          className="task-circle"
          sx={{
            position: 'absolute',
            left: RING,
            top: RING,
            width: size,
            height: size,
            zIndex: 1,
            borderRadius: '50%',
            bgcolor: colors.fill,
            color: colors.ink,
            border: `2px ${task.optional ? 'dashed' : 'solid'} ${colors.ring}`,
            boxShadow: shadows.join(', '),
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 0.25,
            px: 1.5,
            textAlign: 'center',
            cursor: 'pointer',
            transition: 'transform 140ms ease, box-shadow 140ms ease',
          }}
        >
          {isGoal && <FlagRounded sx={{ fontSize: 20, opacity: 0.9 }} aria-hidden />}
          <Typography
            component="span"
            sx={{
              fontSize: isGoal ? 13.5 : 12.5,
              fontWeight: 650,
              lineHeight: 1.22,
              display: '-webkit-box',
              WebkitLineClamp: task.deadline ? 2 : 3,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
              wordBreak: 'break-word',
            }}
          >
            {task.name}
          </Typography>
          {task.deadline && (
            <Box
              component="span"
              sx={{
                mt: 0.25,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.25,
                fontSize: 11,
                fontWeight: 600,
                whiteSpace: 'nowrap',
                px: 0.75,
                py: 0.1,
                borderRadius: 4,
                ...(task.overdue
                  ? { bgcolor: theme.palette.error.main, color: theme.palette.error.contrastText }
                  : { bgcolor: alpha(colors.ink, 0.12) }),
              }}
            >
              <EventRounded sx={{ fontSize: 12 }} aria-hidden />
              {formatShortDay(task.deadline, today)}
            </Box>
          )}
        </Box>

        {StateIcon && (
          <Box
            aria-hidden
            sx={{
              position: 'absolute',
              zIndex: 2,
              top: RING + size * RIM_AT_UPPER_RIGHT.top - STATE_BADGE_SIZE / 2,
              left: RING + size * RIM_AT_UPPER_RIGHT.left - STATE_BADGE_SIZE / 2,
              width: STATE_BADGE_SIZE,
              height: STATE_BADGE_SIZE,
              borderRadius: '50%',
              display: 'grid',
              placeItems: 'center',
              bgcolor: theme.palette.background.paper,
              color: isDark ? colors.ring : colors.fill,
              border: `2px solid ${colors.ring}`,
              boxShadow: colors.glow ? `0 0 10px ${alpha(colors.glow, 0.7)}` : 'none',
              pointerEvents: 'none',
            }}
          >
            <StateIcon sx={{ fontSize: 16 }} />
          </Box>
        )}
      </Box>
    </Tooltip>
  );
}

function NodeTooltip({ task, nameById }) {
  const waitingOn = task.waitingOn.map((taskId) => nameById[taskId]).filter(Boolean);
  const kind = task.kind === TaskKind.Goal ? 'Goal · ' : '';
  const optional = task.optional ? ' · optional' : '';
  const overdue = task.overdue ? ' (overdue)' : '';
  const due = task.deadline ? ` · due ${formatDay(task.deadline)}${overdue}` : '';
  return (
    <Box sx={{ maxWidth: 320, py: 0.25 }}>
      <Typography sx={{ fontWeight: 700, fontSize: 13.5, lineHeight: 1.3 }}>{task.name}</Typography>
      <Typography sx={{ fontSize: 12, opacity: 0.85 }}>
        {kind}{STATE_LABELS[task.state]}
        {optional}
        {due}
      </Typography>
      {waitingOn.length > 0 && (
        <Typography sx={{ fontSize: 12, opacity: 0.85 }}>Waits on {waitingOn.join(', ')}</Typography>
      )}
    </Box>
  );
}

/** A selected circle is ringed in the primary colour, a goal more faintly; in the dark both glow. */
function shadowsOf({ theme, colors, isSelected, isGoal, isDark }) {
  const primary = theme.palette.primary.main;
  const shadows = [];
  if (isSelected) {
    shadows.push(`0 0 0 3px ${theme.palette.graph.canvas}`, `0 0 0 6px ${primary}`);
    if (isDark) {
      shadows.push(`0 0 26px 6px ${alpha(primary, 0.55)}`);
    }
  } else if (isGoal) {
    shadows.push(`0 0 0 3px ${theme.palette.graph.canvas}`, `0 0 0 5px ${alpha(primary, 0.55)}`);
    if (isDark) {
      shadows.push(`0 0 18px 3px ${alpha(primary, 0.35)}`);
    }
  }
  shadows.push(colors.glow
    ? `inset 0 0 14px ${alpha(colors.glow, 0.35)}`
    : `0 6px 18px ${alpha('#0B0B1A', isDark ? 0.45 : 0.12)}`);
  return shadows;
}

export default memo(TaskNode);
