import { createContext, useContext, useEffect, useState, useCallback } from 'react';

const STORAGE_KEY = 'theme';
const ThemeContext = createContext(null);

function getSystemTheme() {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function readStoredChoice() {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === 'light' || v === 'dark' || v === 'system' ? v : 'system';
  } catch {
    return 'system';
  }
}

function applyThemeToDom(resolved) {
  const root = document.documentElement;
  root.setAttribute('data-theme', resolved);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', resolved === 'dark' ? '#0B0B0C' : '#FFFFFF');
  }
}

export function ThemeProvider({ children }) {
  const [choice, setChoice] = useState(() => readStoredChoice());
  const [systemTheme, setSystemTheme] = useState(() => getSystemTheme());

  const resolved = choice === 'system' ? systemTheme : choice;

  useEffect(() => {
    applyThemeToDom(resolved);
  }, [resolved]);

  useEffect(() => {
    const t = setTimeout(() => {
      document.documentElement.classList.add('theme-ready');
    }, 60);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = e => setSystemTheme(e.matches ? 'dark' : 'light');
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    const onStorage = e => {
      if (e.key !== STORAGE_KEY) return;
      const v = e.newValue;
      setChoice(v === 'light' || v === 'dark' || v === 'system' ? v : 'system');
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setTheme = useCallback(next => {
    const valid = next === 'light' || next === 'dark' || next === 'system' ? next : 'system';
    setChoice(valid);
    try {
      localStorage.setItem(STORAGE_KEY, valid);
    } catch {
      // ignore storage errors
    }
  }, []);

  return (
    <ThemeContext.Provider value={{ choice, resolved, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
