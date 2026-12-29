import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import Typography from '@mui/material/Typography';
import useDoneDialog from './useDoneDialog';

/** Asks which features a task delivered when it is marked done, for the retrospective's quality column. */
export default function DoneDialog({ open, task, onCancel, onConfirm }) {
  const { deliveredByName, isDelivered, markDelivered } = useDoneDialog({ open, task });

  return (
    <Dialog open={open} onClose={onCancel} maxWidth="xs" fullWidth>
      <DialogTitle>Mark '{task.name}' done</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Which of its features were delivered?</Typography>
        {task.features.map((feature) => (
          <FormControlLabel
            key={feature.name}
            sx={{ display: 'flex' }}
            control={(
              <Checkbox checked={isDelivered(feature)}
                        onChange={(event) => markDelivered(feature, event.target.checked)} />
            )}
            label={feature.name}
          />
        ))}
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel}>Cancel</Button>
        <Button variant="contained" color="success" onClick={() => onConfirm(deliveredByName)}>Done</Button>
      </DialogActions>
    </Dialog>
  );
}
