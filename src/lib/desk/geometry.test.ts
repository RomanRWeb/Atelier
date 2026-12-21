import { describe, expect, it } from "vitest";
import {
  getDeskBackPanelBox,
  getDeskLegPositions,
  getDeskPanelBoxes,
  getDeskWingPanelBox,
} from "./geometry";
import { createDeskTopGeometry } from "./topGeometry";

const rect = {
  width: 1_600,
  depth: 800,
  left: null,
  right: null,
};

const lRight = {
  ...rect,
  right: { width: 700, depth: 700 },
};

const lLeft = {
  ...rect,
  left: { width: 700, depth: 700 },
};

const pShape = {
  ...rect,
  width: 2_400,
  left: { width: 600, depth: 600 },
  right: { width: 700, depth: 700 },
};

describe("getDeskLegPositions", () => {
  it("places one leg per convex corner", () => {
    expect(getDeskLegPositions(rect)).toHaveLength(4);
    expect(getDeskLegPositions(lRight)).toHaveLength(5);
    expect(getDeskLegPositions(lLeft)).toHaveLength(5);
    expect(getDeskLegPositions(pShape)).toHaveLength(6);
  });

  it("keeps legs inside the rectangle footprint", () => {
    for (const [x, z] of getDeskLegPositions(rect)) {
      expect(Math.abs(x)).toBeLessThan(0.8);
      expect(Math.abs(z)).toBeLessThan(0.4);
    }
  });

  it("insets the П legs from the corners", () => {
    const positions = getDeskLegPositions(pShape);
    const has = (x: number, z: number) =>
      positions.some(
        ([px, pz]) =>
          Math.abs(px - x) < 1e-9 && Math.abs(pz - z) < 1e-9,
      );

    expect(has(1.11, -0.66)).toBe(true);
    expect(has(-1.11, -0.66)).toBe(true);
    expect(has(-1.11, 0.56)).toBe(true);
  });
});

describe("getDeskPanelBoxes", () => {
  it("places two full-depth panels on a rectangle", () => {
    const panels = getDeskPanelBoxes(rect);

    expect(panels).toHaveLength(2);
    expect(panels[0].size[2]).toBeCloseTo(0.8);
    expect(panels[1].size[2]).toBeCloseTo(0.8);
  });

  it("shortens panels for rounded corners", () => {
    const panels = getDeskPanelBoxes({
      ...rect,
      corners: ["front-left", "front-right"],
      outerRadiusMm: 120,
    });

    expect(panels[0].size[2]).toBeCloseTo(0.68);
    expect(panels[0].position[2]).toBeCloseTo(-0.06);
  });

  it("keeps panels inside the rounded edge", () => {
    const radiusMm = 150;
    const panels = getDeskPanelBoxes({
      ...rect,
      corners: ["front-left", "front-right"],
      outerRadiusMm: radiusMm,
    });

    const radius = radiusMm / 1000;
    const halfW = rect.width / 2_000;
    const halfD = rect.depth / 2_000;
    const outerX = Math.abs(panels[0].position[0]) + panels[0].size[0] / 2;
    const dx = Math.abs(outerX - (halfW - radius));
    const edgeZ =
      halfD - radius + Math.sqrt(Math.max(0, radius ** 2 - dx ** 2));
    const panelFront = panels[0].position[2] + panels[0].size[2] / 2;

    expect(panelFront).toBeLessThanOrEqual(edgeZ + 1e-9);
  });

  it("uses one full and one short panel on an L", () => {
    const right = getDeskPanelBoxes(lRight);
    expect(right[0].size[2]).toBeCloseTo(1.5);
    expect(right[1].size[2]).toBeCloseTo(0.8);

    const left = getDeskPanelBoxes(lLeft);
    expect(left[0].size[2]).toBeCloseTo(0.8);
    expect(left[1].size[2]).toBeCloseTo(1.5);
  });

  it("trims the short panel by the main-front corner", () => {
    const right = getDeskPanelBoxes({
      ...lRight,
      corners: ["main-front-left"],
      outerRadiusMm: 120,
    });
    expect(right[0].size[2]).toBeCloseTo(1.5);
    expect(right[1].size[2]).toBeCloseTo(0.68);

    const left = getDeskPanelBoxes({
      ...lLeft,
      corners: ["main-front-right"],
      outerRadiusMm: 120,
    });
    expect(left[0].size[2]).toBeCloseTo(0.68);
    expect(left[1].size[2]).toBeCloseTo(1.5);
  });

  it("uses the depth of each wing on the П-shape", () => {
    const panels = getDeskPanelBoxes(pShape);

    expect(panels).toHaveLength(2);
    expect(panels[0].size[2]).toBeCloseTo(1.5);
    expect(panels[1].size[2]).toBeCloseTo(1.4);
  });
});

describe("getDeskWingPanelBox", () => {
  it("is only available on the side with a wing", () => {
    expect(getDeskWingPanelBox(rect, "right")).toBeNull();
    expect(getDeskWingPanelBox(rect, "left")).toBeNull();
    expect(getDeskWingPanelBox(lRight, "right")).not.toBeNull();
    expect(getDeskWingPanelBox(lRight, "left")).toBeNull();
    expect(getDeskWingPanelBox(lLeft, "left")).not.toBeNull();
    expect(getDeskWingPanelBox(pShape, "left")).not.toBeNull();
    expect(getDeskWingPanelBox(pShape, "right")).not.toBeNull();
  });

  it("sits under the front edge of the wing", () => {
    const box = getDeskWingPanelBox(lRight, "right");

    expect(box?.size[0]).toBeCloseTo(0.665);
    expect(box?.position[0]).toBeCloseTo(0.4325);
    expect(box?.position[2]).toBeCloseTo(0.715);
  });

  it("butts into the wing side panel instead of crossing it", () => {
    const panels = getDeskPanelBoxes(lRight);
    const wing = getDeskWingPanelBox(lRight, "right");
    const sideInner = panels[0].position[0] - panels[0].size[0] / 2;
    const wingOuter = wing!.position[0] + wing!.size[0] / 2;

    expect(wingOuter).toBeCloseTo(sideInner);
  });

  it("trims both ends around rounded corners", () => {
    const box = getDeskWingPanelBox(
      {
        ...lRight,
        corners: ["front-right", "right-wing-inner"],
        outerRadiusMm: 120,
      },
      "right",
    );

    expect(box?.size[0]).toBeCloseTo(0.46);
    expect(box?.position[0]).toBeCloseTo(0.45);
  });

  it("mirrors the trimmed panel for the left wing", () => {
    const box = getDeskWingPanelBox(
      {
        ...lLeft,
        corners: ["front-left", "left-wing-inner"],
        outerRadiusMm: 120,
      },
      "left",
    );

    expect(box?.position[0]).toBeCloseTo(-0.45);
    expect(box?.size[0]).toBeCloseTo(0.46);
  });

  it("places the П wing panels by their own widths and depths", () => {
    const left = getDeskWingPanelBox(pShape, "left");
    const right = getDeskWingPanelBox(pShape, "right");

    expect(left?.size[0]).toBeCloseTo(0.565);
    expect(left?.position[0]).toBeCloseTo(-0.8825);
    expect(left?.position[2]).toBeCloseTo(0.615);
    expect(right?.size[0]).toBeCloseTo(0.665);
    expect(right?.position[2]).toBeCloseTo(0.715);
  });
});

describe("getDeskBackPanelBox", () => {
  it("connects the side panels under the top with the default height", () => {
    const box = getDeskBackPanelBox(rect, { heightMm: 250, offsetMm: 0 });

    expect(box?.size[0]).toBeCloseTo(1.53, 5);
    expect(box?.size[1]).toBeCloseTo(0.25, 5);
    expect(box?.size[2]).toBe(0.03);
    expect(box?.position[1]).toBeCloseTo(0.72 - 0.125, 5);
    expect(box?.position[2]).toBeCloseTo(-0.4 + 0.015, 5);
  });

  it("moves down with the offset and can reach the floor", () => {
    const box = getDeskBackPanelBox(rect, { heightMm: 300, offsetMm: 420 });

    expect(box?.position[1]).toBeCloseTo(0.15, 5);
    expect((box?.position[1] ?? 0) - (box?.size[1] ?? 0) / 2).toBeCloseTo(
      0,
      5,
    );
  });

  it("shifts forward to the trimmed back corners of the side panels", () => {
    const box = getDeskBackPanelBox(
      { ...rect, corners: ["back-left", "back-right"], outerRadiusMm: 120 },
      { heightMm: 250, offsetMm: 0 },
    );

    expect(box?.position[2]).toBeCloseTo(-0.4 + 0.12 + 0.015, 5);
  });
});

describe("createDeskTopGeometry", () => {
  it("builds geometry for every configuration", () => {
    for (const spec of [rect, lRight, lLeft, pShape]) {
      const geometry = createDeskTopGeometry({
        ...spec,
        corners: [],
        outerRadiusMm: 120,
        innerRadiusMm: 120,
      });

      expect(geometry.getAttribute("position").count).toBeGreaterThan(0);
      geometry.dispose();
    }
  });
});
