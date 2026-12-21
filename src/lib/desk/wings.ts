import type { DeskShape } from "./options";

export type WingSide = "left" | "right";

export type DeskWings = {
  left: boolean;
  right: boolean;
};

export const NO_WINGS: DeskWings = { left: false, right: false };

/** Wing dimensions in millimetres. */
export type WingSize = {
  width: number;
  depth: number;
};

/** Generic desk description: a base top plus optional wings in front. */
export type DeskSpec = {
  width: number;
  depth: number;
  left: WingSize | null;
  right: WingSize | null;
};

export function getShapeFromWings(wings: DeskWings): DeskShape {
  if (wings.left && wings.right) return "p";
  if (wings.left || wings.right) return "l";
  return "rect";
}

export function getSingleWing(wings: DeskWings): WingSide | null {
  if (wings.left && !wings.right) return "left";
  if (wings.right && !wings.left) return "right";
  return null;
}

export function getWingSides(wings: DeskWings): WingSide[] {
  const sides: WingSide[] = [];
  if (wings.left) sides.push("left");
  if (wings.right) sides.push("right");
  return sides;
}

/** Total depth in millimetres: base depth plus the deeper wing. */
export function getTotalDepth(spec: DeskSpec): number {
  const wingDepth = Math.max(spec.left?.depth ?? 0, spec.right?.depth ?? 0);
  return spec.depth + wingDepth;
}

/** Largest wing depth in millimetres, or 0 without wings. */
export function getMaxWingDepth(spec: DeskSpec): number {
  return Math.max(spec.left?.depth ?? 0, spec.right?.depth ?? 0);
}
