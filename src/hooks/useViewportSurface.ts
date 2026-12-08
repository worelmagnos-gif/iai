import { useEffect, useState } from 'react';
import type { AppSurfaceMode } from '../types';

const SURFACE_STORAGE_KEY = 'iai_magnos_surface_mode_v1';

function loadSurfacePreference(): AppSurfaceMode {
  try {
    const raw = localStorage.getItem(SURFACE_STORAGE_KEY);
    if (raw === 'site' || raw === 'mobile' || raw === 'auto') {
      return raw;
    }
  } catch {
    // Ignore storage error
  }
  return 'auto';
}

export function useViewportSurface() {
  const [preference, setPreference] = useState<AppSurfaceMode>(loadSurfacePreference);
  const [isNarrowScreen, setIsNarrowScreen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [isStandalonePwa, setIsStandalonePwa] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true
      : false
  );

  useEffect(() => {
    const handleResize = () => {
      setIsNarrowScreen(window.innerWidth < 768);
    };
    const mql = window.matchMedia('(display-mode: standalone)');
    const handleDisplayChange = () => {
      setIsStandalonePwa(
        mql.matches ||
          (window.navigator as unknown as { standalone?: boolean }).standalone === true
      );
    };

    window.addEventListener('resize', handleResize);
    mql.addEventListener('change', handleDisplayChange);
    return () => {
      window.removeEventListener('resize', handleResize);
      mql.removeEventListener('change', handleDisplayChange);
    };
  }, []);

  const updatePreference = (next: AppSurfaceMode) => {
    setPreference(next);
    try {
      localStorage.setItem(SURFACE_STORAGE_KEY, next);
    } catch {
      // Ignore storage error
    }
  };

  const activeSurface: 'site' | 'mobile' =
    preference === 'mobile'
      ? 'mobile'
      : preference === 'site'
        ? 'site'
        : isNarrowScreen || isStandalonePwa
          ? 'mobile'
          : 'site';

  return {
    preference,
    setPreference: updatePreference,
    activeSurface,
    isNarrowScreen,
    isStandalonePwa,
  };
}
