import { describe, expect, it } from "vitest";
import {
  addRow,
  defaultRowsForHeight,
  distributeHeights,
  getRowsAreaHeight,
  maxRowsForHeight,
  normalizeRows,
  removeRow,
  setRowHeight,
  setRowKind,
} from "./pedestalRows";
import type { PedestalRow } from "./options";

const rows = (...heights: number[]): PedestalRow[] =>
  heights.map((height) => ({ height, kind: "drawer" as const }));

describe("getRowsAreaHeight", () => {
  it("uses the 60 mm plinth zone for floor pedestals", () => {
    expect(getRowsAreaHeight(false, 200)).toBe(660);
  });

  it("subtracts the floor gap for suspended pedestals", () => {
    expect(getRowsAreaHeight(true, 200)).toBe(520);
    expect(getRowsAreaHeight(true, 300)).toBe(420);
  });
});

describe("defaultRowsForHeight", () => {
  it("splits the height into two drawers", () => {
    expect(defaultRowsForHeight(660)).toEqual(rows(330, 330));
    expect(defaultRowsForHeight(520)).toEqual(rows(260, 260));
    expect(defaultRowsForHeight(650)).toEqual(rows(320, 330));
  });
});

describe("distributeHeights", () => {
  it("keeps exact weights when they fill the height", () => {
    expect(distributeHeights([230, 100, 330], 660)).toEqual([230, 100, 330]);
  });

  it("rounds to the step and lands on the total", () => {
    const heights = distributeHeights([1, 1, 1], 660);
    expect(heights).toEqual([220, 220, 220]);
    expect(heights.every((height) => height % 10 === 0)).toBe(true);
  });

  it("clamps rows to the minimum and redistributes the rest", () => {
    expect(distributeHeights([10, 650], 660)).toEqual([100, 560]);
  });
});

describe("row editing", () => {
  it("sets one height and redistributes the others", () => {
    expect(setRowHeight(rows(330, 330), 0, 400, 660)).toEqual(rows(400, 260));
    expect(setRowHeight(rows(330, 330), 1, 50, 660)).toEqual(rows(560, 100));
  });

  it("ignores out of range edits and fills a single row", () => {
    expect(setRowHeight(rows(330, 330), 5, 400, 660)).toEqual(rows(330, 330));
    expect(setRowHeight(rows(660), 0, 100, 660)).toEqual(rows(660));
  });

  it("normalizes broken sums and trims rows that cannot fit", () => {
    expect(normalizeRows([], 660)).toEqual(rows(330, 330));
    expect(normalizeRows(rows(100, 100), 660)).toEqual(rows(330, 330));
    expect(normalizeRows(rows(100, 100, 100, 100, 100), 420)).toEqual(
      rows(110, 110, 100, 100),
    );
  });

  it("adds rows with an average height and respects the minimum", () => {
    const three = addRow(rows(330, 330), 660);
    expect(three).toHaveLength(3);
    expect(three.map((row) => row.height)).toEqual([220, 220, 220]);

    const fromSingle = addRow(rows(660), 660);
    expect(fromSingle.map((row) => row.height)).toEqual([330, 330]);
    expect(fromSingle[1].kind).toBe("drawer");

    let many = rows(330, 330);
    for (let i = 0; i < 10; i += 1) many = addRow(many, 660);
    expect(many).toHaveLength(maxRowsForHeight(660));
  });

  it("stops adding rows that would drop below the minimum height", () => {
    expect(maxRowsForHeight(420)).toBe(4);
    let many = rows(210, 210);
    for (let i = 0; i < 10; i += 1) many = addRow(many, 420);
    expect(many).toHaveLength(4);
    expect(many.reduce((sum, row) => sum + row.height, 0)).toBe(420);
    expect(many.every((row) => row.height >= 100)).toBe(true);
  });

  it("removes a row and keeps the last one", () => {
    expect(removeRow(rows(400, 260), 0, 660)).toEqual(rows(660));
    expect(removeRow(rows(330, 330), 1, 660)).toEqual(rows(660));
    expect(removeRow(rows(660), 0, 660)).toEqual(rows(660));
  });

  it("changes a row kind without touching heights", () => {
    expect(setRowKind(rows(400, 260), 1, "shelf")).toEqual([
      { height: 400, kind: "drawer" },
      { height: 260, kind: "shelf" },
    ]);
  });
});
