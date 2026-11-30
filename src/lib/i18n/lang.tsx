'use client';

import { DEFAULT_LANG, pick, type Text } from './core';

const language: { lang: typeof DEFAULT_LANG; t: (value: Text, english?: string) => string } = {
  lang: DEFAULT_LANG,
  t: (value: Text) => pick(value, DEFAULT_LANG),
};

export function LangProvider({ children }: { children: React.ReactNode }) {
  return children;
}

export function useLang() {
  return language;
}

export function T({ v, mn }: { v?: Text; mn?: string; en?: string }) {
  return <>{v === undefined ? mn : pick(v, DEFAULT_LANG)}</>;
}
