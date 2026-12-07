"use client";

import * as React from "react";
import { dictionaries, type TranslationKey } from "./dict";

export type Lang = "en" | "ru";
export const LANGS: { id: Lang; label: string }[] = [
  { id: "ru", label: "Русский" },
  { id: "en", label: "English" },
];

export type TranslateFn = (key: TranslationKey | (string & {}), vars?: Record<string, string | number>) => string;

interface LangContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: TranslateFn;
}

const LangContext = React.createContext<LangContextValue>({
  lang: "ru",
  setLang: () => {},
  t: (k) => k,
});

function translate(lang: Lang, key: string, vars?: Record<string, string | number>): string {
  const table = dictionaries[lang] ?? dictionaries.en;
  let s: string = table[key] ?? dictionaries.en[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  }
  return s;
}

// ---- Module-level translation (no hook needed; used by bulk-migrated files) ----
let currentLang: Lang = "ru";

export function setCurrentLang(l: Lang): void {
  currentLang = l;
}

export function getLang(): Lang {
  return currentLang;
}

/** Translate using the current language. Re-renders are driven by the language
 *  provider remounting the app shell (key={lang}). */
export function tr(key: string, vars?: Record<string, string | number>): string {
  return translate(currentLang, key, vars);
}

export function LanguageProvider({
  children,
  initialLang,
}: {
  children: React.ReactNode;
  initialLang: Lang;
}) {
  const [lang, setLangState] = React.useState<Lang>(initialLang);

  React.useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = React.useCallback((l: Lang) => {
    setLangState(l);
    document.cookie = `ritm_lang=${l}; path=/; max-age=31536000; samesite=lax`;
    try {
      localStorage.setItem("ritm_lang", l);
    } catch {
      /* ignore */
    }
    // Persist server-side as well (best effort).
    void fetch("/api/settings", {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-ritm-client": "1" },
      body: JSON.stringify({ language: l }),
    }).catch(() => {});
  }, []);

  const t = React.useCallback<TranslateFn>(
    (key, vars) => translate(lang, key as string, vars),
    [lang]
  );

  const value = React.useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useLang(): LangContextValue {
  return React.useContext(LangContext);
}

/** Server-side translation helper (for RSC pages). */
export function tServer(lang: Lang, key: string, vars?: Record<string, string | number>): string {
  return translate(lang, key, vars);
}
