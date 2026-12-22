"use client";

import { useEffect } from "react";
import { useSettings } from "@/lib/store/hooks";
import { arabicFontRem, translationFontRem } from "@/lib/store/settings";

/** Applies theme and font-size settings to the document. */
export function SettingsSync() {
  const [settings] = useSettings();

  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const theme =
        settings.theme === "system"
          ? window.matchMedia?.("(prefers-color-scheme: dark)").matches
            ? "dark"
            : "light"
          : settings.theme;
      root.setAttribute("data-theme", theme);
    };
    apply();
    if (settings.theme !== "system" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener?.("change", apply);
    return () => mq.removeEventListener?.("change", apply);
  }, [settings.theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--arabic-size", `${arabicFontRem(settings.arabicFontSize)}rem`);
    root.style.setProperty("--translation-size", `${translationFontRem(settings.translationFontSize)}rem`);
  }, [settings.arabicFontSize, settings.translationFontSize]);

  return null;
}
