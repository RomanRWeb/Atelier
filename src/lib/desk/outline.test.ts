import { describe, expect, it } from "vitest";
import {
  buildDeskOutline,
  getCornerHighlights,
  getDeskCornerPoints,
  type OutlineSegment,
} from "./outline";

const rect = {
  widthMm: 1_600,
  depthMm: 800,
  leftWing: null,
  rightWing: null,
};

const lRight = {
  ...rect,
  rightWing: { widthMm: 700, depthMm: 700 },
};

const lLeft = {
  ...rect,
  leftWing: { widthMm: 700, depthMm: 700 },
};

const pShape = {
  ...rect,
  widthMm: 2_400,
  leftWing: { widthMm: 600, depthMm: 600 },
  rightWing: { widthMm: 700, depthMm: 700 },
};

function arcs(segments: OutlineSegment[]) {
  return segments.filter(
    (segment): segment is Extract<OutlineSegment, { type: "arc" }> =>
      segment.type === "arc",
  );
}

describe("buildDeskOutline", () => {
  it("builds a sharp rectangle", () => {
    const outline = buildDeskOutline({
      ...rect,
      corners: [],
      outerRadiusMm: 120,
      innerRadiusMm: 120,
    });

    expect(outline.start).toEqual([-0.8, 0.4]);
    expect(outline.segments).toHaveLength(3);
    expect(outline.segments.every((segment) => segment.type === "line")).toBe(
      true,
    );
    expect(outline.segments.at(-1)).toEqual({
      type: "line",
      to: [-0.8, -0.4],
    });
  });

  it("rounds only the selected rectangle corner", () => {
    const outline = buildDeskOutline({
      ...rect,
      corners: ["front-left"],
      outerRadiusMm: 120,
      innerRadiusMm: 120,
    });
    const [arc] = arcs(outline.segments);

    expect(arcs(outline.segments)).toHaveLength(1);
    expect(arc.radius).toBeCloseTo(0.12);
    expect(arc.clockwise).toBe(true);
    expect(arc.to[0]).toBeCloseTo(-0.8);
    expect(arc.to[1]).toBeCloseTo(-0.28);
  });

  it("rounds an outer corner of the П-shape", () => {
    const outline = buildDeskOutline({
      ...pShape,
      corners: ["front-left"],
      outerRadiusMm: 100,
      innerRadiusMm: 120,
    });
    const [arc] = arcs(outline.segments);

    expect(arc.clockwise).toBe(true);
    expect(arc.to[0]).toBeCloseTo(-1.2);
    expect(arc.to[1]).toBeCloseTo(-0.55);
    expect(arc.center[0]).toBeCloseTo(-1.1);
    expect(arc.center[1]).toBeCloseTo(-0.55);
  });

  it("fills the inner П corner with a quarter circle", () => {
    const outline = buildDeskOutline({
      ...pShape,
      corners: ["inner-left"],
      outerRadiusMm: 120,
      innerRadiusMm: 200,
    });
    const [arc] = arcs(outline.segments);

    expect(arc.clockwise).toBe(false);
    expect(arc.radius).toBeCloseTo(0.2);
    expect(arc.to[0]).toBeCloseTo(-0.6);
    expect(arc.to[1]).toBeCloseTo(-0.25);
  });
});

describe("getDeskCornerPoints", () => {
  it("returns the corners of each configuration", () => {
    expect(getDeskCornerPoints(rect)).toHaveLength(4);
    expect(getDeskCornerPoints(lRight)).toHaveLength(6);
    expect(getDeskCornerPoints(lLeft)).toHaveLength(6);
    expect(getDeskCornerPoints(pShape)).toHaveLength(8);
  });

  it("keeps the physical ids on a rectangle", () => {
    expect(getDeskCornerPoints(rect).map((corner) => corner.id)).toEqual([
      "back-left",
      "back-right",
      "front-right",
      "front-left",
    ]);
  });

  it("uses physical sides for both L orientations", () => {
    expect(getDeskCornerPoints(lRight).map((corner) => corner.id)).toEqual([
      "back-left",
      "back-right",
      "front-right",
      "right-wing-inner",
      "inner-right",
      "main-front-left",
    ]);
    expect(getDeskCornerPoints(lLeft).map((corner) => corner.id)).toEqual([
      "back-left",
      "back-right",
      "main-front-right",
      "inner-left",
      "left-wing-inner",
      "front-left",
    ]);
  });

  it("places the П wings at their own depths", () => {
    const points = getDeskCornerPoints(pShape);
    const find = (id: string) => {
      const corner = points.find((item) => item.id === id);
      expect(corner).toBeDefined();
      return corner!.point;
    };
    const near = (actual: [number, number], expected: [number, number]) => {
      expect(actual[0]).toBeCloseTo(expected[0]);
      expect(actual[1]).toBeCloseTo(expected[1]);
    };

    near(find("back-left"), [-1.2, 0.75]);
    near(find("front-right"), [1.2, -0.75]);
    near(find("right-wing-inner"), [0.5, -0.75]);
    near(find("inner-right"), [0.5, -0.05]);
    near(find("inner-left"), [-0.6, -0.05]);
    near(find("left-wing-inner"), [-0.6, -0.65]);
    near(find("front-left"), [-1.2, -0.65]);
  });
});

describe("getCornerHighlights", () => {
  it("draws a tail-arc-tail bracket for a rounded rectangle corner", () => {
    const [highlight] = getCornerHighlights({
      ...rect,
      corners: ["front-right"],
      outerRadiusMm: 120,
      innerRadiusMm: 120,
    });
    const [arc] = arcs(highlight.segments);
    const last = highlight.segments.at(-1);

    expect(highlight.id).toBe("front-right");
    expect(highlight.start[0]).toBeCloseTo(0.8);
    expect(highlight.start[1]).toBeCloseTo(-0.13);
    expect(highlight.segments.map((segment) => segment.type)).toEqual([
      "line",
      "arc",
      "line",
    ]);
    expect(arc.radius).toBeCloseTo(0.12);
    expect(last?.type).toBe("line");
    expect(last?.to[0]).toBeCloseTo(0.53);
    expect(last?.to[1]).toBeCloseTo(-0.4);
  });

  it("uses the longer tails around an inner corner", () => {
    const [highlight] = getCornerHighlights({
      ...pShape,
      corners: ["inner-left"],
      outerRadiusMm: 120,
      innerRadiusMm: 200,
    });
    const [arc] = arcs(highlight.segments);
    const last = highlight.segments.at(-1);

    expect(highlight.start[0]).toBeCloseTo(-0.2);
    expect(highlight.start[1]).toBeCloseTo(-0.05);
    expect(arc.radius).toBeCloseTo(0.2);
    expect(arc.clockwise).toBe(false);
    expect(last?.to[0]).toBeCloseTo(-0.6);
    expect(last?.to[1]).toBeCloseTo(-0.45);
  });

  it("skips corners that are not selected", () => {
    expect(
      getCornerHighlights({
        ...pShape,
        corners: [],
        outerRadiusMm: 120,
        innerRadiusMm: 120,
      }),
    ).toEqual([]);
  });
});
