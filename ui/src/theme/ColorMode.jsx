import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider } from '@mui/material/styles';
import { ColorMode, createAppTheme } from './appTheme';

const STORAGE_KEY = 'tasks-planner.colorMode';
const DEFAULT_MODE = ColorMode.Light;

const ColorModeContext = createContext({ mode: DEFAULT_MODE, toggle: () => {} });

export function useColorMode() {
  return useContext(ColorModeContext);
}

/** The choice is the browser's own, in localStorage: the API holds nothing but the plans. */
function useColorModeState() {
  const [mode, setMode] = useState(readStoredMode);

  const toggle = useCallback(() => {
    setMode((current) => {
      const next = oppositeMode(current);
      storeMode(next);
      return next;
    });
  }, []);

  const theme = useMemo(() => createAppTheme(mode), [mode]);
  const colorMode = useMemo(() => ({ mode, toggle }), [mode, toggle]);

  return { theme, colorMode };
}

export default function ColorModeProvider({ children }) {
  const { theme, colorMode } = useColorModeState();

  return (
    <ColorModeContext.Provider value={colorMode}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        {children}
      </ThemeProvider>
    </ColorModeContext.Provider>
  );
}

function oppositeMode(mode) {
  return mode === ColorMode.Dark ? ColorMode.Light : ColorMode.Dark;
}

function readStoredMode() {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    const isKnownMode = Object.values(ColorMode).includes(stored);
    return isKnownMode ? stored : DEFAULT_MODE;
  } catch {
    return DEFAULT_MODE;
  }
}

function storeMode(mode) {
  try {
    window.localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // With storage blocked the choice is not remembered, and the click still works.
  }
}
