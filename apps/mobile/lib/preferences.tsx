import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  AppColors,
  darkColors,
  lightColors,
  ThemeMode,
} from "../constants/theme";

const THEME_STORAGE_KEY = "safeher_theme";
const PREFS_STORAGE_KEY = "safeher_preferences";

export interface SafetyPreferences {
  // User preferences
  autoShareSos: boolean;
  soundEnabled: boolean;
  // Guardian preferences
  emergencySiren: boolean;
  smsFallback: boolean;
  autoRefreshStream: boolean;
  // Volunteer preferences
  volunteerSoundAlerts: boolean;
}

const DEFAULT_PREFERENCES: SafetyPreferences = {
  autoShareSos: true,
  soundEnabled: true,
  emergencySiren: true,
  smsFallback: true,
  autoRefreshStream: true,
  volunteerSoundAlerts: true,
};

interface AppPreferencesContextValue {
  theme: ThemeMode;
  isDark: boolean;
  colors: AppColors;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  prefs: SafetyPreferences;
  setPref: <K extends keyof SafetyPreferences>(
    key: K,
    value: SafetyPreferences[K]
  ) => void;
}

const AppPreferencesContext = createContext<AppPreferencesContextValue>({
  theme: "light",
  isDark: false,
  colors: lightColors,
  setTheme: () => {},
  toggleTheme: () => {},
  prefs: DEFAULT_PREFERENCES,
  setPref: () => {},
});

export function AppPreferencesProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [theme, setThemeState] = useState<ThemeMode>("light");
  const [prefs, setPrefsState] =
    useState<SafetyPreferences>(DEFAULT_PREFERENCES);

  useEffect(() => {
    (async () => {
      try {
        const [savedTheme, savedPrefs] = await Promise.all([
          AsyncStorage.getItem(THEME_STORAGE_KEY),
          AsyncStorage.getItem(PREFS_STORAGE_KEY),
        ]);
        if (savedTheme === "dark" || savedTheme === "light") {
          setThemeState(savedTheme);
        }
        if (savedPrefs) {
          const parsed = JSON.parse(savedPrefs);
          if (parsed && typeof parsed === "object") {
            setPrefsState((prev) => ({ ...prev, ...parsed }));
          }
        }
      } catch {
        // keep defaults
      }
    })();
  }, []);

  const setTheme = useCallback((mode: ThemeMode) => {
    setThemeState(mode);
    AsyncStorage.setItem(THEME_STORAGE_KEY, mode).catch(() => {});
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: ThemeMode = prev === "dark" ? "light" : "dark";
      AsyncStorage.setItem(THEME_STORAGE_KEY, next).catch(() => {});
      return next;
    });
  }, []);

  const setPref = useCallback(
    <K extends keyof SafetyPreferences>(
      key: K,
      value: SafetyPreferences[K]
    ) => {
      setPrefsState((prev) => {
        const next = { ...prev, [key]: value };
        AsyncStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next)).catch(
          () => {}
        );
        return next;
      });
    },
    []
  );

  const value = useMemo<AppPreferencesContextValue>(
    () => ({
      theme,
      isDark: theme === "dark",
      colors: theme === "dark" ? darkColors : lightColors,
      setTheme,
      toggleTheme,
      prefs,
      setPref,
    }),
    [theme, setTheme, toggleTheme, prefs, setPref]
  );

  return (
    <AppPreferencesContext.Provider value={value}>
      {children}
    </AppPreferencesContext.Provider>
  );
}

export function useAppPreferences() {
  return useContext(AppPreferencesContext);
}
