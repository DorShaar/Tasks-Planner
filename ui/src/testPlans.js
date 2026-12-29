// Plans as the API answers them, for the page's tests.

export const TODAY = '2026-12-12';

function task(fields) {
  return {
    kind: 'task',
    status: 'todo',
    state: 'todo',
    optional: false,
    notes: '',
    deadline: null,
    owners: [],
    features: [],
    startedOn: null,
    doneOn: null,
    dependsOn: [],
    waitingOn: [],
    dependents: [],
    deadlineRange: { earliest: null, earliestSetBy: null, latest: null, latestSetBy: null },
    overdue: false,
    ...fields,
  };
}

export const OWN_A_CAR = task({
  id: 't_goal',
  name: 'Own a car',
  kind: 'goal',
  state: 'blocked',
  deadline: '2027-03-01',
  dependsOn: ['t_research', 't_money', 't_drive'],
  waitingOn: ['t_money'],
  deadlineRange: { earliest: '2027-01-15', earliestSetBy: 't_research', latest: null, latestSetBy: null },
});

export const RESEARCH = task({
  id: 't_research',
  name: 'Research',
  status: 'done',
  state: 'done',
  deadline: '2027-01-15',
  owners: ['Dor'],
  features: [{ name: 'Three models', delivered: true }, { name: 'Prices', delivered: false }],
  startedOn: '2026-12-01',
  doneOn: '2026-12-10',
  dependents: ['t_goal', 't_model'],
  deadlineRange: { earliest: null, earliestSetBy: null, latest: '2027-03-01', latestSetBy: 't_goal' },
  notes: 'Ask about the warranty',
});

export const SAVE_MONEY = task({
  id: 't_money',
  name: 'Save money',
  status: 'in_progress',
  state: 'in_progress',
  deadline: '2026-12-01',
  overdue: true,
  owners: ['Noa', 'Dor'],
  startedOn: '2026-12-05',
  dependents: ['t_goal', 't_insure'],
  deadlineRange: { earliest: null, earliestSetBy: null, latest: '2027-03-01', latestSetBy: 't_goal' },
});

export const TEST_DRIVE = task({
  id: 't_drive',
  name: 'Test drive',
  optional: true,
  dependents: ['t_goal'],
  deadlineRange: { earliest: null, earliestSetBy: null, latest: '2027-03-01', latestSetBy: 't_goal' },
});

export const PICK_A_MODEL = task({
  id: 't_model',
  name: 'Pick a model',
  status: 'on_hold',
  state: 'on_hold',
  startedOn: '2026-12-11',
  dependsOn: ['t_research'],
  features: [{ name: 'A colour', delivered: null }],
});

export const INSURE_IT = task({
  id: 't_insure',
  name: 'Insure it',
  state: 'blocked',
  dependsOn: ['t_money'],
  waitingOn: ['t_money'],
});

export const CAR_PLAN = {
  id: 'plan_car',
  name: 'Buy a car',
  directory: 'home/car',
  createdOn: '2026-11-30',
  archived: false,
  today: TODAY,
  tasks: [OWN_A_CAR, RESEARCH, SAVE_MONEY, TEST_DRIVE, PICK_A_MODEL, INSURE_IT],
  summary: {
    tasks: 5,
    goals: 1,
    goalsDone: 0,
    complete: false,
    completedOn: null,
    todo: 1,
    blocked: 1,
    in_progress: 1,
    on_hold: 1,
    done: 1,
    overdue: 1,
    nextDeadline: '2026-12-01',
  },
};

export const answered = (data, status = 200) => ({ ok: true, status, data, errors: [] });
export const refused = (errors, status = 400, data = null) => ({ ok: false, status, data, errors });
