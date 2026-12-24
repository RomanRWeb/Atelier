"use client";

import { useEffect, useRef } from "react";
import type { PedestalData, PedestalInstance } from "@/lib/desk/options";
import {
  buildDeskSearch,
  parseDeskSnapshot,
  type DeskSnapshot,
} from "@/lib/desk/url";
import { useDeskConfig } from "@/store/useDeskConfig";

function sameCorners(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

function sameWings(
  a: { left: boolean; right: boolean },
  b: { left: boolean; right: boolean },
): boolean {
  return a.left === b.left && a.right === b.right;
}

function samePedestals(
  a: PedestalInstance[],
  b: PedestalData[],
): boolean {
  return (
    a.length === b.length &&
    a.every((item, index) => {
      const other = b[index];
      return (
        item.x === other.x &&
        item.z === other.z &&
        item.width === other.width &&
        item.depth === other.depth &&
        item.handle === other.handle &&
        item.legsMode === other.legsMode &&
        item.panelMode === other.panelMode &&
        item.facing === other.facing &&
        item.suspended === other.suspended &&
        item.floorGap === other.floorGap &&
        item.rows.length === other.rows.length &&
        item.rows.every(
          (row, rowIndex) =>
            row.height === other.rows[rowIndex].height &&
            row.kind === other.rows[rowIndex].kind,
        )
      );
    })
  );
}

function toPedestalData(pedestal: PedestalInstance): PedestalData {
  const { id, ...data } = pedestal;
  void id;
  return data;
}

function clearUrlPending() {
  document.documentElement.removeAttribute("data-url-pending");
}

/**
 * Keeps the desk URL query string and state in sync. The URL is the source
 * of truth on mount; afterwards state drives it via `replaceState`.
 */
export function useDeskUrlSync() {
  const wings = useDeskConfig((state) => state.wings);
  const width = useDeskConfig((state) => state.width);
  const depth = useDeskConfig((state) => state.depth);
  const wingWidthLeft = useDeskConfig((state) => state.wingWidthLeft);
  const wingDepthLeft = useDeskConfig((state) => state.wingDepthLeft);
  const wingWidthRight = useDeskConfig((state) => state.wingWidthRight);
  const wingDepthRight = useDeskConfig((state) => state.wingDepthRight);
  const material = useDeskConfig((state) => state.material);
  const support = useDeskConfig((state) => state.support);
  const rounding = useDeskConfig((state) => state.rounding);
  const corners = useDeskConfig((state) => state.corners);
  const outerRadius = useDeskConfig((state) => state.outerRadius);
  const innerRadius = useDeskConfig((state) => state.innerRadius);
  const wingPanelLeft = useDeskConfig((state) => state.wingPanelLeft);
  const wingPanelRight = useDeskConfig((state) => state.wingPanelRight);
  const backPanelEnabled = useDeskConfig((state) => state.backPanelEnabled);
  const backPanelHeight = useDeskConfig((state) => state.backPanelHeight);
  const backPanelOffset = useDeskConfig((state) => state.backPanelOffset);
  const pedestals = useDeskConfig((state) => state.pedestals);
  const pedestalFacadeMaterial = useDeskConfig(
    (state) => state.pedestalFacadeMaterial,
  );
  const setSnapshot = useDeskConfig((state) => state.setSnapshot);

  const initial = useRef<DeskSnapshot | null>(null);
  const applied = useRef(false);

  useEffect(() => {
    if (initial.current) return;

    initial.current = parseDeskSnapshot(window.location.search);
    setSnapshot(initial.current);
  }, [setSnapshot]);

  useEffect(() => {
    const snapshot = initial.current;
    if (!snapshot) return;

    if (!applied.current) {
      const matches =
        sameWings(wings, snapshot.wings) &&
        width === snapshot.width &&
        depth === snapshot.depth &&
        wingWidthLeft === snapshot.wingWidthLeft &&
        wingDepthLeft === snapshot.wingDepthLeft &&
        wingWidthRight === snapshot.wingWidthRight &&
        wingDepthRight === snapshot.wingDepthRight &&
        material === snapshot.material &&
        support === snapshot.support &&
        rounding === snapshot.rounding &&
        sameCorners(corners, snapshot.corners) &&
        outerRadius === snapshot.outerRadius &&
        innerRadius === snapshot.innerRadius &&
        wingPanelLeft === snapshot.wingPanelLeft &&
        wingPanelRight === snapshot.wingPanelRight &&
        backPanelEnabled === snapshot.backPanelEnabled &&
        backPanelHeight === snapshot.backPanelHeight &&
        backPanelOffset === snapshot.backPanelOffset &&
        pedestalFacadeMaterial === snapshot.pedestalFacadeMaterial &&
        samePedestals(pedestals, snapshot.pedestals);

      if (!matches) return;
      applied.current = true;
      clearUrlPending();
    }

    const nextSearch = buildDeskSearch({
      wings,
      width,
      depth,
      wingWidthLeft,
      wingDepthLeft,
      wingWidthRight,
      wingDepthRight,
      material,
      support,
      rounding,
      corners,
      outerRadius,
      innerRadius,
      wingPanelLeft,
      wingPanelRight,
      backPanelEnabled,
      backPanelHeight,
      backPanelOffset,
      pedestalFacadeMaterial,
      pedestals: pedestals.map(toPedestalData),
    });

    if (window.location.search === nextSearch) return;

    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${nextSearch}${window.location.hash}`,
    );
  }, [
    wings,
    width,
    depth,
    wingWidthLeft,
    wingDepthLeft,
    wingWidthRight,
    wingDepthRight,
    material,
    support,
    rounding,
    corners,
    outerRadius,
    innerRadius,
    wingPanelLeft,
    wingPanelRight,
    backPanelEnabled,
    backPanelHeight,
    backPanelOffset,
    pedestalFacadeMaterial,
    pedestals,
  ]);
}
