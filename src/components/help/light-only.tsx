"use client";

import { useEffect } from "react";

/**
 * The public pages are always light. The admin's dark-mode choice is kept
 * on <html>, so it is taken off while a public page is shown and put back
 * when the visitor leaves.
 */
export function LightOnly() {
  useEffect(() => {
    const root = document.documentElement;
    const wasDark = root.classList.contains("dark");
    root.classList.remove("dark");
    return () => {
      if (wasDark) root.classList.add("dark");
    };
  }, []);
  return null;
}
