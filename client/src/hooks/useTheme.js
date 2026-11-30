import { useState, useEffect, useCallback } from 'react';

// One shared place for light and dark mode.
//  - An explicit choice (the toggle) is saved and wins everywhere.
//  - With no saved choice, the device's light or dark setting is followed live.
//  - The choice carries across pages and open tabs.
// Keep the storage key in sync with the inline script in index.html.
const STORAGE_KEY = 'midway-theme';

const readSaved = () => {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === 'dark' || v === 'light' ? v : null;
  } catch {
    return null;
  }
};

const systemPrefersDark = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-color-scheme: dark)').matches;

export default function useTheme() {
  const [saved, setSaved] = useState(readSaved);
  const [systemDark, setSystemDark] = useState(systemPrefersDark);

  const isDark = saved ? saved === 'dark' : systemDark;

  // Follow the device setting while the user has not chosen
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e) => setSystemDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Pick up a change made in another tab
  useEffect(() => {
    const onStorage = (e) => { if (e.key === STORAGE_KEY) setSaved(readSaved()); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  const toggleTheme = useCallback(() => {
    const next = isDark ? 'light' : 'dark';
    setSaved(next);
    try { localStorage.setItem(STORAGE_KEY, next); } catch { /* private mode: keep it for this visit only */ }
  }, [isDark]);

  return { isDark, toggleTheme };
}
