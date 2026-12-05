/**
 * Theme: light, dark, or follow the operating system (default).
 * The resolved theme is written to <html data-theme="…">, which switches
 * every colour token in styles/globals.css.
 */

import { useEffect, useState } from 'react';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

const KEY = 'kaal_theme';
const listeners = new Set<() => void>();

function systemTheme(): ResolvedTheme {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function getThemePreference(): ThemePreference {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

export function resolveTheme(pref: ThemePreference = getThemePreference()): ResolvedTheme {
  return pref === 'system' ? systemTheme() : pref;
}

/** Apply the current preference to the document. */
export function applyTheme(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = resolveTheme();
}

export function setThemePreference(pref: ThemePreference): void {
  try {
    if (pref === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, pref);
  } catch {
    /* storage unavailable: theme still applies for this session */
  }
  applyTheme();
  listeners.forEach((l) => l());
}

/** Call once at startup, before the first render, to avoid a flash. */
export function initTheme(): void {
  applyTheme();
  if (typeof matchMedia === 'undefined') return;
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (getThemePreference() === 'system') {
      applyTheme();
      listeners.forEach((l) => l());
    }
  });
}

/** React hook: current preference, resolved theme and a setter. */
export function useTheme() {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return { preference: getThemePreference(), theme: resolveTheme(), setPreference: setThemePreference };
}
