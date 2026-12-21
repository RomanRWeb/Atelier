import { describe, expect, it } from "vitest";
import type { CornerId } from "./corners";
import {
  calcDeskPrice,
  deskArea,
  getDeskMaterial,
  getDeskSupport,
  getPedestalLimit,
  totalDepth,
} from "./options";

const base = {
  width: 1_600,
  depth: 800,
  left: null,
  right: null,
  material: "oak",
  support: "legs",
  rounding: false,
  corners: [] as CornerId[],
  wingPanelLeft: false,
  wingPanelRight: false,
};

const lRight = {
  ...base,
  right: { width: 700, depth: 700 },
};

const pShape = {
  ...base,
  width: 2_400,
  left: { width: 600, depth: 600 },
  right: { width: 700, depth: 700 },
};

describe("deskArea", () => {
  it("counts the rectangle", () => {
    expect(deskArea(base)).toBeCloseTo(1.28);
  });

  it("counts the L", () => {
    expect(deskArea(lRight)).toBeCloseTo(1.77);
  });

  it("counts both wings of the П", () => {
    expect(deskArea(pShape)).toBeCloseTo(2.77);
  });
});

describe("calcDeskPrice", () => {
  it("prices a basic rectangle", () => {
    expect(calcDeskPrice(base)).toBe(27_500);
  });

  it("charges per rounded corner", () => {
    expect(
      calcDeskPrice({
        ...base,
        support: "panel",
        rounding: true,
        corners: ["front-left", "front-right"],
      }),
    ).toBe(34_400);
  });

  it("charges the inner corner differently", () => {
    expect(
      calcDeskPrice({
        ...lRight,
        rounding: true,
        corners: ["inner-right"],
      }),
    ).toBe(38_200);
  });

  it("charges two inner corners of the П", () => {
    expect(
      calcDeskPrice({
        ...pShape,
        rounding: true,
        corners: ["inner-left", "inner-right"],
      }),
    ).toBe(58_000);
  });

  it("ignores corners that do not exist on the configuration", () => {
    expect(
      calcDeskPrice({
        ...base,
        rounding: true,
        corners: ["inner-right"],
      }),
    ).toBe(27_500);
  });

  it("charges a duplicated corner only once", () => {
    expect(
      calcDeskPrice({
        ...base,
        rounding: true,
        corners: ["front-left", "front-left"],
      }),
    ).toBe(28_700);
  });

  it("ignores corners when rounding is off", () => {
    expect(
      calcDeskPrice({
        ...lRight,
        corners: ["inner-right"],
      }),
    ).toBe(36_400);
  });

  it("prices the L with panels", () => {
    expect(calcDeskPrice({ ...lRight, support: "panel" })).toBe(40_900);
  });

  it("adds each wing panel only with panel support", () => {
    expect(
      calcDeskPrice({
        ...lRight,
        support: "panel",
        wingPanelRight: true,
      }),
    ).toBe(44_400);

    expect(
      calcDeskPrice({ ...lRight, wingPanelRight: true }),
    ).toBe(36_400);
  });

  it("counts both П wing panels", () => {
    expect(
      calcDeskPrice({
        ...pShape,
        support: "panel",
        wingPanelLeft: true,
        wingPanelRight: true,
      }),
    ).toBe(65_900);
  });
});

describe("pedestal price", () => {
  it("adds the carcass, two drawers and handles", () => {
    expect(
      calcDeskPrice({
        ...base,
        pedestals: [
          {
            width: 450,
            depth: 500,
            handle: "profile",
            material: null,
          },
        ],
      }),
    ).toBe(43_100);
  });

  it("drops the handle fee for push-to-open fronts", () => {
    expect(
      calcDeskPrice({
        ...base,
        pedestals: [
          {
            width: 450,
            depth: 500,
            handle: "none",
            material: null,
          },
        ],
      }),
    ).toBe(42_500);
  });

  it("uses the facade material for the fronts", () => {
    expect(
      calcDeskPrice({
        ...base,
        pedestals: [
          {
            width: 450,
            depth: 500,
            handle: "profile",
            material: "walnut",
          },
        ],
      }),
    ).toBe(44_300);
  });

  it("prices doors, shelves and only the fronts that exist", () => {
    expect(
      calcDeskPrice({
        ...base,
        pedestals: [
          {
            width: 450,
            depth: 500,
            handle: "knob",
            material: null,
            rows: [
              { height: 330, kind: "door" },
              { height: 330, kind: "shelf" },
            ],
          },
        ],
      }),
    ).toBe(37_800);

    expect(
      calcDeskPrice({
        ...base,
        pedestals: [
          {
            width: 450,
            depth: 500,
            handle: "profile",
            material: null,
            rows: [
              { height: 330, kind: "shelf" },
              { height: 330, kind: "shelf" },
            ],
          },
        ],
      }),
    ).toBe(33_300);
  });

  it("adds the suspended mount fee", () => {
    expect(
      calcDeskPrice({
        ...base,
        pedestals: [
          {
            width: 450,
            depth: 500,
            handle: "profile",
            material: null,
            suspended: true,
          },
        ],
      }),
    ).toBe(44_600);
  });

  it("adds the back panel only on side-panel supports", () => {
    expect(
      calcDeskPrice({ ...base, support: "panel", backPanel: true }),
    ).toBe(36_500);
    expect(
      calcDeskPrice({ ...base, support: "panel", backPanel: false }),
    ).toBe(32_000);
    expect(calcDeskPrice({ ...base, support: "legs", backPanel: true })).toBe(
      27_500,
    );
  });

  it("sums every pedestal and shares the facade material", () => {
    const pedestal = {
      width: 450,
      depth: 500,
      handle: "profile" as const,
      material: null,
    };

    expect(
      calcDeskPrice({ ...base, pedestals: [pedestal, pedestal] }),
    ).toBe(58_600);

    expect(
      calcDeskPrice({
        ...base,
        pedestals: [
          { ...pedestal, material: "walnut" },
          { ...pedestal, material: "walnut" },
        ],
      }),
    ).toBe(61_000);
  });
});

describe("getPedestalLimit", () => {
  it("allows two under the base plus one per active wing", () => {
    expect(getPedestalLimit({ left: false, right: false })).toBe(2);
    expect(getPedestalLimit({ left: true, right: false })).toBe(3);
    expect(getPedestalLimit({ left: false, right: true })).toBe(3);
    expect(getPedestalLimit({ left: true, right: true })).toBe(4);
  });
});

describe("totalDepth", () => {
  it("uses the deeper wing", () => {
    expect(totalDepth(lRight)).toBe(1_500);
    expect(totalDepth(base)).toBe(800);
    expect(totalDepth(pShape)).toBe(1_500);
  });
});

describe("fallbacks", () => {
  it("returns the first option for unknown ids", () => {
    expect(getDeskMaterial("unknown").id).toBe("oak");
    expect(getDeskSupport("unknown").id).toBe("legs");
  });
});
