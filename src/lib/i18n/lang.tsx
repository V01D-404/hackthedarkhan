'use client';

// Language state for the whole app: React context + localStorage ("htd-lang").
// Pages are prerendered in Mongolian; a stored English preference is applied right after mount.
// A tiny inline script in <head> hides the page for that first frame so there is no flash.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { DEFAULT_LANG, isLang, LANG_STORAGE_KEY, pick, type Lang, type Text } from './core';

interface LangValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  /** t(text) resolves a bilingual Text; t('Монгол', 'English') picks inline. */
  t: (a: Text, en?: string) => string;
}

const LangContext = createContext<LangValue | null>(null);

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(DEFAULT_LANG);

  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(LANG_STORAGE_KEY);
    } catch {
      /* storage unavailable */
    }
    // One-time sync with browser storage after mount (prerendered HTML is always Mongolian).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (isLang(stored) && stored !== DEFAULT_LANG) setLangState(stored);
    else document.documentElement.classList.remove('lang-wait');
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang;
    root.classList.remove('lang-wait');
  }, [lang]);

  // Keep other tabs of the same browser in step.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === LANG_STORAGE_KEY && isLang(e.newValue)) setLangState(e.newValue);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      /* keep working in memory */
    }
  }, []);

  const t = useCallback((a: Text, en?: string) => (en !== undefined ? (lang === 'en' ? en : (a as string)) : pick(a, lang)), [lang]);

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useLang() {
  const ctx = useContext(LangContext);
  if (!ctx) throw new Error('useLang must be used inside <LangProvider>');
  return ctx;
}

/** Inline translated text, usable from server components: <T mn="Тухай" en="About" /> or <T v={text} />. */
export function T({ v, mn, en }: { v?: Text; mn?: string; en?: string }) {
  const { lang } = useLang();
  return <>{v !== undefined ? pick(v, lang) : lang === 'en' ? en : mn}</>;
}
