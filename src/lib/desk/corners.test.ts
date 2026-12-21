import { describe, expect, it } from "vitest";
import {
  getCornerGroup,
  getCornerInfo,
  getCornerLabel,
  getCornersForWings,
  isCornerAllowed,
} from "./corners";
import type { DeskWings } from "./wings";

const NONE: DeskWings = { left: false, right: false };
const RIGHT: DeskWings = { left: false, right: true };
const LEFT: DeskWings = { left: true, right: false };
const BOTH: DeskWings = { left: true, right: true };

describe("getCornersForWings", () => {
  it("lists the four rectangle corners", () => {
    const corners = getCornersForWings(NONE);

    expect(corners.map((corner) => corner.id)).toEqual([
      "back-left",
      "back-right",
      "front-right",
      "front-left",
    ]);
    expect(corners.every((corner) => corner.group === "outer")).toBe(true);
  });

  it("uses physical sides for both L orientations", () => {
    expect(getCornersForWings(RIGHT).map((corner) => corner.id)).toEqual([
      "back-left",
      "back-right",
      "front-right",
      "right-wing-inner",
      "inner-right",
      "main-front-left",
    ]);
    expect(getCornersForWings(LEFT).map((corner) => corner.id)).toEqual([
      "back-left",
      "back-right",
      "main-front-right",
      "inner-left",
      "left-wing-inner",
      "front-left",
    ]);
  });

  it("lists eight corners for the П-shape", () => {
    const corners = getCornersForWings(BOTH);

    expect(corners).toHaveLength(8);
    expect(corners.filter((corner) => corner.group === "inner")).toHaveLength(
      2,
    );
  });

  it("allows only known corners for the configuration", () => {
    expect(isCornerAllowed(BOTH, "inner-left")).toBe(true);
    expect(isCornerAllowed(BOTH, "right-wing-inner")).toBe(true);
    expect(isCornerAllowed(RIGHT, "inner-left")).toBe(false);
    expect(isCornerAllowed(LEFT, "inner-right")).toBe(false);
    expect(isCornerAllowed(NONE, "inner-right")).toBe(false);
    expect(isCornerAllowed(BOTH, "mystery")).toBe(false);
  });
});

describe("corner metadata", () => {
  it("reports the group of a corner", () => {
    expect(getCornerGroup("inner-left")).toBe("inner");
    expect(getCornerGroup("inner-right")).toBe("inner");
    expect(getCornerGroup("front-left")).toBe("outer");
    expect(getCornerGroup("mystery")).toBeNull();
  });

  it("labels corners by their physical side", () => {
    expect(getCornerLabel("front-left")).toBe("Передний левый");
    expect(getCornerLabel("right-wing-inner")).toBe(
      "Передний внутренний (правое крыло)",
    );
    expect(getCornerLabel("inner-left")).toBe("Внутренний (слева)");
    expect(getCornerLabel("mystery")).toBe("");
  });

  it("returns info only for known corners", () => {
    expect(getCornerInfo("main-front-right")?.group).toBe("outer");
    expect(getCornerInfo("mystery")).toBeUndefined();
  });
});
