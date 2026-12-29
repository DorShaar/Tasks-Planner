import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { alpha, useTheme } from '@mui/material/styles';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import FlagRounded from '@mui/icons-material/FlagRounded';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import WarningAmberRounded from '@mui/icons-material/WarningAmberRounded';
import { TaskKind, TaskStatus } from '../api/plannerModel';
import { STATE_LABELS, formatDay, lateness, plural } from '../format';
import useRetrospective from './useRetrospective';

/**
 * Shows how the plan went along each task's triangle of time, capacity and quality. The figures a retrospective starts
 * from, and whose tasks slipped, sit above the table.
 */
export default function Retrospective({ plan }) {
  const { retrospective, errors, stateOf } = useRetrospective(plan);

  if (errors.length) {
    return <Alert severity="error" sx={{ m: 4, height: 'fit-content' }}>{errors.join(' ')}</Alert>;
  }
  if (!retrospective) {
    return <LinearProgress sx={{ width: '100%' }} />;
  }

  const { summary, rows } = retrospective;
  return (
    <Box sx={{ flex: 1, overflowY: 'auto' }}>
      <Stack spacing={3} sx={{ p: { xs: 2, md: 4 }, maxWidth: 1280, mx: 'auto' }}>
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' } }}>
          <StatTile
            label="On time"
            value={summary.withDeadline ? `${summary.onTime} of ${summary.withDeadline}` : '-'}
            caption={summary.withDeadline
              ? 'of the tasks whose deadline has come'
              : 'No deadline has come yet'}
            part={summary.onTime}
            whole={summary.withDeadline}
            tone="success"
          />
          <StatTile
            label="Slipped"
            value={String(summary.slipped)}
            caption="done late, or still open past the day"
            tone={summary.slipped ? 'error' : 'success'}
          />
          <StatTile
            label="Done"
            value={`${summary.done} of ${rows.length}`}
            caption="tasks and goals"
            part={summary.done}
            whole={rows.length}
            tone="primary"
          />
          <StatTile
            label="Features delivered"
            value={summary.featuresPlanned ? `${summary.featuresDelivered} of ${summary.featuresPlanned}` : '-'}
            caption={summary.featuresPlanned ? 'of what the done tasks set out to deliver' : 'No done task lists features'}
            part={summary.featuresDelivered}
            whole={summary.featuresPlanned}
            tone="secondary"
          />
        </Box>

        {summary.owners.length > 0 && <OwnersCard owners={summary.owners} />}

        <Card>
          <TableContainer>
            <Table size="small" aria-label="Every task along its triangle">
              <TableHead>
                <TableRow sx={{ '& th': { borderBottom: 0, pb: 0 } }}>
                  <TableCell />
                  <GroupCell colSpan={4}>Time</GroupCell>
                  <GroupCell>Capacity</GroupCell>
                  <GroupCell>Quality</GroupCell>
                </TableRow>
                <TableRow sx={{ '& th': { fontWeight: 700, color: 'text.secondary', whiteSpace: 'nowrap' } }}>
                  <TableCell>Task</TableCell>
                  <TableCell>Deadline</TableCell>
                  <TableCell>Done</TableCell>
                  <TableCell>Against the deadline</TableCell>
                  <TableCell align="right">Days taken</TableCell>
                  <TableCell>Owners</TableCell>
                  <TableCell>Features delivered</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((row) => <RetrospectiveRow key={row.id} row={row} state={stateOf(row)} />)}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      </Stack>
    </Box>
  );
}

function GroupCell({ children, colSpan = 1 }) {
  return (
    <TableCell colSpan={colSpan}>
      <Typography variant="overline" color="primary" sx={{ lineHeight: 1 }}>{children}</Typography>
    </TableCell>
  );
}

function StatTile({ label, value, caption, part, whole, tone }) {
  const theme = useTheme();
  const color = theme.palette[tone].main;
  return (
    <Card sx={{ p: 2.25 }}>
      <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>{label}</Typography>
      <Typography sx={{ fontSize: 30, fontWeight: 650, letterSpacing: '-0.02em', mt: 0.5 }}>{value}</Typography>
      {whole > 0 && <Meter part={part} whole={whole} color={color} label={`${label}: ${part} of ${whole}`} />}
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>{caption}</Typography>
    </Card>
  );
}

/** Shows a ratio against its whole: the fill in the tile's colour and the track a lighter step of it. */
function Meter({ part, whole, color, label }) {
  return (
    <Box
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={whole}
      aria-valuenow={part}
      sx={{ mt: 1.25, height: 8, borderRadius: 4, bgcolor: alpha(color, 0.16), overflow: 'hidden' }}
    >
      <Box sx={{ width: `${(100 * part) / whole}%`, height: '100%', borderRadius: 4, bgcolor: color }} />
    </Box>
  );
}

function OwnersCard({ owners }) {
  const theme = useTheme();
  return (
    <Card sx={{ p: 2.25 }}>
      <Typography variant="subtitle2">Who slipped</Typography>
      <Typography variant="caption" color="text.secondary">
        Of each owner&apos;s tasks whose deadline has come, how many slipped
      </Typography>
      <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, mt: 1.5, display: 'grid', gap: 1.25 }}>
        {owners.map((owner) => (
          <Box component="li" key={owner.owner} sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr auto', sm: '180px 1fr 140px' },
            gap: { xs: 0.5, sm: 2 },
            alignItems: 'center',
          }}>
            <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>{owner.owner}</Typography>
            <Box sx={{ gridColumn: { xs: '1 / -1', sm: 'auto' }, gridRow: { xs: 2, sm: 'auto' } }}>
              <Meter part={owner.slipped} whole={owner.withDeadline}
                     color={owner.slipped ? theme.palette.warning.main : theme.palette.success.main}
                     label={`${owner.owner}: ${owner.slipped} of ${owner.withDeadline} slipped`} />
            </Box>
            <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'right' }}>
              {owner.slipped} of {plural(owner.withDeadline, 'task')} slipped
            </Typography>
          </Box>
        ))}
      </Box>
    </Card>
  );
}

function RetrospectiveRow({ row, state }) {
  const theme = useTheme();
  const colors = theme.palette.task[state];
  const isDone = row.status === TaskStatus.Done;

  return (
    <TableRow hover sx={{ '& td': { verticalAlign: 'middle' } }}>
      <TableCell sx={{ maxWidth: 320 }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Tooltip title={STATE_LABELS[state]}>
            <Box aria-label={STATE_LABELS[state]} sx={{
              width: 12,
              height: 12,
              flexShrink: 0,
              borderRadius: '50%',
              bgcolor: colors.fill,
              border: `1.5px ${row.optional ? 'dashed' : 'solid'} ${colors.ring}`,
              boxShadow: colors.glow ? `0 0 7px ${alpha(colors.glow, 0.7)}` : 'none',
            }} />
          </Tooltip>
          {row.kind === TaskKind.Goal && <FlagRounded fontSize="small" color="primary" aria-label="Goal" />}
          <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap title={row.name}>{row.name}</Typography>
          {row.optional && <Chip size="small" label="optional" variant="outlined" sx={{ borderStyle: 'dashed' }} />}
        </Stack>
      </TableCell>
      <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDay(row.deadline) || <Muted>none</Muted>}</TableCell>
      <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDay(row.doneOn) || <Muted>{STATE_LABELS[row.status].toLowerCase()}</Muted>}</TableCell>
      <TableCell><LatenessChip lateBy={row.lateBy} isDone={isDone} hasDeadline={Boolean(row.deadline)} /></TableCell>
      <TableCell align="right">{row.daysTaken ?? <Muted>-</Muted>}</TableCell>
      <TableCell sx={{ whiteSpace: 'nowrap' }}>
        {row.owners.length
          ? row.owners.map((owner) => <Chip key={owner} size="small" label={owner} sx={{ m: 0.25 }} />)
          : <Muted>no one named</Muted>}
      </TableCell>
      <TableCell sx={{ whiteSpace: 'nowrap' }}>
        <FeaturesDelivered features={row.features} isDone={isDone} />
      </TableCell>
    </TableRow>
  );
}

function FeaturesDelivered({ features, isDone }) {
  if (features.length === 0) {
    return <Muted>none listed</Muted>;
  }
  if (!isDone) {
    return <Muted>{plural(features.length, 'feature')} planned</Muted>;
  }
  const delivered = features.filter((feature) => feature.delivered === true);
  return (
    <Tooltip title={(
      <Box component="ul" sx={{ m: 0, pl: 2 }}>
        {features.map((feature) => (
          <li key={feature.name}>{feature.delivered === true ? 'Delivered' : 'Not delivered'}: {feature.name}</li>
        ))}
      </Box>
    )}>
      <Typography variant="body2" component="span" sx={{ fontWeight: 600, cursor: 'help' }}>
        {delivered.length} of {features.length}
      </Typography>
    </Tooltip>
  );
}

function LatenessChip({ lateBy, isDone, hasDeadline }) {
  const words = lateness(lateBy, { isDone });
  if (!words) {
    return <Muted>{hasDeadline ? 'not due yet' : '-'}</Muted>;
  }
  if (lateBy <= 0) {
    return <Chip size="small" color="success" variant="outlined" icon={<CheckCircleRounded />} label={words} />;
  }
  if (isDone) {
    return <Chip size="small" color="error" variant="outlined" icon={<WarningAmberRounded />} label={words} />;
  }
  return <Chip size="small" color="warning" variant="outlined" icon={<ScheduleRounded />} label={words} />;
}

function Muted({ children }) {
  return <Typography variant="body2" component="span" color="text.disabled">{children}</Typography>;
}
