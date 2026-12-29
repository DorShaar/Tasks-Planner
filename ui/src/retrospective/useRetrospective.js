import { useEffect, useMemo, useState } from 'react';
import * as api from '../api/plannerApi';

/**
 * The retrospective is asked for again whenever the plan changes, and an answer to an older plan is dropped. A row
 * takes the plan's state for its colour, as the graph does, or its status where the plan has no such task.
 */
export default function useRetrospective(plan) {
  const [retrospective, setRetrospective] = useState(null);
  const [errors, setErrors] = useState([]);

  useEffect(() => {
    let isCurrent = true;
    const load = async () => {
      const result = await api.getRetrospective(plan.id);
      if (!isCurrent) {
        return;
      }
      if (!result.ok) {
        setErrors(result.errors);
        return;
      }
      setRetrospective(result.data);
      setErrors([]);
    };
    load();
    return () => {
      isCurrent = false;
    };
  }, [plan]);

  const stateByTaskId = useMemo(
    () => Object.fromEntries(plan.tasks.map((task) => [task.id, task.state])), [plan]);
  const stateOf = (row) => stateByTaskId[row.id] ?? row.status;

  return { retrospective, errors, stateOf };
}
