import { useEffect, useState } from 'react';
import { TaskStatus } from '../api/plannerModel';
import { formatDay } from '../format';
import { filledNames } from './useTaskPanel';

const NO_DEADLINE = '';

/** The typed name stays on one line; an empty name goes back to the saved one and an unchanged one saves nothing. */
export function useEditableName(task, onSave) {
  const [name, setName] = useState(task.name);

  const changeName = (event) => setName(event.target.value.replace(/\n/g, ' '));

  const save = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setName(task.name);
      return;
    }
    if (trimmed !== task.name) {
      onSave(trimmed);
    }
  };

  const leaveOnEnter = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      event.target.blur();
    }
  };

  return { name, changeName, save, leaveOnEnter };
}

/** The typed deadline is saved when it differs from the saved one, and the helper text says which days are allowed. */
export function useDeadlineField(task, taskById, onSave) {
  const [deadline, setDeadline] = useState(task.deadline ?? NO_DEADLINE);
  const range = task.deadlineRange;

  const save = (next) => {
    const isChanged = (next || null) !== (task.deadline || null);
    if (isChanged) {
      onSave(next || null);
    }
  };

  const changeDeadline = (event) => setDeadline(event.target.value);
  const saveTyped = () => save(deadline);
  const saveOnEnter = (event) => {
    if (event.key === 'Enter') {
      save(deadline);
    }
  };
  const clear = () => {
    setDeadline(NO_DEADLINE);
    save(NO_DEADLINE);
  };

  return { deadline, range, allowedDays: allowedDaysOf(range, taskById), changeDeadline, saveTyped, saveOnEnter, clear };
}

export function useFeaturesField(task, onSave) {
  const names = task.features.map((feature) => feature.name);
  const isDone = task.status === TaskStatus.Done;
  const showsDelivered = isDone && task.features.length > 0;

  const changeNames = (event, picked) => onSave(filledNames(picked).map((name) => ({ name })));
  const markDelivered = (feature, isDelivered) => onSave(task.features.map((other) => (
    other.name === feature.name ? { name: other.name, delivered: isDelivered } : other)));

  return { names, showsDelivered, changeNames, markDelivered };
}

/** The typed notes follow the saved ones when they change, and are saved when left changed. */
export function useNotesField(task, onSave) {
  const savedNotes = task.notes ?? '';
  const [notes, setNotes] = useState(savedNotes);
  useEffect(() => setNotes(task.notes ?? ''), [task.notes]);

  const changeNotes = (event) => setNotes(event.target.value);
  const save = () => {
    if (notes !== savedNotes) {
      onSave(notes);
    }
  };

  return { notes, changeNotes, save };
}

function allowedDaysOf(range, taskById) {
  const bounds = [];
  if (range.earliest) {
    bounds.push(`from ${formatDay(range.earliest)} ('${taskById[range.earliestSetBy]?.name}' comes before it)`);
  }
  if (range.latest) {
    bounds.push(`until ${formatDay(range.latest)} ('${taskById[range.latestSetBy]?.name}' comes after it)`);
  }
  if (bounds.length === 0) {
    return 'Any day - nothing before or after it is due';
  }
  return `Allowed ${bounds.join(', ')}`;
}
