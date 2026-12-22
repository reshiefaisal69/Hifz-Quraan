import { SETTINGS_KEY } from "@/lib/store/settings";

// Runs before the page paints so the saved theme applies without a flash.
// The script is a fixed string; it only reads one localStorage key.
const script = `(function(){try{var s=JSON.parse(localStorage.getItem(${JSON.stringify(SETTINGS_KEY)})||"{}");var t=s&&s.theme;if(t!=="light"&&t!=="sepia"&&t!=="dark"){t=window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";}document.documentElement.setAttribute("data-theme",t);}catch(e){}})();`;

export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
