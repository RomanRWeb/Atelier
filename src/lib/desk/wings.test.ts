import { describe, expect, it } from "vitest";
import {
  getMaxWingDepth,
  getShapeFromWings,
  getSingleWing,
  getTotalDepth,
  getWingSides,
} from "./wings";

describe("wings", () => {
  it("derives the shape from the enabled wings", () => {
    expect(getShapeFromWings({ left: false, right: false })).toBe("rect");
    expect(getShapeFromWings({ left: true, right: false })).toBe("l");
    expect(getShapeFromWings({ left: false, right: true })).toBe("l");
    expect(getShapeFromWings({ left: true, right: true })).toBe("p");
  });

  it("reports the single wing and the enabled sides", () => {
    expect(getSingleWing({ left: false, right: false })).toBeNull();
    expect(getSingleWing({ left: true, right: false })).toBe("left");
    expect(getSingleWing({ left: false, right: true })).toBe("right");
    expect(getSingleWing({ left: true, right: true })).toBeNull();
    expect(getWingSides({ left: true, right: true })).toEqual([
      "left",
      "right",
    ]);
  });

  it("uses the deeper wing for the total depth", () => {
    const spec = {
      width: 2_400,
      depth: 800,
      left: { width: 600, depth: 600 },
      right: { width: 700, depth: 700 },
    };

    expect(getTotalDepth(spec)).toBe(1_500);
    expect(getMaxWingDepth(spec)).toBe(700);
    expect(
      getTotalDepth({ width: 1_600, depth: 800, left: null, right: null }),
    ).toBe(800);
  });
});
