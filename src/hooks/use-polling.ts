"use client";

import { useCallback, useEffect, useState } from "react";

export type PollingState<T> = {
  data: T | null;
  error: string | null;
  /** true chi o lan tai dau tien, de phan biet skeleton voi refresh nen. */
  isLoading: boolean;
  lastUpdatedAt: Date | null;
  refresh: () => void;
};

/**
 * Fetch lai `url` moi `intervalMs`.
 *
 * Giu nguyen `data` cu trong luc dang fetch va ca khi fetch loi -- dashboard
 * van hien so lieu gan nhat thay vi nhay ve trang, con do "cu" cua so lieu
 * duoc bao rieng qua readingAgeSeconds.
 */
export function usePolling<T>(url: string | null, intervalMs = 10_000): PollingState<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(url !== null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!url) return;

    const controller = new AbortController();

    (async () => {
      try {
        const response = await fetch(url, { signal: controller.signal, cache: "no-store" });
        const body = await response.json();
        if (!response.ok) throw new Error(body?.error ?? `HTTP ${response.status}`);
        if (controller.signal.aborted) return;
        setData(body as T);
        setError(null);
        setLastUpdatedAt(new Date());
      } catch (caught) {
        if (controller.signal.aborted) return;
        setError(caught instanceof Error ? caught.message : "Lỗi không xác định");
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    })();

    return () => controller.abort();
  }, [url, tick]);

  useEffect(() => {
    if (!url || intervalMs <= 0) return;
    const id = setInterval(() => setTick((value) => value + 1), intervalMs);
    return () => clearInterval(id);
  }, [url, intervalMs]);

  const refresh = useCallback(() => setTick((value) => value + 1), []);

  return { data, error, isLoading, lastUpdatedAt, refresh };
}
