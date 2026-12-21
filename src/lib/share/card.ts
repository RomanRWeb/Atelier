const WIDTH = 1600;
const IMAGE_SIZE = 1600;
const HEIGHT = 2000;
const PAD = 80;

const COLORS = {
  background: "#0b0c0f",
  surface: "#23262c",
  text: "#e8eaed",
  muted: "#9aa1ab",
  dim: "#6b727c",
  accent: "#d8b26a",
};

export type ShareCard = {
  /** Product name, e.g. "Кресло No.4". */
  title: string;
  /** Configuration summary, e.g. "Орех · Олива". */
  detail: string;
  /** Formatted price. */
  price: string;
};

/**
 * Composes a fixed-size share card: rendered scene on top, product summary
 * and price below. Returns a PNG blob ready for download.
 */
export async function buildShareCard(
  image: Blob,
  card: ShareCard,
): Promise<Blob> {
  await document.fonts.ready;

  const fontFamily =
    getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context is unavailable");

  ctx.fillStyle = COLORS.background;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const bitmap = await createImageBitmap(image);
  const scale = Math.max(
    IMAGE_SIZE / bitmap.width,
    IMAGE_SIZE / bitmap.height,
  );
  const drawWidth = bitmap.width * scale;
  const drawHeight = bitmap.height * scale;

  ctx.drawImage(
    bitmap,
    (WIDTH - drawWidth) / 2,
    (IMAGE_SIZE - drawHeight) / 2,
    drawWidth,
    drawHeight,
  );
  bitmap.close();

  const fade = ctx.createLinearGradient(0, IMAGE_SIZE - 240, 0, IMAGE_SIZE);
  fade.addColorStop(0, "rgba(11, 12, 15, 0)");
  fade.addColorStop(1, "rgba(11, 12, 15, 1)");
  ctx.fillStyle = fade;
  ctx.fillRect(0, IMAGE_SIZE - 240, WIDTH, 240);

  ctx.fillStyle = COLORS.surface;
  ctx.fillRect(PAD, 1648, WIDTH - PAD * 2, 1);

  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = COLORS.accent;
  ctx.fillRect(PAD, 1706, 10, 10);

  ctx.fillStyle = COLORS.text;
  ctx.font = `600 30px ${fontFamily}`;
  ctx.fillText("ATELIER 19", PAD + 26, 1716);

  ctx.fillStyle = COLORS.muted;
  ctx.font = `400 30px ${fontFamily}`;
  ctx.fillText(`${card.title} — 3D-конфигуратор`, PAD, 1778);

  ctx.textAlign = "right";
  ctx.fillStyle = COLORS.text;
  ctx.font = `600 64px ${fontFamily}`;
  ctx.fillText(card.price, WIDTH - PAD, 1730);

  ctx.fillStyle = COLORS.muted;
  ctx.font = `400 32px ${fontFamily}`;
  ctx.fillText(card.detail, WIDTH - PAD, 1792);

  ctx.textAlign = "left";
  ctx.fillStyle = COLORS.dim;
  ctx.font = `400 24px ${fontFamily}`;
  ctx.fillText("Собрано в браузере · WebGL", PAD, 1902);

  ctx.textAlign = "right";
  ctx.fillText("atelier-19", WIDTH - PAD, 1902);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );

  if (!blob) throw new Error("Failed to encode the share card");
  return blob;
}
