import { useCallback, useEffect, useState } from 'react';
import * as api from './api/plannerApi';
import { HOME, PlanTab, pathOf, readAddress } from './address';

/** Keeps where the page is in step with the browser's address, and holds the settings. */
export default function useApp() {
  const [address, setAddress] = useState(readAddress);
  const [settings, setSettings] = useState(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  useEffect(() => {
    const followAddress = () => setAddress(readAddress());
    window.addEventListener('popstate', followAddress);
    return () => window.removeEventListener('popstate', followAddress);
  }, []);

  useEffect(() => {
    const loadSettings = async () => {
      const result = await api.getSettings();
      if (result.ok) {
        setSettings(result.data);
      }
    };
    loadSettings();
  }, []);

  const go = useCallback((next) => {
    const path = pathOf(next);
    if (window.location.pathname !== path) {
      window.history.pushState(null, '', path);
    }
    setAddress(next);
  }, []);

  const goHome = useCallback(() => go(HOME), [go]);
  const openPlan = useCallback((planId) => go({ planId, tab: PlanTab.Plan }), [go]);
  const openTab = useCallback((tab) => go({ planId: address.planId, tab }), [go, address.planId]);
  const openSettings = useCallback(() => setIsSettingsOpen(true), []);
  const closeSettings = useCallback(() => setIsSettingsOpen(false), []);

  return {
    address,
    settings,
    isSettingsOpen,
    goHome,
    openPlan,
    openTab,
    openSettings,
    closeSettings,
  };
}
