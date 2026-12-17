import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { Sun, Moon, Monitor, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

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

const OPTIONS = [
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
  { id: 'system', label: 'System', icon: Monitor }
];

export function ThemeToggle({ className = '' }) {
  const { choice, resolved, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = e => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = e => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className={`theme-wrap ${className}`} ref={wrapRef}>
      <button
        type="button"
        className="ib theme-btn"
        aria-label={`Theme (${choice})`}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen(o => !o)}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={resolved}
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
            initial={{ rotate: -35, opacity: 0 }}
            animate={{ rotate: 0, opacity: 1 }}
            exit={{ rotate: 35, opacity: 0 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
          >
            {resolved === 'dark' ? <Moon size={18} strokeWidth={1.8} /> : <Sun size={18} strokeWidth={1.8} />}
          </motion.span>
        </AnimatePresence>
      </button>

      {open && (
        <div className="theme-menu" role="menu" aria-label="Choose color theme">
          {OPTIONS.map(opt => {
            const Icon = opt.icon;
            const active = choice === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                className={`theme-opt ${active ? 'on' : ''}`}
                onClick={() => {
                  setTheme(opt.id);
                  setOpen(false);
                }}
              >
                <Icon size={15} strokeWidth={1.8} />
                <span>{opt.label}</span>
                {active && <Check size={14} strokeWidth={2.4} style={{ marginLeft: 'auto', color: 'var(--accent-text)' }} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function ThemePills({ compact = false }) {
  const { choice, setTheme } = useTheme();
  return (
    <div className={`theme-pills ${compact ? 'compact' : ''}`} role="radiogroup" aria-label="Color theme">
      {OPTIONS.map(opt => {
        const Icon = opt.icon;
        const active = choice === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={active}
            className={`theme-pill ${active ? 'on' : ''}`}
            onClick={() => setTheme(opt.id)}
          >
            <Icon size={14} strokeWidth={1.8} />
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
