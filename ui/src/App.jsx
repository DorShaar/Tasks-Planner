import PlanPage from './plan/PlanPage';
import PlansHome from './plans/PlansHome';
import SettingsDialog from './settings/SettingsDialog';
import useApp from './useApp';

export default function App() {
  const {
    address, settings, isSettingsOpen, goHome, openPlan, openTab, openSettings, closeSettings,
  } = useApp();

  return (
    <>
      {address.planId
        ? (
          <PlanPage
            planId={address.planId}
            tab={address.tab}
            onTab={openTab}
            onHome={goHome}
            onSettings={openSettings}
          />
        )
        : <PlansHome onOpen={openPlan} onHome={goHome} onSettings={openSettings} />}

      <SettingsDialog open={isSettingsOpen} settings={settings} onClose={closeSettings} />
    </>
  );
}
