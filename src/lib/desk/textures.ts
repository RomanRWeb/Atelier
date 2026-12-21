import * as THREE from "three";

let woodTexture: THREE.CanvasTexture | null = null;

/** Deterministic PRNG so the generated grain is stable across runs. */
function mulberry32(seed: number) {
  let value = seed;

  return function random() {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Procedural wood grain drawn on a canvas: zero asset weight, deterministic
 * output, and it tiles in world units because shape UVs are in metres.
 */
export function getWoodTexture(): THREE.CanvasTexture {
  if (woodTexture) return woodTexture;

  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context is unavailable");

  ctx.fillStyle = "#d9bd94";
  ctx.fillRect(0, 0, size, size);

  const random = mulberry32(19);

  for (let line = 0; line < 110; line += 1) {
    const y = random() * size;
    const alpha = 0.06 + random() * 0.09;
    const amplitude = 2 + random() * 7;
    const phase = random() * Math.PI * 2;

    ctx.strokeStyle = `rgba(88, 58, 28, ${alpha})`;
    ctx.lineWidth = 1 + random() * 2.2;
    ctx.beginPath();
    ctx.moveTo(0, y);

    for (let x = 0; x <= size; x += 8) {
      ctx.lineTo(x, y + Math.sin(x * 0.02 + phase) * amplitude);
    }

    ctx.stroke();
  }

  for (let knot = 0; knot < 3; knot += 1) {
    const x = random() * size;
    const y = random() * size;

    ctx.strokeStyle = "rgba(80, 50, 20, 0.14)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(
      x,
      y,
      6 + random() * 8,
      3 + random() * 4,
      random() * Math.PI,
      0,
      Math.PI * 2,
    );
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.repeat.set(1.6, 1.6);
  texture.anisotropy = 4;

  woodTexture = texture;
  return texture;
}
