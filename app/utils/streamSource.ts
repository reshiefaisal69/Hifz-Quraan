// Plays a recitation while it downloads.
//
// The bytes of one download (see SharedDownload in audioStore.ts) feed a
// MediaSource that the audio element plays, and the same bytes are saved to
// the cache when they are all in. So the first play starts as soon as the
// first bytes arrive, and the file is fetched only once.

import type { SharedDownload } from "./audioStore";

export interface StreamSource {
  /** What to put in the audio element's src. */
  src: string;
  /** Stops feeding the element. */
  stop(): void;
}

/** True when this browser can play this kind of file from a MediaSource. */
export function canStreamType(type: string): boolean {
  try {
    return typeof window !== "undefined" && typeof window.MediaSource !== "undefined" && window.MediaSource.isTypeSupported(type);
  } catch {
    return false;
  }
}

/**
 * Feeds a download into a MediaSource as its bytes arrive. If the browser
 * rejects the bytes, or the download breaks part way, `onFail` is called so
 * the player can play the file's own address instead.
 */
export function mediaSourceFor(d: SharedDownload, onFail: () => void): StreamSource {
  const ms = new MediaSource();
  const src = URL.createObjectURL(ms);
  let sb: SourceBuffer | null = null;
  let next = 0;
  let stopped = false;
  let unsubscribe = () => {};

  const stop = () => {
    if (stopped) return;
    stopped = true;
    unsubscribe();
    URL.revokeObjectURL(src);
  };
  const fail = () => {
    if (stopped) return;
    stop();
    onFail();
  };
  const pump = () => {
    if (stopped || !sb || sb.updating || ms.readyState !== "open") return;
    if (next < d.chunks.length) {
      const parts = d.chunks.slice(next);
      next = d.chunks.length;
      try {
        sb.appendBuffer(join(parts) as BufferSource);
      } catch {
        fail();
      }
      return;
    }
    if (d.failure) return fail();
    if (d.complete) {
      unsubscribe();
      try {
        ms.endOfStream();
      } catch {
        // Already ended or detached.
      }
    }
  };

  ms.addEventListener(
    "sourceopen",
    () => {
      if (stopped) return;
      try {
        sb = ms.addSourceBuffer(d.type);
      } catch {
        return fail();
      }
      sb.addEventListener("updateend", pump);
      sb.addEventListener("error", fail);
      unsubscribe = d.subscribe(pump);
      pump();
    },
    { once: true },
  );
  return { src, stop };
}

function join(parts: Uint8Array[]): Uint8Array {
  if (parts.length === 1) return parts[0]!;
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
