import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '@mui/material/styles';
import * as api from '../api/plannerApi';
import { createAppTheme } from '../theme/appTheme';
import { answered, refused } from '../testPlans';
import { layoutOf } from '../testLayout';
import FolderPicker from './FolderPicker';

vi.mock('../api/plannerApi', () => ({ browse: vi.fn(), makeDirectory: vi.fn() }));

const ROOT = {
  path: '',
  name: '',
  parent: null,
  canHoldPlan: false,
  directories: [
    { name: 'home', path: 'home', hasPlan: false },
    { name: 'work', path: 'work', hasPlan: true },
  ],
};

const HOME = {
  path: 'home',
  name: 'home',
  parent: '',
  canHoldPlan: true,
  directories: [{ name: 'car', path: 'home/car', hasPlan: false }],
};

const CAR = { path: 'home/car', name: 'car', parent: 'home', canHoldPlan: false, directories: [] };

const LISTINGS = { '': ROOT, home: HOME, 'home/car': CAR };

let onPicked;

function alertTexts() {
  return screen.getAllByRole('alert').map((alert) => alert.textContent);
}

function openPicker() {
  return render(
    <ThemeProvider theme={createAppTheme('light')}>
      <FolderPicker onPicked={onPicked} />
    </ThemeProvider>,
  );
}

async function openAt(path) {
  const user = userEvent.setup();
  const view = openPicker();
  await screen.findByText('home');
  if (path) {
    for (const segment of path.split('/')) {
      await user.click(screen.getByRole('button', { name: segment }));
      await screen.findByText(`New folder in '${segment}'`, { selector: 'label' });
    }
  }
  return { user, ...view };
}

beforeEach(() => {
  onPicked = vi.fn();
  api.browse.mockImplementation(async (path) => (LISTINGS[path] ? answered(LISTINGS[path]) : refused([`No folder ${path}.`], 404)));
});

describe('FolderPicker', () => {
  test('folderPicker_plansFolder_isLaidOutAsBefore', async () => {
    const { container } = await openAt('');

    expect(layoutOf(container)).toMatchSnapshot();
  });

  test('folderPicker_folderThatCanHoldAPlan_isLaidOutAsBefore', async () => {
    const { container } = await openAt('home');

    expect(layoutOf(container)).toMatchSnapshot();
  });

  test('folderPicker_opened_browsesThePlansFolderAndPicksNothing', async () => {
    await openAt('');

    expect(api.browse).toHaveBeenCalledWith('');
    expect(onPicked).toHaveBeenLastCalledWith(null);
    expect(screen.getByText('Each plan lives in a folder of its own. Open one, or make one here.')).toBeInTheDocument();
    expect(screen.queryByText('Up one folder')).not.toBeInTheDocument();
    expect(screen.getByLabelText('New folder in the plans folder')).toBeInTheDocument();
  });

  test('folderPicker_folderWithAPlan_cannotBeOpened', async () => {
    await openAt('');

    const work = screen.getByRole('button', { name: 'work has a plan' });
    expect(work).toHaveAttribute('aria-disabled', 'true');
  });

  test('folderPicker_folderOpened_isPicked', async () => {
    await openAt('home');

    expect(api.browse).toHaveBeenLastCalledWith('home');
    expect(onPicked).toHaveBeenLastCalledWith(HOME);
    expect(alertTexts()).toEqual(['The plan will live in home.']);
    expect(screen.getByText('home', { selector: 'b' })).toBeInTheDocument();
    expect(screen.getByText('Up one folder')).toBeInTheDocument();
  });

  test('folderPicker_folderThatCannotHoldAPlan_saysSoAndPicksNothing', async () => {
    await openAt('home/car');

    expect(onPicked).toHaveBeenLastCalledWith(null);
    expect(screen.getByText('This folder cannot take a plan: it holds one, is inside one, or has one in it. '
      + 'Pick another.')).toBeInTheDocument();
    expect(screen.getByText('No folders here yet.')).toBeInTheDocument();
  });

  test('folderPicker_breadcrumbs_leadBackUp', async () => {
    const { user } = await openAt('home/car');

    const trail = screen.getByRole('navigation', { name: 'Where you are in the plans folder' });
    expect(within(trail).getByText('car').tagName).toBe('P');
    await user.click(within(trail).getByRole('button', { name: 'home' }));
    await screen.findByText("New folder in 'home'", { selector: 'label' });
    await user.click(within(trail).getByRole('button', { name: 'Plans folder' }));

    await waitFor(() => expect(api.browse).toHaveBeenLastCalledWith(''));
  });

  test('folderPicker_upOneFolder_opensTheParent', async () => {
    const { user } = await openAt('home/car');

    await user.click(screen.getByText('Up one folder'));

    await waitFor(() => expect(api.browse).toHaveBeenLastCalledWith('home'));
  });

  test('folderPicker_browseRefused_saysWhyAndKeepsTheListing', async () => {
    api.browse.mockImplementation(async (path) => (path === 'home' ? refused(['Gone.', 'Sorry.']) : answered(ROOT)));
    const user = userEvent.setup();
    openPicker();
    await screen.findByText('home');

    await user.click(screen.getByRole('button', { name: 'home' }));

    await waitFor(() => expect(alertTexts()).toEqual(['Gone. Sorry.',
      'Each plan lives in a folder of its own. Open one, or make one here.']));
    expect(screen.getByLabelText('New folder in the plans folder')).toBeInTheDocument();
  });

  test('folderPicker_makeFolder_makesItAndOpensIt', async () => {
    api.makeDirectory.mockResolvedValue(answered({ path: 'home/car' }, 201));
    const { user } = await openAt('home');

    const makeButton = screen.getByRole('button', { name: 'Make folder' });
    expect(makeButton).toBeDisabled();
    await user.type(screen.getByLabelText("New folder in 'home'"), '  car  ');
    await user.click(makeButton);

    expect(api.makeDirectory).toHaveBeenCalledWith('home', 'car');
    await waitFor(() => expect(api.browse).toHaveBeenLastCalledWith('home/car'));
    expect(screen.getByLabelText("New folder in 'car'")).toHaveValue('');
  });

  test('folderPicker_makeFolderInThePlansFolder_sendsAnEmptyParent', async () => {
    api.makeDirectory.mockResolvedValue(answered({ path: 'home' }, 201));
    const { user } = await openAt('');

    await user.type(screen.getByLabelText('New folder in the plans folder'), 'home{Enter}');

    expect(api.makeDirectory).toHaveBeenCalledWith('', 'home');
  });

  test('folderPicker_makeFolderRefused_saysWhy', async () => {
    api.makeDirectory.mockResolvedValue(refused(['That name is taken.']));
    const { user } = await openAt('home');

    await user.type(screen.getByLabelText("New folder in 'home'"), 'car{Enter}');

    await waitFor(() => expect(alertTexts()).toEqual(['That name is taken.', 'The plan will live in home.']));
    expect(screen.getByLabelText("New folder in 'home'")).toHaveValue('car');
  });

  test('folderPicker_newFolderName_takesAtMostAHundred', async () => {
    await openAt('');

    expect(screen.getByLabelText('New folder in the plans folder')).toHaveAttribute('maxlength', '100');
  });
});
