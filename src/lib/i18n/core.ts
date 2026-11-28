// Bilingual text model (Mongolian-first, English second). Pure — safe in server and client code.
export type Lang = 'mn' | 'en';
export const LANGS: Lang[] = ['mn', 'en'];
export const DEFAULT_LANG: Lang = 'mn';
export const LANG_STORAGE_KEY = 'htd-lang';

/** A string in both languages. */
export interface L {
  mn: string;
  en: string;
}

/** Either a bilingual string, or a plain string typed by a user (shown as-is in both languages). */
export type Text = string | L;

export const l = (mn: string, en: string): L => ({ mn, en });

export const isL = (v: unknown): v is L =>
  !!v && typeof v === 'object' && typeof (v as L).mn === 'string' && typeof (v as L).en === 'string';

export const pick = (v: Text | null | undefined, lang: Lang): string => (v == null ? '' : typeof v === 'string' ? v : v[lang]);

/** Spread a Text into both languages (for composing bilingual messages from user content). */
export const both = (v: Text | null | undefined): L => (v == null ? { mn: '', en: '' } : typeof v === 'string' ? { mn: v, en: v } : v);

/** Build a bilingual string from one template evaluated per language. */
export const per = (f: (lang: Lang) => string): L => ({ mn: f('mn'), en: f('en') });

export const isLang = (v: unknown): v is Lang => v === 'mn' || v === 'en';
