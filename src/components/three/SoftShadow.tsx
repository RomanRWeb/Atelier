"use client";

import { useMemo } from "react";
import * as THREE from "three";

let shadowTexture: THREE.CanvasTexture | null = null;

/**
 * Soft radial shadow baked into a canvas texture. Deterministic, zero assets
 * and independent of the shadow-map implementation, which makes it stable
 * across GPUs and visual tests.
 */
function getShadowTexture(): THREE.CanvasTexture {
  if (shadowTexture) return shadowTexture;

  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context is unavailable");

  const gradient = ctx.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2,
  );
  gradient.addColorStop(0, "rgba(0, 0, 0, 1)");
  gradient.addColorStop(0.5, "rgba(0, 0, 0, 0.55)");
  gradient.addColorStop(0.8, "rgba(0, 0, 0, 0.2)");
  gradient.addColorStop(1, "rgba(0, 0, 0, 0)");

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  shadowTexture = texture;
  return texture;
}

type SoftShadowProps = {
  width: number;
  depth?: number;
  opacity?: number;
  /** X/Z offset in metres. */
  position?: [number, number];
};

export function SoftShadow({
  width,
  depth = width,
  opacity = 0.6,
  position = [0, 0],
}: SoftShadowProps) {
  const map = useMemo(() => getShadowTexture(), []);

  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[position[0], 0.004, position[1]]}
      renderOrder={1}
    >
      <planeGeometry args={[width, depth]} />
      <meshBasicMaterial
        map={map}
        transparent
        opacity={opacity}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}
