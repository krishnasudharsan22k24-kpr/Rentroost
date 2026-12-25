import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Appearance, useColorScheme } from 'react-native';
import { DefaultTheme } from '@react-navigation/native';
import {
  DEFAULT_APP_PREFERENCES,
  getAppPreferences,
  updateAppPreferences,
} from '../database/repositories/settingsRepository';
import { COLORS } from '../styles/theme';

export const LIGHT_COLORS = {
  ...COLORS,
  cardBg: COLORS.white,
  surfaceElevated: '#F8FAFC',
  headingText: COLORS.primaryNavy,
  headerBg: COLORS.primaryNavy,
  whiteInk: '#FFFFFF',
  statusBarStyle: 'dark',
};

export const DARK_COLORS = {
  ...COLORS,
  primaryNavy: '#1E3A5F',
  primaryNavyLight: '#284B78',
  primaryNavySoft: '#1E293B',
  secondaryEmerald: '#10B981',
  secondaryEmeraldDark: '#059669',
  secondaryEmeraldSoft: '#064E3B',
  background: '#0B1220',
  white: '#162032',
  cardBg: '#162032',
  surfaceMuted: '#1E293B',
  surfaceElevated: '#1E293B',
  primaryText: '#F1F5F9',
  secondaryText: '#94A3B8',
  mutedText: '#64748B',
  headingText: '#F8FAFC',
  headerBg: '#0F1F36',
  whiteInk: '#FFFFFF',
  success: '#22C55E',
  successSoft: '#052E16',
  warning: '#F59E0B',
  warningSoft: '#451A03',
  error: '#EF4444',
  errorSoft: '#450A0A',
  border: '#263449',
  divider: '#263449',
  overlay: 'rgba(2, 6, 23, 0.72)',
  statusBarStyle: 'light',
};

/**
 * Resolves user-selected themeMode ('light' | 'dark' | 'system') against current OS color scheme.
 */
export function resolveThemeScheme(themeMode = 'light', systemColorScheme = 'light') {
  const mode = String(themeMode || 'light').toLowerCase();
  if (mode === 'dark') return 'dark';
  if (mode === 'light') return 'light';
  return systemColorScheme === 'dark' ? 'dark' : 'light';
}

/**
 * Returns light or dark RentRoost color palette for the resolved scheme.
 */
export function getThemePalette(resolvedScheme = 'light') {
  return resolvedScheme === 'dark' ? DARK_COLORS : LIGHT_COLORS;
}

/**
 * Builds React Navigation theme synchronized with active RentRoost palette.
 */
export function getNavigationTheme(resolvedScheme = 'light', colors = LIGHT_COLORS) {
  return {
    ...DefaultTheme,
    dark: resolvedScheme === 'dark',
    colors: {
      ...DefaultTheme.colors,
      primary: colors.secondaryEmerald,
      background: colors.background,
      card: colors.cardBg,
      text: colors.primaryText,
      border: colors.border,
      notification: colors.error,
    },
  };
}

const DEFAULT_THEME_VALUE = {
  preferences: { ...DEFAULT_APP_PREFERENCES },
  themeMode: DEFAULT_APP_PREFERENCES.themeMode,
  resolvedScheme: 'light',
  isDark: false,
  colors: LIGHT_COLORS,
  navigationTheme: getNavigationTheme('light', LIGHT_COLORS),
  refreshPreferences: async () => DEFAULT_APP_PREFERENCES,
  applyPreferencesUpdate: async (updates) => updates,
  setThemeMode: async () => {},
  setDateFormat: async () => {},
  setCurrencyCode: async () => {},
};

const ThemeContext = createContext(DEFAULT_THEME_VALUE);

function getSafeSystemScheme() {
  try {
    if (typeof useColorScheme === 'function') {
      return useColorScheme() || 'light';
    }
  } catch {
    // Fallback outside React Native runtime
  }
  try {
    if (Appearance && typeof Appearance.getColorScheme === 'function') {
      return Appearance.getColorScheme() || 'light';
    }
  } catch {
    // Fallback for test harnesses
  }
  return 'light';
}

/**
 * Global provider managing appearance mode, date display format, and currency display preferences.
 */
export function ThemeProvider({ initialPreferences = null, children }) {
  const detectedScheme = getSafeSystemScheme();
  const [systemScheme, setSystemScheme] = useState(detectedScheme);
  const [preferences, setPreferences] = useState(
    initialPreferences
      ? { ...DEFAULT_APP_PREFERENCES, ...initialPreferences }
      : { ...DEFAULT_APP_PREFERENCES }
  );

  useEffect(() => {
    setSystemScheme(detectedScheme);
  }, [detectedScheme]);

  useEffect(() => {
    if (!Appearance || typeof Appearance.addChangeListener !== 'function') return undefined;
    const sub = Appearance.addChangeListener(({ colorScheme }) => {
      if (colorScheme) {
        setSystemScheme(colorScheme);
      }
    });
    return () => {
      sub?.remove?.();
    };
  }, []);

  const refreshPreferences = useCallback(async () => {
    try {
      const next = await getAppPreferences();
      setPreferences(next);
      return next;
    } catch {
      return preferences;
    }
  }, [preferences]);

  useEffect(() => {
    if (!initialPreferences) {
      refreshPreferences();
    }
  }, [initialPreferences]);

  const applyPreferencesUpdate = useCallback(async (updates = {}) => {
    const next = await updateAppPreferences(updates);
    setPreferences(next);
    return next;
  }, []);

  const setThemeMode = useCallback(
    async (themeMode) => applyPreferencesUpdate({ themeMode }),
    [applyPreferencesUpdate]
  );

  const setDateFormat = useCallback(
    async (dateFormat) => applyPreferencesUpdate({ dateFormat }),
    [applyPreferencesUpdate]
  );

  const setCurrencyCode = useCallback(
    async (currencyCode) => applyPreferencesUpdate({ currencyCode }),
    [applyPreferencesUpdate]
  );

  const resolvedScheme = resolveThemeScheme(preferences.themeMode, systemScheme);
  const isDark = resolvedScheme === 'dark';
  const colors = getThemePalette(resolvedScheme);
  const navigationTheme = useMemo(
    () => getNavigationTheme(resolvedScheme, colors),
    [resolvedScheme, colors]
  );

  const value = useMemo(
    () => ({
      preferences,
      themeMode: preferences.themeMode,
      resolvedScheme,
      isDark,
      colors,
      navigationTheme,
      refreshPreferences,
      applyPreferencesUpdate,
      setThemeMode,
      setDateFormat,
      setCurrencyCode,
    }),
    [
      preferences,
      resolvedScheme,
      isDark,
      colors,
      navigationTheme,
      refreshPreferences,
      applyPreferencesUpdate,
      setThemeMode,
      setDateFormat,
      setCurrencyCode,
    ]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/**
 * Safely reads active RentRoost theme & formatting context, falling back cleanly in isolated tests.
 */
export function useAppTheme() {
  try {
    return useContext(ThemeContext) || DEFAULT_THEME_VALUE;
  } catch {
    return DEFAULT_THEME_VALUE;
  }
}

export default ThemeContext;
