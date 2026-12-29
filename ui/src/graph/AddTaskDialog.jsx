import Alert from '@mui/material/Alert';
import Autocomplete from '@mui/material/Autocomplete';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import { MAX_NAME_LENGTH, TaskKind } from '../api/plannerModel';
import useAddTaskDialog from './useAddTaskDialog';

/**
 * Asks for a new task or goal and where it goes: after the tasks it depends on and before the ones that depend on it.
 * Both can be left empty and drawn on the graph afterwards.
 */
export default function AddTaskDialog({ request, plan, onClose, onAdd }) {
  const {
    name, after, before, errors, isGoal, workTasks, canAdd, changeName, pickAfter, pickBefore, submit,
  } = useAddTaskDialog({ request, plan, onClose, onAdd });

  return (
    <Dialog open={request !== null} onClose={onClose} maxWidth="sm" fullWidth
            slotProps={{ paper: { component: 'form', onSubmit: submit } }}>
      <DialogTitle>{isGoal ? 'Add a goal' : 'Add a task'}</DialogTitle>
      <DialogContent>
        <Stack spacing={2.5} sx={{ pt: 1 }}>
          <TextField
            autoFocus
            required
            label={isGoal ? 'Goal' : 'Task'}
            placeholder={isGoal ? 'What done looks like' : 'What has to be done'}
            value={name}
            onChange={changeName}
            slotProps={{ htmlInput: { maxLength: MAX_NAME_LENGTH } }}
          />
          <Autocomplete
            multiple
            options={workTasks}
            value={after}
            onChange={pickAfter}
            getOptionLabel={(task) => task.name}
            isOptionEqualToValue={(option, value) => option.id === value.id}
            renderInput={(params) => (
              <TextField {...params} label="Comes after"
                         helperText={isGoal ? 'What it takes - the tasks that lead to this goal' : 'The tasks it depends on'} />
            )}
          />
          {!isGoal && (
            <Autocomplete
              multiple
              options={plan.tasks}
              value={before}
              onChange={pickBefore}
              getOptionLabel={(task) => (task.kind === TaskKind.Goal ? `${task.name} (goal)` : task.name)}
              isOptionEqualToValue={(option, value) => option.id === value.id}
              renderInput={(params) => (
                <TextField {...params} label="Comes before" helperText="The tasks and goals that depend on it" />
              )}
            />
          )}
          {errors.length > 0 && <Alert severity="warning" role="alert">{errors.join(' ')}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="contained" disabled={!canAdd}>Add</Button>
      </DialogActions>
    </Dialog>
  );
}
