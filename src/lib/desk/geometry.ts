import { DESK_HEIGHT_MM, TOP_THICKNESS_MM } from "./options";
import type { CornerId } from "./corners";
import {
  getDeskCornerPoints,
  type OutlineInput,
  type Point,
  type WingGeometry,
} from "./outline";
import { getTotalDepth, type DeskSpec, type WingSide } from "./wings";

export type DeskGeometryInput = DeskSpec & {
  corners?: CornerId[];
  outerRadiusMm?: number;
  innerRadiusMm?: number;
};

function wingGeometry(size: DeskSpec["left"]): WingGeometry | null {
  return size ? { widthMm: size.width, depthMm: size.depth } : null;
}

export function toOutlineInput(input: DeskGeometryInput): OutlineInput {
  return {
    widthMm: input.width,
    depthMm: input.depth,
    leftWing: wingGeometry(input.left),
    rightWing: wingGeometry(input.right),
    corners: input.corners ?? [],
    outerRadiusMm: input.outerRadiusMm ?? 0,
    innerRadiusMm: input.innerRadiusMm ?? 0,
  };
}

export const DESK_HEIGHT = (DESK_HEIGHT_MM - TOP_THICKNESS_MM) / 1000;
export const LEG_MARGIN = 0.09;
export const LEG_SIZE = 0.05;
export const PANEL_THICKNESS = 0.03;
export const PANEL_INSET = 0.02;

function normalize([x, y]: Point): Point {
  const length = Math.hypot(x, y) || 1;
  return [x / length, y / length];
}

/**
 * Leg positions in metres, one per convex corner, inset from both adjacent
 * edges. Works for the rectangle, both L orientations and the П-shape.
 */
export function getDeskLegPositions(input: DeskSpec): Array<[number, number]> {
  const corners = getDeskCornerPoints(toOutlineInput(input));
  const count = corners.length;

  return corners.flatMap((corner, index) => {
    if (corner.group !== "outer") return [];

    const previous = corners[(index - 1 + count) % count].point;
    const next = corners[(index + 1) % count].point;
    const towardsPrevious = normalize([
      previous[0] - corner.point[0],
      previous[1] - corner.point[1],
    ]);
    const towardsNext = normalize([
      next[0] - corner.point[0],
      next[1] - corner.point[1],
    ]);

    const x = corner.point[0] + (towardsPrevious[0] + towardsNext[0]) * LEG_MARGIN;
    const y = corner.point[1] + (towardsPrevious[1] + towardsNext[1]) * LEG_MARGIN;

    // Shape +Y is the back; the scene's +Z is the front.
    return [[x, -y]];
  });
}

export type DeskPanelBox = {
  position: [number, number, number];
  size: [number, number, number];
};

function trimForCorner(
  id: CornerId,
  selected: CornerId[],
  radius: number,
): number {
  return selected.includes(id) ? radius : 0;
}

function sideSign(side: WingSide): number {
  return side === "right" ? 1 : -1;
}

/** Side panel boxes in metres, trimmed at rounded corners. */
export function getDeskPanelBoxes(input: DeskGeometryInput): DeskPanelBox[] {
  const corners = input.corners ?? [];
  const radius = (input.outerRadiusMm ?? 0) / 1000;
  const halfW = input.width / 2000;
  const depth = input.depth / 1000;
  const total = getTotalDepth(input) / 1000;
  const y = DESK_HEIGHT / 2;
  const backY = total / 2;
  const mainFrontY = backY - depth;
  const hasAnyWing = Boolean(input.left || input.right);

  return (["right", "left"] as const).map((side) => {
    const sign = sideSign(side);
    const wing = side === "right" ? input.right : input.left;
    const backCorner: CornerId =
      side === "right" ? "back-right" : "back-left";
    const frontCorner: CornerId = wing
      ? side === "right"
        ? "front-right"
        : "front-left"
      : hasAnyWing
        ? side === "right"
          ? "main-front-right"
          : "main-front-left"
        : side === "right"
          ? "front-right"
          : "front-left";
    const frontY = wing ? mainFrontY - wing.depth / 1000 : mainFrontY;

    const panelBackY = backY - trimForCorner(backCorner, corners, radius);
    const panelFrontY = frontY + trimForCorner(frontCorner, corners, radius);
    const panelDepth = Math.max(0.05, panelBackY - panelFrontY);

    return {
      position: [
        sign * (halfW - PANEL_INSET),
        y,
        -(panelBackY + panelFrontY) / 2,
      ],
      size: [PANEL_THICKNESS, DESK_HEIGHT, panelDepth],
    };
  });
}

export type BackPanelOptions = {
  heightMm: number;
  offsetMm: number;
};

/**
 * The back board that ties the two main side panels together. Its back face
 * is flush with the rear edge or shifted forward to the trimmed back corners
 * of the side panels when those corners are rounded.
 */
export function getDeskBackPanelBox(
  input: DeskGeometryInput,
  options: BackPanelOptions,
): DeskPanelBox | null {
  const height = options.heightMm / 1000;
  const offset = options.offsetMm / 1000;
  if (height <= 0) return null;

  const corners = input.corners ?? [];
  const radius = (input.outerRadiusMm ?? 0) / 1000;
  const backY = getTotalDepth(input) / 2000;
  const backFaceZ =
    -backY +
    Math.max(
      trimForCorner("back-left", corners, radius),
      trimForCorner("back-right", corners, radius),
    );
  const thickness = PANEL_THICKNESS;
  const width =
    input.width / 1000 - 2 * (PANEL_INSET + PANEL_THICKNESS / 2);
  const topY = DESK_HEIGHT - offset;
  const y = topY - height / 2;

  return {
    position: [0, y, backFaceZ + thickness / 2],
    size: [Math.max(0.05, width), height, thickness],
  };
}

/** A front panel under one wing edge, for extra stability. */
export function getDeskWingPanelBox(
  input: DeskGeometryInput,
  side: WingSide,
): DeskPanelBox | null {
  const wing = side === "right" ? input.right : input.left;
  if (!wing) return null;

  const corners = input.corners ?? [];
  const radius = (input.outerRadiusMm ?? 0) / 1000;
  const sign = sideSign(side);
  const halfW = input.width / 2000;
  const wingWidth = wing.width / 1000;
  const total = getTotalDepth(input) / 1000;
  const wingFrontY = total / 2 - input.depth / 1000 - wing.depth / 1000;

  // The wing panel butts into the side panel on the same side, so its outer
  // end always gives way by the panel inset plus half its thickness. Rounded
  // corners trim it further, exactly like the main side panels.
  const outerTrim = Math.max(
    PANEL_INSET + PANEL_THICKNESS / 2,
    trimForCorner(
      side === "right" ? "front-right" : "front-left",
      corners,
      radius,
    ),
  );
  const innerTrim = trimForCorner(
    side === "right" ? "right-wing-inner" : "left-wing-inner",
    corners,
    radius,
  );
  const length = Math.max(0.05, wingWidth - outerTrim - innerTrim);

  return {
    position: [
      sign * (halfW - outerTrim - length / 2),
      DESK_HEIGHT / 2,
      -wingFrontY - PANEL_INSET - PANEL_THICKNESS / 2,
    ],
    size: [length, DESK_HEIGHT, PANEL_THICKNESS],
  };
}
