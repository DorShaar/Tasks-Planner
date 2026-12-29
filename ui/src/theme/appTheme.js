import { alpha, createTheme } from '@mui/material/styles';
import { TaskState } from '../api/plannerModel';

export const ColorMode = Object.freeze({ Light: 'light', Dark: 'dark' });

// The circles take a task's colours from palette.task, never a hex of their own. The page loads no web font, so the
// first paint never waits on the network.
const FONT_FAMILY = [
  '"Segoe UI Variable Text"',
  '"Segoe UI"',
  'Inter',
  'system-ui',
  '-apple-system',
  '"Helvetica Neue"',
  'Arial',
  'sans-serif',
].join(',');

// A task's colour says where it stands: white to do, gray waiting on another, blue in progress, amber on hold,
// green done. Each pairs a fill with the ink drawn on it, at a contrast small text can be read at. In the dark each
// also glows, in `glow`; in the light nothing does.
const LIGHT_TASKS = {
  [TaskState.Todo]: { fill: '#FFFFFF', ink: '#1E1B4B', ring: '#C7C6DA', glow: null },
  [TaskState.Blocked]: { fill: '#64748B', ink: '#FFFFFF', ring: '#475569', glow: null },
  [TaskState.InProgress]: { fill: '#2563EB', ink: '#FFFFFF', ring: '#1D4ED8', glow: null },
  [TaskState.OnHold]: { fill: '#F59E0B', ink: '#2B1A00', ring: '#B45309', glow: null },
  [TaskState.Done]: { fill: '#15803D', ink: '#FFFFFF', ring: '#166534', glow: null },
};

const DARK_TASKS = {
  [TaskState.Todo]: { fill: '#F4F4FA', ink: '#1E1B4B', ring: '#F4F4FA', glow: '#C7D2FE' },
  [TaskState.Blocked]: { fill: '#475569', ink: '#F1F5F9', ring: '#64748B', glow: '#94A3B8' },
  [TaskState.InProgress]: { fill: '#3B82F6', ink: '#FFFFFF', ring: '#60A5FA', glow: '#60A5FA' },
  [TaskState.OnHold]: { fill: '#FBBF24', ink: '#2B1A00', ring: '#FCD34D', glow: '#FCD34D' },
  [TaskState.Done]: { fill: '#22A04E', ink: '#FFFFFF', ring: '#4ADE80', glow: '#4ADE80' },
};

const LIGHT_PALETTE = {
  mode: ColorMode.Light,
  primary: { main: '#4338CA', light: '#6366F1', dark: '#312E81', contrastText: '#FFFFFF' },
  secondary: { main: '#0E7490', light: '#0891B2', dark: '#155E75', contrastText: '#FFFFFF' },
  success: { main: '#15803D', light: '#22A04E', dark: '#0F5F2C', contrastText: '#FFFFFF' },
  error: { main: '#C5342E', light: '#D4645F', dark: '#8E211D', contrastText: '#FFFFFF' },
  warning: { main: '#B27400', light: '#CE9530', dark: '#7D5100', contrastText: '#FFFFFF' },
  info: { main: '#2563EB', light: '#3B82F6', dark: '#1D4ED8', contrastText: '#FFFFFF' },
  background: { default: '#F5F5FA', paper: '#FFFFFF' },
  text: { primary: '#18172B', secondary: '#55546B', disabled: '#A3A2B5' },
  divider: 'rgba(67, 56, 202, 0.14)',
  surface: { raised: '#FFFFFF', sunken: '#EEEEF7', header: 'rgba(67, 56, 202, 0.06)' },
  bar: { background: '#312E81', text: '#FFFFFF' },
  graph: {
    canvas: '#F7F7FC',
    dots: 'rgba(67, 56, 202, 0.16)',
    edge: '#9C9BB5',
    edgeDone: '#15803D',
    // A task under way beats in solid blue, outlined in white so the beats stand out on the blue link.
    pulse: { core: '#2563EB', outline: '#FFFFFF', ring: '#2563EB' },
  },
  task: LIGHT_TASKS,
};

// After dark the board is deep slate and the same colours are a step lighter.
const DARK_PALETTE = {
  mode: ColorMode.Dark,
  primary: { main: '#A5B4FC', light: '#C7D2FE', dark: '#818CF8', contrastText: '#11112B' },
  secondary: { main: '#67E8F9', light: '#A5F3FC', dark: '#22D3EE', contrastText: '#062A30' },
  success: { main: '#4ADE80', light: '#86EFAC', dark: '#22C55E', contrastText: '#052E14' },
  error: { main: '#FF6B6B', light: '#FF9A9A', dark: '#D93A3A', contrastText: '#1F0505' },
  warning: { main: '#F5B544', light: '#FFD183', dark: '#C98A1C', contrastText: '#1F1403' },
  info: { main: '#60A5FA', light: '#93C5FD', dark: '#3B82F6', contrastText: '#0B1B33' },
  background: { default: '#0E0E1C', paper: '#15152A' },
  text: { primary: '#E8E8F5', secondary: '#A3A3C2', disabled: '#5E5E7E' },
  divider: 'rgba(165, 180, 252, 0.16)',
  surface: { raised: '#1A1A33', sunken: '#111124', header: 'rgba(165, 180, 252, 0.06)' },
  bar: { background: '#15152A', text: '#E8E8F5' },
  graph: {
    canvas: '#101021',
    dots: 'rgba(165, 180, 252, 0.14)',
    edge: '#6B6B8E',
    edgeDone: '#4ADE80',
    // After dark the beats are near-white points, and the link's glow lights them blue.
    pulse: { core: '#E0ECFF', outline: null, ring: '#60A5FA' },
  },
  task: DARK_TASKS,
};

export function createAppTheme(mode) {
  const palette = mode === ColorMode.Light ? LIGHT_PALETTE : DARK_PALETTE;

  return createTheme({
    palette,
    shape: { borderRadius: 10 },
    typography: buildTypography(),
    components: buildComponents(palette),
  });
}

function buildTypography() {
  return {
    fontFamily: FONT_FAMILY,
    h4: { fontWeight: 700, letterSpacing: '-0.02em' },
    h5: { fontWeight: 700, letterSpacing: '-0.015em' },
    h6: { fontWeight: 600, letterSpacing: '-0.01em' },
    subtitle2: { fontWeight: 600 },
    // MUI's button typography uppercases, and this keeps every button's text as it is written.
    button: { fontWeight: 600, textTransform: 'none', letterSpacing: 0 },
    overline: { fontWeight: 700, letterSpacing: '0.08em' },
  };
}

function buildComponents(palette) {
  return {
    MuiCssBaseline: { styleOverrides: baselineStyles(palette) },
    MuiPaper: {
      // MUI otherwise paints a lightening gradient over every dark surface, and the palette would stop deciding what a
      // card looks like.
      styleOverrides: { root: { backgroundImage: 'none' } },
    },
    MuiCard: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: { border: `1px solid ${palette.divider}`, backgroundColor: palette.surface.raised },
      },
    },
    MuiAppBar: {
      defaultProps: { elevation: 0, color: 'transparent' },
      styleOverrides: {
        root: {
          backgroundColor: palette.bar.background,
          color: palette.bar.text,
          borderBottom: `1px solid ${palette.divider}`,
        },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: ({ ownerState }) => ({
          borderRadius: 8,
          paddingInline: 16,
          ...buttonGlow(palette, ownerState),
        }),
      },
    },
    MuiToggleButton: { styleOverrides: { root: { textTransform: 'none', fontWeight: 600 } } },
    MuiChip: {
      styleOverrides: { root: { fontWeight: 600, borderRadius: 6 }, label: { paddingInline: 10 } },
    },
    MuiTab: { styleOverrides: { root: { fontWeight: 600, textTransform: 'none', minHeight: 40 } } },
    MuiOutlinedInput: { styleOverrides: { root: { borderRadius: 8 } } },
    MuiTextField: { defaultProps: { size: 'small' } },
    MuiSelect: { defaultProps: { size: 'small' } },
    MuiTooltip: { defaultProps: { arrow: true } },
    MuiAlert: { styleOverrides: { root: { borderRadius: 10 } } },
    MuiDialog: { styleOverrides: { paper: { borderRadius: 16 } } },
  };
}

/** In the dark a filled button glows in its own colour, as the circles do. */
function buttonGlow(palette, ownerState) {
  const colour = palette[ownerState.color];
  const glows = palette.mode === ColorMode.Dark && ownerState.variant === 'contained' && Boolean(colour);
  if (!glows) {
    return {};
  }
  return {
    boxShadow: `0 0 14px ${alpha(colour.main, 0.4)}`,
    '&:hover': { boxShadow: `0 0 20px ${alpha(colour.main, 0.6)}` },
    '&.Mui-disabled': { boxShadow: 'none' },
  };
}

function baselineStyles(palette) {
  return {
    body: { backgroundColor: palette.background.default, color: palette.text.primary },
    // The default scrollbar is a bright slab on a dark page; this keeps it inside the palette.
    '*::-webkit-scrollbar': { width: 10, height: 10 },
    '*::-webkit-scrollbar-track': { background: 'transparent' },
    '*::-webkit-scrollbar-thumb': {
      background: alpha(palette.text.secondary, 0.35),
      borderRadius: 8,
      border: `2px solid ${palette.background.default}`,
    },
    '*::-webkit-scrollbar-thumb:hover': { background: alpha(palette.text.secondary, 0.55) },
    // A keyboard user sees where focus is on every control, the graph's circles included.
    ':where(button, a, [tabindex]):focus-visible': {
      outline: `3px solid ${palette.primary.main}`,
      outlineOffset: 3,
    },
    '@media (prefers-reduced-motion: reduce)': {
      '*, *::before, *::after': { animationDuration: '0.01ms !important', transitionDuration: '0.01ms !important' },
    },
  };
}
