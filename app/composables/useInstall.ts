// Installing the app on the device (home screen, its own window).
//
// Chrome and Edge fire `beforeinstallprompt` once the app can be installed;
// it is kept so the Settings button can show the browser's install dialog
// later. Safari has no such event, so the button explains Add to Home Screen.

import { computed, ref, shallowRef } from "vue";

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const promptEvent = shallowRef<InstallPromptEvent | null>(null);
const installed = ref(false);
const ios = ref(false);
let listening = false;

/** Starts listening for the browser's install offer. Call as early as possible: it can come before the app mounts. */
export function listenForInstall(): void {
  if (listening || typeof window === "undefined") return;
  listening = true;
  installed.value = window.matchMedia?.("(display-mode: standalone)").matches === true || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  ios.value = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  // Not preventDefault(): the browser may still show its own install bar too.
  window.addEventListener("beforeinstallprompt", (e) => {
    promptEvent.value = e as InstallPromptEvent;
  });
  window.addEventListener("appinstalled", () => {
    installed.value = true;
    promptEvent.value = null;
  });
}

export function useInstall() {
  /** Shows the browser's install dialog. Resolves true if the person installed. */
  async function install(): Promise<boolean> {
    const e = promptEvent.value;
    if (!e) return false;
    promptEvent.value = null; // each offer can be shown only once
    await e.prompt();
    const { outcome } = await e.userChoice;
    if (outcome === "accepted") installed.value = true;
    return outcome === "accepted";
  }
  return {
    installed,
    ios,
    canInstall: computed(() => !installed.value && promptEvent.value !== null),
    install,
  };
}
