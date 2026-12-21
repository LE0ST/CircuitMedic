// SPDX-License-Identifier: LicenseRef-MITNC-1.0
import {
  readStoredThemePref,
  resolveTheme,
  usePreferences,
  type ResolvedTheme,
  type ThemePref,
} from '../preferences/preferences';

export type { ResolvedTheme, ThemePref };
export { readStoredThemePref, resolveTheme };

export function useTheme(): {
  themePref: ThemePref;
  theme: ResolvedTheme;
  setThemePref: (next: ThemePref) => void;
  cycleThemePref: () => void;
} {
  const { themePref, theme, setThemePref, cycleThemePref } = usePreferences();
  return { themePref, theme, setThemePref, cycleThemePref };
}
