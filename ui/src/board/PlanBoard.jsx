import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { alpha, useTheme } from '@mui/material/styles';
import AddRounded from '@mui/icons-material/AddRounded';
import FlagRounded from '@mui/icons-material/FlagRounded';
import { STATE_LABELS } from '../format';
import DoneDialog from '../panel/DoneDialog';
import TaskCard from './TaskCard';
import usePlanBoard from './usePlanBoard';

const COLUMN_MIN_WIDTH = 200;

/** Shows the plan as a Kanban board: a column per status, and a card per task or goal dragged between them. */
export default function PlanBoard({ plan, selectedId, onSelect, onSetStatus, onAddTask }) {
  const {
    columns, nameById, draggedTask, overStatus, doneTask, isClosedTo, startDrag, endDrag, dragOver, dragLeave, drop,
    cancelDone, confirmDone, addTask, addGoal,
  } = usePlanBoard({ plan, onSetStatus, onAddTask });

  return (
    <Box sx={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', bgcolor: 'graph.canvas' }}>
      <Stack direction="row" spacing={1} sx={{ p: 2, pb: 0 }}>
        <Button variant="contained" startIcon={<AddRounded />} onClick={addTask}>Add task</Button>
        <Button variant="outlined" startIcon={<FlagRounded />} onClick={addGoal} sx={{ bgcolor: 'background.paper' }}>
          Add goal
        </Button>
      </Stack>

      <Box sx={{ flex: 1, minHeight: 0, display: 'flex', gap: 2, p: 2, overflowX: 'auto' }}>
        {columns.map(({ status, tasks }) => (
          <Column
            key={status}
            status={status}
            count={tasks.length}
            isOver={overStatus === status}
            isClosed={isClosedTo(status)}
            onDragOver={(event) => dragOver(event, status)}
            onDragLeave={dragLeave}
            onDrop={(event) => drop(event, status)}
          >
            {tasks.map((task) => (
              <Box component="li" key={task.id}>
                <TaskCard
                  task={task}
                  today={plan.today}
                  nameById={nameById}
                  isSelected={task.id === selectedId}
                  isDragged={task.id === draggedTask?.id}
                  onOpen={() => onSelect(task.id)}
                  onDragStart={(event) => startDrag(event, task)}
                  onDragEnd={endDrag}
                />
              </Box>
            ))}
          </Column>
        ))}
      </Box>

      {doneTask && <DoneDialog open task={doneTask} onCancel={cancelDone} onConfirm={confirmDone} />}
    </Box>
  );
}

/** A column fades, and says why, while the card dragged still waits on a task and so cannot be dropped there. */
function Column({ status, count, isOver, isClosed, onDragOver, onDragLeave, onDrop, children }) {
  const theme = useTheme();
  const colors = theme.palette.task[status];
  const label = STATE_LABELS[status];
  return (
    <Box
      component="section"
      aria-label={label}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      sx={{
        flex: 1,
        minWidth: COLUMN_MIN_WIDTH,
        display: 'flex',
        flexDirection: 'column',
        borderRadius: 1.2,
        border: `2px solid ${isOver ? theme.palette.primary.main : theme.palette.divider}`,
        bgcolor: isOver ? alpha(theme.palette.primary.main, 0.08) : 'surface.sunken',
        opacity: isClosed ? 0.5 : 1,
        transition: 'opacity 140ms ease, background-color 140ms ease',
      }}
    >
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', px: 1.5, py: 1.25 }}>
        <Box aria-hidden sx={{
          width: 12, height: 12, borderRadius: '50%', bgcolor: colors.fill, border: `1.5px solid ${colors.ring}`,
        }} />
        <Typography variant="subtitle2" component="h2" noWrap sx={{ flexShrink: 0 }}>{label}</Typography>
        <Typography variant="caption" color="text.secondary">{count}</Typography>
        {isClosed && <Typography variant="caption" noWrap>Still waiting on a task</Typography>}
      </Stack>
      <Stack component="ul" spacing={1}
             sx={{ flex: 1, minHeight: 0, overflowY: 'auto', listStyle: 'none', m: 0, p: 1, pt: 0.5 }}>
        {children}
      </Stack>
    </Box>
  );
}
