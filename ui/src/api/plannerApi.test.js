import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as api from './plannerApi';

const API_URL = 'http://localhost:5008';
const CORRELATION_ID_HEADER = 'Correlation-Id';

function answer(status, body, { statusText = '' } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText,
    json: async () => {
      if (body === undefined) {
        throw new SyntaxError('Unexpected end of JSON input');
      }
      return JSON.parse(body);
    },
  };
}

describe('plannerApi', () => {
  let fetchMock;

  beforeEach(() => {
    fetchMock = vi.fn(async () => answer(200, '{}'));
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function sent(callIndex = 0) {
    const [url, init] = fetchMock.mock.calls[callIndex];
    return { url, ...init };
  }

  test.each([
    ['getPlans', () => api.getPlans(), 'GET', '/planner/plans', undefined],
    ['getPlan', () => api.getPlan('plan 1/x'), 'GET', '/planner/plans/plan%201%2Fx', undefined],
    ['createPlan', () => api.createPlan({ name: 'Buy a car' }), 'POST', '/planner/plans', { name: 'Buy a car' }],
    ['renamePlan', () => api.renamePlan('p1', 'New'), 'PATCH', '/planner/plans/p1', { name: 'New' }],
    ['archivePlan', () => api.archivePlan('p1'), 'PATCH', '/planner/plans/p1', { archived: true }],
    ['unarchivePlan', () => api.unarchivePlan('p1'), 'PATCH', '/planner/plans/p1', { archived: false }],
    ['removePlan', () => api.removePlan('p1'), 'DELETE', '/planner/plans/p1', undefined],
    ['getRetrospective', () => api.getRetrospective('p1'), 'GET', '/planner/plans/p1/retrospective', undefined],
    ['saveAsTemplate', () => api.saveAsTemplate('p1', 'Big'), 'POST', '/planner/plans/p1/template', { name: 'Big' }],
    ['addTask', () => api.addTask('p1', { name: 'Research' }), 'POST', '/planner/plans/p1/tasks', { name: 'Research' }],
    ['updateTask', () => api.updateTask('p1', 't 1', { notes: 'x' }), 'PATCH', '/planner/plans/p1/tasks/t%201',
      { notes: 'x' }],
    ['setStatus', () => api.setStatus('p1', 't1', { status: 'done' }), 'PUT', '/planner/plans/p1/tasks/t1/status',
      { status: 'done' }],
    ['removeTask', () => api.removeTask('p1', 't1'), 'DELETE', '/planner/plans/p1/tasks/t1', undefined],
    ['addDependency', () => api.addDependency('p1', 't1', 't2'), 'POST', '/planner/plans/p1/dependencies',
      { task: 't1', dependsOn: 't2' }],
    ['removeDependency', () => api.removeDependency('p1', 't1', 't 2'), 'DELETE',
      '/planner/plans/p1/tasks/t1/dependencies/t%202', undefined],
    ['getTemplates', () => api.getTemplates(), 'GET', '/planner/templates', undefined],
    ['removeTemplate', () => api.removeTemplate('tpl_1'), 'DELETE', '/planner/templates/tpl_1', undefined],
    ['browse', () => api.browse('home/car x'), 'GET', '/planner/directories?path=home%2Fcar%20x', undefined],
    ['browseWithNoPath', () => api.browse(undefined), 'GET', '/planner/directories?path=', undefined],
    ['makeDirectory', () => api.makeDirectory('home', 'car'), 'POST', '/planner/directories',
      { parent: 'home', name: 'car' }],
    ['getSettings', () => api.getSettings(), 'GET', '/planner/settings', undefined],
  ])('request_%s_usesItsMethodPathAndBody', async (name, call, method, path, body) => {
    await call();

    const request = sent();
    expect(request.url).toBe(`${API_URL}${path}`);
    expect(request.method).toBe(method);
    expect(request.body).toBe(body === undefined ? undefined : JSON.stringify(body));
    expect(request.headers['Content-Type']).toBe('application/json');
  });

  test('request_everyCall_sendsANewCorrelationId', async () => {
    await api.getPlans();
    await api.getPlans();

    const first = sent(0).headers[CORRELATION_ID_HEADER];
    const second = sent(1).headers[CORRELATION_ID_HEADER];
    expect(first).toMatch(/^[0-9a-f-]{36}$/);
    expect(second).not.toBe(first);
  });

  test('request_answered_resolvesToOkWithTheData', async () => {
    fetchMock.mockResolvedValue(answer(201, '{"id": "p1"}'));

    expect(await api.createPlan({})).toEqual({ ok: true, status: 201, data: { id: 'p1' }, errors: [] });
  });

  test('request_noContent_resolvesToOkWithNoData', async () => {
    fetchMock.mockResolvedValue(answer(204, undefined));

    expect(await api.removePlan('p1')).toEqual({ ok: true, status: 204, data: null, errors: [] });
  });

  test('request_refusedWithErrors_resolvesToThoseErrorsAndTheBody', async () => {
    fetchMock.mockResolvedValue(answer(409, '{"errors": ["\'Own a car\' waits on \'Research\'"]}'));

    expect(await api.setStatus('p1', 't1', { status: 'done' })).toEqual({
      ok: false,
      status: 409,
      data: { errors: ["'Own a car' waits on 'Research'"] },
      errors: ["'Own a car' waits on 'Research'"],
    });
  });

  test('request_refusedWithABodyAndNoErrors_resolvesToTheBodyAndTheStatus', async () => {
    fetchMock.mockResolvedValue(answer(502, '{"message": "no upstream"}', { statusText: 'Bad Gateway' }));

    expect(await api.getPlans()).toEqual({
      ok: false,
      status: 502,
      data: { message: 'no upstream' },
      errors: ['The tasks planner answered 502 Bad Gateway.'],
    });
  });

  test('request_refusedWithNoJson_saysTheStatus', async () => {
    fetchMock.mockResolvedValue(answer(500, undefined, { statusText: 'Internal Server Error' }));

    expect(await api.getPlans()).toEqual({
      ok: false,
      status: 500,
      data: null,
      errors: ['The tasks planner answered 500 Internal Server Error.'],
    });
  });

  test('request_answeredWithNoJson_resolvesToOkWithNoData', async () => {
    fetchMock.mockResolvedValue(answer(200, undefined));

    expect(await api.getPlans()).toEqual({ ok: true, status: 200, data: null, errors: [] });
  });

  test('request_notAnswering_saysWhereItIsNotAnswering', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    expect(await api.getPlans()).toEqual({
      ok: false,
      status: 0,
      data: null,
      errors: [`The tasks planner is not answering at ${API_URL}.`],
    });
  });
});
