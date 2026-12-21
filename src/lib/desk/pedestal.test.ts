import { describe, expect, it } from "vitest";
import {
  createPedestalData,
  type PedestalData,
  type PedestalInstance,
} from "./options";
import {
  clampPedestalCenterToTop,
  findFreePosition,
  findPedestalPosition,
  findPresetPlacement,
  getActiveLegPositions,
  getAttachedPedestalSide,
  getPedestalFacing,
  getPedestalRect,
  getTopPolygonMm,
  isPedestalCenterInsideTop,
  resolvePedestalList,
  resolvePedestalPosition,
  snapPedestal,
  validatePedestal,
  type PedestalPlacement,
  type PedestalScene,
} from "./pedestal";

const rectSpec = { width: 1_600, depth: 800, left: null, right: null };
const lRightSpec = {
  ...rectSpec,
  right: { width: 700, depth: 700 },
};
const lLeftSpec = {
  ...rectSpec,
  left: { width: 700, depth: 700 },
};
const pSpec = {
  width: 2_400,
  depth: 800,
  left: { width: 600, depth: 600 },
  right: { width: 700, depth: 700 },
};

let nextId = 1;

function placement(
  x: number,
  z: number,
  width = 450,
  depth = 500,
): PedestalPlacement {
  return { x, z, width, depth };
}

function pedestal(
  x: number,
  z: number,
  width = 450,
  depth = 500,
  patch: Partial<PedestalData> = {},
): PedestalInstance {
  return {
    ...createPedestalData({ x, z, width, depth, ...patch }),
    id: nextId++,
  };
}

function scene(
  spec: PedestalScene["spec"],
  patch: Partial<Omit<PedestalScene, "spec" | "pedestals">> & {
    pedestals?: PedestalInstance[];
  } = {},
): PedestalScene {
  const { pedestals = [], ...rest } = patch;

  return {
    spec,
    corners: [],
    outerRadiusMm: 120,
    innerRadiusMm: 120,
    support: "legs",
    wingPanelLeft: false,
    wingPanelRight: false,
    pedestals,
    ...rest,
  };
}

describe("getPedestalFacing", () => {
  it("faces forward on a rectangle anywhere", () => {
    expect(getPedestalFacing(rectSpec, 500, 0)).toBe("front");
    expect(getPedestalFacing(rectSpec, 0, -300)).toBe("front");
  });

  it("turns into the niche under an L wing", () => {
    expect(getPedestalFacing(lRightSpec, 300, 200)).toBe("left");
    expect(getPedestalFacing(lLeftSpec, -300, 200)).toBe("right");
    expect(getPedestalFacing(lRightSpec, 300, 0)).toBe("front");
  });

  it("turns into the central niche under a П wing", () => {
    expect(getPedestalFacing(pSpec, 800, 400)).toBe("left");
    expect(getPedestalFacing(pSpec, -800, 400)).toBe("right");
    expect(getPedestalFacing(pSpec, 800, 0)).toBe("front");
  });
});

describe("getPedestalRect", () => {
  it("swaps footprint axes when drawers face sideways", () => {
    const front = getPedestalRect(rectSpec, placement(0, 0, 450, 500));
    expect(front.rect.halfW).toBe(225);
    expect(front.rect.halfD).toBe(250);

    const side = getPedestalRect(pSpec, placement(800, 400, 450, 500));
    expect(side.facing).toBe("left");
    expect(side.rect.halfW).toBe(250);
    expect(side.rect.halfD).toBe(225);
  });
});

describe("validatePedestal", () => {
  it("accepts a pedestal inside the base between the legs", () => {
    expect(
      validatePedestal(scene(rectSpec), pedestal(0, 0)),
    ).toEqual({ valid: true, facing: "front" });
  });

  it("reserves the opening depth in front of the facades", () => {
    expect(
      validatePedestal(scene(rectSpec), pedestal(535, 0)),
    ).toEqual({
      valid: false,
      facing: "front",
      reason: "front-blocked",
    });

    expect(
      validatePedestal(
        scene(rectSpec),
        pedestal(535, 0, 450, 500, { legsMode: "merge" }),
      ),
    ).toEqual({ valid: true, facing: "front" });
  });

  it("turns the opening zone with a manual facing", () => {
    expect(
      validatePedestal(
        scene(rectSpec),
        pedestal(0, 0, 450, 500, { facing: "left" }),
      ),
    ).toEqual({ valid: true, facing: "left" });

    expect(
      validatePedestal(
        scene(rectSpec),
        pedestal(535, 0, 450, 500, { facing: "back" }),
      ),
    ).toMatchObject({
      valid: false,
      facing: "back",
      reason: "front-blocked",
    });
  });

  it("rejects a pedestal outside the top", () => {
    expect(
      validatePedestal(scene(rectSpec), pedestal(700, 0)),
    ).toEqual({
      valid: false,
      facing: "front",
      reason: "outside",
    });
  });

  it("respects rounded top corners", () => {
    const base = scene(rectSpec, { support: "panel" });
    expect(validatePedestal(base, pedestal(500, 100)).valid).toBe(true);

    const rounded = scene(rectSpec, {
      support: "panel",
      corners: ["front-right"],
      outerRadiusMm: 150,
    });
    expect(validatePedestal(rounded, pedestal(500, 100))).toMatchObject({
      valid: false,
      reason: "outside",
    });
  });

  it("rejects collisions with side panels", () => {
    const result = validatePedestal(
      scene(rectSpec, { support: "panel" }),
      pedestal(545, 0),
    );

    expect(result).toMatchObject({ valid: false, reason: "panels" });
  });

  it("rejects collisions with legs on a shallower desk", () => {
    const shallow = { ...rectSpec, depth: 700 };
    const result = validatePedestal(scene(shallow), pedestal(535, 0));

    expect(result).toMatchObject({ valid: false, reason: "legs" });
  });

  it("rejects collisions with wing panels", () => {
    const base = scene(lRightSpec, {
      support: "panel",
      wingPanelRight: true,
    });
    const result = validatePedestal(base, pedestal(400, 480));

    expect(result).toMatchObject({ valid: false, reason: "wing-panels" });
  });

  it("includes the inner fillet in the top polygon", () => {
    const sharp = scene(lRightSpec, {
      support: "panel",
      corners: ["inner-right"],
      innerRadiusMm: 0,
    });
    const filled = { ...sharp, innerRadiusMm: 180 };

    expect(getTopPolygonMm(filled).length).toBeGreaterThan(
      getTopPolygonMm(sharp).length,
    );
    expect(getTopPolygonMm(filled)).not.toEqual(getTopPolygonMm(sharp));
  });

  it("accepts a pedestal under a П wing facing the niche", () => {
    const result = validatePedestal(
      scene(pSpec, { support: "panel" }),
      pedestal(800, 400),
    );

    expect(result).toEqual({ valid: true, facing: "left" });
  });

  it("rejects a pedestal crossing the back panel", () => {
    const deep = { ...rectSpec, depth: 1_000 };
    const base = scene(deep, {
      support: "panel",
      backPanel: { heightMm: 250, offsetMm: 0 },
    });

    expect(validatePedestal(base, pedestal(0, -220, 450, 500))).toMatchObject({
      valid: false,
      reason: "back-panel",
    });
  });
});

describe("multiple pedestals", () => {
  it("allows touching side walls but rejects overlaps", () => {
    const first = pedestal(-230, 0);
    const base = scene(rectSpec, { pedestals: [first] });

    expect(validatePedestal(base, pedestal(220, 0))).toEqual({
      valid: true,
      facing: "front",
    });
    expect(
      validatePedestal(base, pedestal(210, 0)),
    ).toMatchObject({ valid: false, reason: "pedestals" });
  });

  it("rejects a pedestal whose opening zone hits another pedestal", () => {
    const other = pedestal(450, 0);
    const base = scene(rectSpec, { pedestals: [other] });

    expect(
      validatePedestal(
        base,
        pedestal(-450, 0, 450, 500, { facing: "right" }),
      ),
    ).toMatchObject({ valid: false, reason: "front-blocked" });
  });

  it("rejects a pedestal standing in another opening zone", () => {
    const first = pedestal(-450, 0, 450, 500, { facing: "right" });
    const base = scene(rectSpec, { pedestals: [first] });

    expect(
      validatePedestal(base, pedestal(150, 0)),
    ).toMatchObject({ valid: false, reason: "front-blocked" });
  });

  it("removes legs near every merging pedestal", () => {
    const merging = pedestal(530, 0, 450, 500, { legsMode: "merge" });
    const base = scene(rectSpec, { pedestals: [merging] });

    expect(getActiveLegPositions(base)).toHaveLength(2);
    expect(getActiveLegPositions(base).every(([x]) => x < 0)).toBe(true);

    const keeping = pedestal(0, 0);
    const both = scene(rectSpec, { pedestals: [merging, keeping] });
    expect(getActiveLegPositions(both)).toHaveLength(2);
  });

  it("requires at least two legs to remain after merging", () => {
    const small = { width: 800, depth: 800, left: null, right: null };
    const candidate = pedestal(0, 0, 500, 500, { legsMode: "merge" });

    expect(validatePedestal(scene(small), candidate)).toMatchObject({
      valid: false,
      reason: "too-few-legs",
    });
  });
});

describe("findPedestalPosition", () => {
  it("offers left, center and right presets when merge frees the sides", () => {
    const base = scene(rectSpec);
    const candidate = (x = 0, z = 0) =>
      pedestal(x, z, 450, 500, { legsMode: "merge" });

    expect(
      findPedestalPosition(base, candidate(), "right"),
    ).toEqual({ x: 530, z: 0 });
    expect(
      findPedestalPosition(base, candidate(), "center"),
    ).toEqual({ x: 0, z: 0 });
    expect(
      findPedestalPosition(base, candidate(), "left"),
    ).toEqual({ x: -530, z: 0 });
  });

  it("falls back to the center when legs keep blocking the sides", () => {
    const base = scene(rectSpec);
    const candidate = pedestal(0, 0);

    expect(findPresetPlacement(base, candidate, "right")).toBeNull();
    expect(findPresetPlacement(base, candidate, "left")).toBeNull();
    expect(findPedestalPosition(base, candidate, "right")).toEqual({
      x: 0,
      z: 0,
    });
  });

  it("returns null when nothing fits between the legs", () => {
    const tiny = scene({ width: 600, depth: 500, left: null, right: null });

    expect(
      findPedestalPosition(tiny, pedestal(0, 0), "right"),
    ).toBeNull();
  });
});

describe("findFreePosition", () => {
  it("places a second pedestal next to the first one in keep mode", () => {
    const first = pedestal(0, 0);
    const base = scene(rectSpec, { pedestals: [first] });
    const second = pedestal(0, 0);

    expect(findFreePosition(base, second, "right")).toEqual({
      x: 450,
      z: 0,
    });
  });

  it("finds a spot under an L wing", () => {
    const first = pedestal(0, 0);
    const second = pedestal(450, 0);
    const base = scene(lRightSpec, {
      support: "panel",
      pedestals: [first, second],
    });
    const third = pedestal(0, 0);
    const found = findFreePosition(base, third, "right");

    expect(found).not.toBeNull();
    expect(
      validatePedestal(base, { ...third, ...found! }).valid,
    ).toBe(true);
  });
});

describe("clampPedestalCenterToTop", () => {
  it("clamps a rectangle pedestal to the usable center band", () => {
    const base = scene(rectSpec);
    const candidate = pedestal(0, 0);

    expect(clampPedestalCenterToTop(base, candidate, 1_000, 0)).toEqual({
      x: 550,
      z: 0,
    });
    expect(clampPedestalCenterToTop(base, candidate, -1_000, 100)).toEqual({
      x: -550,
      z: 100,
    });
  });

  it("swaps the footprint axes for a sideways pedestal", () => {
    const base = scene(rectSpec);
    const candidate = pedestal(0, 0, 450, 500, { facing: "right" });
    const result = clampPedestalCenterToTop(base, candidate, 1_000, 1_000);

    expect(result.x).toBeLessThanOrEqual(530);
    expect(result.z).toBeLessThanOrEqual(150);
    expect(isPedestalCenterInsideTop(base, candidate, result.x, result.z)).toBe(
      true,
    );
  });

  it("keeps the clamped center inside rounded top corners", () => {
    const base = scene(rectSpec, {
      corners: ["front-right", "back-right"],
      outerRadiusMm: 150,
    });
    const candidate = pedestal(0, 0);
    const result = clampPedestalCenterToTop(base, candidate, 1_000, 1_000);

    expect(result.x).toBeLessThanOrEqual(550);
    expect(result.z).toBeLessThanOrEqual(130);
    expect(isPedestalCenterInsideTop(base, candidate, result.x, result.z)).toBe(
      true,
    );
  });

  it("clamps into the L base and wing instead of the missing corner", () => {
    const base = scene(lRightSpec);
    const candidate = pedestal(0, 0);
    const notch = clampPedestalCenterToTop(base, candidate, -700, 600);

    expect(isPedestalCenterInsideTop(base, candidate, notch.x, notch.z)).toBe(
      true,
    );

    const wing = clampPedestalCenterToTop(base, candidate, 550, 400);
    expect(isPedestalCenterInsideTop(base, candidate, wing.x, wing.z)).toBe(
      true,
    );
  });

  it("keeps the result valid for the automatic facing on L and П tops", () => {
    const tops = [
      scene(lRightSpec),
      scene(lLeftSpec),
      scene(pSpec),
      scene(pSpec, {
        corners: ["front-right", "inner-left", "inner-right"],
        outerRadiusMm: 150,
        innerRadiusMm: 120,
      }),
    ];
    const candidate = pedestal(0, 0);
    const targets: Array<[number, number]> = [
      [0, 0],
      [-700, 600],
      [550, 400],
      [0, 650],
      [-1_200, 900],
      [1_200, 900],
      [800, 450],
      [-800, 450],
      [-1_190, 700],
      [900, -450],
    ];

    for (const base of tops) {
      for (const [x, z] of targets) {
        const result = clampPedestalCenterToTop(base, candidate, x, z);
        expect(result.x / 10).toBe(Math.round(result.x / 10));
        expect(result.z / 10).toBe(Math.round(result.z / 10));
        expect(
          isPedestalCenterInsideTop(base, candidate, result.x, result.z),
        ).toBe(true);
        const facing = getPedestalFacing(base.spec, result.x, result.z, null);
        expect(
          isPedestalCenterInsideTop(
            base,
            { ...candidate, facing },
            result.x,
            result.z,
          ),
        ).toBe(true);
      }
    }
  });
});

describe("legs merge mode", () => {
  it("keeps every leg in keep mode", () => {
    expect(getActiveLegPositions(scene(rectSpec))).toHaveLength(4);
  });

  it("rejects placements that leave fewer than two legs", () => {
    const small = { width: 800, depth: 800, left: null, right: null };
    const candidate = pedestal(0, 0, 500, 500, { legsMode: "merge" });
    const base = scene(small);

    expect(validatePedestal(base, candidate)).toMatchObject({
      valid: false,
      reason: "too-few-legs",
    });
    expect(findPresetPlacement(base, candidate, "center")).toBeNull();
    expect(findPresetPlacement(base, candidate, "right")).toEqual({
      x: 110,
      z: 0,
    });
  });
});

describe("panel attach mode", () => {
  it("snaps to the nearest side panel and ignores it as an obstacle", () => {
    const base = scene(rectSpec, { support: "panel" });
    const rightCandidate = pedestal(530, 0, 450, 500, {
      panelMode: "merge",
    });
    const rightSnap = snapPedestal(base, rightCandidate);

    expect(rightSnap.x).toBe(540);
    expect(validatePedestal(base, rightCandidate)).toEqual({
      valid: true,
      facing: "front",
    });
    expect(getAttachedPedestalSide(base, rightCandidate)).toBe("right");

    const leftCandidate = pedestal(-530, 0, 450, 500, {
      panelMode: "merge",
    });
    expect(snapPedestal(base, leftCandidate).x).toBe(-540);
    expect(getAttachedPedestalSide(base, leftCandidate)).toBe("left");
  });

  it("keeps a panel-snapped pedestal on the 10 mm URL grid", () => {
    const base = scene({ ...rectSpec, width: 1_610 }, { support: "panel" });
    const candidate = pedestal(530, 0, 450, 500, { panelMode: "merge" });
    const snapped = snapPedestal(base, candidate);

    expect(snapped.x % 10).toBe(0);
    expect(snapped.x).toBe(540);
    expect(getAttachedPedestalSide(base, candidate)).toBe("right");
    expect(validatePedestal(base, candidate).valid).toBe(true);
  });

  it("places a neighbour pedestal on the 10 mm URL grid", () => {
    const existing = pedestal(0, 0, 360, 500);
    const base = scene(rectSpec, { pedestals: [existing] });
    const candidate = pedestal(0, 0, 450, 500);
    const placed = findFreePosition(base, candidate, "right");

    expect(placed).not.toBeNull();
    expect(placed!.x % 10).toBe(0);
    expect(placed!.z % 10).toBe(0);
    expect(placed!.x).toBe(410);
    expect(validatePedestal(base, { ...candidate, ...placed }).valid).toBe(
      true,
    );
  });

  it("blocks turning the facades into the attached panel", () => {
    const base = scene(rectSpec, { support: "panel" });
    const candidate = pedestal(530, 0, 450, 500, {
      panelMode: "merge",
      facing: "right",
    });

    expect(validatePedestal(base, candidate)).toMatchObject({
      valid: false,
      reason: "front-blocked",
    });
  });

  it("keeps the panel as an obstacle in keep mode", () => {
    const base = scene(rectSpec, { support: "panel" });
    const candidate = pedestal(530, 0);

    expect(snapPedestal(base, candidate).x).toBe(530);
    expect(validatePedestal(base, pedestal(540, 0))).toMatchObject({
      valid: false,
      reason: "panels",
    });
    expect(getAttachedPedestalSide(base, candidate)).toBeNull();
  });

  it("does not snap when the wall is outside the panel span", () => {
    const base = scene(rectSpec, { support: "panel" });
    const candidate = pedestal(530, 800, 450, 500, {
      panelMode: "merge",
    });

    expect(snapPedestal(base, candidate).x).toBe(530);
  });
});

describe("resolvePedestalPosition", () => {
  it("keeps a valid placement as is", () => {
    const base = scene(rectSpec);
    const current = pedestal(0, 0);

    expect(resolvePedestalPosition(base, current)).toEqual(current);
  });

  it("moves an invalid placement to a valid preset", () => {
    const base = scene(rectSpec);
    const resolved = resolvePedestalPosition(base, pedestal(700, 700));

    expect(resolved.x).toBe(0);
    expect(resolved.z).toBe(0);
    expect(validatePedestal(base, resolved).valid).toBe(true);
  });

  it("resolves a list of overlapping pedestals without leaving collisions", () => {
    const base = scene(rectSpec);
    const first = pedestal(0, 0);
    const second = pedestal(100, 0);
    const resolved = resolvePedestalList(base, [first, second]);
    const resolvedScene = scene(rectSpec, { pedestals: resolved });

    expect(resolved).toHaveLength(2);
    expect(
      resolved.every((item) =>
        validatePedestal(resolvedScene, item).valid,
      ),
    ).toBe(true);
  });
});
