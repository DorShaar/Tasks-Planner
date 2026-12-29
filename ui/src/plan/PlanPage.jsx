import { ReactFlowProvider } from '@xyflow/react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import LinearProgress from '@mui/material/LinearProgress';
import ListItemIcon from '@mui/material/ListItemIcon';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import ArchiveRounded from '@mui/icons-material/ArchiveRounded';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import DriveFileRenameOutlineRounded from '@mui/icons-material/DriveFileRenameOutlineRounded';
import FolderRounded from '@mui/icons-material/FolderRounded';
import MoreVertRounded from '@mui/icons-material/MoreVertRounded';
import UnarchiveRounded from '@mui/icons-material/UnarchiveRounded';
import { PlanTab } from '../address';
import PlanBoard from '../board/PlanBoard';
import ConfirmDialog from '../components/ConfirmDialog';
import NameDialog from '../components/NameDialog';
import TopBar from '../components/TopBar';
import AddTaskDialog from '../graph/AddTaskDialog';
import PlanGraph from '../graph/PlanGraph';
import TaskPanel from '../panel/TaskPanel';
import Retrospective from '../retrospective/Retrospective';
import usePlanPage, { PlanDialog } from './usePlanPage';

const BAR_CHIP_STYLE = {
  ml: 1,
  height: 20,
  color: 'inherit',
  bgcolor: alpha('#FFFFFF', 0.16),
  '& .MuiChip-icon': { color: 'inherit', fontSize: 14 },
};

/** Shows one plan's graph or its board, with the picked task's panel, or its retrospective. */
export default function PlanPage({ planId, tab, onTab, onHome, onSettings }) {
  const {
    plan, loadErrors, isLoading, selectedId, selectedTask, refusal, addRequest, menuAnchor, openDialog, actions,
    select, closePanel, dismissRefusal, closeAddTask, addTask, openMenu, closeMenu, openFromMenu, archiveFromMenu,
    closeDialog, rename, saveAsTemplate, remove,
  } = usePlanPage({ planId, onHome });

  return (
    <Box sx={{ height: '100dvh', display: 'flex', flexDirection: 'column' }}>
      <TopBar onHome={onHome} onSettings={onSettings}>
        {plan && (
          <>
            <Divider orientation="vertical" flexItem sx={{ borderColor: 'rgba(255,255,255,0.2)', my: 1.5 }} />
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="subtitle1" component="h1" noWrap sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                {plan.name}
                {plan.summary.complete && (
                  <Chip size="small" label="Done" icon={<CheckCircleRounded />} sx={BAR_CHIP_STYLE} />
                )}
                {plan.archived && <Chip size="small" label="Archived" icon={<ArchiveRounded />} sx={BAR_CHIP_STYLE} />}
              </Typography>
              <Typography variant="caption" noWrap sx={{ opacity: 0.75, display: 'flex', alignItems: 'center', gap: 0.5 }}>
                <FolderRounded sx={{ fontSize: 14 }} aria-hidden /> {plan.directory}
              </Typography>
            </Box>
            <Tabs
              value={tab}
              onChange={(event, value) => onTab(value)}
              textColor="inherit"
              sx={{ ml: 2, '& .MuiTabs-indicator': { bgcolor: 'currentColor', height: 3, borderRadius: 3 } }}
            >
              <Tab value={PlanTab.Plan} label="Plan" />
              <Tab value={PlanTab.Board} label="Board" />
              <Tab value={PlanTab.Retrospective} label="Retrospective" />
            </Tabs>
          </>
        )}
        <Box sx={{ flex: 1 }} />
        {plan && (
          <Tooltip title="More">
            <IconButton color="inherit" aria-label="More" onClick={openMenu}>
              <MoreVertRounded />
            </IconButton>
          </Tooltip>
        )}
      </TopBar>

      <Menu anchorEl={menuAnchor} open={menuAnchor !== null} onClose={closeMenu}>
        <MenuItem onClick={() => openFromMenu(PlanDialog.Rename)}>
          <ListItemIcon><DriveFileRenameOutlineRounded fontSize="small" /></ListItemIcon>Rename plan
        </MenuItem>
        <MenuItem onClick={() => openFromMenu(PlanDialog.Template)}>
          <ListItemIcon><ContentCopyRounded fontSize="small" /></ListItemIcon>Save as template
        </MenuItem>
        <MenuItem onClick={archiveFromMenu}>
          <ListItemIcon>
            {plan?.archived ? <UnarchiveRounded fontSize="small" /> : <ArchiveRounded fontSize="small" />}
          </ListItemIcon>
          {plan?.archived ? 'Unarchive plan' : 'Archive plan'}
        </MenuItem>
        <Divider />
        <MenuItem onClick={() => openFromMenu(PlanDialog.Remove)} sx={{ color: 'error.main' }}>
          <ListItemIcon><DeleteOutlineRounded fontSize="small" color="error" /></ListItemIcon>Remove plan
        </MenuItem>
      </Menu>

      <Box sx={{ flex: 1, minHeight: 0, display: 'flex' }}>
        {isLoading && <LinearProgress sx={{ width: '100%' }} />}
        {loadErrors.length > 0 && (
          <Stack spacing={2} sx={{ p: 4, maxWidth: 640 }}>
            <Alert severity="error">{loadErrors.join(' ')}</Alert>
            <Box><Button onClick={onHome}>Back to the plans</Button></Box>
          </Stack>
        )}

        {plan && tab !== PlanTab.Retrospective && (
          <>
            <Box sx={{ flex: 1, minWidth: 0, position: 'relative' }}>
              {tab === PlanTab.Board ? (
                <PlanBoard
                  plan={plan}
                  selectedId={selectedId}
                  onSelect={select}
                  onSetStatus={actions.setStatus}
                  onAddTask={actions.addTask}
                />
              ) : (
                <ReactFlowProvider>
                  <PlanGraph
                    plan={plan}
                    selectedId={selectedId}
                    onSelect={select}
                    onLink={actions.link}
                    onUnlink={actions.unlink}
                    onAddTask={actions.addTask}
                  />
                </ReactFlowProvider>
              )}
            </Box>
            {selectedTask && (
              <TaskPanel
                plan={plan}
                task={selectedTask}
                refusal={refusal}
                onDismissRefusal={dismissRefusal}
                onClose={closePanel}
                onSelect={select}
                actions={actions}
              />
            )}
          </>
        )}

        {plan && tab === PlanTab.Retrospective && <Retrospective plan={plan} />}
      </Box>

      {plan && (
        <>
          <AddTaskDialog request={addRequest} plan={plan} onClose={closeAddTask} onAdd={addTask} />

          <NameDialog
            open={openDialog === PlanDialog.Rename}
            title="Rename the plan"
            label="Plan"
            initialName={plan.name}
            submitLabel="Rename"
            onClose={closeDialog}
            onSubmit={rename}
          />

          <NameDialog
            open={openDialog === PlanDialog.Template}
            title="Save as template"
            label="Template"
            text={'Keeps the goals and tasks, how they depend on each other, owners, features and notes. Every task '
              + 'starts as to do, and deadlines are kept as days before the plan\'s last one.'}
            initialName={plan.name}
            submitLabel="Save template"
            onClose={closeDialog}
            onSubmit={saveAsTemplate}
          />

          <ConfirmDialog
            open={openDialog === PlanDialog.Remove}
            title={`Remove '${plan.name}'?`}
            confirmLabel="Remove plan"
            isDangerous
            onCancel={closeDialog}
            onConfirm={remove}
          >
            {`Removes the plan's file from '${plan.directory}'. The folder and every other file in it stay where `
              + 'they are.'}
          </ConfirmDialog>
        </>
      )}
    </Box>
  );
}
