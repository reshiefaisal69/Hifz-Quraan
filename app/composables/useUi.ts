// Open/closed state of the settings drawer and the memorise sheet.

import { shallowRef } from "vue";

export interface MemorisePreset {
  chapter: number;
  from?: number;
  to?: number;
}

const settingsOpen = shallowRef(false);
const memorise = shallowRef<MemorisePreset | null>(null);
const toast = shallowRef<string | null>(null);
let toastTimer: ReturnType<typeof setTimeout> | undefined;

export function useUi() {
  return {
    settingsOpen,
    memorise,
    toast,
    openSettings: () => {
      settingsOpen.value = true;
    },
    closeSettings: () => {
      settingsOpen.value = false;
    },
    openMemorise: (preset: MemorisePreset) => {
      memorise.value = preset;
    },
    closeMemorise: () => {
      memorise.value = null;
    },
    showToast: (message: string) => {
      toast.value = message;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        toast.value = null;
      }, 1800);
    },
  };
}
