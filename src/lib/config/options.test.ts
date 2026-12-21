import { describe, expect, it } from "vitest";
import { calcPrice, getFrame, getUpholstery } from "./options";

describe("calcPrice", () => {
  it("returns the base price for defaults", () => {
    expect(calcPrice("oak", "graphite")).toBe(24_900);
  });

  it("adds frame and upholstery deltas", () => {
    expect(calcPrice("walnut", "terracotta")).toBe(30_800);
    expect(calcPrice("steel", "ivory")).toBe(34_200);
  });
});

describe("fallbacks", () => {
  it("returns the first option for unknown ids", () => {
    expect(getFrame("unknown").id).toBe("oak");
    expect(getUpholstery("unknown").id).toBe("graphite");
  });
});
