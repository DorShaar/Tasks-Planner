import { beforeEach, describe, expect, test, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as api from '../api/plannerApi';
import NotificationsProvider from '../components/Notifications';
import ColorModeProvider from '../theme/ColorMode';
import { CAR_PLAN, answered, refused } from '../testPlans';
import { layoutOf } from '../testLayout';
import PlansHome from './PlansHome';

const shown = vi.hoisted(() => ({ newPlan: null }));

vi.mock('../api/plannerApi', () => ({
  getPlans: vi.fn(),
  getTemplates: vi.fn(),
  archivePlan: vi.fn(),
  unarchivePlan: vi.fn(),
  removeTemplate: vi.fn(),
}));

vi.mock('./NewPlanDialog', () => ({
  default: (props) => {
    shown.newPlan = props;
    return <div data-testid="new-plan">{props.open ? `open ${props.initialTemplateId ?? ''}` : 'closed'}</div>;
  },
}));

const CAR = {
  id: 'plan_car',
  name: 'Buy a car',
  directory: 'home/car',
  archived: false,
  goals: ['Own a car'],
  summary: CAR_PLAN.summary,
};

const MOVE = {
  id: 'plan_move',
  name: 'Move house',
  directory: 'home/move',
  archived: false,
  goals: ['Live in Haifa', 'Sell the old flat'],
  summary: {
    tasks: 3, goals: 2, goalsDone: 2, complete: true, completedOn: '2026-12-08',
    todo: 0, blocked: 0, in_progress: 0, on_hold: 0, done: 3, overdue: 0, nextDeadline: null,
  },
};

const EMPTY = {
  id: 'plan_empty',
  name: 'Learn piano',
  directory: 'hobbies/piano',
  archived: false,
  goals: [],
  summary: {
    tasks: 0, goals: 0, goalsDone: 0, complete: false, completedOn: null,
    todo: 0, blocked: 0, in_progress: 0, on_hold: 0, done: 0, overdue: 0, nextDeadline: null,
  },
};

const BROKEN = { directory: 'work/broken', error: 'Expecting value: line 1 column 1 (char 0)' };

const OLD = { ...CAR, id: 'plan_old', name: 'Old trip', directory: 'trips/old', archived: true, goals: ['Visit Rome'] };

const CAR_TEMPLATE = {
  id: 'tpl_car', name: 'Car template', createdOn: '2026-12-01', fromPlan: 'Buy a car',
  goals: ['Own a car'], tasks: 5, hasDeadlines: true,
};

const TRIP_TEMPLATE = {
  id: 'tpl_trip', name: 'Trip', createdOn: '2026-12-02', fromPlan: 'Old trip',
  goals: ['Go', 'Come back'], tasks: 1, hasDeadlines: false,
};

let handlers;

function openHome({ mode = 'light' } = {}) {
  window.localStorage.setItem('tasks-planner.colorMode', mode);
  return render(
    <ColorModeProvider>
      <NotificationsProvider>
        <PlansHome onOpen={handlers.onOpen} onHome={handlers.onHome} onSettings={handlers.onSettings} />
      </NotificationsProvider>
    </ColorModeProvider>,
  );
}

function answerWith(plans, templates = []) {
  api.getPlans.mockResolvedValue(answered(plans));
  api.getTemplates.mockResolvedValue(answered(templates));
}

async function openLoaded(options) {
  const view = openHome(options);
  await waitFor(() => expect(screen.queryByRole('progressbar')).not.toBeInTheDocument());
  return view;
}

beforeEach(() => {
  handlers = { onOpen: vi.fn(), onHome: vi.fn(), onSettings: vi.fn() };
  shown.newPlan = null;
  window.localStorage.clear();
  document.title = '';
  answerWith([CAR, MOVE, EMPTY, BROKEN, OLD], [CAR_TEMPLATE, TRIP_TEMPLATE]);
});

describe('PlansHome', () => {
  test('plansHome_everyKindOfCardInTheLight_isLaidOutAsBefore', async () => {
    const user = userEvent.setup();
    const { container } = await openLoaded();
    await user.click(screen.getByRole('button', { name: 'Archived (1)' }));

    expect(layoutOf(container)).toMatchSnapshot();
  });

  test('plansHome_everyKindOfCardInTheDark_isLaidOutAsBefore', async () => {
    const { container } = await openLoaded({ mode: 'dark' });

    expect(layoutOf(container)).toMatchSnapshot();
  });

  test('plansHome_noPlans_isLaidOutAsBefore', async () => {
    answerWith([]);

    const { container } = await openLoaded();

    expect(layoutOf(container)).toMatchSnapshot();
  });

  test('plansHome_loading_showsAProgressBarAndTitlesThePage', () => {
    api.getPlans.mockReturnValue(new Promise(() => {}));

    openHome();

    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(document.title).toBe('Tasks planner');
    expect(screen.getByRole('heading', { name: 'Plans' })).toBeInTheDocument();
  });

  test('plansHome_loaded_showsTheActivePlansInOrder', async () => {
    await openLoaded();

    const names = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
    expect(names).toEqual(['Buy a car', 'Move house', 'Learn piano', 'Templates']);
    expect(screen.queryByText('Old trip')).not.toBeInTheDocument();
  });

  test('plansHome_planCard_saysHowFarItIs', async () => {
    await openLoaded();

    const card = screen.getByRole('heading', { name: 'Buy a car' }).closest('.MuiCard-root');
    expect(card).toHaveTextContent('home/car');
    expect(card).toHaveTextContent('Own a car');
    expect(card).toHaveTextContent('1 of 6 done');
    expect(card).toHaveTextContent('0 goals of 1 reached');
    expect(within(card).getByRole('img')).toHaveAttribute('aria-label', '1 done, 1 in progress, 1 on hold, 1 waiting, 1 to do');
    const chips = [...card.querySelectorAll('.MuiChip-label')].map((chip) => chip.textContent);
    expect(chips).toEqual(['1 in progress', '1 waiting', '1 on hold', '1 to do', '1 overdue', 'Next Dec 1, 2026']);
  });

  test('plansHome_completePlan_saysWhenItWasDone', async () => {
    await openLoaded();

    const card = screen.getByRole('heading', { name: 'Move house' }).closest('.MuiCard-root');
    expect(card).toHaveTextContent('5 of 5 done');
    expect(card).toHaveTextContent('2 goals of 2 reached');
    const chips = [...card.querySelectorAll('.MuiChip-label')].map((chip) => chip.textContent);
    expect(chips).toEqual(['Done Dec 8, 2026']);
  });

  test('plansHome_planWithNothing_drawsAnEmptyBar', async () => {
    await openLoaded();

    const card = screen.getByRole('heading', { name: 'Learn piano' }).closest('.MuiCard-root');
    expect(card).toHaveTextContent('0 of 0 done');
    expect(within(card).queryByRole('img')).not.toBeInTheDocument();
    expect(card.querySelectorAll('.MuiChip-root')).toHaveLength(0);
  });

  test('plansHome_unreadablePlan_saysWhy', async () => {
    await openLoaded();

    expect(screen.getByText('work/broken')).toBeInTheDocument();
    expect(screen.getByText('Its plan.json cannot be read: Expecting value: line 1 column 1 (char 0)')).toBeInTheDocument();
  });

  test('plansHome_cardClicked_opensThePlan', async () => {
    const user = userEvent.setup();
    await openLoaded();

    await user.click(screen.getByRole('heading', { name: 'Buy a car' }));

    expect(handlers.onOpen).toHaveBeenCalledWith('plan_car');
  });

  test('plansHome_archiveClicked_archivesAndReloads', async () => {
    const user = userEvent.setup();
    api.archivePlan.mockResolvedValue(answered({ ...CAR_PLAN, archived: true }));
    await openLoaded();
    expect(api.getPlans).toHaveBeenCalledTimes(1);

    await user.hover(screen.getByRole('button', { name: 'Archive Buy a car' }));
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Archive - keep it off this list');
    await user.click(screen.getByRole('button', { name: 'Archive Buy a car' }));

    expect(api.archivePlan).toHaveBeenCalledWith('plan_car');
    expect(await screen.findByText("Archived 'Buy a car'.")).toBeInTheDocument();
    expect(api.getPlans).toHaveBeenCalledTimes(2);
    expect(api.getTemplates).toHaveBeenCalledTimes(2);
    expect(handlers.onOpen).not.toHaveBeenCalled();
  });

  test('plansHome_archiveRefused_saysWhy', async () => {
    const user = userEvent.setup();
    api.archivePlan.mockResolvedValue(refused(['Busy.', 'Later.'], 503));
    await openLoaded();

    await user.click(screen.getByRole('button', { name: 'Archive Buy a car' }));

    const alert = await screen.findByText('Busy. Later.');
    expect(alert.closest('.MuiAlert-root')).toHaveClass('MuiAlert-colorError');
    expect(api.getPlans).toHaveBeenCalledTimes(1);
  });

  test('plansHome_archived_areFoldedUnderACount', async () => {
    const user = userEvent.setup();
    await openLoaded();

    const toggle = screen.getByRole('button', { name: 'Archived (1)' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('heading', { name: 'Old trip' })).toBeInTheDocument();

    await user.click(toggle);

    expect(screen.queryByRole('heading', { name: 'Old trip' })).not.toBeInTheDocument();
  });

  test('plansHome_unarchiveClicked_bringsItBack', async () => {
    const user = userEvent.setup();
    api.unarchivePlan.mockResolvedValue(answered(CAR_PLAN));
    await openLoaded();
    await user.click(screen.getByRole('button', { name: 'Archived (1)' }));

    await user.hover(screen.getByRole('button', { name: 'Unarchive Old trip' }));
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Bring it back among the plans');
    await user.click(screen.getByRole('button', { name: 'Unarchive Old trip' }));

    expect(api.unarchivePlan).toHaveBeenCalledWith('plan_old');
    expect(await screen.findByText("'Old trip' is back among the plans.")).toBeInTheDocument();
  });

  test('plansHome_everyPlanArchived_saysSo', async () => {
    answerWith([OLD]);

    await openLoaded();

    expect(screen.getByText('Every plan is archived.')).toBeInTheDocument();
    expect(screen.queryByText('No plans yet')).not.toBeInTheDocument();
  });

  test('plansHome_unreadablePlanBesideArchivedOnes_staysAmongTheActive', async () => {
    answerWith([OLD, BROKEN]);

    await openLoaded();

    expect(screen.getByText('work/broken')).toBeVisible();
    expect(screen.queryByText('Every plan is archived.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Archived (1)' })).toBeInTheDocument();
  });

  test('plansHome_noPlans_offersTheFirst', async () => {
    const user = userEvent.setup();
    answerWith([]);
    await openLoaded();

    expect(screen.getByText('No plans yet')).toBeInTheDocument();
    expect(screen.getByText('Pick a folder for it, say what done looks like, then the tasks that get there.'))
      .toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Templates' })).not.toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'New plan' })[1]);

    expect(screen.getByTestId('new-plan')).toHaveTextContent(/^open$/);
  });

  test('plansHome_refused_saysWhyAndShowsNoEmptyState', async () => {
    api.getPlans.mockResolvedValue(refused(['The plans folder is gone.']));
    api.getTemplates.mockResolvedValue(refused(['Templates too.']));

    await openLoaded();

    expect(screen.getByRole('alert')).toHaveTextContent('The plans folder is gone. Templates too.');
    expect(screen.queryByText('No plans yet')).not.toBeInTheDocument();
  });

  test('plansHome_onlyTemplatesRefused_stillShowsThePlans', async () => {
    api.getTemplates.mockResolvedValue(refused(['Templates are gone.']));

    await openLoaded();

    expect(screen.getByText('Templates are gone.')).toHaveClass('MuiAlert-message');
    expect(screen.getByRole('heading', { name: 'Buy a car' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Templates' })).not.toBeInTheDocument();
  });

  test('plansHome_templates_sayWhatTheyHold', async () => {
    await openLoaded();

    expect(screen.getByText('The shape of a plan you make again and again. Save one from a plan\'s menu.'))
      .toBeInTheDocument();
    const car = screen.getByText('Car template').closest('.MuiCard-root');
    expect(car).toHaveTextContent('1 goal, 5 tasks, with deadlines · from Buy a car');
    const trip = screen.getByText('Trip').closest('.MuiCard-root');
    expect(trip).toHaveTextContent('2 goals, 1 task · from Old trip');
  });

  test('plansHome_newPlan_opensTheDialogWithTheTemplates', async () => {
    const user = userEvent.setup();
    await openLoaded();
    expect(screen.getByTestId('new-plan')).toHaveTextContent('closed');

    await user.click(screen.getByRole('button', { name: 'New plan' }));

    expect(screen.getByTestId('new-plan')).toHaveTextContent(/^open$/);
    expect(shown.newPlan.templates).toEqual([CAR_TEMPLATE, TRIP_TEMPLATE]);

    act(() => shown.newPlan.onClose());

    expect(screen.getByTestId('new-plan')).toHaveTextContent('closed');
  });

  test('plansHome_useATemplate_opensTheDialogOnIt', async () => {
    const user = userEvent.setup();
    await openLoaded();

    const trip = screen.getByText('Trip').closest('.MuiCard-root');
    await user.click(within(trip).getByRole('button', { name: 'Use' }));

    expect(screen.getByTestId('new-plan')).toHaveTextContent('open tpl_trip');
  });

  test('plansHome_planCreated_opensIt', async () => {
    const user = userEvent.setup();
    await openLoaded();
    await user.click(screen.getByRole('button', { name: 'New plan' }));

    act(() => shown.newPlan.onCreated({ ...CAR_PLAN, id: 'plan_new' }));

    expect(handlers.onOpen).toHaveBeenCalledWith('plan_new');
    expect(screen.getByTestId('new-plan')).toHaveTextContent('closed');
  });

  test('plansHome_removeTemplate_asksThenRemovesAndReloads', async () => {
    const user = userEvent.setup();
    api.removeTemplate.mockResolvedValue(answered(null, 204));
    await openLoaded();

    await user.hover(screen.getByRole('button', { name: 'Remove the template Trip' }));
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Remove the template');
    await user.click(screen.getByRole('button', { name: 'Remove the template Trip' }));
    const dialog = await screen.findByRole('dialog', { name: "Remove the template 'Trip'?" });
    expect(dialog).toHaveTextContent('Plans made from it are not touched.');
    await user.click(within(dialog).getByRole('button', { name: 'Remove template' }));

    expect(api.removeTemplate).toHaveBeenCalledWith('tpl_trip');
    expect(await screen.findByText("Removed the template 'Trip'.")).toBeInTheDocument();
    expect(api.getTemplates).toHaveBeenCalledTimes(2);
  });

  test('plansHome_removeTemplateRefused_saysWhy', async () => {
    const user = userEvent.setup();
    api.removeTemplate.mockResolvedValue(refused(['Locked.']));
    await openLoaded();

    await user.click(screen.getByRole('button', { name: 'Remove the template Trip' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove template' }));

    const alert = await screen.findByText('Locked.');
    expect(alert.closest('.MuiAlert-root')).toHaveClass('MuiAlert-colorError');
    expect(api.getTemplates).toHaveBeenCalledTimes(1);
  });

  test('plansHome_removeTemplateCancelled_removesNothing', async () => {
    const user = userEvent.setup();
    await openLoaded();

    await user.click(screen.getByRole('button', { name: 'Remove the template Trip' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.removeTemplate).not.toHaveBeenCalled();
  });

  test('plansHome_barButtons_goHomeAndToSettings', async () => {
    const user = userEvent.setup();
    await openLoaded();

    await user.click(screen.getByRole('link', { name: 'Tasks planner' }));
    await user.click(screen.getByRole('button', { name: 'Settings' }));

    expect(handlers.onHome).toHaveBeenCalled();
    expect(handlers.onSettings).toHaveBeenCalled();
  });
});
