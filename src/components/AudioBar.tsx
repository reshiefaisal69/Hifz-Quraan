"use client";

import { useAudio } from "./AudioProvider";
import { useSettings } from "@/lib/store/hooks";
import { PLAYBACK_RATES } from "@/lib/store/settings";
import { NextIcon, PauseIcon, PlayIcon, PrevIcon, StopIcon } from "./Icons";

const REPEAT_CHOICES = [1, 2, 3, 5, 7, 10, 20];

export function AudioBar() {
  const audio = useAudio();
  const [settings, setSettings] = useSettings();
  const visible = audio.queue.length > 0 || audio.loading || audio.error;
  if (!visible) return null;

  return (
    <div className="audio-bar" role="region" aria-label="Audio player">
      <div className="container audio-inner">
        <button className="icon-btn" onClick={audio.previous} aria-label="Previous verse" disabled={!audio.queue.length}>
          <PrevIcon />
        </button>
        <button className="icon-btn" onClick={audio.toggle} aria-label={audio.playing ? "Pause" : "Play"} disabled={!audio.queue.length}>
          {audio.playing ? <PauseIcon /> : <PlayIcon />}
        </button>
        <button className="icon-btn" onClick={audio.next} aria-label="Next verse" disabled={!audio.queue.length}>
          <NextIcon />
        </button>
        <div className="audio-meta" aria-live="polite">
          {audio.loading ? (
            <span>Loading recitation…</span>
          ) : audio.error ? (
            <span className="error">{audio.error}</span>
          ) : (
            <span>
              <strong>{audio.label}</strong>
              {audio.currentVerseKey ? <span className="muted"> · Verse {audio.currentVerseKey}</span> : null}
            </span>
          )}
        </div>
        <label className="small row">
          <span className="hide-sm">Speed</span>
          <select
            aria-label="Playback speed"
            value={settings.playbackRate}
            onChange={(e) => setSettings((s) => ({ ...s, playbackRate: Number(e.target.value) }))}
          >
            {PLAYBACK_RATES.map((r) => (
              <option key={r} value={r}>{r}×</option>
            ))}
          </select>
        </label>
        <label className="small row">
          <span className="hide-sm">Repeat verse</span>
          <select
            aria-label="Repeat each verse"
            value={settings.verseRepeat}
            onChange={(e) => setSettings((s) => ({ ...s, verseRepeat: Number(e.target.value) }))}
          >
            {REPEAT_CHOICES.map((r) => (
              <option key={r} value={r}>{r}×</option>
            ))}
          </select>
        </label>
        <button className="icon-btn" onClick={audio.stop} aria-label="Stop and close player">
          <StopIcon />
        </button>
      </div>
    </div>
  );
}
