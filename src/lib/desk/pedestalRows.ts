import {
  PEDESTAL_DIMS,
  type PedestalRow,
  type PedestalRowKind,
} from "./options";

const STEP = PEDESTAL_DIMS.rowStepMm;
const MIN_HEIGHT = PEDESTAL_DIMS.minRowHeightMm;

/** Height available for sections in millimetres. */
export function getRowsAreaHeight(
  suspended: boolean,
  floorGap: number,
): number {
  return suspended
    ? PEDESTAL_DIMS.heightMm - floorGap
    : PEDESTAL_DIMS.frontHeightMm;
}

/** Default layout: two equal drawers split the available height. */
export function defaultRowsForHeight(total: number): PedestalRow[] {
  const first = Math.floor(total / 2 / STEP) * STEP;
  const second = total - first;

  return [
    { height: first, kind: "drawer" },
    { height: second, kind: "drawer" },
  ];
}

function roundHeight(value: number): number {
  return Math.round(value / STEP) * STEP;
}

function allocateUnits(weights: number[], totalUnits: number): number[] {
  const count = weights.length;
  if (count === 0) return [];

  const safeWeights = weights.map((weight) => (weight > 0 ? weight : 1));
  const weightSum = safeWeights.reduce((sum, weight) => sum + weight, 0);
  const raw = safeWeights.map((weight) => (weight / weightSum) * totalUnits);
  const values = raw.map((value) => Math.floor(value));
  let remaining = totalUnits - values.reduce((sum, value) => sum + value, 0);

  const order = raw
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);

  let cursor = 0;
  while (remaining > 0) {
    values[order[cursor % count].index] += 1;
    cursor += 1;
    remaining -= 1;
  }

  return values;
}

/**
 * Distributes `total` millimetres across rows proportionally to `weights`,
 * keeping every height a multiple of the step and at least the minimum.
 * When the weights already sum to the target, they are preserved exactly.
 */
export function distributeHeights(
  weights: number[],
  total: number,
): number[] {
  const count = weights.length;
  if (count === 0) return [];

  const totalUnits = Math.round(total / STEP);
  const minUnits = Math.round(MIN_HEIGHT / STEP);
  const safeWeights = weights.map((weight) => (weight > 0 ? weight : 1));

  const fixed = new Array<boolean>(count).fill(false);
  const result = new Array<number>(count).fill(0);

  for (let pass = 0; pass <= count; pass += 1) {
    const activeIndexes = fixed
      .map((isFixed, index) => (isFixed ? -1 : index))
      .filter((index) => index >= 0);
    if (activeIndexes.length === 0) break;

    const fixedTotal = result.reduce(
      (sum, units, index) => sum + (fixed[index] ? units : 0),
      0,
    );
    const remainingUnits = Math.max(
      0,
      totalUnits - fixedTotal,
    );
    const allocated = allocateUnits(
      activeIndexes.map((index) => safeWeights[index]),
      remainingUnits,
    );

    let violated = false;
    activeIndexes.forEach((index, position) => {
      if (allocated[position] < minUnits) {
        result[index] = minUnits;
        fixed[index] = true;
        violated = true;
      } else {
        result[index] = allocated[position];
      }
    });

    if (!violated) break;
  }

  return result.map((units) => units * STEP);
}

/** How many sections at least `minRowHeightMm` tall fit into `total`. */
export function maxRowsForHeight(total: number): number {
  return Math.max(
    1,
    Math.min(PEDESTAL_DIMS.maxRows, Math.floor(total / MIN_HEIGHT)),
  );
}

export function normalizeRows(rows: PedestalRow[], total: number): PedestalRow[] {
  if (rows.length === 0) return defaultRowsForHeight(total);

  const trimmed = rows.slice(0, maxRowsForHeight(total));
  const heights = distributeHeights(
    trimmed.map((row) => row.height),
    total,
  );

  return trimmed.map((row, index) => ({
    height: heights[index],
    kind: row.kind,
  }));
}

export function setRowHeight(
  rows: PedestalRow[],
  index: number,
  height: number,
  total: number,
): PedestalRow[] {
  if (index < 0 || index >= rows.length) return rows;
  if (rows.length === 1) {
    return [{ ...rows[0], height: roundHeight(total) }];
  }

  const maxHeight = total - (rows.length - 1) * MIN_HEIGHT;
  const clamped = Math.min(
    maxHeight,
    Math.max(MIN_HEIGHT, roundHeight(height)),
  );
  const others = rows.filter((_, rowIndex) => rowIndex !== index);
  const remainingHeights = distributeHeights(
    others.map((row) => row.height),
    total - clamped,
  );

  const result: PedestalRow[] = [];
  let otherIndex = 0;
  rows.forEach((row, rowIndex) => {
    if (rowIndex === index) {
      result.push({ ...row, height: clamped });
    } else {
      result.push({ ...row, height: remainingHeights[otherIndex] });
      otherIndex += 1;
    }
  });

  return result;
}

export function setRowKind(
  rows: PedestalRow[],
  index: number,
  kind: PedestalRowKind,
): PedestalRow[] {
  return rows.map((row, rowIndex) =>
    rowIndex === index ? { ...row, kind } : row,
  );
}

export function addRow(rows: PedestalRow[], total: number): PedestalRow[] {
  if (rows.length >= maxRowsForHeight(total)) return rows;

  const average = roundHeight(total / rows.length);
  const weights = [...rows.map((row) => row.height), average];
  const heights = distributeHeights(weights, total);

  return [
    ...rows.map((row, index) => ({ ...row, height: heights[index] })),
    { height: heights[heights.length - 1], kind: "drawer" as const },
  ];
}

export function removeRow(
  rows: PedestalRow[],
  index: number,
  total: number,
): PedestalRow[] {
  if (rows.length <= 1 || index < 0 || index >= rows.length) return rows;

  const remaining = rows.filter((_, rowIndex) => rowIndex !== index);
  const heights = distributeHeights(
    remaining.map((row) => row.height),
    total,
  );

  return remaining.map((row, rowIndex) => ({
    ...row,
    height: heights[rowIndex],
  }));
}

export function rowsEqual(a: PedestalRow[], b: PedestalRow[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (row, index) =>
        row.height === b[index].height && row.kind === b[index].kind,
    )
  );
}
