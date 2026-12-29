import { useCallback, useEffect, useState } from 'react';
import * as api from '../api/plannerApi';
import { Severity, useNotify } from '../components/Notifications';
import { PAGE_TITLE } from '../pageTitle';

/**
 * The plans and templates are read again after each change made here. A plan that cannot be read has no archived mark,
 * so it stays among the active ones, where its error shows.
 */
export default function usePlansHome(onOpen) {
  const notify = useNotify();
  const [plans, setPlans] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [errors, setErrors] = useState([]);
  const [newPlan, setNewPlan] = useState(null);
  const [templateToRemove, setTemplateToRemove] = useState(null);
  const [isArchivedShown, setIsArchivedShown] = useState(false);

  const load = useCallback(async () => {
    const [plansResult, templatesResult] = await Promise.all([api.getPlans(), api.getTemplates()]);
    setErrors([...plansResult.errors, ...templatesResult.errors]);
    setPlans(plansResult.ok ? plansResult.data : []);
    setTemplates(templatesResult.ok ? templatesResult.data : []);
  }, []);

  useEffect(() => {
    document.title = PAGE_TITLE;
    load();
  }, [load]);

  const answerChange = async (result, doneMessage) => {
    if (!result.ok) {
      notify(result.errors.join(' '), Severity.Error);
      return;
    }
    notify(doneMessage);
    await load();
  };

  const archive = async (plan) => answerChange(await api.archivePlan(plan.id), `Archived '${plan.name}'.`);
  const unarchive = async (plan) => answerChange(
    await api.unarchivePlan(plan.id), `'${plan.name}' is back among the plans.`);

  const startBlankPlan = () => setNewPlan({ templateId: null });
  const startPlanFromTemplate = (template) => setNewPlan({ templateId: template.id });
  const closeNewPlan = () => setNewPlan(null);
  const openCreatedPlan = (plan) => {
    setNewPlan(null);
    onOpen(plan.id);
  };

  const askToRemoveTemplate = (template) => setTemplateToRemove(template);
  const cancelRemovingTemplate = () => setTemplateToRemove(null);
  const removeTemplate = async () => {
    const template = templateToRemove;
    setTemplateToRemove(null);
    await answerChange(await api.removeTemplate(template.id), `Removed the template '${template.name}'.`);
  };

  const toggleArchivedShown = () => setIsArchivedShown((isShown) => !isShown);

  const activePlans = plans?.filter((plan) => !plan.archived) ?? [];
  const archivedPlans = plans?.filter((plan) => plan.archived) ?? [];
  const isLoading = plans === null;
  const hasNoPlans = plans !== null && plans.length === 0 && errors.length === 0;
  const isEveryPlanArchived = activePlans.length === 0 && archivedPlans.length > 0;

  return {
    templates,
    errors,
    activePlans,
    archivedPlans,
    isLoading,
    hasNoPlans,
    isEveryPlanArchived,
    isArchivedShown,
    isNewPlanOpen: newPlan !== null,
    newPlanTemplateId: newPlan?.templateId ?? null,
    templateToRemove,
    archive,
    unarchive,
    startBlankPlan,
    startPlanFromTemplate,
    closeNewPlan,
    openCreatedPlan,
    askToRemoveTemplate,
    cancelRemovingTemplate,
    removeTemplate,
    toggleArchivedShown,
  };
}
