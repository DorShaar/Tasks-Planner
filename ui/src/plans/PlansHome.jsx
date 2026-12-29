import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardActionArea from '@mui/material/CardActionArea';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { alpha, useTheme } from '@mui/material/styles';
import AccountTreeRounded from '@mui/icons-material/AccountTreeRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import ArchiveRounded from '@mui/icons-material/ArchiveRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded';
import EventRounded from '@mui/icons-material/EventRounded';
import FlagRounded from '@mui/icons-material/FlagRounded';
import FolderRounded from '@mui/icons-material/FolderRounded';
import UnarchiveRounded from '@mui/icons-material/UnarchiveRounded';
import ViewQuiltRounded from '@mui/icons-material/ViewQuiltRounded';
import { TaskState } from '../api/plannerModel';
import ConfirmDialog from '../components/ConfirmDialog';
import TopBar from '../components/TopBar';
import { STATE_LABELS, formatDay, plural } from '../format';
import NewPlanDialog from './NewPlanDialog';
import usePlansHome from './usePlansHome';

const COUNTED_STATES = [TaskState.InProgress, TaskState.Blocked, TaskState.OnHold, TaskState.Todo];
const BAR_STATES = [TaskState.Done, TaskState.InProgress, TaskState.OnHold, TaskState.Blocked, TaskState.Todo];

/** Lists every plan in the plans folder and the templates a new one can start from. */
export default function PlansHome({ onOpen, onHome, onSettings }) {
  const {
    templates, errors, activePlans, archivedPlans, isLoading, hasNoPlans, isEveryPlanArchived, isArchivedShown,
    isNewPlanOpen, newPlanTemplateId, templateToRemove, archive, unarchive, startBlankPlan, startPlanFromTemplate,
    closeNewPlan, openCreatedPlan, askToRemoveTemplate, cancelRemovingTemplate, removeTemplate, toggleArchivedShown,
  } = usePlansHome(onOpen);

  return (
    <Box sx={{ minHeight: '100dvh' }}>
      <TopBar onHome={onHome} onSettings={onSettings} />
      {isLoading && <LinearProgress />}

      <Stack spacing={5} sx={{ p: { xs: 2, md: 5 }, maxWidth: 1240, mx: 'auto' }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'flex-end' } }}>
          <Box sx={{ flex: 1 }}>
            <Typography variant="h4" component="h1">Plans</Typography>
            <Typography color="text.secondary" sx={{ mt: 0.5 }}>
              A goal, and the tasks that lead to it - each plan in a folder of its own.
            </Typography>
          </Box>
          <Button variant="contained" size="large" startIcon={<AddRounded />} onClick={startBlankPlan}>
            New plan
          </Button>
        </Stack>

        {errors.length > 0 && <Alert severity="error">{errors.join(' ')}</Alert>}

        {hasNoPlans && <EmptyState onNew={startBlankPlan} />}

        {activePlans.length > 0 && (
          <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))' }}>
            {activePlans.map((plan) => (
              <PlanCard key={plan.id ?? plan.directory} plan={plan} onOpen={onOpen} onArchive={() => archive(plan)} />
            ))}
          </Box>
        )}
        {isEveryPlanArchived && (
          <Typography color="text.secondary">Every plan is archived.</Typography>
        )}

        {templates.length > 0 && (
          <Box component="section">
            <Typography variant="h6" component="h2" sx={{ mb: 0.5 }}>Templates</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              The shape of a plan you make again and again. Save one from a plan&apos;s menu.
            </Typography>
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}>
              {templates.map((template) => (
                <TemplateCard key={template.id} template={template}
                              onUse={() => startPlanFromTemplate(template)}
                              onRemove={() => askToRemoveTemplate(template)} />
              ))}
            </Box>
          </Box>
        )}

        {archivedPlans.length > 0 && (
          <Box component="section">
            <Button
              color="inherit"
              onClick={toggleArchivedShown}
              aria-expanded={isArchivedShown}
              endIcon={<ExpandMoreRounded sx={{
                transition: 'transform 160ms ease',
                transform: isArchivedShown ? 'rotate(180deg)' : 'none',
              }} />}
              sx={{ color: 'text.secondary', px: 1, ml: -1 }}
            >
              {`Archived (${archivedPlans.length})`}
            </Button>
            {isArchivedShown && (
              <Box sx={{ mt: 2, display: 'grid', gap: 2.5, gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))' }}>
                {archivedPlans.map((plan) => (
                  <PlanCard key={plan.id} plan={plan} onOpen={onOpen} onArchive={() => unarchive(plan)} />
                ))}
              </Box>
            )}
          </Box>
        )}
      </Stack>

      <NewPlanDialog
        open={isNewPlanOpen}
        templates={templates}
        initialTemplateId={newPlanTemplateId}
        onClose={closeNewPlan}
        onCreated={openCreatedPlan}
      />

      <ConfirmDialog
        open={templateToRemove !== null}
        title={`Remove the template '${templateToRemove?.name}'?`}
        confirmLabel="Remove template"
        isDangerous
        onCancel={cancelRemovingTemplate}
        onConfirm={removeTemplate}
      >
        Plans made from it are not touched.
      </ConfirmDialog>
    </Box>
  );
}

function PlanCard({ plan, onOpen, onArchive }) {
  const theme = useTheme();
  if (!plan.id) {
    return (
      <Card sx={{ p: 2.5 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{plan.directory}</Typography>
        <Alert severity="error" sx={{ mt: 1.5 }}>{`Its plan.json cannot be read: ${plan.error}`}</Alert>
      </Card>
    );
  }

  const { summary } = plan;
  const total = summary.tasks + summary.goals;
  const done = summary.done + summary.goalsDone;
  const archiveLabel = plan.archived ? 'Unarchive' : 'Archive';
  return (
    <Card sx={{
      position: 'relative',
      ...(summary.complete && { borderColor: alpha(theme.palette.success.main, 0.55) }),
      opacity: plan.archived ? 0.72 : 1,
      transition: 'transform 140ms ease, box-shadow 140ms ease, border-color 140ms ease, opacity 140ms ease',
      '&:hover': {
        opacity: 1,
        transform: 'translateY(-2px)',
        borderColor: alpha(theme.palette.primary.main, 0.45),
        boxShadow: `0 10px 28px ${alpha(theme.palette.primary.main, 0.12)}`,
      },
    }}>
      <CardActionArea onClick={() => onOpen(plan.id)} sx={{ p: 2.5, height: '100%', alignItems: 'stretch' }}>
        <Stack spacing={1.5} sx={{ height: '100%' }}>
          <Box sx={{ pr: 4 }}>
            <Typography variant="h6" component="h2" sx={{ lineHeight: 1.25 }}>{plan.name}</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <FolderRounded sx={{ fontSize: 14 }} aria-hidden /> {plan.directory}
            </Typography>
          </Box>

          <Stack spacing={0.5}>
            {plan.goals.map((goal) => (
              <Typography key={goal} variant="body2" sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                <FlagRounded sx={{ fontSize: 16, color: 'primary.main' }} aria-hidden /> {goal}
              </Typography>
            ))}
          </Stack>

          <Box sx={{ flex: 1 }} />

          <Box>
            <Stack direction="row" sx={{ justifyContent: 'space-between', mb: 0.75 }}>
              <Typography variant="caption" color="text.secondary">{done} of {total} done</Typography>
              <Typography variant="caption" color="text.secondary">
                {plural(summary.goalsDone, 'goal')} of {summary.goals} reached
              </Typography>
            </Stack>
            <StateBar summary={summary} />
          </Box>

          <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 0.75 }} useFlexGap>
            {summary.complete && (
              <Chip size="small" color="success" icon={<CheckCircleRounded />}
                    label={`Done ${formatDay(summary.completedOn)}`} />
            )}
            {COUNTED_STATES.filter((state) => summary[state] > 0).map((state) => (
              <Chip key={state} size="small" variant="outlined"
                    icon={<Dot color={theme.palette.task[state]} />}
                    label={`${summary[state]} ${STATE_LABELS[state].toLowerCase()}`} />
            ))}
            {summary.overdue > 0 && <Chip size="small" color="error" label={`${summary.overdue} overdue`} />}
            {summary.nextDeadline && (
              <Chip size="small" variant="outlined" icon={<EventRounded />} label={`Next ${formatDay(summary.nextDeadline)}`} />
            )}
          </Stack>
        </Stack>
      </CardActionArea>
      <Tooltip title={plan.archived ? 'Bring it back among the plans' : 'Archive - keep it off this list'}>
        <IconButton size="small" aria-label={`${archiveLabel} ${plan.name}`} onClick={onArchive}
                    sx={{ position: 'absolute', top: 12, right: 12, color: 'text.secondary' }}>
          {plan.archived ? <UnarchiveRounded fontSize="small" /> : <ArchiveRounded fontSize="small" />}
        </IconButton>
      </Tooltip>
    </Card>
  );
}

/** Splits the tasks by where they stand, done first, into one thin bar with its figures in chips under it. */
function StateBar({ summary }) {
  const theme = useTheme();
  const parts = BAR_STATES
    .map((state) => ({ state, count: summary[state] }))
    .filter((part) => part.count > 0);
  const total = parts.reduce((sum, part) => sum + part.count, 0);
  if (!total) {
    return <Box sx={{ height: 8, borderRadius: 4, bgcolor: 'action.hover' }} />;
  }
  return (
    <Box
      role="img"
      aria-label={parts.map((part) => `${part.count} ${STATE_LABELS[part.state].toLowerCase()}`).join(', ')}
      sx={{ display: 'flex', gap: '2px', height: 8 }}
    >
      {parts.map((part) => (
        <Box key={part.state} sx={{
          flex: part.count,
          borderRadius: 4,
          bgcolor: theme.palette.task[part.state].fill,
          border: `1px solid ${theme.palette.task[part.state].ring}`,
          boxShadow: glowOf(theme.palette.task[part.state], 8),
        }} />
      ))}
    </Box>
  );
}

function Dot({ color }) {
  return (
    <Box component="span" sx={{
      width: 10,
      height: 10,
      borderRadius: '50%',
      bgcolor: color.fill,
      border: `1.5px solid ${color.ring}`,
      boxShadow: glowOf(color, 6),
      ml: '8px !important',
    }} />
  );
}

/** A state glows in the dark and not in the light. */
function glowOf(colors, blur) {
  return colors.glow ? `0 0 ${blur}px ${alpha(colors.glow, 0.7)}` : 'none';
}

function TemplateCard({ template, onUse, onRemove }) {
  return (
    <Card sx={{ p: 2, display: 'flex', alignItems: 'center', gap: 1.5 }}>
      <ViewQuiltRounded color="primary" aria-hidden />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="subtitle2" noWrap>{template.name}</Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }} noWrap>
          {plural(template.goals.length, 'goal')}, {plural(template.tasks, 'task')}
          {template.hasDeadlines ? ', with deadlines' : ''} · from {template.fromPlan}
        </Typography>
      </Box>
      <Button size="small" onClick={onUse}>Use</Button>
      <Tooltip title="Remove the template">
        <IconButton size="small" aria-label={`Remove the template ${template.name}`} onClick={onRemove}>
          <DeleteOutlineRounded fontSize="small" />
        </IconButton>
      </Tooltip>
    </Card>
  );
}

function EmptyState({ onNew }) {
  const theme = useTheme();
  return (
    <Card sx={{ p: { xs: 4, md: 6 }, textAlign: 'center', borderStyle: 'dashed' }}>
      <Box sx={{
        width: 72,
        height: 72,
        mx: 'auto',
        mb: 2,
        borderRadius: '50%',
        display: 'grid',
        placeItems: 'center',
        bgcolor: alpha(theme.palette.primary.main, 0.1),
        color: 'primary.main',
      }}>
        <AccountTreeRounded sx={{ fontSize: 36 }} />
      </Box>
      <Typography variant="h6">No plans yet</Typography>
      <Typography color="text.secondary" sx={{ mt: 0.5, mb: 3, maxWidth: 440, mx: 'auto' }}>
        Pick a folder for it, say what done looks like, then the tasks that get there.
      </Typography>
      <Button variant="contained" startIcon={<AddRounded />} onClick={onNew}>New plan</Button>
    </Card>
  );
}
