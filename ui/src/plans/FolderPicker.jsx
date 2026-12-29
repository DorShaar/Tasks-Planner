import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Link from '@mui/material/Link';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import ArrowUpwardRounded from '@mui/icons-material/ArrowUpwardRounded';
import CreateNewFolderRounded from '@mui/icons-material/CreateNewFolderRounded';
import FolderRounded from '@mui/icons-material/FolderRounded';
import HomeRounded from '@mui/icons-material/HomeRounded';
import { MAX_FOLDER_NAME_LENGTH } from '../api/plannerModel';
import useFolderPicker, { PLANS_FOLDER_PATH } from './useFolderPicker';

/**
 * Picks the plan's working directory inside the plans folder: the folder you are in is the one picked. A folder that
 * holds a plan, or is inside one, cannot take another.
 */
export default function FolderPicker({ onPicked }) {
  const theme = useTheme();
  const { listing, errors, newName, segments, hasParent, canMake, open, make, changeNewName } = useFolderPicker(onPicked);

  return (
    <Stack spacing={2}>
      <Breadcrumbs aria-label="Where you are in the plans folder">
        <Link component="button" type="button" underline="hover" onClick={() => open(PLANS_FOLDER_PATH)}
              sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          <HomeRounded fontSize="small" /> Plans folder
        </Link>
        {segments.map((segment, index) => {
          const path = segments.slice(0, index + 1).join('/');
          return index === segments.length - 1
            ? <Typography key={path} color="text.primary" sx={{ fontWeight: 600 }}>{segment}</Typography>
            : <Link key={path} component="button" type="button" underline="hover" onClick={() => open(path)}>{segment}</Link>;
        })}
      </Breadcrumbs>

      <Box sx={{ border: `1px solid ${theme.palette.divider}`, borderRadius: 2, maxHeight: 280, overflowY: 'auto' }}>
        <List dense disablePadding aria-label="Folders">
          {hasParent && (
            <ListItemButton onClick={() => open(listing.parent)}>
              <ListItemIcon><ArrowUpwardRounded /></ListItemIcon>
              <ListItemText primary="Up one folder" />
            </ListItemButton>
          )}
          {listing?.directories.map((directory) => (
            <ListItemButton key={directory.path} onClick={() => open(directory.path)} disabled={directory.hasPlan}>
              <ListItemIcon><FolderRounded sx={{ color: directory.hasPlan ? 'text.disabled' : 'warning.main' }} /></ListItemIcon>
              <ListItemText primary={directory.name} />
              {directory.hasPlan && <Chip size="small" label="has a plan" />}
            </ListItemButton>
          ))}
          {listing && listing.directories.length === 0 && (
            <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>No folders here yet.</Typography>
          )}
        </List>
      </Box>

      <Stack direction="row" spacing={1} component="form" onSubmit={make}>
        <TextField
          size="small"
          fullWidth
          label={`New folder in ${listing?.path ? `'${listing.name}'` : 'the plans folder'}`}
          value={newName}
          onChange={changeNewName}
          slotProps={{ htmlInput: { maxLength: MAX_FOLDER_NAME_LENGTH } }}
        />
        <Button type="submit" variant="outlined" startIcon={<CreateNewFolderRounded />} disabled={!canMake}
                sx={{ whiteSpace: 'nowrap' }}>
          Make folder
        </Button>
      </Stack>

      {errors.length > 0 && <Alert severity="warning" role="alert">{errors.join(' ')}</Alert>}
      {listing && <FolderAlert listing={listing} />}
    </Stack>
  );
}

function FolderAlert({ listing }) {
  if (listing.canHoldPlan) {
    return <Alert severity="success" icon={<FolderRounded />}>The plan will live in <b>{listing.path}</b>.</Alert>;
  }
  if (listing.path) {
    return (
      <Alert severity="info">
        This folder cannot take a plan: it holds one, is inside one, or has one in it. Pick another.
      </Alert>
    );
  }
  return <Alert severity="info">Each plan lives in a folder of its own. Open one, or make one here.</Alert>;
}
