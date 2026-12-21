import {
  DEFAULT_FRAME,
  DEFAULT_UPHOLSTERY,
  FRAMES,
  UPHOLSTERY,
} from "@/lib/config/options";

export type ConfigSnapshot = {
  frame: string;
  upholstery: string;
};

function isKnownId(options: ReadonlyArray<{ id: string }>, value: string | null) {
  return value !== null && options.some((option) => option.id === value);
}

/** Reads a configuration from a query string, falling back to defaults. */
export function parseConfigSnapshot(search: string): ConfigSnapshot {
  const params = new URLSearchParams(search);
  const frame = params.get("frame");
  const upholstery = params.get("upholstery");

  return {
    frame: isKnownId(FRAMES, frame) ? (frame as string) : DEFAULT_FRAME,
    upholstery: isKnownId(UPHOLSTERY, upholstery)
      ? (upholstery as string)
      : DEFAULT_UPHOLSTERY,
  };
}

/** Builds a canonical query string. Defaults produce an empty string. */
export function buildConfigSearch({ frame, upholstery }: ConfigSnapshot) {
  if (frame === DEFAULT_FRAME && upholstery === DEFAULT_UPHOLSTERY) {
    return "";
  }

  const params = new URLSearchParams();
  params.set("frame", frame);
  params.set("upholstery", upholstery);
  return `?${params.toString()}`;
}
