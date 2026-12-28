"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

type Theme = "light" | "dark" | "system";
type Resolved = "light" | "dark";

const ThemeContext = createContext<{ theme: Theme; resolvedTheme: Resolved; setTheme: (theme: string) => void }>({
  theme: "system",
  resolvedTheme: "light",
  setTheme: () => {},
});

const asTheme = (value: string | null, fallback: Theme = "system"): Theme => (value === "light" || value === "dark" || value === "system" ? value : fallback);
const systemTheme = (): Resolved => (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
const resolve = (theme: Theme): Resolved => (theme === "system" ? systemTheme() : theme);

function apply(theme: Theme) {
  const resolved = resolve(theme);
  document.documentElement.setAttribute("data-theme", resolved);
  document.documentElement.style.colorScheme = resolved;
}

/** Theme state only. The blocking script in Shell sets the first paint, so this provider does not inject a script tag. */
export function ThemeProvider({ defaultTheme, children }: { defaultTheme: Theme; children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(defaultTheme);
  const [resolvedTheme, setResolvedTheme] = useState<Resolved>("light");

  useEffect(() => {
    const stored = asTheme(localStorage.getItem("theme"), defaultTheme);
    setThemeState(stored);
    setResolvedTheme(resolve(stored));
    apply(stored);
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (asTheme(localStorage.getItem("theme"), defaultTheme) !== "system") return;
      setResolvedTheme(systemTheme());
      apply("system");
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [defaultTheme]);

  const setTheme = useCallback((value: string) => {
    const next = asTheme(value);
    setThemeState(next);
    try {
      localStorage.setItem("theme", next);
    } catch {
      // Private mode can block storage; the page can still switch for this visit.
    }
    setResolvedTheme(resolve(next));
    apply(next);
  }, []);

  const value = useMemo(() => ({ theme, resolvedTheme, setTheme }), [theme, resolvedTheme, setTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
