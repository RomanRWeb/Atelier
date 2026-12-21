import { describe, expect, it } from "vitest";
import { buildConfigSearch, parseConfigSnapshot } from "./url";

describe("parseConfigSnapshot", () => {
  it("falls back to defaults", () => {
    expect(parseConfigSnapshot("")).toEqual({
      frame: "oak",
      upholstery: "graphite",
    });
  });

  it("reads a known configuration", () => {
    expect(parseConfigSnapshot("?frame=walnut&upholstery=terracotta")).toEqual({
      frame: "walnut",
      upholstery: "terracotta",
    });
  });

  it("drops unknown ids", () => {
    expect(parseConfigSnapshot("?frame=oops&upholstery=nope")).toEqual({
      frame: "oak",
      upholstery: "graphite",
    });
  });
});

describe("buildConfigSearch", () => {
  it("is empty for defaults", () => {
    expect(buildConfigSearch({ frame: "oak", upholstery: "graphite" })).toBe("");
  });

  it("serializes a custom configuration", () => {
    expect(
      buildConfigSearch({ frame: "walnut", upholstery: "terracotta" }),
    ).toBe("?frame=walnut&upholstery=terracotta");
  });
});
