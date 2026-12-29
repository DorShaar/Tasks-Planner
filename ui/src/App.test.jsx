import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import * as api from './api/plannerApi';
import { answered, refused } from './testPlans';
import App from './App';

const shown = vi.hoisted(() => ({ planPage: null, plansHome: null, settingsDialog: null }));

vi.mock('./api/plannerApi', () => ({ getSettings: vi.fn() }));

vi.mock('./plan/PlanPage', () => ({
  default: (props) => {
    shown.planPage = props;
    return <div data-testid="plan-page">{`${props.planId} ${props.tab}`}</div>;
  },
}));

vi.mock('./plans/PlansHome', () => ({
  default: (props) => {
    shown.plansHome = props;
    return <div data-testid="plans-home" />;
  },
}));

vi.mock('./settings/SettingsDialog', () => ({
  default: (props) => {
    shown.settingsDialog = props;
    return <div data-testid="settings-dialog">{props.open ? 'open' : 'closed'}</div>;
  },
}));

const SETTINGS = { plansFolder: 'D:\\Plans' };

function visit(path) {
  window.history.replaceState(null, '', path);
}

beforeEach(() => {
  shown.planPage = null;
  shown.plansHome = null;
  shown.settingsDialog = null;
  api.getSettings.mockResolvedValue(answered(SETTINGS));
});

afterEach(() => {
  visit('/');
});

describe('App', () => {
  test('app_rootAddress_showsThePlans', () => {
    visit('/');

    render(<App />);

    expect(screen.getByTestId('plans-home')).toBeInTheDocument();
    expect(screen.queryByTestId('plan-page')).not.toBeInTheDocument();
  });

  test('app_planAddress_opensThePlan', () => {
    visit('/plans/plan_car');

    render(<App />);

    expect(screen.getByTestId('plan-page')).toHaveTextContent('plan_car plan');
  });

  test('app_planAddressWithTrailingSlash_opensThePlan', () => {
    visit('/plans/plan_car/');

    render(<App />);

    expect(screen.getByTestId('plan-page')).toHaveTextContent('plan_car plan');
  });

  test('app_retrospectiveAddress_opensTheRetrospective', () => {
    visit('/plans/plan_car/retrospective');

    render(<App />);

    expect(screen.getByTestId('plan-page')).toHaveTextContent('plan_car retrospective');
  });

  test('app_boardAddress_opensTheBoard', () => {
    visit('/plans/plan_car/board');

    render(<App />);

    expect(screen.getByTestId('plan-page')).toHaveTextContent('plan_car board');
  });

  test('app_boardTab_pushesItsAddress', () => {
    visit('/plans/plan_car');
    render(<App />);

    act(() => shown.planPage.onTab('board'));

    expect(window.location.pathname).toBe('/plans/plan_car/board');
  });

  test('app_encodedPlanId_isDecoded', () => {
    visit('/plans/plan%20car');

    render(<App />);

    expect(shown.planPage.planId).toBe('plan car');
  });

  test('app_unknownAddress_showsThePlans', () => {
    visit('/plans/plan_car/other');

    render(<App />);

    expect(screen.getByTestId('plans-home')).toBeInTheDocument();
  });

  test('app_settingsAnswered_handsThemToTheDialog', async () => {
    visit('/plans/plan_car');

    render(<App />);

    await waitFor(() => expect(shown.settingsDialog.settings).toEqual(SETTINGS));
  });

  test('app_settingsRefused_keepsNoSettings', async () => {
    api.getSettings.mockResolvedValue(refused(['down']));
    visit('/plans/plan_car');

    render(<App />);

    await waitFor(() => expect(api.getSettings).toHaveBeenCalledTimes(1));
    await act(async () => {});
    expect(shown.settingsDialog.settings).toBeNull();
  });

  test('app_planOpenedFromHome_pushesItsAddress', () => {
    visit('/');
    render(<App />);
    const historyLength = window.history.length;

    act(() => shown.plansHome.onOpen('plan_car'));

    expect(window.location.pathname).toBe('/plans/plan_car');
    expect(window.history.length).toBe(historyLength + 1);
    expect(screen.getByTestId('plan-page')).toHaveTextContent('plan_car plan');
  });

  test('app_planIdWithSpace_isEncodedInTheAddress', () => {
    visit('/');
    render(<App />);

    act(() => shown.plansHome.onOpen('plan car'));

    expect(window.location.pathname).toBe('/plans/plan%20car');
  });

  test('app_tabChanged_pushesTheRetrospectiveAddress', () => {
    visit('/plans/plan_car');
    render(<App />);

    act(() => shown.planPage.onTab('retrospective'));

    expect(window.location.pathname).toBe('/plans/plan_car/retrospective');
    expect(screen.getByTestId('plan-page')).toHaveTextContent('plan_car retrospective');

    act(() => shown.planPage.onTab('plan'));

    expect(window.location.pathname).toBe('/plans/plan_car');
  });

  test('app_home_goesBackToTheRoot', () => {
    visit('/plans/plan_car');
    render(<App />);

    act(() => shown.planPage.onHome());

    expect(window.location.pathname).toBe('/');
    expect(screen.getByTestId('plans-home')).toBeInTheDocument();
  });

  test('app_sameAddress_isNotPushedAgain', () => {
    visit('/');
    render(<App />);
    const historyLength = window.history.length;

    act(() => shown.plansHome.onHome());

    expect(window.history.length).toBe(historyLength);
  });

  test('app_backInTheBrowser_followsTheAddress', () => {
    visit('/');
    render(<App />);

    act(() => {
      window.history.replaceState(null, '', '/plans/plan_car/retrospective');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(screen.getByTestId('plan-page')).toHaveTextContent('plan_car retrospective');
  });

  test('app_unmounted_stopsFollowingTheAddress', () => {
    visit('/');
    const removed = vi.spyOn(window, 'removeEventListener');
    const { unmount } = render(<App />);

    unmount();

    expect(removed).toHaveBeenCalledWith('popstate', expect.any(Function));
    removed.mockRestore();
  });

  test('app_settingsOpenedFromHome_opensTheDialog', () => {
    visit('/');
    render(<App />);
    expect(screen.getByTestId('settings-dialog')).toHaveTextContent('closed');

    act(() => shown.plansHome.onSettings());

    expect(screen.getByTestId('settings-dialog')).toHaveTextContent('open');

    act(() => shown.settingsDialog.onClose());

    expect(screen.getByTestId('settings-dialog')).toHaveTextContent('closed');
  });

  test('app_settingsOpenedFromAPlan_opensTheDialog', () => {
    visit('/plans/plan_car');
    render(<App />);

    act(() => shown.planPage.onSettings());

    expect(screen.getByTestId('settings-dialog')).toHaveTextContent('open');
  });
});
