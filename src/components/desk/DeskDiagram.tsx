import {
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import type { CornerId } from "@/lib/desk/corners";
import { getCornerLabel } from "@/lib/desk/corners";
import { getDepthMax, getWidthMin, getWingDepthMax, getWingWidthMax } from "@/lib/desk/constraints";
import {
  getDimensionHandleFactor,
  getDimensionKeyDirection,
  getSteppedDimensionValue,
  resolveDimensionDrag,
  type DimensionBounds,
  type DimensionHandleKind,
} from "@/lib/desk/dimensionDrag";
import {
  LEG_SIZE,
  getDeskBackPanelBox,
  getDeskPanelBoxes,
  getDeskWingPanelBox,
} from "@/lib/desk/geometry";
import {
  buildDeskOutline,
  getCornerHighlights,
  getDeskCornerPoints,
  type DeskOutline,
  type Point,
} from "@/lib/desk/outline";
import {
  LIMITS,
  type PedestalInstance,
  type SupportId,
} from "@/lib/desk/options";
import {
  clampPedestalCenterToTop,
  getActiveLegPositions,
  getPedestalFrontZoneRect,
  getPedestalRect,
  snapPedestal,
  validatePedestal,
  type PedestalScene,
} from "@/lib/desk/pedestal";
import {
  getShapeFromWings,
  getTotalDepth,
  type DeskWings,
  type WingSide,
} from "@/lib/desk/wings";
import { UnfoldIcon } from "@/components/icons/UnfoldIcon";
import type { DeskPlan } from "@/store/useDeskConfig";
import styles from "./Desk.module.css";

type DeskDiagramProps = {
  wings: DeskWings;
  width: number;
  depth: number;
  wingWidthLeft: number;
  wingDepthLeft: number;
  wingWidthRight: number;
  wingDepthRight: number;
  rounding: boolean;
  corners: CornerId[];
  outerRadius: number;
  innerRadius: number;
  onToggleCorner?: (id: CornerId) => void;
  plan: DeskPlan;
  support: SupportId;
  wingPanelLeft: boolean;
  wingPanelRight: boolean;
  backPanel?: { heightMm: number; offsetMm: number } | null;
  pedestals: PedestalInstance[];
  activePedestalId: number | null;
  onSelectPedestal?: (id: number) => void;
  onMovePedestal?: (id: number, x: number, z: number) => void;
  onWidthChange?: (value: number) => void;
  onDepthChange?: (value: number) => void;
  onWingWidthChange?: (side: WingSide, value: number) => void;
  onWingDepthChange?: (side: WingSide, value: number) => void;
};

const VIEW_WIDTH = 340;
const VIEW_HEIGHT = 280;
/* Depth labels sit 30 px outside the outline; the pad leaves room for the
   rotated glyphs instead of clipping at x = 0. */
const PAD_LEFT = 40;
const PAD_RIGHT = 64;
const PAD_TOP = 42;
const PAD_BOTTOM = 54;

/** Gap in px between the outline and the dimension lines. */
const DIM_OFFSET = 18;

/** Distance from the working edge to the arrow chevron. */
const WORKING_ARROW_OFFSET = 12;

/**
 * Where the marker sits relative to the corner, in screen axes: x grows to
 * the right, y grows down. One step per axis, so the marker lands on the
 * corner of the dimension frame and does not drift when the size changes.
 */
const CORNER_MARKER_DIRECTIONS: Record<CornerId, readonly [number, number]> = {
  "back-left": [-1, -1],
  "back-right": [1, -1],
  "front-left": [-1, 1],
  "front-right": [1, 1],
  "left-wing-inner": [1, 0],
  "right-wing-inner": [-1, 0],
  "inner-left": [1, 1],
  "inner-right": [-1, 1],
  "main-front-left": [0, 1],
  "main-front-right": [0, 1],
};

function sampleArc(
  center: Point,
  radius: number,
  startAngle: number,
  endAngle: number,
  clockwise: boolean,
  steps = 14,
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

function outlineToPath(
  outline: DeskOutline,
  map: (point: Point) => [number, number],
  close = true,
): string {
  const start = map(outline.start);
  let path = `M ${start[0].toFixed(2)} ${start[1].toFixed(2)}`;

  for (const segment of outline.segments) {
    if (segment.type === "line") {
      const point = map(segment.to);
      path += ` L ${point[0].toFixed(2)} ${point[1].toFixed(2)}`;
    } else {
      for (const point of sampleArc(
        segment.center,
        segment.radius,
        segment.startAngle,
        segment.endAngle,
        segment.clockwise,
      )) {
        const mapped = map(point);
        path += ` L ${mapped[0].toFixed(2)} ${mapped[1].toFixed(2)}`;
      }
    }
  }

  return close ? `${path} Z` : path;
}

type DragPreview = { id: number; x: number; z: number } | null;

type DimensionDragState = {
  kind: DimensionHandleKind;
  side?: WingSide;
  axis: "x" | "y";
  factor: number;
  startClientX: number;
  startClientY: number;
  startValue: number;
  mmPerPx: number;
  bounds: DimensionBounds;
  lastApplied: number;
  lastDesired: number;
};

export function DeskDiagram({
  wings,
  width,
  depth,
  wingWidthLeft,
  wingDepthLeft,
  wingWidthRight,
  wingDepthRight,
  rounding,
  corners,
  outerRadius,
  innerRadius,
  onToggleCorner,
  plan,
  support,
  wingPanelLeft,
  wingPanelRight,
  backPanel = null,
  pedestals,
  activePedestalId,
  onSelectPedestal,
  onMovePedestal,
  onWidthChange,
  onDepthChange,
  onWingWidthChange,
  onWingDepthChange,
}: DeskDiagramProps) {
  const shape = getShapeFromWings(wings);
  const spec = {
    width,
    depth,
    left: wings.left
      ? { width: wingWidthLeft, depth: wingDepthLeft }
      : null,
    right: wings.right
      ? { width: wingWidthRight, depth: wingDepthRight }
      : null,
  };
  const totalDepth = getTotalDepth(spec);
  const availableWidth = VIEW_WIDTH - PAD_LEFT - PAD_RIGHT;
  const availableHeight = VIEW_HEIGHT - PAD_TOP - PAD_BOTTOM;
  const scale = Math.min(availableWidth / width, availableHeight / totalDepth);

  const drawnW = width * scale;
  const drawnD = totalDepth * scale;
  const left = PAD_LEFT + (availableWidth - drawnW) / 2;
  const top = PAD_TOP + (availableHeight - drawnD) / 2;
  const right = left + drawnW;
  const bottom = top + drawnD;

  const toScreen = (xMm: number, zMm: number): [number, number] => [
    left + (xMm + width / 2) * scale,
    top + (zMm + totalDepth / 2) * scale,
  ];

  const map = (point: Point): [number, number] =>
    toScreen(point[0] * 1000, -point[1] * 1000);

  const outlineInput = {
    widthMm: width,
    depthMm: depth,
    leftWing: spec.left
      ? { widthMm: spec.left.width, depthMm: spec.left.depth }
      : null,
    rightWing: spec.right
      ? { widthMm: spec.right.width, depthMm: spec.right.depth }
      : null,
    corners: rounding ? corners : [],
    outerRadiusMm: outerRadius,
    innerRadiusMm: innerRadius,
  };

  const outline = buildDeskOutline(outlineInput);
  const path = outlineToPath(outline, map);
  const cornerPoints = getDeskCornerPoints(outlineInput);
  const highlights = rounding ? getCornerHighlights(outlineInput) : [];

  const cornerPoint = (id: CornerId): Point | undefined =>
    cornerPoints.find((corner) => corner.id === id)?.point;
  const cornerScreen = (id: CornerId): [number, number] | null => {
    const point = cornerPoint(id);
    return point ? map(point) : null;
  };

  const mainFrontScreen = map([0, (totalDepth / 2 - depth) / 1000])[1];
  const wingSides = (["left", "right"] as const).filter(
    (side) => wings[side],
  );
  const wingDepthOf = (side: "left" | "right") =>
    side === "left" ? wingDepthLeft : wingDepthRight;
  const sameWingDepth = wingDepthLeft === wingDepthRight;

  const scene: PedestalScene = {
    spec,
    corners: rounding ? corners : [],
    outerRadiusMm: outerRadius,
    innerRadiusMm: innerRadius,
    support,
    wingPanelLeft,
    wingPanelRight,
    backPanel,
    pedestals,
  };

  const [dragPreview, setDragPreview] = useState<DragPreview>(null);
  const [activeDimension, setActiveDimension] = useState<string | null>(null);
  const dragStart = useRef<{
    id: number;
    clientX: number;
    clientY: number;
    dragging: boolean;
  } | null>(null);
  const dragPreviewRef = useRef<DragPreview>(null);
  const dimensionDragRef = useRef<DimensionDragState | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  const baseDisplayPedestals = pedestals.map((pedestal) =>
    snapPedestal(scene, pedestal),
  );
  const displayPedestals = baseDisplayPedestals.map((pedestal) =>
    dragPreview && pedestal.id === dragPreview.id
      ? snapPedestal(scene, {
          ...pedestal,
          x: dragPreview.x,
          z: dragPreview.z,
        })
      : pedestal,
  );
  const displayScene: PedestalScene = {
    ...scene,
    pedestals: displayPedestals,
  };
  const activePedestal =
    displayPedestals.find((pedestal) => pedestal.id === activePedestalId) ??
    null;
  const activeValidity = activePedestal
    ? validatePedestal(displayScene, activePedestal)
    : null;

  function pointerToWorld(
    clientX: number,
    clientY: number,
  ): { x: number; z: number } | null {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const box = canvas.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return null;

    const viewX = ((clientX - box.left) / box.width) * VIEW_WIDTH;
    const viewY = ((clientY - box.top) / box.height) * VIEW_HEIGHT;

    return {
      x: (viewX - left) / scale - width / 2,
      z: (viewY - top) / scale - totalDepth / 2,
    };
  }

  function handlePedestalPointerDown(
    event: PointerEvent<HTMLButtonElement>,
    pedestalId: number,
  ) {
    if (event.button !== 0) return;
    if (!baseDisplayPedestals.some((item) => item.id === pedestalId)) {
      return;
    }

    onSelectPedestal?.(pedestalId);
    dragStart.current = {
      id: pedestalId,
      clientX: event.clientX,
      clientY: event.clientY,
      dragging: false,
    };
    dragPreviewRef.current = null;
    setDragPreview(null);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePedestalPointerMove(event: PointerEvent<HTMLButtonElement>) {
    const start = dragStart.current;
    if (!start) return;

    if (!start.dragging) {
      const dx = event.clientX - start.clientX;
      const dy = event.clientY - start.clientY;
      if (Math.hypot(dx, dy) < 3) return;
      start.dragging = true;
    }

    const world = pointerToWorld(event.clientX, event.clientY);
    if (!world) return;
    const pedestal = baseDisplayPedestals.find(
      (item) => item.id === start.id,
    );
    if (!pedestal) return;

    const clamped = clampPedestalCenterToTop(
      scene,
      pedestal,
      world.x,
      world.z,
    );
    const snapped = snapPedestal(scene, {
      ...pedestal,
      x: clamped.x,
      z: clamped.z,
    });
    const next = { id: pedestal.id, x: snapped.x, z: snapped.z };
    dragPreviewRef.current = next;
    setDragPreview(next);
  }

  function handlePedestalPointerUp(event: PointerEvent<HTMLButtonElement>) {
    const start = dragStart.current;
    const preview = start?.dragging ? dragPreviewRef.current : null;
    dragStart.current = null;
    dragPreviewRef.current = null;
    setDragPreview(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    if (!preview) return;
    const pedestal = baseDisplayPedestals.find(
      (item) => item.id === preview.id,
    );
    if (!pedestal) return;
    const candidate = snapPedestal(scene, {
      ...pedestal,
      x: preview.x,
      z: preview.z,
    });
    if (validatePedestal(scene, candidate).valid) {
      onMovePedestal?.(preview.id, candidate.x, candidate.z);
    }
  }

  function handlePedestalPointerCancel(event: PointerEvent<HTMLButtonElement>) {
    dragStart.current = null;
    dragPreviewRef.current = null;
    setDragPreview(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function handlePedestalKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    pedestal: PedestalInstance,
  ) {
    const delta: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const direction = delta[event.key];
    if (!direction) return;
    event.preventDefault();

    const step = event.shiftKey ? 50 : 10;
    const snapped = snapPedestal(scene, {
      ...pedestal,
      x: pedestal.x + direction[0] * step,
      z: pedestal.z + direction[1] * step,
    });

    if (validatePedestal(scene, snapped).valid) {
      onMovePedestal?.(pedestal.id, snapped.x, snapped.z);
    }
  }

  function applyDimension(
    kind: DimensionHandleKind,
    side: WingSide | undefined,
    value: number,
  ) {
    if (kind === "width") {
      onWidthChange?.(value);
    } else if (kind === "depth") {
      onDepthChange?.(value);
    } else if (kind === "wingWidth") {
      if (side) onWingWidthChange?.(side, value);
    } else if (side) {
      onWingDepthChange?.(side, value);
    }
  }

  function handleDimensionPointerDown(
    event: PointerEvent<HTMLButtonElement>,
    key: string,
    kind: DimensionHandleKind,
    side: WingSide | undefined,
    value: number,
    bounds: DimensionBounds,
    factor: number,
    axis: "x" | "y",
  ) {
    if (event.button !== 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const box = canvas.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return;

    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    dimensionDragRef.current = {
      kind,
      side,
      axis,
      factor,
      bounds,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startValue: value,
      mmPerPx: VIEW_WIDTH / (box.width * scale),
      lastApplied: value,
      lastDesired: value,
    };
    setActiveDimension(key);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleDimensionPointerMove(event: PointerEvent<HTMLButtonElement>) {
    const drag = dimensionDragRef.current;
    if (!drag) return;

    const deltaPx =
      drag.axis === "x"
        ? event.clientX - drag.startClientX
        : event.clientY - drag.startClientY;
    const { desired, value } = resolveDimensionDrag(
      drag.startValue,
      deltaPx,
      drag.mmPerPx,
      drag.factor,
      drag.bounds,
    );
    drag.lastDesired = desired;
    if (value === drag.lastApplied) return;

    drag.lastApplied = value;
    applyDimension(drag.kind, drag.side, value);
  }

  function endDimensionDrag(
    event: PointerEvent<HTMLButtonElement>,
    commitClamp: boolean,
  ) {
    const drag = dimensionDragRef.current;
    dimensionDragRef.current = null;
    setActiveDimension(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (!drag || !commitClamp) return;

    if (drag.lastDesired < drag.bounds.min || drag.lastDesired > drag.bounds.max) {
      applyDimension(drag.kind, drag.side, drag.lastDesired);
    }
  }

  function handleDimensionKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    kind: DimensionHandleKind,
    side: WingSide | undefined,
    value: number,
    bounds: DimensionBounds,
    factor: number,
    axis: "x" | "y",
  ) {
    const direction = getDimensionKeyDirection(axis, factor, event.key);
    if (direction === 0) return;

    event.preventDefault();
    applyDimension(
      kind,
      side,
      getSteppedDimensionValue(value, direction, event.shiftKey, bounds),
    );
  }

  const showDimensions = plan === "size";
  const showCornerTools = plan === "corner" && rounding;
  const showCabinet = plan === "cabinet";
  const pedestalScreens = showCabinet
    ? displayPedestals.map((pedestal, index) => {
        const { rect, facing } = getPedestalRect(
          spec,
          pedestal,
          pedestal.facing,
        );
        const [x0, y0] = toScreen(
          rect.cx - rect.halfW,
          rect.cz - rect.halfD,
        );
        const [x1, y1] = toScreen(
          rect.cx + rect.halfW,
          rect.cz + rect.halfD,
        );

        let edge: [number, number];
        let dir: [number, number];

        if (facing === "left") {
          edge = toScreen(rect.cx - rect.halfW, rect.cz);
          dir = [-1, 0];
        } else if (facing === "right") {
          edge = toScreen(rect.cx + rect.halfW, rect.cz);
          dir = [1, 0];
        } else if (facing === "back") {
          edge = toScreen(rect.cx, rect.cz - rect.halfD);
          dir = [0, -1];
        } else {
          edge = toScreen(rect.cx, rect.cz + rect.halfD);
          dir = [0, 1];
        }

        return {
          pedestal,
          index,
          active: pedestal.id === activePedestalId,
          x: x0,
          y: y0,
          width: x1 - x0,
          height: y1 - y0,
          edge,
          dir,
          fromLeft: Math.round(pedestal.x + width / 2),
          fromBack: Math.round(pedestal.z + totalDepth / 2),
        };
      })
    : [];
  const orderedPedestalScreens = [...pedestalScreens].sort(
    (a, b) => Number(a.active) - Number(b.active),
  );
  const activePedestalPosition =
    showCabinet && activePedestalId !== null
      ? (() => {
          const index = displayPedestals.findIndex(
            (pedestal) => pedestal.id === activePedestalId,
          );
          if (index < 0) return null;
          const pedestal = displayPedestals[index];
          return {
            index,
            fromLeft: Math.round(pedestal.x + width / 2),
            fromBack: Math.round(pedestal.z + totalDepth / 2),
          };
        })()
      : null;
  const clearanceScreen = (() => {
    if (!showCabinet || !activePedestal) return null;
    const zone = getPedestalFrontZoneRect(
      spec,
      activePedestal,
      activePedestal.facing,
    );
    const [x0, y0] = toScreen(zone.cx - zone.halfW, zone.cz - zone.halfD);
    const [x1, y1] = toScreen(zone.cx + zone.halfW, zone.cz + zone.halfD);
    return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
  })();
  const frontBlocked =
    activeValidity !== null &&
    !activeValidity.valid &&
    activeValidity.reason === "front-blocked";

  const arrowPoints: Array<[number, number]> = [];

  if (shape === "rect") {
    arrowPoints.push([(left + right) / 2, bottom + WORKING_ARROW_OFFSET]);
  } else {
    const mainLeft = cornerScreen(
      wings.left ? "inner-left" : "main-front-left",
    );
    const mainRight = cornerScreen(
      wings.right ? "inner-right" : "main-front-right",
    );

    if (mainLeft && mainRight) {
      arrowPoints.push([
        (mainLeft[0] + mainRight[0]) / 2,
        (mainLeft[1] + mainRight[1]) / 2 + WORKING_ARROW_OFFSET,
      ]);
    }

    if (wings.left) {
      const inner = cornerScreen("left-wing-inner");
      const outer = cornerScreen("front-left");
      if (inner && outer) {
        arrowPoints.push([
          (inner[0] + outer[0]) / 2,
          (inner[1] + outer[1]) / 2 + WORKING_ARROW_OFFSET,
        ]);
      }
    }
    if (wings.right) {
      const inner = cornerScreen("right-wing-inner");
      const outer = cornerScreen("front-right");
      if (inner && outer) {
        arrowPoints.push([
          (inner[0] + outer[0]) / 2,
          (inner[1] + outer[1]) / 2 + WORKING_ARROW_OFFSET,
        ]);
      }
    }
  }

  const area = (
    (width * depth +
      (wings.left ? wingWidthLeft * wingDepthLeft : 0) +
      (wings.right ? wingWidthRight * wingDepthRight : 0)) /
    1_000_000
  ).toFixed(2);

  const depthSides =
    shape === "rect"
      ? (["right"] as const)
      : wings.left && wings.right && sameWingDepth
        ? (["right"] as const)
        : wingSides;

  const obstacles: Array<{
    key: string;
    x: number;
    y: number;
    width: number;
    height: number;
  }> = [];

  if (showCabinet) {
    const boxRect = (
      key: string,
      cxMm: number,
      czMm: number,
      widthMm: number,
      depthMm: number,
    ) => {
      const [x0, y0] = toScreen(cxMm - widthMm / 2, czMm - depthMm / 2);
      const [x1, y1] = toScreen(cxMm + widthMm / 2, czMm + depthMm / 2);
      obstacles.push({ key, x: x0, y: y0, width: x1 - x0, height: y1 - y0 });
    };

    if (support === "legs") {
      const half = (LEG_SIZE * 1000) / 2;
      getActiveLegPositions(displayScene).forEach(([x, z], index) => {
        boxRect(`leg-${index}`, x * 1000, z * 1000, half * 2, half * 2);
      });
    } else {
      getDeskPanelBoxes({
        ...spec,
        corners: scene.corners,
        outerRadiusMm: outerRadius,
      }).forEach((box, index) => {
        boxRect(
          `panel-${index}`,
          box.position[0] * 1000,
          box.position[2] * 1000,
          box.size[0] * 1000,
          box.size[2] * 1000,
        );
      });

      for (const side of ["left", "right"] as const) {
        const enabled =
          side === "left" ? wingPanelLeft : wingPanelRight;
        if (!enabled || !wings[side]) continue;
        const box = getDeskWingPanelBox(
          { ...spec, corners: scene.corners, outerRadiusMm: outerRadius },
          side,
        );
        if (box) {
          boxRect(
            `wing-panel-${side}`,
            box.position[0] * 1000,
            box.position[2] * 1000,
            box.size[0] * 1000,
            box.size[2] * 1000,
          );
        }
      }

      if (backPanel) {
        const box = getDeskBackPanelBox(
          { ...spec, corners: scene.corners, outerRadiusMm: outerRadius },
          backPanel,
        );
        if (box) {
          boxRect(
            "back-panel",
            box.position[0] * 1000,
            box.position[2] * 1000,
            box.size[0] * 1000,
            box.size[2] * 1000,
          );
        }
      }
    }
  }

  const widthBounds: DimensionBounds = {
    min: getWidthMin(wings, wingWidthLeft, wingWidthRight),
    max: LIMITS.width.max,
    step: LIMITS.width.step,
  };
  const depthBounds: DimensionBounds = {
    min: LIMITS.depth.min,
    max: getDepthMax(wings, wingDepthLeft, wingDepthRight),
    step: LIMITS.depth.step,
  };
  const widthHandleSides =
    wings.left && wings.right ? (["right"] as const) : depthSides;
  const widthHandles = showDimensions
    ? widthHandleSides.map((side) => {
        const edgeX = side === "right" ? right : left;

        return {
          key: `width-${side}`,
          side,
          x: edgeX,
          y: (top + mainFrontScreen) / 2,
          factor: getDimensionHandleFactor("width", side),
          label: "Ширина основы",
        };
      })
    : [];
  const depthHandles = showDimensions
    ? [
        {
          key: "depth-top",
          x: (left + right) / 2,
          y: top,
          // Pulling the back-edge handle up deepens the base, as the front
          // wing handle deepens a wing when pulled down.
          factor: getDimensionHandleFactor("depth"),
          label: "Глубина основы",
        },
      ]
    : [];
  const wingGeometry = showDimensions
    ? wingSides.flatMap((side) => {
        const inner = cornerScreen(
          side === "right" ? "right-wing-inner" : "left-wing-inner",
        );
        const outer = cornerScreen(
          side === "right" ? "front-right" : "front-left",
        );
        if (!inner || !outer) return [];

        return [{ side, inner, outer }];
      })
    : [];
  const wingWidthHandles = wingGeometry.map(({ side, inner }) => ({
    key: `wing-width-${side}`,
    side,
    x: inner[0],
    y: (mainFrontScreen + inner[1]) / 2,
    value: side === "left" ? wingWidthLeft : wingWidthRight,
    bounds: {
      min: LIMITS.wingWidth.min,
      max: getWingWidthMax(
        wings,
        width,
        side === "left" ? wingWidthRight : wingWidthLeft,
      ),
      step: LIMITS.wingWidth.step,
    } satisfies DimensionBounds,
    factor: getDimensionHandleFactor("wingWidth", side),
    label:
      side === "left" ? "Ширина левого крыла" : "Ширина правого крыла",
  }));
  const wingDepthHandles = wingGeometry.map(({ side, inner, outer }) => ({
    key: `wing-depth-${side}`,
    side,
    x: (inner[0] + outer[0]) / 2,
    y: inner[1],
    value: side === "left" ? wingDepthLeft : wingDepthRight,
    bounds: {
      min: LIMITS.wingDepth.min,
      max: getWingDepthMax(depth),
      step: LIMITS.wingDepth.step,
    } satisfies DimensionBounds,
    factor: getDimensionHandleFactor("wingDepth", side),
    label:
      side === "left" ? "Глубина левого крыла" : "Глубина правого крыла",
  }));

  return (
    <div className={styles.diagramCanvas} ref={canvasRef}>
      <svg
        className={styles.diagram}
        viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
        role="img"
        aria-label={
          shape === "rect"
            ? `Вид сверху: ${width} на ${depth} миллиметров`
            : shape === "l"
              ? `Вид сверху: L-образный стол ${width} на ${totalDepth} миллиметров`
              : `Вид сверху: П-образный стол ${width} на ${totalDepth} миллиметров`
        }
      >
        <path
          d={path}
          fill="rgba(255, 255, 255, 0.04)"
          stroke="var(--border-strong)"
          strokeWidth="1.5"
        />

        {showCornerTools
          ? highlights.map((highlight) => (
              <path
                key={highlight.id}
                d={outlineToPath(highlight, map, false)}
                fill="none"
                stroke={
                  highlight.id.startsWith("inner")
                    ? "var(--accent-inner)"
                    : "var(--accent)"
                }
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))
          : null}

        {showDimensions ? (
          <>
            <g stroke="var(--text-dim)" strokeWidth="1">
              <line
                x1={left}
                y1={top - DIM_OFFSET}
                x2={right}
                y2={top - DIM_OFFSET}
              />
              <line
                x1={left}
                y1={top - DIM_OFFSET - 4}
                x2={left}
                y2={top - DIM_OFFSET + 4}
              />
              <line
                x1={right}
                y1={top - DIM_OFFSET - 4}
                x2={right}
                y2={top - DIM_OFFSET + 4}
              />
            </g>
            <text
              className={styles.dimLabel}
              x={(left + right) / 2}
              y={top - DIM_OFFSET - 6}
              textAnchor="middle"
            >
              {width} мм
            </text>

            {depthSides.map((side) => {
              const sign = side === "right" ? 1 : -1;
              const edgeX = side === "right" ? right : left;
              const dimX = edgeX + sign * DIM_OFFSET;
              const labelX = edgeX + sign * 30;
              const compound = shape !== "rect";
              const wingFront = compound
                ? cornerScreen(
                    side === "right"
                      ? "right-wing-inner"
                      : "left-wing-inner",
                  )?.[1]
                : bottom;
              const frontY = wingFront ?? bottom;

              return (
                <g key={side}>
                  <g stroke="var(--text-dim)" strokeWidth="1">
                    <line x1={dimX} y1={top} x2={dimX} y2={frontY} />
                    <line
                      x1={dimX - 4}
                      y1={top}
                      x2={dimX + 4}
                      y2={top}
                    />
                    {compound ? (
                      <line
                        x1={dimX - 4}
                        y1={mainFrontScreen}
                        x2={dimX + 4}
                        y2={mainFrontScreen}
                      />
                    ) : null}
                    <line
                      x1={dimX - 4}
                      y1={frontY}
                      x2={dimX + 4}
                      y2={frontY}
                    />
                  </g>
                  <text
                    className={styles.dimLabel}
                    x={labelX}
                    y={(top + frontY) / 2}
                    textAnchor="middle"
                    transform={`rotate(-90 ${labelX} ${(top + frontY) / 2})`}
                  >
                    {compound
                      ? `${depth} + ${wingDepthOf(side)} мм`
                      : `${depth} мм`}
                  </text>
                </g>
              );
            })}

            {wingSides.map((side) => {
              const inner = cornerScreen(
                side === "right"
                  ? "right-wing-inner"
                  : "left-wing-inner",
              );
              const outer = cornerScreen(
                side === "right" ? "front-right" : "front-left",
              );
              if (!inner || !outer) return null;

              const lineY = inner[1] + DIM_OFFSET;
              const midX = (inner[0] + outer[0]) / 2;
              const wingWidth =
                side === "left" ? wingWidthLeft : wingWidthRight;

              return (
                <g key={side}>
                  <g stroke="var(--text-dim)" strokeWidth="1">
                    <line
                      x1={inner[0]}
                      y1={lineY}
                      x2={outer[0]}
                      y2={lineY}
                    />
                    <line
                      x1={inner[0]}
                      y1={lineY - 4}
                      x2={inner[0]}
                      y2={lineY + 4}
                    />
                    <line
                      x1={outer[0]}
                      y1={lineY - 4}
                      x2={outer[0]}
                      y2={lineY + 4}
                    />
                  </g>
                  <text
                    className={styles.dimLabel}
                    x={midX}
                    y={lineY + 16}
                    textAnchor="middle"
                  >
                    {wingWidth} мм
                  </text>
                </g>
              );
            })}

            <text
              className={styles.areaLabel}
              x={(left + right) / 2}
              y={top + (depth * scale) / 2}
              textAnchor="middle"
              dominantBaseline="middle"
            >
              {area} м²
            </text>
          </>
        ) : null}

        {showCabinet
          ? obstacles.map((item) => (
              <rect
                key={item.key}
                x={item.x}
                y={item.y}
                width={item.width}
                height={item.height}
                className={styles.obstacle}
              />
            ))
          : null}

        {showCabinet && clearanceScreen ? (
          <rect
            x={clearanceScreen.x}
            y={clearanceScreen.y}
            width={clearanceScreen.width}
            height={clearanceScreen.height}
            className={`${styles.clearanceZone} ${
              frontBlocked ? styles.clearanceZoneBlocked : ""
            }`}
          />
        ) : null}

        {showCabinet
          ? orderedPedestalScreens.map((screen) => {
              const valid = screen.active
                ? activeValidity?.valid !== false
                : true;
              const [edgeX, edgeY] = screen.edge;
              const [dx, dy] = screen.dir;
              const startX = edgeX + dx * 4;
              const startY = edgeY + dy * 4;
              const tipX = edgeX + dx * 13;
              const tipY = edgeY + dy * 13;
              const perpX = -dy;
              const perpY = dx;
              const arrowClass = screen.active
                ? valid
                  ? styles.pedestalArrow
                  : styles.pedestalArrowInvalid
                : styles.pedestalArrowIdle;
              const shapeClass = screen.active
                ? `${styles.pedestalShape} ${
                    valid ? "" : styles.pedestalShapeInvalid
                  }`
                : styles.pedestalShapeIdle;

              return (
                <g key={screen.pedestal.id}>
                  <rect
                    x={screen.x}
                    y={screen.y}
                    width={screen.width}
                    height={screen.height}
                    rx={2}
                    className={shapeClass}
                  />
                  <g
                    className={arrowClass}
                    fill="none"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  >
                    <line
                      x1={startX}
                      y1={startY}
                      x2={tipX}
                      y2={tipY}
                    />
                    <line
                      x1={tipX}
                      y1={tipY}
                      x2={tipX - dx * 5 + perpX * 3.5}
                      y2={tipY - dy * 5 + perpY * 3.5}
                    />
                    <line
                      x1={tipX}
                      y1={tipY}
                      x2={tipX - dx * 5 - perpX * 3.5}
                      y2={tipY - dy * 5 - perpY * 3.5}
                    />
                  </g>
                </g>
              );
            })
          : null}

        {showDimensions
          ? arrowPoints.map(([x, y], index) => (
              <WorkingArrow key={`${x}:${y}:${index}`} x={x} y={y} />
            ))
          : null}
      </svg>

      {activePedestalPosition ? (
        <span
          className={styles.srOnly}
          role="status"
          aria-atomic="true"
        >
          {`Тумба ${activePedestalPosition.index + 1}: X ${activePedestalPosition.fromLeft}, Y ${activePedestalPosition.fromBack} мм`}
        </span>
      ) : null}

      {showDimensions
        ? (
            <>
              {widthHandles.map((handle) => (
                <DimensionHandle
                  key={handle.key}
                  x={handle.x}
                  y={handle.y}
                  orientation="vertical"
                  cursorAxis="x"
                  label={handle.label}
                  value={width}
                  bounds={widthBounds}
                  active={activeDimension === handle.key}
                  onPointerDown={(event) =>
                    handleDimensionPointerDown(
                      event,
                      handle.key,
                      "width",
                      undefined,
                      width,
                      widthBounds,
                      handle.factor,
                      "x",
                    )
                  }
                  onPointerMove={handleDimensionPointerMove}
                  onPointerUp={(event) => endDimensionDrag(event, true)}
                  onPointerCancel={(event) =>
                    endDimensionDrag(event, false)
                  }
                  onLostPointerCapture={(event) =>
                    endDimensionDrag(event, false)
                  }
                  onKeyDown={(event) =>
                    handleDimensionKeyDown(
                      event,
                      "width",
                      undefined,
                      width,
                      widthBounds,
                      handle.factor,
                      "x",
                    )
                  }
                />
              ))}
              {depthHandles.map((handle) => (
                <DimensionHandle
                  key={handle.key}
                  x={handle.x}
                  y={handle.y}
                  orientation="horizontal"
                  cursorAxis="y"
                  label={handle.label}
                  value={depth}
                  bounds={depthBounds}
                  active={activeDimension === handle.key}
                  onPointerDown={(event) =>
                    handleDimensionPointerDown(
                      event,
                      handle.key,
                      "depth",
                      undefined,
                      depth,
                      depthBounds,
                      handle.factor,
                      "y",
                    )
                  }
                  onPointerMove={handleDimensionPointerMove}
                  onPointerUp={(event) => endDimensionDrag(event, true)}
                  onPointerCancel={(event) =>
                    endDimensionDrag(event, false)
                  }
                  onLostPointerCapture={(event) =>
                    endDimensionDrag(event, false)
                  }
                  onKeyDown={(event) =>
                    handleDimensionKeyDown(
                      event,
                      "depth",
                      undefined,
                      depth,
                      depthBounds,
                      handle.factor,
                      "y",
                    )
                  }
                />
              ))}
              {wingWidthHandles.map((handle) => (
                <DimensionHandle
                  key={handle.key}
                  x={handle.x}
                  y={handle.y}
                  orientation="vertical"
                  cursorAxis="x"
                  label={handle.label}
                  value={handle.value}
                  bounds={handle.bounds}
                  active={activeDimension === handle.key}
                  onPointerDown={(event) =>
                    handleDimensionPointerDown(
                      event,
                      handle.key,
                      "wingWidth",
                      handle.side,
                      handle.value,
                      handle.bounds,
                      handle.factor,
                      "x",
                    )
                  }
                  onPointerMove={handleDimensionPointerMove}
                  onPointerUp={(event) => endDimensionDrag(event, true)}
                  onPointerCancel={(event) =>
                    endDimensionDrag(event, false)
                  }
                  onLostPointerCapture={(event) =>
                    endDimensionDrag(event, false)
                  }
                  onKeyDown={(event) =>
                    handleDimensionKeyDown(
                      event,
                      "wingWidth",
                      handle.side,
                      handle.value,
                      handle.bounds,
                      handle.factor,
                      "x",
                    )
                  }
                />
              ))}
              {wingDepthHandles.map((handle) => (
                <DimensionHandle
                  key={handle.key}
                  x={handle.x}
                  y={handle.y}
                  orientation="horizontal"
                  cursorAxis="y"
                  label={handle.label}
                  value={handle.value}
                  bounds={handle.bounds}
                  active={activeDimension === handle.key}
                  onPointerDown={(event) =>
                    handleDimensionPointerDown(
                      event,
                      handle.key,
                      "wingDepth",
                      handle.side,
                      handle.value,
                      handle.bounds,
                      handle.factor,
                      "y",
                    )
                  }
                  onPointerMove={handleDimensionPointerMove}
                  onPointerUp={(event) => endDimensionDrag(event, true)}
                  onPointerCancel={(event) =>
                    endDimensionDrag(event, false)
                  }
                  onLostPointerCapture={(event) =>
                    endDimensionDrag(event, false)
                  }
                  onKeyDown={(event) =>
                    handleDimensionKeyDown(
                      event,
                      "wingDepth",
                      handle.side,
                      handle.value,
                      handle.bounds,
                      handle.factor,
                      "y",
                    )
                  }
                />
              ))}
            </>
          )
        : null}

      {showCornerTools
        ? cornerPoints.map((corner) => {
            const [x, y] = map(corner.point);
            const direction = CORNER_MARKER_DIRECTIONS[corner.id];
            const buttonX = x + direction[0] * DIM_OFFSET;
            const buttonY = y + direction[1] * DIM_OFFSET;
            const active = corners.includes(corner.id);

            return (
              <button
                key={corner.id}
                type="button"
                className={`${styles.cornerButton} ${
                  corner.group === "inner" ? styles.cornerButtonInner : ""
                } ${active ? styles.cornerButtonActive : ""}`}
                style={{
                  left: `${(buttonX / VIEW_WIDTH) * 100}%`,
                  top: `${(buttonY / VIEW_HEIGHT) * 100}%`,
                }}
                aria-pressed={active}
                aria-label={`${
                  active ? "Убрать скругление" : "Скруглить"
                }: ${getCornerLabel(corner.id)}`}
                title={getCornerLabel(corner.id)}
                onClick={() => onToggleCorner?.(corner.id)}
              />
            );
          })
        : null}

      {showCabinet
        ? orderedPedestalScreens.map((screen) => (
            <button
              key={screen.pedestal.id}
              type="button"
              className={`${styles.pedestalDrag} ${
                screen.active ? styles.pedestalDragActive : ""
              }`}
              style={{
                left: `${(screen.x / VIEW_WIDTH) * 100}%`,
                top: `${(screen.y / VIEW_HEIGHT) * 100}%`,
                width: `${(screen.width / VIEW_WIDTH) * 100}%`,
                height: `${(screen.height / VIEW_HEIGHT) * 100}%`,
              }}
              aria-label={`Тумба ${screen.index + 1}: ${screen.pedestal.width} на ${screen.pedestal.depth} миллиметров, X ${screen.fromLeft}, Y ${screen.fromBack} мм от левого и заднего края. Перетащите или двигайте стрелками.`}
              tabIndex={screen.active ? 0 : -1}
              onPointerDown={(event) =>
                handlePedestalPointerDown(event, screen.pedestal.id)
              }
              onPointerMove={handlePedestalPointerMove}
              onPointerUp={handlePedestalPointerUp}
              onPointerCancel={handlePedestalPointerCancel}
              onLostPointerCapture={handlePedestalPointerCancel}
              onKeyDown={(event) =>
                handlePedestalKeyDown(event, screen.pedestal)
              }
            />
          ))
        : null}
    </div>
  );
}

/** Small chevron marking the working side, always pointing to the front. */
function WorkingArrow({ x, y }: { x: number; y: number }) {
  return (
    <g
      stroke="var(--text-dim)"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
      aria-hidden="true"
    >
      <line x1={x} y1={y - 7} x2={x} y2={y + 1} />
      <path d={`M ${x - 5} ${y - 4} L ${x} ${y + 1} L ${x + 5} ${y - 4}`} />
    </g>
  );
}

type DimensionHandleProps = {
  x: number;
  y: number;
  orientation: "horizontal" | "vertical";
  cursorAxis: "x" | "y";
  label: string;
  value: number;
  bounds: DimensionBounds;
  active: boolean;
  onPointerDown: (event: PointerEvent<HTMLButtonElement>) => void;
  onPointerMove: (event: PointerEvent<HTMLButtonElement>) => void;
  onPointerUp: (event: PointerEvent<HTMLButtonElement>) => void;
  onPointerCancel: (event: PointerEvent<HTMLButtonElement>) => void;
  onLostPointerCapture: (event: PointerEvent<HTMLButtonElement>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
};

function DimensionHandle({
  x,
  y,
  orientation,
  cursorAxis,
  label,
  value,
  bounds,
  active,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onLostPointerCapture,
  onKeyDown,
}: DimensionHandleProps) {
  return (
    <button
      type="button"
      role="slider"
      className={`${styles.dimensionHandle} ${
        cursorAxis === "x" ? styles.dimensionHandleX : styles.dimensionHandleY
      } ${active ? styles.dimensionHandleActive : ""}`}
      style={{
        left: `${(x / VIEW_WIDTH) * 100}%`,
        top: `${(y / VIEW_HEIGHT) * 100}%`,
      }}
      aria-label={label}
      aria-orientation={cursorAxis === "x" ? "horizontal" : "vertical"}
      aria-valuemin={bounds.min}
      aria-valuemax={bounds.max}
      aria-valuenow={value}
      aria-valuetext={`${value} мм`}
      title={`${label}: ${value} мм. Тяните или используйте стрелки; Shift — шаг 50 мм.`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onLostPointerCapture={onLostPointerCapture}
      onKeyDown={onKeyDown}
    >
      <UnfoldIcon
        className={`${styles.dimensionHandleIcon} ${
          orientation === "horizontal"
            ? styles.dimensionHandleIconHorizontal
            : styles.dimensionHandleIconVertical
        }`}
      />
    </button>
  );
}
