"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useSettings } from "@/lib/store/hooks";
import { DEFAULT_SETTINGS, PLAYBACK_RATES, type Settings, type Theme, type ReadingMode, type WordTooltip } from "@/lib/store/settings";
import type { ArabicScript } from "@/lib/quran/types";
import { browserFetcher, getRecitations, getTafsirs, getTranslations } from "@/lib/quran/api";
import { useAsync } from "./useAsync";
import { CloseIcon } from "./Icons";

const SettingsOpenCtx = createContext<{ open: boolean; setOpen: (v: boolean) => void } | null>(null);

export function SettingsDrawerProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const value = useMemo(() => ({ open, setOpen }), [open]);
  return (
    <SettingsOpenCtx.Provider value={value}>
      {children}
      {open ? <SettingsPanel onClose={() => setOpen(false)} /> : null}
    </SettingsOpenCtx.Provider>
  );
}

export function useSettingsDrawer() {
  const ctx = useContext(SettingsOpenCtx);
  if (!ctx) throw new Error("useSettingsDrawer must be used inside <SettingsDrawerProvider>");
  return ctx;
}

function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="field" role="group" aria-label={label}>
      <span>{label}</span>
      <div className="segmented">
        {options.map((o) => (
          <button key={o.value} type="button" className="btn" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="field">
      <span>{label}</span>
      <div className="stepper">
        <button type="button" className="icon-btn" aria-label={`Decrease ${label.toLowerCase()}`} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
        <output aria-label={label}>{value}</output>
        <button type="button" className="icon-btn" aria-label={`Increase ${label.toLowerCase()}`} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
      </div>
    </div>
  );
}

const MAX_TRANSLATIONS = 5;

export function SettingsPanel({ onClose }: { onClose: () => void }) {
  const [settings, setSettings] = useSettings();
  const update = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }));
  const translations = useAsync("resources/translations", () => getTranslations(browserFetcher));
  const recitations = useAsync("resources/recitations", () => getRecitations(browserFetcher));
  const tafsirs = useAsync("resources/tafsirs", () => getTafsirs(browserFetcher));
  const [filter, setFilter] = useState("");
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const visibleTranslations = useMemo(() => {
    const list = translations.data ?? [];
    const f = filter.trim().toLowerCase();
    const filtered = f
      ? list.filter((t) => `${t.name} ${t.author_name} ${t.language_name}`.toLowerCase().includes(f))
      : list;
    // Selected first, then by language and name.
    return [...filtered].sort(
      (a, b) =>
        Number(settings.translationIds.includes(b.id)) - Number(settings.translationIds.includes(a.id)) ||
        a.language_name.localeCompare(b.language_name) ||
        a.name.localeCompare(b.name),
    );
  }, [translations.data, filter, settings.translationIds]);

  const toggleTranslation = (id: number) =>
    setSettings((s) => {
      const has = s.translationIds.includes(id);
      if (!has && s.translationIds.length >= MAX_TRANSLATIONS) return s;
      return { ...s, translationIds: has ? s.translationIds.filter((x) => x !== id) : [...s.translationIds, id] };
    });

  return (
    <>
      <div className="overlay" onClick={onClose} aria-hidden="true" />
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2 id="settings-title">Settings</h2>
          <button ref={closeRef} className="icon-btn" onClick={onClose} aria-label="Close settings">
            <CloseIcon />
          </button>
        </div>

        <h3>Theme</h3>
        <Segmented<Theme>
          label="Theme"
          value={settings.theme}
          onChange={(theme) => update({ theme })}
          options={[
            { value: "light", label: "Light" },
            { value: "sepia", label: "Sepia" },
            { value: "dark", label: "Dark" },
            { value: "system", label: "Auto" },
          ]}
        />

        <h3>Reading</h3>
        <Segmented<ReadingMode>
          label="View"
          value={settings.readingMode}
          onChange={(readingMode) => update({ readingMode })}
          options={[
            { value: "translation", label: "Verse by verse" },
            { value: "reading", label: "Reading (Arabic)" },
          ]}
        />
        <Segmented<ArabicScript>
          label="Arabic script"
          value={settings.script}
          onChange={(script) => update({ script })}
          options={[
            { value: "uthmani", label: "Uthmani" },
            { value: "indopak", label: "IndoPak" },
            { value: "tajweed", label: "Tajweed colours" },
          ]}
        />
        <Stepper label="Arabic font size" value={settings.arabicFontSize} min={1} max={10} onChange={(arabicFontSize) => update({ arabicFontSize })} />

        <h3>Translations</h3>
        <Stepper label="Translation font size" value={settings.translationFontSize} min={1} max={10} onChange={(translationFontSize) => update({ translationFontSize })} />
        <label className="check">
          <input type="checkbox" checked={settings.showTransliteration} onChange={(e) => update({ showTransliteration: e.target.checked })} />
          Show transliteration
        </label>
        <div className="field">
          <span>Choose up to {MAX_TRANSLATIONS} ({settings.translationIds.length} selected)</span>
          <input type="search" placeholder="Filter by language or name" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter translations" />
          <div className="option-list">
            {translations.loading ? <p className="muted small">Loading translations…</p> : null}
            {translations.error ? <p className="error small">Couldn&apos;t load translations.</p> : null}
            {visibleTranslations.map((t) => (
              <label key={t.id} className="check">
                <input
                  type="checkbox"
                  checked={settings.translationIds.includes(t.id)}
                  disabled={!settings.translationIds.includes(t.id) && settings.translationIds.length >= MAX_TRANSLATIONS}
                  onChange={() => toggleTranslation(t.id)}
                />
                <span>
                  {t.translated_name?.name ?? t.name} <span className="muted small">· {t.language_name}</span>
                </span>
              </label>
            ))}
          </div>
        </div>

        <h3>Word by word</h3>
        <label className="check">
          <input
            type="checkbox"
            checked={settings.wordByWordInline.translation}
            onChange={(e) => update({ wordByWordInline: { ...settings.wordByWordInline, translation: e.target.checked } })}
          />
          Show translation under each word
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={settings.wordByWordInline.transliteration}
            onChange={(e) => update({ wordByWordInline: { ...settings.wordByWordInline, transliteration: e.target.checked } })}
          />
          Show transliteration under each word
        </label>
        <label className="field">
          <span>On hover</span>
          <select value={settings.wordTooltip} onChange={(e) => update({ wordTooltip: e.target.value as WordTooltip })}>
            <option value="translation">Translation</option>
            <option value="transliteration">Transliteration</option>
            <option value="both">Both</option>
            <option value="none">Nothing</option>
          </select>
        </label>

        <h3>Audio</h3>
        <label className="field">
          <span>Reciter</span>
          <select value={settings.recitationId} onChange={(e) => update({ recitationId: Number(e.target.value) })} disabled={!recitations.data}>
            {!recitations.data ? <option value={settings.recitationId}>{recitations.error ? "Couldn't load reciters" : "Loading…"}</option> : null}
            {recitations.data?.map((r) => (
              <option key={r.id} value={r.id}>
                {r.translated_name?.name ?? r.reciter_name}
                {r.style ? ` (${r.style})` : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Speed</span>
          <select value={settings.playbackRate} onChange={(e) => update({ playbackRate: Number(e.target.value) })}>
            {PLAYBACK_RATES.map((r) => <option key={r} value={r}>{r}×</option>)}
          </select>
        </label>
        <Stepper label="Repeat each verse" value={settings.verseRepeat} min={1} max={50} onChange={(verseRepeat) => update({ verseRepeat })} />
        <Stepper label="Repeat the whole selection" value={settings.rangeRepeat} min={1} max={50} onChange={(rangeRepeat) => update({ rangeRepeat })} />
        <label className="check">
          <input type="checkbox" checked={settings.autoScroll} onChange={(e) => update({ autoScroll: e.target.checked })} />
          Scroll to the verse being recited
        </label>

        <h3>Tafsir</h3>
        <label className="field">
          <span>Default tafsir</span>
          <select value={settings.tafsirId} onChange={(e) => update({ tafsirId: Number(e.target.value) })} disabled={!tafsirs.data}>
            {!tafsirs.data ? <option value={settings.tafsirId}>{tafsirs.error ? "Couldn't load tafsirs" : "Loading…"}</option> : null}
            {tafsirs.data?.map((t) => (
              <option key={t.id} value={t.id}>{t.translated_name?.name ?? t.name} · {t.language_name}</option>
            ))}
          </select>
        </label>

        <h3>Reset</h3>
        <button type="button" className="btn" onClick={() => setSettings(DEFAULT_SETTINGS)}>Reset all settings</button>
        <p className="muted small">Settings, bookmarks and your reading place are saved on this device only.</p>
      </aside>
    </>
  );
}
