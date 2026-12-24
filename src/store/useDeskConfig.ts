import { create } from "zustand";
import {
  BACK_PANEL_LIMITS,
  DESK_DEFAULTS,
  DESK_UNDERSIDE_MM,
  L_LIMITS,
  LIMITS,
  P_LIMITS,
  PEDESTAL_DIMS,
  clamp,
  createPedestalData,
  getBackPanelMaxOffset,
  getPedestalFloorGapMax,
  getPedestalLimit,
  type PedestalFacing,
  type PedestalHandle,
  type PedestalInstance,
  type PedestalMergeMode,
  type PedestalRowKind,
  type SupportId,
} from "@/lib/desk/options";
import {
  clampDepth,
  clampWingDepth,
  clampWingWidth,
  clampWidth,
  getDepthMax,
  getWingDepthMax,
  getWingWidthMax,
  getWidthMin,
} from "@/lib/desk/constraints";
import { isCornerAllowed, type CornerId } from "@/lib/desk/corners";
import {
  findFreePosition,
  findPresetPlacement,
  resolvePedestalList,
  resolvePedestalPosition,
  snapPedestal,
  validatePedestal,
  type PedestalPreset,
  type PedestalScene,
} from "@/lib/desk/pedestal";
import {
  addRow,
  getRowsAreaHeight,
  normalizeRows,
  removeRow,
  rowsEqual,
  setRowHeight,
  setRowKind,
} from "@/lib/desk/pedestalRows";
import type { DeskWings, WingSide } from "@/lib/desk/wings";
import type { DeskSnapshot } from "@/lib/desk/url";

export type DeskPlan = "size" | "corner" | "cabinet";

export type ClampNoticeField =
  | "width"
  | "depth"
  | "wingWidthLeft"
  | "wingWidthRight"
  | "wingDepthLeft"
  | "wingDepthRight"
  | "pedestalWidth"
  | "pedestalDepth"
  | "pedestalFloorGap"
  | "backPanelHeight"
  | "backPanelOffset";

export type ClampNotice = {
  id: number;
  field: ClampNoticeField;
  message: string;
};

const MAX_CLAMP_NOTICES = 3;
let nextClampNoticeId = 0;

export type RemovedPedestal = {
  pedestal: PedestalInstance;
  index: number;
  facadeMaterial: string | null;
};

type DeskState = {
  plan: DeskPlan;
  lastRemovedPedestal: RemovedPedestal | null;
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
  clampNotices: ClampNotice[];
  pedestals: PedestalInstance[];
  activePedestalId: number | null;
  parkedPedestals: PedestalInstance[];
  pedestalFacadeMaterial: string | null;
  setPlan: (plan: DeskPlan) => void;
  setWing: (side: WingSide, enabled: boolean) => void;
  setWidth: (value: number) => void;
  setDepth: (value: number) => void;
  setWingWidth: (side: WingSide, value: number) => void;
  setWingDepth: (side: WingSide, value: number) => void;
  setMaterial: (id: string) => void;
  setSupport: (id: SupportId) => void;
  setRounding: (enabled: boolean) => void;
  toggleCorner: (id: CornerId) => void;
  clearCorners: () => void;
  setOuterRadius: (value: number) => void;
  setInnerRadius: (value: number) => void;
  setWingPanel: (side: WingSide, enabled: boolean) => void;
  setBackPanel: (enabled: boolean) => void;
  setBackPanelHeight: (value: number) => void;
  setBackPanelOffset: (value: number) => void;
  dismissClampNotice: (id: number) => void;
  addPedestal: () => boolean;
  removePedestal: (id: number) => void;
  undoRemovePedestal: () => void;
  dismissRemovedPedestal: () => void;
  selectPedestal: (id: number) => void;
  setPedestalFacadeMaterial: (id: string | null) => void;
  setPedestalWidth: (value: number) => void;
  setPedestalDepth: (value: number) => void;
  setPedestalHandle: (handle: PedestalHandle) => void;
  setPedestalPosition: (x: number, z: number) => void;
  movePedestal: (id: number, x: number, z: number) => void;
  placePedestal: (preset: PedestalPreset) => void;
  setLegsMode: (mode: PedestalMergeMode) => void;
  setPanelMode: (mode: PedestalMergeMode) => void;
  setPedestalFacing: (facing: PedestalFacing | null) => void;
  setPedestalSuspended: (suspended: boolean) => void;
  setPedestalFloorGap: (value: number) => void;
  setPedestalRowKind: (index: number, kind: PedestalRowKind) => void;
  setPedestalRowHeight: (index: number, height: number) => void;
  addPedestalRow: () => void;
  removePedestalRow: (index: number) => void;
  setSnapshot: (snapshot: DeskSnapshot) => void;
};

let nextPedestalId = 0;

function newPedestalId(): number {
  nextPedestalId += 1;
  return nextPedestalId;
}

function clampRadius(
  value: number,
  limit: { min: number; max: number; step: number },
): number {
  return clampStep(value, limit);
}

function roundToStep(value: number, step: number): number {
  return Math.round(value / step) * step + 0;
}

function clampStep(
  value: number,
  limit: { min: number; max: number; step: number },
): number {
  return clamp(roundToStep(value, limit.step), limit.min, limit.max);
}

function clampGlobal(
  value: number,
  limit: { min: number; max: number },
): number {
  return clamp(Math.round(value), limit.min, limit.max);
}

function roundPosition(value: number): number {
  return Math.round(clamp(value, -4_000, 4_000) / 10) * 10;
}

function otherWingWidth(state: DeskState, side: WingSide): number {
  return side === "left" ? state.wingWidthRight : state.wingWidthLeft;
}

function updateNotice(
  notices: ClampNotice[],
  field: ClampNoticeField,
  message: string | null,
): ClampNotice[] {
  const filtered = notices.filter((notice) => notice.field !== field);

  if (!message) {
    return filtered.length === notices.length ? notices : filtered;
  }

  return [
    ...filtered,
    { id: (nextClampNoticeId += 1), field, message },
  ].slice(-MAX_CLAMP_NOTICES);
}

function widthNotice(
  wings: DeskWings,
  wingWidthLeft: number,
  wingWidthRight: number,
  requested: number,
  actual: number,
): string | null {
  if (!Number.isFinite(requested)) return null;
  const stepped = roundToStep(requested, LIMITS.width.step);
  if (stepped === actual) return null;

  const min = getWidthMin(wings, wingWidthLeft, wingWidthRight);
  if (stepped < min) {
    if (wings.left && wings.right) {
      return `Ширина увеличена до ${actual}: ниша ${P_LIMITS.workingBuffer} мм между крыльями`;
    }
    if (wings.left || wings.right) {
      return `Ширина увеличена до ${actual}: крыло + ${L_LIMITS.workingBuffer} мм рабочей зоны`;
    }
    return `Ширина увеличена до ${actual}: минимум ${LIMITS.width.min} мм`;
  }

  if (stepped > LIMITS.width.max) {
    return `Ширина ограничена: максимум ${LIMITS.width.max} мм`;
  }

  return null;
}

function depthNotice(
  wings: DeskWings,
  wingDepthLeft: number,
  wingDepthRight: number,
  requested: number,
  actual: number,
): string | null {
  if (!Number.isFinite(requested)) return null;
  const stepped = roundToStep(requested, LIMITS.depth.step);
  if (stepped === actual) return null;

  if (stepped < LIMITS.depth.min) {
    return `Глубина увеличена до ${actual}: минимум ${LIMITS.depth.min} мм`;
  }

  const max = getDepthMax(wings, wingDepthLeft, wingDepthRight);
  if (stepped > max) {
    if (max >= LIMITS.depth.max) {
      return `Глубина ограничена: максимум ${LIMITS.depth.max} мм`;
    }
    return `Глубина уменьшена до ${actual}: основа + крыло ≤ ${L_LIMITS.maxTotalDepth} мм`;
  }

  return null;
}

function wingWidthNotice(
  wings: DeskWings,
  side: WingSide,
  width: number,
  requested: number,
  otherWingWidth: number,
  actual: number,
): string | null {
  if (!Number.isFinite(requested)) return null;
  const stepped = roundToStep(requested, LIMITS.wingWidth.step);
  if (stepped === actual) return null;

  if (stepped < LIMITS.wingWidth.min) {
    return `Ширина крыла увеличена до ${actual}: минимум ${LIMITS.wingWidth.min} мм`;
  }

  const max = wings[side]
    ? getWingWidthMax(wings, width, otherWingWidth)
    : LIMITS.wingWidth.max;
  if (stepped > max) {
    if (max >= LIMITS.wingWidth.max) {
      return `Ширина крыла ограничена: максимум ${LIMITS.wingWidth.max} мм`;
    }
    if (wings.left && wings.right) {
      return `Ширина крыла уменьшена до ${actual}: крылья + ${P_LIMITS.workingBuffer} мм ниши ≤ ширины стола`;
    }
    return `Ширина крыла уменьшена до ${actual}: ширина стола − ${L_LIMITS.workingBuffer} мм рабочей зоны`;
  }

  return null;
}

function wingDepthNotice(
  depth: number,
  requested: number,
  actual: number,
): string | null {
  if (!Number.isFinite(requested)) return null;
  const stepped = roundToStep(requested, LIMITS.wingDepth.step);
  if (stepped === actual) return null;

  if (stepped < LIMITS.wingDepth.min) {
    return `Глубина крыла увеличена до ${actual}: минимум ${LIMITS.wingDepth.min} мм`;
  }

  const max = getWingDepthMax(depth);
  if (stepped > max) {
    if (max >= LIMITS.wingDepth.max) {
      return `Глубина крыла ограничена: максимум ${LIMITS.wingDepth.max} мм`;
    }
    return `Глубина крыла уменьшена до ${actual}: основа + крыло ≤ ${L_LIMITS.maxTotalDepth} мм`;
  }

  return null;
}

function pedestalDimensionNotice(
  label: string,
  requested: number,
  actual: number,
  limit: { min: number; max: number; step: number },
): string | null {
  if (!Number.isFinite(requested)) return null;
  const stepped = roundToStep(requested, limit.step);
  if (stepped === actual) return null;
  if (stepped < limit.min) {
    return `${label} ограничена: минимум ${limit.min} мм`;
  }
  if (stepped > limit.max) {
    return `${label} ограничена: максимум ${limit.max} мм`;
  }
  return null;
}

function backPanelHeightNotice(
  requested: number,
  actual: number,
): string | null {
  if (!Number.isFinite(requested)) return null;
  const limit = BACK_PANEL_LIMITS.height;
  const stepped = roundToStep(requested, limit.step);
  if (stepped === actual) return null;
  if (stepped < limit.min) {
    return `Высота задника увеличена до ${actual}: минимум ${limit.min} мм`;
  }
  if (stepped > limit.max) {
    return `Высота задника ограничена: максимум ${limit.max} мм`;
  }
  return null;
}

function backPanelOffsetNotice(
  requested: number,
  actual: number,
): string | null {
  if (!Number.isFinite(requested)) return null;
  const limit = BACK_PANEL_LIMITS.offset;
  const stepped = roundToStep(requested, limit.step);
  if (stepped === actual) return null;
  if (stepped < limit.min) {
    return `Отступ задника увеличен до ${actual}: минимум ${limit.min} мм`;
  }
  return `Отступ задника уменьшен до ${actual}: высота задника + отступ ≤ ${DESK_UNDERSIDE_MM} мм`;
}

function pedestalFloorGapNotice(
  requested: number,
  actual: number,
): string | null {
  if (!Number.isFinite(requested)) return null;
  const limit = LIMITS.pedestalFloorGap;
  const stepped = roundToStep(requested, limit.step);
  if (stepped === actual) return null;
  if (stepped < limit.min) {
    return `Отступ от пола увеличен до ${actual}: минимум ${limit.min} мм`;
  }
  if (stepped > limit.max) {
    return `Отступ от пола ограничен: максимум ${limit.max} мм`;
  }
  return null;
}

function getScene(state: DeskState): PedestalScene {
  return {
    spec: {
      width: state.width,
      depth: state.depth,
      left: state.wings.left
        ? { width: state.wingWidthLeft, depth: state.wingDepthLeft }
        : null,
      right: state.wings.right
        ? { width: state.wingWidthRight, depth: state.wingDepthRight }
        : null,
    },
    corners: state.rounding ? state.corners : [],
    outerRadiusMm: state.outerRadius,
    innerRadiusMm: state.innerRadius,
    support: state.support,
    wingPanelLeft: state.wingPanelLeft,
    wingPanelRight: state.wingPanelRight,
    backPanel:
      state.support === "panel" && state.backPanelEnabled
        ? {
            heightMm: state.backPanelHeight,
            offsetMm: state.backPanelOffset,
          }
        : null,
    pedestals: state.pedestals,
  };
}

function getActive(state: DeskState): PedestalInstance | null {
  return (
    state.pedestals.find((item) => item.id === state.activePedestalId) ??
    state.pedestals[0] ??
    null
  );
}

function updateActive(
  state: DeskState,
  updater: (pedestal: PedestalInstance) => PedestalInstance,
): Partial<DeskState> {
  const active = getActive(state);
  if (!active) return {};

  const next = updater(active);
  if (next === active) return {};

  return {
    pedestals: state.pedestals.map((item) =>
      item.id === active.id ? next : item,
    ),
  };
}

function updateActiveRows(
  state: DeskState,
  updater: (pedestal: PedestalInstance) => PedestalInstance["rows"],
): Partial<DeskState> {
  return updateActive(state, (item) => {
    const rows = updater(item);
    return rowsEqual(rows, item.rows) ? item : { ...item, rows };
  });
}

/**
 * Keeps pedestals within the shape limit (parking overflow in a local stack),
 * restores parked pedestals when wings free up capacity, and resolves every
 * pedestal to a valid free spot if the desk geometry changed.
 */
function finish(
  state: DeskState,
  patch: Partial<DeskState>,
): Partial<DeskState> {
  const merged = { ...state, ...patch };
  const prevLimit = getPedestalLimit(state.wings);
  const nextLimit = getPedestalLimit(merged.wings);
  let pedestals = merged.pedestals;
  let parked = patch.parkedPedestals ?? state.parkedPedestals;
  let activeId = merged.activePedestalId;

  if (pedestals.length > nextLimit) {
    const kept = pedestals.slice(0, nextLimit);
    const overflow = pedestals.slice(nextLimit);
    // Removing from the tail: push in reverse so the first removed tab is
    // restored first when capacity grows again.
    parked = [...parked, ...overflow.slice().reverse()];
    pedestals = kept;

    if (activeId !== null && !kept.some((item) => item.id === activeId)) {
      activeId = kept.length > 0 ? kept[kept.length - 1].id : null;
    }
  }

  if (nextLimit > prevLimit && parked.length > 0) {
    const nextParked = [...parked];
    let nextPedestals = [...pedestals];

    while (nextPedestals.length < nextLimit && nextParked.length > 0) {
      const candidate = nextParked[nextParked.length - 1];
      const scene = getScene({ ...merged, pedestals: nextPedestals });
      const placed = resolvePedestalPosition(scene, candidate);

      if (!validatePedestal(scene, placed).valid) break;

      nextParked.pop();
      nextPedestals = [...nextPedestals, placed];
      if (activeId === null) activeId = placed.id;
    }

    parked = nextParked;
    pedestals = nextPedestals;
  }

  const scene = getScene({ ...merged, pedestals });
  const resolved = resolvePedestalList(scene, pedestals);

  if (activeId === null && resolved.length > 0) {
    activeId = resolved[0].id;
  } else if (
    activeId !== null &&
    !resolved.some((item) => item.id === activeId)
  ) {
    activeId =
      resolved.length > 0 ? resolved[resolved.length - 1].id : null;
  }

  return {
    ...patch,
    pedestals: resolved,
    activePedestalId: activeId,
    parkedPedestals: parked,
    lastRemovedPedestal: null,
  };
}

export const useDeskConfig = create<DeskState>()((set) => ({
  ...DESK_DEFAULTS,
  plan: "size",
  lastRemovedPedestal: null,
  activePedestalId: null,
  parkedPedestals: [],
  clampNotices: [],
  setPlan: (plan) => set({ plan }),
  setWing: (side, enabled) =>
    set((state) => {
      const wings: DeskWings = {
        left: side === "left" ? enabled : state.wings.left,
        right: side === "right" ? enabled : state.wings.right,
      };
      // Corners that do not exist on the new shape cannot stay selected.
      const corners = state.corners.filter((id) =>
        isCornerAllowed(wings, id),
      );

      if (!enabled) {
        let notices = state.clampNotices;
        for (const field of [
          "width",
          "depth",
          "wingWidthLeft",
          "wingWidthRight",
          "wingDepthLeft",
          "wingDepthRight",
        ] as const) {
          notices = updateNotice(notices, field, null);
        }

        return {
          ...finish(state, { wings, corners }),
          clampNotices: notices,
        };
      }

      const width = clampWidth(
        wings,
        state.width,
        state.wingWidthLeft,
        state.wingWidthRight,
      );
      const depth = clampDepth(
        wings,
        state.depth,
        state.wingDepthLeft,
        state.wingDepthRight,
      );

      let wingWidthLeft = state.wingWidthLeft;
      let wingWidthRight = state.wingWidthRight;
      if (wings.left) {
        wingWidthLeft = clampWingWidth(
          wings,
          "left",
          width,
          wingWidthLeft,
          wingWidthRight,
        );
      }
      if (wings.right) {
        wingWidthRight = clampWingWidth(
          wings,
          "right",
          width,
          wingWidthRight,
          wingWidthLeft,
        );
      }
      const wingDepthLeft = wings.left
        ? clampWingDepth(depth, state.wingDepthLeft)
        : state.wingDepthLeft;
      const wingDepthRight = wings.right
        ? clampWingDepth(depth, state.wingDepthRight)
        : state.wingDepthRight;

      let notices = state.clampNotices;
      const notify = (
        field: ClampNoticeField,
        message: string | null,
      ) => {
        notices = updateNotice(notices, field, message);
      };

      notify(
        "width",
        widthNotice(
          wings,
          wingWidthLeft,
          wingWidthRight,
          state.width,
          width,
        ),
      );
      notify(
        "depth",
        depthNotice(
          wings,
          state.wingDepthLeft,
          state.wingDepthRight,
          state.depth,
          depth,
        ),
      );
      notify(
        "wingWidthLeft",
        wingWidthNotice(
          wings,
          "left",
          width,
          state.wingWidthLeft,
          wingWidthRight,
          wingWidthLeft,
        ),
      );
      notify(
        "wingWidthRight",
        wingWidthNotice(
          wings,
          "right",
          width,
          state.wingWidthRight,
          wingWidthLeft,
          wingWidthRight,
        ),
      );
      notify(
        "wingDepthLeft",
        wingDepthNotice(depth, state.wingDepthLeft, wingDepthLeft),
      );
      notify(
        "wingDepthRight",
        wingDepthNotice(depth, state.wingDepthRight, wingDepthRight),
      );

      return {
        ...finish(state, {
          wings,
          corners,
          width,
          depth,
          wingWidthLeft,
          wingWidthRight,
          wingDepthLeft,
          wingDepthRight,
        }),
        clampNotices: notices,
      };
    }),
  setWidth: (width) =>
    set((state) => {
      const next = clampWidth(
        state.wings,
        width,
        state.wingWidthLeft,
        state.wingWidthRight,
      );
      return {
        ...finish(state, { width: next }),
        clampNotices: updateNotice(
          state.clampNotices,
          "width",
          widthNotice(
            state.wings,
            state.wingWidthLeft,
            state.wingWidthRight,
            width,
            next,
          ),
        ),
      };
    }),
  setDepth: (depth) =>
    set((state) => {
      const next = clampDepth(
        state.wings,
        depth,
        state.wingDepthLeft,
        state.wingDepthRight,
      );
      return {
        ...finish(state, { depth: next }),
        clampNotices: updateNotice(
          state.clampNotices,
          "depth",
          depthNotice(
            state.wings,
            state.wingDepthLeft,
            state.wingDepthRight,
            depth,
            next,
          ),
        ),
      };
    }),
  setWingWidth: (side, wingWidth) =>
    set((state) => {
      const next = clampWingWidth(
        state.wings,
        side,
        state.width,
        wingWidth,
        otherWingWidth(state, side),
      );
      const field = side === "left" ? "wingWidthLeft" : "wingWidthRight";
      return {
        ...finish(
          state,
          side === "left"
            ? { wingWidthLeft: next }
            : { wingWidthRight: next },
        ),
        clampNotices: updateNotice(
          state.clampNotices,
          field,
          wingWidthNotice(
            state.wings,
            side,
            state.width,
            wingWidth,
            otherWingWidth(state, side),
            next,
          ),
        ),
      };
    }),
  setWingDepth: (side, wingDepth) =>
    set((state) => {
      const active = state.wings[side];
      const next = active
        ? clampWingDepth(state.depth, wingDepth)
        : clampGlobal(wingDepth, LIMITS.wingDepth);
      const field = side === "left" ? "wingDepthLeft" : "wingDepthRight";
      const notice = active
        ? wingDepthNotice(state.depth, wingDepth, next)
        : null;
      return {
        ...finish(
          state,
          side === "left"
            ? { wingDepthLeft: next }
            : { wingDepthRight: next },
        ),
        clampNotices: updateNotice(state.clampNotices, field, notice),
      };
    }),
  setMaterial: (material) => set({ material }),
  setSupport: (support) =>
    set((state) =>
      finish(state, {
        support,
        wingPanelLeft: support === "panel" ? state.wingPanelLeft : false,
        wingPanelRight: support === "panel" ? state.wingPanelRight : false,
      }),
    ),
  setRounding: (enabled) =>
    set((state) => finish(state, { rounding: enabled })),
  toggleCorner: (id) =>
    set((state) => {
      if (!state.rounding || !isCornerAllowed(state.wings, id)) {
        return {};
      }

      const active = state.corners.includes(id);
      const corners = active
        ? state.corners.filter((corner) => corner !== id)
        : [...state.corners, id];

      return finish(state, { corners });
    }),
  clearCorners: () => set((state) => finish(state, { corners: [] })),
  setOuterRadius: (value) =>
    set((state) =>
      finish(state, { outerRadius: clampRadius(value, LIMITS.outerRadius) }),
    ),
  setInnerRadius: (value) =>
    set((state) =>
      finish(state, { innerRadius: clampRadius(value, LIMITS.innerRadius) }),
    ),
  setWingPanel: (side, enabled) =>
    set((state) =>
      finish(
        state,
        side === "left"
          ? { wingPanelLeft: enabled }
          : { wingPanelRight: enabled },
      ),
    ),
  setBackPanel: (enabled) =>
    set((state) => {
      if (state.support !== "panel") return {};
      if (state.backPanelEnabled === enabled) return {};
      return finish(state, { backPanelEnabled: enabled });
    }),
  setBackPanelHeight: (value) =>
    set((state) => {
      const height = clampStep(value, BACK_PANEL_LIMITS.height);
      const maxOffset = getBackPanelMaxOffset(height);
      const offset = Math.min(state.backPanelOffset, maxOffset);
      let notices = updateNotice(
        state.clampNotices,
        "backPanelHeight",
        backPanelHeightNotice(value, height),
      );
      if (offset !== state.backPanelOffset) {
        notices = updateNotice(
          notices,
          "backPanelOffset",
          backPanelOffsetNotice(state.backPanelOffset, offset),
        );
      }
      return {
        ...finish(state, { backPanelHeight: height, backPanelOffset: offset }),
        clampNotices: notices,
      };
    }),
  setBackPanelOffset: (value) =>
    set((state) => {
      const maxOffset = getBackPanelMaxOffset(state.backPanelHeight);
      const offset = clampStep(value, {
        min: BACK_PANEL_LIMITS.offset.min,
        max: maxOffset,
        step: BACK_PANEL_LIMITS.offset.step,
      });
      return {
        ...finish(state, { backPanelOffset: offset }),
        clampNotices: updateNotice(
          state.clampNotices,
          "backPanelOffset",
          backPanelOffsetNotice(value, offset),
        ),
      };
    }),
  dismissClampNotice: (id) =>
    set((state) => ({
      clampNotices: state.clampNotices.filter((notice) => notice.id !== id),
    })),
  addPedestal: () => {
    let added = false;

    set((state) => {
      const limit = getPedestalLimit(state.wings);
      if (state.pedestals.length >= limit) return {};

      const defaults = createPedestalData();
      const maxDepth = Math.floor(
        (state.depth -
          2 * PEDESTAL_DIMS.edgeMarginMm -
          LIMITS.pedestalDepth.step) /
          LIMITS.pedestalDepth.step,
      ) * LIMITS.pedestalDepth.step;
      const draft: PedestalInstance = {
        ...defaults,
        depth: clampStep(
          Math.min(defaults.depth, maxDepth),
          LIMITS.pedestalDepth,
        ),
        id: newPedestalId(),
      };
      const scene = getScene(state);
      const position = findFreePosition(scene, draft, "right");
      if (!position) return {};

      added = true;
      return {
        pedestals: [...state.pedestals, { ...draft, ...position }],
        activePedestalId: draft.id,
        lastRemovedPedestal: null,
      };
    });

    return added;
  },
  removePedestal: (id) =>
    set((state) => {
      const index = state.pedestals.findIndex((item) => item.id === id);
      if (index < 0) return {};

      const removed = state.pedestals[index];
      const pedestals = state.pedestals.filter((item) => item.id !== id);
      let activePedestalId = state.activePedestalId;
      if (activePedestalId === id) {
        activePedestalId =
          pedestals[Math.min(index, pedestals.length - 1)]?.id ?? null;
      }

      const next = finish(state, {
        pedestals,
        activePedestalId,
        pedestalFacadeMaterial:
          pedestals.length > 0 ? state.pedestalFacadeMaterial : null,
      });
      return {
        ...next,
        lastRemovedPedestal: {
          pedestal: removed,
          index,
          facadeMaterial: state.pedestalFacadeMaterial,
        },
      };
    }),
  undoRemovePedestal: () =>
    set((state) => {
      const removed = state.lastRemovedPedestal;
      if (!removed) return {};
      if (
        state.pedestals.some((item) => item.id === removed.pedestal.id) ||
        state.pedestals.length >= getPedestalLimit(state.wings)
      ) {
        return { lastRemovedPedestal: null };
      }

      const pedestals = [...state.pedestals];
      pedestals.splice(
        Math.min(removed.index, pedestals.length),
        0,
        removed.pedestal,
      );
      return {
        ...finish(state, {
          pedestals,
          activePedestalId: removed.pedestal.id,
          pedestalFacadeMaterial:
            state.pedestalFacadeMaterial ?? removed.facadeMaterial,
        }),
        lastRemovedPedestal: null,
      };
    }),
  dismissRemovedPedestal: () => set({ lastRemovedPedestal: null }),
  selectPedestal: (id) =>
    set((state) =>
      state.pedestals.some((item) => item.id === id)
        ? { activePedestalId: id }
        : {},
    ),
  setPedestalFacadeMaterial: (pedestalFacadeMaterial) =>
    set({ pedestalFacadeMaterial }),
  setPedestalWidth: (value) =>
    set((state) => {
      const width = clampStep(value, LIMITS.pedestalWidth);
      const patch = updateActive(state, (item) =>
        item.width === width ? item : { ...item, width },
      );
      const next =
        Object.keys(patch).length > 0 ? finish(state, patch) : {};
      return {
        ...next,
        clampNotices: updateNotice(
          state.clampNotices,
          "pedestalWidth",
          pedestalDimensionNotice(
            "Ширина тумбы",
            value,
            width,
            LIMITS.pedestalWidth,
          ),
        ),
      };
    }),
  setPedestalDepth: (value) =>
    set((state) => {
      const depth = clampStep(value, LIMITS.pedestalDepth);
      const patch = updateActive(state, (item) =>
        item.depth === depth ? item : { ...item, depth },
      );
      const next =
        Object.keys(patch).length > 0 ? finish(state, patch) : {};
      return {
        ...next,
        clampNotices: updateNotice(
          state.clampNotices,
          "pedestalDepth",
          pedestalDimensionNotice(
            "Глубина тумбы",
            value,
            depth,
            LIMITS.pedestalDepth,
          ),
        ),
      };
    }),
  setPedestalHandle: (handle) =>
    set((state) =>
      updateActive(state, (item) =>
        item.handle === handle ? item : { ...item, handle },
      ),
    ),
  setPedestalPosition: (x, z) =>
    set((state) => {
      const active = getActive(state);
      if (!active) return {};
      return movePedestalIn(state, active.id, x, z);
    }),
  movePedestal: (id, x, z) =>
    set((state) => {
      if (!state.pedestals.some((item) => item.id === id)) return {};
      return movePedestalIn(state, id, x, z);
    }),
  placePedestal: (preset) =>
    set((state) => {
      const active = getActive(state);
      if (!active) return {};

      const found = findPresetPlacement(getScene(state), active, preset);
      if (!found) return {};

      return {
        pedestals: state.pedestals.map((item) =>
          item.id === active.id ? { ...item, ...found } : item,
        ),
      };
    }),
  setLegsMode: (legsMode) =>
    set((state) => {
      const active = getActive(state);
      if (!active) return {};
      if (legsMode === "merge" && active.suspended) return {};

      const patch = updateActive(state, (item) =>
        item.legsMode === legsMode ? item : { ...item, legsMode },
      );
      return Object.keys(patch).length > 0 ? finish(state, patch) : {};
    }),
  setPanelMode: (panelMode) =>
    set((state) => {
      const patch = updateActive(state, (item) =>
        item.panelMode === panelMode ? item : { ...item, panelMode },
      );
      return Object.keys(patch).length > 0 ? finish(state, patch) : {};
    }),
  setPedestalFacing: (facing) =>
    set((state) => {
      const patch = updateActive(state, (item) =>
        item.facing === facing ? item : { ...item, facing },
      );
      return Object.keys(patch).length > 0 ? finish(state, patch) : {};
    }),
  setPedestalSuspended: (suspended) =>
    set((state) => {
      const active = getActive(state);
      if (!active || active.suspended === suspended) return {};
      const maxGap = getPedestalFloorGapMax(active.rows.length);
      const floorGap = suspended
        ? Math.min(active.floorGap, maxGap)
        : active.floorGap;
      const patch = updateActive(state, (item) => {
        const total = getRowsAreaHeight(suspended, floorGap);
        return {
          ...item,
          suspended,
          floorGap,
          rows: normalizeRows(item.rows, total),
          legsMode: suspended ? "keep" : item.legsMode,
        };
      });
      return {
        ...finish(state, patch),
        clampNotices: updateNotice(
          state.clampNotices,
          "pedestalFloorGap",
          suspended && floorGap !== active.floorGap
            ? `Отступ от пола ограничен: максимум ${floorGap} мм (${active.rows.length} секций)`
            : null,
        ),
      };
    }),
  setPedestalFloorGap: (value) =>
    set((state) => {
      const active = getActive(state);
      const rowCount = active?.rows.length ?? 2;
      const maxGap = getPedestalFloorGapMax(rowCount);
      const floorGap = clampStep(value, {
        min: LIMITS.pedestalFloorGap.min,
        max: maxGap,
        step: LIMITS.pedestalFloorGap.step,
      });
      const patch = updateActive(state, (item) => {
        if (item.floorGap === floorGap) return item;
        const total = getRowsAreaHeight(item.suspended, floorGap);
        return {
          ...item,
          floorGap,
          rows: normalizeRows(item.rows, total),
        };
      });
      const next =
        Object.keys(patch).length > 0 ? finish(state, patch) : {};
      const stepped = roundToStep(value, LIMITS.pedestalFloorGap.step);
      const notice =
        maxGap < LIMITS.pedestalFloorGap.max && stepped > maxGap
          ? `Отступ от пола ограничен: максимум ${maxGap} мм (${rowCount} секций)`
          : pedestalFloorGapNotice(value, floorGap);
      return {
        ...next,
        clampNotices: updateNotice(
          state.clampNotices,
          "pedestalFloorGap",
          notice,
        ),
      };
    }),
  setPedestalRowKind: (index, kind) =>
    set((state) =>
      updateActiveRows(state, (item) =>
        setRowKind(item.rows, index, kind),
      ),
    ),
  setPedestalRowHeight: (index, height) =>
    set((state) =>
      updateActiveRows(state, (item) =>
        setRowHeight(
          item.rows,
          index,
          height,
          getRowsAreaHeight(item.suspended, item.floorGap),
        ),
      ),
    ),
  addPedestalRow: () =>
    set((state) =>
      updateActiveRows(state, (item) =>
        addRow(
          item.rows,
          getRowsAreaHeight(item.suspended, item.floorGap),
        ),
      ),
    ),
  removePedestalRow: (index) =>
    set((state) =>
      updateActiveRows(state, (item) =>
        removeRow(
          item.rows,
          index,
          getRowsAreaHeight(item.suspended, item.floorGap),
        ),
      ),
    ),
  setSnapshot: (snapshot) =>
    set(() => {
      const corners = Array.from(new Set(snapshot.corners));
      const limit = getPedestalLimit(snapshot.wings);
      const allPedestals = snapshot.pedestals.map((data) => {
        const suspended = data.suspended;
        const rows = normalizeRows(
          data.rows,
          getRowsAreaHeight(suspended, data.floorGap),
        );

        return {
          ...data,
          id: newPedestalId(),
          suspended,
          rows,
          legsMode: suspended ? ("keep" as const) : data.legsMode,
        };
      });
      const kept = allPedestals.slice(0, limit);
      const parked = allPedestals.slice(limit).reverse();
      const scene: PedestalScene = {
        spec: {
          width: snapshot.width,
          depth: snapshot.depth,
          left: snapshot.wings.left
            ? {
                width: snapshot.wingWidthLeft,
                depth: snapshot.wingDepthLeft,
              }
            : null,
          right: snapshot.wings.right
            ? {
                width: snapshot.wingWidthRight,
                depth: snapshot.wingDepthRight,
              }
            : null,
        },
        corners: snapshot.rounding ? corners : [],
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
        pedestals: kept,
      };
      const pedestals = resolvePedestalList(scene, kept);

      return {
        ...snapshot,
        corners,
        pedestalFacadeMaterial:
          pedestals.length > 0 ? snapshot.pedestalFacadeMaterial : null,
        pedestals,
        activePedestalId: pedestals[0]?.id ?? null,
        parkedPedestals: parked,
        lastRemovedPedestal: null,
        clampNotices: [],
      };
    }),
}));

function movePedestalIn(
  state: DeskState,
  id: number,
  x: number,
  z: number,
): Partial<DeskState> {
  const target = state.pedestals.find((item) => item.id === id);
  if (!target) return {};

  const scene = getScene(state);
  const moved = snapPedestal(scene, {
    ...target,
    x: roundPosition(x),
    z: roundPosition(z),
  });

  return {
    pedestals: state.pedestals.map((item) =>
      item.id === id ? moved : item,
    ),
  };
}
