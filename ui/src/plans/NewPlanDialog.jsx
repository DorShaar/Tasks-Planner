import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import Step from '@mui/material/Step';
import StepLabel from '@mui/material/StepLabel';
import Stepper from '@mui/material/Stepper';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import AddRounded from '@mui/icons-material/AddRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import FlagRounded from '@mui/icons-material/FlagRounded';
import RadioButtonUncheckedRounded from '@mui/icons-material/RadioButtonUncheckedRounded';
import { MAX_NAME_LENGTH } from '../api/plannerModel';
import { plural } from '../format';
import FolderPicker from './FolderPicker';
import useNewPlanDialog, { NewPlanStep, PlanSource } from './useNewPlanDialog';

const STEPS = ['Working directory', 'Goals', 'Tasks'];
const TEMPLATE_NOTE = <Typography variant="caption">from the template</Typography>;

/**
 * Makes a new plan in three steps: where it lives, what done looks like, and the tasks that get there. A template fills
 * in the goals and tasks, its deadlines counted back from the plan's last day.
 */
export default function NewPlanDialog({ open, templates, initialTemplateId, onClose, onCreated }) {
  const {
    step, lastStep, name, source, goals, tasks, templateId, template, endDate, errors, isBusy, isFromTemplate, canGoOn,
    isStepSkipped, pickFolder, changeName, changeSource, changeTemplate, changeEndDate, setGoals, setTasks, goBack,
    goOn, create,
  } = useNewPlanDialog({ open, templates, initialTemplateId, onCreated });

  return (
    <Dialog open={open} onClose={isBusy ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>New plan</DialogTitle>
      <DialogContent>
        <Stepper activeStep={step} alternativeLabel sx={{ mb: 3, mt: 1 }}>
          {STEPS.map((label, index) => (
            <Step key={label} completed={step > index} disabled={isStepSkipped(index)}>
              <StepLabel optional={isStepSkipped(index) ? TEMPLATE_NOTE : undefined}>
                {label}
              </StepLabel>
            </Step>
          ))}
        </Stepper>

        {step === NewPlanStep.Folder && <FolderPicker onPicked={pickFolder} />}

        {step === NewPlanStep.Goals && (
          <Stack spacing={2.5}>
            <TextField autoFocus required label="Plan" value={name} onChange={changeName}
                       slotProps={{ htmlInput: { maxLength: MAX_NAME_LENGTH } }} />
            <ToggleButtonGroup exclusive size="small" value={source} onChange={changeSource} aria-label="Start from">
              <ToggleButton value={PlanSource.Blank}>Start blank</ToggleButton>
              <ToggleButton value={PlanSource.Template} disabled={templates.length === 0}>From a template</ToggleButton>
            </ToggleButtonGroup>

            {!isFromTemplate && (
              <ListEditor
                items={goals}
                onChange={setGoals}
                icon={<FlagRounded color="primary" />}
                label="Goal"
                placeholder="What done looks like"
                addLabel="Another goal"
                hint="The plan's definition of done: one goal, or several."
              />
            )}

            {isFromTemplate && (
              <>
                <TextField select label="Template" value={templateId} onChange={changeTemplate}>
                  {templates.map((candidate) => (
                    <MenuItem key={candidate.id} value={candidate.id}>
                      {candidate.name} - {plural(candidate.goals.length, 'goal')}, {plural(candidate.tasks, 'task')}
                    </MenuItem>
                  ))}
                </TextField>
                {template?.hasDeadlines && (
                  <TextField
                    type="date"
                    required
                    label="Done by"
                    value={endDate}
                    onChange={changeEndDate}
                    helperText="The plan's last deadline: every other one is placed as many days before it as in the template."
                    slotProps={{ inputLabel: { shrink: true } }}
                  />
                )}
              </>
            )}
          </Stack>
        )}

        {step === NewPlanStep.Tasks && (
          <ListEditor
            items={tasks}
            onChange={setTasks}
            icon={<RadioButtonUncheckedRounded color="action" />}
            label="Task"
            placeholder="What has to be done"
            addLabel="Another task"
            hint={'The tasks that lead to the goals - as many as come to mind, more can be added later. On the graph, '
              + 'drag from one circle onto another to say what depends on what.'}
          />
        )}

        {errors.length > 0 && <Alert severity="warning" role="alert" sx={{ mt: 2 }}>{errors.join(' ')}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={isBusy}>Cancel</Button>
        <Box sx={{ flex: 1 }} />
        {step > NewPlanStep.Folder && <Button onClick={goBack} disabled={isBusy}>Back</Button>}
        {step < lastStep
          ? <Button variant="contained" disabled={!canGoOn} onClick={goOn}>Next</Button>
          : <Button variant="contained" disabled={!canGoOn || isBusy} onClick={create}>
            {isBusy ? 'Making it…' : 'Make the plan'}
          </Button>}
      </DialogActions>
    </Dialog>
  );
}

/** Lists short names one field each, and Enter in the last one adds the next. */
function ListEditor({ items, onChange, icon, label, placeholder, addLabel, hint }) {
  const { changeItem, addAfter, addItem, removeItem } = useListEditor(items, onChange);
  return (
    <Stack spacing={1.25}>
      <Typography variant="body2" color="text.secondary">{hint}</Typography>
      {items.map((item, index) => (
        <Stack key={index} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          {icon}
          <TextField
            fullWidth
            autoFocus={index === items.length - 1}
            label={`${label} ${index + 1}`}
            placeholder={placeholder}
            value={item}
            onChange={(event) => changeItem(index, event.target.value)}
            onKeyDown={(event) => addAfter(event, index)}
            slotProps={{ htmlInput: { maxLength: MAX_NAME_LENGTH } }}
          />
          <IconButton aria-label={`Remove ${label.toLowerCase()} ${index + 1}`} disabled={items.length === 1}
                      onClick={() => removeItem(index)}>
            <CloseRounded />
          </IconButton>
        </Stack>
      ))}
      <Box>
        <Button startIcon={<AddRounded />} onClick={addItem}>{addLabel}</Button>
      </Box>
    </Stack>
  );
}

function useListEditor(items, onChange) {
  const changeItem = (index, value) => onChange(items.map((item, at) => (at === index ? value : item)));
  const addItem = () => onChange([...items, '']);
  const removeItem = (index) => onChange(items.filter((_, at) => at !== index));

  const addAfter = (event, index) => {
    if (event.key !== 'Enter') {
      return;
    }
    event.preventDefault();
    const isLastFilled = index === items.length - 1 && items[index].trim() !== '';
    if (isLastFilled) {
      addItem();
    }
  };

  return { changeItem, addAfter, addItem, removeItem };
}
