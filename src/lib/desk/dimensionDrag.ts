export type DimensionBounds = {
  min: number;
  max: number;
  step: number;
};

export type DimensionHandleKind =
  | "width"
  | "depth"
  | "wingWidth"
  | "wingDepth";

export type DimensionDragResult = {
  /** Rounded but not clamped to the limits, used to raise a clamp notice. */
  desired: number;
  /** Value clamped into the allowed range. */
  value: number;
};

/**
 * Direction of the value change for a handle relative to a positive pointer
 * delta along its drag axis. The base depth handle sits on the back edge, so
 * dragging it up increases depth; wing widths on the right grow to the left.
 */
export function getDimensionHandleFactor(
  kind: DimensionHandleKind,
  side?: "left" | "right",
): number {
  if (kind === "depth") return -1;
  if (kind === "wingWidth") return side === "left" ? 1 : -1;
  return 1;
}

/**
 * Maps an arrow key to a value direction, keeping keyboard movement aligned
 * with what pointer dragging does for the same handle.
 */
export function getDimensionKeyDirection(
  axis: "x" | "y",
  factor: number,
  key: string,
): 1 | -1 | 0 {
  const dragSign: 1 | -1 = factor < 0 ? -1 : 1;

  if (axis === "x") {
    if (key === "ArrowRight") return dragSign;
    if (key === "ArrowLeft") return dragSign === 1 ? -1 : 1;
    if (key === "ArrowUp") return 1;
    if (key === "ArrowDown") return -1;
    return 0;
  }

  if (key === "ArrowDown") return dragSign;
  if (key === "ArrowUp") return dragSign === 1 ? -1 : 1;
  if (key === "ArrowRight") return 1;
  if (key === "ArrowLeft") return -1;
  return 0;
}

/**
 * Maps a pointer delta from the drag start to a stepped millimetre value.
 * `factor` converts the axis delta to a dimension delta: 1 when dragging one
 * edge, 2 for a symmetrical width handle and -1 when increasing the value
 * moves the handle against the axis.
 */
export function resolveDimensionDrag(
  startValue: number,
  deltaPx: number,
  mmPerPx: number,
  factor: number,
  bounds: DimensionBounds,
): DimensionDragResult {
  const desired =
    Math.round(
      (startValue + deltaPx * mmPerPx * factor) / bounds.step,
    ) *
      bounds.step +
    0;
  const value = Math.min(bounds.max, Math.max(bounds.min, desired));

  return { desired, value };
}

/** Keyboard step: one grid step, or five with Shift held. */
export function getSteppedDimensionValue(
  current: number,
  direction: 1 | -1,
  shiftKey: boolean,
  bounds: DimensionBounds,
): number {
  const base = Math.round(current / bounds.step) * bounds.step;
  return (
    base + direction * bounds.step * (shiftKey ? 5 : 1)
  );
}
