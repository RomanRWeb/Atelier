import {
  BACK_PANEL_LIMITS,
  DESK_DEFAULTS,
  LIMITS,
  PEDESTAL_DEFAULTS,
  PEDESTAL_DIMS,
  clamp,
  createPedestalData,
  getBackPanelMaxOffset,
  getPedestalLimit,
  isKnownMaterial,
  isKnownPedestalFacing,
  isKnownPedestalHandle,
  isKnownPedestalRowKind,
  isKnownSupport,
  type PedestalData,
  type PedestalFacing,
  type PedestalInstance,
  type PedestalRow,
  type SupportId,
} from "./options";
import {
  clampDepth,
  clampWingDepth,
  clampWingWidth,
  clampWidth,
} from "./constraints";
import { isCornerAllowed, type CornerId } from "./corners";
import { resolvePedestalList, type PedestalScene } from "./pedestal";
import {
  defaultRowsForHeight,
  getRowsAreaHeight,
  normalizeRows,
  rowsEqual,
} from "./pedestalRows";
import type { DeskWings, WingSide } from "./wings";

export type DeskSnapshot = {
  wings: DeskWings;
  width: number;
  depth: number;
  wingWidthLeft: number;
  wingDepthLeft: number;
  wingWidthRight: number;
  wingDepthRight: number;
  material: string;
  support: SupportId;
  rounding: boolean;
  corners: CornerId[];
  outerRadius: number;
  innerRadius: number;
  wingPanelLeft: boolean;
  wingPanelRight: boolean;
  backPanelEnabled: boolean;
  backPanelHeight: number;
  backPanelOffset: number;
  pedestalFacadeMaterial: string | null;
  pedestals: PedestalData[];
};

function readDimension(
  value: string | null,
  limit: { min: number; max: number; step?: number },
  fallback: number,
): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;

  const rounded = limit.step
    ? Math.round(parsed / limit.step) * limit.step
    : Math.round(parsed);

  return clamp(rounded, limit.min, limit.max);
}

function readPosition(value: string | null): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return Math.round(clamp(parsed, -4_000, 4_000) / 10) * 10;
}

function readRows(value: string | null, total: number): PedestalRow[] {
  const fallback = defaultRowsForHeight(total);
  if (!value) return fallback;

  const rows: PedestalRow[] = [];

  for (const token of value.split(",")) {
    const [rawHeight, rawKind] = token.trim().split(":");
    const height = Number(rawHeight);
    if (!Number.isFinite(height) || height <= 0) continue;
    if (!isKnownPedestalRowKind(rawKind ?? null)) continue;

    rows.push({
      height:
        Math.round(height / PEDESTAL_DIMS.rowStepMm) *
        PEDESTAL_DIMS.rowStepMm,
      kind: rawKind as PedestalRow["kind"],
    });
  }

  if (rows.length === 0) return fallback;
  return normalizeRows(rows, total);
}

function readCorners(value: string | null, wings: DeskWings): CornerId[] {
  if (!value) return [];

  const unique = new Set(
    value
      .split(",")
      .map((item) => item.trim())
      .filter((item): item is CornerId => isCornerAllowed(wings, item)),
  );

  return Array.from(unique);
}

function readWingWidth(
  params: URLSearchParams,
  side: WingSide,
  fallback: number,
): number {
  return readDimension(
    params.get(side === "left" ? "w2l" : "w2r"),
    LIMITS.wingWidth,
    fallback,
  );
}

function readWingDepth(
  params: URLSearchParams,
  side: WingSide,
  fallback: number,
): number {
  return readDimension(
    params.get(side === "left" ? "d2l" : "d2r"),
    LIMITS.wingDepth,
    fallback,
  );
}

function readPedestal(params: URLSearchParams, index: number): PedestalInstance {
  const prefix = `p${index}`;
  const suspended = params.get(`${prefix}susp`) === "1";
  const floorGap = readDimension(
    params.get(`${prefix}gap`),
    LIMITS.pedestalFloorGap,
    PEDESTAL_DEFAULTS.floorGap,
  );
  const handleParam = params.get(`${prefix}h`);
  const facingParam = params.get(`${prefix}face`);
  const mergeModes = new Set(
    (params.get(`${prefix}mode`) ?? "")
      .split(",")
      .map((item) => item.trim()),
  );
  const rows = readRows(
    params.get(`${prefix}rows`),
    getRowsAreaHeight(suspended, floorGap),
  );

  const data = createPedestalData({
    x: readPosition(params.get(`${prefix}x`)),
    z: readPosition(params.get(`${prefix}z`)),
    width: readDimension(
      params.get(`${prefix}w`),
      LIMITS.pedestalWidth,
      PEDESTAL_DEFAULTS.width,
    ),
    depth: readDimension(
      params.get(`${prefix}d`),
      LIMITS.pedestalDepth,
      PEDESTAL_DEFAULTS.depth,
    ),
    handle: isKnownPedestalHandle(handleParam)
      ? handleParam
      : PEDESTAL_DEFAULTS.handle,
    rows,
    legsMode:
      !suspended && mergeModes.has("legs") ? "merge" : "keep",
    panelMode: mergeModes.has("panel") ? "merge" : "keep",
    facing: isKnownPedestalFacing(facingParam)
      ? (facingParam as PedestalFacing)
      : null,
    suspended,
    floorGap,
  });

  return { ...data, id: index };
}

export function parseDeskSnapshot(search: string): DeskSnapshot {
  const params = new URLSearchParams(search);
  const material = params.get("m");
  const support = params.get("s");

  const rounding = params.get("rn") === "1";
  const wings: DeskWings = {
    left: params.get("wl") === "1",
    right: params.get("wr") === "1",
  };

  let wingWidthLeft = readWingWidth(
    params,
    "left",
    DESK_DEFAULTS.wingWidthLeft,
  );
  let wingDepthLeft = readWingDepth(
    params,
    "left",
    DESK_DEFAULTS.wingDepthLeft,
  );
  let wingWidthRight = readWingWidth(
    params,
    "right",
    DESK_DEFAULTS.wingWidthRight,
  );
  let wingDepthRight = readWingDepth(
    params,
    "right",
    DESK_DEFAULTS.wingDepthRight,
  );

  let width = readDimension(params.get("w"), LIMITS.width, DESK_DEFAULTS.width);
  let depth = readDimension(params.get("d"), LIMITS.depth, DESK_DEFAULTS.depth);

  if (wings.left || wings.right) {
    width = clampWidth(wings, width, wingWidthLeft, wingWidthRight);
    depth = clampDepth(wings, depth, 0, 0);

    if (wings.left) {
      wingWidthLeft = clampWingWidth(
        wings,
        "left",
        width,
        wingWidthLeft,
        wingWidthRight,
      );
      wingDepthLeft = clampWingDepth(depth, wingDepthLeft);
    }
    if (wings.right) {
      wingWidthRight = clampWingWidth(
        wings,
        "right",
        width,
        wingWidthRight,
        wingWidthLeft,
      );
      wingDepthRight = clampWingDepth(depth, wingDepthRight);
    }
  }

  const corners = readCorners(params.get("rc"), wings);
  const outerRadius = readDimension(
    params.get("ro"),
    LIMITS.outerRadius,
    DESK_DEFAULTS.outerRadius,
  );
  const innerRadius = readDimension(
    params.get("ri"),
    LIMITS.innerRadius,
    DESK_DEFAULTS.innerRadius,
  );

  const rawCount = Math.floor(Number(params.get("peds")));
  const count = Number.isFinite(rawCount)
    ? clamp(rawCount, 0, getPedestalLimit(wings))
    : 0;
  let pedestals: PedestalInstance[] = [];
  for (let index = 1; index <= count; index += 1) {
    pedestals.push(readPedestal(params, index));
  }

  const materialParam = params.get("pm");
  const pedestalFacadeMaterial =
    pedestals.length > 0 && isKnownMaterial(materialParam)
      ? (materialParam as string)
      : null;
  const supportId = isKnownSupport(support)
    ? (support as SupportId)
    : DESK_DEFAULTS.support;
  const backPanelEnabled =
    supportId === "panel" && params.get("bp") === "1";
  const backPanelHeight = backPanelEnabled
    ? readDimension(
        params.get("bh"),
        BACK_PANEL_LIMITS.height,
        BACK_PANEL_LIMITS.height.default,
      )
    : BACK_PANEL_LIMITS.height.default;
  const backPanelOffset = backPanelEnabled
    ? readDimension(
        params.get("bo"),
        {
          min: BACK_PANEL_LIMITS.offset.min,
          max: getBackPanelMaxOffset(backPanelHeight),
          step: BACK_PANEL_LIMITS.offset.step,
        },
        BACK_PANEL_LIMITS.offset.default,
      )
    : BACK_PANEL_LIMITS.offset.default;
  const snapshot: DeskSnapshot = {
    wings,
    width,
    depth,
    wingWidthLeft,
    wingDepthLeft,
    wingWidthRight,
    wingDepthRight,
    material: isKnownMaterial(material)
      ? (material as string)
      : DESK_DEFAULTS.material,
    support: supportId,
    rounding,
    corners,
    outerRadius,
    innerRadius,
    wingPanelLeft:
      supportId === "panel" &&
      wings.left &&
      params.get("wpl") === "1",
    wingPanelRight:
      supportId === "panel" &&
      wings.right &&
      params.get("wpr") === "1",
    backPanelEnabled,
    backPanelHeight,
    backPanelOffset,
    pedestalFacadeMaterial,
    pedestals: [],
  };

  if (pedestals.length > 0) {
    const scene: PedestalScene = {
      spec: {
        width: snapshot.width,
        depth: snapshot.depth,
        left: snapshot.wings.left
          ? { width: snapshot.wingWidthLeft, depth: snapshot.wingDepthLeft }
          : null,
        right: snapshot.wings.right
          ? {
              width: snapshot.wingWidthRight,
              depth: snapshot.wingDepthRight,
            }
          : null,
      },
      corners: snapshot.rounding ? snapshot.corners : [],
      outerRadiusMm: snapshot.outerRadius,
      innerRadiusMm: snapshot.innerRadius,
      support: snapshot.support,
      wingPanelLeft: snapshot.wingPanelLeft,
      wingPanelRight: snapshot.wingPanelRight,
      backPanel:
        snapshot.support === "panel" && snapshot.backPanelEnabled
          ? {
              heightMm: snapshot.backPanelHeight,
              offsetMm: snapshot.backPanelOffset,
            }
          : null,
      pedestals,
    };
    const resolved = resolvePedestalList(scene, pedestals);
    pedestals = resolved;
  }

  snapshot.pedestals = pedestals.map((pedestal) => {
    const { id, ...data } = pedestal;
    void id;
    return data;
  });
  return snapshot;
}

/** Builds a canonical query string. Defaults produce an empty string. */
export function buildDeskSearch(snapshot: DeskSnapshot): string {
  const isDefault =
    !snapshot.wings.left &&
    !snapshot.wings.right &&
    snapshot.width === DESK_DEFAULTS.width &&
    snapshot.depth === DESK_DEFAULTS.depth &&
    snapshot.material === DESK_DEFAULTS.material &&
    snapshot.support === DESK_DEFAULTS.support &&
    !snapshot.rounding &&
    snapshot.corners.length === 0 &&
    snapshot.pedestals.length === 0;

  if (isDefault) return "";

  const params = new URLSearchParams();
  params.set("w", String(snapshot.width));
  params.set("d", String(snapshot.depth));
  params.set("m", snapshot.material);
  params.set("s", snapshot.support);

  if (snapshot.wings.left) {
    params.set("wl", "1");
    params.set("w2l", String(snapshot.wingWidthLeft));
    params.set("d2l", String(snapshot.wingDepthLeft));
  }
  if (snapshot.wings.right) {
    params.set("wr", "1");
    params.set("w2r", String(snapshot.wingWidthRight));
    params.set("d2r", String(snapshot.wingDepthRight));
  }

  if (snapshot.support === "panel") {
    if (snapshot.wings.left && snapshot.wingPanelLeft) {
      params.set("wpl", "1");
    }
    if (snapshot.wings.right && snapshot.wingPanelRight) {
      params.set("wpr", "1");
    }
    if (snapshot.backPanelEnabled) {
      params.set("bp", "1");
      if (snapshot.backPanelHeight !== BACK_PANEL_LIMITS.height.default) {
        params.set("bh", String(snapshot.backPanelHeight));
      }
      if (snapshot.backPanelOffset !== BACK_PANEL_LIMITS.offset.default) {
        params.set("bo", String(snapshot.backPanelOffset));
      }
    }
  }

  if (snapshot.rounding) {
    params.set("rn", "1");
    params.set("ro", String(snapshot.outerRadius));
    params.set("ri", String(snapshot.innerRadius));
  }

  if (snapshot.corners.length > 0) {
    params.set("rc", snapshot.corners.join(","));
  }

  if (snapshot.pedestals.length > 0) {
    params.set("peds", String(snapshot.pedestals.length));

    snapshot.pedestals.forEach((pedestal, index) => {
      const prefix = `p${index + 1}`;
      params.set(`${prefix}x`, String(pedestal.x));
      params.set(`${prefix}z`, String(pedestal.z));
      params.set(`${prefix}w`, String(pedestal.width));
      params.set(`${prefix}d`, String(pedestal.depth));
      params.set(`${prefix}h`, pedestal.handle);

      const total = getRowsAreaHeight(pedestal.suspended, pedestal.floorGap);
      if (!rowsEqual(pedestal.rows, defaultRowsForHeight(total))) {
        params.set(
          `${prefix}rows`,
          pedestal.rows.map((row) => `${row.height}:${row.kind}`).join(","),
        );
      }

      const mergeModes = [
        !pedestal.suspended && pedestal.legsMode === "merge"
          ? "legs"
          : null,
        pedestal.panelMode === "merge" ? "panel" : null,
      ].filter(Boolean);
      if (mergeModes.length > 0) {
        params.set(`${prefix}mode`, mergeModes.join(","));
      }

      if (pedestal.facing) {
        params.set(`${prefix}face`, pedestal.facing);
      }

      if (pedestal.suspended) {
        params.set(`${prefix}susp`, "1");
      }
      if (pedestal.floorGap !== PEDESTAL_DIMS.defaultFloorGapMm) {
        params.set(`${prefix}gap`, String(pedestal.floorGap));
      }
    });

    if (snapshot.pedestalFacadeMaterial) {
      params.set("pm", snapshot.pedestalFacadeMaterial);
    }
  }

  return `?${params
    .toString()
    .replace(/%2C/g, ",")
    .replace(/%3A/g, ":")}`;
}
