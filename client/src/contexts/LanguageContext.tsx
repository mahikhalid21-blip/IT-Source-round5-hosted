import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import i18n, { applyLanguageSettings, normalizeLanguage } from "@/lib/i18n";

type Language = "ar" | "en";
type LanguageContextType = {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (ar: string, en: string) => string;
};
const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children }: { children: ReactNode }) {
  // Bridge legacy two-string translations to the same language used by i18next.
  // Do not silently reset an Arabic choice or overwrite its document direction.
  const [language, setLanguageState] = useState<Language>(() =>
    normalizeLanguage(i18n.language || localStorage.getItem("language") || "en") as Language
  );
  useEffect(() => {
    const sync = (lng: string) => {
      const normalized = normalizeLanguage(lng) as Language;
      setLanguageState(normalized);
      localStorage.setItem("language", normalized);
      applyLanguageSettings(normalized);
    };
    sync(i18n.language || "en");
    i18n.on("languageChanged", sync);
    return () => { i18n.off("languageChanged", sync); };
  }, []);
  const setLanguage = (lang: Language) => { void i18n.changeLanguage(lang); };
  const t = (ar: string, en: string) => (language === "ar" ? ar : en);
  return <LanguageContext.Provider value={{ language, setLanguage, t }}>{children}</LanguageContext.Provider>;
}
export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useLanguage must be used within a LanguageProvider");
  return context;
}
