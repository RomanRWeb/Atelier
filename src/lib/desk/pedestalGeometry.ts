import {
  PEDESTAL_DIMS,
  type PedestalHandle,
  type PedestalRow,
} from "./options";
import type { PedestalGroup } from "./pedestalJoin";

export type PedestalPartMaterial = "carcass" | "facade" | "frame";

export type PedestalBox = {
  material: PedestalPartMaterial;
  position: [number, number, number];
  size: [number, number, number];
};

export type PedestalKnob = {
  position: [number, number, number];
  radius: number;
  length: number;
};

export type PedestalGeometry = {
  boxes: PedestalBox[];
  knobs: PedestalKnob[];
};

export type PedestalGeometryInput = {
  width: number;
  depth: number;
  rows: PedestalRow[];
  handle: PedestalHandle;
  suspended: boolean;
};

/**
 * Builds the local-space parts of one pedestal in metres: all boxes are
 * axis-aligned inside the pedestal frame (origin at floor, +Z is the facade
 * side) and knobs are cylinders along +Z.
 */
export function buildPedestalGeometry({
  width,
  depth,
  rows,
  handle,
  suspended,
}: PedestalGeometryInput): PedestalGeometry {
  const pedW = width / 1000;
  const pedD = depth / 1000;
  const bodyTop = PEDESTAL_DIMS.heightMm / 1000;
  const frontT = PEDESTAL_DIMS.frontThicknessMm / 1000;
  const panelT = PEDESTAL_DIMS.panelThicknessMm / 1000;
  const backT = PEDESTAL_DIMS.backThicknessMm / 1000;
  const gap = PEDESTAL_DIMS.gapMm / 1000;
  const margin = PEDESTAL_DIMS.marginMm / 1000;
  const edge = PEDESTAL_DIMS.edgeMarginMm / 1000;
  const carcassDepth = Math.max(0.05, pedD - frontT);
  const carcassZ = -frontT / 2;
  const interiorW = Math.max(0.05, pedW - panelT * 2);
  const interiorD = Math.max(0.05, carcassDepth - backT);
  const interiorZ = (backT - frontT) / 2;
  const rowsH = rows.reduce((sum, row) => sum + row.height, 0) / 1000;
  const baseY = Math.max(0, bodyTop - rowsH);
  const bodyH = Math.max(0.05, bodyTop - baseY);

  const blocks = rows.map((row, index) => {
    const top =
      bodyTop -
      rows
        .slice(0, index)
        .reduce((sum, item) => sum + item.height, 0) /
        1000;
    const bottom = Math.max(baseY, top - row.height / 1000);
    const height = top - bottom;

    return {
      index,
      kind: row.kind,
      top,
      centerY: (top + bottom) / 2,
      frontH: Math.max(0.03, height - gap),
      frontW: Math.max(0.05, pedW - margin * 2),
    };
  });

  const boxes: PedestalBox[] = [
    {
      material: "carcass",
      position: [-pedW / 2 + panelT / 2, baseY + bodyH / 2, carcassZ],
      size: [panelT, bodyH, carcassDepth],
    },
    {
      material: "carcass",
      position: [pedW / 2 - panelT / 2, baseY + bodyH / 2, carcassZ],
      size: [panelT, bodyH, carcassDepth],
    },
    {
      material: "carcass",
      position: [0, bodyTop - panelT / 2, interiorZ],
      size: [interiorW, panelT, interiorD],
    },
    {
      material: "carcass",
      position: [0, baseY + panelT / 2, interiorZ],
      size: [interiorW, panelT, interiorD],
    },
    {
      material: "carcass",
      position: [0, baseY + bodyH / 2, -pedD / 2 + backT / 2],
      size: [interiorW, Math.max(0.05, bodyH - panelT * 2), backT],
    },
    ...blocks.slice(1).map((block) => ({
      material: "carcass" as const,
      position: [0, block.top, interiorZ] as [number, number, number],
      size: [interiorW, panelT, interiorD] as [number, number, number],
    })),
  ];

  if (!suspended && baseY > 0.001) {
    boxes.push({
      material: "frame",
      position: [0, baseY / 2, 0],
      size: [
        Math.max(0.05, pedW - 0.04),
        baseY,
        Math.max(0.05, pedD - 0.06),
      ],
    });
  }

  const knobs: PedestalKnob[] = [];

  for (const block of blocks) {
    if (block.kind === "shelf") continue;

    const surfaceZ = pedD / 2;
    const doorHandleX = block.frontW / 2 - edge - 0.012;
    const drawerHandleY = block.centerY + block.frontH / 2 - 0.02;
    const drawerKnobY = block.centerY + block.frontH / 2 - 0.03;
    const doorKnobY =
      block.centerY + Math.min(block.frontH * 0.25, 0.12);
    const doorProfileH = Math.max(
      0.04,
      Math.min(block.frontH - 0.06, 0.18),
    );

    boxes.push({
      material: "facade",
      position: [0, block.centerY, pedD / 2 - frontT / 2],
      size: [block.frontW, block.frontH, frontT],
    });

    if (handle === "profile" && block.kind === "drawer") {
      boxes.push({
        material: "frame",
        position: [0, drawerHandleY, surfaceZ + 0.005],
        size: [Math.max(0.08, block.frontW - 0.08), 0.012, 0.01],
      });
    }

    if (handle === "profile" && block.kind === "door") {
      boxes.push({
        material: "frame",
        position: [doorHandleX, block.centerY, surfaceZ + 0.005],
        size: [0.012, doorProfileH, 0.01],
      });
    }

    if (handle === "knob" && block.kind === "drawer") {
      knobs.push({
        position: [0, drawerKnobY, surfaceZ + 0.011],
        radius: 0.012,
        length: 0.022,
      });
    }

    if (handle === "knob" && block.kind === "door") {
      knobs.push({
        position: [doorHandleX, doorKnobY, surfaceZ + 0.011],
        radius: 0.012,
        length: 0.022,
      });
    }
  }

  return { boxes, knobs };
}

function offsetGeometry(
  geometry: PedestalGeometry,
  dx: number,
  dz: number,
): PedestalGeometry {
  return {
    boxes: geometry.boxes.map((box) => ({
      ...box,
      position: [box.position[0] + dx, box.position[1], box.position[2] + dz],
    })),
    knobs: geometry.knobs.map((knob) => ({
      ...knob,
      position: [knob.position[0] + dx, knob.position[1], knob.position[2] + dz],
    })),
  };
}

/**
 * Builds one pedestal or a joined side-by-side group in the group's local
 * frame. Joined members lose their inner side walls, share continuous top,
 * bottom, back and partition panels and a single plinth.
 */
export function buildPedestalGroupGeometry(
  group: PedestalGroup,
): PedestalGeometry {
  const members = [...group.members].sort((a, b) => a.localX - b.localX);
  if (members.length === 1) {
    const member = members[0];
    return offsetGeometry(
      buildPedestalGeometry({
        width: member.pedestal.width,
        depth: member.pedestal.depth,
        rows: member.pedestal.rows,
        handle: member.pedestal.handle,
        suspended: member.pedestal.suspended,
      }),
      member.localX,
      member.localZ,
    );
  }

  const first = members[0].pedestal;
  const z0 = members[0].localZ;
  const pedD = first.depth / 1000;
  const bodyTop = PEDESTAL_DIMS.heightMm / 1000;
  const frontT = PEDESTAL_DIMS.frontThicknessMm / 1000;
  const panelT = PEDESTAL_DIMS.panelThicknessMm / 1000;
  const backT = PEDESTAL_DIMS.backThicknessMm / 1000;
  const gap = PEDESTAL_DIMS.gapMm / 1000;
  const margin = PEDESTAL_DIMS.marginMm / 1000;
  const edge = PEDESTAL_DIMS.edgeMarginMm / 1000;
  const xLeft = Math.min(
    ...members.map((member) => member.localX - member.pedestal.width / 2000),
  );
  const xRight = Math.max(
    ...members.map((member) => member.localX + member.pedestal.width / 2000),
  );
  const groupW = xRight - xLeft;
  const centerX = (xLeft + xRight) / 2;
  const rows = first.rows;
  const rowsH = rows.reduce((sum, row) => sum + row.height, 0) / 1000;
  const baseY = Math.max(0, bodyTop - rowsH);
  const bodyH = Math.max(0.05, bodyTop - baseY);
  const carcassDepth = Math.max(0.05, pedD - frontT);
  const carcassZ = z0 - frontT / 2;
  const interiorW = Math.max(0.05, groupW - panelT * 2);
  const interiorD = Math.max(0.05, carcassDepth - backT);
  const interiorZ = z0 + (backT - frontT) / 2;

  const blocks = rows.map((row, index) => {
    const top =
      bodyTop -
      rows.slice(0, index).reduce((sum, item) => sum + item.height, 0) /
        1000;
    const bottom = Math.max(baseY, top - row.height / 1000);
    const height = top - bottom;

    return {
      index,
      top,
      centerY: (top + bottom) / 2,
      height,
    };
  });

  const boxes: PedestalBox[] = [
    {
      material: "carcass",
      position: [xLeft + panelT / 2, baseY + bodyH / 2, carcassZ],
      size: [panelT, bodyH, carcassDepth],
    },
    {
      material: "carcass",
      position: [xRight - panelT / 2, baseY + bodyH / 2, carcassZ],
      size: [panelT, bodyH, carcassDepth],
    },
    {
      material: "carcass",
      position: [centerX, bodyTop - panelT / 2, interiorZ],
      size: [interiorW, panelT, interiorD],
    },
    {
      material: "carcass",
      position: [centerX, baseY + panelT / 2, interiorZ],
      size: [interiorW, panelT, interiorD],
    },
    {
      material: "carcass",
      position: [centerX, baseY + bodyH / 2, z0 - pedD / 2 + backT / 2],
      size: [
        interiorW,
        Math.max(0.05, bodyH - panelT * 2),
        backT,
      ],
    },
    ...blocks.slice(1).map((block) => ({
      material: "carcass" as const,
      position: [centerX, block.top, interiorZ] as [number, number, number],
      size: [interiorW, panelT, interiorD] as [number, number, number],
    })),
  ];

  if (!first.suspended && baseY > 0.001) {
    boxes.push({
      material: "frame",
      position: [centerX, baseY / 2, z0],
      size: [
        Math.max(0.05, groupW - 0.04),
        baseY,
        Math.max(0.05, pedD - 0.06),
      ],
    });
  }

  const knobs: PedestalKnob[] = [];

  for (const member of members) {
    const memberWidth = member.pedestal.width / 1000;
    const frontW = Math.max(0.05, memberWidth - 2 * margin);
    const surfaceZ = z0 + pedD / 2;

    for (const block of blocks) {
      const kind = member.pedestal.rows[block.index].kind;
      if (kind === "shelf") continue;

      const frontH = Math.max(0.03, block.height - gap);
      const doorHandleX = member.localX + frontW / 2 - edge - 0.012;
      const drawerHandleY = block.centerY + frontH / 2 - 0.02;
      const drawerKnobY = block.centerY + frontH / 2 - 0.03;
      const doorKnobY =
        block.centerY + Math.min(frontH * 0.25, 0.12);
      const doorProfileH = Math.max(
        0.04,
        Math.min(frontH - 0.06, 0.18),
      );

      boxes.push({
        material: "facade",
        position: [member.localX, block.centerY, z0 + pedD / 2 - frontT / 2],
        size: [frontW, frontH, frontT],
      });

      if (member.pedestal.handle === "profile" && kind === "drawer") {
        boxes.push({
          material: "frame",
          position: [member.localX, drawerHandleY, surfaceZ + 0.005],
          size: [Math.max(0.08, frontW - 0.08), 0.012, 0.01],
        });
      }

      if (member.pedestal.handle === "profile" && kind === "door") {
        boxes.push({
          material: "frame",
          position: [doorHandleX, block.centerY, surfaceZ + 0.005],
          size: [0.012, doorProfileH, 0.01],
        });
      }

      if (member.pedestal.handle === "knob" && kind === "drawer") {
        knobs.push({
          position: [member.localX, drawerKnobY, surfaceZ + 0.011],
          radius: 0.012,
          length: 0.022,
        });
      }

      if (member.pedestal.handle === "knob" && kind === "door") {
        knobs.push({
          position: [doorHandleX, doorKnobY, surfaceZ + 0.011],
          radius: 0.012,
          length: 0.022,
        });
      }
    }
  }

  return { boxes, knobs };
}
