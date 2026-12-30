import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as api from '../api/plannerApi';
import { Severity, useNotify } from '../components/Notifications';
import { planPageTitle } from '../pageTitle';

export const PlanDialog = Object.freeze({ Rename: 'rename', Template: 'template', Remove: 'remove' });

/**
 * Holds one plan as the API last answered it. Every change answers with the whole plan, and a refusal says which rule
 * it broke, in the panel when a task is picked and in the corner when not, or when the change was to another task.
 */
export default function usePlanPage({ planId, onHome }) {
  const notify = useNotify();
  const [plan, setPlan] = useState(null);
  const [loadErrors, setLoadErrors] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [refusal, setRefusal] = useState(null);
  const [addRequest, setAddRequest] = useState(null);
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [openDialog, setOpenDialog] = useState(null);
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;

  useEffect(() => {
    let isCurrent = true;
    setPlan(null);
    setLoadErrors([]);
    setSelectedId(null);
    const load = async () => {
      const result = await api.getPlan(planId);
      if (!isCurrent) {
        return;
      }
      if (!result.ok) {
        setLoadErrors(result.errors);
        return;
      }
      setPlan(result.data);
      document.title = planPageTitle(result.data.name);
    };
    load();
    return () => {
      isCurrent = false;
    };
  }, [planId]);

  const answerChange = useCallback(async (request, changedTaskId = selectedIdRef.current) => {
    const result = await request;
    if (result.ok) {
      setPlan(result.data);
      setRefusal(null);
    } else if (selectedIdRef.current && selectedIdRef.current === changedTaskId) {
      setRefusal(result.errors.join(' '));
    } else {
      notify(result.errors.join(' '), Severity.Warning);
    }
    return result;
  }, [notify]);

  const select = useCallback((taskId) => {
    setSelectedId(taskId);
    setRefusal(null);
  }, []);

  const closePanel = useCallback(() => select(null), [select]);
  const dismissRefusal = useCallback(() => setRefusal(null), []);

  const actions = useMemo(() => ({
    setStatus: (taskId, body) => answerChange(api.setStatus(planId, taskId, body), taskId),
    update: (taskId, body) => answerChange(api.updateTask(planId, taskId, body)),
    link: (taskId, dependsOnId) => answerChange(api.addDependency(planId, taskId, dependsOnId)),
    unlink: (taskId, dependsOnId) => answerChange(api.removeDependency(planId, taskId, dependsOnId)),
    remove: async (taskId) => {
      const result = await answerChange(api.removeTask(planId, taskId));
      if (result.ok) {
        select(null);
      }
    },
    addTask: (request) => setAddRequest(request),
  }), [answerChange, planId, select]);

  const closeAddTask = () => setAddRequest(null);

  const addTask = async (body) => {
    const taskIdsBefore = new Set(plan.tasks.map((task) => task.id));
    const result = await api.addTask(planId, body);
    if (!result.ok) {
      return result;
    }
    setPlan(result.data);
    const added = result.data.tasks.find((task) => !taskIdsBefore.has(task.id));
    if (added) {
      select(added.id);
    }
    return result;
  };

  const archive = async () => {
    const result = await api.archivePlan(planId);
    if (!result.ok) {
      notify(result.errors.join(' '), Severity.Error);
      return;
    }
    notify(`Archived '${plan.name}'. It is under Archived on the plans page.`);
    onHome();
  };

  const unarchive = async () => {
    const result = await api.unarchivePlan(planId);
    if (!result.ok) {
      notify(result.errors.join(' '), Severity.Error);
      return;
    }
    setPlan(result.data);
    notify(`'${plan.name}' is back among the plans.`);
  };

  const openMenu = (event) => setMenuAnchor(event.currentTarget);
  const closeMenu = () => setMenuAnchor(null);

  const openFromMenu = (dialog) => {
    setMenuAnchor(null);
    setOpenDialog(dialog);
  };

  const archiveFromMenu = () => {
    setMenuAnchor(null);
    if (plan.archived) {
      unarchive();
      return;
    }
    archive();
  };

  const closeDialog = () => setOpenDialog(null);

  const rename = async (name) => {
    const result = await answerChange(api.renamePlan(planId, name));
    if (result.ok) {
      document.title = planPageTitle(result.data.name);
    }
    return result;
  };

  const saveAsTemplate = async (name) => {
    const result = await api.saveAsTemplate(planId, name);
    if (result.ok) {
      notify(`Saved the template '${result.data.name}'.`);
    }
    return result;
  };

  const remove = async () => {
    setOpenDialog(null);
    const result = await api.removePlan(planId);
    if (!result.ok) {
      notify(result.errors.join(' '), Severity.Error);
      return;
    }
    notify(`Removed '${plan.name}'. Its folder and the other files in it are still there.`);
    onHome();
  };

  const selectedTask = plan?.tasks.find((task) => task.id === selectedId) ?? null;
  const isLoading = plan === null && loadErrors.length === 0;

  return {
    plan,
    loadErrors,
    isLoading,
    selectedId,
    selectedTask,
    refusal,
    addRequest,
    menuAnchor,
    openDialog,
    actions,
    select,
    closePanel,
    dismissRefusal,
    closeAddTask,
    addTask,
    openMenu,
    closeMenu,
    openFromMenu,
    archiveFromMenu,
    closeDialog,
    rename,
    saveAsTemplate,
    remove,
  };
}
