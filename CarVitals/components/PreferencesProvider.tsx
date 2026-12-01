'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useTheme } from 'next-themes';
import { usePathname } from 'next/navigation';
import {
  ACCENT_THEME_MAP,
  DEFAULT_PREFERENCES,
  UserPreferences,
} from '@/lib/preferences';

interface PreferencesContextValue {
  preferences: UserPreferences;
  loaded: boolean;
  refreshPreferences: () => Promise<void>;
  applyPreferences: (nextPrefs: UserPreferences) => void;
}

const PreferencesContext = createContext<PreferencesContextValue>({
  preferences: DEFAULT_PREFERENCES,
  loaded: false,
  refreshPreferences: async () => {},
  applyPreferences: () => {},
});

export function usePreferences() {
  return useContext(PreferencesContext);
}

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [loaded, setLoaded] = useState(false);
  const [syncedInitialTheme, setSyncedInitialTheme] = useState(false);
  const { setTheme, resolvedTheme } = useTheme();
  const pathname = usePathname();

  const refreshPreferences = useCallback(async () => {
    try {
      const res = await fetch('/api/user/preferences');
      if (res.ok) {
        const data = await res.json();
        if (data.preferences) {
          setPreferences((prev) => ({
            ...DEFAULT_PREFERENCES,
            ...prev,
            ...data.preferences,
          }));
          if (!syncedInitialTheme && data.preferences.theme) {
            setTheme(data.preferences.theme);
            setSyncedInitialTheme(true);
          }
        }
      } else {
        setPreferences(DEFAULT_PREFERENCES);
      }
    } catch {
      // 未登入或網路暫時異常時維持預設值
    } finally {
      setLoaded(true);
    }
  }, [setTheme, syncedInitialTheme]);

  useEffect(() => {
    refreshPreferences();
  }, [pathname, refreshPreferences]);

  // 動態將強調色系寫入 CSS Root 變數 (--primary, --primary-foreground, --ring)
  useEffect(() => {
    const palette = ACCENT_THEME_MAP[preferences.accentColor] || ACCENT_THEME_MAP.blue;
    const mode = resolvedTheme === 'light' ? palette.light : palette.dark;
    const root = document.documentElement;
    root.style.setProperty('--primary', mode.primary);
    root.style.setProperty('--primary-foreground', mode.primaryForeground);
    root.style.setProperty('--ring', mode.ring);
  }, [preferences.accentColor, resolvedTheme]);

  const applyPreferences = useCallback((nextPrefs: UserPreferences) => {
    setPreferences(nextPrefs);
    if (nextPrefs.theme) {
      setTheme(nextPrefs.theme);
    }
  }, [setTheme]);

  return (
    <PreferencesContext.Provider
      value={{
        preferences,
        loaded,
        refreshPreferences,
        applyPreferences,
      }}
    >
      {children}
    </PreferencesContext.Provider>
  );
}
