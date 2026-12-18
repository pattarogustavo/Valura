import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';

import en from './locales/en.json';
import pt from './locales/pt.json';
import fr from './locales/fr.json';
import de from './locales/de.json';
import es from './locales/es.json';
import it from './locales/it.json';

export const SUPPORTED_LANGUAGES = ['en', 'pt', 'fr', 'de', 'es', 'it'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const DEFAULT_LANGUAGE: SupportedLanguage = 'en';

const STORAGE_KEY = 'valura:language';

// Swiss-market app: the CHF prefix stays constant, only the number format
// (decimal/thousands separators) follows the active language.
export const LOCALE_TAG_BY_LANGUAGE: Record<SupportedLanguage, string> = {
  en: 'en-GB',
  pt: 'pt-PT',
  fr: 'fr-CH',
  de: 'de-CH',
  es: 'es-ES',
  it: 'it-IT',
};

i18n
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
      pt: { translation: pt },
      fr: { translation: fr },
      de: { translation: de },
      es: { translation: es },
      it: { translation: it },
    },
    lng: DEFAULT_LANGUAGE,
    fallbackLng: DEFAULT_LANGUAGE,
    interpolation: { escapeValue: false },
    returnEmptyString: false,
  });

/**
 * App always boots in English (the default language), then — once, as
 * early as possible after mount — this checks AsyncStorage for a language
 * the user previously picked in Settings and switches to it. Not device
 * locale detection: the user chooses the language explicitly.
 */
export async function loadPersistedLanguage(): Promise<void> {
  try {
    const saved = await AsyncStorage.getItem(STORAGE_KEY);
    if (saved && (SUPPORTED_LANGUAGES as readonly string[]).includes(saved) && saved !== i18n.language) {
      await i18n.changeLanguage(saved);
    }
  } catch (e) {
    if (__DEV__) console.warn('[i18n] loadPersistedLanguage failed:', e);
  }
}

export async function setLanguage(lang: SupportedLanguage): Promise<void> {
  await i18n.changeLanguage(lang);
  try {
    await AsyncStorage.setItem(STORAGE_KEY, lang);
  } catch (e) {
    if (__DEV__) console.warn('[i18n] setLanguage persist failed:', e);
  }
}

export function getCurrentLanguage(): SupportedLanguage {
  return (i18n.language?.split('-')[0] as SupportedLanguage) ?? DEFAULT_LANGUAGE;
}

/**
 * Translates a category's display name. System (default) categories are
 * looked up by their stable `slug` under the `categories` namespace, so
 * they follow the active language. A custom category the user created
 * has no translation entry, so its own stored `label` is used as-is.
 */
export function categoryLabel(
  t: (key: string) => string,
  category?: { slug: string; label: string } | null
): string {
  if (!category) return '';
  const key = `categories.${category.slug}`;
  const translated = t(key);
  return translated === key ? category.label : translated;
}

export default i18n;
