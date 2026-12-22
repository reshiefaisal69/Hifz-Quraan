"use client";

import Link from "next/link";
import { BookmarkIcon, BrandMark, SearchIcon, SettingsIcon } from "./Icons";
import { useSettingsDrawer } from "./SettingsPanel";

export function Header() {
  const { setOpen } = useSettingsDrawer();
  return (
    <header className="header">
      <div className="container header-inner">
        <Link href="/" className="brand" aria-label="Hifz Quraan home">
          <BrandMark />
          <span>Hifz Quraan</span>
        </Link>
        <div className="header-spacer" />
        <Link href="/search" className="icon-btn" aria-label="Search">
          <SearchIcon />
        </Link>
        <Link href="/bookmarks" className="icon-btn" aria-label="Bookmarks">
          <BookmarkIcon />
        </Link>
        <button type="button" className="icon-btn" onClick={() => setOpen(true)} aria-label="Settings">
          <SettingsIcon />
        </button>
      </div>
    </header>
  );
}
