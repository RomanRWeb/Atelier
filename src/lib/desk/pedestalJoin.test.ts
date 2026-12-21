import { describe, expect, it } from "vitest";
import { createPedestalData, type PedestalData } from "./options";
import { getPedestalJoinGroups } from "./pedestalJoin";

const spec = { width: 1_600, depth: 800, left: null, right: null };

let nextId = 1;

function pedestal(
  x: number,
  z: number,
  patch: Partial<PedestalData> = {},
) {
  return {
    ...createPedestalData({ x, z, width: 450, depth: 500, ...patch }),
    id: nextId++,
  };
}

describe("getPedestalJoinGroups", () => {
  it("joins two identical pedestals standing flush side by side", () => {
    const first = pedestal(0, 0);
    const second = pedestal(450, 0);
    const result = getPedestalJoinGroups(spec, [first, second]);

    expect(result.groups).toHaveLength(1);
    expect(result.groups[0].members.map((item) => item.pedestal.id)).toEqual([
      first.id,
      second.id,
    ]);
    expect(result.neighbors.get(first.id)).toEqual([second.id]);
    expect(result.neighbors.get(second.id)).toEqual([first.id]);
  });

  it("joins different widths and formats with equal row heights", () => {
    const first = pedestal(0, 0, { width: 450 });
    const second = pedestal(475, 0, {
      width: 500,
      rows: [
        { height: 330, kind: "door" },
        { height: 330, kind: "door" },
      ],
      handle: "knob",
    });
    const result = getPedestalJoinGroups(spec, [first, second]);

    expect(result.groups).toHaveLength(1);
    expect(result.groups[0].members).toHaveLength(2);
  });

  it("does not join pedestals with a gap or depth misalignment", () => {
    const first = pedestal(0, 0);
    const shifted = pedestal(460, 0);
    expect(getPedestalJoinGroups(spec, [first, shifted]).groups).toHaveLength(2);

    const offsetZ = pedestal(450, 20);
    expect(getPedestalJoinGroups(spec, [first, offsetZ]).groups).toHaveLength(2);
  });

  it("requires matching depth, facing, mounting and row heights", () => {
    const first = pedestal(0, 0);

    expect(
      getPedestalJoinGroups(spec, [first, pedestal(475, 0, { depth: 550 })])
        .groups,
    ).toHaveLength(2);
    expect(
      getPedestalJoinGroups(spec, [
        first,
        pedestal(450, 0, { facing: "back" }),
      ]).groups,
    ).toHaveLength(2);
    expect(
      getPedestalJoinGroups(spec, [
        first,
        pedestal(450, 0, {
          rows: [
            { height: 400, kind: "drawer" },
            { height: 260, kind: "drawer" },
          ],
        }),
      ]).groups,
    ).toHaveLength(2);
    expect(
      getPedestalJoinGroups(spec, [
        pedestal(0, 0, { suspended: true, floorGap: 200 }),
        pedestal(450, 0, { suspended: true, floorGap: 300 }),
      ]).groups,
    ).toHaveLength(2);
    expect(
      getPedestalJoinGroups(spec, [
        pedestal(0, 0, { suspended: true, floorGap: 200 }),
        pedestal(450, 0, { suspended: true, floorGap: 200 }),
      ]).groups,
    ).toHaveLength(1);
  });

  it("groups a chain of three side by side in local x order", () => {
    const first = pedestal(0, 0);
    const second = pedestal(450, 0);
    const third = pedestal(900, 0);
    const result = getPedestalJoinGroups(spec, [third, first, second]);

    expect(result.groups).toHaveLength(1);
    expect(result.groups[0].members.map((item) => item.pedestal.id)).toEqual([
      first.id,
      second.id,
      third.id,
    ]);
    expect(result.neighbors.get(second.id)).toHaveLength(2);
  });

  it("handles side-facing pedestals touching along world z", () => {
    const first = pedestal(0, 0, { facing: "right" });
    const second = pedestal(0, 450, { facing: "right" });
    const result = getPedestalJoinGroups(spec, [first, second]);

    expect(result.groups).toHaveLength(1);
  });
});
