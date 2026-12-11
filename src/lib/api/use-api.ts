"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "./http";

interface Result<T> {
  key: string;
  data?: T;
  error?: Error;
}

/**
 * Loads data for a page. `key` names what is loaded (the path and its
 * query); a new key loads again and keeps the previous data on screen
 * until the new data arrives. A 401 sends the admin to the sign-in page.
 */
export function useApi<T>(key: string, load: () => Promise<T>) {
  const router = useRouter();
  const [nonce, setNonce] = useState(0);
  const [result, setResult] = useState<Result<T> | null>(null);
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });

  const fullKey = `${key}#${nonce}`;

  useEffect(() => {
    let live = true;
    loadRef.current().then(
      (data) => live && setResult({ key: fullKey, data }),
      (error: unknown) => {
        if (!live) return;
        if (error instanceof ApiError && error.status === 401) {
          router.replace(`/admin/login?next=${encodeURIComponent(window.location.pathname)}`);
          return;
        }
        setResult({
          key: fullKey,
          error: error instanceof Error ? error : new Error("Something went wrong."),
        });
      },
    );
    return () => {
      live = false;
    };
  }, [fullKey, router]);

  const loading = result?.key !== fullKey;
  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return {
    data: result?.data,
    error: loading ? undefined : result?.error,
    loading,
    reload,
  };
}
