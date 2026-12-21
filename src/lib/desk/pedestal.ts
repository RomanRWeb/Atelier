import {
  PEDESTAL_DIMS,
  type PedestalFacing,
  type PedestalInstance,
  type SupportId,
} from "./options";
export type { PedestalFacing } from "./options";
import type { CornerId } from "./corners";
import {
  buildDeskOutline,
  type OutlineInput,
  type Point,
} from "./outline";
import {
  LEG_SIZE,
  getDeskBackPanelBox,
  getDeskLegPositions,
  getDeskPanelBoxes,
  getDeskWingPanelBox,
} from "./geometry";
import { getTotalDepth, type DeskSpec } from "./wings";

export type PedestalPreset = "left" | "center" | "right";

export type PedestalPlacement = {
  x: number;
  z: number;
  width: number;
  depth: number;
};

export type PedestalScene = {
  spec: DeskSpec;
  corners: CornerId[];
  outerRadiusMm: number;
  innerRadiusMm: number;
  support: SupportId;
  wingPanelLeft: boolean;
  wingPanelRight: boolean;
  backPanel?: {
    heightMm: number;
    offsetMm: number;
  } | null;
  pedestals: PedestalInstance[];
};

export type PedestalValidity =
  | { valid: true; facing: PedestalFacing }
  | { valid: false; facing: PedestalFacing; reason: PedestalReason };

export type PedestalReason =
  | "outside"
  | "legs"
  | "panels"
  | "wing-panels"
  | "too-few-legs"
  | "front-blocked"
  | "pedestals"
  | "back-panel";

export const LEG_MERGE_GAP = 100;
export const PANEL_ATTACH_GAP = 50;
const MIN_REMAINING_LEGS = 2;

type Rect = {
  cx: number;
  cz: number;
  halfW: number;
  halfD: number;
};

function outlineInput(scene: PedestalScene): OutlineInput {
  return {
    widthMm: scene.spec.width,
    depthMm: scene.spec.depth,
    leftWing: scene.spec.left
      ? {
          widthMm: scene.spec.left.width,
          depthMm: scene.spec.left.depth,
        }
      : null,
    rightWing: scene.spec.right
      ? {
          widthMm: scene.spec.right.width,
          depthMm: scene.spec.right.depth,
        }
      : null,
    corners: [],
    outerRadiusMm: 0,
    innerRadiusMm: 0,
  };
}

function sampleArc(
  center: Point,
  radius: number,
  startAngle: number,
  endAngle: number,
  clockwise: boolean,
  steps = 16,
): Point[] {
  let delta = endAngle - startAngle;

  if (clockwise) {
    while (delta > 0) delta -= Math.PI * 2;
  } else {
    while (delta < 0) delta += Math.PI * 2;
  }

  return Array.from({ length: steps }, (_, index) => {
    const angle = startAngle + (delta * (index + 1)) / steps;
    return [
      center[0] + radius * Math.cos(angle),
      center[1] + radius * Math.sin(angle),
    ];
  });
}

/** Outline sampled to a polygon in millimetres, world axes: x right, z front. */
export function getTopPolygonMm(scene: PedestalScene): Point[] {
  const outline = buildDeskOutline({
    ...outlineInput(scene),
    corners: scene.corners,
    outerRadiusMm: scene.outerRadiusMm,
    innerRadiusMm: scene.innerRadiusMm,
  });

  const points: Point[] = [[outline.start[0] * 1000, -outline.start[1] * 1000]];

  for (const segment of outline.segments) {
    if (segment.type === "line") {
      points.push([segment.to[0] * 1000, -segment.to[1] * 1000]);
    } else {
      for (const point of sampleArc(
        segment.center,
        segment.radius,
        segment.startAngle,
        segment.endAngle,
        segment.clockwise,
      )) {
        points.push([point[0] * 1000, -point[1] * 1000]);
      }
    }
  }

  return points;
}

type DeskTopRect = {
  x1: number;
  x2: number;
  z1: number;
  z2: number;
};

/**
 * The L/П/rect top can be split into a full-width base rectangle and one
 * back-to-front strip per wing. Any axis-aligned footprint inside the top
 * fits into one of those rectangles, which makes clamping cheap.
 */
function getTopComponentRects(spec: DeskSpec): DeskTopRect[] {
  const halfW = spec.width / 2;
  const total = getTotalDepth(spec);
  const back = -total / 2;
  const baseFront = back + spec.depth;
  const rects: DeskTopRect[] = [
    { x1: -halfW, x2: halfW, z1: back, z2: baseFront },
  ];

  if (spec.left) {
    rects.push({
      x1: -halfW,
      x2: -halfW + spec.left.width,
      z1: back,
      z2: baseFront + spec.left.depth,
    });
  }
  if (spec.right) {
    rects.push({
      x1: halfW - spec.right.width,
      x2: halfW,
      z1: back,
      z2: baseFront + spec.right.depth,
    });
  }

  return rects;
}

type ClampFootprint = { halfW: number; halfD: number };

type ClampTopContext = {
  key: string;
  polygon: Point[];
  components: DeskTopRect[];
};

let clampTopCache: ClampTopContext | null = null;

function getClampTopContext(scene: PedestalScene): ClampTopContext {
  const spec = scene.spec;
  const key = [
    spec.width,
    spec.depth,
    spec.left?.width ?? 0,
    spec.left?.depth ?? 0,
    spec.right?.width ?? 0,
    spec.right?.depth ?? 0,
    scene.corners.join(","),
    scene.outerRadiusMm,
    scene.innerRadiusMm,
  ].join(":");

  if (clampTopCache?.key === key) return clampTopCache;

  clampTopCache = {
    key,
    polygon: getTopPolygonMm(scene),
    components: getTopComponentRects(spec),
  };
  return clampTopCache;
}

function footprintForFacing(
  pedestal: PedestalInstance,
  facing: PedestalFacing,
): ClampFootprint {
  const sideways = facing === "left" || facing === "right";
  return {
    halfW: (sideways ? pedestal.depth : pedestal.width) / 2,
    halfD: (sideways ? pedestal.width : pedestal.depth) / 2,
  };
}

/**
 * Ring search is capped at 160 mm around the clamped component point: a
 * rounded corner can push the nearest valid 10 mm grid point further in by
 * at most the corner radius (≤ 150 mm).
 */
const CLAMP_GRID_OFFSETS: Array<{ dx: number; dz: number; distance: number }> =
  [];
for (let dx = -16; dx <= 16; dx += 1) {
  for (let dz = -16; dz <= 16; dz += 1) {
    CLAMP_GRID_OFFSETS.push({
      dx,
      dz,
      distance: Math.hypot(dx, dz),
    });
  }
}
CLAMP_GRID_OFFSETS.sort(
  (a, b) => a.distance - b.distance || Math.abs(a.dx) - Math.abs(b.dx),
);

function rectInsidePolygon(
  polygon: Point[],
  footprint: ClampFootprint,
  x: number,
  z: number,
): boolean {
  const edge = PEDESTAL_DIMS.edgeMarginMm;
  const hw = footprint.halfW + edge;
  const hd = footprint.halfD + edge;

  return (
    pointInPolygon(x - hw, z - hd, polygon) &&
    pointInPolygon(x, z - hd, polygon) &&
    pointInPolygon(x + hw, z - hd, polygon) &&
    pointInPolygon(x + hw, z, polygon) &&
    pointInPolygon(x + hw, z + hd, polygon) &&
    pointInPolygon(x, z + hd, polygon) &&
    pointInPolygon(x - hw, z + hd, polygon) &&
    pointInPolygon(x - hw, z, polygon) &&
    pointInPolygon(x, z, polygon)
  );
}

function insideTopWithFacing(
  polygon: Point[],
  pedestal: PedestalInstance,
  facing: PedestalFacing,
  x: number,
  z: number,
): boolean {
  return rectInsidePolygon(
    polygon,
    footprintForFacing(pedestal, facing),
    x,
    z,
  );
}

function clampInsideComponent(
  polygon: Point[],
  footprint: ClampFootprint,
  component: DeskTopRect,
  targetX: number,
  targetZ: number,
): { x: number; z: number } | null {
  const edge = PEDESTAL_DIMS.edgeMarginMm;
  const minX = Math.ceil((component.x1 + footprint.halfW + edge) / 10) * 10;
  const maxX =
    Math.floor((component.x2 - footprint.halfW - edge) / 10) * 10;
  const minZ = Math.ceil((component.z1 + footprint.halfD + edge) / 10) * 10;
  const maxZ =
    Math.floor((component.z2 - footprint.halfD - edge) / 10) * 10;

  if (minX > maxX || minZ > maxZ) return null;

  const clampedX = Math.min(maxX, Math.max(minX, targetX)) + 0;
  const clampedZ = Math.min(maxZ, Math.max(minZ, targetZ)) + 0;

  if (rectInsidePolygon(polygon, footprint, clampedX, clampedZ)) {
    return { x: clampedX, z: clampedZ };
  }

  for (const offset of CLAMP_GRID_OFFSETS) {
    const x = clampedX + offset.dx * 10;
    const z = clampedZ + offset.dz * 10;
    if (x < minX || x > maxX || z < minZ || z > maxZ) continue;
    if (rectInsidePolygon(polygon, footprint, x, z)) {
      return { x: x + 0, z: z + 0 };
    }
  }

  return null;
}

function clampForFootprint(
  context: ClampTopContext,
  footprint: ClampFootprint,
  targetX: number,
  targetZ: number,
): { x: number; z: number } | null {
  if (rectInsidePolygon(context.polygon, footprint, targetX, targetZ)) {
    return { x: targetX, z: targetZ };
  }

  let best: { x: number; z: number; distance: number } | null = null;

  for (const component of context.components) {
    const candidate = clampInsideComponent(
      context.polygon,
      footprint,
      component,
      targetX,
      targetZ,
    );
    if (!candidate) continue;

    const distance = Math.hypot(
      candidate.x - targetX,
      candidate.z - targetZ,
    );
    if (!best || distance < best.distance) {
      best = { ...candidate, distance };
    }
  }

  return best ? { x: best.x, z: best.z } : null;
}

function fallbackClampCenter(context: ClampTopContext): { x: number; z: number } {
  const baseRect = context.components[0];
  return {
    x: Math.round((baseRect.x1 + baseRect.x2) / 20) * 10 + 0,
    z: Math.round((baseRect.z1 + baseRect.z2) / 20) * 10 + 0,
  };
}

export function isPedestalCenterInsideTop(
  scene: PedestalScene,
  base: PedestalInstance,
  x: number,
  z: number,
): boolean {
  const facing =
    base.facing ?? getPedestalFacing(scene.spec, x, z, null);
  return insideTopWithFacing(
    getClampTopContext(scene).polygon,
    base,
    facing,
    x,
    z,
  );
}

/**
 * Clamps the pedestal centre to the area where its footprint stays inside
 * the tabletop outline (with the edge margin), keeping the 10 mm grid.
 * With automatic facing both footprint orientations are tried and the
 * nearest candidate that is valid under its actual auto-facing is picked.
 */
export function clampPedestalCenterToTop(
  scene: PedestalScene,
  base: PedestalInstance,
  x: number,
  z: number,
): { x: number; z: number } {
  const targetX = Math.round(x / 10) * 10 + 0;
  const targetZ = Math.round(z / 10) * 10 + 0;
  const context = getClampTopContext(scene);

  if (base.facing !== null) {
    const footprint = footprintForFacing(base, base.facing);
    return (
      clampForFootprint(context, footprint, targetX, targetZ) ??
      fallbackClampCenter(context)
    );
  }

  const targetFacing = getPedestalFacing(
    scene.spec,
    targetX,
    targetZ,
    null,
  );
  const targetFootprint = footprintForFacing(base, targetFacing);
  if (
    rectInsidePolygon(
      context.polygon,
      targetFootprint,
      targetX,
      targetZ,
    )
  ) {
    return { x: targetX, z: targetZ };
  }

  const orientations: ClampFootprint[] = [
    footprintForFacing(base, "front"),
    footprintForFacing(base, "left"),
  ];
  let best: { x: number; z: number; distance: number } | null = null;

  for (const footprint of orientations) {
    const candidate = clampForFootprint(
      context,
      footprint,
      targetX,
      targetZ,
    );
    if (!candidate) continue;

    const actualFacing = getPedestalFacing(
      scene.spec,
      candidate.x,
      candidate.z,
      null,
    );
    const actualFootprint = footprintForFacing(base, actualFacing);
    if (
      !rectInsidePolygon(
        context.polygon,
        actualFootprint,
        candidate.x,
        candidate.z,
      )
    ) {
      continue;
    }

    const distance = Math.hypot(
      candidate.x - targetX,
      candidate.z - targetZ,
    );
    if (!best || distance < best.distance) {
      best = { ...candidate, distance };
    }
  }

  return best
    ? { x: best.x, z: best.z }
    : fallbackClampCenter(context);
}

function pointInPolygon(x: number, y: number, polygon: Point[]): boolean {
  let inside = false;

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];

    const crosses =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;

    if (crosses) inside = !inside;
  }

  return inside;
}

function rectSamples(rect: Rect, margin: number): Point[] {
  const hw = rect.halfW + margin;
  const hd = rect.halfD + margin;
  const { cx, cz } = rect;

  return [
    [cx - hw, cz - hd],
    [cx, cz - hd],
    [cx + hw, cz - hd],
    [cx + hw, cz],
    [cx + hw, cz + hd],
    [cx, cz + hd],
    [cx - hw, cz + hd],
    [cx - hw, cz],
    [cx, cz],
  ];
}

function rectsOverlap(a: Rect, b: Rect, gap = 1): boolean {
  return (
    Math.abs(a.cx - b.cx) < a.halfW + b.halfW + gap &&
    Math.abs(a.cz - b.cz) < a.halfD + b.halfD + gap
  );
}

function rectDistance(a: Rect, b: Rect): number {
  const dx = Math.max(0, Math.abs(a.cx - b.cx) - (a.halfW + b.halfW));
  const dz = Math.max(0, Math.abs(a.cz - b.cz) - (a.halfD + b.halfD));

  return Math.hypot(dx, dz);
}

type PanelInfo = {
  side: "left" | "right";
  innerFace: number;
  zMin: number;
  zMax: number;
};

function getSidePanels(scene: PedestalScene): PanelInfo[] {
  const boxes = getDeskPanelBoxes({
    ...scene.spec,
    corners: scene.corners,
    outerRadiusMm: scene.outerRadiusMm,
  });

  return boxes.map((box) => {
    const side = box.position[0] >= 0 ? "right" : "left";
    const cx = box.position[0] * 1000;
    const halfT = box.size[0] * 500;
    const cz = box.position[2] * 1000;
    const halfD = box.size[2] * 500;

    return {
      side,
      innerFace: side === "right" ? cx - halfT : cx + halfT,
      zMin: cz - halfD,
      zMax: cz + halfD,
    };
  });
}

function getPanelGap(rect: Rect, panel: PanelInfo): number {
  const wall =
    panel.side === "right" ? rect.cx + rect.halfW : rect.cx - rect.halfW;

  return panel.side === "right"
    ? panel.innerFace - wall
    : wall - panel.innerFace;
}

function isWallCovered(rect: Rect, panel: PanelInfo): boolean {
  return (
    rect.cz - rect.halfD >= panel.zMin - 0.5 &&
    rect.cz + rect.halfD <= panel.zMax + 0.5
  );
}

function normalizePedestal(pedestal: PedestalInstance): PedestalInstance {
  if (!pedestal.suspended || pedestal.legsMode === "keep") return pedestal;
  return { ...pedestal, legsMode: "keep" };
}

/**
 * In panel-merge mode the pedestal magnetically snaps to the nearest side
 * panel when its wall is within 50 mm of the panel's inner face.
 */
export function snapPedestal(
  scene: PedestalScene,
  pedestal: PedestalInstance,
): PedestalInstance {
  if (scene.support !== "panel" || pedestal.panelMode !== "merge") {
    return pedestal;
  }

  const panels = getSidePanels(scene);
  let current = pedestal;

  for (let pass = 0; pass < 2; pass += 1) {
    const { rect } = getPedestalRect(scene.spec, current, current.facing);
    let best: { gap: number; targetX: number } | null = null;

    for (const panel of panels) {
      if (!isWallCovered(rect, panel)) continue;
      const gap = getPanelGap(rect, panel);
      if (Math.abs(gap) >= PANEL_ATTACH_GAP) continue;

      const rawTargetX =
        panel.side === "right"
          ? panel.innerFace - rect.halfW
          : panel.innerFace + rect.halfW;
      // Keep snapped pedestal centres on the 10 mm URL grid; the remaining
      // ≤ 5 mm gap is treated as attached in getAttachedPanelSideForRect.
      const targetX =
        panel.side === "right"
          ? Math.floor(rawTargetX / 10) * 10 + 0
          : Math.ceil(rawTargetX / 10) * 10 + 0;

      if (!best || Math.abs(gap) < best.gap) {
        best = { gap: Math.abs(gap), targetX };
      }
    }

    if (!best || best.targetX === current.x) return current;
    current = { ...current, x: best.targetX };
  }

  return current;
}

/** Returns a copy of the scene where one pedestal is replaced or appended. */
export function withPedestal(
  scene: PedestalScene,
  pedestal: PedestalInstance,
): PedestalScene {
  const exists = scene.pedestals.some((item) => item.id === pedestal.id);
  return {
    ...scene,
    pedestals: exists
      ? scene.pedestals.map((item) =>
          item.id === pedestal.id ? pedestal : item,
        )
      : [...scene.pedestals, pedestal],
  };
}

function getAttachedPanelSideForRect(
  scene: PedestalScene,
  pedestal: PedestalInstance,
  rect: Rect,
): "left" | "right" | null {
  if (scene.support !== "panel" || pedestal.panelMode !== "merge") return null;

  for (const panel of getSidePanels(scene)) {
    if (!isWallCovered(rect, panel)) continue;
    if (Math.abs(getPanelGap(rect, panel)) <= 5) return panel.side;
  }

  return null;
}

/** Which side panel the pedestal is glued to in panel-merge mode. */
export function getAttachedPedestalSide(
  scene: PedestalScene,
  pedestal: PedestalInstance,
): "left" | "right" | null {
  if (scene.support !== "panel" || pedestal.panelMode !== "merge") return null;

  const snapped = snapPedestal(scene, pedestal);
  const { rect } = getPedestalRect(scene.spec, snapped, snapped.facing);

  return getAttachedPanelSideForRect(scene, snapped, rect);
}

function getLegRects(
  scene: PedestalScene,
): Array<{ rect: Rect; pos: [number, number] }> {
  const half = (LEG_SIZE * 1000) / 2;

  return getDeskLegPositions(scene.spec).map(([x, z]) => ({
    pos: [x, z],
    rect: { cx: x * 1000, cz: z * 1000, halfW: half, halfD: half },
  }));
}

function getRectForPedestal(
  scene: PedestalScene,
  pedestal: PedestalInstance,
): { rect: Rect; facing: PedestalFacing; pedestal: PedestalInstance } {
  const normalized = normalizePedestal(pedestal);
  const snapped = snapPedestal(scene, normalized);
  const { rect, facing } = getPedestalRect(
    scene.spec,
    snapped,
    snapped.facing,
  );

  return { rect, facing, pedestal: snapped };
}

function getActiveLegRects(scene: PedestalScene): Array<{ rect: Rect; pos: [number, number] }> {
  const legs = getLegRects(scene);
  if (scene.support !== "legs" || scene.pedestals.length === 0) return legs;

  const removers = scene.pedestals
    .map(normalizePedestal)
    .filter((pedestal) => pedestal.legsMode === "merge");

  if (removers.length === 0) return legs;

  const removerRects = removers.map(
    (pedestal) => getRectForPedestal(scene, pedestal).rect,
  );

  return legs.filter(
    (leg) =>
      !removerRects.some(
        (rect) => rectDistance(rect, leg.rect) < LEG_MERGE_GAP,
      ),
  );
}

/** Legs that remain after every merging pedestal takes its 100 mm zone. */
export function getActiveLegPositions(
  scene: PedestalScene,
): Array<[number, number]> {
  return getActiveLegRects(scene).map((leg) => leg.pos);
}

type PanelObstacleKind = "panels" | "wing-panels" | "back-panel";

function getPanelObstacles(
  scene: PedestalScene,
  attachedPanel: "left" | "right" | null = null,
): Array<{ rect: Rect; kind: PanelObstacleKind }> {
  const obstacles: Array<{ rect: Rect; kind: PanelObstacleKind }> = [];

  const boxes = getDeskPanelBoxes({
    ...scene.spec,
    corners: scene.corners,
    outerRadiusMm: scene.outerRadiusMm,
  });

  for (const box of boxes) {
    const side = box.position[0] >= 0 ? "right" : "left";
    if (attachedPanel === side) continue;

    obstacles.push({
      rect: {
        cx: box.position[0] * 1000,
        cz: box.position[2] * 1000,
        halfW: (box.size[0] * 1000) / 2,
        halfD: (box.size[2] * 1000) / 2,
      },
      kind: "panels",
    });
  }

  for (const side of ["left", "right"] as const) {
    const enabled = side === "left" ? scene.wingPanelLeft : scene.wingPanelRight;
    if (!enabled || !scene.spec[side]) continue;

    const box = getDeskWingPanelBox(
      {
        ...scene.spec,
        corners: scene.corners,
        outerRadiusMm: scene.outerRadiusMm,
      },
      side,
    );
    if (!box) continue;

    obstacles.push({
      rect: {
        cx: box.position[0] * 1000,
        cz: box.position[2] * 1000,
        halfW: (box.size[0] * 1000) / 2,
        halfD: (box.size[2] * 1000) / 2,
      },
      kind: "wing-panels",
    });
  }

  if (scene.backPanel) {
    const box = getDeskBackPanelBox(
      {
        ...scene.spec,
        corners: scene.corners,
        outerRadiusMm: scene.outerRadiusMm,
      },
      scene.backPanel,
    );
    if (box) {
      obstacles.push({
        rect: {
          cx: box.position[0] * 1000,
          cz: box.position[2] * 1000,
          halfW: (box.size[0] * 1000) / 2,
          halfD: (box.size[2] * 1000) / 2,
        },
        kind: "back-panel",
      });
    }
  }

  return obstacles;
}

/**
 * Drawers face the user: forward under the base, inward into the niche when
 * the pedestal sits under a wing of an L or П desk.
 */
export function getPedestalFacing(
  spec: DeskSpec,
  x: number,
  z: number,
  override: PedestalFacing | null = null,
): PedestalFacing {
  if (override) return override;

  const total = getTotalDepth(spec);
  const mainFrontZ = spec.depth - total / 2;
  const halfW = spec.width / 2;

  if (z <= mainFrontZ) return "front";

  if (spec.right && x > halfW - spec.right.width) return "left";
  if (spec.left && x < -halfW + spec.left.width) return "right";

  return "front";
}

export function getPedestalFacingLabel(facing: PedestalFacing): string {
  if (facing === "left") return "фасады влево, в нишу";
  if (facing === "right") return "фасады вправо, в нишу";
  if (facing === "back") return "фасады назад";
  return "фасады вперёд";
}

export function getPedestalRect(
  spec: DeskSpec,
  placement: PedestalPlacement,
  facingOverride: PedestalFacing | null = null,
): { rect: Rect; facing: PedestalFacing } {
  const facing = getPedestalFacing(
    spec,
    placement.x,
    placement.z,
    facingOverride,
  );
  const sideways = facing === "left" || facing === "right";

  return {
    facing,
    rect: {
      cx: placement.x,
      cz: placement.z,
      halfW: (sideways ? placement.depth : placement.width) / 2,
      halfD: (sideways ? placement.width : placement.depth) / 2,
    },
  };
}

/** The space in front of the facades that has to stay clear for opening. */
export function getPedestalFrontZoneRect(
  spec: DeskSpec,
  placement: PedestalPlacement,
  facingOverride: PedestalFacing | null = null,
): Rect {
  const { rect, facing } = getPedestalRect(spec, placement, facingOverride);
  const shift = placement.depth;
  const dx =
    facing === "right" ? shift : facing === "left" ? -shift : 0;
  const dz =
    facing === "front" ? shift : facing === "back" ? -shift : 0;

  return {
    cx: rect.cx + dx,
    cz: rect.cz + dz,
    halfW: rect.halfW,
    halfD: rect.halfD,
  };
}

export function validatePedestal(
  scene: PedestalScene,
  rawCandidate: PedestalInstance,
): PedestalValidity {
  const candidate = normalizePedestal(snapPedestal(scene, rawCandidate));
  const { rect, facing } = getPedestalRect(
    scene.spec,
    candidate,
    candidate.facing,
  );
  const effectiveScene: PedestalScene = {
    ...scene,
    pedestals: withPedestal(scene, candidate).pedestals.map((item) =>
      item.id === candidate.id ? candidate : normalizePedestal(item),
    ),
  };
  const others = effectiveScene.pedestals.filter(
    (item) => item.id !== candidate.id,
  );
  const polygon = getTopPolygonMm(scene);

  const inside = rectSamples(rect, PEDESTAL_DIMS.edgeMarginMm).every(
    ([x, z]) => pointInPolygon(x, z, polygon),
  );

  if (!inside) return { valid: false, facing, reason: "outside" };

  const frontZone = getPedestalFrontZoneRect(
    scene.spec,
    candidate,
    candidate.facing,
  );

  if (scene.support === "legs") {
    const remaining = getActiveLegRects(effectiveScene);
    const hasMerge = effectiveScene.pedestals.some(
      (item) => item.legsMode === "merge",
    );

    if (hasMerge && remaining.length < MIN_REMAINING_LEGS) {
      return { valid: false, facing, reason: "too-few-legs" };
    }

    for (const leg of remaining) {
      if (rectsOverlap(rect, leg.rect)) {
        return { valid: false, facing, reason: "legs" };
      }
    }

    const otherRects = others.map((item) => getRectForPedestal(scene, item));

    for (const other of otherRects) {
      if (rectsOverlap(rect, other.rect, 0)) {
        return { valid: false, facing, reason: "pedestals" };
      }
    }

    for (const leg of remaining) {
      if (rectsOverlap(frontZone, leg.rect, 0)) {
        return { valid: false, facing, reason: "front-blocked" };
      }
    }

    for (const other of otherRects) {
      if (rectsOverlap(frontZone, other.rect, 0)) {
        return { valid: false, facing, reason: "front-blocked" };
      }

      const otherZone = getPedestalFrontZoneRect(
        scene.spec,
        other.pedestal,
        other.pedestal.facing,
      );
      if (rectsOverlap(otherZone, rect, 0)) {
        return { valid: false, facing, reason: "front-blocked" };
      }
    }

    return { valid: true, facing };
  }

  const attachedPanel = getAttachedPanelSideForRect(
    scene,
    candidate,
    rect,
  );

  for (const obstacle of getPanelObstacles(scene, attachedPanel)) {
    if (rectsOverlap(rect, obstacle.rect)) {
      return { valid: false, facing, reason: obstacle.kind };
    }
  }

  const otherRects = others.map((item) => getRectForPedestal(scene, item));

  for (const other of otherRects) {
    if (rectsOverlap(rect, other.rect, 0)) {
      return { valid: false, facing, reason: "pedestals" };
    }
  }

  for (const obstacle of getPanelObstacles(scene)) {
    if (rectsOverlap(frontZone, obstacle.rect, 0)) {
      return { valid: false, facing, reason: "front-blocked" };
    }
  }

  for (const other of otherRects) {
    if (rectsOverlap(frontZone, other.rect, 0)) {
      return { valid: false, facing, reason: "front-blocked" };
    }

    const otherZone = getPedestalFrontZoneRect(
      scene.spec,
      other.pedestal,
      other.pedestal.facing,
    );
    if (rectsOverlap(otherZone, rect, 0)) {
      return { valid: false, facing, reason: "front-blocked" };
    }
  }

  return { valid: true, facing };
}

export function getPedestalReasonText(reason: PedestalReason): string {
  switch (reason) {
    case "outside":
      return "Тумба выходит за край столешницы или заходит в нишу";
    case "legs":
      return "Тумба пересекает ножку — сдвиньте её или выберите боковины";
    case "panels":
      return "Тумба пересекает боковину";
    case "wing-panels":
      return "Тумба пересекает панель крыла";
    case "too-few-legs":
      return "Тумба уберёт слишком много ножек — должно остаться минимум две";
    case "front-blocked":
      return "Перед фасадами тумбы нужно свободное место глубиной с тумбу";
    case "pedestals":
      return "Тумбы пересекаются — раздвиньте их";
    case "back-panel":
      return "Тумба пересекает задник";
  }
}

/**
 * Tries to place the pedestal in the main body: at the right side, in the
 * centre and at the left side. Returns null when nothing fits.
 */
function getPresetRawX(
  scene: PedestalScene,
  dims: { width: number; depth: number },
  preset: PedestalPreset,
): number {
  const edge = Math.max(40, PEDESTAL_DIMS.edgeMarginMm);
  const halfW = scene.spec.width / 2;

  if (preset === "right") return halfW - edge - dims.width / 2;
  if (preset === "left") return -halfW + edge + dims.width / 2;
  return 0;
}

function buildPresetCandidate(
  scene: PedestalScene,
  base: PedestalInstance,
  preset: PedestalPreset,
): PedestalInstance | null {
  const total = getTotalDepth(scene.spec);
  const mainFrontZ = scene.spec.depth - total / 2;
  const backZ = -total / 2;
  const z = Math.round((mainFrontZ + backZ) / 2 / 10) * 10;
  const rawX = getPresetRawX(scene, base, preset);
  // Snap sideways presets towards the centre so a rounded coordinate never
  // pushes the pedestal outwards into a side panel or the top edge.
  const snappedX =
    rawX > 0
      ? Math.floor(rawX / 10) * 10
      : rawX < 0
        ? Math.ceil(rawX / 10) * 10
        : 0;
  const candidate = snapPedestal(scene, { ...base, x: snappedX, z });

  return validatePedestal(scene, candidate).valid ? candidate : null;
}

/** Strict check for a single preset button; no fallback to another side. */
export function findPresetPlacement(
  scene: PedestalScene,
  base: PedestalInstance,
  preset: PedestalPreset,
): { x: number; z: number } | null {
  const candidate = buildPresetCandidate(scene, base, preset);
  return candidate ? { x: candidate.x, z: candidate.z } : null;
}

export function findPedestalPosition(
  scene: PedestalScene,
  base: PedestalInstance,
  preset: PedestalPreset,
): { x: number; z: number } | null {
  const order: PedestalPreset[] =
    preset === "right"
      ? ["right", "center", "left"]
      : preset === "left"
        ? ["left", "center", "right"]
        : ["center", "right", "left"];

  for (const candidatePreset of order) {
    const candidate = buildPresetCandidate(scene, base, candidatePreset);
    if (candidate) return { x: candidate.x, z: candidate.z };
  }

  return null;
}

function isValidAt(
  scene: PedestalScene,
  base: PedestalInstance,
  x: number,
  z: number,
): { x: number; z: number } | null {
  const candidate = snapPedestal(scene, { ...base, x, z });
  return validatePedestal(scene, candidate).valid
    ? { x: candidate.x, z: candidate.z }
    : null;
}

/**
 * Finds any free valid spot for the pedestal: first the base presets, then
 * neighbours of existing pedestals, wing centres and finally a coarse grid.
 */
export function findFreePosition(
  scene: PedestalScene,
  base: PedestalInstance,
  preferred: PedestalPreset = "right",
): { x: number; z: number } | null {
  const preset = findPedestalPosition(scene, base, preferred);
  if (preset) return preset;

  const others = scene.pedestals.filter((item) => item.id !== base.id);

  for (const other of others) {
    const offset =
      Math.ceil((other.width + base.width) / 2 / 10) * 10;
    for (const x of [other.x + offset, other.x - offset]) {
      const found = isValidAt(scene, base, x, other.z);
      if (found) return found;
    }
  }

  const total = getTotalDepth(scene.spec);
  const halfW = scene.spec.width / 2;
  const mainFrontZ = scene.spec.depth - total / 2;
  const wingZ = Math.round(((mainFrontZ + total / 2) / 2) / 10) * 10;

  for (const side of ["right", "left"] as const) {
    const wing = scene.spec[side];
    if (!wing) continue;

    const x = Math.round(
      ((side === "right" ? halfW - wing.width / 2 : -halfW + wing.width / 2) /
        10) *
        10,
    );
    const found = isValidAt(scene, base, x, wingZ);
    if (found) return found;
  }

  const edge = PEDESTAL_DIMS.edgeMarginMm;
  const xMin = -halfW + edge + base.width / 2;
  const xMax = halfW - edge - base.width / 2;
  const zMin = -total / 2 + edge + base.depth / 2;
  const zMax = total / 2 - edge - base.depth / 2;

  if (xMin <= xMax && zMin <= zMax) {
    const xs: number[] = [];
    const zs: number[] = [];
    for (let x = Math.ceil(xMin / 50) * 50; x <= xMax; x += 50) xs.push(x);
    for (let z = Math.ceil(zMin / 50) * 50; z <= zMax; z += 50) zs.push(z);

    const targetX =
      preferred === "left"
        ? -halfW + edge + base.width / 2
        : preferred === "center"
          ? 0
          : halfW - edge - base.width / 2;
    const targetZ = Math.round(((mainFrontZ - total / 2) / 2) / 10) * 10;

    xs.sort((a, b) => Math.abs(a - targetX) - Math.abs(b - targetX));
    zs.sort((a, b) => Math.abs(a - targetZ) - Math.abs(b - targetZ));

    for (const z of zs) {
      for (const x of xs) {
        const found = isValidAt(scene, base, x, z);
        if (found) return found;
      }
    }
  }

  return null;
}

/** Keeps a valid position if possible, otherwise moves to a free spot. */
export function resolvePedestalPosition(
  scene: PedestalScene,
  base: PedestalInstance,
): PedestalInstance {
  const snapped = normalizePedestal(snapPedestal(scene, base));
  if (validatePedestal(scene, snapped).valid) return snapped;

  const fallback = findFreePosition(scene, snapped, "right");
  return fallback ? { ...snapped, ...fallback } : snapped;
}

export function resolvePedestalList(
  scene: PedestalScene,
  pedestals: PedestalInstance[],
): PedestalInstance[] {
  let list = pedestals;

  for (let pass = 0; pass < 2; pass += 1) {
    let changed = false;

    for (let index = 0; index < list.length; index += 1) {
      const current = list[index];
      const workingScene = { ...scene, pedestals: list };
      const resolved = resolvePedestalPosition(workingScene, current);

      if (
        resolved.x !== current.x ||
        resolved.z !== current.z ||
        resolved.legsMode !== current.legsMode
      ) {
        list = list.map((item, itemIndex) =>
          itemIndex === index ? resolved : item,
        );
        changed = true;
      }
    }

    if (!changed) break;
  }

  return list;
}
