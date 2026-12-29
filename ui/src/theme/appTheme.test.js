import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import { createAppTheme } from './appTheme';

const MODES = ['light', 'dark'];
const STATES = ['todo', 'blocked', 'in_progress', 'on_hold', 'done'];

function overridesOf(theme, component) {
  return theme.components[component].styleOverrides;
}

describe('appTheme', () => {
  test('appTheme_eachMode_paintsTheSamePaletteAsBefore', () => {
    for (const mode of MODES) {
      expect(createAppTheme(mode).palette).toMatchSnapshot(mode);
    }
  });

  test('appTheme_eachMode_setsTheSameTypeAndShapesAsBefore', () => {
    for (const mode of MODES) {
      const theme = createAppTheme(mode);
      expect({ typography: theme.typography, shape: theme.shape }).toMatchSnapshot(mode);
    }
  });

  test('appTheme_eachMode_overridesTheSameComponentsAsBefore', () => {
    for (const mode of MODES) {
      const { MuiButton, ...rest } = createAppTheme(mode).components;
      expect({ ...rest, MuiButton: { defaultProps: MuiButton.defaultProps } }).toMatchSnapshot(mode);
    }
  });

  test('appTheme_anyMode_usesOnlyFontsTheMachineHas', () => {
    const indexHtml = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');

    for (const mode of MODES) {
      const fontFamily = createAppTheme(mode).typography.fontFamily;
      expect(fontFamily.startsWith('"Segoe UI Variable Text"')).toBe(true);
      expect(fontFamily.endsWith('sans-serif')).toBe(true);
    }
    expect(indexHtml).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
    expect(indexHtml).not.toMatch(/rel="stylesheet"/);
  });

  test('appTheme_anyMode_keepsButtonTextAsWritten', () => {
    for (const mode of MODES) {
      expect(createAppTheme(mode).typography.button.textTransform).toBe('none');
    }
  });

  test('appTheme_darkMode_paintsNoGradientOverSurfaces', () => {
    expect(overridesOf(createAppTheme('dark'), 'MuiPaper').root.backgroundImage).toBe('none');
  });

  test('appTheme_anyMode_keepsTheScrollbarInsideThePalette', () => {
    for (const mode of MODES) {
      const theme = createAppTheme(mode);
      const baseline = overridesOf(theme, 'MuiCssBaseline');
      expect(baseline['*::-webkit-scrollbar-track']).toEqual({ background: 'transparent' });
      expect(baseline['*::-webkit-scrollbar-thumb'].border).toBe(`2px solid ${theme.palette.background.default}`);
    }
  });

  test('appTheme_anyMode_outlinesTheFocusedControl', () => {
    for (const mode of MODES) {
      const theme = createAppTheme(mode);
      expect(overridesOf(theme, 'MuiCssBaseline')[':where(button, a, [tabindex]):focus-visible'])
        .toEqual({ outline: `3px solid ${theme.palette.primary.main}`, outlineOffset: 3 });
    }
  });

  test('appTheme_reducedMotion_stopsEveryAnimation', () => {
    for (const mode of MODES) {
      expect(overridesOf(createAppTheme(mode), 'MuiCssBaseline')['@media (prefers-reduced-motion: reduce)']).toEqual({
        '*, *::before, *::after': { animationDuration: '0.01ms !important', transitionDuration: '0.01ms !important' },
      });
    }
  });

  test('appTheme_lightMode_letsNothingGlow', () => {
    const { task, graph } = createAppTheme('light').palette;

    for (const state of STATES) {
      expect(task[state].glow).toBeNull();
    }
    expect(graph.pulse).toEqual({ core: '#2563EB', outline: '#FFFFFF', ring: '#2563EB' });
  });

  test('appTheme_darkMode_letsEveryStateGlow', () => {
    const { task, graph } = createAppTheme('dark').palette;

    for (const state of STATES) {
      expect(task[state].glow).toMatch(/^#[0-9A-F]{6}$/);
    }
    expect(graph.pulse).toEqual({ core: '#E0ECFF', outline: null, ring: '#60A5FA' });
  });

  test('appTheme_unknownMode_isDark', () => {
    expect(createAppTheme('sepia').palette.mode).toBe('dark');
  });

  test('appTheme_darkContainedButton_glowsInItsColour', () => {
    const theme = createAppTheme('dark');
    const root = overridesOf(theme, 'MuiButton').root;

    expect(root({ ownerState: { variant: 'contained', color: 'primary' } })).toEqual({
      borderRadius: 8,
      paddingInline: 16,
      boxShadow: '0 0 14px rgba(165, 180, 252, 0.4)',
      '&:hover': { boxShadow: '0 0 20px rgba(165, 180, 252, 0.6)' },
      '&.Mui-disabled': { boxShadow: 'none' },
    });
  });

  test('appTheme_otherButtons_doNotGlow', () => {
    const plain = { borderRadius: 8, paddingInline: 16 };
    const dark = overridesOf(createAppTheme('dark'), 'MuiButton').root;
    const light = overridesOf(createAppTheme('light'), 'MuiButton').root;

    expect(dark({ ownerState: { variant: 'outlined', color: 'primary' } })).toEqual(plain);
    expect(dark({ ownerState: { variant: 'contained', color: 'inherit' } })).toEqual(plain);
    expect(light({ ownerState: { variant: 'contained', color: 'primary' } })).toEqual(plain);
  });
});
