// SPDX-License-Identifier: LicenseRef-MITNC-1.1
import { useCallback, useEffect, useState } from 'react';

export type ThemePref = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';
export type GraphicsQuality = 'auto' | 'quality' | 'balanced' | 'performance';
export type ResolvedGraphicsQuality = 'quality' | 'balanced' | 'performance';

export interface UserPreferences {
  themePref: ThemePref;
  graphicsQuality: GraphicsQuality;
  reduceMotion: boolean | null;
  disableVisualEffects: boolean;
}

export const PREFERENCES_STORAGE_KEY = 'circuitmedic.preferences.v1';
export const LEGACY_THEME_STORAGE_KEY = 'circuitmedic.theme';

export const DEFAULT_PREFERENCES: UserPreferences = {
  themePref: 'system',
  graphicsQuality: 'auto',
  reduceMotion: null,
  disableVisualEffects: false,
};

const listeners = new Set<(next: UserPreferences) => void>();

function notifyListeners(next: UserPreferences): void {
  listeners.forEach((listener) => listener(next));
}

function isThemePref(value: unknown): value is ThemePref {
  return value === 'light' || value === 'dark' || value === 'system';
}

function isGraphicsQuality(value: unknown): value is GraphicsQuality {
  return (
    value === 'auto' ||
    value === 'quality' ||
    value === 'balanced' ||
    value === 'performance'
  );
}

function readLegacyThemePref(): ThemePref {
  if (typeof window === 'undefined') {
    return 'system';
  }
  try {
    const saved = window.localStorage.getItem(LEGACY_THEME_STORAGE_KEY);
    if (isThemePref(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage access errors in private/restricted browsers.
  }
  return 'system';
}

export function readStoredPreferences(): UserPreferences {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_PREFERENCES };
  }
  try {
    const raw = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        const record = parsed as Record<string, unknown>;
        return {
          themePref: isThemePref(record.themePref) ? record.themePref : readLegacyThemePref(),
          graphicsQuality: isGraphicsQuality(record.graphicsQuality)
            ? record.graphicsQuality
            : DEFAULT_PREFERENCES.graphicsQuality,
          reduceMotion:
            typeof record.reduceMotion === 'boolean' || record.reduceMotion === null
              ? record.reduceMotion
              : DEFAULT_PREFERENCES.reduceMotion,
          disableVisualEffects:
            typeof record.disableVisualEffects === 'boolean'
              ? record.disableVisualEffects
              : DEFAULT_PREFERENCES.disableVisualEffects,
        };
      }
    }
  } catch {
    // Ignore malformed JSON or storage access errors.
  }
  return {
    ...DEFAULT_PREFERENCES,
    themePref: readLegacyThemePref(),
  };
}

export function readStoredThemePref(): ThemePref {
  return readStoredPreferences().themePref;
}

export function resolveTheme(pref: ThemePref): ResolvedTheme {
  if (pref === 'light' || pref === 'dark') {
    return pref;
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

export function readOsReducedMotion(): boolean {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  return false;
}

function persistPreferences(prefs: UserPreferences): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
    window.localStorage.setItem(LEGACY_THEME_STORAGE_KEY, prefs.themePref);
  } catch {
    // Ignore storage access errors in private/restricted browsers.
  }
}

function clearStoredPreferences(): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.removeItem(PREFERENCES_STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_THEME_STORAGE_KEY);
  } catch {
    // Ignore storage access errors in private/restricted browsers.
  }
}

function applyPreferencesToDocument(
  prefs: UserPreferences,
  resolvedTheme: ResolvedTheme,
  resolvedReduceMotion: boolean,
): void {
  if (typeof document === 'undefined') {
    return;
  }
  const root = document.documentElement;
  root.dataset.theme = resolvedTheme;
  root.dataset.themePref = prefs.themePref;
  root.dataset.reduceMotion = resolvedReduceMotion ? 'true' : 'false';
  root.dataset.visualEffects = prefs.disableVisualEffects ? 'off' : 'on';
}

function subscribeMediaQuery(query: string, onChange: (matches: boolean) => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }
  const mq = window.matchMedia(query);
  onChange(Boolean(mq.matches));
  const handler = (event: MediaQueryListEvent) => {
    onChange(Boolean(event.matches));
  };
  if (typeof mq.addEventListener === 'function') {
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }
  return () => {};
}

export interface UsePreferencesResult {
  prefs: UserPreferences;
  themePref: ThemePref;
  theme: ResolvedTheme;
  graphicsQuality: GraphicsQuality;
  reduceMotion: boolean;
  disableVisualEffects: boolean;
  setThemePref: (next: ThemePref) => void;
  cycleThemePref: () => void;
  setGraphicsQuality: (next: GraphicsQuality) => void;
  setReduceMotion: (next: boolean | null) => void;
  setDisableVisualEffects: (next: boolean) => void;
  resetPreferences: () => void;
}

export function usePreferences(): UsePreferencesResult {
  const [prefs, setPrefs] = useState<UserPreferences>(() => readStoredPreferences());
  const [osDark, setOsDark] = useState<boolean>(() => resolveTheme('system') === 'dark');
  const [osReducedMotion, setOsReducedMotion] = useState<boolean>(() => readOsReducedMotion());

  const theme: ResolvedTheme =
    prefs.themePref === 'system' ? (osDark ? 'dark' : 'light') : prefs.themePref;
  const reduceMotion = prefs.reduceMotion ?? osReducedMotion;

  useEffect(() => {
    const sync = (next: UserPreferences) => setPrefs(next);
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, []);

  useEffect(() => {
    const unsubTheme = subscribeMediaQuery('(prefers-color-scheme: dark)', setOsDark);
    const unsubMotion = subscribeMediaQuery(
      '(prefers-reduced-motion: reduce)',
      setOsReducedMotion,
    );
    return () => {
      unsubTheme();
      unsubMotion();
    };
  }, []);

  useEffect(() => {
    applyPreferencesToDocument(prefs, theme, reduceMotion);
  }, [prefs, theme, reduceMotion]);

  const updatePrefs = useCallback((updater: (prev: UserPreferences) => UserPreferences) => {
    setPrefs((prev) => {
      const next = updater(prev);
      persistPreferences(next);
      const nextTheme = resolveTheme(next.themePref);
      const nextReduced = next.reduceMotion ?? readOsReducedMotion();
      applyPreferencesToDocument(next, nextTheme, nextReduced);
      notifyListeners(next);
      return next;
    });
  }, []);

  const setThemePref = useCallback(
    (next: ThemePref) => {
      updatePrefs((prev) => ({ ...prev, themePref: next }));
    },
    [updatePrefs],
  );

  const cycleThemePref = useCallback(() => {
    const order: ThemePref[] = ['light', 'dark', 'system'];
    updatePrefs((prev) => {
      const idx = order.indexOf(prev.themePref);
      return { ...prev, themePref: order[(idx + 1) % order.length] };
    });
  }, [updatePrefs]);

  const setGraphicsQuality = useCallback(
    (next: GraphicsQuality) => {
      updatePrefs((prev) => ({ ...prev, graphicsQuality: next }));
    },
    [updatePrefs],
  );

  const setReduceMotion = useCallback(
    (next: boolean | null) => {
      updatePrefs((prev) => ({ ...prev, reduceMotion: next }));
    },
    [updatePrefs],
  );

  const setDisableVisualEffects = useCallback(
    (next: boolean) => {
      updatePrefs((prev) => ({ ...prev, disableVisualEffects: next }));
    },
    [updatePrefs],
  );

  const resetPreferences = useCallback(() => {
    clearStoredPreferences();
    const next: UserPreferences = { ...DEFAULT_PREFERENCES };
    setPrefs(next);
    const nextTheme = resolveTheme(next.themePref);
    const nextReduced = readOsReducedMotion();
    applyPreferencesToDocument(next, nextTheme, nextReduced);
    notifyListeners(next);
  }, []);

  return {
    prefs,
    themePref: prefs.themePref,
    theme,
    graphicsQuality: prefs.graphicsQuality,
    reduceMotion,
    disableVisualEffects: prefs.disableVisualEffects,
    setThemePref,
    cycleThemePref,
    setGraphicsQuality,
    setReduceMotion,
    setDisableVisualEffects,
    resetPreferences,
  };
}
