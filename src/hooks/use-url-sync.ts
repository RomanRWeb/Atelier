"use client";

import { useEffect, useRef } from "react";
import {
  buildConfigSearch,
  parseConfigSnapshot,
  type ConfigSnapshot,
} from "@/lib/config/url";
import { useConfig } from "@/store/useConfig";

function clearUrlPending() {
  document.documentElement.removeAttribute("data-url-pending");
}

/**
 * Keeps the URL query string and the configurator state in sync.
 *
 * The URL is the source of truth on the first load: the store is initialised
 * from it once, then state drives the URL via `replaceState` (no history
 * entries, no reloads).
 */
export function useUrlSync() {
  const frame = useConfig((state) => state.frame);
  const upholstery = useConfig((state) => state.upholstery);
  const setConfig = useConfig((state) => state.setConfig);

  const initial = useRef<ConfigSnapshot | null>(null);
  const applied = useRef(false);

  useEffect(() => {
    if (initial.current) return;

    initial.current = parseConfigSnapshot(window.location.search);
    setConfig(initial.current);
  }, [setConfig]);

  useEffect(() => {
    const snapshot = initial.current;
    if (!snapshot) return;

    // Wait until the store reflects the URL. Runs twice in dev under
    // StrictMode, so this must stay idempotent.
    if (!applied.current) {
      if (frame !== snapshot.frame || upholstery !== snapshot.upholstery) {
        return;
      }
      applied.current = true;
      clearUrlPending();
    }

    const nextSearch = buildConfigSearch({ frame, upholstery });
    if (window.location.search === nextSearch) return;

    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${nextSearch}${window.location.hash}`,
    );
  }, [frame, upholstery]);
}
