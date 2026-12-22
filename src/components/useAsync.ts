"use client";

import { useEffect, useState } from "react";

export interface AsyncState<T> {
  data: T | undefined;
  error: Error | undefined;
  loading: boolean;
}

const cache = new Map<string, unknown>();

/**
 * Runs `load` when `key` changes and caches the result in memory for the
 * session. Pass a null key to skip loading.
 */
export function useAsync<T>(key: string | null, load: () => Promise<T>): AsyncState<T> {
  const [state, setState] = useState<AsyncState<T> & { key: string | null }>(() => ({
    key,
    data: key !== null ? (cache.get(key) as T | undefined) : undefined,
    error: undefined,
    loading: key !== null && !cache.has(key),
  }));

  // Reset synchronously when the key changes (React's "adjust state during render" pattern).
  if (state.key !== key) {
    setState({
      key,
      data: key !== null ? (cache.get(key) as T | undefined) : undefined,
      error: undefined,
      loading: key !== null && !cache.has(key),
    });
  }

  useEffect(() => {
    if (key === null || cache.has(key)) return;
    let cancelled = false;
    load().then(
      (data) => {
        cache.set(key, data);
        if (!cancelled) setState({ key, data, error: undefined, loading: false });
      },
      (error: unknown) => {
        if (!cancelled) setState({ key, data: undefined, error: error instanceof Error ? error : new Error(String(error)), loading: false });
      },
    );
    return () => {
      cancelled = true;
    };
    // `load` is expected to be derived from `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return { data: state.data, error: state.error, loading: state.loading };
}

export function clearAsyncCacheForTests() {
  cache.clear();
}
