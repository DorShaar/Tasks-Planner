// These are the API's words and limits, as app/Plans/Models.py and Workspace.py name them.

export const TaskKind = Object.freeze({ Task: 'task', Goal: 'goal' });

export const TaskStatus = Object.freeze({ Todo: 'todo', InProgress: 'in_progress', OnHold: 'on_hold', Done: 'done' });

export const TaskState = Object.freeze({
  Todo: 'todo',
  Blocked: 'blocked',
  InProgress: 'in_progress',
  OnHold: 'on_hold',
  Done: 'done',
});

export const MAX_NAME_LENGTH = 200;
export const MAX_FOLDER_NAME_LENGTH = 100;
