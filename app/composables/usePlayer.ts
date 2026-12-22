// One player for the whole app (it keeps playing across pages).

import { computed } from "vue";
import { Player, type PlayRequest } from "~/utils/player";
import { settingsStore } from "#shared/lib/store/settings";
import { fallbackReciter, reciterLabel } from "#shared/lib/audio/reciters";
import type { RangePart } from "#shared/lib/audio/timeline";
import { useReciterList } from "~/utils/audioSources";
import { useSettings } from "./useStores";

let player: Player | null = null;

/** The player alone, for places that only need to play something (cheaper than usePlayer). */
export function getPlayer(): Player {
  player ??= new Player({ keepRecent: () => settingsStore.get().keepRecent });
  return player;
}

export function usePlayer() {
  const p = getPlayer();
  const { settings } = useSettings();
  const reciters = useReciterList();

  const currentReciter = computed(
    () => reciters.value?.find((r) => r.key === settings.value.reciterKey) ?? fallbackReciter(settings.value.reciterKey),
  );

  /** Plays verses with the reciter and repeats from settings. */
  function playParts(parts: RangePart[], label: string, extra: Partial<PlayRequest> = {}) {
    const s = settings.value;
    p.setRate(s.playbackRate);
    return p.play({
      parts,
      label,
      reciterKey: s.reciterKey,
      reciterName: reciterLabel(currentReciter.value),
      repeat: { verseRepeat: s.verseRepeat, rangeRepeat: s.rangeRepeat },
      ...extra,
    });
  }

  return {
    player: p,
    state: p.view,
    currentVerseKey: computed(() => (p.state.status === "idle" ? null : (p.state.progress?.verseKey ?? null))),
    currentReciter,
    playParts,
  };
}
