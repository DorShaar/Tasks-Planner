import { beforeEach, describe, expect, test, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '@mui/material/styles';
import * as api from '../api/plannerApi';
import { createAppTheme } from '../theme/appTheme';
import { CAR_PLAN, answered, refused } from '../testPlans';
import { layoutOf } from '../testLayout';
import Retrospective from './Retrospective';

vi.mock('../api/plannerApi', () => ({ getRetrospective: vi.fn() }));

function row(fields) {
  return {
    kind: 'task',
    optional: false,
    status: 'todo',
    deadline: null,
    startedOn: null,
    doneOn: null,
    lateBy: null,
    owners: [],
    features: [],
    featuresDelivered: null,
    daysTaken: null,
    ...fields,
  };
}

const ROWS = [
  row({ id: 't_goal', name: 'Own a car', kind: 'goal', deadline: '2027-03-01' }),
  row({
    id: 't_research', name: 'Research', status: 'done', deadline: '2027-01-15', startedOn: '2026-12-01',
    doneOn: '2026-12-10', lateBy: -36, owners: ['Dor'], daysTaken: 9,
    features: [{ name: 'Three models', delivered: true }, { name: 'Prices', delivered: false }], featuresDelivered: 1,
  }),
  row({
    id: 't_money', name: 'Save money', status: 'in_progress', deadline: '2026-12-01', startedOn: '2026-12-05',
    lateBy: 11, owners: ['Noa', 'Dor'],
  }),
  row({ id: 't_drive', name: 'Test drive', optional: true, deadline: '2026-12-12', lateBy: 0 }),
  row({
    id: 't_model', name: 'Pick a model', status: 'on_hold', startedOn: '2026-12-11',
    features: [{ name: 'A colour', delivered: null }],
  }),
  row({
    id: 't_insure', name: 'Insure it', status: 'done', deadline: '2026-12-02', doneOn: '2026-12-05', lateBy: 3,
    daysTaken: 1, features: [{ name: 'Cover', delivered: true }], featuresDelivered: 1,
  }),
  row({ id: 't_gone', name: 'Not in the plan', status: 'todo', deadline: '2027-06-01' }),
];

const RETROSPECTIVE = {
  rows: ROWS,
  summary: {
    withDeadline: 4,
    onTime: 2,
    slipped: 2,
    done: 2,
    owners: [{ owner: 'Dor', withDeadline: 2, slipped: 1 }, { owner: 'Noa', withDeadline: 1, slipped: 0 }],
    featuresPlanned: 3,
    featuresDelivered: 2,
  },
};

const NOTHING_DUE = {
  rows: [row({ id: 't_goal', name: 'Own a car', kind: 'goal' })],
  summary: {
    withDeadline: 0, onTime: 0, slipped: 0, done: 0, owners: [], featuresPlanned: 0, featuresDelivered: 0,
  },
};

function openRetrospective({ plan = CAR_PLAN, mode = 'light' } = {}) {
  const view = render(
    <ThemeProvider theme={createAppTheme(mode)}>
      <Retrospective plan={plan} />
    </ThemeProvider>,
  );
  return {
    ...view,
    rerenderWith: (next) => view.rerender(
      <ThemeProvider theme={createAppTheme(mode)}>
        <Retrospective plan={next} />
      </ThemeProvider>,
    ),
  };
}

function rowNamed(name) {
  return screen.getByText(name, { selector: 'p' }).closest('tr');
}

function cellsOf(name) {
  return [...rowNamed(name).querySelectorAll('td')].map((cell) => cell.textContent);
}

function tile(label) {
  return screen.getByText(label, { selector: 'p' }).closest('.MuiCard-root');
}

beforeEach(() => {
  api.getRetrospective.mockResolvedValue(answered(RETROSPECTIVE));
});

describe('Retrospective', () => {
  test('retrospective_everyKindOfRowInTheLight_isLaidOutAsBefore', async () => {
    const { container } = openRetrospective();
    await screen.findByRole('table');

    expect(layoutOf(container)).toMatchSnapshot();
  });

  test('retrospective_everyKindOfRowInTheDark_isLaidOutAsBefore', async () => {
    const { container } = openRetrospective({ mode: 'dark' });
    await screen.findByRole('table');

    expect(layoutOf(container)).toMatchSnapshot();
  });

  test('retrospective_nothingDue_isLaidOutAsBefore', async () => {
    api.getRetrospective.mockResolvedValue(answered(NOTHING_DUE));
    const { container } = openRetrospective();
    await screen.findByRole('table');

    expect(layoutOf(container)).toMatchSnapshot();
  });

  test('retrospective_loading_showsAProgressBar', () => {
    api.getRetrospective.mockReturnValue(new Promise(() => {}));

    openRetrospective();

    expect(api.getRetrospective).toHaveBeenCalledWith('plan_car');
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  test('retrospective_refused_saysWhy', async () => {
    api.getRetrospective.mockResolvedValue(refused(['No plan.', 'Gone.'], 404));

    openRetrospective();

    expect(await screen.findByRole('alert')).toHaveTextContent('No plan. Gone.');
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  test('retrospective_tiles_sayTheFigures', async () => {
    openRetrospective();
    await screen.findByRole('table');

    expect(tile('On time')).toHaveTextContent('On time2 of 4of the tasks whose deadline has come');
    expect(tile('Slipped')).toHaveTextContent('Slipped2done late, or still open past the day');
    expect(tile('Done')).toHaveTextContent('Done2 of 7tasks and goals');
    expect(tile('Features delivered')).toHaveTextContent('Features delivered2 of 3of what the done tasks set out to deliver');
    const meters = screen.getAllByRole('meter').map((meter) => [
      meter.getAttribute('aria-label'), meter.getAttribute('aria-valuenow'), meter.getAttribute('aria-valuemax'),
    ]);
    expect(meters).toEqual([
      ['On time: 2 of 4', '2', '4'],
      ['Done: 2 of 7', '2', '7'],
      ['Features delivered: 2 of 3', '2', '3'],
      ['Dor: 1 of 2 slipped', '1', '2'],
      ['Noa: 0 of 1 slipped', '0', '1'],
    ]);
  });

  test('retrospective_nothingDue_saysSoInTheTiles', async () => {
    api.getRetrospective.mockResolvedValue(answered(NOTHING_DUE));
    openRetrospective();
    await screen.findByRole('table');

    expect(tile('On time')).toHaveTextContent('On time-No deadline has come yet');
    expect(tile('Slipped')).toHaveTextContent('Slipped0');
    expect(tile('Features delivered')).toHaveTextContent('Features delivered-No done task lists features');
    expect(screen.getAllByRole('meter').map((meter) => meter.getAttribute('aria-label'))).toEqual(['Done: 0 of 1']);
    expect(screen.queryByText('Who slipped')).not.toBeInTheDocument();
  });

  test('retrospective_owners_sayWhoSlipped', async () => {
    openRetrospective();
    await screen.findByRole('table');

    const owners = screen.getByText('Who slipped').closest('.MuiCard-root');
    expect(owners).toHaveTextContent("Of each owner's tasks whose deadline has come, how many slipped");
    const lines = within(owners).getAllByRole('listitem').map((item) => item.textContent);
    expect(lines).toEqual(['Dor1 of 2 tasks slipped', 'Noa0 of 1 task slipped']);
  });

  test('retrospective_table_hasItsHeadings', async () => {
    openRetrospective();

    const table = await screen.findByRole('table', { name: 'Every task along its triangle' });
    const headings = within(table).getAllByRole('columnheader').map((heading) => heading.textContent);
    expect(headings).toEqual(['', 'Time', 'Capacity', 'Quality', 'Task', 'Deadline', 'Done', 'Against the deadline',
      'Days taken', 'Owners', 'Features delivered']);
  });

  test('retrospective_rows_sayHowEachTaskWent', async () => {
    openRetrospective();
    await screen.findByRole('table');

    expect(cellsOf('Own a car')).toEqual(['Own a car', 'Mar 1, 2027', 'to do', 'not due yet', '-', 'no one named', 'none listed']);
    expect(cellsOf('Research')).toEqual(['Research', 'Jan 15, 2027', 'Dec 10, 2026', '36 days early', '9', 'Dor', '1 of 2']);
    expect(cellsOf('Save money')).toEqual(['Save money', 'Dec 1, 2026', 'in progress', '11 days late so far', '-',
      'NoaDor', 'none listed']);
    expect(cellsOf('Test drive')).toEqual(['Test driveoptional', 'Dec 12, 2026', 'to do', 'on the day', '-',
      'no one named', 'none listed']);
    expect(cellsOf('Pick a model')).toEqual(['Pick a model', 'none', 'on hold', '-', '-', 'no one named', '1 feature planned']);
    expect(cellsOf('Insure it')).toEqual(['Insure it', 'Dec 2, 2026', 'Dec 5, 2026', '3 days late', '1', 'no one named', '1 of 1']);
  });

  test('retrospective_lateness_isColouredByHowItWent', async () => {
    openRetrospective();
    await screen.findByRole('table');

    const chipOf = (name) => rowNamed(name).querySelector('td:nth-child(4) .MuiChip-root');
    expect(chipOf('Research')).toHaveClass('MuiChip-colorSuccess');
    expect(chipOf('Test drive')).toHaveClass('MuiChip-colorSuccess');
    expect(chipOf('Save money')).toHaveClass('MuiChip-colorWarning');
    expect(chipOf('Insure it')).toHaveClass('MuiChip-colorError');
    expect(within(chipOf('Research')).getByTestId('CheckCircleRoundedIcon')).toBeInTheDocument();
    expect(within(chipOf('Save money')).getByTestId('ScheduleRoundedIcon')).toBeInTheDocument();
    expect(within(chipOf('Insure it')).getByTestId('WarningAmberRoundedIcon')).toBeInTheDocument();
  });

  test('retrospective_states_comeFromThePlanAndElseTheStatus', async () => {
    openRetrospective();
    await screen.findByRole('table');

    const dotOf = (name) => rowNamed(name).querySelector('td:first-child [aria-label]').getAttribute('aria-label');
    expect(dotOf('Own a car')).toBe('Waiting');
    expect(dotOf('Insure it')).toBe('Waiting');
    expect(dotOf('Research')).toBe('Done');
    expect(dotOf('Not in the plan')).toBe('To do');
    expect(within(rowNamed('Own a car')).getByLabelText('Goal')).toBeInTheDocument();
    expect(within(rowNamed('Research')).queryByLabelText('Goal')).not.toBeInTheDocument();
  });

  test('retrospective_deliveredFeatures_listEachOneOnHover', async () => {
    const user = userEvent.setup();
    openRetrospective();
    await screen.findByRole('table');

    await user.hover(within(rowNamed('Research')).getByText('1 of 2'));

    const items = within(await screen.findByRole('tooltip')).getAllByRole('listitem').map((item) => item.textContent);
    expect(items).toEqual(['Delivered: Three models', 'Not delivered: Prices']);
  });

  test('retrospective_stateDot_namesTheStateOnHover', async () => {
    const user = userEvent.setup();
    openRetrospective();
    await screen.findByRole('table');

    await user.hover(rowNamed('Save money').querySelector('td:first-child [aria-label]'));

    expect(await screen.findByRole('tooltip')).toHaveTextContent('In progress');
  });

  test('retrospective_planChanged_asksAgain', async () => {
    const { rerenderWith } = openRetrospective();
    await screen.findByRole('table');

    rerenderWith({ ...CAR_PLAN, name: 'Buy a red car' });
    await screen.findByRole('table');

    expect(api.getRetrospective).toHaveBeenCalledTimes(2);
  });

  test('retrospective_planChangedWhileAsking_showsOnlyTheNewAnswer', async () => {
    let answerOld;
    api.getRetrospective.mockReturnValueOnce(new Promise((resolve) => { answerOld = resolve; }));
    api.getRetrospective.mockResolvedValueOnce(answered(NOTHING_DUE));
    const { rerenderWith } = openRetrospective();

    rerenderWith({ ...CAR_PLAN });
    await screen.findByRole('table');
    await act(async () => answerOld(answered(RETROSPECTIVE)));

    expect(screen.queryByText('Research', { selector: 'p' })).not.toBeInTheDocument();
  });

  test('retrospective_answeredAfterARefusal_clearsTheRefusal', async () => {
    api.getRetrospective.mockResolvedValueOnce(refused(['Busy.']));
    const { rerenderWith } = openRetrospective();
    await screen.findByRole('alert');

    rerenderWith({ ...CAR_PLAN });

    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.queryByText('Busy.')).not.toBeInTheDocument();
  });
});
