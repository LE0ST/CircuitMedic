import { useCallback, useEffect, useState } from 'react';

export type ThemePref = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

const STORAGE_KEY = 'circuitmedic.theme';

export function readStoredThemePref(): ThemePref {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') {
      return saved;
    }
  } catch {
    // Ignore storage access errors in private/restricted browsers.
  }
  return 'system';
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

function applyThemeToDocument(pref: ThemePref, resolved: ResolvedTheme): void {
  if (typeof document === 'undefined') {
    return;
  }
  document.documentElement.dataset.theme = resolved;
  document.documentElement.dataset.themePref = pref;
}

export function useTheme(): {
  themePref: ThemePref;
  theme: ResolvedTheme;
  setThemePref: (next: ThemePref) => void;
  cycleThemePref: () => void;
} {
  const [themePref, setThemePrefState] = useState<ThemePref>(() => readStoredThemePref());
  const [theme, setTheme] = useState<ResolvedTheme>(() => resolveTheme(readStoredThemePref()));

  useEffect(() => {
    const resolved = resolveTheme(themePref);
    setTheme(resolved);
    applyThemeToDocument(themePref, resolved);
  }, [themePref]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => {
      if (themePref === 'system') {
        const resolved: ResolvedTheme = mq.matches ? 'dark' : 'light';
        setTheme(resolved);
        applyThemeToDocument('system', resolved);
      }
    };
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, [themePref]);

  const setThemePref = useCallback((next: ThemePref) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage access errors.
    }
    const resolved = resolveTheme(next);
    setThemePrefState(next);
    setTheme(resolved);
    applyThemeToDocument(next, resolved);
  }, []);

  const cycleThemePref = useCallback(() => {
    const order: ThemePref[] = ['light', 'dark', 'system'];
    const idx = order.indexOf(themePref);
    setThemePref(order[(idx + 1) % order.length]);
  }, [setThemePref, themePref]);

  return { themePref, theme, setThemePref, cycleThemePref };
}
