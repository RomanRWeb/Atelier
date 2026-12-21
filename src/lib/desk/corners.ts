import type { DeskWings } from "./wings";

export type CornerGroup = "outer" | "inner";

export type CornerId =
  | "back-left"
  | "back-right"
  | "front-left"
  | "front-right"
  | "right-wing-inner"
  | "left-wing-inner"
  | "inner-left"
  | "inner-right"
  | "main-front-left"
  | "main-front-right";

export type CornerInfo = {
  id: CornerId;
  group: CornerGroup;
  label: string;
};

const CORNER_INFO: Record<CornerId, Omit<CornerInfo, "id">> = {
  "back-left": { group: "outer", label: "Задний левый" },
  "back-right": { group: "outer", label: "Задний правый" },
  "front-left": { group: "outer", label: "Передний левый" },
  "front-right": { group: "outer", label: "Передний правый" },
  "right-wing-inner": {
    group: "outer",
    label: "Передний внутренний (правое крыло)",
  },
  "left-wing-inner": {
    group: "outer",
    label: "Передний внутренний (левое крыло)",
  },
  "inner-left": { group: "inner", label: "Внутренний (слева)" },
  "inner-right": { group: "inner", label: "Внутренний (справа)" },
  "main-front-left": { group: "outer", label: "Передний левый (основа)" },
  "main-front-right": { group: "outer", label: "Передний правый (основа)" },
};

const RECT_IDS: CornerId[] = [
  "back-left",
  "back-right",
  "front-right",
  "front-left",
];

const L_RIGHT_IDS: CornerId[] = [
  "back-left",
  "back-right",
  "front-right",
  "right-wing-inner",
  "inner-right",
  "main-front-left",
];

const L_LEFT_IDS: CornerId[] = [
  "back-left",
  "back-right",
  "main-front-right",
  "inner-left",
  "left-wing-inner",
  "front-left",
];

const P_IDS: CornerId[] = [
  "back-left",
  "back-right",
  "front-right",
  "right-wing-inner",
  "inner-right",
  "inner-left",
  "left-wing-inner",
  "front-left",
];

export function getCornersForWings(wings: DeskWings): CornerInfo[] {
  let ids: CornerId[];

  if (wings.left && wings.right) ids = P_IDS;
  else if (wings.left) ids = L_LEFT_IDS;
  else if (wings.right) ids = L_RIGHT_IDS;
  else ids = RECT_IDS;

  return ids.map((id) => ({ id, ...CORNER_INFO[id] }));
}

export function getCornerInfo(id: string): CornerInfo | undefined {
  if (!(id in CORNER_INFO)) return undefined;
  const info = CORNER_INFO[id as CornerId];
  return { id: id as CornerId, ...info };
}

export function isCornerAllowed(wings: DeskWings, id: string): boolean {
  return getCornersForWings(wings).some((corner) => corner.id === id);
}

export function getCornerGroup(id: string): CornerGroup | null {
  return getCornerInfo(id)?.group ?? null;
}

export function getCornerLabel(id: string): string {
  return getCornerInfo(id)?.label ?? "";
}
