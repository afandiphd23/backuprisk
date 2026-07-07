import React, { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { useTranslation } from "react-i18next";

type Language = "en" | "ms";

interface LanguageContextType {
  language: Language;
  toggleLanguage: () => void;
  setLanguage: (lang: Language) => void;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const { i18n } = useTranslation();
  const [language, setLanguageState] = useState<Language>(() => {
    if (typeof window !== "undefined") {
      return (localStorage.getItem("acip-lang") as Language) || "ms";
    }
    return "ms";
  });

  useEffect(() => {
    i18n.changeLanguage(language);
    localStorage.setItem("acip-lang", language);
    document.documentElement.lang = language === "ms" ? "ms" : "en";
  }, [language, i18n]);

  const toggleLanguage = () => {
    setLanguageState((prev) => (prev === "en" ? "ms" : "en"));
  };

  const setLanguage = (newLang: Language) => {
    setLanguageState(newLang);
  };

  return (
    <LanguageContext.Provider value={{ language, toggleLanguage, setLanguage }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error("useLanguage must be used within a LanguageProvider");
  }
  return context;
}
