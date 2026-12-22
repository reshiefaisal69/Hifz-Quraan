import type { SVGProps } from "react";

function Svg(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...props} />
  );
}

export const PlayIcon = () => <Svg><polygon points="6 4 20 12 6 20 6 4" /></Svg>;
export const PauseIcon = () => <Svg><rect x="6" y="4" width="4" height="16" /><rect x="14" y="4" width="4" height="16" /></Svg>;
export const StopIcon = () => <Svg><rect x="5" y="5" width="14" height="14" rx="1" /></Svg>;
export const NextIcon = () => <Svg><polygon points="5 4 15 12 5 20 5 4" /><line x1="19" y1="5" x2="19" y2="19" /></Svg>;
export const PrevIcon = () => <Svg><polygon points="19 20 9 12 19 4 19 20" /><line x1="5" y1="19" x2="5" y2="5" /></Svg>;
export const BookmarkIcon = ({ filled = false }: { filled?: boolean }) => (
  <Svg fill={filled ? "currentColor" : "none"}><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" /></Svg>
);
export const CopyIcon = () => <Svg><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></Svg>;
export const BookIcon = () => <Svg><path d="M2 4h7a3 3 0 0 1 3 3v14a2 2 0 0 0-2-2H2z" /><path d="M22 4h-7a3 3 0 0 0-3 3v14a2 2 0 0 1 2-2h8z" /></Svg>;
export const LinkIcon = () => <Svg><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></Svg>;
export const SearchIcon = () => <Svg><circle cx="11" cy="11" r="7" /><line x1="21" y1="21" x2="16.6" y2="16.6" /></Svg>;
export const SettingsIcon = () => (
  <Svg><line x1="4" y1="6" x2="20" y2="6" /><line x1="4" y1="12" x2="20" y2="12" /><line x1="4" y1="18" x2="20" y2="18" /><circle cx="9" cy="6" r="2" fill="currentColor" /><circle cx="15" cy="12" r="2" fill="currentColor" /><circle cx="7" cy="18" r="2" fill="currentColor" /></Svg>
);
export const CloseIcon = () => <Svg><line x1="6" y1="6" x2="18" y2="18" /><line x1="18" y1="6" x2="6" y2="18" /></Svg>;
export const RepeatIcon = () => <Svg><polyline points="17 1 21 5 17 9" /><path d="M3 11V9a4 4 0 0 1 4-4h14" /><polyline points="7 23 3 19 7 15" /><path d="M21 13v2a4 4 0 0 1-4 4H3" /></Svg>;

/** The Hifz Quraan mark: an open book with a crescent. Original artwork. */
export function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="8" fill="var(--accent)" />
      <path d="M6 11c3-1.5 6.5-1.5 10 1 3.5-2.5 7-2.5 10-1v12c-3-1.5-6.5-1.5-10 1-3.5-2.5-7-2.5-10-1z" fill="none" stroke="var(--accent-contrast)" strokeWidth="1.6" strokeLinejoin="round" />
      <line x1="16" y1="12" x2="16" y2="24" stroke="var(--accent-contrast)" strokeWidth="1.6" />
      <path d="M19.5 4.5a3.2 3.2 0 1 0 3 4.6 2.6 2.6 0 1 1-3-4.6z" fill="var(--accent-contrast)" />
    </svg>
  );
}
