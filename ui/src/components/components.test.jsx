import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '@mui/material/styles';
import { createAppTheme } from '../theme/appTheme';
import ColorModeProvider from '../theme/ColorMode';
import { answered, refused } from '../testPlans';
import { layoutOf } from '../testLayout';
import ConfirmDialog from './ConfirmDialog';
import NameDialog from './NameDialog';
import NotificationsProvider, { useNotify } from './Notifications';
import TopBar from './TopBar';

function themed(children) {
  return <ThemeProvider theme={createAppTheme('light')}>{children}</ThemeProvider>;
}

describe('ConfirmDialog', () => {
  test('confirmDialog_danger_isLaidOutAsBefore', () => {
    render(themed(
      <ConfirmDialog open title="Remove it?" confirmLabel="Remove" isDangerous onCancel={vi.fn()} onConfirm={vi.fn()}>
        It cannot be undone.
      </ConfirmDialog>,
    ));

    expect(layoutOf(screen.getByRole('dialog'))).toMatchSnapshot();
  });

  test('confirmDialog_notDanger_confirmsInThePrimaryColour', () => {
    render(themed(
      <ConfirmDialog open title="Sure?" confirmLabel="Yes" onCancel={vi.fn()} onConfirm={vi.fn()}>Text</ConfirmDialog>,
    ));

    expect(screen.getByRole('button', { name: 'Yes' })).toHaveClass('MuiButton-colorPrimary');
  });

  test('confirmDialog_buttonsAndEscape_answer', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(themed(
      <ConfirmDialog open title="Sure?" confirmLabel="Yes" isDangerous onCancel={onCancel} onConfirm={onConfirm}>
        Text
      </ConfirmDialog>,
    ));

    expect(screen.getByRole('button', { name: 'Yes' })).toHaveClass('MuiButton-colorError');
    await user.click(screen.getByRole('button', { name: 'Yes' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(2);
  });
});

describe('NameDialog', () => {
  let onClose;
  let onSubmit;

  function dialogWith({ open = true, text, initial = 'Buy a car' } = {}) {
    return themed(
      <NameDialog open={open} title="Rename the plan" label="Plan" text={text} initialName={initial} submitLabel="Rename"
                  onClose={onClose} onSubmit={onSubmit} />,
    );
  }

  beforeEach(() => {
    onClose = vi.fn();
    onSubmit = vi.fn().mockResolvedValue(answered({}));
  });

  test('nameDialog_withText_isLaidOutAsBefore', () => {
    render(dialogWith({ text: 'Says what the name is for.' }));

    expect(layoutOf(screen.getByRole('dialog'))).toMatchSnapshot();
  });

  test('nameDialog_withoutText_isLaidOutAsBefore', () => {
    render(dialogWith());

    expect(layoutOf(screen.getByRole('dialog'))).toMatchSnapshot();
  });

  test('nameDialog_opened_startsFromTheInitialName', () => {
    render(dialogWith());

    const name = screen.getByRole('textbox', { name: 'Plan' });
    expect(name).toHaveValue('Buy a car');
    expect(name).toHaveAttribute('maxlength', '200');
    expect(name).toBeRequired();
    expect(name).toHaveFocus();
  });

  test('nameDialog_noInitialName_startsEmpty', () => {
    render(dialogWith({ initial: null }));

    expect(screen.getByRole('textbox', { name: 'Plan' })).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Rename' })).toBeDisabled();
  });

  test('nameDialog_submitted_sendsTheTrimmedNameAndCloses', async () => {
    const user = userEvent.setup();
    render(dialogWith());

    await user.clear(screen.getByRole('textbox', { name: 'Plan' }));
    await user.type(screen.getByRole('textbox', { name: 'Plan' }), '  Buy a van  {Enter}');

    expect(onSubmit).toHaveBeenCalledWith('Buy a van');
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  test('nameDialog_refused_saysWhyAndStays', async () => {
    const user = userEvent.setup();
    onSubmit.mockResolvedValue(refused(['Too long.', 'Shorter.']));
    render(dialogWith());

    await user.click(screen.getByRole('button', { name: 'Rename' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Too long. Shorter.');
    expect(onClose).not.toHaveBeenCalled();
  });

  test('nameDialog_submitting_holdsTheButton', async () => {
    const user = userEvent.setup();
    let answer;
    onSubmit.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    render(dialogWith());

    await user.click(screen.getByRole('button', { name: 'Rename' }));

    expect(screen.getByRole('button', { name: 'Rename' })).toBeDisabled();
    await act(async () => answer(answered({})));
  });

  test('nameDialog_blankName_cannotBeSubmitted', async () => {
    const user = userEvent.setup();
    render(dialogWith());

    await user.clear(screen.getByRole('textbox', { name: 'Plan' }));
    await user.type(screen.getByRole('textbox', { name: 'Plan' }), '   ');

    expect(screen.getByRole('button', { name: 'Rename' })).toBeDisabled();
  });

  test('nameDialog_reopened_startsAgain', async () => {
    const user = userEvent.setup();
    onSubmit.mockResolvedValue(refused(['No.']));
    const { rerender } = render(dialogWith());
    await user.type(screen.getByRole('textbox', { name: 'Plan' }), '!{Enter}');
    await screen.findByRole('alert');

    rerender(dialogWith({ open: false }));
    rerender(dialogWith());

    expect(screen.getByRole('textbox', { name: 'Plan' })).toHaveValue('Buy a car');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('nameDialog_cancel_closesIt', async () => {
    const user = userEvent.setup();
    render(dialogWith());

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(onClose).toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('Notifications', () => {
  let notify;

  function Notifier() {
    notify = useNotify();
    return null;
  }

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('notifications_notify_showsASuccessInTheBottomLeft', () => {
    render(themed(<NotificationsProvider><Notifier /></NotificationsProvider>));

    act(() => notify('Saved.'));

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Saved.');
    expect(alert).toHaveClass('MuiAlert-colorSuccess', 'MuiAlert-filled');
    expect(alert.closest('.MuiSnackbar-root')).toHaveClass('MuiSnackbar-anchorOriginBottomLeft');
  });

  test('notifications_severity_isUsed', () => {
    render(themed(<NotificationsProvider><Notifier /></NotificationsProvider>));

    act(() => notify('Careful.', 'warning'));

    expect(screen.getByRole('alert')).toHaveClass('MuiAlert-colorWarning');
  });

  test('notifications_afterFourSeconds_goesAway', async () => {
    render(themed(<NotificationsProvider><Notifier /></NotificationsProvider>));
    act(() => notify('Saved.'));

    act(() => vi.advanceTimersByTime(3_900));
    expect(screen.getByRole('alert')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(200));

    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  test('notifications_closed_goesAway', async () => {
    render(themed(<NotificationsProvider><Notifier /></NotificationsProvider>));
    act(() => notify('Saved.'));

    act(() => within(screen.getByRole('alert')).getByRole('button', { name: 'Close' }).click());

    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  test('notifications_outsideTheProvider_doNothing', () => {
    render(themed(<Notifier />));

    expect(() => notify('Lost.')).not.toThrow();
  });
});

describe('TopBar', () => {
  function openBar(onHome = vi.fn(), onSettings = vi.fn()) {
    render(
      <ColorModeProvider>
        <TopBar onHome={onHome} onSettings={onSettings}><span>What the view adds</span></TopBar>
      </ColorModeProvider>,
    );
    return { onHome, onSettings };
  }

  beforeEach(() => {
    window.localStorage.clear();
  });

  test('topBar_light_isLaidOutAsBefore', () => {
    openBar();

    expect(layoutOf(screen.getByRole('banner'))).toMatchSnapshot();
  });

  test('topBar_name_goesHomeWithoutLeavingThePage', async () => {
    const user = userEvent.setup();
    const { onHome } = openBar();

    const home = screen.getByRole('link', { name: 'Tasks planner' });
    expect(home).toHaveAttribute('href', '/');
    await user.click(home);

    expect(onHome).toHaveBeenCalled();
    expect(window.location.pathname).toBe('/');
  });

  test('topBar_settings_opensThem', async () => {
    const user = userEvent.setup();
    const { onSettings } = openBar();

    await user.click(screen.getByRole('button', { name: 'Settings' }));

    expect(onSettings).toHaveBeenCalled();
    expect(screen.getByText('What the view adds')).toBeInTheDocument();
  });

  test('topBar_themeButton_switchesTheTheme', async () => {
    const user = userEvent.setup();
    openBar();

    await user.click(screen.getByRole('button', { name: 'Dark theme' }));

    expect(screen.getByRole('button', { name: 'Light theme' })).toBeInTheDocument();
    expect(window.localStorage.getItem('tasks-planner.colorMode')).toBe('dark');
    await user.hover(screen.getByRole('button', { name: 'Light theme' }));
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Light theme');
  });
});
