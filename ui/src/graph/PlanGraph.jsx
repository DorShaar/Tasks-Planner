import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  PanOnScrollMode,
  Panel,
  ReactFlow,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { alpha, useTheme } from '@mui/material/styles';
import AddRounded from '@mui/icons-material/AddRounded';
import FlagRounded from '@mui/icons-material/FlagRounded';
import HelpOutlineRounded from '@mui/icons-material/HelpOutlineRounded';
import LinkOffRounded from '@mui/icons-material/LinkOffRounded';
import { TaskState } from '../api/plannerModel';
import { STATE_LABELS } from '../format';
import LinkEdge from './LinkEdge';
import TaskNode from './TaskNode';
import usePlanGraph from './usePlanGraph';

const NODE_TYPES = { task: TaskNode };
const EDGE_TYPES = { link: LinkEdge };
const LEGEND_STATES = [TaskState.Todo, TaskState.Blocked, TaskState.InProgress, TaskState.OnHold, TaskState.Done];

/**
 * Shows the plan as circles placed by what each depends on, so no circle is dragged. The wheel scrolls it, since a long
 * plan is read downwards, and Ctrl with the wheel zooms.
 */
export default function PlanGraph({ plan, selectedId, onSelect, onLink, onUnlink, onAddTask }) {
  const theme = useTheme();
  const {
    wrapper, nodes, edges, onNodesChange, onSelectionChange, isValidConnection, onConnect, onConnectStart, onConnectEnd,
    onEdgeClick, isRoomy, linkMenu, nameById, closeLinkMenu, removeLink, addTask, addGoal, minimapColor, minimapStroke,
    showsLinkHint,
  } = usePlanGraph({ plan, selectedId, onSelect, onLink, onUnlink, onAddTask });

  return (
    <Box ref={wrapper} sx={{ position: 'absolute', inset: 0, bgcolor: 'graph.canvas' }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        onNodesChange={onNodesChange}
        onSelectionChange={onSelectionChange}
        onConnect={onConnect}
        onConnectStart={onConnectStart}
        onConnectEnd={onConnectEnd}
        isValidConnection={isValidConnection}
        onEdgeClick={onEdgeClick}
        forceColorMode={theme.palette.mode}
        nodesDraggable={false}
        nodesConnectable
        connectOnClick={false}
        connectionRadius={80}
        connectionLineStyle={{
          stroke: theme.palette.primary.main,
          strokeWidth: 2.5,
          filter: theme.palette.mode === 'dark'
            ? `drop-shadow(0 0 6px ${alpha(theme.palette.primary.main, 0.8)})` : undefined,
        }}
        edgesFocusable={false}
        elementsSelectable
        multiSelectionKeyCode={null}
        selectionKeyCode={null}
        deleteKeyCode={null}
        panOnScroll
        panOnScrollMode={PanOnScrollMode.Free}
        zoomOnScroll={false}
        zoomOnDoubleClick={false}
        minZoom={0.25}
        maxZoom={1.75}
        proOptions={{ hideAttribution: true }}
        ariaLabelConfig={{ 'node.a11yDescription.default': 'Press Enter to open this task.' }}
      >
        <Background variant={BackgroundVariant.Dots} gap={22} size={1.6} color={theme.palette.graph.dots} />
        <Controls showInteractive={false} position="bottom-left" />
        {isRoomy && <MiniMap
          pannable
          zoomable
          position="bottom-right"
          nodeColor={minimapColor}
          nodeStrokeColor={minimapStroke}
          nodeStrokeWidth={6}
          nodeBorderRadius={999}
          bgColor={theme.palette.background.paper}
          maskColor={alpha(theme.palette.graph.canvas, 0.65)}
          ariaLabel="A map of the whole plan"
          style={{ border: `1px solid ${theme.palette.divider}`, borderRadius: 10, overflow: 'hidden' }}
        />}

        <Panel position="top-left">
          <Stack direction="row" spacing={1}>
            <Button variant="contained" startIcon={<AddRounded />} onClick={addTask}>
              Add task
            </Button>
            <Button variant="outlined" startIcon={<FlagRounded />} onClick={addGoal}
                    sx={{ bgcolor: 'background.paper' }}>
              Add goal
            </Button>
          </Stack>
        </Panel>

        <Panel position="top-right">
          <Legend isCompact={!isRoomy} />
        </Panel>

        {showsLinkHint && (
          <Panel position="top-center" style={{ marginTop: 64 }}>
            <Typography variant="body2" sx={{
              px: 2,
              py: 1,
              borderRadius: 2,
              maxWidth: 420,
              textAlign: 'center',
              color: 'primary.contrastText',
              bgcolor: 'primary.main',
              boxShadow: `0 8px 24px ${alpha(theme.palette.primary.main, 0.3)}`,
            }}>
              Drag from the ring around a circle onto another: that one then depends on it.
            </Typography>
          </Panel>
        )}
      </ReactFlow>

      <Menu
        open={linkMenu !== null}
        onClose={closeLinkMenu}
        anchorReference="anchorPosition"
        anchorPosition={linkMenu ? { left: linkMenu.left, top: linkMenu.top } : undefined}
      >
        {linkMenu && (
          <MenuItem onClick={removeLink}>
            <LinkOffRounded fontSize="small" sx={{ mr: 1.25 }} />
            {`Remove the link: '${nameById[linkMenu.edge.target]}' no longer depends on '${nameById[linkMenu.edge.source]}'`}
          </MenuItem>
        )}
      </Menu>
    </Box>
  );
}

function Legend({ isCompact }) {
  const theme = useTheme();
  if (isCompact) {
    return (
      <Tooltip title={<LegendKey />}>
        <Box tabIndex={0} aria-label="What the colours mean" sx={{
          display: 'flex',
          gap: 0.5,
          p: 1,
          borderRadius: 2,
          border: `1px solid ${theme.palette.divider}`,
          bgcolor: alpha(theme.palette.background.paper, 0.92),
          cursor: 'help',
        }}>
          {LEGEND_STATES.map((state) => <Swatch key={state} state={state} />)}
        </Box>
      </Tooltip>
    );
  }
  return (
    <Stack
      direction="row"
      spacing={1.5}
      sx={{
        px: 1.5,
        py: 0.75,
        borderRadius: 2,
        border: `1px solid ${theme.palette.divider}`,
        bgcolor: alpha(theme.palette.background.paper, 0.92),
      }}
    >
      {LEGEND_STATES.map((state) => (
        <Stack key={state} direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
          <Swatch state={state} />
          <Typography variant="caption" sx={{ fontWeight: 600 }}>{STATE_LABELS[state]}</Typography>
        </Stack>
      ))}
      <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
        <Box sx={{ width: 12, height: 12, borderRadius: '50%', border: `1.5px dashed ${theme.palette.text.secondary}` }} />
        <Typography variant="caption" sx={{ fontWeight: 600 }}>Optional</Typography>
      </Stack>
      <Tooltip title={(
        <>
          Drag from the ring around a circle onto another: that one then depends on it. Drag it onto empty space
          for a new task after it. Click a link to remove it.
          <br />Scroll to move around, Ctrl + scroll to zoom.
        </>
      )}>
        <HelpOutlineRounded sx={{ fontSize: 18, color: 'text.secondary', cursor: 'help' }}
                            aria-label="How to use the graph" tabIndex={0} />
      </Tooltip>
    </Stack>
  );
}

function Swatch({ state }) {
  const theme = useTheme();
  return (
    <Box sx={{
      width: 12,
      height: 12,
      flexShrink: 0,
      borderRadius: '50%',
      bgcolor: theme.palette.task[state].fill,
      border: `1.5px solid ${theme.palette.task[state].ring}`,
      boxShadow: theme.palette.task[state].glow ? `0 0 7px ${alpha(theme.palette.task[state].glow, 0.75)}` : 'none',
    }} />
  );
}

function LegendKey() {
  return (
    <Stack spacing={0.5} sx={{ py: 0.5 }}>
      {LEGEND_STATES.map((state) => (
        <Stack key={state} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Swatch state={state} /><span>{STATE_LABELS[state]}</span>
        </Stack>
      ))}
      <span>A dashed circle is optional.</span>
      <span>Drag from the ring around a circle onto another: that one then depends on it.</span>
    </Stack>
  );
}
