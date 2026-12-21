import type { CornerId } from "@/lib/desk/corners";
import {
  buildDeskOutline,
  getDeskCornerPoints,
  type DeskOutline,
  type Point,
} from "@/lib/desk/outline";
import { LEG_SIZE } from "@/lib/desk/geometry";
import type { SpecDrawing } from "@/lib/desk/spec";
import styles from "./DeskSpecSheet.module.css";

const VIEW_WIDTH = 760;
const VIEW_HEIGHT = 560;
const PAD_LEFT = 100;
const PAD_RIGHT = 120;
const PAD_TOP = 80;
const PAD_BOTTOM = 110;
const DIM_OFFSET = 26;

const CORNER_LABEL_DIRECTIONS: Record<CornerId, readonly [number, number]> = {
  "back-left": [-1, -1],
  "back-right": [1, -1],
  "front-left": [-1, 1],
  "front-right": [1, 1],
  "left-wing-inner": [1, 0],
  "right-wing-inner": [-1, 0],
  "inner-left": [1, 1],
  "inner-right": [-1, 1],
  "main-front-left": [0, 1],
  "main-front-right": [0, 1],
};

function sampleArc(
  center: Point,
  radius: number,
  startAngle: number,
  endAngle: number,
  clockwise: boolean,
  steps = 14,
): Point[] {
  let delta = endAngle - startAngle;

  if (clockwise) {
    while (delta > 0) delta -= Math.PI * 2;
  } else {
    while (delta < 0) delta += Math.PI * 2;
  }

  return Array.from({ length: steps }, (_, index) => {
    const angle = startAngle + (delta * (index + 1)) / steps;
    return [
      center[0] + radius * Math.cos(angle),
      center[1] + radius * Math.sin(angle),
    ];
  });
}

function outlineToPath(
  outline: DeskOutline,
  map: (point: Point) => [number, number],
): string {
  const start = map(outline.start);
  let path = `M ${start[0].toFixed(2)} ${start[1].toFixed(2)}`;

  for (const segment of outline.segments) {
    if (segment.type === "line") {
      const point = map(segment.to);
      path += ` L ${point[0].toFixed(2)} ${point[1].toFixed(2)}`;
    } else {
      for (const point of sampleArc(
        segment.center,
        segment.radius,
        segment.startAngle,
        segment.endAngle,
        segment.clockwise,
      )) {
        const mapped = map(point);
        path += ` L ${mapped[0].toFixed(2)} ${mapped[1].toFixed(2)}`;
      }
    }
  }

  return `${path} Z`;
}

type SpecDiagramProps = {
  drawing: SpecDrawing;
};

export function SpecDiagram({ drawing }: SpecDiagramProps) {
  const { spec, totalDepth, outlineInput } = drawing;
  const availableWidth = VIEW_WIDTH - PAD_LEFT - PAD_RIGHT;
  const availableHeight = VIEW_HEIGHT - PAD_TOP - PAD_BOTTOM;
  const scale = Math.min(
    availableWidth / spec.width,
    availableHeight / totalDepth,
  );
  const drawnW = spec.width * scale;
  const drawnD = totalDepth * scale;
  const left = PAD_LEFT + (availableWidth - drawnW) / 2;
  const top = PAD_TOP + (availableHeight - drawnD) / 2;
  const right = left + drawnW;
  const bottom = top + drawnD;
  const centerX = (left + right) / 2;

  const world = (xMm: number, zMm: number): [number, number] => [
    left + (xMm + spec.width / 2) * scale,
    top + (zMm + totalDepth / 2) * scale,
  ];
  const mapShape = (point: Point): [number, number] =>
    world(point[0] * 1000, -point[1] * 1000);

  const outline = buildDeskOutline(outlineInput);
  const path = outlineToPath(outline, mapShape);
  const cornerPoints = getDeskCornerPoints(outlineInput);
  const mainFrontY = top + spec.depth * scale;
  const wingFrontY = (depth: number) => top + (spec.depth + depth) * scale;
  const wingInnerX = (side: "left" | "right"): number => {
    const wing = side === "left" ? spec.left : spec.right;
    if (!wing) return side === "left" ? -spec.width / 2 : spec.width / 2;
    return side === "left"
      ? -spec.width / 2 + wing.width
      : spec.width / 2 - wing.width;
  };
  const wingOuterX = (side: "left" | "right"): number =>
    side === "left" ? -spec.width / 2 : spec.width / 2;

  return (
    <svg
      className={styles.diagram}
      viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
      role="img"
      aria-label={`Разметка столешницы, вид сверху: ${drawing.outlineInput.widthMm} на ${totalDepth} миллиметров`}
    >
      <path d={path} className={styles.diagramOutline} />

      {drawing.panelBoxes.map(({ kind, box }, index) => {
        const x0 = left + ((box.position[0] - box.size[0] / 2) * 1000 + spec.width / 2) * scale;
        const x1 = left + ((box.position[0] + box.size[0] / 2) * 1000 + spec.width / 2) * scale;
        const y0 = top + ((box.position[2] - box.size[2] / 2) * 1000 + totalDepth / 2) * scale;
        const y1 = top + ((box.position[2] + box.size[2] / 2) * 1000 + totalDepth / 2) * scale;
        const minW = 3;
        const minD = 3;
        const width = Math.max(minW, x1 - x0);
        const height = Math.max(minD, y1 - y0);
        const adjustedX = width > x1 - x0 ? (x0 + x1 - width) / 2 : x0;
        const adjustedY = height > y1 - y0 ? (y0 + y1 - height) / 2 : y0;

        return (
          <rect
            key={`${kind}-${index}`}
            x={adjustedX}
            y={adjustedY}
            width={width}
            height={height}
            className={
              kind === "back"
                ? styles.diagramPanelBack
                : styles.diagramPanelSide
            }
          />
        );
      })}

      {drawing.legs.map(([x, z], index) => {
        const [cx, cy] = world(x * 1000, z * 1000);
        const radius = Math.max(4, ((LEG_SIZE * 1000) / 2) * scale);
        return (
          <circle
            key={`leg-${index}`}
            cx={cx}
            cy={cy}
            r={radius}
            className={styles.diagramLeg}
          />
        );
      })}

      {drawing.pedestals.map((pedestal) => {
        const { cx, cz, halfW, halfD } = pedestal.rect;
        const [x0, y0] = world(cx - halfW, cz - halfD);
        const [x1, y1] = world(cx + halfW, cz + halfD);
        const [midX, midY] = world(cx, cz);
        const facing = pedestal.facing;
        const edgeX = facing === "left" ? -halfW : facing === "right" ? halfW : 0;
        const edgeZ = facing === "back" ? -halfD : facing === "front" ? halfD : 0;
        const [startX, startY] = world(
          cx + edgeX - (facing === "left" ? 6 : facing === "right" ? -6 : 0),
          cz + edgeZ - (facing === "back" ? 6 : facing === "front" ? -6 : 0),
        );
        const dirX = facing === "left" ? -1 : facing === "right" ? 1 : 0;
        const dirY = facing === "back" ? -1 : facing === "front" ? 1 : 0;
        const tipX = startX + dirX * 12;
        const tipY = startY + dirY * 12;
        const perpX = -dirY;
        const perpY = dirX;

        return (
          <g key={`pedestal-${pedestal.index}`}>
            <rect
              x={x0}
              y={y0}
              width={x1 - x0}
              height={y1 - y0}
              rx={2}
              className={styles.diagramPedestal}
            />
            <circle cx={midX} cy={midY} r={11} className={styles.diagramPedestalBadge} />
            <text
              x={midX}
              y={midY + 4}
              textAnchor="middle"
              className={styles.diagramPedestalLabel}
            >
              {pedestal.index}
            </text>
            <g className={styles.diagramPedestalArrow}>
              <line x1={startX} y1={startY} x2={tipX} y2={tipY} />
              <line
                x1={tipX}
                y1={tipY}
                x2={tipX - dirX * 5 + perpX * 3.5}
                y2={tipY - dirY * 5 + perpY * 3.5}
              />
              <line
                x1={tipX}
                y1={tipY}
                x2={tipX - dirX * 5 - perpX * 3.5}
                y2={tipY - dirY * 5 - perpY * 3.5}
              />
            </g>
          </g>
        );
      })}

      <g className={styles.diagramDimension}>
        <line
          x1={left}
          y1={top - DIM_OFFSET}
          x2={right}
          y2={top - DIM_OFFSET}
        />
        <line
          x1={left}
          y1={top - DIM_OFFSET - 5}
          x2={left}
          y2={top - DIM_OFFSET + 5}
        />
        <line
          x1={right}
          y1={top - DIM_OFFSET - 5}
          x2={right}
          y2={top - DIM_OFFSET + 5}
        />
      </g>
      <text
        x={centerX}
        y={top - DIM_OFFSET - 9}
        textAnchor="middle"
        className={styles.diagramLabel}
      >
        {spec.width} мм
      </text>

      <g className={styles.diagramDimension}>
        <line
          x1={right + DIM_OFFSET}
          y1={top}
          x2={right + DIM_OFFSET}
          y2={mainFrontY}
        />
        <line
          x1={right + DIM_OFFSET - 5}
          y1={top}
          x2={right + DIM_OFFSET + 5}
          y2={top}
        />
        <line
          x1={right + DIM_OFFSET - 5}
          y1={mainFrontY}
          x2={right + DIM_OFFSET + 5}
          y2={mainFrontY}
        />
      </g>
      <text
        x={right + DIM_OFFSET + 16}
        y={(top + mainFrontY) / 2}
        textAnchor="middle"
        transform={`rotate(-90 ${right + DIM_OFFSET + 16} ${(top + mainFrontY) / 2})`}
        className={styles.diagramLabel}
      >
        {spec.depth} мм
      </text>

      {(["left", "right"] as const).map((side) => {
        const wing = side === "left" ? spec.left : spec.right;
        if (!wing) return null;
        const sign = side === "right" ? 1 : -1;
        const edgeX = side === "right" ? right : left;
        const dimX = edgeX + sign * DIM_OFFSET;
        const frontY = wingFrontY(wing.depth);
        const labelX = edgeX + sign * (DIM_OFFSET + 16);
        const midY = (mainFrontY + frontY) / 2;

        return (
          <g key={`wing-depth-${side}`}>
            <g className={styles.diagramDimension}>
              <line
                x1={dimX}
                y1={mainFrontY}
                x2={dimX}
                y2={frontY}
              />
              <line
                x1={dimX - 5}
                y1={mainFrontY}
                x2={dimX + 5}
                y2={mainFrontY}
              />
              <line
                x1={dimX - 5}
                y1={frontY}
                x2={dimX + 5}
                y2={frontY}
              />
            </g>
            <text
              x={labelX}
              y={midY}
              textAnchor="middle"
              transform={`rotate(-90 ${labelX} ${midY})`}
              className={styles.diagramLabel}
            >
              {wing.depth} мм
            </text>
          </g>
        );
      })}

      {(["left", "right"] as const).map((side) => {
        const wing = side === "left" ? spec.left : spec.right;
        if (!wing) return null;
        const frontY = wingFrontY(wing.depth);
        const lineY = frontY + DIM_OFFSET;
        const innerX = world(wingInnerX(side), 0)[0];
        const outerX = world(wingOuterX(side), 0)[0];
        const midX = (innerX + outerX) / 2;

        return (
          <g key={`wing-width-${side}`}>
            <g className={styles.diagramDimension}>
              <line x1={innerX} y1={lineY} x2={outerX} y2={lineY} />
              <line
                x1={innerX}
                y1={lineY - 5}
                x2={innerX}
                y2={lineY + 5}
              />
              <line
                x1={outerX}
                y1={lineY - 5}
                x2={outerX}
                y2={lineY + 5}
              />
            </g>
            <text
              x={midX}
              y={lineY + 17}
              textAnchor="middle"
              className={styles.diagramLabel}
            >
              {wing.width} мм
            </text>
          </g>
        );
      })}

      {drawing.corners.map((corner) => {
        const point = cornerPoints.find((item) => item.id === corner.id)?.point;
        if (!point) return null;
        const [x, y] = mapShape(point);
        const [dx, dy] = CORNER_LABEL_DIRECTIONS[corner.id];
        const labelX = x + dx * 24;
        const labelY = y + dy * 24;
        const anchor =
          dx < 0 ? "end" : dx > 0 ? "start" : "middle";

        return (
          <g key={corner.id}>
            <line
              x1={x}
              y1={y}
              x2={x + dx * 15}
              y2={y + dy * 15}
              className={styles.diagramCornerLeader}
            />
            <text
              x={labelX}
              y={labelY + 4}
              textAnchor={anchor}
              className={styles.diagramCornerText}
            >
              R{corner.radiusMm}
            </text>
          </g>
        );
      })}

      <g className={styles.diagramWorking}>
        <text
          x={centerX}
          y={Math.min(bottom + 78, VIEW_HEIGHT - 34)}
          textAnchor="middle"
          className={styles.diagramWorkingText}
        >
          Рабочая сторона
        </text>
        <path
          d={`M ${centerX - 6} ${Math.min(bottom + 90, VIEW_HEIGHT - 18)} L ${centerX} ${Math.min(bottom + 96, VIEW_HEIGHT - 12)} L ${centerX + 6} ${Math.min(bottom + 90, VIEW_HEIGHT - 18)}`}
          className={styles.diagramWorkingArrow}
        />
      </g>
    </svg>
  );
}
