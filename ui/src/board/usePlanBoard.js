import { useMemo, useState } from 'react';
import { TaskKind } from '../api/plannerModel';
import useStatusChange, { isHeldBack } from '../panel/useStatusChange';
import { columnsOf } from './columns';

/**
 * Follows a card dragged from column to column. A drop sets the task's status, and a card stays where it was until the
 * API answers with the plan changed, so a refused move never shows as made.
 */
export default function usePlanBoard({ plan, onSetStatus, onAddTask }) {
  const [draggedId, setDraggedId] = useState(null);
  const [overStatus, setOverStatus] = useState(null);
  const { doneTask, changeStatus, cancelDone, confirmDone } = useStatusChange({ onSetStatus });

  const columns = useMemo(() => columnsOf(plan.tasks), [plan]);
  const nameById = useMemo(() => Object.fromEntries(plan.tasks.map((task) => [task.id, task.name])), [plan]);
  const draggedTask = plan.tasks.find((task) => task.id === draggedId) ?? null;

  const isClosedTo = (status) => draggedTask !== null && isHeldBack(draggedTask, status);
  const canDropOn = (status) => draggedTask !== null && draggedTask.status !== status && !isClosedTo(status);

  const startDrag = (event, task) => {
    event.dataTransfer.effectAllowed = 'move';
    // Firefox starts no drag that carries nothing.
    event.dataTransfer.setData('text/plain', task.name);
    setDraggedId(task.id);
  };

  const endDrag = () => {
    setDraggedId(null);
    setOverStatus(null);
  };

  const dragOver = (event, status) => {
    if (!canDropOn(status)) {
      return;
    }
    // The browser refuses a drop unless the event is prevented.
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setOverStatus(status);
  };

  const dragLeave = (event) => {
    const isStillInside = event.currentTarget.contains(event.relatedTarget);
    if (!isStillInside) {
      setOverStatus(null);
    }
  };

  const drop = (event, status) => {
    if (!canDropOn(status)) {
      return;
    }
    event.preventDefault();
    endDrag();
    changeStatus(draggedTask, status);
  };

  const addTask = () => onAddTask({ kind: TaskKind.Task });
  const addGoal = () => onAddTask({ kind: TaskKind.Goal });

  return {
    columns,
    nameById,
    draggedTask,
    overStatus,
    doneTask,
    isClosedTo,
    startDrag,
    endDrag,
    dragOver,
    dragLeave,
    drop,
    cancelDone,
    confirmDone,
    addTask,
    addGoal,
  };
}
