import {
  BACK_PANEL_PRICE,
  DESK_HEIGHT_MM,
  PEDESTAL_DIMS,
  PEDESTAL_HANDLES,
  PEDESTAL_PRICE,
  PEDESTAL_ROW_KINDS,
  ROUNDING_PRICE_INNER,
  ROUNDING_PRICE_OUTER,
  TOP_THICKNESS_MM,
  WING_PANEL_PRICE,
  getDeskMaterial,
  getDeskPriceParts,
  getDeskSupport,
  type DeskShape,
  type PedestalFacing,
  type PedestalHandle,
  type PedestalRow,
  type PedestalRowKind,
  type PriceInput,
} from "./options";
import {
  getCornerGroup,
  getCornerLabel,
  type CornerGroup,
  type CornerId,
} from "./corners";
import {
  getActiveLegPositions,
  getAttachedPedestalSide,
  getPedestalFacing,
  getPedestalFacingLabel,
  getPedestalRect,
  type PedestalScene,
} from "./pedestal";
import { getPedestalJoinGroups } from "./pedestalJoin";
import {
  getDeskBackPanelBox,
  getDeskLegPositions,
  getDeskPanelBoxes,
  getDeskWingPanelBox,
  type DeskGeometryInput,
  type DeskPanelBox,
} from "./geometry";
import {
  getDeskCornerPoints,
  type OutlineInput,
  type Point,
} from "./outline";
import { buildDeskSearch, type DeskSnapshot } from "./url";
import {
  getShapeFromWings,
  getTotalDepth,
  type DeskSpec,
  type WingSide,
} from "./wings";

export type SpecSummaryRow = {
  label: string;
  value: string;
};

export type SpecCompositionSection = {
  id: string;
  title: string;
  rows: SpecSummaryRow[];
};

export type SpecPedestalSection = {
  index: number;
  kind: PedestalRowKind;
  kindLabel: string;
  height: number;
};

export type SpecPedestal = {
  index: number;
  width: number;
  depth: number;
  facing: PedestalFacing;
  facingLabel: string;
  manualFacing: boolean;
  suspended: boolean;
  floorGap: number;
  mountingLabel: string;
  handleLabel: string;
  facadeMaterialLabel: string;
  facadeAreaM2: number;
  rows: SpecPedestalSection[];
  rowsSummary: string;
  sectionCount: number;
  drawerCount: number;
  doorCount: number;
  shelfCount: number;
  handleCount: number;
  centerFromLeft: number;
  centerFromBack: number;
  attachedSide: WingSide | null;
  joinedWith: number[];
  legsModeMerge: boolean;
  note: string | null;
  price: number;
};

export type SpecEstimateItem = {
  id: string;
  label: string;
  detail: string | null;
  quantity: number;
  unit: string;
  unitPrice: number;
  amount: number;
};

export type SpecEstimateGroup = {
  id: string;
  title: string;
  items: SpecEstimateItem[];
  subtotal: number;
};

export type SpecEstimate = {
  groups: SpecEstimateGroup[];
  subtotal: number;
  adjustment: number;
  total: number;
  disclaimer: string;
};

export type SpecDrawingCorner = {
  id: CornerId;
  label: string;
  group: CornerGroup;
  radiusMm: number;
  point: Point;
};

export type SpecDrawingPedestal = {
  index: number;
  rect: { cx: number; cz: number; halfW: number; halfD: number };
  facing: PedestalFacing;
};

export type SpecDrawing = {
  spec: DeskSpec;
  totalDepth: number;
  outlineInput: OutlineInput;
  corners: SpecDrawingCorner[];
  legs: Array<[number, number]>;
  totalLegs: number;
  panelBoxes: Array<{ kind: "side" | "wing" | "back"; box: DeskPanelBox }>;
  pedestals: SpecDrawingPedestal[];
};

export type DeskSpecification = {
  code: string;
  query: string;
  shape: DeskShape;
  shapeLabel: string;
  summary: SpecSummaryRow[];
  composition: SpecCompositionSection[];
  pedestals: SpecPedestal[];
  estimate: SpecEstimate;
  drawing: SpecDrawing;
  notes: string[];
};

const FACING_LABELS: Record<PedestalFacing, string> = {
  front: "Вперёд",
  left: "Влево, в нишу",
  right: "Вправо, в нишу",
  back: "Назад",
};

const ESTIMATE_DISCLAIMER =
  "Предварительная оценка. Не является офертой; итоговая стоимость и состав уточняются после согласования.";

type DraftEstimateItem = Omit<SpecEstimateItem, "amount"> & {
  rawAmount: number;
};

type DraftEstimateGroup = {
  id: string;
  title: string;
  items: DraftEstimateItem[];
};

function configCode(query: string): string {
  let hash = 0x811c9dc5;

  for (let index = 0; index < query.length; index += 1) {
    hash ^= query.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }

  return `ATL-${(hash >>> 0)
    .toString(36)
    .toUpperCase()
    .padStart(7, "0")
    .slice(0, 6)}`;
}

function wingSize(
  snapshot: DeskSnapshot,
  side: WingSide,
): { width: number; depth: number } | null {
  if (!snapshot.wings[side]) return null;

  return side === "left"
    ? { width: snapshot.wingWidthLeft, depth: snapshot.wingDepthLeft }
    : { width: snapshot.wingWidthRight, depth: snapshot.wingDepthRight };
}

function toDeskSpec(snapshot: DeskSnapshot): DeskSpec {
  return {
    width: snapshot.width,
    depth: snapshot.depth,
    left: wingSize(snapshot, "left"),
    right: wingSize(snapshot, "right"),
  };
}

function activeCorners(snapshot: DeskSnapshot): CornerId[] {
  if (!snapshot.rounding) return [];
  return Array.from(new Set(snapshot.corners));
}

function shapeLabel(snapshot: DeskSnapshot): string {
  if (snapshot.wings.left && snapshot.wings.right) return "П-образный стол";
  if (snapshot.wings.left) return "L-образный стол с левым крылом";
  if (snapshot.wings.right) return "L-образный стол с правым крылом";
  return "Прямоугольный стол";
}

function formatArea(value: number): string {
  return value.toFixed(2).replace(".", ",");
}

function roundQuantity(value: number): number {
  return Math.round(value * 10_000) / 10_000 + 0;
}

function rowKindLabel(kind: PedestalRowKind): string {
  return (
    PEDESTAL_ROW_KINDS.find((item) => item.id === kind)?.label ?? kind
  );
}

function handleLabel(handle: PedestalHandle): string {
  return (
    PEDESTAL_HANDLES.find((item) => item.id === handle)?.label ?? handle
  );
}

function roundedRows(rows: PedestalRow[]): SpecPedestalSection[] {
  return rows.map((row, index) => ({
    index: index + 1,
    kind: row.kind,
    kindLabel: rowKindLabel(row.kind),
    height: row.height,
  }));
}

function summaryDimensions(spec: DeskSpec, totalDepth: number): string {
  const hasWings = Boolean(spec.left || spec.right);
  return hasWings
    ? `${spec.width} × ${totalDepth} мм (основа ${spec.width} × ${spec.depth})`
    : `${spec.width} × ${spec.depth} мм`;
}

function pedestalScene(
  snapshot: DeskSnapshot,
  spec: DeskSpec,
  corners: CornerId[],
  pedestals: PedestalScene["pedestals"],
): PedestalScene {
  return {
    spec,
    corners,
    outerRadiusMm: snapshot.outerRadius,
    innerRadiusMm: snapshot.innerRadius,
    support: snapshot.support,
    wingPanelLeft: snapshot.wingPanelLeft,
    wingPanelRight: snapshot.wingPanelRight,
    backPanel:
      snapshot.support === "panel" && snapshot.backPanelEnabled
        ? {
            heightMm: snapshot.backPanelHeight,
            offsetMm: snapshot.backPanelOffset,
          }
        : null,
    pedestals,
  };
}

function buildEstimate(
  snapshot: DeskSnapshot,
  priceInput: PriceInput,
): SpecEstimate {
  const price = getDeskPriceParts(priceInput);
  const mainMaterial = getDeskMaterial(snapshot.material);
  const support = getDeskSupport(snapshot.support);
  const groups: DraftEstimateGroup[] = [];

  const addGroup = (id: string, title: string): DraftEstimateGroup => {
    const group: DraftEstimateGroup = { id, title, items: [] };
    groups.push(group);
    return group;
  };
  const addItem = (
    group: DraftEstimateGroup,
    item: Omit<DraftEstimateItem, "rawAmount"> & {
      rawAmount: number;
    },
  ) => {
    if (item.rawAmount <= 0 && item.quantity <= 0) return;
    group.items.push(item);
  };

  const top = addGroup("top", "Столешница");
  addItem(top, {
    id: "desk-top",
    label: `Столешница · ${mainMaterial.label}`,
    detail: summaryDimensions(priceInput, getTotalDepth(priceInput)),
    quantity: roundQuantity(price.areaM2),
    unit: "м²",
    unitPrice: price.materialPricePerM2,
    rawAmount: price.materialCost,
  });

  const supportGroup = addGroup("support", "Опора и панели");
  addItem(supportGroup, {
    id: "support",
    label: `Опора · ${support.label}`,
    detail:
      snapshot.support === "panel"
        ? "2 боковые панели"
        : "Комплект ножек",
    quantity: 1,
    unit: "компл.",
    unitPrice: price.supportCost,
    rawAmount: price.supportCost,
  });

  if (snapshot.wingPanelLeft && price.wingPanelLeftCost > 0) {
    addItem(supportGroup, {
      id: "wing-panel-left",
      label: "Панель левого крыла",
      detail: null,
      quantity: 1,
      unit: "шт.",
      unitPrice: WING_PANEL_PRICE,
      rawAmount: price.wingPanelLeftCost,
    });
  }
  if (snapshot.wingPanelRight && price.wingPanelRightCost > 0) {
    addItem(supportGroup, {
      id: "wing-panel-right",
      label: "Панель правого крыла",
      detail: null,
      quantity: 1,
      unit: "шт.",
      unitPrice: WING_PANEL_PRICE,
      rawAmount: price.wingPanelRightCost,
    });
  }
  if (price.backPanelCost > 0) {
    addItem(supportGroup, {
      id: "back-panel",
      label: "Задник",
      detail: `высота ${snapshot.backPanelHeight} мм, отступ ${snapshot.backPanelOffset} мм`,
      quantity: 1,
      unit: "шт.",
      unitPrice: BACK_PANEL_PRICE,
      rawAmount: price.backPanelCost,
    });
  }

  if (price.outerCornerCount > 0 || price.innerCornerCount > 0) {
    const roundingGroup = addGroup("rounding", "Скругления");
    if (price.outerCornerCount > 0) {
      addItem(roundingGroup, {
        id: "rounding-outer",
        label: "Скругление внешних углов",
        detail: `радиус ${snapshot.outerRadius} мм`,
        quantity: price.outerCornerCount,
        unit: "шт.",
        unitPrice: ROUNDING_PRICE_OUTER,
        rawAmount: price.outerCornerCost,
      });
    }
    if (price.innerCornerCount > 0) {
      addItem(roundingGroup, {
        id: "rounding-inner",
        label: "Скругление внутренних углов",
        detail: `радиус ${snapshot.innerRadius} мм`,
        quantity: price.innerCornerCount,
        unit: "шт.",
        unitPrice: ROUNDING_PRICE_INNER,
        rawAmount: price.innerCornerCost,
      });
    }
  }

  snapshot.pedestals.forEach((pedestal, index) => {
    const parts = price.pedestals[index]?.parts;
    if (!parts) return;

    const facadeMaterial = getDeskMaterial(
      snapshot.pedestalFacadeMaterial ?? snapshot.material,
    );
    const pedestalGroup = addGroup(
      `pedestal-${index + 1}`,
      `Тумба ${index + 1}`,
    );

    addItem(pedestalGroup, {
      id: `pedestal-${index + 1}-carcass`,
      label: "Корпус",
      detail: null,
      quantity: 1,
      unit: "шт.",
      unitPrice: PEDESTAL_PRICE.carcass,
      rawAmount: parts.carcassCost,
    });

    if (parts.facadeAreaM2 > 0) {
      addItem(pedestalGroup, {
        id: `pedestal-${index + 1}-facade`,
        label: `Фасады · ${facadeMaterial.label}`,
        detail: null,
        quantity: roundQuantity(parts.facadeAreaM2),
        unit: "м²",
        unitPrice: parts.facadePricePerM2,
        rawAmount: parts.facadeCost,
      });
    }
    if (parts.drawerCount > 0) {
      addItem(pedestalGroup, {
        id: `pedestal-${index + 1}-drawers`,
        label: "Ящики",
        detail: null,
        quantity: parts.drawerCount,
        unit: "шт.",
        unitPrice: PEDESTAL_PRICE.drawer,
        rawAmount: parts.drawersCost,
      });
    }
    if (parts.doorCount > 0) {
      addItem(pedestalGroup, {
        id: `pedestal-${index + 1}-doors`,
        label: "Дверцы",
        detail: null,
        quantity: parts.doorCount,
        unit: "шт.",
        unitPrice: PEDESTAL_PRICE.door,
        rawAmount: parts.doorsCost,
      });
    }
    if (parts.shelfCount > 0) {
      addItem(pedestalGroup, {
        id: `pedestal-${index + 1}-shelves`,
        label: "Полки",
        detail: null,
        quantity: parts.shelfCount,
        unit: "шт.",
        unitPrice: PEDESTAL_PRICE.shelf,
        rawAmount: parts.shelvesCost,
      });
    }
    if (parts.handleCount > 0) {
      addItem(pedestalGroup, {
        id: `pedestal-${index + 1}-handles`,
        label: `Ручки · ${handleLabel(pedestal.handle)}`,
        detail: null,
        quantity: parts.handleCount,
        unit: "шт.",
        unitPrice: PEDESTAL_PRICE.handle,
        rawAmount: parts.handlesCost,
      });
    }
    if (parts.suspendedCost > 0) {
      addItem(pedestalGroup, {
        id: `pedestal-${index + 1}-suspended`,
        label: "Подвесная установка",
        detail: `отступ от пола ${pedestal.floorGap} мм`,
        quantity: 1,
        unit: "компл.",
        unitPrice: PEDESTAL_PRICE.suspended,
        rawAmount: parts.suspendedCost,
      });
    }
  });

  const mappedGroups: SpecEstimateGroup[] = groups
    .map((group) => {
      const items: SpecEstimateItem[] = group.items.map((item) => ({
        id: item.id,
        label: item.label,
        detail: item.detail,
        quantity: item.quantity,
        unit: item.unit,
        unitPrice: item.unitPrice,
        amount: Math.round(item.rawAmount),
      }));
      return {
        id: group.id,
        title: group.title,
        items,
        subtotal: items.reduce((sum, item) => sum + item.amount, 0),
      };
    })
    .filter((group) => group.items.length > 0);

  const subtotal = mappedGroups.reduce(
    (sum, group) => sum + group.subtotal,
    0,
  );

  return {
    groups: mappedGroups,
    subtotal,
    adjustment: price.total - subtotal,
    total: price.total,
    disclaimer: ESTIMATE_DISCLAIMER,
  };
}

export function buildDeskSpec(snapshot: DeskSnapshot): DeskSpecification {
  const spec = toDeskSpec(snapshot);
  const totalDepth = getTotalDepth(spec);
  const corners = activeCorners(snapshot);
  const pedestalInstances = snapshot.pedestals.map((pedestal, index) => ({
    ...pedestal,
    id: index + 1,
  }));
  const scene = pedestalScene(snapshot, spec, corners, pedestalInstances);
  const priceInput: PriceInput = {
    ...spec,
    material: snapshot.material,
    support: snapshot.support,
    rounding: snapshot.rounding,
    corners: snapshot.corners,
    wingPanelLeft: snapshot.wingPanelLeft,
    wingPanelRight: snapshot.wingPanelRight,
    backPanel: snapshot.support === "panel" && snapshot.backPanelEnabled,
    pedestals: snapshot.pedestals.map((pedestal) => ({
      width: pedestal.width,
      depth: pedestal.depth,
      handle: pedestal.handle,
      material: snapshot.pedestalFacadeMaterial,
      rows: pedestal.rows,
      suspended: pedestal.suspended,
    })),
  };
  const price = getDeskPriceParts(priceInput);
  const joinResult = getPedestalJoinGroups(spec, pedestalInstances);
  const pedestals: SpecPedestal[] = pedestalInstances.map(
    (pedestal, index) => {
      const facing = getPedestalFacing(
        spec,
        pedestal.x,
        pedestal.z,
        pedestal.facing,
      );
      const attachedSide = getAttachedPedestalSide(scene, pedestal);
      const joinedWith = (joinResult.neighbors.get(pedestal.id) ?? [])
        .slice()
        .sort((a, b) => a - b);
      const rows = roundedRows(pedestal.rows);
      const parts = price.pedestals[index]?.parts;
      const manualFacing = pedestal.facing !== null;
      const noteParts: string[] = [];

      if (joinedWith.length > 0) {
        noteParts.push(
          joinedWith.length === 1
            ? `Общая стенка с тумбой ${joinedWith[0]}`
            : `Общая стенка с тумбами ${joinedWith.join(", ")}`,
        );
      }
      if (attachedSide) {
        noteParts.push(
          `Пристыкована к ${attachedSide === "left" ? "левой" : "правой"} боковине`,
        );
      }
      if (
        snapshot.support === "legs" &&
        !pedestal.suspended &&
        pedestal.legsMode === "merge"
      ) {
        noteParts.push("Убирает ближайшие ножки");
      }
      if (manualFacing) {
        noteParts.push(
          `Разворот вручную: ${FACING_LABELS[facing].toLowerCase()}`,
        );
      }

      return {
        index: index + 1,
        width: pedestal.width,
        depth: pedestal.depth,
        facing,
        facingLabel: FACING_LABELS[facing],
        manualFacing,
        suspended: pedestal.suspended,
        floorGap: pedestal.floorGap,
        mountingLabel: pedestal.suspended
          ? `Подвесная, отступ от пола ${pedestal.floorGap} мм`
          : `Напольная, цоколь ${PEDESTAL_DIMS.plinthMm} мм`,
        handleLabel: handleLabel(pedestal.handle),
        facadeMaterialLabel: getDeskMaterial(
          snapshot.pedestalFacadeMaterial ?? snapshot.material,
        ).label,
        facadeAreaM2: parts?.facadeAreaM2 ?? 0,
        rows,
        rowsSummary: rows
          .map((row) => `${row.height} мм — ${row.kindLabel.toLowerCase()}`)
          .join(" · "),
        sectionCount: pedestal.rows.length,
        drawerCount: parts?.drawerCount ?? 0,
        doorCount: parts?.doorCount ?? 0,
        shelfCount: parts?.shelfCount ?? 0,
        handleCount: parts?.handleCount ?? 0,
        centerFromLeft: Math.round(pedestal.x + snapshot.width / 2),
        centerFromBack: Math.round(pedestal.z + totalDepth / 2),
        attachedSide,
        joinedWith,
        legsModeMerge:
          snapshot.support === "legs" && pedestal.legsMode === "merge",
        note: noteParts.length > 0 ? noteParts.join("; ") : null,
        price: parts?.total ?? 0,
      };
    },
  );

  const mainMaterial = getDeskMaterial(snapshot.material);
  const support = getDeskSupport(snapshot.support);
  const hasWings = Boolean(snapshot.wings.left || snapshot.wings.right);
  const formatDimensions = `${snapshot.width} × ${totalDepth} мм${
    hasWings ? ` (основа ${snapshot.width} × ${snapshot.depth})` : ""
  }`;
  const selectedOuter = corners.filter(
    (id) => getCornerGroup(id) === "outer",
  );
  const selectedInner = corners.filter(
    (id) => getCornerGroup(id) === "inner",
  );
  const wingTextParts: string[] = [];
  if (snapshot.wings.left) {
    wingTextParts.push(
      `левое — ${snapshot.wingWidthLeft} × ${snapshot.wingDepthLeft} мм`,
    );
  }
  if (snapshot.wings.right) {
    wingTextParts.push(
      `правое — ${snapshot.wingWidthRight} × ${snapshot.wingDepthRight} мм`,
    );
  }
  const activeLegs =
    snapshot.support === "legs" ? getActiveLegPositions(scene) : [];
  const totalLegs =
    snapshot.support === "legs" ? getDeskLegPositions(spec).length : 0;
  const joinedPairs = joinResult.groups.filter(
    (group) => group.members.length > 1,
  );
  const joinedSummary =
    joinedPairs.length > 0
      ? joinedPairs
          .map((group) =>
            group.members
              .map((member) => `Тумба ${member.pedestal.id}`)
              .join(" + "),
          )
          .join("; ")
      : "нет";
  const attachedPedestals = pedestals.filter(
    (pedestal) => pedestal.attachedSide,
  );

  const composition: SpecCompositionSection[] = [
    {
      id: "top",
      title: "Столешница",
      rows: [
        { label: "Форма", value: shapeLabel(snapshot) },
        { label: "Габариты", value: formatDimensions },
        ...(wingTextParts.length > 0
          ? [{ label: "Крылья", value: wingTextParts.join("; ") }]
          : []),
        {
          label: "Площадь",
          value: `${formatArea(price.areaM2)} м²`,
        },
        { label: "Материал", value: mainMaterial.label },
        {
          label: "Толщина / высота",
          value: `${TOP_THICKNESS_MM} / ${DESK_HEIGHT_MM} мм`,
        },
      ],
    },
    {
      id: "support",
      title: "Опора и панели",
      rows: [
        { label: "Тип опоры", value: support.label },
        ...(snapshot.support === "legs"
          ? [
              {
                label: "Ножки",
                value:
                  activeLegs.length === totalLegs
                    ? `${totalLegs} шт.`
                    : `${activeLegs.length} из ${totalLegs} шт. (часть заменена тумбами)`,
              },
            ]
          : [
              { label: "Боковины", value: "2 шт." },
              {
                label: "Панели крыльев",
                value:
                  [
                    snapshot.wings.left && snapshot.wingPanelLeft
                      ? "левая"
                      : null,
                    snapshot.wings.right && snapshot.wingPanelRight
                      ? "правая"
                      : null,
                  ]
                    .filter(Boolean)
                    .join(", ") || "нет",
              },
              {
                label: "Задник",
                value: snapshot.backPanelEnabled
                  ? `есть · высота ${snapshot.backPanelHeight} мм, отступ ${snapshot.backPanelOffset} мм`
                  : "нет",
              },
            ]),
      ],
    },
    {
      id: "rounding",
      title: "Скругления",
      rows:
        snapshot.rounding && corners.length > 0
          ? [
              {
                label: `Внешние · R${snapshot.outerRadius} мм`,
                value:
                  selectedOuter.length > 0
                    ? `${selectedOuter.map(getCornerLabel).join(", ")} (${selectedOuter.length} шт.)`
                    : "нет",
              },
              {
                label: `Внутренние · R${snapshot.innerRadius} мм`,
                value:
                  selectedInner.length > 0
                    ? `${selectedInner.map(getCornerLabel).join(", ")} (${selectedInner.length} шт.)`
                    : "нет",
              },
            ]
          : [{ label: "Скругления", value: snapshot.rounding ? "не выбраны" : "нет" }],
    },
    {
      id: "pedestals",
      title: "Тумбы",
      rows:
        pedestals.length > 0
          ? [
              { label: "Количество", value: `${pedestals.length} шт.` },
              {
                label: "Фасады",
                value: pedestals[0].facadeMaterialLabel,
              },
              { label: "Общая стенка", value: joinedSummary },
            ]
          : [{ label: "Тумбы", value: "не выбраны" }],
    },
  ];

  const notes: string[] = [
    "Размеры указаны в миллиметрах. Разметка — вид сверху, рабочая сторона внизу.",
  ];
  if (pedestals.length > 0) {
    notes.push(
      "Позиции тумб указаны по центру от левого и заднего края столешницы.",
    );
  }
  if (joinedPairs.length > 0) {
    notes.push(
      joinResult.groups
        .filter((group) => group.members.length > 1)
        .map(
          (group) =>
            `${group.members
              .map((member) => `Тумба ${member.pedestal.id}`)
              .join(" и ")} — общая боковая стенка.`,
        )
        .join(" "),
    );
  }
  if (attachedPedestals.length > 0) {
    notes.push(
      attachedPedestals
        .map(
          (pedestal) =>
            `Тумба ${pedestal.index} пристыкована к ${pedestal.attachedSide === "left" ? "левой" : "правой"} боковине.`,
        )
        .join(" "),
    );
  }
  if (snapshot.support === "legs") {
    const merging = pedestals
      .filter((pedestal) => pedestal.legsModeMerge && !pedestal.suspended)
      .map((pedestal) => pedestal.index);
    if (merging.length > 0) {
      notes.push(
        `Тумбы ${merging.join(", ")} убирают ближайшие ножки; активных ножек: ${activeLegs.length} из ${totalLegs}.`,
      );
    }
  }
  const manualPedestals = pedestals.filter((pedestal) => pedestal.manualFacing);
  if (manualPedestals.length > 0) {
    notes.push(
      manualPedestals
        .map(
          (pedestal) =>
            `Тумба ${pedestal.index} — фасады развёрнуты вручную (${getPedestalFacingLabel(pedestal.facing)}).`,
        )
        .join(" "),
    );
  }
  if (
    snapshot.support === "panel" &&
    snapshot.backPanelEnabled &&
    (corners.includes("back-left") || corners.includes("back-right"))
  ) {
    notes.push("Задник сдвинут вперёд к скруглённым задним углам.");
  }

  const outlineInput: OutlineInput = {
    widthMm: snapshot.width,
    depthMm: snapshot.depth,
    leftWing: snapshot.wings.left
      ? { widthMm: snapshot.wingWidthLeft, depthMm: snapshot.wingDepthLeft }
      : null,
    rightWing: snapshot.wings.right
      ? {
          widthMm: snapshot.wingWidthRight,
          depthMm: snapshot.wingDepthRight,
        }
      : null,
    corners,
    outerRadiusMm: snapshot.outerRadius,
    innerRadiusMm: snapshot.innerRadius,
  };
  const cornerPoints = getDeskCornerPoints(outlineInput);
  const selectedCornerLabels: SpecDrawingCorner[] = corners.flatMap((id) => {
    const point = cornerPoints.find((corner) => corner.id === id)?.point;
    if (!point) return [];
    const group = getCornerGroup(id);
    if (!group) return [];
    return [
      {
        id,
        label: getCornerLabel(id),
        group,
        radiusMm:
          group === "inner" ? snapshot.innerRadius : snapshot.outerRadius,
        point,
      },
    ];
  });
  const geometryInput: DeskGeometryInput = {
    ...spec,
    corners,
    outerRadiusMm: snapshot.outerRadius,
    innerRadiusMm: snapshot.innerRadius,
  };
  const panelBoxes: SpecDrawing["panelBoxes"] = [];
  if (snapshot.support === "panel") {
    for (const box of getDeskPanelBoxes(geometryInput)) {
      panelBoxes.push({ kind: "side", box });
    }
    for (const side of ["left", "right"] as const) {
      const enabled =
        side === "left" ? snapshot.wingPanelLeft : snapshot.wingPanelRight;
      if (!enabled || !snapshot.wings[side]) continue;
      const box = getDeskWingPanelBox(geometryInput, side);
      if (box) panelBoxes.push({ kind: "wing", box });
    }
    if (snapshot.backPanelEnabled) {
      const box = getDeskBackPanelBox(geometryInput, {
        heightMm: snapshot.backPanelHeight,
        offsetMm: snapshot.backPanelOffset,
      });
      if (box) panelBoxes.push({ kind: "back", box });
    }
  }

  const query = buildDeskSearch(snapshot);
  const shape = getShapeFromWings(snapshot.wings);

  return {
    code: configCode(query),
    query,
    shape,
    shapeLabel: shapeLabel(snapshot),
    summary: [
      { label: "Форма", value: shapeLabel(snapshot) },
      { label: "Габариты", value: formatDimensions },
      { label: "Материал", value: mainMaterial.label },
      { label: "Опора", value: support.label },
      {
        label: "Тумбы",
        value: pedestals.length > 0 ? `${pedestals.length} шт.` : "нет",
      },
    ],
    composition,
    pedestals,
    estimate: buildEstimate(snapshot, priceInput),
    drawing: {
      spec,
      totalDepth,
      outlineInput,
      corners: selectedCornerLabels,
      legs: activeLegs,
      totalLegs,
      panelBoxes,
      pedestals: pedestalInstances.map((pedestal, index) => ({
        index: index + 1,
        rect: getPedestalRect(spec, pedestal, pedestal.facing).rect,
        facing: getPedestalFacing(spec, pedestal.x, pedestal.z, pedestal.facing),
      })),
    },
    notes,
  };
}
