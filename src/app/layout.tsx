import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "@fontsource/amiri-quran/400.css";
import "@fontsource/scheherazade-new/400.css";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { Header } from "@/components/Header";
import { ThemeScript } from "@/components/ThemeScript";

export const metadata: Metadata = {
  title: { default: "Hifz Quraan", template: "%s · Hifz Quraan" },
  description: "Read, listen to and memorise the Quran, with translations, word by word meanings, tafsir and recitations.",
  applicationName: "Hifz Quraan",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbfaf7" },
    { media: "(prefers-color-scheme: dark)", color: "#121614" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body>
        <a className="skip-link" href="#main">Skip to content</a>
        <Providers>
          <Header />
          <main id="main" className="main container">{children}</main>
          <footer className="footer">
            <div className="container stack">
              <p>
                Quran text, translations, tafsir and recitations are provided by the{" "}
                <a href="https://quran.foundation" rel="noopener noreferrer" target="_blank">Quran Foundation</a> API.
                Recitations are by the reciters named in the player. See <Link href="/about">About</Link> for full credits.
              </p>
              <p>Hifz Quraan saves your settings, bookmarks and reading place on this device only.</p>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
