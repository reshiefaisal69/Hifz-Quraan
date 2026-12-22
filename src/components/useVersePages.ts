"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Verse } from "@/lib/quran/types";
import { browserFetcher, getVerses, type VerseSource } from "@/lib/quran/api";

export interface VersePagesState {
  verses: Verse[];
  loading: boolean;
  error: string | null;
  hasMore: boolean;
  total: number | null;
  loadMore: () => void;
  retry: () => void;
}

/** Loads a chapter, juz or page 50 verses at a time. */
export function useVersePages(source: VerseSource, translations: number[]): VersePagesState {
  const key = `${source.kind}:${source.id}:${translations.join(",")}`;
  const [state, setState] = useState<{ key: string; verses: Verse[]; nextPage: number | null; total: number | null; error: string | null }>({
    key,
    verses: [],
    nextPage: 1,
    total: null,
    error: null,
  });
  const [loading, setLoading] = useState(false);
  const inFlight = useRef<string | null>(null);

  if (state.key !== key) {
    setState({ key, verses: [], nextPage: 1, total: null, error: null });
  }

  const load = useCallback(() => {
    if (state.key !== key || state.nextPage === null || state.error) return;
    const page = state.nextPage;
    const token = `${key}#${page}`;
    if (inFlight.current === token) return;
    inFlight.current = token;
    setLoading(true);
    getVerses(browserFetcher, source, { translations, page, perPage: 50 }).then(
      (res) => {
        if (inFlight.current !== token) return;
        inFlight.current = null;
        setLoading(false);
        setState((s) =>
          s.key !== key
            ? s
            : {
                ...s,
                verses: [...s.verses, ...res.verses.filter((v) => !s.verses.some((x) => x.verse_key === v.verse_key))],
                nextPage: res.pagination.next_page ?? null,
                total: res.pagination.total_records ?? s.total,
              },
        );
      },
      (e: unknown) => {
        if (inFlight.current !== token) return;
        inFlight.current = null;
        setLoading(false);
        setState((s) => (s.key !== key ? s : { ...s, error: e instanceof Error ? e.message : "Couldn't load verses." }));
      },
    );
    // `source` and `translations` are captured by `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, state.key, state.nextPage, state.error]);

  // Load the first page as soon as the source is known.
  useEffect(() => {
    if (state.key === key && state.verses.length === 0 && state.nextPage === 1 && !state.error) load();
  }, [key, state.key, state.verses.length, state.nextPage, state.error, load]);

  const retry = useCallback(() => setState((s) => ({ ...s, error: null })), []);

  return {
    verses: state.key === key ? state.verses : [],
    loading,
    error: state.error,
    hasMore: state.nextPage !== null,
    total: state.total,
    loadMore: load,
    retry,
  };
}
