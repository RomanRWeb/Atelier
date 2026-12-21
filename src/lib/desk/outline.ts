import type { CornerGroup, CornerId } from "./corners";

export type Point = [number, number];

export type OutlineSegment =
  | { type: "line"; to: Point }
  | {
      type: "arc";
      center: Point;
      radius: number;
      startAngle: number;
      endAngle: number;
      clockwise: boolean;
      to: Point;
    };

export type DeskOutline = {
  start: Point;
  segments: OutlineSegment[];
};

export type CornerPoint = {
  id: CornerId;
  group: CornerGroup;
  point: Point;
};

export type WingGeometry = {
  widthMm: number;
  depthMm: number;
};

export type OutlineInput = {
  widthMm: number;
  depthMm: number;
  leftWing: WingGeometry | null;
  rightWing: WingGeometry | null;
  corners: CornerId[];
  outerRadiusMm: number;
  innerRadiusMm: number;
};

export type CornerPointsInput = Pick<
  OutlineInput,
  "widthMm" | "depthMm" | "leftWing" | "rightWing"
>;

type PreparedCorner = {
  entry: Point;
  exit: Point;
  arc: OutlineSegment | null;
  directionIn: Point;
  directionOut: Point;
};

export type CornerHighlight = {
  id: CornerId;
  start: Point;
  segments: OutlineSegment[];
};

export type HighlightLengthsMm = {
  outer: number;
  inner: number;
};

function getBaseCorners(input: CornerPointsInput): CornerPoint[] {
  const halfW = input.widthMm / 2000;
  const depth = input.depthMm / 1000;
  const left = input.leftWing;
  const right = input.rightWing;

  if (!left && !right) {
    const halfD = depth / 2;

    return [
      { id: "back-left", group: "outer", point: [-halfW, halfD] },
      { id: "back-right", group: "outer", point: [halfW, halfD] },
      { id: "front-right", group: "outer", point: [halfW, -halfD] },
      { id: "front-left", group: "outer", point: [-halfW, -halfD] },
    ];
  }

  const leftW = left ? left.widthMm / 1000 : 0;
  const leftD = left ? left.depthMm / 1000 : 0;
  const rightW = right ? right.widthMm / 1000 : 0;
  const rightD = right ? right.depthMm / 1000 : 0;
  const totalDepth = depth + Math.max(leftD, rightD);
  const halfD = totalDepth / 2;
  const mainFrontY = halfD - depth;
  const rightFrontY = mainFrontY - rightD;
  const leftFrontY = mainFrontY - leftD;

  const points: CornerPoint[] = [
    { id: "back-left", group: "outer", point: [-halfW, halfD] },
    { id: "back-right", group: "outer", point: [halfW, halfD] },
  ];

  if (right) {
    points.push(
      { id: "front-right", group: "outer", point: [halfW, rightFrontY] },
      {
        id: "right-wing-inner",
        group: "outer",
        point: [halfW - rightW, rightFrontY],
      },
      {
        id: "inner-right",
        group: "inner",
        point: [halfW - rightW, mainFrontY],
      },
    );
  } else {
    points.push({
      id: "main-front-right",
      group: "outer",
      point: [halfW, mainFrontY],
    });
  }

  if (left) {
    points.push(
      {
        id: "inner-left",
        group: "inner",
        point: [-halfW + leftW, mainFrontY],
      },
      {
        id: "left-wing-inner",
        group: "outer",
        point: [-halfW + leftW, leftFrontY],
      },
      { id: "front-left", group: "outer", point: [-halfW, leftFrontY] },
    );
  } else if (right) {
    points.push({
      id: "main-front-left",
      group: "outer",
      point: [-halfW, mainFrontY],
    });
  } else {
    points.push({
      id: "front-left",
      group: "outer",
      point: [-halfW, mainFrontY],
    });
  }

  return points;
}

/** Corner points in shape space, one per vertex of the outline. */
export function getDeskCornerPoints(input: CornerPointsInput): CornerPoint[] {
  return getBaseCorners(input);
}

function normalize([x, y]: Point): Point {
  const length = Math.hypot(x, y) || 1;
  return [x / length, y / length];
}

function prepareCorners(input: OutlineInput): PreparedCorner[] {
  const corners = getBaseCorners(input);
  const count = corners.length;

  return corners.map((corner, index) => {
    const previous = corners[(index - 1 + count) % count];
    const next = corners[(index + 1) % count];
    const selected = input.corners.includes(corner.id);
    const radius =
      (corner.group === "inner"
        ? input.innerRadiusMm
        : input.outerRadiusMm) / 1000;

    const directionIn = normalize([
      corner.point[0] - previous.point[0],
      corner.point[1] - previous.point[1],
    ]);
    const directionOut = normalize([
      next.point[0] - corner.point[0],
      next.point[1] - corner.point[1],
    ]);

    if (!selected || radius <= 0.001) {
      return {
        entry: corner.point,
        exit: corner.point,
        arc: null,
        directionIn,
        directionOut,
      };
    }

    const entry: Point = [
      corner.point[0] - directionIn[0] * radius,
      corner.point[1] - directionIn[1] * radius,
    ];
    const exit: Point = [
      corner.point[0] + directionOut[0] * radius,
      corner.point[1] + directionOut[1] * radius,
    ];

    let center: Point;
    let clockwise: boolean;

    if (corner.group === "outer") {
      // Clockwise polygon: the interior is on the right of the direction.
      const inward: Point = [directionIn[1], -directionIn[0]];
      center = [
        entry[0] + inward[0] * radius,
        entry[1] + inward[1] * radius,
      ];
      clockwise = true;
    } else {
      // Concave corner: fill the notch with a quarter circle.
      const inward: Point = [-directionIn[1], directionIn[0]];
      center = [
        entry[0] + inward[0] * radius,
        entry[1] + inward[1] * radius,
      ];
      clockwise = false;
    }

    return {
      entry,
      exit,
      directionIn,
      directionOut,
      arc: {
        type: "arc",
        center,
        radius,
        startAngle: Math.atan2(
          entry[1] - center[1],
          entry[0] - center[0],
        ),
        endAngle: Math.atan2(exit[1] - center[1], exit[0] - center[0]),
        clockwise,
        to: exit,
      },
    };
  });
}

/**
 * Builds the desk outline in metres. Base polygons are clockwise; convex
 * corners are rounded outward, concave corners are filled with a quarter
 * circle (variant A).
 */
export function buildDeskOutline(input: OutlineInput): DeskOutline {
  const prepared = prepareCorners(input);
  const start = prepared[0].entry;
  const segments: OutlineSegment[] = [];

  for (let index = 0; index < prepared.length; index += 1) {
    const item = prepared[index];

    if (index > 0) {
      segments.push({ type: "line", to: item.entry });
    }
    if (item.arc) {
      segments.push(item.arc);
    }
  }

  return { start, segments };
}

/**
 * Brackets for the selected corners: a straight tail along each adjacent
 * edge, the fillet arc itself, and the second tail. Tails are measured from
 * the tangent points and never run into the neighbouring corner.
 */
export function getCornerHighlights(
  input: OutlineInput,
  lengthsMm: HighlightLengthsMm = { outer: 150, inner: 200 },
): CornerHighlight[] {
  const corners = getBaseCorners(input);
  const prepared = prepareCorners(input);
  const count = corners.length;

  const highlights: CornerHighlight[] = [];

  corners.forEach((corner, index) => {
    if (!input.corners.includes(corner.id)) return;

    const item = prepared[index];
    const previousExit = prepared[(index - 1 + count) % count].exit;
    const nextEntry = prepared[(index + 1) % count].entry;
    const tail =
      (corner.group === "inner" ? lengthsMm.inner : lengthsMm.outer) / 1000;

    const incomingSpan = Math.hypot(
      item.entry[0] - previousExit[0],
      item.entry[1] - previousExit[1],
    );
    const outgoingSpan = Math.hypot(
      nextEntry[0] - item.exit[0],
      nextEntry[1] - item.exit[1],
    );
    const inLength = Math.min(tail, incomingSpan);
    const outLength = Math.min(tail, outgoingSpan);

    const start: Point = [
      item.entry[0] - item.directionIn[0] * inLength,
      item.entry[1] - item.directionIn[1] * inLength,
    ];
    const end: Point = [
      item.exit[0] + item.directionOut[0] * outLength,
      item.exit[1] + item.directionOut[1] * outLength,
    ];

    const segments: OutlineSegment[] = [{ type: "line", to: item.entry }];
    if (item.arc) segments.push(item.arc);
    segments.push({ type: "line", to: end });

    highlights.push({ id: corner.id, start, segments });
  });

  return highlights;
}
