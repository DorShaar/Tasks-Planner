import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { useTheme } from '@mui/material/styles';
import ColorModeProvider, { useColorMode } from './ColorMode';

const STORAGE_KEY = 'tasks-planner.colorMode';

let colorMode;

function Probe() {
  colorMode = useColorMode();
  const theme = useTheme();
  return <div data-testid="probe">{`${colorMode.mode} ${theme.palette.mode}`}</div>;
}

function openWithProbe() {
  return render(
    <ColorModeProvider>
      <Probe />
    </ColorModeProvider>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ColorMode', () => {
  test('colorMode_nothingStored_isLight', () => {
    openWithProbe();

    expect(screen.getByTestId('probe')).toHaveTextContent('light light');
  });

  test('colorMode_darkStored_isDark', () => {
    window.localStorage.setItem(STORAGE_KEY, 'dark');

    openWithProbe();

    expect(screen.getByTestId('probe')).toHaveTextContent('dark dark');
  });

  test('colorMode_somethingElseStored_isLight', () => {
    window.localStorage.setItem(STORAGE_KEY, 'sepia');

    openWithProbe();

    expect(screen.getByTestId('probe')).toHaveTextContent('light light');
  });

  test('colorMode_storageBlocked_isLight', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('Site data is blocked');
    });

    openWithProbe();

    expect(screen.getByTestId('probe')).toHaveTextContent('light light');
  });

  test('colorMode_toggled_switchesAndRemembers', () => {
    openWithProbe();

    act(() => colorMode.toggle());

    expect(screen.getByTestId('probe')).toHaveTextContent('dark dark');
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe('dark');

    act(() => colorMode.toggle());

    expect(screen.getByTestId('probe')).toHaveTextContent('light light');
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe('light');
  });

  test('colorMode_storingBlocked_stillSwitches', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Site data is blocked');
    });
    openWithProbe();

    act(() => colorMode.toggle());

    expect(screen.getByTestId('probe')).toHaveTextContent('dark dark');
  });

  test('colorMode_outsideTheProvider_isLightAndTogglesNothing', () => {
    render(<Probe />);

    expect(colorMode.mode).toBe('light');
    expect(() => colorMode.toggle()).not.toThrow();
  });

  test('colorMode_provider_paintsTheBodyFromThePalette', () => {
    window.localStorage.setItem(STORAGE_KEY, 'dark');

    openWithProbe();

    expect(getComputedStyle(document.body).backgroundColor).toBe('rgb(14, 14, 28)');
  });
});
