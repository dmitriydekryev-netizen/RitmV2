"use client";

import * as React from "react";

type Theme = "dark" | "light";

const ThemeContext = React.createContext<{ theme: Theme; setTheme: (t: Theme) => void; toggle: () => void }>({
  theme: "dark",
  setTheme: () => {},
  toggle: () => {},
});

export function ThemeProvider({
  children,
  initialTheme,
}: {
  children: React.ReactNode;
  initialTheme: Theme;
}) {
  const [theme, setThemeState] = React.useState<Theme>(initialTheme);

  React.useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    root.classList.toggle("light", theme === "light");
  }, [theme]);

  const setTheme = React.useCallback((t: Theme) => {
    setThemeState(t);
    document.cookie = `ritm_theme=${t}; path=/; max-age=31536000; samesite=lax`;
    try {
      localStorage.setItem("ritm_theme", t);
    } catch {
      /* ignore */
    }
    // Persist server-side as well (best effort).
    void fetch("/api/settings/theme", {
      method: "POST",
      headers: { "content-type": "application/json", "x-ritm-client": "1" },
      body: JSON.stringify({ theme: t }),
    }).catch(() => {});
  }, []);

  const toggle = React.useCallback(() => {
    setThemeState((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      document.cookie = `ritm_theme=${next}; path=/; max-age=31536000; samesite=lax`;
      try {
        localStorage.setItem("ritm_theme", next);
      } catch {
        /* ignore */
      }
      void fetch("/api/settings/theme", {
        method: "POST",
        headers: { "content-type": "application/json", "x-ritm-client": "1" },
        body: JSON.stringify({ theme: next }),
      }).catch(() => {});
      return next;
    });
  }, []);

  return <ThemeContext.Provider value={{ theme, setTheme, toggle }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return React.useContext(ThemeContext);
}
