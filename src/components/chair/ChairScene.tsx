"use client";

import {
  Environment,
  Lightformer,
  OrbitControls,
} from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { Suspense, useCallback } from "react";
import { Armchair } from "@/components/chair/Armchair";
import { ScreenshotBridge } from "@/components/three/ScreenshotBridge";
import { SoftShadow } from "@/components/three/SoftShadow";
import { calcPrice, getFrame, getUpholstery } from "@/lib/config/options";
import { formatPrice } from "@/lib/format";
import { useConfig } from "@/store/useConfig";

export default function ChairScene() {
  const frameId = useConfig((state) => state.frame);
  const upholsteryId = useConfig((state) => state.upholstery);

  const frame = getFrame(frameId);
  const upholstery = getUpholstery(upholsteryId);

  const buildCard = useCallback(() => {
    const state = useConfig.getState();
    const activeFrame = getFrame(state.frame);
    const activeUpholstery = getUpholstery(state.upholstery);

    return {
      card: {
        title: "Кресло No.4",
        detail: `${activeFrame.label} · ${activeUpholstery.label}`,
        price: formatPrice(calcPrice(state.frame, state.upholstery)),
      },
      filename: `atelier-19-${state.frame}-${state.upholstery}.png`,
    };
  }, []);

  return (
    <Canvas
      dpr={[1, 1.75]}
      camera={{ position: [1.6, 1.15, 2.1], fov: 34 }}
      gl={{
        antialias: true,
        powerPreference: "high-performance",
        // Required so the canvas can be read back for screenshot export.
        preserveDrawingBuffer: true,
      }}
    >
      <color attach="background" args={["#0e1013"]} />
      <fog attach="fog" args={["#0e1013", 6, 16]} />

      <ambientLight intensity={0.42} />
      <hemisphereLight args={["#dfe8ff", "#14161b", 0.9]} />

      {/* Procedural environment: gives metals something to reflect without
          shipping an HDR file. Keeps the payload budget at zero. */}
      <Environment resolution={64}>
        <Lightformer
          intensity={2.2}
          position={[0, 5, -9]}
          scale={[10, 10, 1]}
        />
        <Lightformer
          intensity={1.6}
          position={[-6, 1, -1]}
          rotation-y={Math.PI / 2}
          scale={[12, 2, 1]}
        />
        <Lightformer
          intensity={1.4}
          position={[6, 1, -1]}
          rotation-y={-Math.PI / 2}
          scale={[12, 2, 1]}
        />
        <Lightformer
          intensity={0.8}
          position={[0, -1, 6]}
          scale={[10, 2, 1]}
        />
        <Lightformer
          intensity={2.4}
          position={[0, 2.5, 7]}
          scale={[8, 5, 1]}
        />
      </Environment>

      <directionalLight position={[5, 7, 4]} intensity={2.6} />
      <directionalLight
        position={[-6, 3.5, -4]}
        intensity={1}
        color="#8fb3ff"
      />
      <directionalLight
        position={[0, 4, -7]}
        intensity={0.55}
        color="#ffd9a0"
      />

      <Suspense fallback={null}>
        <Armchair
          frameColor={frame.hex}
          frameMetalness={frame.metalness}
          frameRoughness={frame.roughness}
          upholsteryColor={upholstery.hex}
        />
      </Suspense>

      <ScreenshotBridge build={buildCard} />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <circleGeometry args={[14, 64]} />
        <meshStandardMaterial color="#171b21" roughness={0.95} metalness={0} />
      </mesh>

      <SoftShadow width={1.9} opacity={0.55} />

      <OrbitControls
        makeDefault
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        rotateSpeed={0.85}
        minDistance={1.6}
        maxDistance={4}
        minPolarAngle={0.5}
        maxPolarAngle={Math.PI / 2 - 0.08}
        target={[0, 0.5, 0]}
      />
    </Canvas>
  );
}
