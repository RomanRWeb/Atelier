import type { PedestalFacing, PedestalInstance } from "./options";
import { getPedestalFacing } from "./pedestal";
import type { DeskSpec } from "./wings";

const YAW: Record<PedestalFacing, number> = {
  front: 0,
  right: Math.PI / 2,
  back: Math.PI,
  left: -Math.PI / 2,
};

export type PedestalGroupMember = {
  pedestal: PedestalInstance;
  /** Centre in the common local frame of the group, metres. */
  localX: number;
  localZ: number;
};

export type PedestalGroup = {
  facing: PedestalFacing;
  members: PedestalGroupMember[];
};

export type PedestalJoinResult = {
  groups: PedestalGroup[];
  /** Ids of directly connected neighbours for each pedestal. */
  neighbors: Map<number, number[]>;
};

type Positioned = {
  pedestal: PedestalInstance;
  facing: PedestalFacing;
  localX: number;
  localZ: number;
};

function toLocalFrame(
  pedestal: PedestalInstance,
  spec: DeskSpec,
): Positioned {
  const facing = getPedestalFacing(
    spec,
    pedestal.x,
    pedestal.z,
    pedestal.facing,
  );
  const yaw = YAW[facing];
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const wx = pedestal.x / 1000;
  const wz = pedestal.z / 1000;

  return {
    pedestal,
    facing,
    // Inverse of the Y rotation used by the 3D scene.
    localX: cos * wx - sin * wz,
    localZ: sin * wx + cos * wz,
  };
}

function sameRowHeights(a: PedestalInstance, b: PedestalInstance): boolean {
  return (
    a.rows.length === b.rows.length &&
    a.rows.every((row, index) => row.height === b.rows[index].height)
  );
}

function canJoin(a: Positioned, b: Positioned): boolean {
  if (a.facing !== b.facing) return false;
  if (a.pedestal.depth !== b.pedestal.depth) return false;
  if (a.pedestal.suspended !== b.pedestal.suspended) return false;
  if (
    a.pedestal.suspended &&
    a.pedestal.floorGap !== b.pedestal.floorGap
  ) {
    return false;
  }
  if (!sameRowHeights(a.pedestal, b.pedestal)) return false;
  if (Math.abs(a.localZ - b.localZ) > 0.001) return false;

  const expected = (a.pedestal.width + b.pedestal.width) / 2000;
  return Math.abs(Math.abs(a.localX - b.localX) - expected) <= 0.001;
}

/**
 * Groups pedestals that share a full side wall: same facing, depth, mounting
 * and row heights, aligned depth-wise and touching side by side.
 */
export function getPedestalJoinGroups(
  spec: DeskSpec,
  pedestals: PedestalInstance[],
): PedestalJoinResult {
  const positioned = pedestals.map((pedestal) =>
    toLocalFrame(pedestal, spec),
  );
  const neighbors = new Map<number, number[]>();
  const adjacency = new Map<number, number[]>();

  positioned.forEach((item) => {
    neighbors.set(item.pedestal.id, []);
    adjacency.set(item.pedestal.id, []);
  });

  for (let i = 0; i < positioned.length; i += 1) {
    for (let j = i + 1; j < positioned.length; j += 1) {
      if (!canJoin(positioned[i], positioned[j])) continue;

      const a = positioned[i].pedestal.id;
      const b = positioned[j].pedestal.id;
      neighbors.get(a)?.push(b);
      neighbors.get(b)?.push(a);
      adjacency.get(a)?.push(j);
      adjacency.get(b)?.push(i);
    }
  }

  const visited = new Set<number>();
  const groups: PedestalGroup[] = [];

  for (let index = 0; index < positioned.length; index += 1) {
    if (visited.has(index)) continue;

    const stack = [index];
    const component: number[] = [];
    visited.add(index);

    while (stack.length > 0) {
      const current = stack.pop()!;
      component.push(current);

      for (const next of adjacency.get(positioned[current].pedestal.id) ?? []) {
        if (visited.has(next)) continue;
        visited.add(next);
        stack.push(next);
      }
    }

    const members = component
      .map((memberIndex) => positioned[memberIndex])
      .sort((a, b) => a.localX - b.localX)
      .map((item) => ({
        pedestal: item.pedestal,
        localX: item.localX,
        localZ: item.localZ,
      }));

    groups.push({
      facing: positioned[component[0]].facing,
      members,
    });
  }

  return { groups, neighbors };
}


