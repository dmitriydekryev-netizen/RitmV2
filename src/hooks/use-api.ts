"use client";

import * as React from "react";
import { api, ApiRequestError } from "@/lib/api";

interface UseApiState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  setData: React.Dispatch<React.SetStateAction<T | null>>;
}

/**
 * Minimal data-fetching hook with polling support (used for near-real-time
 * notification updates and dashboard refreshes).
 */
export function useApi<T>(url: string | null, opts: { pollMs?: number } = {}): UseApiState<T> {
  const [data, setData] = React.useState<T | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const urlRef = React.useRef(url);
  urlRef.current = url;

  const load = React.useCallback(async () => {
    const target = urlRef.current;
    if (!target) {
      setLoading(false);
      return;
    }
    try {
      const result = await api.get<T>(target);
      setData(result);
      setError(null);
    } catch (err) {
      if (err instanceof ApiRequestError && err.status !== 0) {
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : "Failed to load.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    setLoading(true);
    void load();
  }, [url, load]);

  React.useEffect(() => {
    if (!opts.pollMs || !url) return;
    const id = window.setInterval(() => void load(), opts.pollMs);
    return () => window.clearInterval(id);
  }, [opts.pollMs, url, load]);

  return { data, loading, error, refetch: load, setData };
}
