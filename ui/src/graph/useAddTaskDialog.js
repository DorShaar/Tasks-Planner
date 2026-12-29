import { useEffect, useState } from 'react';
import { TaskKind } from '../api/plannerModel';

/** The typed task and where it goes start again with each new request, and a change to the plan keeps them. */
export default function useAddTaskDialog({ request, plan, onClose, onAdd }) {
  const [name, setName] = useState('');
  const [after, setAfter] = useState([]);
  const [before, setBefore] = useState([]);
  const [errors, setErrors] = useState([]);
  const [isBusy, setIsBusy] = useState(false);

  const taskById = Object.fromEntries(plan.tasks.map((task) => [task.id, task]));
  const tasksOf = (taskIds) => (taskIds ?? []).map((taskId) => taskById[taskId]).filter(Boolean);

  useEffect(() => {
    if (request) {
      setName('');
      setAfter(tasksOf(request.after));
      setBefore(tasksOf(request.before));
      setErrors([]);
    }
  }, [request]);

  const changeName = (event) => setName(event.target.value);
  const pickAfter = (event, picked) => setAfter(picked);
  const pickBefore = (event, picked) => setBefore(picked);

  const submit = async (event) => {
    event.preventDefault();
    setIsBusy(true);
    const result = await onAdd({
      name: name.trim(),
      kind: request.kind,
      after: after.map((task) => task.id),
      before: before.map((task) => task.id),
    });
    setIsBusy(false);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    onClose();
  };

  const isGoal = request?.kind === TaskKind.Goal;
  const workTasks = plan.tasks.filter((task) => task.kind !== TaskKind.Goal);
  const canAdd = !isBusy && name.trim() !== '';

  return { name, after, before, errors, isGoal, workTasks, canAdd, changeName, pickAfter, pickBefore, submit };
}
