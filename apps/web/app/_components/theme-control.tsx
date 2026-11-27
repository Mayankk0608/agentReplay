"use client";

import { ChevronDown, SunMoon } from "lucide-react";
import { useSyncExternalStore } from "react";

const storageKey = "agentreplay-theme";
const eventName = "agentreplay-theme-change";

function applyPreference(value: string | null) {
  if (value === "light" || value === "dark" || value === "system") {
    document.documentElement.dataset.theme = value;
  } else {
    delete document.documentElement.dataset.theme;
  }
  window.dispatchEvent(new Event(eventName));
}

function observePreference(notify: () => void) {
  function sync(event: StorageEvent) {
    if (event.key === storageKey || event.key === null) {
      applyPreference(event.newValue);
    }
  }

  window.addEventListener(eventName, notify);
  window.addEventListener("storage", sync);
  return () => {
    window.removeEventListener(eventName, notify);
    window.removeEventListener("storage", sync);
  };
}

export function ThemeControl() {
  const preference = useSyncExternalStore(
    observePreference,
    () => document.documentElement.dataset.theme ?? "default",
    () => "default",
  );
  return (
    <label className="theme-control">
      <SunMoon size={16} aria-hidden="true" />
      <span className="select-control">
        <select
          aria-label="Color theme"
          value={preference}
          onChange={(event) => {
            const value = event.target.value;
            try {
              localStorage.setItem(storageKey, value);
            } catch {
              // The current document can still be themed when storage is disabled.
            }
            applyPreference(value);
          }}
        >
          <option value="default">Default</option>
          <option value="system">System</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
        <ChevronDown size={14} aria-hidden="true" />
      </span>
    </label>
  );
}
