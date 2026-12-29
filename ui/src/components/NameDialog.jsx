import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import TextField from '@mui/material/TextField';
import { MAX_NAME_LENGTH } from '../api/plannerModel';
import useNameDialog from './useNameDialog';

/** Asks for one name, such as a plan's new name; onSubmit answers the API's { ok, errors }. */
export default function NameDialog({ open, title, label, text, initialName, submitLabel, onClose, onSubmit }) {
  const { name, changeName, errors, canSubmit, submit } = useNameDialog({ open, initialName, onClose, onSubmit });

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth
            slotProps={{ paper: { component: 'form', onSubmit: submit } }}>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        {text && <DialogContentText sx={{ mb: 2 }}>{text}</DialogContentText>}
        <TextField autoFocus fullWidth required label={label} value={name}
                   onChange={changeName} slotProps={{ htmlInput: { maxLength: MAX_NAME_LENGTH } }}
                   sx={{ mt: text ? 0 : 1 }} />
        {errors.length > 0 && <Alert severity="warning" role="alert" sx={{ mt: 2 }}>{errors.join(' ')}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="contained" disabled={!canSubmit}>{submitLabel}</Button>
      </DialogActions>
    </Dialog>
  );
}
