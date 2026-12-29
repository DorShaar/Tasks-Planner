// Where you are is in the address, so a bookmark or a link reopens it: /, /plans/<id>, /plans/<id>/retrospective.

export const PlanTab = Object.freeze({ Plan: 'plan', Retrospective: 'retrospective' });

export const HOME = Object.freeze({ planId: null, tab: PlanTab.Plan });

const PLAN_ADDRESS = /^\/plans\/([^/]+)(\/retrospective)?\/?$/;

export function readAddress() {
  const match = window.location.pathname.match(PLAN_ADDRESS);
  if (match === null) {
    return HOME;
  }
  const [, encodedPlanId, retrospective] = match;
  const tab = retrospective ? PlanTab.Retrospective : PlanTab.Plan;
  return { planId: decodeURIComponent(encodedPlanId), tab };
}

export function pathOf({ planId, tab }) {
  if (!planId) {
    return '/';
  }
  const planPath = `/plans/${encodeURIComponent(planId)}`;
  if (tab === PlanTab.Retrospective) {
    return `${planPath}/retrospective`;
  }
  return planPath;
}
