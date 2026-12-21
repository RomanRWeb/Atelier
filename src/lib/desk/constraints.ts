import { L_LIMITS, LIMITS, P_LIMITS, clamp } from "./options";
import type { DeskWings, WingSide } from "./wings";

/**
 * Wing-aware bounds. Every setter clamps the field being edited, so the
 * contour never becomes invalid and neighbouring fields do not change
 * silently.
 */

export function getWidthMin(
  wings: DeskWings,
  wingWidthLeft: number,
  wingWidthRight: number,
): number {
  if (wings.left && wings.right) {
    return Math.max(
      L_LIMITS.minWidth,
      wingWidthLeft + wingWidthRight + P_LIMITS.workingBuffer,
    );
  }

  if (wings.left || wings.right) {
    const wingWidth = wings.left ? wingWidthLeft : wingWidthRight;
    return Math.max(L_LIMITS.minWidth, wingWidth + L_LIMITS.workingBuffer);
  }

  return LIMITS.width.min;
}

function roundToStep(value: number, step: number): number {
  return Math.round(value / step) * step + 0;
}

export function clampWidth(
  wings: DeskWings,
  width: number,
  wingWidthLeft: number,
  wingWidthRight: number,
): number {
  return clamp(
    roundToStep(width, LIMITS.width.step),
    getWidthMin(wings, wingWidthLeft, wingWidthRight),
    LIMITS.width.max,
  );
}

export function getDepthMax(
  wings: DeskWings,
  wingDepthLeft: number,
  wingDepthRight: number,
): number {
  if (!wings.left && !wings.right) return LIMITS.depth.max;

  const wingDepth = Math.max(
    wings.left ? wingDepthLeft : 0,
    wings.right ? wingDepthRight : 0,
  );

  return Math.min(LIMITS.depth.max, L_LIMITS.maxTotalDepth - wingDepth);
}

export function clampDepth(
  wings: DeskWings,
  depth: number,
  wingDepthLeft: number,
  wingDepthRight: number,
): number {
  return clamp(
    roundToStep(depth, LIMITS.depth.step),
    LIMITS.depth.min,
    getDepthMax(wings, wingDepthLeft, wingDepthRight),
  );
}

export function getWingWidthMax(
  wings: DeskWings,
  width: number,
  otherWingWidth: number,
): number {
  const both = wings.left && wings.right;
  const buffer = both ? P_LIMITS.workingBuffer : L_LIMITS.workingBuffer;
  const other = both ? otherWingWidth : 0;

  return Math.min(LIMITS.wingWidth.max, width - other - buffer);
}

export function clampWingWidth(
  wings: DeskWings,
  side: WingSide,
  width: number,
  wingWidth: number,
  otherWingWidth: number,
): number {
  const active = wings[side];
  if (!active) {
    return clamp(
      roundToStep(wingWidth, LIMITS.wingWidth.step),
      LIMITS.wingWidth.min,
      LIMITS.wingWidth.max,
    );
  }

  return clamp(
    roundToStep(wingWidth, LIMITS.wingWidth.step),
    L_LIMITS.minWingWidth,
    getWingWidthMax(wings, width, otherWingWidth),
  );
}

export function getWingDepthMax(depth: number): number {
  return Math.min(LIMITS.wingDepth.max, L_LIMITS.maxTotalDepth - depth);
}

export function clampWingDepth(depth: number, wingDepth: number): number {
  const max = getWingDepthMax(depth);

  return clamp(
    roundToStep(wingDepth, LIMITS.wingDepth.step),
    L_LIMITS.minWingDepth,
    max,
  );
}
