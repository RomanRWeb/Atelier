import type { CornerId } from "./corners";
import { getCornerGroup, isCornerAllowed } from "./corners";
import { getMaxWingDepth, getTotalDepth, type DeskSpec } from "./wings";

export type DeskShape = "rect" | "l" | "p";

export type DeskMaterial = {
  id: string;
  label: string;
  hex: string;
  pricePerM2: number;
  roughness: number;
  metalness: number;
  grain: boolean;
};

export const DESK_MATERIALS: DeskMaterial[] = [
  {
    id: "oak",
    label: "Дуб",
    hex: "#c9a26b",
    pricePerM2: 18_000,
    roughness: 0.62,
    metalness: 0,
    grain: true,
  },
  {
    id: "walnut",
    label: "Орех",
    hex: "#7a5230",
    pricePerM2: 22_000,
    roughness: 0.58,
    metalness: 0,
    grain: true,
  },
  {
    id: "white",
    label: "Белый",
    hex: "#e7e4dd",
    pricePerM2: 14_500,
    roughness: 0.5,
    metalness: 0,
    grain: false,
  },
  {
    id: "graphite",
    label: "Графит",
    hex: "#2f3338",
    pricePerM2: 17_000,
    roughness: 0.45,
    metalness: 0.08,
    grain: false,
  },
];

export type SupportId = "legs" | "panel";

export const DESK_SUPPORTS: Array<{
  id: SupportId;
  label: string;
  price: number;
}> = [
  { id: "legs", label: "Ножки", price: 4_500 },
  { id: "panel", label: "Боковина", price: 9_000 },
];

export const LIMITS = {
  width: { min: 800, max: 2_800, step: 10 },
  depth: { min: 500, max: 1_200, step: 10 },
  wingWidth: { min: 500, max: 1_200, step: 10 },
  wingDepth: { min: 500, max: 1_200, step: 10 },
  outerRadius: { min: 20, max: 150, step: 5 },
  innerRadius: { min: 20, max: 200, step: 5 },
  pedestalWidth: { min: 350, max: 500, step: 10 },
  pedestalDepth: { min: 450, max: 550, step: 10 },
  pedestalFloorGap: { min: 100, max: 300, step: 10 },
};

export const L_LIMITS = {
  /** Minimum total width: the wing plus the 600 mm working buffer. */
  minWidth: 1_100,
  minWingWidth: 500,
  minWingDepth: 500,
  maxTotalDepth: 2_000,
  workingBuffer: 600,
};

export const P_LIMITS = {
  /** Minimum niche width between the two wings of the П-shape. */
  workingBuffer: 1_000,
};

export const DESK_HEIGHT_MM = 750;
export const TOP_THICKNESS_MM = 30;
export const DESK_UNDERSIDE_MM = DESK_HEIGHT_MM - TOP_THICKNESS_MM;
export const ROUNDING_PRICE_OUTER = 1_200;
export const ROUNDING_PRICE_INNER = 1_800;
export const WING_PANEL_PRICE = 3_500;
export const BACK_PANEL_PRICE = 4_500;
export const BACK_PANEL_LIMITS = {
  height: { min: 200, max: 500, step: 10, default: 250 },
  offset: { min: 0, max: DESK_UNDERSIDE_MM, step: 10, default: 0 },
};

export function getBackPanelMaxOffset(height: number): number {
  return Math.max(0, DESK_UNDERSIDE_MM - height);
}

export type PedestalHandle = "profile" | "none" | "knob";
export type PedestalMergeMode = "keep" | "merge";
export type PedestalFacing = "front" | "left" | "right" | "back";
export type PedestalRowKind = "drawer" | "door" | "shelf";

export type PedestalRow = {
  height: number;
  kind: PedestalRowKind;
};

export type PedestalData = {
  x: number;
  z: number;
  width: number;
  depth: number;
  handle: PedestalHandle;
  rows: PedestalRow[];
  legsMode: PedestalMergeMode;
  panelMode: PedestalMergeMode;
  facing: PedestalFacing | null;
  suspended: boolean;
  floorGap: number;
};

export type PedestalInstance = PedestalData & { id: number };

export const PEDESTAL_HANDLES: Array<{
  id: PedestalHandle;
  label: string;
}> = [
  { id: "profile", label: "Профиль" },
  { id: "none", label: "Без ручек" },
  { id: "knob", label: "Кнопка" },
];

export const PEDESTAL_ROW_KINDS: Array<{
  id: PedestalRowKind;
  label: string;
}> = [
  { id: "drawer", label: "Ящик" },
  { id: "door", label: "Дверца" },
  { id: "shelf", label: "Полка" },
];

export const PEDESTAL_PRICE = {
  carcass: 4_000,
  drawer: 2_800,
  door: 2_400,
  shelf: 900,
  handle: 300,
  suspended: 1_500,
};

export const PEDESTAL_DIMS = {
  heightMm: 720,
  plinthMm: 60,
  frontHeightMm: 660,
  frontThicknessMm: 18,
  panelThicknessMm: 18,
  backThicknessMm: 8,
  gapMm: 3,
  marginMm: 2,
  edgeMarginMm: 20,
  minRowHeightMm: 100,
  maxRows: 5,
  rowStepMm: 10,
  defaultFloorGapMm: 200,
};

export const PEDESTAL_DEFAULT_ROWS: PedestalRow[] = [
  { height: 330, kind: "drawer" },
  { height: 330, kind: "drawer" },
];

export const PEDESTAL_DEFAULTS = {
  width: 450,
  depth: 500,
  handle: "profile" as PedestalHandle,
  legsMode: "keep" as PedestalMergeMode,
  panelMode: "keep" as PedestalMergeMode,
  facing: null as PedestalFacing | null,
  suspended: false,
  floorGap: PEDESTAL_DIMS.defaultFloorGapMm,
};

/** Largest floor gap that still leaves room for every section. */
export function getPedestalFloorGapMax(rowCount: number): number {
  return Math.min(
    LIMITS.pedestalFloorGap.max,
    Math.max(
      LIMITS.pedestalFloorGap.min,
      PEDESTAL_DIMS.heightMm - rowCount * PEDESTAL_DIMS.minRowHeightMm,
    ),
  );
}

export const PEDESTAL_LIMIT = {
  base: 2,
  perWing: 1,
};

export function getPedestalLimit(wings: {
  left: boolean;
  right: boolean;
}): number {
  return (
    PEDESTAL_LIMIT.base +
    (wings.left ? PEDESTAL_LIMIT.perWing : 0) +
    (wings.right ? PEDESTAL_LIMIT.perWing : 0)
  );
}

export function createPedestalData(
  overrides: Partial<PedestalData> = {},
): PedestalData {
  const { rows, ...rest } = overrides;

  return {
    x: 0,
    z: 0,
    width: PEDESTAL_DEFAULTS.width,
    depth: PEDESTAL_DEFAULTS.depth,
    handle: PEDESTAL_DEFAULTS.handle,
    legsMode: PEDESTAL_DEFAULTS.legsMode,
    panelMode: PEDESTAL_DEFAULTS.panelMode,
    facing: PEDESTAL_DEFAULTS.facing,
    suspended: PEDESTAL_DEFAULTS.suspended,
    floorGap: PEDESTAL_DEFAULTS.floorGap,
    ...rest,
    rows: (rows ?? PEDESTAL_DEFAULT_ROWS).map((row) => ({ ...row })),
  };
}

export function isKnownPedestalHandle(
  id: string | null,
): id is PedestalHandle {
  return id !== null && PEDESTAL_HANDLES.some((item) => item.id === id);
}

export function isKnownPedestalRowKind(
  id: string | null,
): id is PedestalRowKind {
  return (
    id !== null && PEDESTAL_ROW_KINDS.some((item) => item.id === id)
  );
}

export function isKnownPedestalFacing(
  id: string | null,
): id is PedestalFacing {
  return (
    id === "front" || id === "left" || id === "right" || id === "back"
  );
}

export const DESK_DEFAULTS = {
  wings: { left: false, right: false },
  width: 1_600,
  depth: 800,
  wingWidthLeft: 700,
  wingDepthLeft: 700,
  wingWidthRight: 700,
  wingDepthRight: 700,
  material: "oak",
  support: "legs" as SupportId,
  rounding: false,
  corners: [] as CornerId[],
  outerRadius: 60,
  innerRadius: 120,
  wingPanelLeft: false,
  wingPanelRight: false,
  backPanelEnabled: false,
  backPanelHeight: BACK_PANEL_LIMITS.height.default,
  backPanelOffset: BACK_PANEL_LIMITS.offset.default,
  pedestals: [] as PedestalInstance[],
  pedestalFacadeMaterial: null as string | null,
};

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function getDeskMaterial(id: string): DeskMaterial {
  return DESK_MATERIALS.find((item) => item.id === id) ?? DESK_MATERIALS[0];
}

export function getDeskSupport(id: string) {
  return (
    DESK_SUPPORTS.find((item) => item.id === id) ?? DESK_SUPPORTS[0]
  );
}

export function isKnownMaterial(id: string | null): boolean {
  return id !== null && DESK_MATERIALS.some((item) => item.id === id);
}

export function isKnownSupport(id: string | null): boolean {
  return id !== null && DESK_SUPPORTS.some((item) => item.id === id);
}

export function totalDepth(spec: DeskSpec): number {
  return getTotalDepth(spec);
}

export function deskArea(spec: DeskSpec): number {
  const base = (spec.width / 1000) * (spec.depth / 1000);
  const left = spec.left
    ? (spec.left.width / 1000) * (spec.left.depth / 1000)
    : 0;
  const right = spec.right
    ? (spec.right.width / 1000) * (spec.right.depth / 1000)
    : 0;

  return base + left + right;
}

export type PedestalPriceInput = {
  width: number;
  depth: number;
  handle: PedestalHandle;
  material: string | null;
  rows?: PedestalRow[];
  suspended?: boolean;
};

export type PriceInput = DeskSpec & {
  material: string;
  support: string;
  rounding: boolean;
  corners: CornerId[];
  wingPanelLeft: boolean;
  wingPanelRight: boolean;
  backPanel?: boolean;
  pedestals?: PedestalPriceInput[] | null;
};

export type PedestalPriceParts = {
  facadeAreaM2: number;
  facadePricePerM2: number;
  facadeCost: number;
  drawerCount: number;
  doorCount: number;
  shelfCount: number;
  handleCount: number;
  carcassCost: number;
  drawersCost: number;
  doorsCost: number;
  shelvesCost: number;
  handlesCost: number;
  suspendedCost: number;
  total: number;
};

export function getPedestalPriceParts(
  pedestal: PedestalPriceInput,
  fallbackMaterial: string,
): PedestalPriceParts {
  const facade = getDeskMaterial(pedestal.material ?? fallbackMaterial);
  const rows = pedestal.rows ?? PEDESTAL_DEFAULT_ROWS;
  const drawerCount = rows.filter((row) => row.kind === "drawer").length;
  const doorCount = rows.filter((row) => row.kind === "door").length;
  const shelfCount = rows.filter((row) => row.kind === "shelf").length;
  const frontHeightMm = rows.reduce(
    (sum, row) => sum + (row.kind === "shelf" ? 0 : row.height),
    0,
  );
  const facadeAreaM2 = (pedestal.width / 1000) * (frontHeightMm / 1000);
  const facadeCost = facadeAreaM2 * facade.pricePerM2;
  const handleCount =
    pedestal.handle === "none" ? 0 : drawerCount + doorCount;
  const carcassCost = PEDESTAL_PRICE.carcass;
  const drawersCost = PEDESTAL_PRICE.drawer * drawerCount;
  const doorsCost = PEDESTAL_PRICE.door * doorCount;
  const shelvesCost = PEDESTAL_PRICE.shelf * shelfCount;
  const handlesCost = PEDESTAL_PRICE.handle * handleCount;
  const suspendedCost = pedestal.suspended ? PEDESTAL_PRICE.suspended : 0;

  return {
    facadeAreaM2,
    facadePricePerM2: facade.pricePerM2,
    facadeCost,
    drawerCount,
    doorCount,
    shelfCount,
    handleCount,
    carcassCost,
    drawersCost,
    doorsCost,
    shelvesCost,
    handlesCost,
    suspendedCost,
    total:
      facadeCost +
      carcassCost +
      drawersCost +
      doorsCost +
      shelvesCost +
      handlesCost +
      suspendedCost,
  };
}

export function calcPedestalPrice(
  pedestal: PedestalPriceInput,
  fallbackMaterial: string,
): number {
  return getPedestalPriceParts(pedestal, fallbackMaterial).total;
}

export type DeskPriceParts = {
  areaM2: number;
  materialPricePerM2: number;
  materialCost: number;
  supportCost: number;
  outerCornerCount: number;
  outerCornerCost: number;
  innerCornerCount: number;
  innerCornerCost: number;
  roundingCost: number;
  wingPanelLeftCost: number;
  wingPanelRightCost: number;
  wingPanelCount: number;
  wingPanelCost: number;
  backPanelCost: number;
  pedestals: Array<{ index: number; parts: PedestalPriceParts }>;
  pedestalCost: number;
  totalRaw: number;
  total: number;
};

export function getDeskPriceParts(input: PriceInput): DeskPriceParts {
  const areaM2 = deskArea(input);
  const materialPricePerM2 = getDeskMaterial(input.material).pricePerM2;
  const materialCost = areaM2 * materialPricePerM2;
  const supportCost = getDeskSupport(input.support).price;
  const wings = {
    left: Boolean(input.left),
    right: Boolean(input.right),
  };
  let outerCornerCount = 0;
  let innerCornerCount = 0;

  if (input.rounding) {
    for (const id of new Set(input.corners)) {
      const group = getCornerGroup(id);
      if (!group || !isCornerAllowed(wings, id)) continue;
      if (group === "inner") innerCornerCount += 1;
      else outerCornerCount += 1;
    }
  }

  const outerCornerCost = outerCornerCount * ROUNDING_PRICE_OUTER;
  const innerCornerCost = innerCornerCount * ROUNDING_PRICE_INNER;
  const roundingCost = outerCornerCost + innerCornerCost;
  const wingPanelLeftCost =
    input.support === "panel" && input.left && input.wingPanelLeft
      ? WING_PANEL_PRICE
      : 0;
  const wingPanelRightCost =
    input.support === "panel" && input.right && input.wingPanelRight
      ? WING_PANEL_PRICE
      : 0;
  const wingPanelCount =
    (wingPanelLeftCost > 0 ? 1 : 0) + (wingPanelRightCost > 0 ? 1 : 0);
  const wingPanelCost = wingPanelLeftCost + wingPanelRightCost;
  const backPanelCost =
    input.support === "panel" && input.backPanel ? BACK_PANEL_PRICE : 0;
  const inputPedestals = input.pedestals ?? [];
  const pedestals = inputPedestals.map((pedestal, index) => ({
    index,
    parts: getPedestalPriceParts(pedestal, input.material),
  }));
  const pedestalCost = pedestals.reduce(
    (sum, item) => sum + item.parts.total,
    0,
  );
  const totalRaw =
    materialCost +
    supportCost +
    roundingCost +
    wingPanelCost +
    backPanelCost +
    pedestalCost;

  return {
    areaM2,
    materialPricePerM2,
    materialCost,
    supportCost,
    outerCornerCount,
    outerCornerCost,
    innerCornerCount,
    innerCornerCost,
    roundingCost,
    wingPanelLeftCost,
    wingPanelRightCost,
    wingPanelCount,
    wingPanelCost,
    backPanelCost,
    pedestals,
    pedestalCost,
    totalRaw,
    total: Math.round(totalRaw / 100) * 100,
  };
}

export function calcDeskPrice(input: PriceInput): number {
  return getDeskPriceParts(input).total;
}

/** Helper used by selectors that need the deepest wing only. */
export function maxWingDepth(spec: DeskSpec): number {
  return getMaxWingDepth(spec);
}
