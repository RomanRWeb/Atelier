import { describe, expect, it } from "vitest";
import { buildPedestalGeometry, buildPedestalGroupGeometry } from "./pedestalGeometry";
import { getPedestalJoinGroups } from "./pedestalJoin";
import { createPedestalData } from "./options";

const drawers = [
  { height: 330, kind: "drawer" as const },
  { height: 330, kind: "drawer" as const },
];

describe("buildPedestalGeometry", () => {
  it("builds a panel carcass, plinth, two fronts and two handles", () => {
    const parts = buildPedestalGeometry({
      width: 450,
      depth: 500,
      rows: drawers,
      handle: "profile",
      suspended: false,
    });

    expect(parts.knobs).toEqual([]);
    expect(
      parts.boxes.filter((box) => box.material === "carcass"),
    ).toHaveLength(6);
    expect(
      parts.boxes.filter((box) => box.material === "facade"),
    ).toHaveLength(2);
    expect(
      parts.boxes.filter((box) => box.material === "frame"),
    ).toHaveLength(3);

    const plinth = parts.boxes.find(
      (box) => box.material === "frame" && box.position[2] === 0,
    );
    expect(plinth?.position[1]).toBeCloseTo(0.03, 5);
  });

  it("drops the plinth and lifts the body when suspended", () => {
    const parts = buildPedestalGeometry({
      width: 450,
      depth: 500,
      rows: [
        { height: 260, kind: "drawer" },
        { height: 260, kind: "drawer" },
      ],
      handle: "knob",
      suspended: true,
    });

    expect(parts.knobs).toHaveLength(2);
    expect(
      parts.boxes.filter((box) => box.material === "facade"),
    ).toHaveLength(2);
    expect(
      parts.boxes.some(
        (box) => box.material === "frame" && box.position[2] === 0,
      ),
    ).toBe(false);
    expect(
      parts.boxes.find((box) => box.material === "carcass")?.position[1],
    ).toBeCloseTo(0.2 + 0.26, 5);
  });

  it("leaves shelves open without facades or handles", () => {
    const withShelf = buildPedestalGeometry({
      width: 450,
      depth: 500,
      rows: [
        { height: 330, kind: "door" },
        { height: 330, kind: "shelf" },
      ],
      handle: "profile",
      suspended: false,
    });

    expect(
      withShelf.boxes.filter((box) => box.material === "facade"),
    ).toHaveLength(1);
    expect(
      withShelf.boxes.filter(
        (box) => box.material === "frame" && box.position[2] > 0.25,
      ),
    ).toHaveLength(1);

    const allShelves = buildPedestalGeometry({
      width: 450,
      depth: 500,
      rows: [
        { height: 330, kind: "shelf" },
        { height: 330, kind: "shelf" },
      ],
      handle: "knob",
      suspended: false,
    });
    expect(
      allShelves.boxes.filter((box) => box.material === "facade"),
    ).toHaveLength(0);
    expect(allShelves.knobs).toHaveLength(0);
  });

  it("merges shared walls, top/bottom/back and plinth in a joined group", () => {
    const spec = { width: 1_600, depth: 800, left: null, right: null };
    const first = {
      ...createPedestalData({ x: 0, z: 0, width: 450, depth: 500 }),
      id: 1,
    };
    const second = {
      ...createPedestalData({
        x: 450,
        z: 0,
        width: 450,
        depth: 500,
        rows: [
          { height: 330, kind: "door" },
          { height: 330, kind: "shelf" },
        ],
      }),
      id: 2,
    };
    const { groups } = getPedestalJoinGroups(spec, [first, second]);
    const parts = buildPedestalGroupGeometry(groups[0]);

    expect(
      parts.boxes.filter((box) => box.material === "carcass"),
    ).toHaveLength(6);
    expect(
      parts.boxes.filter((box) => box.material === "facade"),
    ).toHaveLength(3);
    expect(parts.knobs).toHaveLength(0);

    const plinths = parts.boxes.filter(
      (box) => box.material === "frame" && box.position[2] === 0,
    );
    expect(plinths).toHaveLength(1);
    expect(plinths[0].position[0]).toBeCloseTo(0.225, 5);
    expect(plinths[0].size[0]).toBeCloseTo(0.86, 5);

    const top = parts.boxes.find(
      (box) => box.material === "carcass" && box.position[1] > 0.7,
    );
    expect(top?.size[0]).toBeCloseTo(0.864, 5);
  });
});
