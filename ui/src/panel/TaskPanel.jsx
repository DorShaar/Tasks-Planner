import Alert from '@mui/material/Alert';
import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { alpha, useTheme } from '@mui/material/styles';
import AddRounded from '@mui/icons-material/AddRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import EventRounded from '@mui/icons-material/EventRounded';
import FlagRounded from '@mui/icons-material/FlagRounded';
import GroupsRounded from '@mui/icons-material/GroupsRounded';
import VerifiedRounded from '@mui/icons-material/VerifiedRounded';
import { MAX_NAME_LENGTH, TaskStatus } from '../api/plannerModel';
import { STATE_LABELS, formatDay } from '../format';
import ConfirmDialog from '../components/ConfirmDialog';
import DoneDialog from './DoneDialog';
import { useDeadlineField, useEditableName, useFeaturesField, useNotesField } from './useTaskFields';
import useTaskPanel from './useTaskPanel';

const STATUSES = [TaskStatus.Todo, TaskStatus.InProgress, TaskStatus.OnHold, TaskStatus.Done];

/**
 * Shows everything about one task beside the graph: where it stands, its links, its notes and its triangle of deadline,
 * owners and features. A refusal says which rule the change breaks.
 */
export default function TaskPanel({ plan, task, refusal, onDismissRefusal, onClose, onSelect, actions }) {
  const theme = useTheme();
  const {
    taskById, candidates, knownOwners, waitingOn, isWaiting, isGoal, isDoneAsked, isRemoveAsked, isStatusHeldBack,
    changeStatus, cancelDone, confirmDone, askToRemove, cancelRemove, remove, closeOnEscape, rename, setOptional,
    setDeadline, setNotes, setFeatures, setOwners, link, unlink, addTaskBefore, addTaskAfter,
  } = useTaskPanel({ plan, task, onClose, actions });
  const colors = theme.palette.task[task.state];
  const hasDays = Boolean(task.startedOn) || Boolean(task.doneOn);
  const hasBothDays = Boolean(task.startedOn) && Boolean(task.doneOn);

  return (
    <Box
      component="aside"
      aria-label={`${isGoal ? 'Goal' : 'Task'}: ${task.name}`}
      onKeyDown={closeOnEscape}
      sx={{
        width: { xs: '100%', sm: 420 },
        flexShrink: 0,
        height: '100%',
        overflowY: 'auto',
        borderLeft: `1px solid ${theme.palette.divider}`,
        bgcolor: 'background.paper',
        animation: 'panel-in 180ms ease-out',
        '@keyframes panel-in': { from: { transform: 'translateX(24px)', opacity: 0 }, to: { transform: 'none', opacity: 1 } },
      }}
    >
      <Box sx={{ height: 6, bgcolor: colors.fill, borderBottom: `1px solid ${colors.ring}` }} />
      <Stack spacing={2.5} sx={{ p: 2.5 }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Chip size="small" icon={isGoal ? <FlagRounded /> : undefined} label={isGoal ? 'Goal' : 'Task'}
                variant="outlined" />
          <Chip size="small" label={STATE_LABELS[task.state]}
                sx={{ bgcolor: colors.fill, color: colors.ink, border: `1px solid ${colors.ring}` }} />
          {task.optional && <Chip size="small" label="Optional" variant="outlined" sx={{ borderStyle: 'dashed' }} />}
          {task.overdue && <Chip size="small" color="error" label="Overdue" />}
          <Box sx={{ flex: 1 }} />
          <Tooltip title="Close (Esc)">
            <IconButton aria-label="Close" onClick={onClose} size="small"><CloseRounded /></IconButton>
          </Tooltip>
        </Stack>

        <EditableName key={`${task.id}:${task.name}`} task={task} onSave={rename} />

        {refusal && (
          <Alert severity="warning" onClose={onDismissRefusal} role="alert">{refusal}</Alert>
        )}

        <Section title="Where it stands">
          <ToggleButtonGroup
            exclusive
            fullWidth
            size="small"
            value={task.status}
            onChange={changeStatus}
            aria-label="Status"
          >
            {STATUSES.map((status) => (
              <ToggleButton key={status} value={status} disabled={isStatusHeldBack(status)}>
                {STATE_LABELS[status]}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
          {isWaiting && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              Starts once {waitingOn.length === 1 ? 'this is' : 'these are'} done:{' '}
              {waitingOn.map((other) => (
                <TaskChip key={other.id} task={other} onClick={() => onSelect(other.id)} />
              ))}
            </Typography>
          )}
          {hasDays && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
              {task.startedOn && `Started ${formatDay(task.startedOn)}`}
              {hasBothDays && ' · '}
              {task.doneOn && `Done ${formatDay(task.doneOn)}`}
            </Typography>
          )}
        </Section>

        <Section title="Depends on">
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mb: task.dependsOn.length ? 1.25 : 0 }}>
            {task.dependsOn.map((dependsOnId) => taskById[dependsOnId] && (
              <TaskChip key={dependsOnId} task={taskById[dependsOnId]} onClick={() => onSelect(dependsOnId)}
                        onDelete={() => unlink(dependsOnId)} />
            ))}
          </Box>
          <Stack direction="row" spacing={1}>
            <Autocomplete
              sx={{ flex: 1 }}
              size="small"
              options={candidates}
              getOptionLabel={(option) => option.name}
              value={null}
              blurOnSelect
              onChange={link}
              renderInput={(params) => <TextField {...params} placeholder="Add a task it depends on" />}
              noOptionsText="No task can come before this one"
            />
            <Tooltip title="A new task this one depends on">
              <IconButton aria-label="Add a new task this one depends on"
                          onClick={addTaskBefore}>
                <AddRounded />
              </IconButton>
            </Tooltip>
          </Stack>
        </Section>

        {!isGoal && (
          <Section title="Leads to">
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, alignItems: 'center' }}>
              {task.dependents.map((dependentId) => taskById[dependentId] && (
                <TaskChip key={dependentId} task={taskById[dependentId]} onClick={() => onSelect(dependentId)} />
              ))}
              <Button size="small" startIcon={<AddRounded />} onClick={addTaskAfter}>
                New task after it
              </Button>
            </Box>
            <FormControlLabel
              sx={{ mt: 1 }}
              control={<Switch checked={task.optional} onChange={setOptional} />}
              label={<Typography variant="body2">Optional - never holds anything back</Typography>}
            />
          </Section>
        )}

        <Divider />

        <Section title="Triangle" hint="Time, capacity and quality - what the retrospective weighs it by">
          <Stack spacing={2}>
            <DeadlineField key={`${task.id}:${task.deadline}`} task={task} taskById={taskById} onSave={setDeadline} />

            <Autocomplete
              multiple
              freeSolo
              size="small"
              options={knownOwners}
              value={task.owners}
              onChange={setOwners}
              renderInput={(params) => (
                <TextField {...params} label="Capacity - who does it"
                           placeholder={task.owners.length ? '' : 'Type a name, Enter'}
                           slotProps={withIconFirst(params, GroupsRounded)} />
              )}
            />

            <FeaturesField task={task} onSave={setFeatures} />
          </Stack>
        </Section>

        <Divider />

        <NotesField key={`${task.id}:${task.notes}`} task={task} onSave={setNotes} />

        <Box>
          <Button color="error" startIcon={<DeleteOutlineRounded />} onClick={askToRemove}>
            Remove {isGoal ? 'goal' : 'task'}
          </Button>
        </Box>
      </Stack>

      <DoneDialog
        open={isDoneAsked}
        task={task}
        onCancel={cancelDone}
        onConfirm={confirmDone}
      />

      <ConfirmDialog
        open={isRemoveAsked}
        title={`Remove '${task.name}'?`}
        confirmLabel="Remove"
        isDangerous
        onCancel={cancelRemove}
        onConfirm={remove}
      >
        {task.dependents.length > 0
          ? 'The tasks that depend on it stop depending on it. This cannot be undone.'
          : 'This cannot be undone.'}
      </ConfirmDialog>
    </Box>
  );
}

function Section({ title, hint, children }) {
  return (
    <Box component="section">
      <Typography variant="overline" color="text.secondary" component="h3" sx={{ lineHeight: 2 }}>{title}</Typography>
      {hint && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: -0.5, mb: 1 }}>{hint}</Typography>}
      {children}
    </Box>
  );
}

function TaskChip({ task, onClick, onDelete }) {
  const theme = useTheme();
  const colors = theme.palette.task[task.state];
  return (
    <Chip
      size="small"
      onClick={onClick}
      onDelete={onDelete}
      label={task.name}
      icon={(
        <Box component="span" sx={{
          width: 10,
          height: 10,
          borderRadius: '50%',
          bgcolor: colors.fill,
          border: `1.5px solid ${colors.ring}`,
          ml: '8px !important',
        }} />
      )}
      sx={{ maxWidth: 260, m: 0.25, bgcolor: alpha(theme.palette.primary.main, 0.06) }}
    />
  );
}

function EditableName({ task, onSave }) {
  const { name, changeName, save, leaveOnEnter } = useEditableName(task, onSave);
  return (
    <TextField
      variant="standard"
      value={name}
      multiline
      fullWidth
      onChange={changeName}
      onBlur={save}
      onKeyDown={leaveOnEnter}
      slotProps={{
        htmlInput: { 'aria-label': 'Name', maxLength: MAX_NAME_LENGTH },
        input: { disableUnderline: false, sx: { fontSize: 22, fontWeight: 700, letterSpacing: '-0.01em' } },
      }}
    />
  );
}

function DeadlineField({ task, taskById, onSave }) {
  const {
    deadline, range, allowedDays, changeDeadline, saveTyped, saveOnEnter, clear,
  } = useDeadlineField(task, taskById, onSave);

  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
      <TextField
        type="date"
        label="Time - deadline"
        value={deadline}
        fullWidth
        onChange={changeDeadline}
        onBlur={saveTyped}
        onKeyDown={saveOnEnter}
        helperText={allowedDays}
        slotProps={{
          inputLabel: { shrink: true },
          htmlInput: { min: range.earliest ?? undefined, max: range.latest ?? undefined },
          input: { startAdornment: <EventRounded fontSize="small" sx={{ color: 'text.secondary', mr: 1 }} /> },
        }}
      />
      {task.deadline && (
        <Tooltip title="No deadline">
          <IconButton aria-label="Clear the deadline" onClick={clear}>
            <CloseRounded />
          </IconButton>
        </Tooltip>
      )}
    </Stack>
  );
}

function FeaturesField({ task, onSave }) {
  const { names, showsDelivered, changeNames, markDelivered } = useFeaturesField(task, onSave);
  return (
    <Box>
      <Autocomplete
        multiple
        freeSolo
        size="small"
        options={[]}
        value={names}
        onChange={changeNames}
        renderInput={(params) => (
          <TextField {...params} label="Quality - what it delivers"
                     placeholder={names.length ? '' : 'Type a feature, Enter'}
                     slotProps={withIconFirst(params, VerifiedRounded)} />
        )}
      />
      {showsDelivered && (
        <Box sx={{ mt: 1 }}>
          <Typography variant="caption" color="text.secondary">Delivered</Typography>
          {task.features.map((feature) => (
            <FormControlLabel
              key={feature.name}
              sx={{ display: 'flex' }}
              control={(
                <Checkbox size="small" checked={feature.delivered === true}
                          onChange={(event) => markDelivered(feature, event.target.checked)} />
              )}
              label={<Typography variant="body2">{feature.name}</Typography>}
            />
          ))}
        </Box>
      )}
    </Box>
  );
}

function NotesField({ task, onSave }) {
  const { notes, changeNotes, save } = useNotesField(task, onSave);
  return (
    <TextField
      label="Notes"
      multiline
      minRows={4}
      maxRows={16}
      fullWidth
      value={notes}
      onChange={changeNotes}
      onBlur={save}
      placeholder="Anything worth keeping about it"
    />
  );
}

/** Puts an icon before the chips an autocomplete's input already shows. */
function withIconFirst(params, Icon) {
  return {
    ...params.slotProps,
    input: {
      ...params.slotProps?.input,
      startAdornment: (
        <>
          <Icon fontSize="small" sx={{ color: 'text.secondary', ml: 0.5 }} />
          {params.slotProps?.input?.startAdornment}
        </>
      ),
    },
  };
}
