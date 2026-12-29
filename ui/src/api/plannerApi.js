// Vite inlines the address at build time, from the argument Dockerfile.ui passes.
const API_URL = (import.meta.env.VITE_PLANNER_API_URL ?? 'http://localhost:5008').replace(/\/$/, '');

const NOT_ANSWERING_STATUS = 0;
const NO_CONTENT_STATUS = 204;

const planPath = (planId) => `/planner/plans/${encodeURIComponent(planId)}`;
const taskPath = (planId, taskId) => `${planPath(planId)}/tasks/${encodeURIComponent(taskId)}`;

export const getPlans = () => request('GET', '/planner/plans');
export const getPlan = (planId) => request('GET', planPath(planId));
export const createPlan = (body) => request('POST', '/planner/plans', body);
export const renamePlan = (planId, name) => request('PATCH', planPath(planId), { name });
export const archivePlan = (planId) => request('PATCH', planPath(planId), { archived: true });
export const unarchivePlan = (planId) => request('PATCH', planPath(planId), { archived: false });
export const removePlan = (planId) => request('DELETE', planPath(planId));
export const getRetrospective = (planId) => request('GET', `${planPath(planId)}/retrospective`);
export const saveAsTemplate = (planId, name) => request('POST', `${planPath(planId)}/template`, { name });

export const addTask = (planId, body) => request('POST', `${planPath(planId)}/tasks`, body);
export const updateTask = (planId, taskId, body) => request('PATCH', taskPath(planId, taskId), body);
export const setStatus = (planId, taskId, body) => request('PUT', `${taskPath(planId, taskId)}/status`, body);
export const removeTask = (planId, taskId) => request('DELETE', taskPath(planId, taskId));
export const addDependency = (planId, taskId, dependsOnId) =>
  request('POST', `${planPath(planId)}/dependencies`, { task: taskId, dependsOn: dependsOnId });
export const removeDependency = (planId, taskId, dependsOnId) =>
  request('DELETE', `${taskPath(planId, taskId)}/dependencies/${encodeURIComponent(dependsOnId)}`);

export const getTemplates = () => request('GET', '/planner/templates');
export const removeTemplate = (templateId) => request('DELETE', `/planner/templates/${encodeURIComponent(templateId)}`);

export const browse = (path) => request('GET', `/planner/directories?path=${encodeURIComponent(path ?? '')}`);
export const makeDirectory = (parent, name) => request('POST', '/planner/directories', { parent, name });

export const getSettings = () => request('GET', '/planner/settings');

/** Calls the API and answers { ok, status, data, errors }, so a refusal is an answer, not a throw. */
async function request(method, path, body) {
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', 'Correlation-Id': newCorrelationId() },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    return failure(NOT_ANSWERING_STATUS, [`The tasks planner is not answering at ${API_URL}.`]);
  }

  const data = await readJson(response);
  if (response.ok) {
    return { ok: true, status: response.status, data, errors: [] };
  }

  return failure(response.status, refusalErrors(data, response), data);
}

function refusalErrors(data, response) {
  const hasErrors = data !== null && data.errors !== undefined && data.errors !== null;
  if (hasErrors) {
    return data.errors;
  }
  return [`The tasks planner answered ${response.status} ${response.statusText}.`];
}

function failure(status, errors, data = null) {
  return { ok: false, status, data, errors };
}

async function readJson(response) {
  if (response.status === NO_CONTENT_STATUS) {
    return null;
  }
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function newCorrelationId() {
  return crypto.randomUUID();
}
