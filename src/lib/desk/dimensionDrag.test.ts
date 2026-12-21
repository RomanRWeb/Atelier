import { describe, expect, it } from "vitest";
import {
  getDimensionHandleFactor,
  getDimensionKeyDirection,
  getSteppedDimensionValue,
  resolveDimensionDrag,
} from "./dimensionDrag";

const bounds = { min: 800, max: 2_800, step: 10 };

describe("resolveDimensionDrag", () => {
  it("rounds the dragged value to the 10 mm grid", () => {
    expect(resolveDimensionDrag(1_600, 2.4, 10, 1, bounds)).toEqual({
      desired: 1_620,
      value: 1_620,
    });
    expect(resolveDimensionDrag(1_600, 2.6, 10, 1, bounds)).toEqual({
      desired: 1_630,
      value: 1_630,
    });
  });

  it("expands both sides of a symmetric width handle", () => {
    expect(resolveDimensionDrag(1_600, 10, 10, 2, bounds)).toEqual({
      desired: 1_800,
      value: 1_800,
    });
    expect(resolveDimensionDrag(1_600, -10, 10, -2, bounds)).toEqual({
      desired: 1_800,
      value: 1_800,
    });
  });

  it("keeps the unclamped desired value for the clamp notice", () => {
    expect(resolveDimensionDrag(800, -100, 10, 1, bounds)).toEqual({
      desired: -200,
      value: 800,
    });
    expect(resolveDimensionDrag(2_800, 100, 10, 1, bounds)).toEqual({
      desired: 3_800,
      value: 2_800,
    });
  });

  it("supports an inverted factor, e.g. dragging up increases depth", () => {
    expect(resolveDimensionDrag(1_600, -10, 10, -1, bounds)).toEqual({
      desired: 1_700,
      value: 1_700,
    });
    expect(resolveDimensionDrag(1_600, 10, 10, -1, bounds)).toEqual({
      desired: 1_500,
      value: 1_500,
    });
  });
});

describe("getDimensionHandleFactor", () => {
  it("maps handle kinds and sides to their drag directions", () => {
    expect(getDimensionHandleFactor("width", "left")).toBe(1);
    expect(getDimensionHandleFactor("width", "right")).toBe(1);
    expect(getDimensionHandleFactor("depth")).toBe(-1);
    expect(getDimensionHandleFactor("wingWidth", "left")).toBe(1);
    expect(getDimensionHandleFactor("wingWidth", "right")).toBe(-1);
    expect(getDimensionHandleFactor("wingDepth", "left")).toBe(1);
    expect(getDimensionHandleFactor("wingDepth", "right")).toBe(1);
  });
});

describe("getDimensionKeyDirection", () => {
  it("matches keyboard arrows with the drag direction on each axis", () => {
    expect(getDimensionKeyDirection("x", 1, "ArrowRight")).toBe(1);
    expect(getDimensionKeyDirection("x", 1, "ArrowLeft")).toBe(-1);
    expect(getDimensionKeyDirection("x", -1, "ArrowLeft")).toBe(1);
    expect(getDimensionKeyDirection("x", -1, "ArrowRight")).toBe(-1);
    expect(getDimensionKeyDirection("y", -1, "ArrowUp")).toBe(1);
    expect(getDimensionKeyDirection("y", -1, "ArrowDown")).toBe(-1);
    expect(getDimensionKeyDirection("y", 1, "ArrowDown")).toBe(1);
    expect(getDimensionKeyDirection("y", 1, "ArrowUp")).toBe(-1);
  });

  it("ignores unrelated keys", () => {
    expect(getDimensionKeyDirection("x", 1, "Enter")).toBe(0);
    expect(getDimensionKeyDirection("y", 1, " ")).toBe(0);
  });
});

describe("getSteppedDimensionValue", () => {
  it("steps by 10 mm and snaps off-grid values to the grid", () => {
    expect(getSteppedDimensionValue(1_600, 1, false, bounds)).toBe(1_610);
    expect(getSteppedDimensionValue(1_603, -1, false, bounds)).toBe(1_590);
  });

  it("uses a 50 mm step while Shift is held", () => {
    expect(getSteppedDimensionValue(1_600, 1, true, bounds)).toBe(1_650);
    expect(getSteppedDimensionValue(1_600, -1, true, bounds)).toBe(1_550);
  });
});
