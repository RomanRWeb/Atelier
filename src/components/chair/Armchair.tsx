"use client";

import { useGLTF } from "@react-three/drei";
import { useEffect } from "react";
import type { Material, Mesh, MeshStandardMaterial, Texture } from "three";
import { useScreenshot } from "@/store/useScreenshot";

const MODEL_URL = "/models/armchair.glb";

// Self-hosted Draco decoder: no third-party CDN at runtime.
useGLTF.setDecoderPath("/draco/");

type ArmchairProps = {
  frameColor: string;
  frameMetalness: number;
  frameRoughness: number;
  upholsteryColor: string;
};

type OriginalMaps = {
  roughnessMap: Texture | null;
  normalMap: Texture | null;
};

const UPHOLSTERY_ROUGHNESS = 0.92;

function applyMaterial(
  material: Material,
  color: string,
  metalness: number,
  roughness: number,
  keepRoughnessMap: boolean,
) {
  const std = material as MeshStandardMaterial;
  const userData = std.userData as { originalMaps?: OriginalMaps };

  if (!userData.originalMaps) {
    userData.originalMaps = {
      roughnessMap: std.roughnessMap ?? null,
      normalMap: std.normalMap ?? null,
    };
  }

  const originals = userData.originalMaps;
  // The configurator owns the colour, so the baked diffuse texture is dropped.
  // Normal and roughness maps keep the wood/fabric micro-detail.
  const keepSurfaceDetail = metalness < 0.5;

  std.map = null;
  std.metalnessMap = null;
  std.normalMap = keepSurfaceDetail ? originals.normalMap : null;
  std.roughnessMap =
    keepSurfaceDetail && keepRoughnessMap ? originals.roughnessMap : null;

  std.color.set(color);
  std.metalness = metalness;
  std.roughness = roughness;
  // Metals live on reflections; the dark studio needs a boost to read as steel.
  std.envMapIntensity = keepSurfaceDetail ? 1 : 2.2;
  std.needsUpdate = true;
}

export function Armchair({
  frameColor,
  frameMetalness,
  frameRoughness,
  upholsteryColor,
}: ArmchairProps) {
  const { scene } = useGLTF(MODEL_URL);

  useEffect(() => useScreenshot.getState().registerScene(), []);

  useEffect(() => {
    scene.traverse((child) => {
      const mesh = child as Mesh;
      if (!mesh.isMesh) return;

      const materials: Material[] = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];

      for (const material of materials) {
        if (material.name.includes("pillow")) {
          applyMaterial(
            material,
            upholsteryColor,
            0,
            UPHOLSTERY_ROUGHNESS,
            false,
          );
        } else if (material.name.includes("legs")) {
          applyMaterial(
            material,
            frameColor,
            frameMetalness,
            frameRoughness,
            frameMetalness < 0.5,
          );
        }
      }
    });
  }, [scene, frameColor, frameMetalness, frameRoughness, upholsteryColor]);

  return <primitive object={scene} />;
}

useGLTF.preload(MODEL_URL);
