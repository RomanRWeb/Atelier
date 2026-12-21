"use client";

import {
  Environment,
  Lightformer,
  OrbitControls,
} from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import * as THREE from "three";
import { ScreenshotBridge } from "@/components/three/ScreenshotBridge";
import { SoftShadow } from "@/components/three/SoftShadow";
import {
  DESK_HEIGHT,
  LEG_SIZE,
  getDeskBackPanelBox,
  getDeskPanelBoxes,
  getDeskWingPanelBox,
} from "@/lib/desk/geometry";
import { createDeskTopGeometry } from "@/lib/desk/topGeometry";
import {
  PEDESTAL_DIMS,
  PEDESTAL_LIMIT,
  calcDeskPrice,
  getDeskMaterial,
  getDeskSupport,
  type PedestalFacing,
} from "@/lib/desk/options";
import { getWoodTexture } from "@/lib/desk/textures";
import {
  getActiveLegPositions,
  type PedestalScene,
} from "@/lib/desk/pedestal";
import { buildPedestalGroupGeometry } from "@/lib/desk/pedestalGeometry";
import { getPedestalJoinGroups } from "@/lib/desk/pedestalJoin";
import { getShapeFromWings, getTotalDepth } from "@/lib/desk/wings";
import { formatPrice } from "@/lib/format";
import { useDeskConfig } from "@/store/useDeskConfig";
import { useScreenshot } from "@/store/useScreenshot";

const PEDESTAL_YAW: Record<PedestalFacing, number> = {
  front: 0,
  right: Math.PI / 2,
  back: Math.PI,
  left: -Math.PI / 2,
};

type MatrixBatch = THREE.Matrix4[];

const MAX_PEDESTALS = PEDESTAL_LIMIT.base + PEDESTAL_LIMIT.perWing * 2;
const MAX_ROWS = PEDESTAL_DIMS.maxRows;
/** Panels (5) + partitions + plinth + facades + profile handles. */
const MAX_BOX_INSTANCES =
  MAX_PEDESTALS * (5 + (MAX_ROWS - 1) + 1 + MAX_ROWS + MAX_ROWS);
const MAX_KNOB_INSTANCES = MAX_PEDESTALS * MAX_ROWS;
const IDENTITY_MATRIX = new THREE.Matrix4();

function CameraRig({ size }: { size: number }) {
  const { camera } = useThree();

  useEffect(() => {
    const distance = Math.max(3, size * 1.9);
    camera.position.set(distance * 0.65, distance * 0.49, distance * 0.75);
    camera.lookAt(0, 0.42, 0);
  }, [camera, size]);

  return null;
}

function InstancedBatch({
  geometry,
  material,
  matrices,
  capacity,
}: {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  matrices: MatrixBatch;
  capacity: number;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  // Constructor args stay stable across material/count changes: the material
  // is updated via props and the active count via `mesh.count`, so R3F never
  // recreates the InstancedMesh (and its instance buffer) on a recolor.
  const args = useMemo(
    () =>
      [geometry, undefined, capacity] as [
        THREE.BufferGeometry,
        undefined,
        number,
      ],
    [geometry, capacity],
  );

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const visible = matrices.length > 0;

    mesh.count = Math.max(1, matrices.length);
    mesh.visible = visible;
    if (visible) {
      matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    } else {
      mesh.setMatrixAt(0, IDENTITY_MATRIX);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [matrices]);

  useEffect(() => () => ref.current?.dispose(), []);

  return <instancedMesh ref={ref} args={args} material={material} />;
}

export default function DeskScene() {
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
  const backPanelEnabled = useDeskConfig((state) => state.backPanelEnabled);
  const backPanelHeight = useDeskConfig((state) => state.backPanelHeight);
  const backPanelOffset = useDeskConfig((state) => state.backPanelOffset);
  const pedestals = useDeskConfig((state) => state.pedestals);
  const pedestalFacadeMaterialId = useDeskConfig(
    (state) => state.pedestalFacadeMaterial,
  );

  const spec = {
    width,
    depth,
    left: wings.left
      ? { width: wingWidthLeft, depth: wingDepthLeft }
      : null,
    right: wings.right
      ? { width: wingWidthRight, depth: wingDepthRight }
      : null,
  };
  const shape = getShapeFromWings(wings);
  const material = getDeskMaterial(materialId);
  const pedestalScene: PedestalScene = {
    spec,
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

  const widthM = width / 1000;
  const depthM = depth / 1000;
  const totalDepthM = getTotalDepth(spec) / 1000;
  const halfW = widthM / 2;
  const halfD = totalDepthM / 2;
  const mainFrontZ = depthM - halfD;

  const geometryInput = {
    ...spec,
    corners: rounding ? corners : [],
    outerRadiusMm: outerRadius,
    innerRadiusMm: innerRadius,
  };

  const geometry = useMemo(
    () => createDeskTopGeometry(geometryInput),
    // geometryInput is rebuilt from these primitives on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      width,
      depth,
      wings.left,
      wings.right,
      wingWidthLeft,
      wingDepthLeft,
      wingWidthRight,
      wingDepthRight,
      rounding,
      corners,
      outerRadius,
      innerRadius,
    ],
  );

  useEffect(() => () => geometry.dispose(), [geometry]);

  const topMaterial = useMemo(() => {
    const map = material.grain ? getWoodTexture() : null;

    return new THREE.MeshStandardMaterial({
      color: material.hex,
      roughness: material.roughness,
      metalness: material.metalness,
      map,
    });
  }, [material]);

  useEffect(() => () => topMaterial.dispose(), [topMaterial]);

  const pedestalFacade = getDeskMaterial(
    pedestalFacadeMaterialId ?? materialId,
  );
  const pedestalMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: pedestalFacade.hex,
        roughness: pedestalFacade.roughness,
        metalness: pedestalFacade.metalness,
        map: pedestalFacade.grain ? getWoodTexture() : null,
      }),
    [pedestalFacade],
  );

  useEffect(() => () => pedestalMaterial.dispose(), [pedestalMaterial]);

  const frameMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#3a3f46",
        metalness: 0.6,
        roughness: 0.34,
      }),
    [],
  );

  useEffect(() => () => frameMaterial.dispose(), [frameMaterial]);

  const boxGeometry = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const cylinderGeometry = useMemo(
    () => new THREE.CylinderGeometry(1, 1, 1, 16),
    [],
  );

  useEffect(
    () => () => {
      boxGeometry.dispose();
      cylinderGeometry.dispose();
    },
    [boxGeometry, cylinderGeometry],
  );

  useEffect(() => useScreenshot.getState().registerScene(), []);

  const legPositions = useMemo(
    () => getActiveLegPositions(pedestalScene),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      width,
      depth,
      wings.left,
      wings.right,
      wingWidthLeft,
      wingDepthLeft,
      wingWidthRight,
      wingDepthRight,
      support,
      rounding,
      corners,
      outerRadius,
      innerRadius,
      wingPanelLeft,
      wingPanelRight,
      pedestals,
    ],
  );

  const panelBoxes = useMemo(
    () =>
      getDeskPanelBoxes({
        ...spec,
        corners: rounding ? corners : [],
        outerRadiusMm: outerRadius,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      width,
      depth,
      wings.left,
      wings.right,
      wingWidthLeft,
      wingDepthLeft,
      wingWidthRight,
      wingDepthRight,
      rounding,
      corners,
      outerRadius,
    ],
  );

  const backPanelBox = useMemo(() => {
    if (support !== "panel" || !backPanelEnabled) return null;
    return getDeskBackPanelBox(
      {
        ...spec,
        corners: rounding ? corners : [],
        outerRadiusMm: outerRadius,
      },
      { heightMm: backPanelHeight, offsetMm: backPanelOffset },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    support,
    backPanelEnabled,
    backPanelHeight,
    backPanelOffset,
    width,
    depth,
    wings.left,
    wings.right,
    wingWidthLeft,
    wingDepthLeft,
    wingWidthRight,
    wingDepthRight,
    rounding,
    corners,
    outerRadius,
  ]);

  const wingPanelBoxes = useMemo(() => {
    if (support !== "panel") return [];

    const boxes = [];
    if (wingPanelLeft && wings.left) {
      const box = getDeskWingPanelBox(
        {
          ...spec,
          corners: rounding ? corners : [],
          outerRadiusMm: outerRadius,
        },
        "left",
      );
      if (box) boxes.push(box);
    }
    if (wingPanelRight && wings.right) {
      const box = getDeskWingPanelBox(
        {
          ...spec,
          corners: rounding ? corners : [],
          outerRadiusMm: outerRadius,
        },
        "right",
      );
      if (box) boxes.push(box);
    }

    return boxes;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    wingPanelLeft,
    wingPanelRight,
    support,
    width,
    depth,
    wings.left,
    wings.right,
    wingWidthLeft,
    wingDepthLeft,
    wingWidthRight,
    wingDepthRight,
    rounding,
    corners,
    outerRadius,
  ]);

  const batches = useMemo(() => {
    const carcass: MatrixBatch = [];
    const facade: MatrixBatch = [];
    const frame: MatrixBatch = [];
    const knobs: MatrixBatch = [];
    const yAxis = new THREE.Vector3(0, 1, 0);
    const knobQuat = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(Math.PI / 2, 0, 0),
    );
    const { groups } = getPedestalJoinGroups(spec, pedestals);

    for (const group of groups) {
      const groupQuat = new THREE.Quaternion().setFromAxisAngle(
        yAxis,
        PEDESTAL_YAW[group.facing],
      );
      const parts = buildPedestalGroupGeometry(group);

      for (const box of parts.boxes) {
        const position = new THREE.Vector3(...box.position).applyQuaternion(
          groupQuat,
        );
        const matrix = new THREE.Matrix4().compose(
          position,
          groupQuat,
          new THREE.Vector3(...box.size),
        );

        if (box.material === "carcass") carcass.push(matrix);
        else if (box.material === "facade") facade.push(matrix);
        else frame.push(matrix);
      }

      for (const knob of parts.knobs) {
        const position = new THREE.Vector3(...knob.position).applyQuaternion(
          groupQuat,
        );
        const quaternion = groupQuat.clone().multiply(knobQuat);
        knobs.push(
          new THREE.Matrix4().compose(
            position,
            quaternion,
            new THREE.Vector3(knob.radius, knob.length, knob.radius),
          ),
        );
      }
    }

    return { carcass, facade, frame, knobs };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    pedestals,
    support,
    width,
    depth,
    wings.left,
    wings.right,
    wingWidthLeft,
    wingDepthLeft,
    wingWidthRight,
    wingDepthRight,
    innerRadius,
  ]);

  const buildCard = useCallback(() => {
    const state = useDeskConfig.getState();
    const stateSpec = {
      width: state.width,
      depth: state.depth,
      left: state.wings.left
        ? { width: state.wingWidthLeft, depth: state.wingDepthLeft }
        : null,
      right: state.wings.right
        ? { width: state.wingWidthRight, depth: state.wingDepthRight }
        : null,
    };
    const stateShape = getShapeFromWings(state.wings);
    const supportOption = getDeskSupport(state.support);
    const total = getTotalDepth(stateSpec);

    return {
      card: {
        title: "Стол No.1",
        detail: `${state.width} × ${total} мм · ${supportOption.label}`,
        price: formatPrice(
          calcDeskPrice({
            ...stateSpec,
            material: state.material,
            support: state.support,
            rounding: state.rounding,
            corners: state.corners,
            wingPanelLeft: state.wingPanelLeft,
            wingPanelRight: state.wingPanelRight,
            backPanel:
              state.support === "panel" && state.backPanelEnabled,
            pedestals: state.pedestals.map((item) => ({
              width: item.width,
              depth: item.depth,
              handle: item.handle,
              material: state.pedestalFacadeMaterial,
              rows: item.rows,
              suspended: item.suspended,
            })),
          }),
        ),
      },
      filename: `atelier-19-desk-${stateShape}-${state.width}x${total}.png`,
    };
  }, []);

  return (
    <Canvas
      dpr={[1, 1.75]}
      camera={{ position: [2, 1.5, 2.3], fov: 32 }}
      gl={{
        antialias: true,
        powerPreference: "high-performance",
        preserveDrawingBuffer: true,
      }}
    >
      <color attach="background" args={["#0e1013"]} />
      <fog attach="fog" args={["#0e1013", 9, 22]} />

      <ambientLight intensity={0.42} />
      <hemisphereLight args={["#dfe8ff", "#14161b", 0.9]} />

      <Environment resolution={64}>
        <Lightformer
          intensity={2.2}
          position={[0, 5, -9]}
          scale={[12, 12, 1]}
        />
        <Lightformer
          intensity={1.6}
          position={[-6, 2, -1]}
          rotation-y={Math.PI / 2}
          scale={[12, 3, 1]}
        />
        <Lightformer
          intensity={1.4}
          position={[6, 2, -1]}
          rotation-y={-Math.PI / 2}
          scale={[12, 3, 1]}
        />
        <Lightformer
          intensity={0.9}
          position={[0, 0, 7]}
          scale={[12, 3, 1]}
        />
      </Environment>

      <directionalLight position={[6, 8, 5]} intensity={2.4} />
      <directionalLight
        position={[-7, 4, -5]}
        intensity={1}
        color="#8fb3ff"
      />

      <mesh
        geometry={geometry}
        material={topMaterial}
        position={[0, DESK_HEIGHT, 0]}
      />

      {support === "legs"
        ? legPositions.map(([x, z]) => (
            <mesh
              key={`${x}:${z}`}
              position={[x, DESK_HEIGHT / 2, z]}
              material={frameMaterial}
            >
              <boxGeometry args={[LEG_SIZE, DESK_HEIGHT, LEG_SIZE]} />
            </mesh>
          ))
        : panelBoxes.map((box) => (
            <mesh
              key={`${box.position[0]}:${box.position[2]}`}
              position={box.position}
              material={frameMaterial}
            >
              <boxGeometry args={box.size} />
            </mesh>
          ))}

      {wingPanelBoxes.map((box) => (
        <mesh
          key={`${box.position[0]}:${box.position[2]}`}
          position={box.position}
          material={frameMaterial}
        >
          <boxGeometry args={box.size} />
        </mesh>
      ))}

      {backPanelBox ? (
        <mesh position={backPanelBox.position} material={frameMaterial}>
          <boxGeometry args={backPanelBox.size} />
        </mesh>
      ) : null}

      <InstancedBatch
        geometry={boxGeometry}
        material={topMaterial}
        matrices={batches.carcass}
        capacity={MAX_BOX_INSTANCES}
      />
      <InstancedBatch
        geometry={boxGeometry}
        material={pedestalMaterial}
        matrices={batches.facade}
        capacity={MAX_BOX_INSTANCES}
      />
      <InstancedBatch
        geometry={boxGeometry}
        material={frameMaterial}
        matrices={batches.frame}
        capacity={MAX_BOX_INSTANCES}
      />
      <InstancedBatch
        geometry={cylinderGeometry}
        material={frameMaterial}
        matrices={batches.knobs}
        capacity={MAX_KNOB_INSTANCES}
      />

      <ScreenshotBridge build={buildCard} />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <circleGeometry args={[20, 64]} />
        <meshStandardMaterial color="#171b21" roughness={0.95} metalness={0} />
      </mesh>

      {shape === "rect" ? (
        <SoftShadow width={widthM + 1} depth={depthM + 0.8} opacity={0.7} />
      ) : (
        <>
          <SoftShadow
            width={widthM + 1}
            depth={depthM + 0.8}
            opacity={0.55}
            position={[0, -halfD + depthM / 2]}
          />
          {(["left", "right"] as const).map((side) => {
            const wing = side === "left" ? spec.left : spec.right;
            if (!wing) return null;

            const sign = side === "left" ? -1 : 1;
            const wingWidthM = wing.width / 1000;
            const wingDepthM = wing.depth / 1000;

            return (
              <SoftShadow
                key={side}
                width={wingWidthM + 0.8}
                depth={wingDepthM + 0.8}
                opacity={0.55}
                position={[
                  sign * (halfW - wingWidthM / 2),
                  mainFrontZ + wingDepthM / 2,
                ]}
              />
            );
          })}
        </>
      )}

      <CameraRig
        size={
          shape === "rect"
            ? Math.max(widthM, totalDepthM)
            : Math.hypot(widthM, totalDepthM)
        }
      />

      <OrbitControls
        makeDefault
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        rotateSpeed={0.8}
        minDistance={1.6}
        maxDistance={9}
        minPolarAngle={0.4}
        maxPolarAngle={Math.PI / 2 - 0.06}
        target={[0, 0.42, 0]}
      />
    </Canvas>
  );
}
