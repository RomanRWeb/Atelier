import { describe, expect, it } from "vitest";
import {
  clampDepth,
  clampWingDepth,
  clampWingWidth,
  clampWidth,
  getWidthMin,
} from "./constraints";
import type { DeskWings } from "./wings";

const NONE: DeskWings = { left: false, right: false };
const LEFT: DeskWings = { left: true, right: false };
const RIGHT: DeskWings = { left: false, right: true };
const BOTH: DeskWings = { left: true, right: true };

describe("clampWidth", () => {
  it("keeps the rectangle within its own range", () => {
    expect(clampWidth(NONE, 500, 700, 700)).toBe(800);
    expect(clampWidth(NONE, 3_000, 700, 700)).toBe(2_800);
    expect(clampWidth(NONE, 1_600, 700, 700)).toBe(1_600);
  });

  it("reserves the working buffer for a single wing", () => {
    expect(clampWidth(RIGHT, 900, 700, 700)).toBe(1_300);
    expect(clampWidth(RIGHT, 600, 700, 500)).toBe(1_100);
    expect(clampWidth(LEFT, 1_000, 1_200, 700)).toBe(1_800);
    expect(clampWidth(RIGHT, 2_000, 700, 700)).toBe(2_000);
    expect(clampWidth(RIGHT, 3_000, 700, 700)).toBe(2_800);
  });

  it("reserves a 1000 mm niche for the П-shape", () => {
    expect(getWidthMin(BOTH, 500, 500)).toBe(2_000);
    expect(getWidthMin(BOTH, 700, 700)).toBe(2_400);
    expect(clampWidth(BOTH, 1_800, 500, 500)).toBe(2_000);
    expect(clampWidth(BOTH, 1_500, 700, 700)).toBe(2_400);
    expect(clampWidth(BOTH, 2_500, 1_200, 1_200)).toBe(2_800);
  });
});

describe("clampDepth", () => {
  it("limits the main depth", () => {
    expect(clampDepth(NONE, 400, 700, 700)).toBe(500);
    expect(clampDepth(NONE, 1_500, 700, 700)).toBe(1_200);
  });

  it("lets the total depth limit the main part", () => {
    expect(clampDepth(RIGHT, 1_200, 0, 1_000)).toBe(1_000);
    expect(clampDepth(RIGHT, 1_200, 0, 500)).toBe(1_200);
    expect(clampDepth(RIGHT, 1_300, 0, 1_200)).toBe(800);
    expect(clampDepth(RIGHT, 400, 0, 1_200)).toBe(500);
  });

  it("uses the deeper wing for the П-shape", () => {
    expect(clampDepth(BOTH, 1_200, 1_000, 700)).toBe(1_000);
    expect(clampDepth(BOTH, 1_000, 600, 1_200)).toBe(800);
    expect(clampDepth(BOTH, 400, 1_200, 1_200)).toBe(500);
  });
});

describe("clampWingWidth", () => {
  it("keeps a single wing within the main width minus the buffer", () => {
    expect(clampWingWidth(RIGHT, "right", 1_600, 1_200, 700)).toBe(1_000);
    expect(clampWingWidth(RIGHT, "right", 1_600, 300, 700)).toBe(500);
    expect(clampWingWidth(RIGHT, "right", 1_100, 1_000, 700)).toBe(500);
    expect(clampWingWidth(RIGHT, "right", 2_400, 1_200, 700)).toBe(1_200);
  });

  it("leaves room for the other wing and the niche in the П-shape", () => {
    expect(clampWingWidth(BOTH, "right", 2_400, 1_200, 700)).toBe(700);
    expect(clampWingWidth(BOTH, "left", 2_800, 1_200, 1_000)).toBe(800);
    expect(clampWingWidth(BOTH, "left", 2_000, 1_000, 500)).toBe(500);
  });

  it("clamps an inactive wing only to the global limits", () => {
    expect(clampWingWidth(NONE, "left", 600, 900, 700)).toBe(900);
    expect(clampWingWidth(NONE, "left", 600, 1_300, 700)).toBe(1_200);
  });
});

describe("clampWingDepth", () => {
  it("lets the total depth limit the wing", () => {
    expect(clampWingDepth(1_000, 1_500)).toBe(1_000);
    expect(clampWingDepth(1_000, 300)).toBe(500);
    expect(clampWingDepth(800, 1_500)).toBe(1_200);
    expect(clampWingDepth(1_200, 1_500)).toBe(800);
  });
});

describe("10 mm step quantization", () => {
  it("snaps every dimension to the input step before clamping", () => {
    expect(clampWidth(NONE, 1_234, 700, 700)).toBe(1_230);
    expect(clampWidth(RIGHT, 1_006, 700, 700)).toBe(1_300);
    expect(clampDepth(NONE, 845, 700, 700)).toBe(850);
    expect(clampWingWidth(RIGHT, "right", 1_600, 655, 700)).toBe(660);
    expect(clampWingWidth(NONE, "left", 600, 1_234, 700)).toBe(1_200);
    expect(clampWingDepth(800, 655)).toBe(660);
  });
});
