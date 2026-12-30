// Where you are is in the address, so a bookmark or a link reopens it: /, /plans/<id>, /plans/<id>/board,
// /plans/<id>/retrospective.

export const PlanTab = Object.freeze({ Plan: 'plan', Board: 'board', Retrospective: 'retrospective' });

export const HOME = Object.freeze({ planId: null, tab: PlanTab.Plan });

// The plan's own tab adds nothing to its address; each other tab adds its name.
const PLAN_ADDRESS = /^\/plans\/([^/]+)(?:\/(board|retrospective))?\/?$/;

export function readAddress() {
  const match = window.location.pathname.match(PLAN_ADDRESS);
  if (match === null) {
    return HOME;
  }
  const [, encodedPlanId, tab = PlanTab.Plan] = match;
  return { planId: decodeURIComponent(encodedPlanId), tab };
}

export function pathOf({ planId, tab }) {
  if (!planId) {
    return '/';
  }
  const planPath = `/plans/${encodeURIComponent(planId)}`;
  if (tab === PlanTab.Plan) {
    return planPath;
  }
  return `${planPath}/${tab}`;
}
