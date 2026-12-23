// Browser-only start-up: load saved settings, apply theme and font sizes,
// start the recitation cache, register the service worker (offline use) and
// listen for the browser's offer to install the app.

import { watch } from "vue";
import { startStores, useSettings } from "~/composables/useStores";
import { audioStore } from "~/utils/audioStore";
import { listenForInstall } from "~/composables/useInstall";
import { arabicFontRem, translationFontRem } from "#shared/lib/store/settings";

export default defineNuxtPlugin((nuxtApp) => {
  // Before mounting: the browser can offer installing early.
  listenForInstall();
  nuxtApp.hook("app:mounted", () => {
    startStores();
    audioStore.start();
    const { settings } = useSettings();
    const media = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const s = settings.value;
      const root = document.documentElement;
      root.dataset.theme = s.theme === "system" ? (media.matches ? "dark" : "light") : s.theme;
      root.style.setProperty("--arabic-size", `${arabicFontRem(s.arabicFontSize)}rem`);
      root.style.setProperty("--translation-size", `${translationFontRem(s.translationFontSize)}rem`);
    };
    watch(settings, apply, { immediate: true });
    media.addEventListener("change", apply);

    if ("serviceWorker" in navigator && !import.meta.dev) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  });
});
