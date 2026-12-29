import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '@mui/material/styles';
import { createAppTheme } from '../theme/appTheme';
import { layoutOf } from '../testLayout';
import SettingsDialog from './SettingsDialog';

const SETTINGS = { plansFolder: 'C:\\Users\\Dor\\Documents\\Plans' };

let onClose;

function openDialog({ open = true, settings = SETTINGS } = {}) {
  render(
    <ThemeProvider theme={createAppTheme('light')}>
      <SettingsDialog open={open} settings={settings} onClose={onClose} />
    </ThemeProvider>,
  );
}

beforeEach(() => {
  onClose = vi.fn();
});

describe('SettingsDialog', () => {
  test('settingsDialog_open_isLaidOutAsBefore', () => {
    openDialog();

    expect(layoutOf(screen.getByRole('dialog', { name: 'Settings' }))).toMatchSnapshot();
  });

  test('settingsDialog_closed_showsNothing', () => {
    openDialog({ open: false });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('settingsDialog_folderKnown_namesIt', () => {
    openDialog();

    expect(screen.getByText('In use:')).toHaveTextContent('In use: C:\\Users\\Dor\\Documents\\Plans');
    expect(screen.getByText('C:\\Users\\Dor\\Documents\\Plans').tagName).toBe('CODE');
  });

  test.each([
    ['notNamed', { plansFolder: null }],
    ['notLoadedYet', null],
  ])('settingsDialog_folder_%s_saysItIsNotKnown', (name, settings) => {
    openDialog({ settings });

    expect(screen.getByText('The planner was not told which folder of this machine it uses.')).toBeInTheDocument();
  });

  test('settingsDialog_close_closesIt', async () => {
    const user = userEvent.setup();
    openDialog();

    await user.click(screen.getByRole('button', { name: 'Close' }));

    expect(onClose).toHaveBeenCalled();
  });
});
