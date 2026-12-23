// Nuxt 4: Vue pages in app/, server routes (Nitro) in server/, code shared by
// both in shared/. Deploys to Vercel with Nitro's Vercel preset (detected
// automatically on Vercel).

const securityHeaders = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  // The microphone is used only by "Recite from memory", on this site only.
  "Permissions-Policy": "camera=(), microphone=(self), geolocation=()",
  // Cross-origin isolation lets the speech model use several processor cores
  // (WebAssembly threads), which makes checking a recitation much faster.
  // "credentialless" keeps audio, fonts and API calls from other sites working.
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "credentialless",
};

export default defineNuxtConfig({
  compatibilityDate: "2026-12-01",
  devtools: { enabled: false },
  telemetry: false,
  css: [
    "@fontsource/amiri-quran/400.css",
    "@fontsource/scheherazade-new/400.css",
    "@fontsource-variable/literata/index.css",
    "~/assets/css/main.css",
  ],
  app: {
    head: {
      htmlAttrs: { lang: "en" },
      title: "Hifz Quraan",
      meta: [
        { name: "description", content: "Read, listen to and memorise the Quran: translations, word by word meanings, tafsir, many reciters, ayah repeat and offline recitations." },
        { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
        { name: "theme-color", media: "(prefers-color-scheme: light)", content: "#f4f6f3" },
        { name: "theme-color", media: "(prefers-color-scheme: dark)", content: "#101513" },
        { name: "application-name", content: "Hifz Quraan" },
        { name: "apple-mobile-web-app-capable", content: "yes" },
      ],
      link: [
        // With credentials: on a Vercel preview behind sign-in, the manifest
        // is refused without the sign-in cookie, and the app can't be installed.
        { rel: "manifest", href: "/manifest.webmanifest", crossorigin: "use-credentials" },
        { rel: "icon", href: "/icon.svg", type: "image/svg+xml" },
        { rel: "apple-touch-icon", href: "/icon-192.png" },
      ],
    },
  },
  routeRules: {
    "/**": { headers: securityHeaders },
    // The service worker must never be cached by the browser's HTTP cache,
    // or app updates would be slow to arrive.
    "/sw.js": { headers: { ...securityHeaders, "Cache-Control": "no-cache" } },
  },
  typescript: {
    strict: true,
    typeCheck: false,
  },
  vite: {
    build: { sourcemap: false },
    // The speech model's worker loads its library with import().
    worker: { format: "es" },
  },
});
