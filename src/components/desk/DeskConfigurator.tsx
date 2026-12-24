"use client";

import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import {
  useEffect,
  useId,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from "react";
import { Actions } from "@/components/workspace/Actions";
import { PriceBlock } from "@/components/workspace/PriceBlock";
import { Swatches } from "@/components/workspace/Swatches";
import { Workspace } from "@/components/workspace/Workspace";
import workspaceStyles from "@/components/workspace/Workspace.module.css";
import {
  CabinetIcon,
  ResizeIcon,
  RoundingIcon,
} from "@/components/icons/PlanIcons";
import { useDeskUrlSync } from "@/hooks/use-desk-url-sync";
import {
  BACK_PANEL_LIMITS,
  BACK_PANEL_PRICE,
  DESK_MATERIALS,
  DESK_SUPPORTS,
  LIMITS,
  PEDESTAL_DIMS,
  PEDESTAL_HANDLES,
  PEDESTAL_ROW_KINDS,
  calcDeskPrice,
  getBackPanelMaxOffset,
  getDeskMaterial,
  getDeskSupport,
  getPedestalFloorGapMax,
  getPedestalLimit,
  type PedestalFacing,
  type PedestalRowKind,
} from "@/lib/desk/options";
import { getDeskLegPositions } from "@/lib/desk/geometry";
import {
  getDepthMax,
  getWidthMin,
  getWingDepthMax,
  getWingWidthMax,
} from "@/lib/desk/constraints";
import { getCornersForWings } from "@/lib/desk/corners";
import {
  findPresetPlacement,
  getActiveLegPositions,
  getAttachedPedestalSide,
  getPedestalFacing,
  getPedestalFacingLabel,
  getPedestalReasonText,
  snapPedestal,
  validatePedestal,
  type PedestalPreset,
  type PedestalScene,
} from "@/lib/desk/pedestal";
import { getRowsAreaHeight, maxRowsForHeight } from "@/lib/desk/pedestalRows";
import { getPedestalJoinGroups } from "@/lib/desk/pedestalJoin";
import type { WingSide } from "@/lib/desk/wings";
import { formatPrice } from "@/lib/format";
import {
  useDeskConfig,
  type ClampNoticeField,
  type DeskPlan,
} from "@/store/useDeskConfig";
import { DeskDiagram } from "./DeskDiagram";
import styles from "./Desk.module.css";

const Scene = dynamic(() => import("./DeskScene"), {
  ssr: false,
  loading: () => (
    <div className={workspaceStyles.loading}>Загружаем 3D-сцену…</div>
  ),
});

type DimensionInputProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  hint?: string | null;
  onChange: (value: number) => void;
};

function DimensionInput({
  label,
  value,
  min,
  max,
  step,
  hint = null,
  onChange,
}: DimensionInputProps) {
  // While editing we keep the raw string; the store only receives valid
  // numbers so the scene and URL update live.
  const [draft, setDraft] = useState<string | null>(null);
  const hintId = useId();
  const shown = draft ?? String(value);

  function handleChange(raw: string) {
    setDraft(raw);
    if (raw.trim() === "") return;
    const parsed = Number(raw);

    if (Number.isFinite(parsed) && parsed >= min && parsed <= max) {
      onChange(parsed);
    }
  }

  function handleBlur() {
    if (draft === null) return;
    if (draft.trim() !== "") {
      const parsed = Number(draft);
      if (Number.isFinite(parsed)) {
        // Pass the raw value: the store clamps it and raises a notice.
        onChange(parsed);
      }
    }
    setDraft(null);
  }

  return (
    <label className={styles.field}>
      <span>{label}</span>
      <input
        className={styles.input}
        type="number"
        inputMode="numeric"
        aria-label={label}
        value={shown}
        min={min}
        max={max}
        step={step}
        aria-describedby={hint ? hintId : undefined}
        onChange={(event) => handleChange(event.target.value)}
        onBlur={handleBlur}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
      />
      {hint ? (
        <span id={hintId} className={styles.clampHint} role="status">
          {hint}
        </span>
      ) : null}
    </label>
  );
}

type RowHeightInputProps = {
  value: number;
  min: number;
  max: number;
  label: string;
  onChange: (value: number) => void;
};

function RowHeightInput({
  value,
  min,
  max,
  label,
  onChange,
}: RowHeightInputProps) {
  const [draft, setDraft] = useState<{
    raw: string;
    base: number;
  } | null>(null);
  const activeDraft = draft && draft.base === value ? draft.raw : null;
  const shown = activeDraft ?? String(value);

  function commit(raw: string) {
    if (raw.trim() === "") return;
    const parsed = Number(raw);
    const next = Number.isFinite(parsed)
      ? Math.min(max, Math.max(min, parsed))
      : value;
    onChange(next);
  }

  return (
    <input
      className={styles.rowInput}
      type="number"
      inputMode="numeric"
      aria-label={label}
      value={shown}
      min={min}
      max={max}
      step={PEDESTAL_DIMS.rowStepMm}
      onChange={(event) => {
        const raw = event.target.value;
        setDraft({ raw, base: value });
        const parsed = Number(raw);
        if (Number.isFinite(parsed) && parsed >= min && parsed <= max) {
          onChange(parsed);
        }
      }}
      onBlur={() => {
        if (activeDraft !== null) commit(activeDraft);
        setDraft(null);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
    />
  );
}

type FacingAngleInputProps = {
  facing: PedestalFacing;
  onChange: (facing: PedestalFacing) => void;
};

function parseFacingAngle(raw: string): PedestalFacing | null {
  const trimmed = raw.trim();
  if (trimmed === "") return null;

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed % 90 !== 0) return null;

  return degreesToFacing(((parsed % 360) + 360) % 360);
}

function FacingAngleInput({ facing, onChange }: FacingAngleInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? String(facingToDegrees(facing));

  function cycle(delta: 90 | -90) {
    const next = (facingToDegrees(facing) + delta + 360) % 360;
    setDraft(null);
    onChange(degreesToFacing(next));
  }

  return (
    <input
      className={styles.angleInput}
      type="number"
      inputMode="numeric"
      aria-label="Поворот фасадов, градусы"
      value={shown}
      step={90}
      onChange={(event) => {
        const raw = event.target.value;
        setDraft(raw);
        const next = parseFacingAngle(raw);
        if (!next) return;

        const parsed = Number(raw.trim());
        const normalized = ((parsed % 360) + 360) % 360;
        if (normalized !== parsed) setDraft(String(normalized));
        onChange(next);
      }}
      onBlur={() => {
        if (draft !== null) {
          const next = parseFacingAngle(draft);
          if (next) onChange(next);
        }
        setDraft(null);
      }}
      onKeyDown={(event) => {
        if (event.key === "ArrowUp") {
          event.preventDefault();
          cycle(90);
          return;
        }
        if (event.key === "ArrowDown") {
          event.preventDefault();
          cycle(-90);
          return;
        }
        if (event.key === "Enter") event.currentTarget.blur();
      }}
    />
  );
}

function subscribeCompactViewport(callback: () => void) {
  const media = window.matchMedia("(max-width: 1023px)");
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

function getCompactViewportSnapshot() {
  return window.matchMedia("(max-width: 1023px)").matches;
}

function getCompactViewportServerSnapshot() {
  return false;
}

function useCompactViewport() {
  return useSyncExternalStore(
    subscribeCompactViewport,
    getCompactViewportSnapshot,
    getCompactViewportServerSnapshot,
  );
}

function ClampToast({
  notice,
  onDismiss,
}: {
  notice: { id: number; message: string };
  onDismiss: (id: number) => void;
}) {
  useEffect(() => {
    const timer = window.setTimeout(() => onDismiss(notice.id), 5000);
    return () => window.clearTimeout(timer);
  }, [notice.id, onDismiss]);

  return (
    <div className={styles.clampToast} role="status">
      <span>{notice.message}</span>
      <button
        type="button"
        className={styles.clampToastClose}
        aria-label="Закрыть уведомление"
        onClick={() => onDismiss(notice.id)}
      >
        ×
      </button>
    </div>
  );
}

const WING_SIDES: WingSide[] = ["left", "right"];

function sideName(side: WingSide): string {
  return side === "left" ? "левого" : "правого";
}

const PLANS: Array<{
  id: DeskPlan;
  label: string;
  Icon: typeof ResizeIcon;
}> = [
  { id: "size", label: "Размеры", Icon: ResizeIcon },
  { id: "corner", label: "Углы", Icon: RoundingIcon },
  { id: "cabinet", label: "Тумба", Icon: CabinetIcon },
];

const PEDESTAL_PRESETS: Array<{ id: PedestalPreset; label: string }> = [
  { id: "left", label: "Слева" },
  { id: "center", label: "По центру" },
  { id: "right", label: "Справа" },
];

const FACING_DEGREES: Record<PedestalFacing, number> = {
  front: 0,
  right: 90,
  back: 180,
  left: 270,
};

function facingToDegrees(facing: PedestalFacing): number {
  return FACING_DEGREES[facing];
}

function degreesToFacing(degrees: number): PedestalFacing {
  const normalized = ((Math.round(degrees / 90) * 90) % 360 + 360) % 360;

  if (normalized === 90) return "right";
  if (normalized === 180) return "back";
  if (normalized === 270) return "left";
  return "front";
}

export function DeskConfigurator() {
  useDeskUrlSync();
  const router = useRouter();

  const plan = useDeskConfig((state) => state.plan);
  const wings = useDeskConfig((state) => state.wings);
  const width = useDeskConfig((state) => state.width);
  const depth = useDeskConfig((state) => state.depth);
  const wingWidthLeft = useDeskConfig((state) => state.wingWidthLeft);
  const wingDepthLeft = useDeskConfig((state) => state.wingDepthLeft);
  const wingWidthRight = useDeskConfig((state) => state.wingWidthRight);
  const wingDepthRight = useDeskConfig((state) => state.wingDepthRight);
  const materialId = useDeskConfig((state) => state.material);
  const support = useDeskConfig((state) => state.support);
  const rounding = useDeskConfig((state) => state.rounding);
  const corners = useDeskConfig((state) => state.corners);
  const outerRadius = useDeskConfig((state) => state.outerRadius);
  const innerRadius = useDeskConfig((state) => state.innerRadius);
  const wingPanelLeft = useDeskConfig((state) => state.wingPanelLeft);
  const wingPanelRight = useDeskConfig((state) => state.wingPanelRight);
  const pedestals = useDeskConfig((state) => state.pedestals);
  const activePedestalId = useDeskConfig((state) => state.activePedestalId);
  const pedestalFacadeMaterial = useDeskConfig(
    (state) => state.pedestalFacadeMaterial,
  );
  const backPanelEnabled = useDeskConfig((state) => state.backPanelEnabled);
  const backPanelHeight = useDeskConfig((state) => state.backPanelHeight);
  const backPanelOffset = useDeskConfig((state) => state.backPanelOffset);
  const clampNotices = useDeskConfig((state) => state.clampNotices);
  const lastRemovedPedestal = useDeskConfig(
    (state) => state.lastRemovedPedestal,
  );
  const isCompactViewport = useCompactViewport();

  const setPlan = useDeskConfig((state) => state.setPlan);
  const setWing = useDeskConfig((state) => state.setWing);
  const setWidth = useDeskConfig((state) => state.setWidth);
  const setDepth = useDeskConfig((state) => state.setDepth);
  const setWingWidth = useDeskConfig((state) => state.setWingWidth);
  const setWingDepth = useDeskConfig((state) => state.setWingDepth);
  const setMaterial = useDeskConfig((state) => state.setMaterial);
  const setSupport = useDeskConfig((state) => state.setSupport);
  const setRounding = useDeskConfig((state) => state.setRounding);
  const toggleCorner = useDeskConfig((state) => state.toggleCorner);
  const clearCorners = useDeskConfig((state) => state.clearCorners);
  const setOuterRadius = useDeskConfig((state) => state.setOuterRadius);
  const setInnerRadius = useDeskConfig((state) => state.setInnerRadius);
  const setWingPanel = useDeskConfig((state) => state.setWingPanel);
  const setBackPanel = useDeskConfig((state) => state.setBackPanel);
  const setBackPanelHeight = useDeskConfig(
    (state) => state.setBackPanelHeight,
  );
  const setBackPanelOffset = useDeskConfig(
    (state) => state.setBackPanelOffset,
  );
  const dismissClampNotice = useDeskConfig(
    (state) => state.dismissClampNotice,
  );
  const addPedestal = useDeskConfig((state) => state.addPedestal);
  const removePedestal = useDeskConfig((state) => state.removePedestal);
  const undoRemovePedestal = useDeskConfig(
    (state) => state.undoRemovePedestal,
  );
  const dismissRemovedPedestal = useDeskConfig(
    (state) => state.dismissRemovedPedestal,
  );
  const selectPedestal = useDeskConfig((state) => state.selectPedestal);
  const setPedestalFacadeMaterial = useDeskConfig(
    (state) => state.setPedestalFacadeMaterial,
  );
  const setPedestalWidth = useDeskConfig((state) => state.setPedestalWidth);
  const setPedestalDepth = useDeskConfig((state) => state.setPedestalDepth);
  const setPedestalHandle = useDeskConfig((state) => state.setPedestalHandle);
  const movePedestal = useDeskConfig((state) => state.movePedestal);
  const placePedestal = useDeskConfig((state) => state.placePedestal);
  const setLegsMode = useDeskConfig((state) => state.setLegsMode);
  const setPanelMode = useDeskConfig((state) => state.setPanelMode);
  const setPedestalFacing = useDeskConfig((state) => state.setPedestalFacing);
  const setPedestalSuspended = useDeskConfig(
    (state) => state.setPedestalSuspended,
  );
  const setPedestalFloorGap = useDeskConfig(
    (state) => state.setPedestalFloorGap,
  );
  const setPedestalRowKind = useDeskConfig(
    (state) => state.setPedestalRowKind,
  );
  const setPedestalRowHeight = useDeskConfig(
    (state) => state.setPedestalRowHeight,
  );
  const addPedestalRow = useDeskConfig((state) => state.addPedestalRow);
  const removePedestalRow = useDeskConfig(
    (state) => state.removePedestalRow,
  );

  const [addError, setAddError] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const addErrorKey = `${width}:${depth}:${support}:${wings.left ? 1 : 0}:${wings.right ? 1 : 0}`;
  const activeAddError =
    addError?.key === addErrorKey ? addError.message : null;

  useEffect(() => {
    if (!lastRemovedPedestal) return;
    const timer = window.setTimeout(dismissRemovedPedestal, 8000);
    return () => window.clearTimeout(timer);
  }, [lastRemovedPedestal, dismissRemovedPedestal]);

  const activePedestal =
    pedestals.find((item) => item.id === activePedestalId) ??
    pedestals[0] ??
    null;
  const pedestalEnabled = activePedestal !== null;
  const pedestalWidth = activePedestal?.width ?? 450;
  const pedestalDepth = activePedestal?.depth ?? 500;
  const pedestalHandle = activePedestal?.handle ?? "profile";
  const pedestalRows = activePedestal?.rows ?? [];
  const legsMode = activePedestal?.legsMode ?? "keep";
  const panelMode = activePedestal?.panelMode ?? "keep";
  const pedestalFacingOverride = activePedestal?.facing ?? null;
  const pedestalSuspended = activePedestal?.suspended ?? false;
  const pedestalFloorGap = activePedestal?.floorGap ?? 200;
  const maxPedestals = getPedestalLimit(wings);
  const fieldNotice = (field: ClampNoticeField) =>
    isCompactViewport
      ? null
      : clampNotices.find((notice) => notice.field === field)?.message ??
        null;

  const hasWings = wings.left || wings.right;
  const bothWings = wings.left && wings.right;
  const wingWidth = (side: WingSide) =>
    side === "left" ? wingWidthLeft : wingWidthRight;
  const wingDepth = (side: WingSide) =>
    side === "left" ? wingDepthLeft : wingDepthRight;
  const otherWingWidth = (side: WingSide) =>
    side === "left" ? wingWidthRight : wingWidthLeft;

  const material = getDeskMaterial(materialId);
  const supportOption = getDeskSupport(support);
  const price = calcDeskPrice({
    width,
    depth,
    left: wings.left
      ? { width: wingWidthLeft, depth: wingDepthLeft }
      : null,
    right: wings.right
      ? { width: wingWidthRight, depth: wingDepthRight }
      : null,
    material: materialId,
    support,
    rounding,
    corners,
    wingPanelLeft,
    wingPanelRight,
    backPanel: support === "panel" && backPanelEnabled,
    pedestals: pedestals.map((item) => ({
      width: item.width,
      depth: item.depth,
      handle: item.handle,
      material: pedestalFacadeMaterial,
      rows: item.rows,
      suspended: item.suspended,
    })),
  });

  const scene: PedestalScene = {
    spec: {
      width,
      depth,
      left: wings.left
        ? { width: wingWidthLeft, depth: wingDepthLeft }
        : null,
      right: wings.right
        ? { width: wingWidthRight, depth: wingDepthRight }
        : null,
    },
    corners: rounding ? corners : [],
    outerRadiusMm: outerRadius,
    innerRadiusMm: innerRadius,
    support,
    wingPanelLeft,
    wingPanelRight,
    backPanel:
      support === "panel" && backPanelEnabled
        ? { heightMm: backPanelHeight, offsetMm: backPanelOffset }
        : null,
    pedestals,
  };
  const activePlacement = activePedestal
    ? snapPedestal(scene, activePedestal)
    : null;
  const pedestalValidity = activePlacement
    ? validatePedestal(scene, activePlacement)
    : null;
  const autoFacing: PedestalFacing = activePlacement
    ? getPedestalFacing(scene.spec, activePlacement.x, activePlacement.z)
    : "front";
  const effectiveFacing = pedestalFacingOverride ?? autoFacing;
  const attachedSide = activePlacement
    ? getAttachedPedestalSide(scene, activePlacement)
    : null;
  const totalLegs =
    support === "legs" ? getDeskLegPositions(scene.spec).length : 0;
  const activeLegs = getActiveLegPositions(scene).length;
  const rowsTotal = getRowsAreaHeight(pedestalSuspended, pedestalFloorGap);
  const rowsHeightSum = pedestalRows.reduce(
    (sum, row) => sum + row.height,
    0,
  );
  const pedestalPresetPositions = activePlacement
    ? {
        left: findPresetPlacement(scene, activePlacement, "left"),
        center: findPresetPlacement(scene, activePlacement, "center"),
        right: findPresetPlacement(scene, activePlacement, "right"),
      }
    : null;
  const facadeMaterial = getDeskMaterial(
    pedestalFacadeMaterial ?? materialId,
  );
  const joinInfo = getPedestalJoinGroups(scene.spec, pedestals);
  const joinedNeighbors =
    activePedestal !== null
      ? (joinInfo.neighbors.get(activePedestal.id) ?? [])
      : [];
  const joinedLabels = joinedNeighbors
    .map((id) => {
      const index = pedestals.findIndex((item) => item.id === id);
      return index >= 0 ? `Тумба ${index + 1}` : null;
    })
    .filter((label): label is string => label !== null);

  function handleAddPedestal() {
    const ok = addPedestal();
    setAddError(
      ok
        ? null
        : {
            key: addErrorKey,
            message:
              pedestals.length > 0
                ? "Свободного места для ещё одной тумбы нет — сдвиньте или удалите существующую."
                : "Не удалось подобрать место для тумбы при этих габаритах — измените глубину стола или опору.",
          },
    );
  }

  function handleRemovePedestal(id: number) {
    setAddError(null);
    removePedestal(id);
    requestAnimationFrame(() => {
      const activeTab = document.querySelector<HTMLButtonElement>(
        '[role="tablist"][aria-label="Тумбы"] [role="tab"][aria-selected="true"]',
      );
      if (activeTab) {
        activeTab.focus();
        return;
      }
      document
        .querySelector<HTMLButtonElement>('button[aria-label="Добавить тумбу"]')
        ?.focus();
    });
  }

  function handleUndoRemovePedestal() {
    const restoredId = lastRemovedPedestal?.pedestal.id;
    undoRemovePedestal();
    if (restoredId === undefined) return;
    requestAnimationFrame(() => {
      document.getElementById(`pedestal-tab-${restoredId}`)?.focus();
    });
  }

  function handlePedestalTabKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    id: number,
  ) {
    if (
      event.key !== "ArrowRight" &&
      event.key !== "ArrowLeft" &&
      event.key !== "Home" &&
      event.key !== "End"
    ) {
      return;
    }
    event.preventDefault();
    setAddError(null);

    const index = pedestals.findIndex((item) => item.id === id);
    if (index < 0) return;

    let nextIndex = index;
    if (event.key === "ArrowRight") {
      nextIndex = (index + 1) % pedestals.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (index - 1 + pedestals.length) % pedestals.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else {
      nextIndex = pedestals.length - 1;
    }

    const next = pedestals[nextIndex];
    selectPedestal(next.id);
    requestAnimationFrame(() => {
      document.getElementById(`pedestal-tab-${next.id}`)?.focus();
    });
  }

  const shapeCorners = getCornersForWings(wings);
  const selectedCorners = shapeCorners.filter((corner) =>
    corners.includes(corner.id),
  );
  const hasOuterCorners = selectedCorners.some(
    (corner) => corner.group === "outer",
  );
  const hasInnerGroup = shapeCorners.some(
    (corner) => corner.group === "inner",
  );
  const hasInnerCorners = selectedCorners.some(
    (corner) => corner.group === "inner",
  );

  function handlePlanKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    current: DeskPlan,
  ) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();

    const index = PLANS.findIndex((item) => item.id === current);
    const step = event.key === "ArrowRight" ? 1 : PLANS.length - 1;
    const next = PLANS[(index + step) % PLANS.length].id;
    setPlan(next);
    requestAnimationFrame(() => {
      document.getElementById(`plan-tab-${next}`)?.focus();
    });
  }

  const dimensionsFieldset = (
    <fieldset className={`${workspaceStyles.group} ${styles.dims}`}>
      <legend className={workspaceStyles.legend}>Размеры, мм</legend>
      <div className={styles.fields}>
        <DimensionInput
          label="Ширина"
          value={width}
          min={getWidthMin(wings, wingWidthLeft, wingWidthRight)}
          max={LIMITS.width.max}
          step={LIMITS.width.step}
          hint={fieldNotice("width")}
          onChange={setWidth}
        />
        <DimensionInput
          label={hasWings ? "Глубина основы" : "Глубина"}
          value={depth}
          min={LIMITS.depth.min}
          max={getDepthMax(wings, wingDepthLeft, wingDepthRight)}
          step={LIMITS.depth.step}
          hint={fieldNotice("depth")}
          onChange={setDepth}
        />
        {WING_SIDES.map((side) =>
          wings[side] ? (
            <WingDimensionFields
              key={side}
              side={side}
              bothWings={bothWings}
              valueWidth={wingWidth(side)}
              valueDepth={wingDepth(side)}
              maxWidth={getWingWidthMax(wings, width, otherWingWidth(side))}
              maxDepth={getWingDepthMax(depth)}
              hintWidth={fieldNotice(
                side === "left" ? "wingWidthLeft" : "wingWidthRight",
              )}
              hintDepth={fieldNotice(
                side === "left" ? "wingDepthLeft" : "wingDepthRight",
              )}
              onChangeWidth={(value) => setWingWidth(side, value)}
              onChangeDepth={(value) => setWingDepth(side, value)}
            />
          ) : null,
        )}
      </div>

      <div className={styles.wingChoices}>
        {WING_SIDES.map((side) => (
          <label key={side} className={styles.checkRow}>
            <input
              type="checkbox"
              className={styles.checkbox}
              checked={wings[side]}
              onChange={(event) => setWing(side, event.target.checked)}
            />
            {side === "left" ? "Крыло слева" : "Крыло справа"}
          </label>
        ))}
      </div>
    </fieldset>
  );

  const roundingFieldset = (
    <fieldset className={`${workspaceStyles.group} ${styles.roundGroup}`}>
      <legend className={workspaceStyles.legend}>Скругление</legend>
      <label className={styles.checkRow}>
        <input
          type="checkbox"
          className={styles.checkbox}
          checked={rounding}
          onChange={(event) => setRounding(event.target.checked)}
        />
        Скругление углов
      </label>

      {rounding ? (
        <>
          <p className={styles.modeHint}>
            Режим выбора углов: включите нужные на схеме выше. Круглые
            маркеры — внешние углы, ромб — внутренний.
            {corners.length === 0
              ? " Радиусы применятся, когда выберете угол."
              : null}
          </p>

          <div
            className={`${styles.sliderRow} ${
              hasOuterCorners ? "" : styles.sliderRowIdle
            }`}
          >
            <span className={styles.sliderLabel}>Внешние</span>
            <input
              type="range"
              className={styles.slider}
              min={LIMITS.outerRadius.min}
              max={LIMITS.outerRadius.max}
              step={LIMITS.outerRadius.step}
              value={outerRadius}
              aria-label="Радиус внешних углов"
              onChange={(event) =>
                setOuterRadius(Number(event.target.value))
              }
            />
            <span className={styles.sliderValue}>{outerRadius} мм</span>
          </div>

          {hasInnerGroup ? (
            <div
              className={`${styles.sliderRow} ${
                hasInnerCorners ? "" : styles.sliderRowIdle
              }`}
            >
              <span className={styles.sliderLabel}>Внутренние</span>
              <input
                type="range"
                className={styles.slider}
                min={LIMITS.innerRadius.min}
                max={LIMITS.innerRadius.max}
                step={LIMITS.innerRadius.step}
                value={innerRadius}
                aria-label="Радиус внутреннего угла"
                onChange={(event) =>
                  setInnerRadius(Number(event.target.value))
                }
              />
              <span className={styles.sliderValue}>{innerRadius} мм</span>
            </div>
          ) : null}

          {corners.length > 0 ? (
            <button
              type="button"
              className={styles.resetButton}
              onClick={clearCorners}
            >
              Сбросить выбор
            </button>
          ) : null}
        </>
      ) : (
        <p className={styles.modeHint}>
          Включите скругление, чтобы выбирать углы на схеме и настраивать
          радиусы.
        </p>
      )}
    </fieldset>
  );

  const pedestalFieldset = (
    <fieldset className={`${workspaceStyles.group} ${styles.pedestalGroup}`}>
      <legend className={workspaceStyles.legend}>Тумба</legend>

      <div className={styles.pedestalTabsBar}>
        <div className={styles.pedestalTabs} role="tablist" aria-label="Тумбы">
          {pedestals.map((item, index) => {
            const active = item.id === activePedestal?.id;

            return (
              <div
                key={item.id}
                className={`${styles.pedestalTabWrap} ${
                  active ? styles.pedestalTabWrapActive : ""
                }`}
              >
                <button
                  type="button"
                  role="tab"
                  id={`pedestal-tab-${item.id}`}
                  aria-selected={active}
                  aria-controls="pedestal-tabpanel"
                  tabIndex={active ? 0 : -1}
                  className={`${styles.pedestalTab} ${
                    active ? styles.pedestalTabActive : ""
                  }`}
                  onClick={() => {
                    setAddError(null);
                    selectPedestal(item.id);
                  }}
                  onKeyDown={(event) =>
                    handlePedestalTabKeyDown(event, item.id)
                  }
                >
                  Тумба {index + 1}
                </button>
                <button
                  type="button"
                  className={styles.pedestalTabClose}
                  aria-label={`Удалить тумбу ${index + 1}`}
                  onClick={() => handleRemovePedestal(item.id)}
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>
        <button
          type="button"
          className={styles.pedestalAdd}
          aria-label="Добавить тумбу"
          title={
            pedestals.length >= maxPedestals
              ? `Лимит: ${maxPedestals} для этой формы`
              : "Добавить тумбу"
          }
          disabled={pedestals.length >= maxPedestals}
          onClick={handleAddPedestal}
        >
          +
        </button>
      </div>

      {lastRemovedPedestal ? (
        <div className={styles.undoBar}>
          <span role="status">
            Тумба {lastRemovedPedestal.index + 1} удалена
          </span>
          <button
            type="button"
            className={styles.undoButton}
            onClick={handleUndoRemovePedestal}
          >
            Отменить
          </button>
        </div>
      ) : null}

      {activeAddError ? (
        <p className={styles.pedestalError} role="status">
          {activeAddError}
        </p>
      ) : null}

      {pedestalEnabled ? (
        <div
          className={styles.pedestalTabPanel}
          role="tabpanel"
          id="pedestal-tabpanel"
          aria-labelledby={`pedestal-tab-${activePedestal?.id}`}
          tabIndex={0}
        >
          <div className={styles.fields}>
            <DimensionInput
              label="Ширина тумбы"
              value={pedestalWidth}
              min={LIMITS.pedestalWidth.min}
              max={LIMITS.pedestalWidth.max}
              step={LIMITS.pedestalWidth.step}
              hint={fieldNotice("pedestalWidth")}
              onChange={setPedestalWidth}
            />
            <DimensionInput
              label="Глубина тумбы"
              value={pedestalDepth}
              min={LIMITS.pedestalDepth.min}
              max={LIMITS.pedestalDepth.max}
              step={LIMITS.pedestalDepth.step}
              hint={fieldNotice("pedestalDepth")}
              onChange={setPedestalDepth}
            />
          </div>

          <div className={styles.pedestalRow}>
            <span className={styles.sliderLabel}>Установка</span>
            <div
              className={styles.segmented}
              role="group"
              aria-label="Установка тумбы"
            >
              <button
                type="button"
                className={`${styles.segment} ${
                  !pedestalSuspended ? styles.segmentActive : ""
                }`}
                aria-pressed={!pedestalSuspended}
                onClick={() => setPedestalSuspended(false)}
              >
                Напольная
              </button>
              <button
                type="button"
                className={`${styles.segment} ${
                  pedestalSuspended ? styles.segmentActive : ""
                }`}
                aria-pressed={pedestalSuspended}
                onClick={() => setPedestalSuspended(true)}
              >
                Подвесная
              </button>
            </div>
          </div>

          {pedestalSuspended ? (
            <div className={styles.fields}>
              <DimensionInput
                label="Отступ от пола, мм"
                value={pedestalFloorGap}
                min={LIMITS.pedestalFloorGap.min}
                max={getPedestalFloorGapMax(pedestalRows.length)}
                step={LIMITS.pedestalFloorGap.step}
                hint={fieldNotice("pedestalFloorGap")}
                onChange={setPedestalFloorGap}
              />
            </div>
          ) : null}

          <div className={styles.rowsTable}>
            <span className={styles.sliderLabel}>Секции</span>
            <div className={styles.rowHeader}>
              <span>№</span>
              <span>Формат</span>
              <span>Высота, мм</span>
              <span className={styles.srOnly}>Удалить</span>
            </div>
            {pedestalRows.map((row, index) => (
              <div key={index} className={styles.rowLine}>
                <span className={styles.rowIndex}>{index + 1}</span>
                <select
                  className={styles.rowSelect}
                  aria-label={`Формат секции ${index + 1}`}
                  value={row.kind}
                  onChange={(event) =>
                    setPedestalRowKind(
                      index,
                      event.target.value as PedestalRowKind,
                    )
                  }
                >
                  {PEDESTAL_ROW_KINDS.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <RowHeightInput
                  value={row.height}
                  min={PEDESTAL_DIMS.minRowHeightMm}
                  max={
                    rowsTotal -
                    (pedestalRows.length - 1) * PEDESTAL_DIMS.minRowHeightMm
                  }
                  label={`Высота секции ${index + 1}, мм`}
                  onChange={(height) => setPedestalRowHeight(index, height)}
                />
                <button
                  type="button"
                  className={styles.rowRemove}
                  aria-label={`Удалить секцию ${index + 1}`}
                  disabled={pedestalRows.length <= 1}
                  onClick={() => removePedestalRow(index)}
                >
                  ×
                </button>
              </div>
            ))}
            <div className={styles.rowFooter}>
              <button
                type="button"
                className={styles.addRowButton}
                disabled={
                  pedestalRows.length >= maxRowsForHeight(rowsTotal)
                }
                onClick={addPedestalRow}
              >
                + Добавить секцию
              </button>
              <span className={styles.rowsTotal}>
                Итого {rowsHeightSum} мм
              </span>
            </div>
          </div>

          <div className={styles.pedestalRow}>
            <span className={styles.sliderLabel}>Ручки</span>
            <div
              className={`${styles.segmented} ${styles.segmentedThree}`}
              role="group"
              aria-label="Ручки тумбы"
            >
              {PEDESTAL_HANDLES.map((option) => {
                const active = pedestalHandle === option.id;

                return (
                  <button
                    key={option.id}
                    type="button"
                    className={`${styles.segment} ${
                      active ? styles.segmentActive : ""
                    }`}
                    aria-pressed={active}
                    onClick={() => setPedestalHandle(option.id)}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className={styles.pedestalRow}>
            <span className={styles.sliderLabel}>
              {support === "legs" ? "Ножки" : "Боковины"}
            </span>
            <div
              className={styles.segmented}
              role="group"
              aria-label="Поведение тумбы с опорой"
            >
              <button
                type="button"
                className={`${styles.segment} ${
                  (support === "legs" ? legsMode : panelMode) === "keep"
                    ? styles.segmentActive
                    : ""
                }`}
                aria-pressed={
                  (support === "legs" ? legsMode : panelMode) === "keep"
                }
                onClick={() =>
                  support === "legs"
                    ? setLegsMode("keep")
                    : setPanelMode("keep")
                }
              >
                {support === "legs" ? "Оставить" : "Отдельно"}
              </button>
              <button
                type="button"
                className={`${styles.segment} ${
                  (support === "legs" ? legsMode : panelMode) === "merge"
                    ? styles.segmentActive
                    : ""
                }`}
                aria-pressed={
                  (support === "legs" ? legsMode : panelMode) === "merge"
                }
                disabled={support === "legs" && pedestalSuspended}
                title={
                  support === "legs" && pedestalSuspended
                    ? "Подвесная тумба не заменяет ножки"
                    : undefined
                }
                onClick={() =>
                  support === "legs"
                    ? setLegsMode("merge")
                    : setPanelMode("merge")
                }
              >
                {support === "legs" ? "Убирать рядом" : "Совмещать"}
              </button>
            </div>
          </div>

          <div className={styles.facingBlock}>
            <label className={styles.checkRow}>
              <input
                type="checkbox"
                className={styles.checkbox}
                checked={pedestalFacingOverride !== null}
                onChange={(event) =>
                  setPedestalFacing(
                    event.target.checked ? effectiveFacing : null,
                  )
                }
              />
              Вручную
            </label>
            {pedestalFacingOverride !== null ? (
              <div className={styles.pedestalRow}>
                <span className={styles.sliderLabel}>Поворот</span>
                <FacingAngleInput
                  facing={effectiveFacing}
                  onChange={(facing) => setPedestalFacing(facing)}
                />
                <span className={styles.angleUnit}>° (0/90/180/270)</span>
              </div>
            ) : (
              <p className={styles.modeHint}>
                Авто: {getPedestalFacingLabel(autoFacing)}.
              </p>
            )}
          </div>

          <p className={styles.modeHint}>
            {pedestalSuspended
              ? `Подвесная, отступ от пола ${pedestalFloorGap} мм. `
              : null}
            {pedestalFacingOverride !== null
              ? `${getPedestalFacingLabel(effectiveFacing)}. `
              : null}
            {support === "legs" && legsMode === "merge" && !pedestalSuspended
              ? ` Ножки ближе 100 мм к тумбам убраны: осталось ${activeLegs} из ${totalLegs}.`
              : null}
            {support === "legs" && pedestalSuspended
              ? " Подвесная тумба не заменяет ножки."
              : null}
            {support === "panel" && panelMode === "merge"
              ? attachedSide
                ? ` Тумба пристыкована к ${
                    attachedSide === "left" ? "левой" : "правой"
                  } боковине.`
                : " Подвиньте тумбу к боковине на 50 мм, чтобы пристыковать."
              : null}
            {joinedLabels.length > 0
              ? ` Соединена с ${joinedLabels.join(", ")} — общая боковая стенка.`
              : null}{" "}
            Перетащите тумбу на схеме или двигайте стрелками, Shift — шаг 50 мм.
          </p>

          <div className={styles.presetRow}>
            {PEDESTAL_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={styles.presetButton}
                disabled={!pedestalPresetPositions?.[preset.id]}
                onClick={() => placePedestal(preset.id)}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {pedestalValidity && !pedestalValidity.valid ? (
            <p className={styles.pedestalError} role="status">
              {getPedestalReasonText(pedestalValidity.reason)}
            </p>
          ) : null}
        </div>
      ) : (
        <p className={styles.modeHint}>
          Тумб пока нет. Нажмите «+», чтобы добавить — для этой формы
          доступно до {maxPedestals}. Положение можно будет перетаскивать на
          схеме.
        </p>
      )}

      {pedestals.length > 0 ? (
        <Swatches
          label="Фасады тумб"
          options={DESK_MATERIALS}
          activeId={pedestalFacadeMaterial ?? materialId}
          onSelect={(id) => setPedestalFacadeMaterial(id)}
          caption={`${facadeMaterial.label} · ${formatPrice(
            facadeMaterial.pricePerM2,
          )}/м²`}
        />
      ) : null}
    </fieldset>
  );

  const openSpec = () => {
    router.push(`/desk/spec${window.location.search}`);
  };

  return (
    <Workspace
      active="desk"
      title="Стол No.1 — конфигуратор"
      hint="Перетащите, чтобы вращать · Колесо мыши — масштаб"
      canvas={<Scene />}
      panelWithBar
      panel={
        <div className={styles.panelInner}>
          {isCompactViewport && clampNotices.length > 0 ? (
            <div className={styles.clampToasts}>
              {clampNotices.map((notice) => (
                <ClampToast
                  key={notice.id}
                  notice={notice}
                  onDismiss={dismissClampNotice}
                />
              ))}
            </div>
          ) : null}
          <div className={styles.stickyHeader}>
            <PriceBlock
              className={styles.priceArea}
              eyebrow="Конфигурация"
              price={formatPrice(price)}
              note="предварительно"
              footnote="Не является офертой"
              summary={`${material.label} · ${supportOption.label}`}
              compact
            />
            <button
              type="button"
              className={styles.stickySpecButton}
              onClick={openSpec}
            >
              Спецификация и смета
            </button>
          </div>

          <div className={styles.diagramWrap}>
            <div className={styles.planTabs} role="tablist" aria-label="План схемы">
              {PLANS.map(({ id, label, Icon }) => {
                const active = plan === id;

                return (
                  <button
                    key={id}
                    id={`plan-tab-${id}`}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-controls="plan-panel"
                    tabIndex={active ? 0 : -1}
                    className={`${styles.planTab} ${
                      active ? styles.planTabActive : ""
                    }`}
                    onClick={() => setPlan(id)}
                    onKeyDown={(event) => handlePlanKeyDown(event, id)}
                  >
                    <Icon className={styles.planIcon} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            <DeskDiagram
              key={plan}
              wings={wings}
              width={width}
              depth={depth}
              wingWidthLeft={wingWidthLeft}
              wingDepthLeft={wingDepthLeft}
              wingWidthRight={wingWidthRight}
              wingDepthRight={wingDepthRight}
              rounding={rounding}
              corners={corners}
              outerRadius={outerRadius}
              innerRadius={innerRadius}
              onToggleCorner={toggleCorner}
              plan={plan}
              support={support}
              wingPanelLeft={wingPanelLeft}
              wingPanelRight={wingPanelRight}
              backPanel={
                support === "panel" && backPanelEnabled
                  ? { heightMm: backPanelHeight, offsetMm: backPanelOffset }
                  : null
              }
              pedestals={pedestals}
              activePedestalId={activePedestal?.id ?? null}
              onSelectPedestal={selectPedestal}
              onMovePedestal={movePedestal}
              onWidthChange={setWidth}
              onDepthChange={setDepth}
              onWingWidthChange={setWingWidth}
              onWingDepthChange={setWingDepth}
            />
          </div>

          <div
            className={styles.planPanel}
            role="tabpanel"
            id="plan-panel"
            aria-labelledby={`plan-tab-${plan}`}
            tabIndex={0}
          >
            {plan === "size"
              ? dimensionsFieldset
              : plan === "corner"
                ? roundingFieldset
                : pedestalFieldset}
          </div>

          <Swatches
            className={styles.materialGroup}
            label="Столешница"
            options={DESK_MATERIALS}
            activeId={materialId}
            onSelect={setMaterial}
            caption={`${material.label} · ${formatPrice(
              material.pricePerM2,
            )}/м²`}
          />

          <fieldset className={`${workspaceStyles.group} ${styles.supportGroup}`}>
            <legend className={workspaceStyles.legend}>Опора</legend>
            <div className={styles.segmented} role="group" aria-label="Тип опоры">
              {DESK_SUPPORTS.map((option) => {
                const active = support === option.id;

                return (
                  <button
                    key={option.id}
                    type="button"
                    className={`${styles.segment} ${
                      active ? styles.segmentActive : ""
                    }`}
                    aria-pressed={active}
                    onClick={() => setSupport(option.id)}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            <p className={workspaceStyles.caption}>
              {supportOption.label} · +{formatPrice(supportOption.price)}
            </p>

            {support === "panel" && hasWings ? (
              <div className={styles.wingChoices}>
                {WING_SIDES.map((side) =>
                  wings[side] ? (
                    <label key={side} className={styles.checkRow}>
                      <input
                        type="checkbox"
                        className={styles.checkbox}
                        checked={
                          side === "left" ? wingPanelLeft : wingPanelRight
                        }
                        onChange={(event) =>
                          setWingPanel(side, event.target.checked)
                        }
                      />
                      {bothWings
                        ? `Панель ${sideName(side)} крыла`
                        : "Опора крыла (панель спереди)"}
                    </label>
                  ) : null,
                )}
              </div>
            ) : null}

            {support === "panel" ? (
              <div className={styles.backPanelBlock}>
                <label className={styles.checkRow}>
                  <input
                    type="checkbox"
                    className={styles.checkbox}
                    checked={backPanelEnabled}
                    onChange={(event) => setBackPanel(event.target.checked)}
                  />
                  Задник
                </label>
                <p className={workspaceStyles.caption}>
                  Задник · +{formatPrice(BACK_PANEL_PRICE)}
                </p>
                {backPanelEnabled ? (
                  <div className={styles.fields}>
                    <DimensionInput
                      label="Высота задника, мм"
                      value={backPanelHeight}
                      min={BACK_PANEL_LIMITS.height.min}
                      max={BACK_PANEL_LIMITS.height.max}
                      step={BACK_PANEL_LIMITS.height.step}
                      hint={fieldNotice("backPanelHeight")}
                      onChange={setBackPanelHeight}
                    />
                    <DimensionInput
                      label="Отступ от столешницы, мм"
                      value={backPanelOffset}
                      min={BACK_PANEL_LIMITS.offset.min}
                      max={getBackPanelMaxOffset(backPanelHeight)}
                      step={BACK_PANEL_LIMITS.offset.step}
                      hint={fieldNotice("backPanelOffset")}
                      onChange={setBackPanelOffset}
                    />
                  </div>
                ) : null}
              </div>
            ) : null}
          </fieldset>

          <Actions onOpenSpec={openSpec} compactBar />

          <div className={styles.footer}>
            <p>Процедурная геометрия · без 3D-моделей</p>
          </div>
        </div>
      }
    />
  );
}

type WingDimensionFieldsProps = {
  side: WingSide;
  bothWings: boolean;
  valueWidth: number;
  valueDepth: number;
  maxWidth: number;
  maxDepth: number;
  hintWidth?: string | null;
  hintDepth?: string | null;
  onChangeWidth: (value: number) => void;
  onChangeDepth: (value: number) => void;
};

function WingDimensionFields({
  side,
  bothWings,
  valueWidth,
  valueDepth,
  maxWidth,
  maxDepth,
  hintWidth = null,
  hintDepth = null,
  onChangeWidth,
  onChangeDepth,
}: WingDimensionFieldsProps) {
  return (
    <>
      <DimensionInput
        label={
          bothWings ? `Ширина ${sideName(side)} крыла` : "Ширина крыла"
        }
        value={valueWidth}
        min={LIMITS.wingWidth.min}
        max={maxWidth}
        step={LIMITS.wingWidth.step}
        hint={hintWidth}
        onChange={onChangeWidth}
      />
      <DimensionInput
        label={
          bothWings ? `Глубина ${sideName(side)} крыла` : "Глубина крыла"
        }
        value={valueDepth}
        min={LIMITS.wingDepth.min}
        max={maxDepth}
        step={LIMITS.wingDepth.step}
        hint={hintDepth}
        onChange={onChangeDepth}
      />
    </>
  );
}
