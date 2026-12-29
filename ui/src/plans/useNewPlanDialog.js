import { useCallback, useEffect, useState } from 'react';
import * as api from '../api/plannerApi';

export const NewPlanStep = Object.freeze({ Folder: 0, Goals: 1, Tasks: 2 });

export const PlanSource = Object.freeze({ Blank: 'blank', Template: 'template' });

const NO_TEMPLATE_ID = '';
const NO_END_DATE = '';

/**
 * The new plan typed so far starts again each time the dialog opens. A blank plan is made first, then its tasks one by
 * one, and if one is refused the plan made so far is opened.
 */
export default function useNewPlanDialog({ open, templates, initialTemplateId, onCreated }) {
  const [step, setStep] = useState(NewPlanStep.Folder);
  const [folder, setFolder] = useState(null);
  const [name, setName] = useState('');
  const [source, setSource] = useState(PlanSource.Blank);
  const [goals, setGoals] = useState(['']);
  const [tasks, setTasks] = useState(['']);
  const [templateId, setTemplateId] = useState(NO_TEMPLATE_ID);
  const [endDate, setEndDate] = useState(NO_END_DATE);
  const [errors, setErrors] = useState([]);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    setStep(NewPlanStep.Folder);
    setFolder(null);
    setName('');
    setSource(initialTemplateId ? PlanSource.Template : PlanSource.Blank);
    setGoals(['']);
    setTasks(['']);
    setTemplateId(initialTemplateId ?? templates[0]?.id ?? NO_TEMPLATE_ID);
    setEndDate(NO_END_DATE);
    setErrors([]);
  }, [open, initialTemplateId]);

  const pickFolder = useCallback((listing) => {
    setFolder(listing);
    if (listing) {
      setName((current) => current || listing.name);
    }
  }, []);

  const template = templates.find((candidate) => candidate.id === templateId);
  const filledGoals = filledNames(goals);
  const filledTasks = filledNames(tasks);
  const isFromTemplate = source === PlanSource.Template;
  const lastStep = isFromTemplate ? NewPlanStep.Goals : NewPlanStep.Tasks;
  const canGoOn = canLeaveStep(step, { folder, name, isFromTemplate, template, endDate, filledGoals });

  const isStepSkipped = (stepIndex) => isFromTemplate && stepIndex === NewPlanStep.Tasks;
  const changeName = (event) => setName(event.target.value);
  const changeTemplate = (event) => setTemplateId(event.target.value);
  const changeEndDate = (event) => setEndDate(event.target.value);
  const changeSource = (event, value) => {
    if (value) {
      setSource(value);
    }
  };
  const goBack = () => setStep(step - 1);
  const goOn = () => setStep(step + 1);

  const createFromTemplate = () => api.createPlan({
    name: name.trim(),
    directory: folder.path,
    templateId,
    endDate: endDate || null,
  });

  const createBlank = async () => {
    const created = await api.createPlan({ name: name.trim(), directory: folder.path, goals: filledGoals });
    if (!created.ok) {
      return created;
    }
    let latest = created;
    for (const task of filledTasks) {
      const added = await api.addTask(created.data.id, { name: task });
      if (!added.ok) {
        return latest;
      }
      latest = added;
    }
    return latest;
  };

  const create = async () => {
    setIsBusy(true);
    setErrors([]);
    const result = isFromTemplate ? await createFromTemplate() : await createBlank();
    setIsBusy(false);
    if (result.ok) {
      onCreated(result.data);
      return;
    }
    setErrors(result.errors);
  };

  return {
    step,
    lastStep,
    name,
    source,
    goals,
    tasks,
    templateId,
    template,
    endDate,
    errors,
    isBusy,
    isFromTemplate,
    canGoOn,
    isStepSkipped,
    pickFolder,
    changeName,
    changeSource,
    changeTemplate,
    changeEndDate,
    setGoals,
    setTasks,
    goBack,
    goOn,
    create,
  };
}

function filledNames(names) {
  return names.map((name) => name.trim()).filter(Boolean);
}

function canLeaveStep(step, { folder, name, isFromTemplate, template, endDate, filledGoals }) {
  if (step === NewPlanStep.Folder) {
    return Boolean(folder);
  }
  if (step === NewPlanStep.Goals) {
    return Boolean(name.trim()) && hasWhatThePlanStartsFrom({ isFromTemplate, template, endDate, filledGoals });
  }
  return true;
}

function hasWhatThePlanStartsFrom({ isFromTemplate, template, endDate, filledGoals }) {
  if (!isFromTemplate) {
    return filledGoals.length > 0;
  }
  if (!template) {
    return false;
  }
  const needsEndDate = template.hasDeadlines;
  return !needsEndDate || Boolean(endDate);
}
