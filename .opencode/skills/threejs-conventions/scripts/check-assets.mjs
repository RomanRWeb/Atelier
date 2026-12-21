#!/usr/bin/env node
/**
 * Проверяет вес 3D-ассетов против performance-бюджета.
 * Использование: node check-assets.mjs [путь-к-public]
 */
import { readdir, stat } from "node:fs/promises";
import { join, extname } from "node:path";

const LIMITS_MB = {
  ".glb": 1.5,
  ".gltf": 1.5,
  ".hdr": 1,
  ".ktx2": 0.75,
  ".png": 0.4,
  ".jpg": 0.4,
  ".webp": 0.4,
};

const PUBLIC_DIR = process.argv[2] ?? "public";
const MB = 1024 * 1024;

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walk(full)));
    } else {
      files.push(full);
    }
  }

  return files;
}

const files = await walk(PUBLIC_DIR);
const assets = files.filter((file) => extname(file).toLowerCase() in LIMITS_MB);

if (assets.length === 0) {
  console.log(`Ассетов не найдено в ${PUBLIC_DIR}`);
  process.exit(0);
}

let failed = false;
let total = 0;

console.log("");
console.log("ASSET".padEnd(52), "SIZE".padStart(10), "BUDGET".padStart(10), "STATUS");
console.log("-".repeat(88));

for (const file of assets.sort()) {
  const info = await stat(file);
  const sizeMb = info.size / MB;
  const ext = extname(file).toLowerCase();
  const limit = LIMITS_MB[ext];
  const over = sizeMb > limit;
  total += sizeMb;
  failed ||= over;

  console.log(
    file.replace(`${PUBLIC_DIR}/`, "").padEnd(52),
    `${sizeMb.toFixed(2)}MB`.padStart(10),
    `${limit.toFixed(2)}MB`.padStart(10),
    over ? "OVER" : "ok",
  );
}

console.log("-".repeat(88));
console.log(`Итого: ${total.toFixed(2)} MB (бюджет сцены 2.50 MB)`);

if (total > 2.5) {
  console.log("Суммарный вес сцены превышает бюджет.");
  failed = true;
}

process.exit(failed ? 1 : 0);
