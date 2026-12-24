import { beforeEach, describe, expect, it } from "vitest";
import { createPedestalData, DESK_DEFAULTS, L_LIMITS } from "@/lib/desk/options";
import { buildDeskSearch, parseDeskSnapshot } from "@/lib/desk/url";
import { useDeskConfig } from "./useDeskConfig";

beforeEach(() => {
  useDeskConfig.setState({
    ...DESK_DEFAULTS,
    plan: "size",
    activePedestalId: null,
    parkedPedestals: [],
    lastRemovedPedestal: null,
    clampNotices: [],
  });
});

describe("setWing", () => {
  it("clamps the cascade when enabling a wing", () => {
    useDeskConfig.setState({ width: 900, wingWidthRight: 700 });

    useDeskConfig.getState().setWing("right", true);
    const state = useDeskConfig.getState();

    expect(state.wings).toEqual({ left: false, right: true });
    expect(state.width).toBe(1_300);
    expect(state.rounding).toBe(false);
  });

  it("keeps each wing's dimensions when switching sides", () => {
    useDeskConfig.getState().setWing("right", true);
    useDeskConfig.getState().setWingWidth("right", 650);
    useDeskConfig.getState().setWing("right", false);
    useDeskConfig.getState().setWing("left", true);

    expect(useDeskConfig.getState().wingWidthRight).toBe(650);
    expect(useDeskConfig.getState().wingWidthLeft).toBe(
      DESK_DEFAULTS.wingWidthLeft,
    );
  });

  it("enables the second wing and reserves the П niche", () => {
    useDeskConfig.setState({ width: 2_000, wings: { left: false, right: true } });

    useDeskConfig.getState().setWing("left", true);
    const state = useDeskConfig.getState();

    expect(state.wings).toEqual({ left: true, right: true });
    expect(state.width).toBe(2_400);
  });

  it("shrinks the wings to fit the maximum width", () => {
    useDeskConfig.setState({
      width: 2_400,
      wings: { left: true, right: true },
      wingWidthLeft: 1_200,
      wingWidthRight: 1_200,
    });

    useDeskConfig.getState().setWing("right", true);

    expect(useDeskConfig.getState().width).toBe(2_800);
    expect(
      useDeskConfig.getState().wingWidthLeft +
        useDeskConfig.getState().wingWidthRight +
        1_000,
    ).toBeLessThanOrEqual(2_800);
  });

  it("drops corners the new shape does not have", () => {
    useDeskConfig.setState({
      wings: { left: true, right: false },
      rounding: true,
      corners: ["inner-left", "back-left"],
    });

    useDeskConfig.getState().setWing("left", false);

    expect(useDeskConfig.getState().corners).toEqual(["back-left"]);
  });
});

describe("setRounding", () => {
  it("keeps the selection when the mode toggles", () => {
    useDeskConfig.setState({ rounding: true, corners: ["front-left"] });

    useDeskConfig.getState().setRounding(false);

    expect(useDeskConfig.getState().rounding).toBe(false);
    expect(useDeskConfig.getState().corners).toEqual(["front-left"]);
  });
});

describe("toggleCorner", () => {
  it("ignores clicks while the rounding mode is off", () => {
    useDeskConfig.setState({ rounding: false, corners: [] });

    useDeskConfig.getState().toggleCorner("front-left");

    expect(useDeskConfig.getState().corners).toEqual([]);
  });

  it("ignores corners that do not exist on the shape", () => {
    useDeskConfig.setState({ rounding: true, corners: [] });

    useDeskConfig.getState().toggleCorner("inner-right");

    expect(useDeskConfig.getState().corners).toEqual([]);
  });

  it("adds and removes the same corner", () => {
    useDeskConfig.setState({ rounding: true, corners: [] });
    useDeskConfig.getState().toggleCorner("front-left");
    expect(useDeskConfig.getState().corners).toEqual(["front-left"]);

    useDeskConfig.getState().toggleCorner("front-left");
    expect(useDeskConfig.getState().corners).toEqual([]);
  });

  it("accepts both inner corners on the П-shape", () => {
    useDeskConfig.setState({
      wings: { left: true, right: true },
      rounding: true,
      corners: [],
    });

    useDeskConfig.getState().toggleCorner("inner-left");
    useDeskConfig.getState().toggleCorner("inner-right");

    expect(useDeskConfig.getState().corners).toEqual([
      "inner-left",
      "inner-right",
    ]);
  });
});

describe("clearCorners", () => {
  it("removes every selected corner", () => {
    useDeskConfig.setState({ corners: ["front-left", "back-right"] });

    useDeskConfig.getState().clearCorners();

    expect(useDeskConfig.getState().corners).toEqual([]);
  });
});

describe("radius setters", () => {
  it("clamp outer and inner radii to their limits", () => {
    const store = useDeskConfig.getState();

    store.setOuterRadius(999);
    store.setInnerRadius(1);
    expect(useDeskConfig.getState().outerRadius).toBe(150);
    expect(useDeskConfig.getState().innerRadius).toBe(20);

    store.setOuterRadius(20);
    store.setInnerRadius(200);
    expect(useDeskConfig.getState().outerRadius).toBe(20);
    expect(useDeskConfig.getState().innerRadius).toBe(200);
  });
});

describe("setSupport", () => {
  it("drops both wing panels when switching to legs", () => {
    useDeskConfig.setState({
      wings: { left: true, right: true },
      support: "panel",
      wingPanelLeft: true,
      wingPanelRight: true,
    });

    useDeskConfig.getState().setSupport("legs");

    expect(useDeskConfig.getState().wingPanelLeft).toBe(false);
    expect(useDeskConfig.getState().wingPanelRight).toBe(false);
  });
});

describe("setWingPanel", () => {
  it("toggles each side independently", () => {
    useDeskConfig.getState().setWingPanel("left", true);
    useDeskConfig.getState().setWingPanel("right", true);
    useDeskConfig.getState().setWingPanel("left", false);

    expect(useDeskConfig.getState().wingPanelLeft).toBe(false);
    expect(useDeskConfig.getState().wingPanelRight).toBe(true);
  });
});

describe("total depth", () => {
  it("keeps depth + wing depth within the limit after setters", () => {
    useDeskConfig.setState({
      wings: { left: true, right: false },
      depth: 1_200,
      wingDepthLeft: 1_200,
    });

    useDeskConfig.getState().setDepth(1_200);
    const state = useDeskConfig.getState();

    expect(state.depth + state.wingDepthLeft).toBeLessThanOrEqual(
      L_LIMITS.maxTotalDepth,
    );
  });
});

describe("setSnapshot", () => {
  it("round-trips through the URL helpers", () => {
    const parsed = parseDeskSnapshot(
      "?wl=1&wr=1&w=2400&d=800&w2l=600&d2l=600&w2r=700&d2r=700&s=panel&wpl=1&wpr=1",
    );

    useDeskConfig.getState().setSnapshot(parsed);
    const rebuilt = parseDeskSnapshot(buildDeskSearch(useDeskConfig.getState()));

    expect(rebuilt).toEqual(parsed);
  });

  it("dedupes corners coming from a snapshot", () => {
    const parsed = parseDeskSnapshot("?rn=1&rc=front-left");

    useDeskConfig.getState().setSnapshot({
      ...parsed,
      corners: ["front-left", "front-left"],
    });

    expect(useDeskConfig.getState().corners).toEqual(["front-left"]);
  });
});

describe("plan", () => {
  it("switches the active plan without touching the URL snapshot", () => {
    useDeskConfig.getState().setPlan("cabinet");

    expect(useDeskConfig.getState().plan).toBe("cabinet");

    const parsed = parseDeskSnapshot("");
    useDeskConfig.getState().setSnapshot(parsed);
    expect(useDeskConfig.getState().plan).toBe("cabinet");
  });
});

describe("clamp notices", () => {
  it("records and clears a field notice with the clamp reason", () => {
    useDeskConfig.getState().setWidth(500);
    let state = useDeskConfig.getState();
    expect(state.width).toBe(800);
    expect(state.clampNotices[0]).toMatchObject({
      field: "width",
      message: expect.stringContaining("Ширина увеличена до 800"),
    });

    useDeskConfig.getState().setWidth(1_200);
    state = useDeskConfig.getState();
    expect(state.clampNotices).toHaveLength(0);

    useDeskConfig.getState().setWidth(9_999);
    state = useDeskConfig.getState();
    expect(state.width).toBe(2_800);
    expect(state.clampNotices[0]?.message).toBe(
      "Ширина ограничена: максимум 2800 мм",
    );
  });

  it("explains the wing working buffer when a wing raises the width", () => {
    useDeskConfig.setState({ width: 800, wings: { left: false, right: false } });

    useDeskConfig.getState().setWing("right", true);
    const state = useDeskConfig.getState();

    expect(state.width).toBe(1_300);
    expect(
      state.clampNotices.find((notice) => notice.field === "width")?.message,
    ).toContain("крыло + 600 мм рабочей зоны");

    useDeskConfig.getState().setWing("right", false);
    expect(
      useDeskConfig
        .getState()
        .clampNotices.some((notice) => notice.field === "width"),
    ).toBe(false);
  });

  it("quantizes dimensions to the 10 mm step without a clamp notice", () => {
    useDeskConfig.getState().setWidth(1_234);
    useDeskConfig.getState().setDepth(845);

    let state = useDeskConfig.getState();
    expect(state.width).toBe(1_230);
    expect(state.depth).toBe(850);
    expect(state.clampNotices).toHaveLength(0);

    const rectangle = parseDeskSnapshot(buildDeskSearch(state));
    expect(rectangle.width).toBe(1_230);
    expect(rectangle.depth).toBe(850);

    useDeskConfig.getState().setWidth(1_600);
    useDeskConfig.getState().setWing("right", true);
    useDeskConfig.getState().setWingWidth("right", 655);
    useDeskConfig.getState().setWingDepth("right", 777);

    state = useDeskConfig.getState();
    expect(state.wingWidthRight).toBe(660);
    expect(state.wingDepthRight).toBe(780);
    expect(state.clampNotices).toHaveLength(0);
    expect(buildDeskSearch(state)).toContain("w2r=660");
    expect(buildDeskSearch(state)).toContain("d2r=780");
  });

  it("reports the real limit when a wing or depth hits the global maximum", () => {
    useDeskConfig.setState({
      wings: { left: false, right: true },
      width: 2_800,
      depth: 800,
      wingWidthRight: 700,
      wingDepthRight: 700,
      clampNotices: [],
    });
    useDeskConfig.getState().setWingWidth("right", 5_000);
    useDeskConfig.getState().setWingDepth("right", 5_000);
    useDeskConfig.getState().setDepth(1_250);

    let state = useDeskConfig.getState();
    expect(state.wingWidthRight).toBe(1_200);
    expect(state.wingDepthRight).toBe(1_200);
    expect(state.depth).toBe(800);
    expect(state.clampNotices).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          field: "wingWidthRight",
          message: "Ширина крыла ограничена: максимум 1200 мм",
        }),
        expect.objectContaining({
          field: "wingDepthRight",
          message: "Глубина крыла ограничена: максимум 1200 мм",
        }),
        expect.objectContaining({
          field: "depth",
          message:
            "Глубина уменьшена до 800: основа + крыло ≤ 2000 мм",
        }),
      ]),
    );

    useDeskConfig.setState({
      wings: { left: false, right: true },
      width: 1_600,
      depth: 800,
      wingWidthRight: 700,
      wingDepthRight: 700,
      clampNotices: [],
    });
    useDeskConfig.getState().setDepth(1_250);
    state = useDeskConfig.getState();
    expect(state.depth).toBe(1_200);
    expect(state.clampNotices[0]).toMatchObject({
      field: "depth",
      message: "Глубина ограничена: максимум 1200 мм",
    });

    useDeskConfig.setState({
      wings: { left: false, right: true },
      width: 1_600,
      depth: 800,
      wingWidthRight: 700,
      wingDepthRight: 1_200,
      clampNotices: [],
    });
    useDeskConfig.getState().setDepth(1_000);
    state = useDeskConfig.getState();
    expect(state.depth).toBe(800);
    expect(state.clampNotices[0]).toMatchObject({
      field: "depth",
      message: "Глубина уменьшена до 800: основа + крыло ≤ 2000 мм",
    });

    useDeskConfig.setState({
      wings: { left: false, right: true },
      width: 1_600,
      depth: 800,
      wingWidthRight: 700,
      wingDepthRight: 700,
      clampNotices: [],
    });
    useDeskConfig.getState().setWingWidth("right", 5_000);
    state = useDeskConfig.getState();
    expect(state.wingWidthRight).toBe(1_000);
    expect(state.clampNotices[0]).toEqual(
      expect.objectContaining({
        field: "wingWidthRight",
        message:
          "Ширина крыла уменьшена до 1000: ширина стола − 600 мм рабочей зоны",
      }),
    );

    useDeskConfig.setState({
      wings: { left: true, right: true },
      width: 2_400,
      depth: 800,
      wingWidthLeft: 600,
      wingWidthRight: 700,
      clampNotices: [],
    });
    useDeskConfig.getState().setWingWidth("left", 1_200);
    state = useDeskConfig.getState();
    expect(state.wingWidthLeft).toBe(700);
    expect(state.clampNotices[0]).toEqual(
      expect.objectContaining({
        field: "wingWidthLeft",
        message:
          "Ширина крыла уменьшена до 700: крылья + 1000 мм ниши ≤ ширины стола",
      }),
    );

    useDeskConfig.setState({
      wings: { left: false, right: true },
      width: 1_600,
      depth: 1_000,
      wingDepthRight: 700,
      clampNotices: [],
    });
    useDeskConfig.getState().setWingDepth("right", 1_500);
    state = useDeskConfig.getState();
    expect(state.wingDepthRight).toBe(1_000);
    expect(state.clampNotices[0]).toEqual(
      expect.objectContaining({
        field: "wingDepthRight",
        message:
          "Глубина крыла уменьшена до 1000: основа + крыло ≤ 2000 мм",
      }),
    );
  });

  it("fits the first pedestal on a shallow tabletop", () => {
    useDeskConfig.setState({
      width: 800,
      depth: 500,
      wings: { left: false, right: false },
      pedestals: [],
      activePedestalId: null,
      clampNotices: [],
    });

    expect(useDeskConfig.getState().addPedestal()).toBe(true);
    const state = useDeskConfig.getState();
    expect(state.pedestals).toHaveLength(1);
    expect(state.pedestals[0].depth).toBe(450);
    expect(state.pedestals[0].x % 10).toBe(0);
    expect(state.pedestals[0].z % 10).toBe(0);
  });

  it("treats step rounding as rounding, not a limit clamp", () => {
    useDeskConfig.setState({ clampNotices: [] });
    useDeskConfig.getState().addPedestal();
    useDeskConfig.getState().setPedestalSuspended(true);
    useDeskConfig.getState().setPedestalWidth(454);

    let state = useDeskConfig.getState();
    expect(state.pedestals[0].width).toBe(450);
    expect(state.clampNotices).toHaveLength(0);

    useDeskConfig.getState().setPedestalFloorGap(304);
    state = useDeskConfig.getState();
    expect(state.pedestals[0].floorGap).toBe(300);
    expect(state.clampNotices).toHaveLength(0);

    useDeskConfig.getState().setPedestalFloorGap(94);
    state = useDeskConfig.getState();
    expect(state.pedestals[0].floorGap).toBe(100);
    expect(
      state.clampNotices.find(
        (notice) => notice.field === "pedestalFloorGap",
      )?.message,
    ).toContain("увеличен до 100: минимум 100 мм");
  });

  it("keeps at most three notices and dismisses them by id", () => {
    const store = useDeskConfig.getState();
    store.setWidth(500);
    store.setDepth(100);
    useDeskConfig.getState().addPedestal();
    useDeskConfig.getState().setPedestalWidth(999);
    useDeskConfig.getState().setPedestalDepth(999);

    let notices = useDeskConfig.getState().clampNotices;
    expect(notices).toHaveLength(3);
    expect(notices[0].field).toBe("depth");
    expect(notices[2].field).toBe("pedestalDepth");

    useDeskConfig.getState().dismissClampNotice(notices[0].id);
    notices = useDeskConfig.getState().clampNotices;
    expect(notices).toHaveLength(2);
    expect(notices.some((notice) => notice.field === "depth")).toBe(false);
  });
});

describe("back panel", () => {
  it("keeps back panel settings across support switches", () => {
    useDeskConfig.getState().setSupport("panel");
    useDeskConfig.getState().setBackPanel(true);
    useDeskConfig.getState().setBackPanelHeight(400);
    useDeskConfig.getState().setBackPanelOffset(120);

    useDeskConfig.getState().setSupport("legs");
    expect(useDeskConfig.getState().backPanelEnabled).toBe(true);
    expect(useDeskConfig.getState().backPanelHeight).toBe(400);
    expect(useDeskConfig.getState().backPanelOffset).toBe(120);
    expect(useDeskConfig.getState().backPanelEnabled).toBe(true);

    useDeskConfig.getState().setSupport("panel");
    expect(useDeskConfig.getState().backPanelEnabled).toBe(true);
    expect(useDeskConfig.getState().backPanelHeight).toBe(400);
    expect(useDeskConfig.getState().backPanelOffset).toBe(120);
  });

  it("allows back panel height up to 500 and clamps offset accordingly", () => {
    useDeskConfig.getState().setSupport("panel");
    useDeskConfig.getState().setBackPanel(true);
    useDeskConfig.getState().setBackPanelHeight(999);

    let state = useDeskConfig.getState();
    expect(state.backPanelHeight).toBe(500);
    expect(
      state.clampNotices.find(
        (notice) => notice.field === "backPanelHeight",
      )?.message,
    ).toContain("максимум 500 мм");

    useDeskConfig.getState().setBackPanelOffset(999);
    state = useDeskConfig.getState();
    expect(state.backPanelOffset).toBe(220);
  });

  it("clamps height and offset so the panel stays under the tabletop", () => {
    useDeskConfig.getState().setSupport("panel");
    useDeskConfig.getState().setBackPanel(true);
    useDeskConfig.getState().setBackPanelHeight(300);
    useDeskConfig.getState().setBackPanelOffset(999);

    const state = useDeskConfig.getState();
    expect(state.backPanelHeight).toBe(300);
    expect(state.backPanelOffset).toBe(420);
    expect(
      state.clampNotices.find(
        (notice) => notice.field === "backPanelOffset",
      )?.message,
    ).toContain("высота задника + отступ ≤ 720 мм");
  });

  it("does not report step rounding as a back panel limit clamp", () => {
    useDeskConfig.setState({
      support: "panel",
      backPanelEnabled: true,
      clampNotices: [],
    });
    useDeskConfig.getState().setBackPanelHeight(214);
    expect(useDeskConfig.getState().backPanelHeight).toBe(210);
    expect(useDeskConfig.getState().clampNotices).toHaveLength(0);

    useDeskConfig.getState().setBackPanelHeight(194);
    expect(useDeskConfig.getState().backPanelHeight).toBe(200);
    expect(
      useDeskConfig
        .getState()
        .clampNotices.find((notice) => notice.field === "backPanelHeight")
        ?.message,
    ).toContain("увеличена до 200: минимум 200 мм");
  });

  it("reports an offset below zero as increased", () => {
    useDeskConfig.setState({
      support: "panel",
      backPanelEnabled: true,
      backPanelHeight: 250,
      backPanelOffset: 100,
      clampNotices: [],
    });
    useDeskConfig.getState().setBackPanelOffset(-20);

    const state = useDeskConfig.getState();
    expect(state.backPanelOffset).toBe(0);
    expect(
      state.clampNotices.find((notice) => notice.field === "backPanelOffset")
        ?.message,
    ).toContain("Отступ задника увеличен до 0: минимум 0 мм");
  });

  it("moves a pedestal away when it would cross the back panel", () => {
    useDeskConfig.setState({
      width: 1_600,
      depth: 1_000,
      support: "panel",
      pedestals: [
        { ...createPedestalData({ x: 0, z: -220 }), id: 1 },
      ],
      activePedestalId: 1,
    });

    useDeskConfig.getState().setBackPanel(true);
    const state = useDeskConfig.getState();

    expect(state.pedestals[0]).toMatchObject({ x: 530, z: 0 });
  });
});

describe("pedestal", () => {
  it("adds the first pedestal in a free center and activates it", () => {
    expect(useDeskConfig.getState().addPedestal()).toBe(true);
    const state = useDeskConfig.getState();

    expect(state.pedestals).toHaveLength(1);
    expect(state.pedestals[0]).toMatchObject({
      x: 0,
      z: 0,
      width: 450,
      depth: 500,
      handle: "profile",
    });
    expect(state.activePedestalId).toBe(state.pedestals[0].id);
  });

  it("enforces the shape limit and finds a second spot", () => {
    const store = useDeskConfig.getState();

    expect(store.addPedestal()).toBe(true);
    expect(useDeskConfig.getState().addPedestal()).toBe(true);
    const state = useDeskConfig.getState();

    expect(state.pedestals).toHaveLength(2);
    expect(state.pedestals[1]).toMatchObject({ x: 450, z: 0 });
    expect(state.activePedestalId).toBe(state.pedestals[1].id);
    expect(useDeskConfig.getState().addPedestal()).toBe(false);
    expect(useDeskConfig.getState().pedestals).toHaveLength(2);
  });

  it("removes pedestals and selects a neighbour", () => {
    const store = useDeskConfig.getState();
    store.addPedestal();
    store.addPedestal();
    const [first, second] = useDeskConfig.getState().pedestals;

    useDeskConfig.getState().removePedestal(second.id);
    expect(useDeskConfig.getState().pedestals).toEqual([first]);
    expect(useDeskConfig.getState().activePedestalId).toBe(first.id);

    useDeskConfig.getState().removePedestal(first.id);
    expect(useDeskConfig.getState().pedestals).toEqual([]);
    expect(useDeskConfig.getState().activePedestalId).toBeNull();
  });

  it("undoes the last pedestal removal with its position and sections", () => {
    useDeskConfig.getState().addPedestal();
    useDeskConfig.getState().addPedestal();
    useDeskConfig.getState().setPedestalFacadeMaterial("walnut");
    useDeskConfig.getState().setPedestalRowKind(1, "door");
    const [first, second] = useDeskConfig.getState().pedestals;

    useDeskConfig.getState().removePedestal(second.id);
    let state = useDeskConfig.getState();
    expect(state.pedestals).toEqual([first]);
    expect(state.lastRemovedPedestal?.index).toBe(1);
    expect(state.lastRemovedPedestal?.pedestal.rows[1].kind).toBe("door");

    useDeskConfig.getState().undoRemovePedestal();
    state = useDeskConfig.getState();
    expect(state.pedestals).toEqual([first, second]);
    expect(state.activePedestalId).toBe(second.id);
    expect(state.pedestalFacadeMaterial).toBe("walnut");
    expect(state.lastRemovedPedestal).toBeNull();
  });

  it("restores the shared facade material when undoing the last pedestal", () => {
    useDeskConfig.getState().addPedestal();
    useDeskConfig.getState().setPedestalFacadeMaterial("walnut");
    const only = useDeskConfig.getState().pedestals[0];

    useDeskConfig.getState().removePedestal(only.id);
    expect(useDeskConfig.getState().pedestalFacadeMaterial).toBeNull();

    useDeskConfig.getState().undoRemovePedestal();
    expect(useDeskConfig.getState().pedestals).toEqual([only]);
    expect(useDeskConfig.getState().pedestalFacadeMaterial).toBe("walnut");
  });

  it("clears the undo slot when another pedestal is added", () => {
    useDeskConfig.getState().addPedestal();
    const first = useDeskConfig.getState().pedestals[0];
    useDeskConfig.getState().removePedestal(first.id);
    useDeskConfig.getState().addPedestal();
    expect(useDeskConfig.getState().lastRemovedPedestal).toBeNull();
  });

  it("clears the undo slot when desk dimensions change", () => {
    useDeskConfig.getState().addPedestal();
    const first = useDeskConfig.getState().pedestals[0];
    useDeskConfig.getState().removePedestal(first.id);
    useDeskConfig.getState().setWidth(1800);
    expect(useDeskConfig.getState().lastRemovedPedestal).toBeNull();
  });

  it("selects a pedestal by id", () => {
    useDeskConfig.getState().addPedestal();
    useDeskConfig.getState().addPedestal();
    const [first] = useDeskConfig.getState().pedestals;

    useDeskConfig.getState().selectPedestal(first.id);
    expect(useDeskConfig.getState().activePedestalId).toBe(first.id);
  });

  it("clamps pedestal dimensions and re-resolves invalid spots", () => {
    useDeskConfig.getState().addPedestal();
    useDeskConfig.getState().setPedestalWidth(999);
    useDeskConfig.getState().setPedestalDepth(100);

    expect(useDeskConfig.getState().pedestals[0].width).toBe(500);
    expect(useDeskConfig.getState().pedestals[0].depth).toBe(450);

    useDeskConfig.getState().setPedestalPosition(700, 0);
    expect(useDeskConfig.getState().pedestals[0].x).toBe(700);

    useDeskConfig.getState().setWidth(1_400);
    const state = useDeskConfig.getState();
    expect(state.pedestals[0]).toMatchObject({ x: 0, z: 0 });
  });

  it("places presets and rounds drag positions to 10 mm", () => {
    useDeskConfig.getState().addPedestal();
    useDeskConfig.getState().setLegsMode("merge");
    useDeskConfig.getState().placePedestal("left");
    expect(useDeskConfig.getState().pedestals[0].x).toBe(-530);

    useDeskConfig.getState().setPedestalPosition(123, -47);
    expect(useDeskConfig.getState().pedestals[0].x).toBe(120);
    expect(useDeskConfig.getState().pedestals[0].z).toBe(-50);
  });

  it("moves a pedestal by id", () => {
    useDeskConfig.getState().addPedestal();
    useDeskConfig.getState().addPedestal();
    const [first, second] = useDeskConfig.getState().pedestals;

    useDeskConfig.getState().movePedestal(first.id, 0, 0);
    expect(useDeskConfig.getState().pedestals[0]).toMatchObject({
      id: first.id,
      x: 0,
      z: 0,
    });
    expect(useDeskConfig.getState().pedestals[1].id).toBe(second.id);
  });

  it("moves the pedestal when a rounded corner makes its spot invalid", () => {
    useDeskConfig.setState({
      width: 1_600,
      depth: 800,
      wings: { left: false, right: false },
      support: "panel",
      rounding: true,
      corners: [],
      outerRadius: 150,
      innerRadius: 120,
      pedestals: [
        {
          ...createPedestalData({
            x: 500,
            z: 150,
            width: 450,
            depth: 450,
          }),
          id: 1,
        },
      ],
      activePedestalId: 1,
    });

    useDeskConfig.getState().toggleCorner("front-right");
    const state = useDeskConfig.getState();

    expect(state.corners).toEqual(["front-right"]);
    expect(state.pedestals[0]).toMatchObject({ x: 530, z: 0 });
  });

  it("snaps to the panel when panel merge turns on", () => {
    useDeskConfig.getState().setSnapshot(
      parseDeskSnapshot(
        "?w=1600&d=800&s=panel&peds=1&p1x=530&p1z=0&p1w=450&p1d=500",
      ),
    );
    useDeskConfig.getState().setPanelMode("merge");
    const state = useDeskConfig.getState();

    expect(state.pedestals[0].panelMode).toBe("merge");
    expect(state.pedestals[0].x).toBe(540);
  });

  it("moves the pedestal when leg merge would leave fewer than two legs", () => {
    useDeskConfig.setState({
      width: 800,
      depth: 800,
      wings: { left: false, right: false },
      support: "legs",
      pedestals: [
        {
          ...createPedestalData({
            x: 0,
            z: 0,
            width: 500,
            depth: 500,
          }),
          id: 1,
        },
      ],
      activePedestalId: 1,
    });

    useDeskConfig.getState().setLegsMode("merge");
    const state = useDeskConfig.getState();

    expect(state.pedestals[0].legsMode).toBe("merge");
    expect(state.pedestals[0]).toMatchObject({ x: 110, z: 0 });
  });

  it("keeps the shared facade material independently from handles", () => {
    useDeskConfig.getState().addPedestal();
    useDeskConfig.getState().setPedestalHandle("none");
    useDeskConfig.getState().setPedestalFacadeMaterial("walnut");

    expect(useDeskConfig.getState().pedestals[0].handle).toBe("none");
    expect(useDeskConfig.getState().pedestalFacadeMaterial).toBe("walnut");
  });

  it("edits rows of the active pedestal only", () => {
    useDeskConfig.getState().addPedestal();
    useDeskConfig.getState().addPedestal();
    const [first, second] = useDeskConfig.getState().pedestals;

    useDeskConfig.getState().selectPedestal(first.id);
    useDeskConfig.getState().setPedestalRowHeight(0, 400);
    expect(useDeskConfig.getState().pedestals[0].rows).toEqual([
      { height: 400, kind: "drawer" },
      { height: 260, kind: "drawer" },
    ]);

    useDeskConfig.getState().setPedestalRowKind(1, "shelf");
    expect(useDeskConfig.getState().pedestals[0].rows[1].kind).toBe("shelf");
    expect(useDeskConfig.getState().pedestals[1].id).toBe(second.id);
    expect(useDeskConfig.getState().pedestals[1].rows).toEqual([
      { height: 330, kind: "drawer" },
      { height: 330, kind: "drawer" },
    ]);

    useDeskConfig.getState().addPedestalRow();
    useDeskConfig.getState().addPedestalRow();
    useDeskConfig.getState().addPedestalRow();
    useDeskConfig.getState().addPedestalRow();
    const rows = useDeskConfig.getState().pedestals[0].rows;
    expect(rows).toHaveLength(5);
    expect(rows.reduce((sum, row) => sum + row.height, 0)).toBe(660);

    useDeskConfig.getState().removePedestalRow(0);
    expect(useDeskConfig.getState().pedestals[0].rows).toHaveLength(4);
  });

  it("switches the active pedestal to a suspended mount", () => {
    useDeskConfig.getState().addPedestal();
    useDeskConfig.getState().setLegsMode("merge");
    useDeskConfig.getState().setPedestalSuspended(true);
    let state = useDeskConfig.getState();

    expect(state.pedestals[0].suspended).toBe(true);
    expect(state.pedestals[0].legsMode).toBe("keep");
    expect(state.pedestals[0].rows).toEqual([
      { height: 260, kind: "drawer" },
      { height: 260, kind: "drawer" },
    ]);

    useDeskConfig.getState().setLegsMode("merge");
    expect(useDeskConfig.getState().pedestals[0].legsMode).toBe("keep");

    useDeskConfig.getState().setPedestalFloorGap(300);
    state = useDeskConfig.getState();
    expect(state.pedestals[0].floorGap).toBe(300);
    expect(state.pedestals[0].rows.map((row) => row.height)).toEqual([
      210, 210,
    ]);

    useDeskConfig.getState().addPedestalRow();
    useDeskConfig.getState().addPedestalRow();
    useDeskConfig.getState().addPedestalRow();
    state = useDeskConfig.getState();
    expect(state.pedestals[0].rows).toHaveLength(4);
    expect(
      state.pedestals[0].rows.reduce((sum, row) => sum + row.height, 0),
    ).toBe(420);
  });

  it("keeps five sections when the suspended floor gap is limited", () => {
    useDeskConfig.getState().addPedestal();
    useDeskConfig.getState().addPedestalRow();
    useDeskConfig.getState().addPedestalRow();
    useDeskConfig.getState().addPedestalRow();
    useDeskConfig.getState().setPedestalSuspended(true);
    useDeskConfig.getState().setPedestalFloorGap(300);

    let state = useDeskConfig.getState();
    expect(state.pedestals[0].rows).toHaveLength(5);
    expect(state.pedestals[0].floorGap).toBe(220);
    expect(
      state.pedestals[0].rows.reduce((sum, row) => sum + row.height, 0),
    ).toBe(500);
    expect(
      state.clampNotices.find((notice) => notice.field === "pedestalFloorGap")
        ?.message,
    ).toBe("Отступ от пола ограничен: максимум 220 мм (5 секций)");

    useDeskConfig.getState().setPedestalSuspended(false);
    state = useDeskConfig.getState();
    expect(state.pedestals[0].rows).toHaveLength(5);
    expect(
      state.pedestals[0].rows.reduce((sum, row) => sum + row.height, 0),
    ).toBe(660);

    useDeskConfig.setState((current) => ({
      pedestals: current.pedestals.map((item, index) =>
        index === 0 ? { ...item, floorGap: 300 } : item,
      ),
      clampNotices: [],
    }));
    useDeskConfig.getState().setPedestalSuspended(true);
    state = useDeskConfig.getState();
    expect(state.pedestals[0].rows).toHaveLength(5);
    expect(state.pedestals[0].floorGap).toBe(220);
    expect(
      state.clampNotices.find((notice) => notice.field === "pedestalFloorGap")
        ?.message,
    ).toBe("Отступ от пола ограничен: максимум 220 мм (5 секций)");
  });

  it("resets manual facing when switching back to auto", () => {
    useDeskConfig.getState().addPedestal();
    useDeskConfig.getState().setPedestalFacing("left");
    expect(useDeskConfig.getState().pedestals[0].facing).toBe("left");

    useDeskConfig.getState().setPedestalFacing(null);
    expect(useDeskConfig.getState().pedestals[0].facing).toBeNull();
  });

  it("parks an overflow pedestal when a wing is removed and restores it back", () => {
    useDeskConfig.setState({
      wings: { left: false, right: true },
      width: 1_600,
      depth: 800,
    });
    const store = useDeskConfig.getState();
    expect(store.addPedestal()).toBe(true);
    expect(useDeskConfig.getState().addPedestal()).toBe(true);
    expect(useDeskConfig.getState().addPedestal()).toBe(true);
    const added = useDeskConfig.getState().pedestals;
    expect(added).toHaveLength(3);

    useDeskConfig.getState().setWing("right", false);
    let state = useDeskConfig.getState();
    expect(state.pedestals).toHaveLength(2);
    expect(state.parkedPedestals).toHaveLength(1);
    expect(state.parkedPedestals[0].id).toBe(added[2].id);
    expect(state.parkedPedestals[0].x).toBe(added[2].x);

    useDeskConfig.getState().setWing("right", true);
    state = useDeskConfig.getState();
    expect(state.pedestals).toHaveLength(3);
    expect(state.parkedPedestals).toHaveLength(0);
    expect(state.pedestals[2].id).toBe(added[2].id);
    expect(state.pedestals[2].x).toBe(added[2].x);
  });

  it("clamps and resolves over-limit snapshots through the store invariant", () => {
    const snapshot = parseDeskSnapshot("");
    useDeskConfig.getState().setSnapshot({
      ...snapshot,
      pedestalFacadeMaterial: "walnut",
      pedestals: [
        createPedestalData({ x: 0, z: 0 }),
        createPedestalData({ x: 0, z: 0 }),
        createPedestalData({ x: 0, z: 0, handle: "knob" }),
        createPedestalData({ x: 0, z: 0, handle: "none" }),
      ],
    });
    const state = useDeskConfig.getState();

    expect(state.pedestals).toHaveLength(2);
    expect(state.pedestals.map((item) => item.x).sort((a, b) => a - b)).toEqual(
      [0, 450],
    );
    expect(state.pedestalFacadeMaterial).toBe("walnut");
    expect(state.parkedPedestals).toHaveLength(2);
    expect(state.parkedPedestals.map((item) => item.handle)).toEqual([
      "none",
      "knob",
    ]);
  });

  it("keeps the pedestal array identity on no-op updates", () => {
    useDeskConfig.getState().addPedestal();
    const before = useDeskConfig.getState().pedestals;

    useDeskConfig.getState().setPedestalHandle("profile");
    expect(useDeskConfig.getState().pedestals).toBe(before);

    useDeskConfig.getState().setPedestalRowKind(0, "drawer");
    expect(useDeskConfig.getState().pedestals).toBe(before);

    useDeskConfig.getState().setLegsMode("keep");
    expect(useDeskConfig.getState().pedestals).toBe(before);
  });

  it("clears the shared facade material when the last pedestal is removed", () => {
    useDeskConfig.getState().addPedestal();
    useDeskConfig.getState().setPedestalFacadeMaterial("walnut");
    const id = useDeskConfig.getState().pedestals[0].id;

    useDeskConfig.getState().removePedestal(id);
    expect(useDeskConfig.getState().pedestals).toEqual([]);
    expect(useDeskConfig.getState().pedestalFacadeMaterial).toBeNull();
  });

  it("restores parked pedestals from the top of the stack", () => {
    const first = {
      ...createPedestalData({ x: 0, z: 0 }),
      id: 11,
      handle: "profile" as const,
    };
    const second = {
      ...createPedestalData({ x: 450, z: 0 }),
      id: 12,
      handle: "profile" as const,
    };
    const parkedTop = {
      ...createPedestalData({ x: -450, z: 0 }),
      id: 13,
      handle: "knob" as const,
    };
    const parkedBelow = {
      ...createPedestalData({ x: 0, z: 0 }),
      id: 14,
      handle: "none" as const,
    };

    useDeskConfig.setState({
      wings: { left: false, right: true },
      width: 2_400,
      depth: 800,
      wingWidthRight: 700,
      wingDepthRight: 700,
      pedestals: [first, second],
      activePedestalId: 12,
      parkedPedestals: [parkedBelow, parkedTop],
    });

    useDeskConfig.getState().setWing("left", true);
    const state = useDeskConfig.getState();

    expect(state.pedestals).toHaveLength(4);
    expect(state.pedestals[2].id).toBe(13);
    expect(state.pedestals[2].handle).toBe("knob");
    expect(state.pedestals[3].id).toBe(14);
    expect(state.pedestals[3].handle).toBe("none");
    expect(state.parkedPedestals).toEqual([]);
  });
});
