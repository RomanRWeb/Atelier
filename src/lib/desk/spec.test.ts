import { describe, expect, it } from "vitest";
import {
  calcDeskPrice,
  getDeskPriceParts,
  type PriceInput,
} from "./options";
import { buildDeskSpec } from "./spec";
import { parseDeskSnapshot, type DeskSnapshot } from "./url";

function toPriceInput(snapshot: DeskSnapshot): PriceInput {
  return {
    width: snapshot.width,
    depth: snapshot.depth,
    left: snapshot.wings.left
      ? { width: snapshot.wingWidthLeft, depth: snapshot.wingDepthLeft }
      : null,
    right: snapshot.wings.right
      ? { width: snapshot.wingWidthRight, depth: snapshot.wingDepthRight }
      : null,
    material: snapshot.material,
    support: snapshot.support,
    rounding: snapshot.rounding,
    corners: snapshot.corners,
    wingPanelLeft: snapshot.wingPanelLeft,
    wingPanelRight: snapshot.wingPanelRight,
    backPanel: snapshot.support === "panel" && snapshot.backPanelEnabled,
    pedestals: snapshot.pedestals.map((pedestal) => ({
      width: pedestal.width,
      depth: pedestal.depth,
      handle: pedestal.handle,
      material: snapshot.pedestalFacadeMaterial,
      rows: pedestal.rows,
      suspended: pedestal.suspended,
    })),
  };
}

const complexUrl =
  "?w=2400&d=800&m=oak&s=panel&wl=1&w2l=600&d2l=600&wr=1&w2r=700&d2r=700&wpl=1&wpr=1&bp=1&bh=300&bo=200&rn=1&ro=120&ri=180&rc=front-left,front-right,inner-left,inner-right&peds=2&p1x=-220&p1z=-350&p1w=450&p1d=500&p1h=profile&p1rows=330:drawer,330:door&p2x=230&p2z=-350&p2w=450&p2d=500&p2h=knob&p2rows=330:drawer,330:shelf&pm=walnut";

describe("buildDeskSpec", () => {
  it("builds a specification for the default rectangle with matching totals", () => {
    const snapshot = parseDeskSnapshot("");
    const spec = buildDeskSpec(snapshot);
    const price = getDeskPriceParts(toPriceInput(snapshot));

    expect(spec.code).toMatch(/^ATL-[0-9A-Z]{6}$/);
    expect(spec.query).toBe("");
    expect(spec.shape).toBe("rect");
    expect(spec.shapeLabel).toBe("Прямоугольный стол");
    expect(spec.summary).toEqual([
      { label: "Форма", value: "Прямоугольный стол" },
      { label: "Габариты", value: "1600 × 800 мм" },
      { label: "Материал", value: "Дуб" },
      { label: "Опора", value: "Ножки" },
      { label: "Тумбы", value: "нет" },
    ]);

    const top = spec.composition.find((section) => section.id === "top");
    expect(top?.rows).toEqual(
      expect.arrayContaining([
        { label: "Площадь", value: "1,28 м²" },
        { label: "Толщина / высота", value: "30 / 750 мм" },
      ]),
    );

    expect(spec.estimate.total).toBe(27_500);
    expect(spec.estimate.total).toBe(price.total);
    expect(spec.estimate.total).toBe(calcDeskPrice(toPriceInput(snapshot)));
    const estimateSubtotal = spec.estimate.groups.reduce(
      (sum, group) => sum + group.subtotal,
      0,
    );
    expect(estimateSubtotal + spec.estimate.adjustment).toBe(
      spec.estimate.total,
    );
    expect(spec.estimate.groups[0].items[0]).toMatchObject({
      label: "Столешница · Дуб",
      quantity: 1.28,
      unit: "м²",
      unitPrice: 18_000,
      amount: 23_040,
    });
    expect(spec.estimate.groups[0].items[0].detail).toBe("1600 × 800 мм");

    expect(spec.drawing.legs).toHaveLength(4);
    expect(spec.drawing.totalLegs).toBe(4);
    expect(spec.drawing.panelBoxes).toHaveLength(0);
    expect(spec.notes).toContain(
      "Размеры указаны в миллиметрах. Разметка — вид сверху, рабочая сторона внизу.",
    );
  });

  it("builds a complex P specification with rounding, back panel and joined pedestals", () => {
    const snapshot = parseDeskSnapshot(complexUrl);
    const spec = buildDeskSpec(snapshot);
    const price = getDeskPriceParts(toPriceInput(snapshot));

    expect(spec.shape).toBe("p");
    expect(spec.shapeLabel).toBe("П-образный стол");
    expect(spec.query).toBe(complexUrl);
    expect(spec.estimate.total).toBe(price.total);
    expect(spec.estimate.total).toBe(calcDeskPrice(toPriceInput(snapshot)));

    const top = spec.composition.find((section) => section.id === "top");
    expect(top?.rows).toEqual(
      expect.arrayContaining([
        { label: "Габариты", value: "2400 × 1500 мм (основа 2400 × 800)" },
        { label: "Площадь", value: "2,77 м²" },
        { label: "Крылья", value: "левое — 600 × 600 мм; правое — 700 × 700 мм" },
      ]),
    );

    const support = spec.composition.find(
      (section) => section.id === "support",
    );
    expect(support?.rows).toEqual(
      expect.arrayContaining([
        { label: "Боковины", value: "2 шт." },
        { label: "Панели крыльев", value: "левая, правая" },
        { label: "Задник", value: "есть · высота 300 мм, отступ 200 мм" },
      ]),
    );

    const rounding = spec.composition.find(
      (section) => section.id === "rounding",
    );
    expect(rounding?.rows).toEqual([
      {
        label: "Внешние · R120 мм",
        value: "Передний левый, Передний правый (2 шт.)",
      },
      {
        label: "Внутренние · R180 мм",
        value: "Внутренний (слева), Внутренний (справа) (2 шт.)",
      },
    ]);

    const groupIds = spec.estimate.groups.map((group) => group.id);
    expect(groupIds).toEqual([
      "top",
      "support",
      "rounding",
      "pedestal-1",
      "pedestal-2",
    ]);
    const supportItems = spec.estimate.groups[1].items;
    expect(supportItems).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          label: "Панель левого крыла",
          amount: 3_500,
        }),
        expect.objectContaining({
          label: "Панель правого крыла",
          amount: 3_500,
        }),
        expect.objectContaining({ label: "Задник", amount: 4_500 }),
      ]),
    );
    expect(spec.estimate.groups[2].items).toEqual([
      expect.objectContaining({
        id: "rounding-outer",
        quantity: 2,
        unitPrice: 1_200,
        amount: 2_400,
      }),
      expect.objectContaining({
        id: "rounding-inner",
        quantity: 2,
        unitPrice: 1_800,
        amount: 3_600,
      }),
    ]);
    expect(spec.pedestals).toHaveLength(2);
    expect(spec.pedestals[0]).toMatchObject({
      index: 1,
      facing: "front",
      facingLabel: "Вперёд",
      handleLabel: "Профиль",
      facadeMaterialLabel: "Орех",
      sectionCount: 2,
      drawerCount: 1,
      doorCount: 1,
      shelfCount: 0,
      handleCount: 2,
      centerFromLeft: 980,
      centerFromBack: 400,
      joinedWith: [2],
    });
    expect(spec.pedestals[0].note).toContain("Общая стенка с тумбой 2");
    expect(spec.pedestals[1]).toMatchObject({
      index: 2,
      handleLabel: "Кнопка",
      handleCount: 1,
      shelfCount: 1,
      drawerCount: 1,
      doorCount: 0,
      joinedWith: [1],
    });
    expect(spec.pedestals[0].rowsSummary).toBe(
      "330 мм — ящик · 330 мм — дверца",
    );

    expect(spec.notes).toEqual(
      expect.arrayContaining([
        "Тумба 1 и Тумба 2 — общая боковая стенка.",
      ]),
    );

    expect(spec.drawing.corners.map((corner) => corner.radiusMm)).toEqual([
      120, 120, 180, 180,
    ]);
    expect(
      spec.drawing.panelBoxes.map((item) => item.kind).sort(),
    ).toEqual(["back", "side", "side", "wing", "wing"]);
    expect(spec.drawing.legs).toHaveLength(0);
    expect(spec.drawing.totalLegs).toBe(0);
    expect(spec.drawing.pedestals).toHaveLength(2);
    expect(spec.drawing.pedestals[0]).toMatchObject({
      index: 1,
      facing: "front",
      rect: { cx: -220, cz: -350, halfW: 225, halfD: 250 },
    });
  });

  it("records panel attachment and active legs replaced by a pedestal", () => {
    const attachedSnapshot = parseDeskSnapshot(
      "?w=1600&d=800&m=oak&s=panel&peds=1&p1x=530&p1z=0&p1w=450&p1d=500&p1h=profile&p1mode=panel",
    );
    const attached = buildDeskSpec(attachedSnapshot);
    expect(attached.pedestals[0].attachedSide).toBe("right");
    expect(attached.pedestals[0].note).toContain(
      "Пристыкована к правой боковине",
    );
    expect(attached.notes).toContain(
      "Тумба 1 пристыкована к правой боковине.",
    );

    const mergingSnapshot = parseDeskSnapshot(
      "?w=1600&d=800&m=oak&s=legs&peds=1&p1x=400&p1z=0&p1mode=legs",
    );
    const merging = buildDeskSpec(mergingSnapshot);
    expect(merging.drawing.totalLegs).toBe(4);
    expect(merging.drawing.legs.length).toBeLessThan(4);
    expect(merging.notes).toContain(
      `Тумбы 1 убирают ближайшие ножки; активных ножек: ${merging.drawing.legs.length} из 4.`,
    );
  });

  it("does not mention removed legs on side-panel supports", () => {
    const spec = buildDeskSpec(
      parseDeskSnapshot(
        "?w=1600&d=800&m=oak&s=panel&peds=1&p1x=530&p1z=0&p1w=450&p1d=500&p1h=profile&p1mode=legs,panel",
      ),
    );

    expect(spec.pedestals[0].legsModeMerge).toBe(false);
    expect(spec.pedestals[0].note).toContain(
      "Пристыкована к правой боковине",
    );
    expect(spec.pedestals[0].note).not.toContain("Убирает ближайшие ножки");
    expect(spec.notes.some((note) => note.includes("ножк"))).toBe(false);
  });

  it("notes when the back panel is shifted by rounded rear corners", () => {
    const spec = buildDeskSpec(
      parseDeskSnapshot(
        "?w=1600&d=800&m=oak&s=panel&bp=1&rn=1&rc=back-left&ro=80",
      ),
    );

    expect(spec.notes).toContain(
      "Задник сдвинут вперёд к скруглённым задним углам.",
    );
  });

  it("produces a stable configuration code that changes with the snapshot", () => {
    const first = buildDeskSpec(parseDeskSnapshot("?w=1600&d=800&m=oak&s=legs"));
    const second = buildDeskSpec(
      parseDeskSnapshot("?w=1600&d=800&m=oak&s=legs"),
    );
    const changed = buildDeskSpec(
      parseDeskSnapshot("?w=1800&d=800&m=oak&s=legs"),
    );

    expect(first.code).toBe(second.code);
    expect(first.code).not.toBe(changed.code);
  });
});
