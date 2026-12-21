import { describe, expect, it } from "vitest";
import { DESK_DEFAULTS } from "./options";
import { buildDeskSearch, parseDeskSnapshot } from "./url";

const defaults = {
  wings: { left: false, right: false },
  width: DESK_DEFAULTS.width,
  depth: DESK_DEFAULTS.depth,
  wingWidthLeft: DESK_DEFAULTS.wingWidthLeft,
  wingDepthLeft: DESK_DEFAULTS.wingDepthLeft,
  wingWidthRight: DESK_DEFAULTS.wingWidthRight,
  wingDepthRight: DESK_DEFAULTS.wingDepthRight,
  material: DESK_DEFAULTS.material,
  support: DESK_DEFAULTS.support,
  rounding: false,
  corners: [],
  outerRadius: DESK_DEFAULTS.outerRadius,
  innerRadius: DESK_DEFAULTS.innerRadius,
  wingPanelLeft: false,
  wingPanelRight: false,
  backPanelEnabled: false,
  backPanelHeight: DESK_DEFAULTS.backPanelHeight,
  backPanelOffset: DESK_DEFAULTS.backPanelOffset,
  pedestalFacadeMaterial: null,
  pedestals: [],
};

describe("parseDeskSnapshot", () => {
  it("falls back to defaults on an empty query", () => {
    expect(parseDeskSnapshot("")).toEqual(defaults);
  });

  it("reads a rectangle configuration", () => {
    const snapshot = parseDeskSnapshot(
      "?w=1800&d=900&m=walnut&s=panel&rn=1&rc=front-left,front-right&ro=120",
    );

    expect(snapshot).toMatchObject({
      wings: { left: false, right: false },
      width: 1_800,
      depth: 900,
      material: "walnut",
      support: "panel",
      rounding: true,
      corners: ["front-left", "front-right"],
      outerRadius: 120,
    });
  });

  it("reads a single wing with its own dimensions", () => {
    const snapshot = parseDeskSnapshot(
      "?wr=1&w=1800&d=800&w2r=800&d2r=550",
    );

    expect(snapshot.wings).toEqual({ left: false, right: true });
    expect(snapshot.wingWidthRight).toBe(800);
    expect(snapshot.wingDepthRight).toBe(550);
  });

  it("reads both wings of the П-shape", () => {
    const snapshot = parseDeskSnapshot(
      "?wl=1&wr=1&w=2400&d=800&w2l=600&d2l=600&w2r=700&d2r=700",
    );

    expect(snapshot.wings).toEqual({ left: true, right: true });
    expect(snapshot.wingWidthLeft).toBe(600);
    expect(snapshot.wingWidthRight).toBe(700);
    expect(snapshot.wingDepthLeft).toBe(600);
    expect(snapshot.wingDepthRight).toBe(700);
  });

  it("ignores the legacy shape and mirror parameters", () => {
    const snapshot = parseDeskSnapshot(
      "?shape=l&mirror=1&w=1800&d=800&w2=900&d2=600",
    );

    expect(snapshot.wings).toEqual({ left: false, right: false });
    expect(snapshot.width).toBe(1_800);
    expect(snapshot.wingWidthLeft).toBe(DESK_DEFAULTS.wingWidthLeft);
  });

  it("reserves the П niche when clamping the width", () => {
    const snapshot = parseDeskSnapshot(
      "?wl=1&wr=1&w=1800&d=800&w2l=500&d2l=700&w2r=500&d2r=700",
    );

    expect(snapshot.width).toBe(2_000);
  });

  it("keeps the total depth within the limit on the П-shape", () => {
    const snapshot = parseDeskSnapshot(
      "?wl=1&wr=1&w=2400&d=1200&w2l=500&d2l=1200&w2r=500&d2r=1200",
    );

    expect(
      snapshot.depth +
        Math.max(snapshot.wingDepthLeft, snapshot.wingDepthRight),
    ).toBe(2_000);
  });

  it("drops duplicate and unknown corners from rc", () => {
    const snapshot = parseDeskSnapshot(
      "?wr=1&rn=1&rc=front-right,front-right,bogus,inner-right",
    );

    expect(snapshot.corners).toEqual(["front-right", "inner-right"]);
  });

  it("drops corners that the configuration does not have", () => {
    const snapshot = parseDeskSnapshot("?wr=1&rn=1&rc=inner-left");

    expect(snapshot.corners).toEqual([]);
  });

  it("keeps corners in the URL when rounding is off", () => {
    const snapshot = parseDeskSnapshot("?wr=1&rc=front-right");

    expect(snapshot.rounding).toBe(false);
    expect(snapshot.corners).toEqual(["front-right"]);
    expect(buildDeskSearch(snapshot)).toContain("rc=front-right");
  });

  it("resolves wing panels per side", () => {
    expect(
      parseDeskSnapshot("?wr=1&s=panel&wpr=1").wingPanelRight,
    ).toBe(true);
    expect(
      parseDeskSnapshot("?wr=1&s=panel&wpl=1").wingPanelLeft,
    ).toBe(false);
    expect(parseDeskSnapshot("?wr=1&s=legs&wpr=1").wingPanelRight).toBe(false);
    expect(
      parseDeskSnapshot("?wl=1&wr=1&s=panel&wpl=1&wpr=1"),
    ).toMatchObject({ wingPanelLeft: true, wingPanelRight: true });
  });

  it("snaps fractional dimensions to the input step", () => {
    expect(parseDeskSnapshot("?w=1600.4").width).toBe(1_600);
    expect(parseDeskSnapshot("?wr=1&w=1606").width).toBe(1_610);
  });
});

describe("pedestal URL handling", () => {
  it("round-trips two pedestals with rows, handles and shared material", () => {
    const parsed = parseDeskSnapshot(
      "?peds=2&p1x=0&p1z=0&p1w=450&p1d=500&p1h=profile&p1rows=330:door,330:shelf&p2x=450&p2z=0&p2w=450&p2d=500&p2h=knob&pm=walnut",
    );

    expect(parsed.pedestals).toHaveLength(2);
    expect(parsed.pedestals[0]).toMatchObject({
      x: 0,
      z: 0,
      handle: "profile",
      rows: [
        { height: 330, kind: "door" },
        { height: 330, kind: "shelf" },
      ],
    });
    expect(parsed.pedestals[1]).toMatchObject({
      x: 450,
      z: 0,
      handle: "knob",
    });
    expect(parsed.pedestalFacadeMaterial).toBe("walnut");

    const search = buildDeskSearch(parsed);
    expect(search).toContain("peds=2");
    expect(search).toContain("p1rows=330:door,330:shelf");
    expect(search).toContain("p2x=450");
    expect(search).toContain("pm=walnut");
    expect(parseDeskSnapshot(search)).toEqual(parsed);
  });

  it("keeps dense P-shape pedestals on the 10 mm grid across round-trips", () => {
    const snapshot = parseDeskSnapshot(
      "?wl=1&wr=1&w=2400&d=800&w2l=700&d2l=700&w2r=700&d2r=700&m=graphite&s=panel&peds=4&p1x=930&p1z=-350&p1w=350&p1d=450&p1mode=panel&p2x=0&p2z=-350&p2w=400&p2d=500&p2mode=panel&p3x=-930&p3z=-350&p3w=450&p3d=550&p3mode=panel&p4x=480&p4z=0&p4w=500&p4d=500&p4mode=panel&pm=walnut",
    );
    expect(
      snapshot.pedestals.every(
        (pedestal) => pedestal.x % 10 === 0 && pedestal.z % 10 === 0,
      ),
    ).toBe(true);

    const search = buildDeskSearch(snapshot);
    const reparsed = parseDeskSnapshot(search);
    expect(buildDeskSearch(reparsed)).toBe(search);
    expect(reparsed).toEqual(snapshot);
  });

  it("moves an invalid pedestal to a valid preset", () => {
    const snapshot = parseDeskSnapshot("?peds=1&p1x=2000&p1z=2000");

    expect(snapshot.pedestals).toHaveLength(1);
    expect(snapshot.pedestals[0]).toMatchObject({ x: 0, z: 0 });
    expect(buildDeskSearch(snapshot)).toContain("p1x=0");
  });

  it("round-trips suspension, gap, facing and merge modes", () => {
    const parsed = parseDeskSnapshot(
      "?peds=1&p1x=0&p1z=0&p1w=450&p1d=500&p1h=profile&p1susp=1&p1gap=150&p1face=left&p1mode=panel",
    );

    expect(parsed.pedestals[0]).toMatchObject({
      suspended: true,
      floorGap: 150,
      facing: "left",
      panelMode: "merge",
      legsMode: "keep",
    });
    expect(parsed.pedestals[0].rows.map((row) => row.height)).toEqual([
      280, 290,
    ]);

    const search = buildDeskSearch(parsed);
    expect(search).toContain("p1susp=1");
    expect(search).toContain("p1gap=150");
    expect(search).toContain("p1face=left");
    expect(search).toContain("p1mode=panel");
    expect(search).not.toContain("p1rows");
    expect(parseDeskSnapshot(search)).toEqual(parsed);
  });

  it("forces keep mode for suspended pedestals", () => {
    const parsed = parseDeskSnapshot(
      "?peds=1&p1x=0&p1z=0&p1susp=1&p1gap=150&p1face=left&p1mode=legs,panel",
    );

    expect(parsed.pedestals[0].legsMode).toBe("keep");
    expect(parsed.pedestals[0].panelMode).toBe("merge");
  });

  it("drops unknown row kinds and normalizes broken sums", () => {
    const parsed = parseDeskSnapshot(
      "?peds=1&p1x=0&p1z=0&p1rows=200:bogus,300:fake",
    );
    expect(parsed.pedestals[0].rows).toEqual([
      { height: 330, kind: "drawer" },
      { height: 330, kind: "drawer" },
    ]);

    const normalized = parseDeskSnapshot(
      "?peds=1&p1x=0&p1z=0&p1rows=200:drawer,200:shelf",
    );
    expect(normalized.pedestals[0].rows.map((row) => row.height)).toEqual([
      330, 330,
    ]);
    expect(normalized.pedestals[0].rows.map((row) => row.kind)).toEqual([
      "drawer",
      "shelf",
    ]);
  });

  it("clamps the pedestal count to the shape limit", () => {
    const parsed = parseDeskSnapshot(
      "?peds=4&p1x=0&p1z=0&p2x=450&p2z=0&p3x=-450&p3z=0&p4x=0&p4z=0",
    );

    expect(parsed.pedestals).toHaveLength(2);
    expect(parsed.pedestals.map((item) => item.x)).toEqual([0, 450]);

    const withWings = parseDeskSnapshot("?wr=1&w=1600&d=800&peds=3&p1x=0&p1z=0&p2x=450&p2z=0&p3x=-450&p3z=0");
    expect(withWings.pedestals).toHaveLength(3);
  });

  it("round-trips a custom floor gap even for a floor-standing pedestal", () => {
    const parsed = parseDeskSnapshot("?peds=1&p1x=0&p1z=0&p1gap=300");

    expect(parsed.pedestals[0].suspended).toBe(false);
    expect(parsed.pedestals[0].floorGap).toBe(300);

    const search = buildDeskSearch(parsed);
    expect(search).toContain("p1gap=300");
    expect(parseDeskSnapshot(search)).toEqual(parsed);
  });

  it("ignores the shared facade material without pedestals", () => {
    const parsed = parseDeskSnapshot("?pm=walnut");

    expect(parsed.pedestalFacadeMaterial).toBeNull();
    expect(buildDeskSearch(parsed)).toBe("");
  });

  it("round-trips the back panel on side-panel supports", () => {
    const parsed = parseDeskSnapshot(
      "?w=1600&d=800&s=panel&bp=1&bh=300&bo=420",
    );

    expect(parsed.backPanelEnabled).toBe(true);
    expect(parsed.backPanelHeight).toBe(300);
    expect(parsed.backPanelOffset).toBe(420);

    const search = buildDeskSearch(parsed);
    expect(search).toContain("bp=1");
    expect(search).toContain("bh=300");
    expect(search).toContain("bo=420");
    expect(parseDeskSnapshot(search)).toEqual(parsed);
  });

  it("clamps the back panel offset and ignores it on legs", () => {
    expect(
      parseDeskSnapshot("?s=panel&bp=1&bh=300&bo=999").backPanelOffset,
    ).toBe(420);
    expect(
      parseDeskSnapshot("?s=legs&bp=1&bh=300&bo=100"),
    ).toMatchObject({
      backPanelEnabled: false,
      backPanelHeight: 250,
      backPanelOffset: 0,
    });
  });

  it("ignores malformed pedestal values safely", () => {
    const parsed = parseDeskSnapshot(
      "?peds=1&p1w=99999&p1d=1&p1h=unknown&p1face=bogus&pm=mystery",
    );

    expect(parsed.pedestals[0]).toMatchObject({
      width: 500,
      depth: 450,
      handle: "profile",
      facing: null,
    });
    expect(parsed.pedestalFacadeMaterial).toBeNull();
  });
});

describe("buildDeskSearch", () => {
  it("produces an empty string for defaults", () => {
    expect(buildDeskSearch(defaults)).toBe("");
  });

  it("round-trips a rectangle configuration", () => {
    const parsed = parseDeskSnapshot(
      "?w=1800&d=900&m=walnut&s=panel&rn=1&rc=front-left,front-right&ro=120",
    );
    const search = buildDeskSearch(parsed);

    expect(search).toContain("rn=1");
    expect(search).toContain("rc=front-left,front-right");
    expect(parseDeskSnapshot(search)).toEqual(parsed);
  });

  it("writes each wing with its own dimensions", () => {
    const parsed = parseDeskSnapshot(
      "?wl=1&wr=1&w=2400&d=800&w2l=600&d2l=600&w2r=700&d2r=700&s=panel&wpl=1&wpr=1",
    );
    const search = buildDeskSearch(parsed);

    expect(search).toContain("wl=1");
    expect(search).toContain("wr=1");
    expect(search).toContain("w2l=600");
    expect(search).toContain("w2r=700");
    expect(search).toContain("wpl=1");
    expect(search).toContain("wpr=1");
    expect(search).not.toContain("shape");
    expect(search).not.toContain("mirror");
    expect(parseDeskSnapshot(search)).toEqual(parsed);
  });

  it("round-trips rounded corners on the П-shape", () => {
    const parsed = parseDeskSnapshot(
      "?wl=1&wr=1&w=2400&d=800&w2l=600&d2l=600&w2r=700&d2r=700&rn=1&rc=inner-left,front-right&ro=120&ri=180",
    );
    const search = buildDeskSearch(parsed);

    expect(search).toContain("rc=inner-left,front-right");
    expect(parseDeskSnapshot(search)).toEqual(parsed);
  });
});
