"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Language } from "@/lib/i18n";

export type Theme = "dark" | "light";

type SettingsContextValue = {
  theme: Theme;
  language: Language;
  setTheme: (theme: Theme) => void;
  setLanguage: (language: Language) => void;
};

const SettingsContext = createContext<SettingsContextValue | null>(null);
const themeKey = "cryptosim-theme";
const languageKey = "cryptosim-language";

function isTheme(value: string | null): value is Theme {
  return value === "dark" || value === "light";
}

function isLanguage(value: string | null): value is Language {
  return value === "en" || value === "zh";
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("dark");
  const [language, setLanguageState] = useState<Language>("en");

  useEffect(() => {
    const storedTheme = window.localStorage.getItem(themeKey);
    const storedLanguage = window.localStorage.getItem(languageKey);
    if (isTheme(storedTheme)) setThemeState(storedTheme);
    if (isLanguage(storedLanguage)) setLanguageState(storedLanguage);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("light", theme === "light");
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.lang = language === "zh" ? "zh-CN" : "en";
    window.localStorage.setItem(themeKey, theme);
    window.localStorage.setItem(languageKey, language);
  }, [language, theme]);

  const value = useMemo(
    () => ({
      theme,
      language,
      setTheme: setThemeState,
      setLanguage: setLanguageState
    }),
    [language, theme]
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error("useSettings must be used within SettingsProvider");
  }
  return context;
}
