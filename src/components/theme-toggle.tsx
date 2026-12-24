"use client";
import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

type Theme = "light" | "dark";
const KEY = "pn-theme";

/** Sets the theme on <html> before the page paints (no flash). Rendered in the root layout's <head>. */
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("${KEY}");if(t!=="light"&&t!=="dark")t="dark";document.documentElement.dataset.theme=t}catch(e){document.documentElement.dataset.theme="dark"}})()`;

const readTheme = (): Theme => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

/** Light / dark switch. The choice is kept on this device; dark until the learner picks light. */
export function ThemeToggle({ className = "" }: { className?: string }) {
  // Read straight from <html data-theme>, so every switch on the page stays in step (null while rendering on the server).
  const theme = useSyncExternalStore<Theme | null>(subscribe, readTheme, () => null);
  function toggle() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(KEY, next);
    } catch {}
  }
  const dark = theme === "dark";
  return (
    <button
      type="button"
      className={`pn-theme-toggle ${dark ? "is-dark" : ""} ${className}`}
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Light mode" : "Dark mode"}
    >
      <span className="pn-theme-track" aria-hidden>
        <Sun size={14} className="sun" />
        <Moon size={14} className="moon" />
        <i />
      </span>
      <span className="pn-theme-label">{theme === null ? "Theme" : dark ? "Dark" : "Light"}</span>
    </button>
  );
}
