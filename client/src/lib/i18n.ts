import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

import en from '../locales/en/common.json';
import ar from '../locales/ar/common.json';

const resources = {
  en: { translation: en },
  ar: { translation: ar }
};

export function getDirection(lang: string): 'ltr' | 'rtl' {
  const normalizedLang = normalizeLanguage(lang);
  return normalizedLang === 'ar' ? 'rtl' : 'ltr';
}

export function normalizeLanguage(lang: string): string {
  if (!lang) return 'en';
  const baseLang = lang.split('-')[0].toLowerCase();
  return baseLang === 'ar' ? 'ar' : 'en';
}

export function applyLanguageSettings(lang: string) {
  const normalizedLang = normalizeLanguage(lang);
  const dir = getDirection(normalizedLang);
  document.documentElement.lang = normalizedLang;
  document.documentElement.dir = dir;
  document.documentElement.classList.remove('font-en', 'font-ar');
  document.documentElement.classList.add(normalizedLang === 'ar' ? 'font-ar' : 'font-en');
}

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: 'en',
    debug: false,
    interpolation: {
      escapeValue: false
    },
    detection: {
      order: ['localStorage', 'navigator'],
      caches: ['localStorage']
    }
  });

i18n.on('languageChanged', (lng) => {
  applyLanguageSettings(lng);
});

if (typeof window !== 'undefined') {
  applyLanguageSettings(i18n.language || 'en');
}

export default i18n;
