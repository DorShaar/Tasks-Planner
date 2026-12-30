import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import EventRounded from '@mui/icons-material/EventRounded';
import FlagRounded from '@mui/icons-material/FlagRounded';
import GroupsRounded from '@mui/icons-material/GroupsRounded';
import HourglassTopRounded from '@mui/icons-material/HourglassTopRounded';
import { TaskKind } from '../api/plannerModel';
import { STATE_LABELS, formatDay, formatShortDay } from '../format';

const OPEN_KEYS = ['Enter', ' '];

/**
 * Shows one task as a card, edged in its state's colour and dashed when optional. It is dragged to another column, or
 * opened with a click or Enter to change it in the panel.
 */
export default function TaskCard({ task, today, nameById, isSelected, isDragged, onOpen, onDragStart, onDragEnd }) {
  const theme = useTheme();
  const colors = theme.palette.task[task.state];
  const waitingOn = task.waitingOn.map((taskId) => nameById[taskId]).filter(Boolean);
  const hasDetails = Boolean(task.deadline) || task.owners.length > 0 || task.optional;

  const openOnKey = (event) => {
    if (OPEN_KEYS.includes(event.key)) {
      event.preventDefault();
      onOpen();
    }
  };

  return (
    <Box
      role="button"
      tabIndex={0}
      draggable
      aria-pressed={isSelected}
      aria-label={describe(task, waitingOn)}
      onClick={onOpen}
      onKeyDown={openOnKey}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      sx={{
        p: 1.25,
        borderRadius: 0.8,
        bgcolor: 'surface.raised',
        border: `1px ${task.optional ? 'dashed' : 'solid'} ${isSelected ? theme.palette.primary.main : colors.ring}`,
        borderLeft: `5px solid ${colors.ring}`,
        boxShadow: isSelected ? `0 0 0 2px ${theme.palette.primary.main}` : 'none',
        opacity: isDragged ? 0.4 : 1,
        cursor: 'grab',
        transition: 'box-shadow 140ms ease, opacity 140ms ease',
        '&:hover': { bgcolor: 'surface.sunken' },
      }}
    >
      <Stack direction="row" spacing={0.75} sx={{ alignItems: 'flex-start' }}>
        {task.kind === TaskKind.Goal && <FlagRounded aria-hidden sx={{ fontSize: 18, color: 'primary.main' }} />}
        <Typography variant="body2" sx={{ fontWeight: 650, overflowWrap: 'anywhere' }}>{task.name}</Typography>
      </Stack>

      {waitingOn.length > 0 && (
        <Typography variant="caption" color="text.secondary"
                    sx={{ display: 'flex', gap: 0.5, mt: 0.75, overflowWrap: 'anywhere' }}>
          <HourglassTopRounded aria-hidden sx={{ fontSize: 14, mt: 0.25 }} />
          {`Waits on ${waitingOn.join(', ')}`}
        </Typography>
      )}

      {hasDetails && (
        <Stack direction="row" useFlexGap spacing={0.75} sx={{ mt: 1, flexWrap: 'wrap', alignItems: 'center' }}>
          {task.deadline && (
            <Chip size="small" icon={<EventRounded />} label={formatShortDay(task.deadline, today)}
                  color={task.overdue ? 'error' : 'default'} />
          )}
          {task.owners.length > 0 && (
            <Chip size="small" variant="outlined" icon={<GroupsRounded />} label={task.owners.join(', ')} />
          )}
          {task.optional && <Chip size="small" variant="outlined" label="Optional" sx={{ borderStyle: 'dashed' }} />}
        </Stack>
      )}
    </Box>
  );
}

function describe(task, waitingOn) {
  const kind = task.kind === TaskKind.Goal ? 'Goal' : 'Task';
  const overdue = task.overdue ? ' (overdue)' : '';
  return [
    `${kind}: ${task.name}`,
    STATE_LABELS[task.state].toLowerCase(),
    waitingOn.length > 0 && `waits on ${waitingOn.join(', ')}`,
    task.optional && 'optional',
    task.deadline && `due ${formatDay(task.deadline)}${overdue}`,
    task.owners.length > 0 && `owned by ${task.owners.join(', ')}`,
  ].filter(Boolean).join(', ');
}
