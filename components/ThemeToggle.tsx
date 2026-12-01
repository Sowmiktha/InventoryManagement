"use client";

import { useSyncExternalStore } from "react";

type Theme = "light" | "dark";

const STORAGE_KEY = "stockpilot-theme";
const THEME_EVENT = "stockpilot-theme-change";

function getTheme(): Theme {
  if (typeof document === "undefined") return "light";
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  window.localStorage.setItem(STORAGE_KEY, theme);
  window.dispatchEvent(new Event(THEME_EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener(THEME_EVENT, onChange);

  const media = window.matchMedia?.("(prefers-color-scheme: dark)");
  const onSystemChange = () => {
    if (window.localStorage.getItem(STORAGE_KEY)) return;
    document.documentElement.dataset.theme = media?.matches ? "dark" : "light";
    onChange();
  };
  media?.addEventListener("change", onSystemChange);

  return () => {
    window.removeEventListener(THEME_EVENT, onChange);
    media?.removeEventListener("change", onSystemChange);
  };
}

export default function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, getTheme, () => "light");
  const nextTheme = theme === "dark" ? "light" : "dark";

  return (
    <button
      type="button"
      aria-label="Toggle dark mode"
      aria-pressed={theme === "dark"}
      onClick={() => applyTheme(nextTheme)}
      className="theme-toggle"
    >
      <span className="flex items-center gap-2">
        <span aria-hidden="true">{theme === "dark" ? "🌙" : "☀️"}</span>
        {theme === "dark" ? "Dark mode" : "Light mode"}
      </span>
      <span className="theme-toggle-track" aria-hidden="true">
        <span className="theme-toggle-thumb" />
      </span>
    </button>
  );
}
