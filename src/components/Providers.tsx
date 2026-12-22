"use client";

import type { ReactNode } from "react";
import { AudioProvider } from "./AudioProvider";
import { AudioBar } from "./AudioBar";
import { SettingsDrawerProvider } from "./SettingsPanel";
import { SettingsSync } from "./SettingsSync";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <SettingsDrawerProvider>
      <AudioProvider>
        <SettingsSync />
        {children}
        <AudioBar />
      </AudioProvider>
    </SettingsDrawerProvider>
  );
}
