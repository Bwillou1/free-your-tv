import en from './en.json';
import fr from './fr.json';
import es from './es.json';
import de from './de.json';

export type Locale = 'en' | 'fr' | 'es' | 'de';

type Dictionary = typeof en;

const DICTIONARIES: Record<Locale, Dictionary> = { en, fr, es, de };

export const SUPPORTED_LOCALES: readonly { code: Locale; label: string }[] = [
  { code: 'en', label: 'EN' },
  { code: 'fr', label: 'FR' },
  { code: 'es', label: 'ES' },
  { code: 'de', label: 'DE' }
];

let currentLocale: Locale = detectInitialLocale();

function detectInitialLocale(): Locale {
  if (typeof navigator !== 'undefined') {
    const lang = (navigator.language || 'en').slice(0, 2).toLowerCase();
    if (lang === 'fr' || lang === 'es' || lang === 'de' || lang === 'en') {
      return lang;
    }
  }
  return 'en';
}

export function getLocale(): Locale {
  return currentLocale;
}

export function setLocale(locale: Locale): void {
  currentLocale = locale;
  if (typeof document !== 'undefined') {
    document.documentElement.lang = locale;
  }
}

/**
 * Resolves a dot-delimited translation key from the active dictionary.
 * Falls back to English, then to the key itself if missing.
 */
export function t(key: string, variables: Record<string, string | number> = {}): string {
  const value = lookup(DICTIONARIES[currentLocale], key) ?? lookup(DICTIONARIES.en, key);
  if (typeof value !== 'string') return key;
  return value.replace(/\{([\w]+)\}/g, (match, name: string) =>
    name in variables ? String(variables[name]) : match
  );
}

function lookup(obj: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, part) => {
    if (acc && typeof acc === 'object' && part in acc) {
      return (acc as Record<string, unknown>)[part];
    }
    return undefined;
  }, obj);
}
