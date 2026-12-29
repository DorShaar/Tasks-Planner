import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Typography from '@mui/material/Typography';

/** Shows the host folder the plans live in. The container cannot change its own mount, so it is not changed here. */
export default function SettingsDialog({ open, settings, onClose }) {
  const plansFolder = settings?.plansFolder;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Settings</DialogTitle>
      <DialogContent>
        <Typography variant="overline" color="text.secondary">Plans folder</Typography>
        <Typography variant="body2" sx={{ mb: 1 }}>
          {plansFolder
            ? <>In use: <Path>{plansFolder}</Path></>
            : 'The planner was not told which folder of this machine it uses.'}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          To use another folder, change the one the planner&apos;s docker-compose file mounts and start it again.
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}

function Path({ children }) {
  return (
    <Box component="code" sx={{ fontFamily: 'monospace', fontSize: '0.9em', overflowWrap: 'anywhere' }}>
      {children}
    </Box>
  );
}
