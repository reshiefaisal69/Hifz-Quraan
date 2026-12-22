import type { ReactElement, ReactNode } from "react";
import { render } from "@testing-library/react";
import { AudioProvider } from "@/components/AudioProvider";
import { SettingsDrawerProvider } from "@/components/SettingsPanel";
import { AudioBar } from "@/components/AudioBar";

export function renderWithProviders(ui: ReactElement) {
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <SettingsDrawerProvider>
      <AudioProvider>
        {children}
        <AudioBar />
      </AudioProvider>
    </SettingsDrawerProvider>
  );
  return render(ui, { wrapper: Wrapper });
}

type Routes = Record<string, unknown | ((url: URL) => unknown)>;

/** Mocks fetch for /api/quran/* paths. Keys are paths after /api/quran/. */
export function mockQuranApi(routes: Routes) {
  const calls: URL[] = [];
  const fn = async (input: RequestInfo | URL) => {
    const url = new URL(String(input), "http://localhost");
    calls.push(url);
    const path = url.pathname.replace(/^\/api\/quran\//, "");
    if (!(path in routes)) return new Response(JSON.stringify({ error: "Not found" }), { status: 404 });
    const value = routes[path];
    const body = typeof value === "function" ? (value as (u: URL) => unknown)(url) : value;
    return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  globalThis.fetch = fn as typeof fetch;
  return calls;
}
